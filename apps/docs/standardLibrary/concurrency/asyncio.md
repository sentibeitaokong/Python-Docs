---
outline: [2, 3]
---

# 异步 I/O (asyncio)

`asyncio` 用单线程事件循环调度协程，在 `await` 处挂起任务并切换执行，一个线程就能管理大量并发连接。它要求整条调用链都是异步的，任何阻塞调用都会卡住整个循环。

> [!TIP] 相关阅读
> `async/await`、`async for`、`async with` 与四种函数形态的语言层辨析见 [协程与异步语法](/pythonBasics/functions/coroutinesAndAsync)；线程模型的对比见 [线程](/standardLibrary/concurrency/threading)；CPU 密集任务应交给 [多进程与执行器](/standardLibrary/concurrency/multiprocessing)。

## 1. 模块概览

同步代码一次只能等一件事：发请求时线程被占住，读完才能做下一件。`asyncio` 把“**等待**”变成可挂起的 `await`，事件循环在同一线程内轮转多个任务，等待期间 CPU 可以去执行别的协程。

[width(15,43,42)]

| 类别       | 代表                                  | 定位                                     |
| :--------- | :------------------------------------ | :--------------------------------------- |
| 协程与入口 | `async def`、`asyncio.run`            | 定义可挂起函数，负责创建和关闭事件循环。 |
| 任务调度   | `create_task`、`gather`、`TaskGroup`  | 把协程并发排入循环，并统一等待或取消。   |
| 同步原语   | `Lock`、`Event`、`Semaphore`、`Queue` | 协程间协调，等待时不阻塞线程。           |
| 桥接与超时 | `to_thread`、`timeout`                | 包装阻塞调用，给代码块设置截止时间。     |

核心对象是协程（`async def` 定义）、`Task`（被事件循环调度的协程）、`Future`（底层结果占位符）和事件循环本身。`asyncio.run()` 负责创建循环、运行入口协程并在结束时关闭循环。调度是**协作式**的：任务只在 `await` 处让出控制权，一段没有 `await` 的长循环会独占线程。

它是标准库异步 I/O 的基石，`aiohttp`、`httpx` 的异步客户端、异步数据库驱动都跑在它之上。适合高并发网络请求、长连接、大量定时任务；纯 CPU 计算用多进程，只有同步库可用时用 `to_thread()` 或线程池。

## 2. 基础使用

### 2.1 async/await 与 asyncio.run

```py
import asyncio

# async def 定义协程函数，name: str / -> str 是类型注解
async def fetch(name: str, delay: float) -> str:
    print(name, '开始')
    await asyncio.sleep(delay)   # 挂起当前任务，交还控制权
    print(name, '结束')
    return name

# main 也是协程，-> None 表示不返回值
async def main() -> None:
    result = await fetch('A', 1)   # 顺序执行：等 A 完成才继续
    print(result)

# 程序入口只能调用一次，负责创建和关闭事件循环
asyncio.run(main())   # 创建事件循环、运行 main、关闭循环
# 输出：
# A 开始
# A 结束
# A
```

调用 `async def` 函数只返回协程对象，不会执行任何代码；`await` 才真正驱动它。`asyncio.run()` 只能在程序顶层调用一次，不能在已有事件循环里再次调用（例如 Jupyter 或另一个协程内部）。

### 2.2 `create_task` 与 `gather`：并发运行

```py
import asyncio

async def fetch(name: str, delay: float) -> str:
    print(name, '开始')
    await asyncio.sleep(delay)   # 挂起当前任务，交还控制权
    print(name, '结束')
    return name

async def main() -> None:
    # 列表推导式：为每个字符创建一个任务，任务立即排入循环
    tasks = [asyncio.create_task(fetch(n, 1)) for n in 'ABC']
    # *tasks 解包列表，把每个任务分别作为位置参数传入
    results = await asyncio.gather(*tasks)   # 并发，按输入顺序返回
    print(results)

# 三个任务同时等待，总耗时约等于最慢的一个（约 1 秒，而不是 3 秒）
asyncio.run(main())
# 输出：
# A 开始
# B 开始
# C 开始
# A 结束
# B 结束
# C 结束
# ['A', 'B', 'C']
```

