---
outline: [2, 3]
---

# 多进程与执行器 (multiprocessing & concurrent.futures)

`multiprocessing` 通过启动独立的操作系统进程来并行执行 Python 代码，每个进程拥有独立的解释器和内存空间，能够真正绕过 GIL 利用多核 CPU。`concurrent.futures` 在此之上提供统一的高层执行器接口，让进程池与线程池可以按相同方式提交和收集任务。

> [!TIP] 相关阅读
> I/O 密集且需要共享内存时见 [线程](/standardLibrary/concurrency/threading)；调用外部命令行程序见 [子进程](/standardLibrary/concurrency/subprocess)；进程间数据传递依赖的序列化规则见 [序列化](/standardLibrary/textAndData/pickle)。

## 1. 模块概览

在 CPython 中，全局解释器锁（GIL）保证同一进程内同一时刻只有一个线程执行 Python 字节码，因此纯 Python 的 CPU 密集任务无法靠多线程加速。`multiprocessing` 通过创建多个进程绕过这一限制：各进程互不共享内存，故障相互隔离，代价是进程启动和进程间通信（IPC）开销比线程高。日常业务通常优先使用 `concurrent.futures.ProcessPoolExecutor` 管理进程池，只在需要精细控制通信管道或进程生命周期时直接使用 `Process`、`Queue` 和 `Pipe`。

[width(13,33,54)]

| 类别     | 代表 API                        | 定位                                              |
| :------- | :------------------------------ | :------------------------------------------------ |
| 底层进程 | `Process`、`os.cpu_count()`     | 手动创建并管理单个子进程，`join()` 等待结束。     |
| 进程通信 | `Queue`、`Pipe`                 | 跨进程传递可序列化对象，解耦生产与消费。          |
| 进程池   | `ProcessPoolExecutor`           | 复用固定数量的工作进程，适合 CPU 密集批处理。     |
| 线程池   | `ThreadPoolExecutor`            | 与进程池接口一致，适合网络、磁盘等 I/O 密集任务。 |
| 结果调度 | `submit`、`map`、`as_completed` | 提交任务、按输入顺序或按完成顺序收集结果。        |

## 2. 基础使用

### 2.1 `Process` 与入口保护

创建子进程时必须把启动代码放进 `if __name__ == '__main__':` 保护块中：

```py
import multiprocessing as mp

def square(n: int) -> None:
    # 子进程拥有独立内存空间，直接打印自己的计算结果
    print(f'{n} 的平方是 {n * n}')     # 12 的平方是 144

# 入口保护：防止 spawn 模式子进程重新导入脚本时无限递归创建进程
if __name__ == '__main__':
    # target 指定目标函数，args 必须是元组（单元素别漏逗号）
    p = mp.Process(target=square, args=(12,))
    p.start()                          # 启动子进程，立即返回
    p.join()                           # 主进程阻塞，直到子进程执行完毕
```

Windows 和 macOS 上，默认启动方式 `spawn` 会重新导入主脚本，没有入口保护会触发无限递归创建进程。

### 2.2 进程间通信：`Queue` 与 `Pipe`

进程不共享内存，需要通过 `Queue`（多对多安全队列）或 `Pipe`（两端点对点管道）传递数据：

```py
import multiprocessing as mp

def producer(q: mp.Queue) -> None:
    # put 会将对象 pickle 序列化后写入进程间队列
    q.put({'task': 'compress', 'size': 1024})

if __name__ == '__main__':
    q: mp.Queue = mp.Queue()           # 创建跨进程安全队列
    p = mp.Process(target=producer, args=(q,))
    p.start()
    # get() 阻塞等待并反序列化读取结果
    print(q.get())                     # {'task': 'compress', 'size': 1024}
    p.join()                           # 等待子进程退出并回收资源
```

如果只需要两个进程之间双向通信，可以用 `parent_conn, child_conn = mp.Pipe()`，通过 `send()` 与 `recv()` 互发消息，但不要让多个进程同时读写同一端：

```py
import multiprocessing as mp
from multiprocessing.connection import Connection

def responder(conn: Connection) -> None:
    msg = conn.recv()                  # 阻塞接收主进程发来的消息
    conn.send(f'已收到: {msg}')        # 通过同一条双工管道回传响应
    conn.close()                       # 关闭子进程持有的一端

if __name__ == '__main__':
    # Pipe() 默认 duplex=True（双向通信），返回成对的两端连接对象
    parent_conn, child_conn = mp.Pipe()
    p = mp.Process(target=responder, args=(child_conn,))
    p.start()
    parent_conn.send('ping')           # 主进程向管道写入数据
    print(parent_conn.recv())          # 已收到: ping
    parent_conn.close()
    p.join()
```

### 2.3 进程池与 `map`：`ProcessPoolExecutor`

批量处理同构任务时，用 `ProcessPoolExecutor` 复用进程，避免反复创建和销毁：

