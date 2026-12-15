---
outline: [2, 3]
---

# Python 现代工程目录与规范 (Project Structure and Conventions)

企业级项目的要求不只是“**本地脚本能跑**”：它还要能被安装、被测试、被复现、被容器化部署，并且让团队成员一眼看清模块职责与依赖边界。现代 Python 工程围绕 **`src` 目录布局、向内单向分层、`pyproject.toml` 单一事实来源与 `uv` 锁文件** 构建标准化工程骨架。

> [!TIP] 相关阅读
> 包与导入路径机制见 [模块与包](/pythonBasics/basic/modulesAndPackages)；`uv` 与虚拟环境管理见 [虚拟环境](/pythonBasics/basic/virtualEnvironments)；分层架构中的结构化接口契约见[抽象基类与协议](/pythonBasics/oop/abcAndProtocols);配置与结构化日志的深入实战分别见[数据校验与配置(Pydantic v2)](/fastapi/ecosystem/pydantic)和[结构化日志与链路追踪](/fastapi/ecosystem/loggingAndTracing)。

## 1. 标准目录结构：`src` 布局

现代工程推荐采用 `src` 布局：把业务包源码统一放在 `src/<包名>/` 下，将测试、运维脚本、文档和工具配置在仓库根目录分开管理。

```tree
myproject/
├── pyproject.toml          # 项目元数据、依赖、工具配置（单一事实来源）
├── uv.lock                 # 锁定完整依赖树，提交到版本库保证环境可复现
├── .python-version         # 固定解释器版本（如 3.12）
├── .env.example            # 环境变量模板，不含真实密钥
├── README.md
├── src/
│   └── mypkg/
│       ├── __init__.py
│       ├── domain/         # 实体、值对象、领域接口（纯 Python）
│       ├── application/    # 用例编排、事务边界
│       ├── infrastructure/ # 数据库、HTTP、缓存、大模型 SDK 等外部适配器
│       └── interfaces/     # FastAPI 路由、CLI、消息消费者等接入层
├── tests/
│   ├── unit/
│   └── integration/
├── scripts/                # 数据迁移、运维批处理等一次性脚本
└── docs/
```

`src` 布局的核心价值是“**强制走安装态导入**”：未将当前项目以可编辑模式安装进虚拟环境时，解释器无法从仓库根目录靠隐式当前路径误导入源码，从而确保本地测试与 CI、生产容器中跑的都是“**安装后的真实包结构**”。

> [!TIP] 按业务切分 vs 按技术分层
> 目录既可以按技术横向分层，也可以按业务域纵向划分（如 `chat/`、`knowledge/`、`billing/`）。中大型全栈或 AI 项目通常**先按业务模块切分子包，再在每个业务包内部区分接口、用例与基础设施**。

## 2. 分层架构与依赖方向

企业项目最稳健的分层模型是「领域 → 应用 → 基础设施 / 接口」，核心铁律只有一条：**依赖箭头只能从外向内，内层绝不导入外层**。

[width(19,38,43)]

| 层               | 职责                               | 依赖规则                               |
| :--------------- | :--------------------------------- | :------------------------------------- |
| `domain`         | 实体、值对象、领域服务、仓储接口   | 纯 Python，不依赖框架、数据库和网络    |
| `application`    | 用例编排、事务边界、权限检查       | 依赖 `domain`，通过接口调用外部能力    |
| `infrastructure` | 数据库、HTTP、消息队列、缓存适配器 | 实现 `domain`/`application` 定义的端口 |
| `interfaces`     | FastAPI、CLI、消费者、定时任务     | 负责组装依赖，调用 `application`       |

`domain` 层不应该 `import sqlalchemy` 或 `import openai`，`application` 层也不直接拼 SQL。外部数据库或大模型客户端的细节通过 `typing.Protocol`（端口契约）注入，更换底层存储或切换模型厂商时无需改动核心业务逻辑：