`create_task()` 立即把协程排入循环，`gather()` 等待全部完成并按传入顺序返回结果；`return_exceptions=True` 会把异常当作结果收集，否则第一个异常就向外抛。任务对象要保留引用，否则可能被垃圾回收，出现“**任务凭空消失**”。需要结构化并发、整体超时或失败级联取消时，用 `TaskGroup` 配合 `asyncio.timeout()` 或指定绝对时间的 `timeout_at()`。

> [!TIP] gather 与 TaskGroup 的区别
> 两者都用于并发等待多个任务，但异常处理与任务生命周期管理差异很大：
>
> - **失败与级联取消**：`gather()` 默认在首个异常出现时直接向外抛，**不会自动取消**同组其余仍在运行的任务（容易遗留后台孤儿任务）；`TaskGroup`（Python 3.11+）只要有一个子任务失败，就会**自动取消**同组其他任务并等它们清理完毕，再把异常打包成 `ExceptionGroup` 抛出（用 `except*` 捕获）。
> - **任务编排与返回值**：`gather(*tasks)` 需一次性传入全部任务，按传入顺序直接返回结果列表；`TaskGroup` 允许在 `async with` 块内动态调用 `tg.create_task()` 新增任务，退出块时保证全部完成，再通过各任务的 `t.result()` 取结果。
> - **选型建议**：Python 3.11+ 的新代码优先用 `TaskGroup`；需要兼容 3.10 及更早版本，或希望“**部分任务失败时其余继续跑完，并把异常作为结果一起收集**”（`return_exceptions=True`）时，用 `gather()`。

### 2.3 事件循环、协程、Task 与 Future

[width(19,15,66)]

| 概念                   | 角色定位             | 与其他对象的关系                                                                |
| :--------------------- | :------------------- | :------------------------------------------------------------------------------ |
| 事件循环（Event Loop） | 单线程调度器         | 负责驱动所有已注册的 `Task` 与 I/O 回调，由 `asyncio.run()` 创建并关闭。        |
| 协程（Coroutine）      | 可挂起的函数调用     | 调用 `async def` 函数得到协程对象；必须被 `await` 或包装成 `Task` 才会执行。    |
| `Task`                 | 被事件循环调度的协程 | `create_task()` 把协程包装成 `Task` 并立即排入循环，可并发运行与取消。          |
| `Future`               | 底层异步结果占位符   | `Task` 是 `Future` 的子类；日常业务直接用协程与 `Task`，很少手动创建 `Future`。 |

日常开发可以按“**定义协程 → 用 `create_task` / `TaskGroup` 变成任务 → 交给事件循环调度**”来理解。`Future` 主要用于把回调式底层 API 桥接到 `await` 语法：

```py
import asyncio

async def greet() -> str:
    await asyncio.sleep(0.05)
    return 'hello'

async def main() -> None:
    loop = asyncio.get_running_loop()          # 获取当前正在运行的事件循环

    coro = greet()                             # 调用协程函数只得到协程对象，尚未执行
    task = asyncio.create_task(coro)           # 包装为 Task 并立即排入事件循环调度
    print(isinstance(task, asyncio.Future))    # True（Task 是 Future 的子类）

    # Future 是底层结果占位符，常用于将回调式 API 桥接到 await
    fut: asyncio.Future[str] = loop.create_future()
    loop.call_later(0.05, fut.set_result, 'from future')

    print(await task, '|', await fut)          # hello | from future

asyncio.run(main())
```

### 2.4 超时控制：`wait_for` 与 `timeout`

