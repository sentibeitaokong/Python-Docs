---
outline: [2, 3]
---

# 模块与包 (Modules and Packages)

一个 `.py` 文件就是一个模块，一个带 `__init__.py` 的目录就是一个包。`import` 把代码拆成可复用的命名空间，也带来了搜索路径、相对导入、循环导入这些工程问题。

> [!TIP] 相关阅读
> 模块里的顶层代码与名字绑定见 [语法与变量](/pythonBasics/basic/syntaxAndVariables)；导入失败会抛异常，见 [异常处理](/pythonBasics/basic/exceptions)；包内的类与命名空间见 [类与实例](/pythonBasics/oop/classesAndInstances)。

## 1. 模块与 import 的几种写法

模块是 Python 的代码复用单位。导入时解释器执行模块顶层代码，把结果放进一个独立的命名空间；模块对象缓存在 `sys.modules`，同一进程里重复 `import` 不会再次执行。

[width(30,24,46)]

| 写法                    | 绑定到当前命名空间 | 说明                                     |
| :---------------------- | :----------------- | :--------------------------------------- |
| `import math`           | `math`             | 通过 `math.sqrt` 访问，命名冲突最少。    |
| `import numpy as np`    | `np`               | 起别名，长模块名常用。                   |
| `from math import sqrt` | `sqrt`             | 直接把名字拿进来，短但可能撞名。         |
| `from math import *`    | 所有公开名字       | 污染命名空间，只适合交互式探索。         |
| `import pkg.sub`        | `pkg`              | 需要再写 `pkg.sub`；子模块不会单独绑定。 |
| `import pkg.sub as sub` | `sub`              | 直接绑定子模块。                         |

```python
import math
from pathlib import Path
import json as js

print(math.sqrt(16))          # 4.0
print(Path('a.txt').suffix)   # .txt
print(js.dumps({'a': 1}))     # {"a": 1}
```

`from module import name` 会把名字**复制**到当前命名空间。之后模块内部重新绑定同名对象，不会影响已经导入的名字；但导入的是可变对象时，双方仍共享同一个对象。

```python
import math
from math import sqrt

math.sqrt = lambda x: -1  # 修改模块属性 将math.sqrt函数返回值变为-1
print(sqrt(4))            # 2.0，from 导入早已绑定原函数
```

> [!WARNING]
> `from x import *` 会跳过以下划线开头的名字（除非 `__all__` 显式包含），但你无法一眼看出某个名字来自哪里。生产代码里禁用星号导入。

## 2. 包、搜索路径与 `__pycache__`

包是带 `__init__.py` 的目录，可以嵌套子包。`__init__.py` 在包第一次被导入时执行，常用来做初始化或导出公开 API；空的也可以。没有 `__init__.py` 的目录在 Python 3 中可能被当作“**命名空间包**”，但常规项目建议保留该文件，行为更可预期。

```tree
shop/
├── __init__.py
├── models.py
├── cli.py
└── utils/
    ├── __init__.py
    └── money.py
```

导入时，Python 按 `sys.path` 的顺序查找模块。列表通常包括：脚本所在目录（`python script.py`）或当前目录（`python -m`）、`PYTHONPATH` 中的目录、标准库、`site-packages`。

```python
import sys

print(sys.path[0])  # 通常是最先搜索的目录
print(sys.modules['sys'] is sys)  # True，模块只加载一次
```

> [!TIP]
> `__pycache__/` 存放编译后的 `.pyc` 字节码，按解释器版本区分。它可以安全删除，下次运行会自动重建；设置环境变量 `PYTHONDONTWRITEBYTECODE=1` 或运行 `python -B` 可以禁用生成。

## 3. `__name__` 与主程序入口

每个模块都有 `__name__`。被别的模块导入时，它是模块的点分全名（如 `shop.models`）；被直接运行时，它是字符串 `'__main__'`。

```python
def main():
    print('hello from greet')


if __name__ == '__main__':
    main()
```

