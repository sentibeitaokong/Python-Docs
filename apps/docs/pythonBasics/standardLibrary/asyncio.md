---
outline: [2, 3]
---

# 异步 I/O (asyncio)

`asyncio` 用单线程事件循环调度协程，在 `await` 处挂起任务并切换执行，一个线程就能管理大量并发连接。它要求整条调用链都是异步的，任何阻塞调用都会卡住整个循环。

> [!TIP] 相关阅读
> 线程模型的对比见 [线程](/pythonBasics/standardLibrary/threading)；`async with` 的协议与同步版本一致，见 [上下文管理器](/pythonBasics/functions/contextManagers)；CPU 密集任务应交给 [子进程](/pythonBasics/standardLibrary/subprocess)。

## 1. 模块概览

同步代码一次只能等一件事：发请求时线程被占住，读完才能做下一件。`asyncio` 把“等待”变成可挂起的 `await`，事件循环在同一线程内轮转多个任务，等待期间 CPU 可以去执行别的协程。

核心对象是协程（`async def` 定义）、`Task`（被事件循环调度的协程）、`Future`（底层结果占位符）和事件循环本身。`asyncio.run()` 负责创建循环、运行入口协程并在结束时关闭循环。调度是**协作式**的：任务只在 `await` 处让出控制权，一段没有 `await` 的长循环会独占线程。

它是标准库异步 I/O 的基石，`aiohttp`、`httpx` 的异步客户端、异步数据库驱动都跑在它之上。适合高并发网络请求、长连接、大量定时任务；纯 CPU 计算用多进程，只有同步库可用时用 `to_thread()` 或线程池。

> [!NOTE]
> 本站的代码运行环境本身已经处于事件循环中，直接执行 `asyncio.run()` 会抛 `RuntimeError`。在浏览器里把入口改成顶层 `await main()` 即可；本地脚本仍应使用 `asyncio.run()`。

## 2. 基础使用

### 2.1 async/await 与 asyncio.run

```python
import asyncio

async def fetch(name: str, delay: float) -> str:
    print(name, '开始')
    await asyncio.sleep(delay)   # 挂起当前任务，交还控制权
    print(name, '结束')
    return name

async def main() -> None:
    result = await fetch('A', 1)   # 顺序执行：等 A 完成才继续
    print(result)

asyncio.run(main())   # 创建事件循环、运行 main、关闭循环
```

调用 `async def` 函数只返回协程对象，不会执行任何代码；`await` 才真正驱动它。`asyncio.run()` 只能在程序顶层调用一次，不能在已有事件循环里再次调用（例如 Jupyter 或另一个协程内部）。

### 2.2 create_task 与 gather（承接 2.1）

```python
async def main() -> None:
    tasks = [asyncio.create_task(fetch(n, 1)) for n in 'ABC']
    results = await asyncio.gather(*tasks)   # 并发，按输入顺序返回
    print(results)

asyncio.run(main())   # 约 1 秒，而不是 3 秒
```

`create_task()` 立即把协程排入循环，`gather()` 等待全部完成并按传入顺序返回结果；`return_exceptions=True` 会把异常当作结果收集，否则第一个异常就向外抛。任务对象要保留引用，否则可能被垃圾回收，出现“任务凭空消失”。需要结构化并发、整体超时或失败级联取消时，用 `TaskGroup` 配合 `asyncio.timeout()` 或指定绝对时间的 `timeout_at()`（见 3.1）。

## 3. 高频应用场景

### 3.1 并发抓取多个 URL

```python
import asyncio
from urllib.request import urlopen
async def fetch(url: str) -> int:
    async with asyncio.timeout(10):
        resp = await asyncio.to_thread(urlopen, url, timeout=10)
        return resp.status

async def main() -> None:
    async with asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(fetch(u)) for u in ('https://example.com', 'https://www.python.org')]
    print([t.result() for t in tasks])
asyncio.run(main())
```

代码需要联网。`urlopen` 是阻塞的，必须放进 `asyncio.to_thread()` 才有并发效果；`to_thread` 适合少量阻塞调用，连接规模很大时应换成原生异步客户端，否则线程池会成为瓶颈。

### 3.2 异步生产者-消费者

```python
import asyncio
async def producer(q: asyncio.Queue[int | None]) -> None:
    for i in range(3):
        await q.put(i)
    await q.put(None)      # 哨兵

async def consumer(q: asyncio.Queue[int | None]) -> None:
    while (item := await q.get()) is not None:
        print('处理', item)

async def main() -> None:
    q: asyncio.Queue[int | None] = asyncio.Queue(maxsize=2)
    await asyncio.gather(producer(q), consumer(q))
asyncio.run(main())
```