```py
from concurrent.futures import ProcessPoolExecutor

def count_primes(limit: int) -> int:
    # 模拟 CPU 密集计算：统计小于 limit 的质数个数
    return sum(
        1 for n in range(2, limit)
        if all(n % d != 0 for d in range(2, int(n ** 0.5) + 1))
    )

if __name__ == '__main__':
    tasks = [10_000, 12_000, 15_000, 18_000]
    # with 退出时自动等待任务完成并回收工作进程；max_workers 默认等于 CPU 核心数
    with ProcessPoolExecutor() as pool:
        # map 会按输入顺序返回结果，即使后面的任务先算完
        results = list(pool.map(count_primes, tasks))
    print(results)                     # [1229, 1438, 1754, 2064]
```

`max_workers` 默认等于机器的 CPU 核心数；对 CPU 密集任务，把进程数设得远大于核心数反而会增加上下文切换开销。

### 2.4 `submit` 与 `as_completed`

如果希望“**谁先算完就先处理谁**”，或者需要逐个捕获异常，用 `submit` 配合 `as_completed`：

```py
from concurrent.futures import ProcessPoolExecutor, as_completed

def heavy_work(x: int) -> int:
    # 模拟不同耗时的 CPU 计算任务（x 越大耗时越长）
    return sum(i * i for i in range(x * 10_000))

if __name__ == '__main__':
    with ProcessPoolExecutor(max_workers=2) as pool:
        # submit 立即返回 Future 占位对象，映射字典便于反查原始参数
        future_map = {pool.submit(heavy_work, n): n for n in (5, 1, 3)}
        # as_completed 按完成先后产出 Future，而不是按提交顺序
        for future in as_completed(future_map):
            n = future_map[future]
            print(f'任务 {n} 完成，结果长度: {len(str(future.result()))}')
    # 按完成先后输出（顺序可能随调度变化），例如：
    # 任务 1 完成，结果长度: 12
    # 任务 5 完成，结果长度: 14
    # 任务 3 完成，结果长度: 13
```

`future.result()` 会返回结果；若子进程中抛出异常，也会在调用 `result()` 时在主进程重新抛出。

### 2.5 同接口切换：`ThreadPoolExecutor`

`concurrent.futures`最大的优势是进程池与线程池共享完全一致的`submit`、`map`、`as_completed`接口：

```py
from concurrent.futures import ThreadPoolExecutor
import time

def fetch_page(url: str) -> str:
    # 模拟网络 I/O 等待，等待期间线程释放 GIL 让其他线程继续运行
    time.sleep(0.1)
    return f'已获取 {url}'

urls = ['https://a.example', 'https://b.example', 'https://c.example']
# I/O 密集任务只需替换为 ThreadPoolExecutor，无需重写调度代码，约 0.1 秒全部完成
with ThreadPoolExecutor(max_workers=4) as pool:
    print(list(pool.map(fetch_page, urls)))
    # ['已获取 https://a.example', '已获取 https://b.example','已获取 https://c.example']
```

## 3. 高频应用场景

### 3.1 按核心数拆分大批量计算

任务数量很多、单个任务很轻时，直接逐条提交会产生大量进程间通信开销，应配合 `chunksize` 批量分发：

```py
from concurrent.futures import ProcessPoolExecutor
import os

def transform(x: int) -> int:
    # 单个元素计算较轻，适合按批次打包交给子进程处理
    return (x * x + 3 * x + 1) % 997

if __name__ == '__main__':
    workers = os.cpu_count() or 2      # cpu_count() 可能返回 None，用 or 2 兜底
    with ProcessPoolExecutor(max_workers=workers) as pool:
        # chunksize=500 每批打包 500 个元素发送，显著降低 IPC 序列化与调度损耗
        total = sum(pool.map(transform, range(20_000), chunksize=500))
    print(total)                       # 9835213
```

### 3.2 容错收集并发结果

批量处理文件或数据时，单个任务失败不应中断整批处理：

```py
from concurrent.futures import ProcessPoolExecutor, as_completed

def parse_item(raw: str) -> int:
    # 非数字字符串会触发 ValueError，用于演示单任务容错
    return int(raw) * 2

if __name__ == '__main__':
    with ProcessPoolExecutor(max_workers=2) as pool:
        # 逐条提交任务并建立 Future -> 原始输入 的映射
        futures ={pool.submit(parse_item, item): item for item in ('10', 'bad', '30')}
        for future in as_completed(futures):
            raw = futures[future]
            # 子进程异常延迟到 result() 时在主进程重抛，逐条捕获避免中断整批任务
            try:
                print(raw, '->', future.result())
            except ValueError as exc:
                print(raw, '处理失败:', exc)
    # 按完成先后输出，例如：
    # 10 -> 20
    # 30 -> 60
    # bad 处理失败: invalid literal for int() with base 10: 'bad'
```

### 3.3 多进程生产者-消费者管道

主进程分派任务、工作进程持续消费时，用哨兵值（如 `None`）通知优雅退出：

