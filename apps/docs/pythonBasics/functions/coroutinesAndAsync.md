---
outline: [2, 3]
---

# 协程与异步语法 (Coroutines and Async Syntax)

`async` 与 `await` 不是某个第三方框架的黑魔法，而是 Python 语言内置的**协作式挂起与恢复语法**。它允许函数在等待网络或磁盘响应时主动暂停并交出线程控制权，同时把迭代协议与上下文协议扩展为 `async for` 和 `async with`，构成了现代异步 Web 后端（FastAPI）与大模型流式调用的语法底座。

> [!TIP] 相关阅读
> 同步暂停与恢复的语法基础见 [生成器](/pythonBasics/functions/generators)；资源进入与清理协议见 [上下文管理器](/pythonBasics/functions/contextManagers)；包装异步函数的写法见 [装饰器](/pythonBasics/functions/decorators)；事件循环的高层并发调度工具箱（`TaskGroup`、`timeout`、`Semaphore`、`Queue`）见标准库 [异步 I/O (asyncio)](/pythonBasics/standardLibrary/concurrency/asyncio)。

## 1. 为什么需要协程：阻塞等待 vs 协作式挂起

在同步代码中，发起一次数据库查询或大模型 HTTP 请求时，当前线程只能原地傻等响应返回，期间既不能处理其他用户的请求，也白白占着操作系统线程内存。

协程采用**单线程内的协作式多任务**：当代码运行到 `await` 表达式时，当前协程把局部变量和执行位置保存在对象里**主动挂起**，让同一个线程立刻去执行其他已就绪的协程；等底层 I/O 完成后，再从刚才挂起的那一行继续往下跑。

[width(13,34,53)]

| 对比维度     | 同步阻塞函数（`def`）                  | 异步协程（`async def` + `await`）                  |
| :----------- | :------------------------------------- | :------------------------------------------------- |
| **等待行为** | 占住整个线程直到 I/O 返回。            | 在 `await` 处挂起当前协程，线程去跑别的任务。      |
| **切换时机** | 操作系统抢占式切换线程，随时可能打断。 | **显式协作式切换**：只有遇到 `await` 才让出。      |
| **资源开销** | 每线程需 MB 级栈内存，上千并发成本高。 | 每个协程只是轻量 Python 对象，轻松支撑上万连接。   |
| **核心禁忌** | 不适合高并发长耗时网络等待。           | 协程内部**严禁调用同步阻塞 I/O 或 `time.sleep`**。 |

## 2. `async def`、`await` 与“函数染色”规则

### 2.1 协程函数与可等待对象（Awaitable）

用 `async def` 定义的函数称为**协程函数**。直接调用 `fetch()` **不会执行函数体内的任何一行代码**，而是立即返回一个尚未启动的**协程对象（Coroutine）**；只有把它放到 `await` 后面（或交给事件循环调度），函数体才会真正推进：

```python
import asyncio

async def fetch_greeting(name: str) -> str:
    # 模拟非阻塞异步 I/O 等待，期间主动交出线程控制权
    await asyncio.sleep(0.01)
    return f'你好，{name}'

async def main() -> None:
    # 直接调用只创建协程对象，此时函数体一行都还没执行
    coro = fetch_greeting('Ada')
    print(type(coro).__name__)  # coroutine

    # await 驱动协程运行直到返回，并解包拿到最终的 str 结果
    result = await coro
    print(result)               # 你好，Ada

asyncio.run(main())
```

能放在 `await` 后面的对象统称为**可等待对象（Awaitable）**，日常开发主要遇到三类：

- **协程对象（Coroutine）**：调用 `async def` 函数得到的返回值；
- **任务（`asyncio.Task`）**：已被排入事件循环后台并发运行的协程包装器；
- **期物（`asyncio.Future`）**：代表“将来某个时刻会填上结果”的底层占位对象（任何实现了 `__await__` 魔术方法的自定义对象也都属于 Awaitable）。

### 2.2 异步的“函数染色”边界