:::code-group

```py [domain/ports.py]
from dataclasses import dataclass
from typing import Protocol


@dataclass
class Order:
    id: str
    amount_cents: int
    paid: bool = False


# 领域层只声明端口契约，不依赖任何 ORM 或数据库驱动
class OrderRepository(Protocol):
    def save(self, order: Order) -> None: ...
    def get(self, order_id: str) -> Order | None: ...
```

```py [application/service.py]
from mypkg.domain.ports import Order, OrderRepository


# 应用层只依赖 domain，通过构造函数注入端口实现（依赖倒置）
class OrderService:
    def __init__(self, repo: OrderRepository) -> None:
        self._repo = repo

    def pay_order(self, order_id: str) -> Order:
        order = self._repo.get(order_id)
        if order is None:
            raise LookupError(f'订单 {order_id} 不存在')
        order.paid = True
        self._repo.save(order)
        return order
```

```py [infrastructure/sql_repo.py]
from sqlalchemy.orm import Session

from mypkg.domain.ports import Order
from mypkg.infrastructure.models import OrderModel


# 只需实现同名方法即可满足 Protocol 契约，无需显式继承；ORM 模型隔离在本层
class SqlOrderRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def save(self, order: Order) -> None:
        self._session.merge(OrderModel(id=order.id, amount_cents=order.amount_cents, paid=order.paid))
        self._session.commit()

    def get(self, order_id: str) -> Order | None:
        row = self._session.get(OrderModel, order_id)
        return None if row is None else Order(id=row.id, amount_cents=row.amount_cents, paid=row.paid)
```

```py [interfaces/api.py]
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from mypkg.application.service import OrderService
from mypkg.infrastructure.db import get_session
from mypkg.infrastructure.sql_repo import SqlOrderRepository

router = APIRouter()


# 接口层负责组装依赖，单测时把 SqlOrderRepository 换成内存实现即可
def get_order_service(session: Session = Depends(get_session)) -> OrderService:
    return OrderService(repo=SqlOrderRepository(session))


@router.post('/orders/{order_id}/pay')
def pay_order(order_id: str, service: OrderService = Depends(get_order_service)) -> dict[str, object]:
    try:
        order = service.pay_order(order_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {'id': order.id, 'paid': order.paid}
```

:::

## 3. `pyproject.toml`：单一事实来源

构建后端、项目元数据、生产与开发依赖、命令行入口点以及 `ruff` / `mypy` / `pytest` 配置全部收敛到根目录的 `pyproject.toml`，不再零散维护 `setup.py`、`setup.cfg`、`requirements-dev.txt`、`.flake8` 等多套旧文件：

:::code-group

```toml [pyproject.toml]
[build-system]
requires = ["hatchling>=1.27"]
build-backend = "hatchling.build"

[project]
name = "mypkg"
version = "0.1.0"
description = "订单服务示例"
readme = "README.md"
requires-python = ">=3.12"
dependencies = [
  "pydantic>=2.9",
  "pydantic-settings>=2.6",
  "structlog>=24.4",
]

[project.optional-dependencies]
postgres = ["psycopg[binary]>=3.2"]

[dependency-groups]
dev = [
  "pytest>=8.3",
  "pytest-cov>=6.0",
  "ruff>=0.8",
  "mypy>=1.13",
  "pre-commit>=4.0",
]

[project.scripts]
mypkg = "mypkg.interfaces.cli:main"

[tool.ruff]
line-length = 88
target-version = "py312"

[tool.ruff.lint]
select = ["E", "F", "I", "UP", "B", "SIM"]

[tool.mypy]
strict = true
files = ["src"]

[tool.pytest.ini_options]
testpaths = ["tests"]
addopts = "-q --cov=mypkg --cov-report=term-missing"
```

:::

## 4. 依赖锁定与可复现环境