```py
import multiprocessing as mp

def worker(task_q: mp.Queue, done_q: mp.Queue) -> None:
    # 海象运算符 := 持续阻塞读取任务队列，遇到哨兵 None 时退出子进程
    while (item := task_q.get()) is not None:
        done_q.put(item.upper())       # 处理完成后将结果写回结果队列

if __name__ == '__main__':
    task_q, done_q = mp.Queue(), mp.Queue()
    p = mp.Process(target=worker, args=(task_q, done_q))
    p.start()
    for word in ('alpha', 'beta'):
        task_q.put(word)               # 向任务队列投放待处理数据
    task_q.put(None)                   # 发送结束哨兵，通知 worker 优雅退出
    print([done_q.get() for _ in range(2)])  # ['ALPHA', 'BETA']
    p.join()                           # 等待子进程彻底退出
```

## 4. 高频属性与函数

[width(30,20,50)]

| API                                 | 用途           | 返回值与常见坑                                        |
| :---------------------------------- | :------------- | :---------------------------------------------------- |
| `Process(target, args)`             | 创建子进程     | `args` 需为元组；目标函数和参数必须可 pickle          |
| `Queue(maxsize=0)`                  | 进程安全队列   | 传递大对象序列化开销大；进程退出前应排空或关闭        |
| `Pipe(duplex=True)`                 | 两端点对点管道 | 返回 `(conn1, conn2)`；多进程并发读写同一端会损坏数据 |
| `ProcessPoolExecutor(max_workers)`  | 进程池执行器   | 必须放在 `if __name__ == '__main__':` 保护块内使用    |
| `ThreadPoolExecutor(max_workers)`   | 线程池执行器   | 适合 I/O 密集；受 GIL 限制，无法加速纯 Python 计算    |
| `executor.submit(fn, *args)`        | 提交单个任务   | 返回 `Future`；异常延迟到 `future.result()` 才抛出    |
| `executor.map(fn, iter, chunksize)` | 批量映射执行   | 按输入顺序产出结果；小任务建议调大 `chunksize`        |
| `as_completed(futures)`             | 按完成顺序迭代 | 谁先完成先返回，适合边算边写或做进度条                |
| `os.cpu_count()`                    | 获取逻辑核心数 | 可能返回 `None`，做进程数上限时建议写 `or 1`          |

## 5. 总结

- CPU 密集的纯 Python 计算用多进程绕过 GIL；I/O 密集任务优先用线程池或 `asyncio`。
- 优先使用 `with ProcessPoolExecutor()` 管理进程生命周期，配合 `map`（保序）或 `submit` + `as_completed`（先完成先处理）。
- 多进程不是免费加速：进程启动、内存复制与 `pickle` 序列化都有成本，轻任务应增大 `chunksize` 或直接串行。
- 跨平台编写多进程代码时，始终使用 `if __name__ == '__main__':` 保护入口。

> [!TIP] 选型建议
> 批量计算和并行处理首选 `ProcessPoolExecutor`；需要长驻工作进程和流式管道时用 `Process` + `Queue`；等待网络与磁盘时换 `ThreadPoolExecutor` 或 `asyncio`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 Windows 和 macOS 必须加 `if __name__ == '__main__':`？

Windows 和 macOS（Python 3.8+）默认采用 `spawn` 方式启动子进程：子进程会启动一个全新的 Python 解释器并重新导入主模块。如果不加入口保护，导入阶段就会再次执行创建进程的代码，导致无限递归并抛出 `RuntimeError`。

```py
from concurrent.futures import ProcessPoolExecutor

def double(x: int) -> int:
    return x * 2

# 只有在主脚本直接运行时才启动进程池，spawn 子进程导入模块时会跳过此块
if __name__ == '__main__':
    with ProcessPoolExecutor() as pool:
        print(list(pool.map(double, [1, 2, 3])))  # [2, 4, 6]
```

### 6.2 为什么进程间传递的对象必须可 pickle？

进程间内存完全隔离，参数、返回值以及放进 `Queue` 的数据都必须先通过 `pickle` 序列化为字节流，再在另一端反序列化还原。因此 `lambda` 匿名函数、局部嵌套函数、已打开的文件句柄和数据库连接都无法直接传入进程池：

```py
from concurrent.futures import ProcessPoolExecutor

# 顶层命名函数可被 pickle 按“模块名 + 函数名”定位，能安全传入进程池
def add_one(x: int) -> int:
    return x + 1

if __name__ == '__main__':
    with ProcessPoolExecutor() as pool:
        # 传入 lambda x: x + 1 会触发 PicklingError，应改用顶层函数
        print(list(pool.map(add_one, [1, 2, 3])))  # [2, 3, 4]
```

### 6.3 `ProcessPoolExecutor` 和 `ThreadPoolExecutor` 怎么选？

核心看瓶颈在 **CPU** 还是 **I/O**，以及单次任务的耗时是否覆盖进程开销：

- **CPU 密集**（压缩、哈希、解析、复杂循环）：选 `ProcessPoolExecutor`，多核并行绕过 GIL；进程数一般不超过 `os.cpu_count()`。
- **I/O 密集**（HTTP 请求、数据库查询、磁盘读写）：选 `ThreadPoolExecutor`，启动快、共享内存无序列化开销，等待期间会自动释放 GIL。
- **极短计算任务**：哪怕是 CPU 计算，如果总耗时只有几毫秒，进程池的启动与 `pickle` 成本会高于直接串行，应先做基准测试再并行化。