必须使用 `asyncio.Queue`，它的 `put()` / `get()` 是协程，满了会挂起生产者；误用标准库 `queue.Queue` 的阻塞方法会卡死事件循环。`maxsize` 就是背压。

### 3.3 后台任务与取消

```python
import asyncio
async def ticker() -> None:
    try:
        while True:
            await asyncio.sleep(1)
            print('tick')
    finally:
        print('清理')       # 取消时也会执行

async def main() -> None:
    task = asyncio.create_task(ticker()); await asyncio.sleep(2.5)
    task.cancel()          # 只是发出取消请求
    try:
        await task
    except asyncio.CancelledError:
        print('已取消')
asyncio.run(main())
```

`cancel()` 是请求而不是立即杀死，任务会在下一个取消点（通常是 `await`）退出；清理放 `finally`。捕获 `CancelledError` 后如果不重新抛出，取消会“失效”，上层会一直等下去。需要保护关键清理不被中断时用 `asyncio.shield()`。

## 4. 高频属性与函数

[width(29,22,49)]

| API                            | 用途             | 要点与坑                                                |
| :----------------------------- | :--------------- | :------------------------------------------------------ |
| `asyncio.run(coro)`            | 启动入口协程     | 只能顶层调用，不能在已有循环内调用                      |
| `create_task(coro)`            | 排入循环并发执行 | 保留任务引用，防止被 GC                                 |
| `gather(*aws)`                 | 等待多个任务     | 默认第一个异常向外抛；顺序同输入                        |
| `TaskGroup()`                  | 结构化并发       | 子任务失败会取消其余并抛 `ExceptionGroup`               |
| `asyncio.sleep(n)`             | 异步等待         | 不要用 `time.sleep` 代替                                |
| `asyncio.timeout(n)`           | 超时取消代码块   | 3.11+；超时抛 `TimeoutError`                            |
| `asyncio.Queue`                | 协程安全队列     | 阻塞的 `queue.Queue` 会卡住循环                         |
| `Lock` / `Event` / `Semaphore` | 同步原语         | Lock/Semaphore 用 `async with`，Event 用 `await wait()` |
| `to_thread(fn, *args)`         | 包装阻塞函数     | 默认线程池，容量有限                                    |
| `CancelledError`               | 取消信号         | 继承 `BaseException`，清理后应继续抛                    |
| `current_task()`               | 当前任务         | 必须在运行中的循环里调用                                |

## 5. 总结

- 事件循环是单线程协作式调度，任务只在 `await` 处切换，阻塞调用会拖垮全部并发。
- 顺序执行用 `await`，并发执行用 `create_task` / `gather` 或 `TaskGroup`。
- 新代码优先 `TaskGroup` 与 `asyncio.timeout()`；取消依赖 `CancelledError` 传播，清理放 `finally`，不要吞掉信号。
- 同步库用 `to_thread()` 过渡；CPU 密集任务改用多进程或 `subprocess`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 协程里调用 time.sleep 会怎样？

它会阻塞整个线程，事件循环里的其他任务全部停摆。阻塞库用 `asyncio.to_thread()` 包一层，或者换异步客户端（示例需在脚本中调用 `asyncio.run(main())`）。

```python
import asyncio, time
async def main():
    time.sleep(1)              # 错误：整个循环停 1 秒
    await asyncio.sleep(1)     # 正确：让出控制权
```

### 6.2 调用了 async 函数却没有执行？

`async def` 调用只创建协程对象，不 `await` 就不会运行；忘记 `create_task` 或 `await` 时通常会看到 `RuntimeWarning: coroutine was never awaited`（`fetch` 定义见 2.1，示例需在脚本中调用 `asyncio.run(main())`）。

```python
async def main():
    fetch('A', 1)         # 只是创建协程，没有执行
    await fetch('A', 1)   # 正确
```

### 6.3 捕获 CancelledError 后不抛出会怎样？

取消被吞掉，调用方的 `await task` 永远等不到结束，超时和关闭流程都会挂住。清理完成后要重新 `raise`（示例需在脚本中 `import asyncio` 并调用 `asyncio.run(job())`）。

```python
async def job():
    try:
        await asyncio.sleep(10)
    except asyncio.CancelledError:
        print('清理')
        raise            # 必须继续传播
```