现代项目必须通过锁文件保证“**本地开发、CI 流水线与生产镜像装出完全一致的依赖版本树**”。以 `uv` 为例，一个工具即可串联解释器安装、包初始化、依赖增删与锁文件同步：

```bash
uv python install 3.12
uv init --package mypkg
uv add pydantic pydantic-settings structlog
uv add --dev pytest pytest-cov ruff mypy pre-commit

uv sync --frozen      # 严格按 uv.lock 安装，不重新解析也不改写锁文件
uv run pytest         # 自动在项目隔离环境中执行测试
uv run ruff check .
```

> [!IMPORTANT]
> 服务端应用与全栈项目的 `uv.lock` 必须提交到版本库；CI 中使用 `uv sync --locked` 校验锁文件与 `pyproject.toml` 是否严格同步（不一致立即报错拦住合并），Docker 构建中使用 `uv sync --frozen` 按锁文件确定性安装。`.venv/` 目录写入 `.gitignore` 绝不提交。

## 5. 代码质量门禁与 CI 流水线

工程规范靠自动化门禁兜底，而不是靠口头约定或人工 Code Review 盯格式：

- **ruff**：极速完成 lint 检查 + 代码格式化 + `import` 自动排序 + 过时语法现代化提示。
- **mypy / pyright**：静态类型检查，模块公开接口与数据边界强制补齐类型注解。
- **pytest + coverage**：单元测试与集成测试分离，CI 自动汇总测试覆盖率。
- **pre-commit**：本地 `git commit` 前自动执行格式化、语法检查与密钥防泄漏扫描。
- **CI 流水线**：每次 Push / PR 在干净容器中跑同一套命令，杜绝“**我本机明明能过**”。

```yaml
name: ci

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v5
      - run: uv sync --locked
      - run: uv run ruff check .
      - run: uv run ruff format --check .
      - run: uv run mypy
      - run: uv run pytest
```

## 6. 配置与密钥管理：12-Factor 原则