`await` 关键字**只能写在 `async def` 函数体内部**；在普通同步 `def` 函数里直接写 `await` 会当场触发 `SyntaxError`：

```py
def bad_caller():
    # 普通 def 函数没有挂起状态机，直接写 await 会触发编译期语法错误
    return await fetch_greeting('Ada')  # SyntaxError: 'await' outside async function
```

这在工程上被称为**函数染色（Function Coloring）**：一旦最底层的数据库驱动或 HTTP 客户端是异步的，调用它的 Service 层、路由层就必须一路声明为 `async def` 并用 `await` 衔接。从同步世界跨入异步世界的唯一标准入口，是在程序最顶层调用一次 `asyncio.run(main())` 启动事件循环（FastAPI / Uvicorn 则由服务器替你启动了顶层事件循环，所以路由函数可以直接写 `async def`）。

## 3. 四种函数形态全景辨析（同步/异步 × 返回/生成）

进入 FastAPI 后端与大模型流式开发后，代码库里会同时出现普通函数、生成器、协程和异步生成器。按“**是否支持异步挂起（`async`） × 一次返回还是流式多次产出（`yield`）**”划分为四个象限，调用方式便一目了然：

[width(16,21,20,43)]

| 函数形态       | 语法特征               | 调用 `fn()` 立即得到   | 驱动与消费方式 / 典型工程场景                                                  |
| :------------- | :--------------------- | :--------------------- | :----------------------------------------------------------------------------- |
| **普通函数**   | `def` + `return`       | 最终返回值             | 直接 `res = fn()`；纯内存计算、数据清洗校验。                                  |
| **生成器函数** | `def` + `yield`        | 同步生成器 `Generator` | `for x in fn():` 或 `next()`；大文件逐行流、同步依赖资源清理。                 |
| **协程函数**   | `async def` + `return` | 协程对象 `Coroutine`   | **`res = await fn()`**；异步查数据库、非流式单次调大模型接口。                 |
| **异步生成器** | `async def` + `yield`  | 异步生成器 `AsyncGen`  | **`async for x in fn():`** 或 `await anext()`；**大模型 SSE 打字机流式输出**。 |

```python
import asyncio
import inspect

# 1. 普通同步函数：调用立即执行到底并返回结果
def sync_calc(x: int) -> int:
    return x * 2

# 2. 同步生成器函数：含 yield，调用返回同步生成器
def sync_stream(n: int):
    for i in range(n):
        yield f'chunk-{i}'

# 3. 异步协程函数：async def + return，需用 await 驱动拿单次返回值
async def async_fetch(prompt: str) -> str:
    await asyncio.sleep(0)
    return f'完整回答:{prompt}'

# 4. 异步生成器函数：async def + yield，需用 async for 逐项拉取流数据
async def async_llm_stream(prompt: str):
    for token in ('你好', '，', prompt):
        await asyncio.sleep(0)
        yield token

async def main() -> None:
    print(sync_calc(21))                              # 42
    print(list(sync_stream(2)))                       # ['chunk-0', 'chunk-1']
    print(await async_fetch('Python'))                # 完整回答:Python
    print([t async for t in async_llm_stream('AI')])  # ['你好', '，', 'AI']

    # 运行时框架借助 inspect 精确区分协程函数与异步生成器函数
    print(inspect.iscoroutinefunction(async_fetch))       # True
    print(inspect.isasyncgenfunction(async_llm_stream))   # True

asyncio.run(main())
```

## 4. 异步迭代与异步生成器：`async for`

当“**每取下一条数据都需要等待一次网络 I/O**”(例如按页异步拉取远程接口、消费 Redis 异步消息流、逐 Token 读取大模型流式响应)时，同步的`__iter__`/`__next__`无法在内部`await`，于是有了**异步迭代协议**：

- **`__aiter__(self)`**：返回异步迭代器对象；
- **`async def __anext__(self)`**：返回一个可等待的协程，产出下一个值，耗尽时抛出 **`StopAsyncIteration`**。