`python -m shop.cli` 把 `shop.cli` 当作 `__main__` 执行，但它会先按包规则导入 `shop`，因此相对导入可用；直接 `python shop/cli.py` 则没有包上下文。这也是“**模块化项目优先用 `-m` 启动**”的原因。

### 3.1 包的 `__main__.py`

包目录里放 `__main__.py`，`python -m shop` 就会执行它，适合把整个包做成命令行工具：

```tree
shop/
├── __init__.py
├── __main__.py
└── cli.py
```

:::code-group

```py [shop/__main__.py]
from .cli import main

main()
```

:::

入口逻辑放在 `__main__.py` 里，`__init__.py` 只负责导出公开 API，两者职责不要混。

## 4. 绝对、相对与循环导入

### 4.1 绝对导入与相对导入

绝对导入从项目根或已安装包的顶层写起，最清晰：

```py
from shop.models import Order
from shop.utils.money import format_price
```

相对导入用前导点表示当前包，两个点表示上一级，只在包内部有效：

:::code-group

```py [shop/cli.py]
from . import models
from .utils.money import format_price
```

:::

### 4.2 命名冲突与“**复制绑定**”

```py
from a import process  # 第一个 process
from b import process  # 覆盖前一个，前面的完全丢失

# 解决：模块限定或别名
import a
import b as other
a.process()
other.process()
```

`from module import CONFIG` 拿的是当时的值。模块后来执行 `CONFIG = {...}` 重新绑定，导入方仍指向旧对象。需要始终读最新值，就 `import module` 再 `module.CONFIG`。

### 4.3 循环导入

`a.py` 顶层导入 `b`，`b.py` 顶层又导入 `a`，导入到一半的模块还没执行完，另一头就来取名字，于是报 `ImportError: cannot import name ... from partially initialized module ... (most likely due to a circular import)`。

- **抽公共模块。** 把双方都依赖的部分移到 `common.py`，让依赖方向变成单向：`a.py` 和 `b.py` 都只依赖 `common.py`，彼此不再导入。

:::code-group

```py [common.py]
def helper():
    return '共享逻辑'
```

```py [a.py]
from common import helper

def build():
    return helper()
```

```py [b.py]
from common import helper

def run():
    return helper()
```

:::

- **延迟导入。** 把 `import` 放进函数体，调用时才执行，此时模块已经初始化完毕。

:::code-group

```py [a.py]
def build():
    from b import helper  # 调用时才导入
    return helper()
```

:::

- **只导入模块或仅用于类型。** 用 `import b` 而不是 `from b import X`，让名字在真正使用时才解析；只用于类型注解的导入放进 `TYPE_CHECKING` 守卫，运行时完全跳过。

:::code-group

```py [a.py]
import b

def build():
    return b.helper()
```

```py [models.py]
from typing import TYPE_CHECKING

if TYPE_CHECKING:  # 只给类型检查器看，运行时不导入
    from shop.models import Order


def ship(order: 'Order') -> None:
    ...
```

:::

> [!NOTE]
> 循环导入往往说明模块职责划分有问题。优先调整依赖方向，延迟导入是止血手段，不是长期架构。

## 5. 导出约定：`__all__` 与私有命名

`__all__` 是一个字符串列表，决定 `from module import *` 导出哪些名字，也向读者声明公开 API。它**不阻止**直接访问其他名字。

:::code-group

```py [shop/utils/money.py]
__all__ = ['format_price']   # 暴露子模块的方法或者属性

def format_price(amount: int) -> str:
    return f'¥{_round(amount)}'

def _round(amount: int) -> int:  # 单下划线：内部使用
    return round(amount)
```

:::

单下划线前缀是“**别在外部依赖我**”的约定，星号导入会跳过它；但它仍然可以被显式导入。双下划线在**类**里触发名称改写（name mangling）：`self.__x` 实际存为 `self._ClassName__x`，目的是避免子类意外覆盖，不是访问控制，包的 `__init__.py` 里也常写 `__all__`，把子模块的公开名字收拢成稳定入口，这样调用方不必知道内部文件结构。

## 6. 工程结构、打包与依赖管理