遵循 [12-Factor App](https://12factor.net/zh_cn/config) 规范：代码与配置严格分离，所有随环境变化的参数（数据库连接串、Redis 地址、大模型 API Key）一律通过环境变量注入，代码里只保留类型声明与安全的开发默认值。使用 `pydantic-settings` 可在进程启动瞬间完成强类型解析与必填项校验：

:::code-group

```py [mypkg/config.py]
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # env_prefix='APP_' 会自动匹配环境变量 APP_DATABASE_URL、APP_DEBUG 等
    model_config = SettingsConfigDict(
        env_file='.env',
        env_prefix='APP_',
        extra='ignore',
    )

    database_url: str
    redis_url: str = 'redis://localhost:6379/0'
    debug: bool = False


# 进程启动时立即校验配置，缺少必填的 APP_DATABASE_URL 会直接抛异常终止启动
settings = Settings()
```

:::

## 7. 结构化日志与可观测性

生产日志面向日志检索系统而非人工肉眼翻文件：线上统一向标准输出打印单行 JSON，携带 UTC 时间戳、日志级别、`request_id` / `trace_id` 以及关键业务维度指标。借助 `structlog`（或开启 `serialize=True` 的 `loguru`）可一套代码兼顾本地彩色易读输出与线上 JSON 输出：

```py
import structlog

log = structlog.get_logger()

# 第一个参数为固定事件名，后续关键字参数会自动渲染为 JSON 顶级键值字段
log.info('order.created', order_id=order.id, amount_cents=order.amount_cents)
```

## 8. 打包、容器化构建与包内资源

### 8.1 多阶段 Docker 镜像构建

库项目使用 `uv build` 生成 wheel 与 sdist 并通过 `uv publish` 发布（先发 TestPyPI 验证，遵循语义化版本 SemVer）。Web 与 AI 后端服务则交付容器镜像：**多阶段构建 + 依赖层与源码层分离缓存 + 非 root 运行用户 + 关闭字节码落盘与输出缓冲** 是生产级 Dockerfile 的基线标准：

```dockerfile
FROM python:3.12-slim AS builder

WORKDIR /app
COPY pyproject.toml uv.lock README.md ./
RUN pip install --no-cache-dir uv \
 && uv sync --frozen --no-dev --no-install-project

COPY src ./src
RUN uv sync --frozen --no-dev --no-editable

FROM python:3.12-slim AS runtime

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
COPY --from=builder /app/.venv /app/.venv
RUN useradd -m app \
 && chown -R app /app

USER app
CMD ["/app/.venv/bin/mypkg"]
```

### 8.2 读取包内静态资源与 Monorepo 工作区

当包内自带 Prompt 模板、SQL 脚本或默认词表文件时，应使用标准库 `importlib.resources` 按包名定位，避免手写 `Path(__file__).parent / ...` 在打包成 wheel 或压缩归档后失效：

```py
from importlib.resources import files

# files('mypkg') 返回包内资源的 Traversable 对象，兼容 wheel 安装态与源码态
text = (files('mypkg') / 'templates' / 'mail.txt').read_text(encoding='utf-8')
```

需要真实文件系统路径交给外部 C 扩展时，可用 `as_file()` 上下文管理器包一层。

当同一个代码仓库（Monorepo）内同时包含多个后端微服务与共享核心包时，使用 `uv` Workspace 共享根目录同一份 `uv.lock`：

```toml
[tool.uv.workspace]
members = ["packages/*", "services/*"]
```

内部子包之间通过 `[tool.uv.sources]` 声明 `workspace = true` 互引，无需反复发布私有包或硬编码脆弱的相对路径：

:::code-group

```toml [services/api/pyproject.toml]
[project]
name = "api-service"
version = "0.1.0"
dependencies = [
  "fastapi>=0.115",
  "shared-core", # 像普通依赖一样声明内部包名
]

[tool.uv.sources]
# 指向当前 workspace 内的 packages/shared-core，本地自动以可编辑模式互引
shared-core = { workspace = true }
```

:::

## 9. 常见问题 (FAQ) 与 避坑指南

### 9.1 为什么推荐 `src/` 布局而不是直接把包目录放在仓库根下？

如果把 `mypkg/` 直接放在仓库根目录（扁平布局），在根目录运行 `pytest` 时，Python 默认会把当前工作目录 `''` 放在 `sys.path[0]`，测试直接导入的是**本地未打包源码**。一旦你在 `pyproject.toml` 里漏配了某个子包或静态资源文件，本地测试照样全绿，但打成 wheel 或 Docker 镜像部署到线上就会立刻报 `ModuleNotFoundError`！`src/` 布局堵死了未安装直导的捷径，能把打包配置缺陷提前暴露在开发阶段。

### 9.2 `uv.lock` 到底该不该提交到 Git？应用项目和开源库有区别吗？

在 `uv` 体系下，**无论是 FastAPI / AI 服务端应用还是开源库，`uv.lock` 都推荐提交到 Git**：

- 对**服务端应用**：`uv.lock` 直接决定了 Docker 镜像与生产环境安装的每一个传递依赖的精确版本与哈希；
- 对**开源库**：`pyproject.toml` 里的 `dependencies` 依然写宽松兼容区间（如 `"pydantic>=2.9"`，不锁死下游使用者），而提交 `uv.lock` 则能保证所有贡献者与 CI 跑测试时的开发环境 100% 一致。

### 9.3 为什么 Docker 容器里建议设置 `PYTHONUNBUFFERED=1`？

Python 的标准输出在连接到终端（TTY）时是行缓冲，但在 Docker 容器后台运行时默认变成**块缓冲**（攒够几 KB 才刷出一次）。不设 `PYTHONUNBUFFERED=1` 时，程序崩溃前的最后几十行关键日志或打印信息可能还卡在缓冲区里没刷给容器日志采集器，导致排障时看不到报错现场。
