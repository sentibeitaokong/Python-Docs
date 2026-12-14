---
outline: [2, 3]
---

# 结构化日志与链路追踪 (Loguru & Structlog)

在异步高并发后端中，几十个用户的请求在同一线程的事件循环中交错挂起与恢复，单纯输出一句文本日志根本分不清哪行报错属于哪个请求。实际工程中通常在理解标准库 `logging` 的基础上，引入开箱即用的 **`Loguru`** 或云原生结构化日志库 **`Structlog`**，并结合标准库 **`contextvars`** 实现跨异步协程的 `request_id` 全链路自动追踪。

> [!TIP] 相关阅读
> 标准库 Logger/Handler/Level 与传播机制（Uvicorn 与 SQLAlchemy 的底座）见 [日志 (logging)](/pythonBasics/standardLibrary/loggingAndCli/logging)；协程并发交错调度原理见 [异步 I/O (asyncio)](/pythonBasics/standardLibrary/concurrency/asyncio)；唯一请求追踪号生成见 [唯一标识 (uuid & secrets)](/pythonBasics/standardLibrary/timeAndMath/uuidAndSecrets)。

## 1. 模块概览

标准库 `logging` 是整个 Python 生态的通用底座，但手写 Formatter、轮转 Handler、异常变量捕获以及异步上下文注入的样板代码较重。现代工程有两条主流实践路线：

- **路线 A（快速交付首选）：`Loguru`** —— 零配置开箱即用，一行 `logger.add()` 同时搞定按大小/时间轮转、旧日志压缩、异常局部变量现场回放以及 `serialize=True` JSON 输出。
- **路线 B（云原生微服务首选）：`Structlog`** —— 从源头把日志当成**结构化键值字典**（如 `log.info('llm_called', model='gpt-4o', tokens=512, cost_ms=820)`），通过处理器管线（Processors）在本地渲染成彩色对齐文本、在线上直接输出扁平 JSON 供 ELK / Loki / Datadog 检索。

```bash
# 按团队选型二选一安装即可（中小型 FastAPI / AI 项目常选 loguru；大型云原生项目常选 structlog）
uv add loguru
# 或
uv add structlog
```

[width(26,20,54)]

| 方案                 | 核心优势                     | 适用场景与取舍                                                       |
| :------------------- | :--------------------------- | :------------------------------------------------------------------- |
| 标准库 `logging`     | 零依赖，所有三方库的公共底座 | 编写开源库必用；写大型业务应用需自行封装 JSON Formatter。            |
| `Loguru`             | 零样板代码，内置轮转与诊断栈 | 单体/中大型 FastAPI 与 AI 应用极省心，需配拦截器接管 Uvicorn 日志。  |
| `Structlog`          | 原生键值事件模型，管线极灵活 | 多服务日志采集、重度依赖按字段（`user_id`/`tokens`）聚合分析的系统。 |
| 标准库 `contextvars` | 协程级隔离的上下文变量存储   | **异步链路追踪核心**：让同一请求的日志自动携带同一个 `request_id`。  |

> [!NOTE]
> 本站浏览器内置的 Pyodide 包含官方标准库 `contextvars` 与 `logging`（`2.4` 节可直接在线运行），第三方包 `loguru` 与 `structlog` 示例请在本地执行 `uv add` 后运行。

## 2. 基础使用

### 2.1 `Loguru`：一行配置轮转、压缩与异常现场诊断

`Loguru` 全局只需直接 `from loguru import logger`，无需到处写 `getLogger(__name__)`。它使用 `{}` 风格延迟格式化，且 `logger.add()` 原生内置了文件切分、过期清理与多线程/异步安全队列 `enqueue=True`：

```python
import sys
from loguru import logger

# 移除默认终端 handler，重新按需定制终端与轮转文件输出
logger.remove()
logger.add(sys.stderr, level='INFO')
# 满 50 MB 自动切分新文件，保留最近 14 天，历史文件自动压成 .gz，enqueue=True 异步后台写入不阻塞协程
logger.add(
    'logs/app_{time:YYYY-MM-DD}.log',
    rotation='50 MB',
    retention='14 days',
    compression='gz',
    enqueue=True,
    encoding='utf-8',
)

# 使用 {} 占位符传参，而非提前拼成字符串
logger.info('知识库分块完成 doc_id={} chunks={}', 'doc_42', 18)
```

排障时，`logger.exception()`（开启 `diagnose=True` 时）会直接把报错堆栈每一帧的**局部变量当前值**打印出来；⚠️ **注意生产环境务必显式设 `diagnose=False`**，防止异常堆栈把局部变量里的用户密码或 API Key 打进日志文件！

### 2.2 `Loguru` 绑定结构化字段与 JSON 输出

通过 `logger.bind(**kwargs)` 可以派生出携带固定业务上下文字段的子 logger；线上容器采集时开启 `serialize=True` 即可输出包含 `extra` 字典的 JSON 行：