```py
import asyncio

async def slow_job() -> str:
    await asyncio.sleep(2)   # 模拟耗时 2 秒的异步 I/O
    return '完成'

async def main() -> None:
    # wait_for 给单个可等待对象设超时，超时会自动取消任务并抛 TimeoutError
    try:
        await asyncio.wait_for(slow_job(), timeout=0.5)
    except TimeoutError:
        print('wait_for 超时')   # wait_for 超时

    # timeout（Python 3.11+）用上下文管理器给整段异步代码块设截止时间
    try:
        async with asyncio.timeout(0.5):
            await slow_job()
    except TimeoutError:
        print('timeout 超时')    # timeout 超时

asyncio.run(main())
```

`asyncio.wait_for()` 适合给单个协程加时限，兼容所有 Python 3 版本；Python 3.11+ 新增的 `asyncio.timeout()` 可以把多次 `await` 放进同一个时间预算里，代码更清晰。两者在超时后都会取消内部未完成的任务并抛出 `TimeoutError`。

### 2.5 结构化并发：`TaskGroup`

```py
import asyncio

async def worker(name: str, delay: float) -> str:
    await asyncio.sleep(delay)   # 模拟异步等待
    return f'{name} 完成'

async def main() -> None:
    # TaskGroup（Python 3.11+）保证退出 async with 时所有子任务都已结束
    async with asyncio.TaskGroup() as tg:
        t1 = tg.create_task(worker('A', 0.2))
        t2 = tg.create_task(worker('B', 0.1))

    # 离开块后任务一定已完成，可直接用 result() 取返回值
    print(t1.result(), t2.result())   # A 完成 B 完成

asyncio.run(main())
```

`TaskGroup` 是 Python 3.11+ 推荐的并发写法：所有子任务的生命周期都绑定在 `async with` 块内，不会遗留“**孤儿任务**”。一旦任意子任务抛出异常，`TaskGroup` 会自动取消同组其他任务，并将异常打包为 `ExceptionGroup` 抛出（可用 `except*` 按类型捕获）：

```py
import asyncio

async def fail_fast() -> None:
    await asyncio.sleep(0.05)
    raise ValueError('参数非法')

async def long_worker() -> None:
    try:
        await asyncio.sleep(10)
    except asyncio.CancelledError:
        print('同组任务被自动取消')
        raise

async def main() -> None:
    # except*（Python 3.11+）按异常类型拆解 TaskGroup 抛出的 ExceptionGroup
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(fail_fast())
            tg.create_task(long_worker())
    except* ValueError as eg:
        print('捕获异常:', [str(e) for e in eg.exceptions])

asyncio.run(main())
# 输出：
# 同组任务被自动取消
# 捕获异常: ['参数非法']
```

### 2.6 阻塞桥接 `to_thread` 与并发限流 `Semaphore`

```py
import asyncio
import time

def blocking_io(task_id: int) -> str:
    # 同步阻塞调用，直接写在协程里会卡住事件循环
    time.sleep(0.2)
    return f'任务 {task_id} 完成'

async def run_limited(sem: asyncio.Semaphore, task_id: int) -> str:
    # Semaphore 限制同时进入临界区的协程数量，防止压垮下游
    async with sem:
        # to_thread 把阻塞函数丢到默认线程池执行，避免阻塞事件循环
        return await asyncio.to_thread(blocking_io, task_id)

async def main() -> None:
    sem = asyncio.Semaphore(2)   # 最多同时运行 2 个任务
    async with asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(run_limited(sem, i)) for i in range(4)]
    print([t.result() for t in tasks])
    # ['任务 0 完成', '任务 1 完成', '任务 2 完成', '任务 3 完成']

asyncio.run(main())
```

`asyncio.to_thread()` 用于在不改写旧同步库的前提下保持事件循环畅通；`asyncio.Semaphore(n)` 则常用来控制对外部接口、数据库或线程池的最大并发数，防止瞬时发起过多请求。