企业级项目的要求不只是“**本地能跑**”：它还要能被安装、被测试、被复现、被发布，并且让新成员一眼看清模块边界。现代 Python 项目通常把**目录结构、依赖声明、工具配置**集中到 `pyproject.toml` 和一个锁文件里。

### 6.1 标准目录结构

推荐 `src` 布局：源码放在 `src/` 下，测试、脚本和配置在仓库根目录分开管理。

```tree
myproject/
├── pyproject.toml          # 项目元数据、依赖、工具配置
├── uv.lock                 # 锁定完整依赖树，提交到版本库
├── .python-version         # 固定解释器版本
├── .env.example            # 环境变量示例，不含真实密钥
├── README.md
├── src/
│   └── mypkg/
│       ├── __init__.py
│       ├── domain/         # 实体、值对象、领域接口
│       ├── application/    # 用例编排
│       ├── infrastructure/ # 数据库、HTTP、消息等适配器
│       └── interfaces/     # API、CLI、消费者等入口
├── tests/
│   ├── unit/
│   └── integration/
├── scripts/                # 迁移、运维等一次性脚本
└── docs/
```

`src` 布局的关键好处是“**未安装就无法从仓库根目录误导入**”：测试和 CI 跑的是“**安装后的包**”，与用户环境一致。`tests/` 按 `src` 的结构镜像，例如 `tests/unit/domain/test_order.py` 对应 `src/mypkg/domain/order.py`。

> [!TIP]
> 目录既可以按业务能力划分（`billing/`、`catalog/`），也可以按技术分层；大型项目通常先按业务模块切分，再在每个模块内部横向分层，避免出现一个什么都往里塞的 `utils/`。

### 6.2 分层与依赖方向

企业项目最常见的分层是「领域 → 应用 → 基础设施/接口」，依赖只能从外向内：

[width(19,38,43)]

| 层               | 职责                               | 依赖规则                               |
| :--------------- | :--------------------------------- | :------------------------------------- |
| `domain`         | 实体、值对象、领域服务、仓储接口   | 纯 Python，不依赖框架、数据库和网络    |
| `application`    | 用例编排、事务边界、权限检查       | 依赖 `domain`，通过接口调用外部能力    |
| `infrastructure` | 数据库、HTTP、消息队列、缓存适配器 | 实现 `domain`/`application` 定义的端口 |
| `interfaces`     | FastAPI、CLI、消费者、定时任务     | 负责组装依赖，调用 `application`       |

核心规则是“**内层不导入外层**”：`domain` 不应该 `import sqlalchemy`，`application` 不应该直接连数据库。数据库细节通过 Protocol（端口）注入，换实现时不影响业务代码：

```py
# domain/ports.py
from typing import Protocol

from .order import Order


class OrderRepository(Protocol):
    def save(self, order: Order) -> None: ...
    def get(self, order_id: str) -> Order | None: ...
```

```py
# infrastructure/sql_repo.py
class SqlOrderRepository:
    def __init__(self, session):
        self.session = session

    def save(self, order):
        self.session.add(order)
        self.session.commit()

    def get(self, order_id):
        return self.session.get(OrderModel, order_id)
```

小项目不必强行拆四层；但“业务代码不直接依赖数据库/框架”这条规则，从第一天就该守住。

### 6.3 `pyproject.toml`：单一事实来源

构建后端、项目元数据、依赖、入口点和工具配置都写在 `pyproject.toml`，不再维护 `setup.py`、`setup.cfg`、`.flake8` 等多套配置：

```toml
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

几个关键点：

- `dependencies` 写“**兼容范围**”，锁文件负责精确版本；两者分工明确。
- `[project.optional-dependencies]` 是运行时可选的额外能力（如 `postgres`）；`[dependency-groups]` 是开发依赖（PEP 735），不会进发行包。
- `[project.scripts]` 定义控制台入口点，安装后执行 `mypkg` 等价于调用 `mypkg.interfaces.cli:main()`。
- `requires-python` 要和 `.python-version`、CI 矩阵保持一致。

### 6.4 依赖与可复现环境

现代项目用锁文件保证“**本地能跑、CI 能跑、生产也能跑**”。以 `uv` 为例，它同时管理解释器、虚拟环境、依赖和锁文件：

```bash
uv python install 3.12
uv init --package mypkg
uv add pydantic pydantic-settings structlog
uv add --dev pytest pytest-cov ruff mypy pre-commit