```python
import sys
from loguru import logger

logger.remove()
# serialize=True 将每条日志连同 extra 绑定字段序列化为单行 JSON
logger.add(sys.stdout, level='INFO', serialize=True)

# bind 返回携带额外上下文的新视图，不污染全局 logger
chat_log = logger.bind(user_id=1001, model='gemini-2.5-pro')
chat_log.info('收到对话请求')
```

### 2.3 `Structlog`：面向键值事件的结构化日志

如果你常在监控后台搜“**过去 1 小时 `model='gpt-4o'` 且 `latency_ms > 5000` 的请求**”，拼在消息字符串里的文本很难被索引。`Structlog` 鼓励第一个参数写简短固定的**事件名**，其余业务指标全部作为**关键字参数**传入：

```python
import structlog

# 配置处理器管线：合并上下文 -> 打上日志级别与 ISO 时间戳 -> 渲染为 JSON
structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt='iso', utc=True),
        structlog.processors.JSONRenderer(ensure_ascii=False),
    ]
)

log = structlog.get_logger()
# 输出直接是扁平标准 JSON：{"model": "gpt-4o", "tokens": 640, "event": "llm_completed", "level": "info", "timestamp": "..."}
log.info('llm_completed', model='gpt-4o', tokens=640, latency_ms=1280)
```

本地开发时，只需把最后一步 `JSONRenderer()` 换成 `structlog.dev.ConsoleRenderer()`，终端就会自动渲染出带颜色高亮、对齐极漂亮的键值对日志。

### 2.4 异步链路追踪底座：标准库 `contextvars`

在多线程模型里常用 `threading.local()` 存当前请求 ID；但在 `asyncio` 单线程事件循环中，所有请求共用**同一个操作系统线程**，`threading.local()` 会串台！Python 官方标准库 `contextvars.ContextVar` 专为协程设计：每个 `asyncio.create_task` 都会自动继承并隔离自己的上下文副本，互不干扰（此段仅用标准库，可直接点击运行）：

```python
import asyncio
from contextvars import ContextVar

# 定义协程级隔离的上下文变量，默认值为 '-'
request_id_var: ContextVar[str] = ContextVar('request_id', default='-')

async def query_db() -> None:
    # 深层函数无需在参数里传 request_id，直接从当前协程上下文读取
    await asyncio.sleep(0.02)
    print(f'[trace={request_id_var.get()}] 数据库查询完成')

async def handle_request(req_id: str) -> None:
    # 在请求入口写入当前协程的 req_id，即使多个协程并发交错也不会串台
    token = request_id_var.set(req_id)
    try:
        await query_db()
    finally:
        # 请求结束还原上下文状态
        request_id_var.reset(token)

async def main() -> None:
    # 两个请求在同一线程内并发交错运行，各自打印出自己独立的 req-A / req-B
    await asyncio.gather(handle_request('req-A'), handle_request('req-B'))

# 注：浏览器在线运行时请将下行改为 await main()
asyncio.run(main())
```

## 3. 高频应用场景

### 3.1 FastAPI 全链路 `X-Request-ID` 中间件（`Structlog` / `Loguru` 通用）

在 FastAPI HTTP 中间件入口统一读取（或用 `uuid4` 生成）请求追踪号，存入上下文并写回响应头 `X-Request-ID`。前端一旦报错，拿着响应头里的 ID 去日志平台一搜，该次请求途经的路由、SQL 和大模型调用耗时一目了然：

```python
import uuid
import structlog

# FastAPI HTTP 中间件典型写法示意
async def request_id_middleware(request, call_next):
    # 优先沿用上游网关传入的追踪号，没有则新生成短横线无关的 32 位十六进制 ID
    req_id = request.headers.get('X-Request-ID') or uuid.uuid4().hex

    # 清空上一轮残留并绑定当前协程全局上下文字段，后续任意模块打日志都会自动带上 request_id
    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(request_id=req_id, path=request.url.path)

    response = await call_next(request)
    # 同步写回响应头，方便前端报错弹窗展示与联调排障
    response.headers['X-Request-ID'] = req_id
    return response
```

若使用 `Loguru`，同样可以在中间件中用 `with logger.contextualize(request_id=req_id): return await call_next(request)`，其内部同样基于 `contextvars` 实现协程安全隔离！

### 3.2 用 `Loguru` 统一接管 Uvicorn 与 SQLAlchemy 的标准 `logging`

FastAPI 底层的 Uvicorn、HTTPX、SQLAlchemy 内部全部使用官方标准库 `logging`。如果不做桥接，终端会出现两套格式完全不一致的日志。定义一个薄薄的 `InterceptHandler` 挂到标准库 `root` logger 上，即可把全栈所有第三方库日志统一收拢到 `Loguru`：