> [!TIP] to_thread 与 wait_for 的区别
> 两者虽然都返回可等待对象，但职责完全不同，不是二选一的替代关系，而是**可以组合使用**：
>
> - **解决的问题与入参不同**：`asyncio.to_thread(func, *args, **kwargs)` 接收**普通同步阻塞函数**，把它放到默认线程池中运行，解决“**同步阻塞代码卡住事件循环**”的问题；`asyncio.wait_for(aw, timeout)` 接收**可等待对象**（协程、`Task`、`Future`），为异步等待加上时间上限，解决“**操作等太久不返回**”的问题。
> - **组合用法**：给同步阻塞调用加超时，可以把两者套起来写，例如 `await asyncio.wait_for(asyncio.to_thread(blocking_io, 1), timeout=0.5)`（Python 3.11+ 也可用 `async with asyncio.timeout(0.5):` 包住 `await asyncio.to_thread(...)`）。
> - **注意超时边界**：`wait_for` 超时会取消外层的等待并立即抛出 `TimeoutError`，但 **Python 线程无法被强制终止**——已在线程池里跑起来的同步函数仍会继续执行到返回，持续占用工作线程。因此调用同步网络或 I/O 库时，除了外层设超时，最好同时把超时参数传给底层同步函数本身（如 `urlopen(url, timeout=10)`）。

### 2.7 协程同步：`Lock` 与 `Event`

```py
import asyncio

async def main() -> None:
    lock = asyncio.Lock()              # 异步互斥锁：保护跨 await 的共享状态更新
    ready = asyncio.Event()            # 异步事件标志：初始为 False
    log: list[str] = []

    async def worker(name: str) -> None:
        await ready.wait()             # 挂起等待事件就绪，等待期间不阻塞事件循环
        # async with 保证临界区内即使包含 await，也不会与其他协程交错执行
        async with lock:
            log.append(f'{name}:开始')
            await asyncio.sleep(0.05)
            log.append(f'{name}:结束')

    async with asyncio.TaskGroup() as tg:
        tg.create_task(worker('A'))
        tg.create_task(worker('B'))
        await asyncio.sleep(0.05)
        ready.set()                    # 一次性唤醒所有 wait() 中的协程

    print(log)                         # ['A:开始', 'A:结束', 'B:开始', 'B:结束']

asyncio.run(main())
```

虽然 `asyncio` 是单线程调度，但只要一段“**读-等待-写**”逻辑中间出现 `await`，其他协程就可能插队修改同一份状态，此时仍需 `asyncio.Lock` 保护。`asyncio.Event` 用于协程间的一次性信号通知，调用 `set()` 会唤醒所有正在 `await event.wait()` 的任务。

## 3. 高频应用场景

### 3.1 并发抓取多个 URL

```py
import asyncio
from urllib.request import urlopen
# 返回类型注解为 int，表示最终拿到 HTTP 状态码
async def fetch(url: str) -> int:
    # async with 进入异步上下文，块内超过 10 秒就取消
    async with asyncio.timeout(10):
        # to_thread 把阻塞的 urlopen 丢进线程池，避免卡住循环
        resp = await asyncio.to_thread(urlopen, url, timeout=10)
        return resp.status

async def main() -> None:
    # TaskGroup 管理子任务，退出块时会等待全部完成
    async with asyncio.TaskGroup() as tg:
        # 列表推导式并发创建两个抓取任务
        tasks = [tg.create_task(fetch(u)) for u in ('https://example.com', 'https://www.python.org')]
    # result() 取出已完成任务的返回值，列表推导式收成列表
    print([t.result() for t in tasks])   # 联网运行输出示例：[200, 200]
asyncio.run(main())
```

代码需要联网。`urlopen` 是阻塞的，必须放进 `asyncio.to_thread()` 才有并发效果；`to_thread` 适合少量阻塞调用，连接规模很大时应换成原生异步客户端，否则线程池会成为瓶颈。

### 3.2 异步生产者-消费者