uv sync --frozen      # 严格按 uv.lock 安装
uv run pytest         # 在项目环境里执行命令
uv run ruff check .
```

`uv.lock` 要提交到版本库；CI 和 Docker 构建用 `uv sync --frozen`，确保锁文件与依赖声明一致，不一致直接失败。`.venv/` 不提交，团队成员和 CI 各自生成。

`pip` + `requirements.txt` 仍然可用，但 `pip freeze` 只记录当前环境，不区分直接依赖和传递依赖。需要复现时优先锁文件；没有 uv 时至少用 `pip-tools` 生成锁定后的 `requirements.txt`。

### 6.5 质量工具与 CI

企业项目通常把检查自动化，不依赖人工记忆：

- **ruff**：lint + format，覆盖风格、导入排序、常见错误和现代化改写。
- **mypy / pyright**：静态类型检查，公开 API 必须有注解。
- **pytest + coverage**：单元测试与集成测试分开，CI 里跑覆盖率。
- **pre-commit**：提交前自动跑 ruff、格式化和敏感信息扫描。
- **CI**：每次 push/PR 都跑同一套命令，避免“本地过了、CI 挂了”。

```yaml
name: ci

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v5
      - run: uv sync --frozen
      - run: uv run ruff check .
      - run: uv run ruff format --check .
      - run: uv run mypy
      - run: uv run pytest
```

CI 里不要用不带 `--frozen` 的 `uv sync`，也不要现场 `pip install` 未锁定的包；那会把“**可复现**”变成“**碰运气**”。

### 6.6 配置与密钥：12-Factor

配置从环境变量读取，代码里只保留默认值和类型声明。`pydantic-settings` 可以在启动时完成解析和校验，缺关键配置直接失败：

```py
# mypkg/config.py
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file='.env',
        env_prefix='APP_',
        extra='ignore',
    )

    database_url: str
    redis_url: str = 'redis://localhost:6379/0'
    debug: bool = False


settings = Settings()
```

约定：

- `.env` 只用于本地开发，加入 `.gitignore`；提交 `.env.example` 说明需要哪些变量。
- 生产环境的密钥放 CI/CD 变量或密钥管理服务，不写进镜像、不写进日志。
- 配置在进程启动时一次性加载并校验，不要在各处随手 `os.getenv`。

### 6.7 日志与可观测性

日志面向机器解析：生产环境输出 JSON，带时间、级别、请求 ID/trace ID 和关键业务字段。`structlog` 能统一本地可读输出和生产 JSON：

```py
import structlog

log = structlog.get_logger()

log.info('order.created', order_id=order.id, amount_cents=order.amount_cents)
```

规则：

- 用结构化字段而不是拼接字符串，方便检索和聚合。
- 记录“**发生了什么 + 关键上下文**”，不要打印完整请求体、密码、token 和身份证号。
- 服务入口生成 `request_id`，沿调用链透传；跨服务用 OpenTelemetry 把 trace 串起来。
- 指标（QPS、延迟、错误率）和日志分开建设，别只靠日志做监控。

### 6.8 打包、发布与部署

发布前确认版本号、变更日志和入口点。`uv build` 生成 wheel 和 sdist，`uv publish` 发布到私有源或 PyPI；库项目先发 TestPyPI 验证，再发正式源。版本遵循语义化版本：不兼容变更升主版本，新增能力升次版本，修复升补丁版本。

服务类项目通常打包成镜像。多阶段构建 + 非 root 用户 + 锁文件安装是最小要求：

```dockerfile
FROM python:3.12-slim AS builder

WORKDIR /app
COPY pyproject.toml uv.lock README.md ./
RUN pip install --no-cache-dir uv \
 && uv sync --frozen --no-dev --no-install-project

COPY src ./src
RUN uv sync --frozen --no-dev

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