日常开发中几乎不需要手写这两个魔术方法，直接用 **`async def` + `yield`** 定义异步生成器即可自动实现该协议，配合 `async for`、内置 `aiter()` / `anext()` 以及**异步推导式**消费：

```python
import asyncio

async def stream_pages(total_pages: int):
    for page in range(1, total_pages + 1):
        await asyncio.sleep(0)  # 模拟异步请求下一页接口
        yield f'第{page}页数据'

async def main() -> None:
    # 1. 标准消费方式：每次迭代隐式 await 下一次 yield，不阻塞事件循环
    items: list[str] = []
    async for data in stream_pages(2):
        items.append(data)
    print(items)  # ['第1页数据', '第2页数据']

    # 2. 异步列表推导式：一行收集异步流并支持 if 过滤
    filtered = [d async for d in stream_pages(3) if '2' not in d]
    print(filtered)  # ['第1页数据', '第3页数据']

    # 3. 手动单步拉取：anext 支持传入耗尽时的默认值，避免捕获 StopAsyncIteration
    agen = aiter(stream_pages(1))
    print(await anext(agen), await anext(agen, '已耗尽'))  # 第1页数据 已耗尽

asyncio.run(main())
```

## 5. 异步上下文管理器：`async with`

当资源的“**建立**”与“**释放**”本身就是异步网络操作（例如从连接池异步获取并归还数据库连接 `AsyncSession`、提交或回滚异步事务、优雅关闭 `httpx.AsyncClient`）时，普通的 `with` 无法在 `__enter__` / `__exit__` 里 `await`。

`async with` 对应 **`__aenter__` / `__aexit__`** 两个协程魔术方法；同样可以用标准库 `@contextlib.asynccontextmanager` 配合 `yield` 快速编写（FastAPI 管理全局启动与关闭的 `lifespan` 函数正是这个写法）：

```python
import asyncio
from contextlib import asynccontextmanager

@asynccontextmanager
async def async_db_session(dsn: str):
    # yield 之前对应 __aenter__：可执行异步握手建连
    await asyncio.sleep(0)
    conn = {'dsn': dsn, 'closed': False}
    try:
        yield conn
    finally:
        # yield 之后对应 __aexit__：即使块内抛异常，也能 await 异步归还或关闭连接
        await asyncio.sleep(0)
        conn['closed'] = True

async def main() -> None:
    async with async_db_session('postgresql+asyncpg://localhost/app') as db:
        print('使用中:', db['closed'])  # 使用中: False
    print('离开后:', db['closed'])      # 离开后: True

asyncio.run(main())
```

## 6. 从“顺序 `await`”到“真正并发”

`await coro` 的语义是“**挂起当前协程，直到 `coro` 跑完拿到结果后再继续下一行**”。因此连续写两行 `await` 依然是**严格串行**的；只有把多个协程同时排入事件循环（如 `asyncio.gather` 或 `asyncio.TaskGroup`），它们的网络等待时间才会真正重叠：

```python
import asyncio
import time

async def io_job(delay: float) -> float:
    await asyncio.sleep(delay)
    return delay

async def main() -> None:
    # 写法 A：连续逐行 await -> 串行等待（总耗时约 0.05 + 0.05 = 0.10s）
    t0 = time.perf_counter()
    await io_job(0.05)
    await io_job(0.05)
    seq_ms = (time.perf_counter() - t0) * 1000

    # 写法 B：同时排入事件循环 -> 并发重叠等待（总耗时约 max(0.05, 0.05) = 0.05s）
    t1 = time.perf_counter()
    await asyncio.gather(io_job(0.05), io_job(0.05))
    conc_ms = (time.perf_counter() - t1) * 1000

    print(conc_ms < seq_ms)  # True（并发耗时显著短于串行相加）

asyncio.run(main())
```

## 7. 常见问题 (FAQ) 与 避坑指南