```python
import logging
from loguru import logger

class InterceptHandler(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        # 将标准库级别名映射为 Loguru 级别
        try:
            level: str | int = logger.level(record.levelname).name
        except ValueError:
            level = record.levelno

        # 向上回溯调用栈，让日志准确显示业务触发文件和行号，而非 logging 内部行号
        frame, depth = logging.currentframe(), 2
        while frame and frame.f_code.co_filename == logging.__file__:
            frame = frame.f_back
            depth += 1

        logger.opt(depth=depth, exception=record.exc_info).log(level, record.getMessage())

def setup_logging() -> None:
    # 替换标准库 root logger 的处理器，接管所有第三方库输出
    logging.basicConfig(handlers=[InterceptHandler()], level=logging.INFO, force=True)
    # 针对 uvicorn 等自带独立 handler 的 logger 清空并统一交给 root 处理
    for name in ('uvicorn', 'uvicorn.error', 'uvicorn.access'):
        log = logging.getLogger(name)
        log.handlers = [InterceptHandler()]
        log.propagate = False
```

## 4. 高频属性与函数

[width(39,17,44)]

| API                                      | 用途                 | 返回值与常见坑                                                    |
| :--------------------------------------- | :------------------- | :---------------------------------------------------------------- |
| `logger.add(sink, rotation, retention)`  | 注册 Loguru 输出目标 | 生产务必设 `diagnose=False` 防敏感变量泄漏；异步开 `enqueue=True` |
| `logger.bind(**kwargs)`                  | 绑定局部业务字段     | 返回新 logger 视图；字段落入 `record['extra']`                    |
| `with logger.contextualize(**kwargs):`   | 协程级动态上下文注入 | Loguru 内置 `contextvars` 封装，`with` 块内调用链自动共享         |
| `structlog.contextvars.bind_contextvars` | 绑定协程全局键值字段 | 请求入口记得先调 `clear_contextvars()` 防止连接复用残留           |
| `JSONRenderer(ensure_ascii=False)`       | Structlog JSON 渲染  | 传 `ensure_ascii=False` 保持中文原样可读，避免转成 `\uXXXX`       |
| `ContextVar(name, default=...)`          | 声明协程隔离上下文   | 标准库内置；绝不要把可变列表/字典直接设成 `default=[]`            |

## 5. 总结

- **异步服务严禁用全局变量或 `threading.local` 存请求状态**：跨协程透传 `request_id`、`user_id` 一律使用标准库 `contextvars`（或 `Loguru.contextualize` / `Structlog.contextvars`）。
- **容器化生产环境优先输出单行标准输出（stdout）JSON**：容器编排平台（Docker / K8s）会自动收集标准输出并轮转，比在容器内写本地磁盘文件更符合 12-Factor 云原生规范。
- **日志安全红线**：绝不打印明文密码、完整 JWT 与大模型 API Key（搭配 Pydantic `SecretStr`），且线上关闭 `Loguru` 的 `diagnose=True`。

> [!TIP] 选型建议
> 独立开发者或中小团队做 FastAPI + AI 项目，选 **`Loguru`** 上手最快、心智负担最低；中大型微服务团队或重度依赖日志平台做多维指标检索（Token 消耗、延迟分位、租户审计），直接上 **`Structlog`**。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `ContextVar('tags', default=[])` 会导致不同请求的数据互相串台？

`ContextVar` 的 `default` 参数如果传入一个**可变对象**（如列表 `[]` 或字典 `{}`），所有没显式 `.set()` 过该变量的协程通过 `.get()` 拿到的都是**同一个默认列表引用**，原地 `.append()` 立刻造成跨请求数据泄漏！正确做法是设 `default=None`（或不可变空元组 `()`），写入时每次 `.set()` 一个新建的列表或字典。

### 6.2 为什么容器（Docker）里推荐打到 `sys.stdout` 而不是在容器内配置 `RotatingFileHandler`？

容器随时可能重建、扩缩容，写在容器内部文件系统里的日志文件会随容器销毁直接丢失（除非额外挂载宿主机卷，而多副本同时写同一挂载文件又会引发轮转冲突）。直接将单行 JSON 打向 `stdout`，由 Docker Daemon 或日志 Agent 统一采集，既无磁盘踩踏风险，也不会阻塞业务进程的磁盘 I/O。

### 6.3 为什么用了 `Loguru` 之后，终端里 Uvicorn 的访问日志格式还是老样子甚至重复打印？

因为 Uvicorn 启动时会自己初始化标准库 `logging.getLogger('uvicorn.access')` 并挂载自带的 `StreamHandler`。必须按 `3.2` 节那样清空 `uvicorn` 相关 logger 的原有 `handlers`、挂上 `InterceptHandler` 并将 `propagate` 设为 `False`，才能实现格式完全统一且不重复输出。