```py
import asyncio
# 注解声明队列元素是 int 或 None，None 用来通知结束
async def producer(q: asyncio.Queue[int | None]) -> None:
    for i in range(3):
        # 队列满时 put 会挂起，自动形成背压
        await q.put(i)
    await q.put(None)      # 哨兵

async def consumer(q: asyncio.Queue[int | None]) -> None:
    # 海象运算符 := 先赋值 item，再判断是否收到哨兵
    while (item := await q.get()) is not None:
        print('处理', item)

async def main() -> None:
    # 变量注解 q: 类型，提示队列里放什么
    q: asyncio.Queue[int | None] = asyncio.Queue(maxsize=2)
    # gather 让生产者和消费者同时运行，互相配合
    await asyncio.gather(producer(q), consumer(q))

asyncio.run(main())
# 依次输出：
# 处理 0
# 处理 1
# 处理 2
```

必须使用 `asyncio.Queue`，它的 `put()` / `get()` 是协程，满了会挂起生产者；误用标准库 `queue.Queue` 的阻塞方法会卡死事件循环。`maxsize` 就是背压。

### 3.3 后台任务与取消

```py
import asyncio
async def ticker() -> None:
    # try/finally：无论正常退出还是取消，finally 都会执行
    try:
        while True:
            await asyncio.sleep(1)
            print('tick')
    finally:
        print('清理')       # 取消时也会执行

async def main() -> None:
    # create_task 立即开始运行，sleep 让主协程等待 2.5 秒
    task = asyncio.create_task(ticker())
    await asyncio.sleep(2.5)
    task.cancel()          # 只是发出取消请求
    # await 等待任务真正结束，取消信号会在此处抛出
    try:
        await task
    # 捕获取消异常，让程序能打印收尾信息
    except asyncio.CancelledError:
        print('已取消')

asyncio.run(main())
# 输出：
# tick
# tick
# 清理
# 已取消
```

`cancel()` 是请求而不是立即杀死，任务会在下一个取消点（通常是 `await`）退出；清理放 `finally`。捕获 `CancelledError` 后如果不重新抛出，取消会“**失效**”，上层会一直等下去。需要保护关键清理不被中断时用 `asyncio.shield()`。

## 4. 高频属性与函数

[width(34,22,44)]

| API                            | 用途             | 返回值与常见坑                                          |
| :----------------------------- | :--------------- | :------------------------------------------------------ |
| `asyncio.run(coro)`            | 启动入口协程     | 只能顶层调用，不能在已有循环内调用                      |
| `create_task(coro)`            | 排入循环并发执行 | 保留任务引用，防止被 GC                                 |
| `gather(*aws)`                 | 等待多个任务     | 默认第一个异常向外抛；顺序同输入                        |
| `TaskGroup()`                  | 结构化并发       | 子任务失败会取消其余并抛 `ExceptionGroup`               |
| `asyncio.sleep(n)`             | 异步等待         | 不要用 `time.sleep` 代替                                |
| `asyncio.timeout(n)`           | 超时取消代码块   | 3.11+；超时抛 `TimeoutError`                            |
| `asyncio.wait_for(aw, t)`      | 单任务超时控制   | 超时取消任务并抛 `TimeoutError`                         |
| `asyncio.timeout_at(when)`     | 绝对时间超时     | 3.11+；`when` 基于事件循环时钟 `loop.time()`            |
| `asyncio.Queue`                | 协程安全队列     | 阻塞的 `queue.Queue` 会卡住循环                         |
| `Lock` / `Event` / `Semaphore` | 同步原语         | Lock/Semaphore 用 `async with`，Event 用 `await wait()` |
| `to_thread(fn, *args)`         | 包装阻塞函数     | 默认线程池，容量有限                                    |
| `CancelledError`               | 取消信号         | 继承 `BaseException`，清理后应继续抛                    |
| `asyncio.Future`               | 底层结果占位符   | `Task` 的父类，业务代码通常不直接构造                   |
| `get_running_loop()`           | 获取当前事件循环 | 必须在运行中的协程内调用                                |
| `current_task()`               | 当前任务         | 必须在运行中的循环里调用                                |