包内自带模板、词表或默认配置时，用 `importlib.resources` 读取，不要用 `__file__` 拼路径：

```py
from importlib.resources import files

text = (files('mypkg') / 'templates' / 'mail.txt').read_text(encoding='utf-8')
```

需要真实文件系统路径时用 `as_file()` 包一层；安装成 wheel 或 zip 后也能正常定位资源。

多个服务或库放在同一个仓库时，用 workspace 共享一个锁文件（以 uv 为例）：

```toml
[tool.uv.workspace]
members = ["packages/*", "services/*"]
```

内部包之间通过 `[tool.uv.sources]` 声明 `workspace = true`，避免在仓库里复制版本号或写相对路径依赖。

## 7. 标准库模块地图

[width(15,85)]

| 领域       | 常用模块                                                          |
| :--------- | :---------------------------------------------------------------- |
| 系统与路径 | `os`、`sys`、`pathlib`、`shutil`、`glob`、`tempfile`              |
| 时间日期   | `datetime`、`time`、`zoneinfo`、`calendar`                        |
| 数据格式   | `json`、`csv`、`tomllib`、`configparser`、`xml.etree.ElementTree` |
| 文本与模式 | `re`、`string`、`textwrap`、`difflib`                             |
| 容器与算法 | `collections`、`heapq`、`bisect`、`itertools`、`functools`        |
| 数学与随机 | `math`、`statistics`、`random`、`decimal`、`fractions`            |
| 并发       | `threading`、`multiprocessing`、`concurrent.futures`、`asyncio`   |
| 网络       | `urllib.request`、`http.client`、`socket`、`ssl`                  |
| 进程与文件 | `subprocess`、`signal`、`io`、`mmap`                              |
| 日志与调试 | `logging`、`traceback`、`pdb`、`timeit`、`unittest`               |
| 命令行     | `argparse`、`shlex`、`getopt`                                     |
| 类型与建模 | `typing`、`dataclasses`、`enum`、`abc`、`collections.abc`         |

第三方库通常在这些标准库之上补足能力：`requests` 替代 `urllib`，`pydantic` 做数据校验，`pytest` 替代 `unittest`。先查标准库，确认不够再引入依赖。

## 8. 常见问题 (FAQ) 与 避坑指南

### 8.1 `from module import name` 之后，为什么修改 `module.name` 不影响已导入的 `name`？

`from ... import` 是把模块里的名字复制到当前命名空间，两边各自绑定；之后模块里重新赋值只改变模块自己的名字。需要跟随变化就 `import module` 再用 `module.name` 访问。

```python
import math
from math import sqrt

math.sqrt = lambda x: -1
print(sqrt(4))  # 2.0，导入时已经绑定了原函数
```

### 8.2 为什么直接运行包里的文件会报 `attempted relative import with no known parent package`？

相对导入依赖 `__package__`，直接 `python pkg/module.py` 时该文件是 `__main__`，没有包上下文。要么从项目根目录用 `python -m pkg.module`，要么在入口文件里改用绝对导入。

```shell
python -m shop.cli    # 有包上下文，相对导入可用
python shop/cli.py    # 没有包上下文，相对导入报错
```

### 8.3 一个模块为什么会被执行两次？

同一个文件既作为脚本运行（`__name__ == '__main__'`）又被别的模块以模块名导入时，会在 `sys.modules` 里存在两份，模块级代码执行两次。把副作用放进 `if __name__ == '__main__':`，运行方式统一用 `python -m`。

:::code-group

```py [greet.py]
if __name__ == '__main__':
    main()
```

:::

### 8.4 `__all__` 能阻止外部访问私有名字吗？

不能。`__all__` 只控制 `from module import *` 时导出哪些名字；单下划线 `_name` 是约定，双下划线会触发名称改写，但它们都不是访问控制。真正的隔离靠模块和包的边界。

:::code-group

```py [utils.py]
__all__ = ['format_price']

def format_price(amount):
    return f'¥{amount:.2f}'

def _round(amount):
    return round(amount)

# from utils import * 只导入 format_price，但 _round 仍可显式导入
```

:::