### 7.1 为什么 `async def` 函数里加了 `yield`，再用 `await` 调用就报 `TypeError`？

函数体里只要出现 `yield`，Python 编译器就会将它标记为**异步生成器函数**而非协程函数。调用它返回的是 `async_generator` 对象（没有实现 `__await__`），直接 `await` 会报 `TypeError: object async_generator can't be used in 'await' expression`。消费异步生成器必须改用 `async for item in fn():` 或 `await anext(fn())`。

### 7.2 类的 `__init__` 不能写成 `async def`，对象初始化需要异步 I/O 怎么办？

Python 规定 `__init__` 必须同步返回 `None`。当构造客户端或加载远程模型配置必须 `await` 时，工程标准惯用法是保持 `__init__` 只做纯内存属性赋值，另外提供一个 `@classmethod async def create(cls, ...)` **异步工厂方法**（或者将该类设计为 `async with Client() as c:` 在 `__aenter__` 中建立连接）：

```python
import asyncio

class AsyncSearchClient:
    def __init__(self, endpoint: str, token: str) -> None:
        # __init__ 只做纯内存保存，不做任何网络请求
        self.endpoint = endpoint
        self.token = token

    @classmethod
    async def create(cls, endpoint: str) -> 'AsyncSearchClient':
        # 异步获取访问令牌后再实例化返回
        await asyncio.sleep(0)
        return cls(endpoint=endpoint, token='fetched-jwt')

async def main() -> None:
    client = await AsyncSearchClient.create('https://api.example.com')
    print(client.token)  # fetched-jwt

asyncio.run(main())
```

### 7.3 忘记写 `await` 时为什么没抛异常，只打印 `RuntimeWarning: coroutine was never awaited`？

因为 `coro = fetch()` 在语法上只是“**创建并拿到一个协程对象**”（就像调用生成器函数只拿到生成器对象一样合法），比如你可能稍后才把它传给 `asyncio.create_task(coro)`。但如果直到这个协程对象被垃圾回收时都没人驱动过它，解释器就会发出 `RuntimeWarning` 提醒你漏写了 `await`，此时函数体内的逻辑从未执行过。

```python
import asyncio

async def fetch(log: list[str]) -> str:
    # 只有被 await 或交给事件循环调度时，函数体才会真正执行
    await asyncio.sleep(0)
    log.append('executed')
    return 'ok'

async def main() -> None:
    log: list[str] = []

    # 误区：漏写 await，返回的协程对象未驱动即被丢弃，回收时触发 RuntimeWarning
    fetch(log)  # RuntimeWarning: coroutine 'fetch' was never awaited
    print(log)  # []（函数体从未执行）

    # 正确写法 1：直接 await 驱动协程执行并获取结果
    print(await fetch(log), log)  # ok ['executed']

    # 正确写法 2：先拿到协程对象，稍后交给 create_task 调度执行
    coro = fetch(log)
    task = asyncio.create_task(coro)
    print(await task, log)  # ok ['executed', 'executed']

asyncio.run(main())
```

### 7.4 消费异步生成器中途 `break` 退出时，怎么确保它里面的 `finally` 立刻清理？

在 `async for` 循环中途 `break` 或抛异常跳出时，异步生成器的 `finally` 清理块（如关闭底层 HTTP 流式连接）可能会延迟到垃圾回收时才触发。在 Python 3.10+ 中，推荐使用 `contextlib.aclosing()` 包住异步生成器，保证离开代码块瞬间立即执行 `await agen.aclose()`：

```python
import asyncio
from contextlib import aclosing

async def token_stream():
    try:
        for tok in ('A', 'B', 'C'):
            await asyncio.sleep(0)
            yield tok
    finally:
        print('流连接已立即释放')

async def main() -> None:
    # aclosing 保证即使中途 break 停止生成，也会立即触发异步生成器的 finally 清理
    async with aclosing(token_stream()) as stream:
        async for t in stream:
            print('收到:', t)
            if t == 'A':
                break

asyncio.run(main())
```