## 5. 总结

- 事件循环是单线程协作式调度，任务只在 `await` 处切换，阻塞调用会拖垮全部并发。
- 顺序执行用 `await`，并发执行用 `create_task` / `gather` 或 `TaskGroup`。
- 新代码优先 `TaskGroup` 与 `asyncio.timeout()`；取消依赖 `CancelledError` 传播，清理放 `finally`，不要吞掉信号。
- 同步库用 `to_thread()` 过渡；CPU 密集任务改用多进程或 `subprocess`。

> [!TIP] 选型建议
> 网络 I/O 密集、连接多且希望单线程调度时用 `asyncio`；只有同步库可用时用 `to_thread()` 过渡；CPU 密集任务交给多进程。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 协程里调用 time.sleep 会怎样？

它会阻塞整个线程，事件循环里的其他任务全部停摆。阻塞库用 `asyncio.to_thread()` 包一层，或者换异步客户端：

```py
import asyncio, time

async def bad_task(name: str) -> None:
    time.sleep(0.2)                # 错误：同步阻塞整个线程，其他协程无法切换
    print(f'阻塞版 {name} 完成')

async def good_task(name: str) -> None:
    await asyncio.sleep(0.2)       # 正确：挂起并让出事件循环控制权
    print(f'异步版 {name} 完成')

async def main() -> None:
    t0 = time.perf_counter()
    await asyncio.gather(bad_task('A'), bad_task('B'))
    print(f'阻塞版耗时: {time.perf_counter() - t0:.2f}s')   # 约 0.40s（串行）

    t0 = time.perf_counter()
    await asyncio.gather(good_task('A'), good_task('B'))
    print(f'异步版耗时: {time.perf_counter() - t0:.2f}s')   # 约 0.20s（并发）

asyncio.run(main())
# 输出示例：
# 阻塞版 A 完成
# 阻塞版 B 完成
# 阻塞版耗时: 0.40s
# 异步版 A 完成
# 异步版 B 完成
# 异步版耗时: 0.20s
```

### 6.2 调用了 async 函数却没有执行？

`async def` 调用只创建协程对象，不 `await` 就不会运行；忘记 `create_task` 或 `await` 时通常会看到 `RuntimeWarning: coroutine was never awaited`：

```py
import asyncio

async def fetch(name: str) -> str:
    await asyncio.sleep(0.05)
    return f'{name} 完成'

async def main() -> None:
    # 协程对象只是“待执行计划”，不 await 就不会执行函数体
    coro = fetch('A')
    print(type(coro).__name__)     # coroutine
    coro.close()                   # 显式关闭未等待的协程，避免销毁时报 RuntimeWarning

    result = await fetch('A')      # 正确：用 await 真正驱动执行
    print(result)                  # A 完成

asyncio.run(main())
```

### 6.3 捕获 CancelledError 后不抛出会怎样？

取消被吞掉后，任务不会被标记为已取消（`task.cancelled()` 为 `False`），外层 `asyncio.timeout()` 等机制会失效；如果协程在捕获后继续循环或等待，调用方的 `await task` 与关闭流程还会挂住。清理完成后要重新 `raise`：

```py
import asyncio

async def job() -> None:
    # 取消会在 await 处抛出 CancelledError，用 try 接住做清理
    try:
        await asyncio.sleep(10)
    except asyncio.CancelledError:
        print('清理')
        # 裸 raise 重新抛出当前异常，让取消继续传导
        raise                      # 必须继续传播

async def main() -> None:
    task = asyncio.create_task(job())
    await asyncio.sleep(0.05)      # 让 job() 先运行到 await asyncio.sleep(10)
    task.cancel()                  # 发出取消请求
    try:
        await task
    except asyncio.CancelledError:
        print('任务已取消:', task.cancelled())

asyncio.run(main())
# 输出：
# 清理
# 任务已取消: True
```
