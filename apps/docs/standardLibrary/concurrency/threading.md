---
outline: [2, 3]
---

# 线程 (threading)

`threading` 让同一进程内的多条执行流并发运行，线程共享内存和全局变量。它适合网络、磁盘等 I/O 等待密集的场景；受 GIL 限制，纯 Python 的 CPU 密集任务不会因多线程而变快。

> [!TIP] 相关阅读
> 单线程支撑大量并发连接见 [异步 I/O](/standardLibrary/concurrency/asyncio)；锁可以用 `with` 自动释放，见 [上下文管理器](/pythonBasics/functions/contextManagers)；绕开 GIL 做 CPU 并行可改用 [多进程与执行器](/standardLibrary/concurrency/multiprocessing)。

## 1. 模块概览

Python 启动时只有一个主线程。读文件、发请求、等数据库时 CPU 往往空闲，`threading` 把这些等待时间让给其他线程。线程共享同一份内存，通信没有序列化开销，代价是共享可变状态必须显式同步。核心对象包括 `Thread`（`start()` 启动、`join()` 等待）、同步原语 `Lock`/`RLock`/`Event`/`Condition`/`Semaphore`，以及高层线程池 `ThreadPoolExecutor`。

[width(9,39,52)]

| 类别 | 代表                              | 定位                                         |
| :--- | :-------------------------------- | :------------------------------------------- |
| 线程 | `Thread`、`ThreadPoolExecutor`    | 手动创建或交给线程池调度，`join` 等待结束。  |
| 互斥 | `Lock`、`RLock`                   | 保护共享可变状态，`RLock` 允许同一线程重入。 |
| 协作 | `Event`、`Condition`、`Semaphore` | 用标志、条件或配额协调多个线程。             |
| 队列 | `queue.Queue`                     | 线程安全的生产者-消费者缓冲。                |

## 2. 基础使用

### 2.1 创建线程与 join

```py
import threading, time

def worker(n: int) -> None:      # -> None 是返回值注解，表示不返回数据
    time.sleep(0.2)              # 模拟 I/O 等待，等待期间会释放 GIL
    print(f'子线程 {n} 结束')

# 列表推导式创建 3 个 Thread，target 指定入口函数，args 必须是元组
threads = [threading.Thread(target=worker, args=(i,)) for i in range(3)]
for t in threads: t.start()      # 启动线程后立即返回，执行顺序由系统调度决定
for t in threads: t.join()       # 主线程阻塞，直到所有子线程执行完毕
print('全部完成')
# 可能输出（子线程顺序不固定）：
# 子线程 1 结束
# 子线程 0 结束
# 子线程 2 结束
# 全部完成
```

`start()` 只是把线程交给操作系统，执行顺序不确定。`join()` 阻塞调用它的线程。非 daemon 线程在解释器退出前会被等待；`daemon=True` 的线程随主线程结束被终止，清理代码可能来不及执行。

### 2.2 共享状态与 Lock

```py
import threading

count = 0
lock = threading.Lock()   # 互斥锁：同一时刻只允许一个线程进入
def add() -> None:
    global count          # 声明修改模块级变量，否则会新建局部变量
    for _ in range(200_000):
        # with 自动 acquire/release，锁住“读-改-写”整体
        with lock:     # 异常时也会 release
            count += 1

threads = [threading.Thread(target=add) for _ in range(2)]
for t in threads: t.start()
for t in threads: t.join()
print(count)           # 400000
```

GIL 只保证单条字节码不被并行执行，不保证“**读值、加一、写回**”这种复合操作原子，所以 `count += 1` 仍要加锁。`Lock` 不可重入，同一线程连续两次 `acquire()` 会永久阻塞；持锁期间还要再次进入同一临界区时改用 `RLock`。

### 2.3 `Event`：带超时的布尔标志

```py
import threading

ready = threading.Event()   # 线程间共享的布尔标志，初始为 False

def worker() -> None:
    ready.wait()            # 标志为 False 时阻塞，直到其他线程调用 set()
    print('开始处理')        # 开始处理

t = threading.Thread(target=worker)
t.start()                   # 子线程启动后卡在 ready.wait()
ready.set()                 # 将标志置为 True，立即唤醒所有等待中的线程
t.join()                    # 等待子线程打印完成并退出
```

`Event` 是带超时的布尔标志，适合一次性通知。

### 2.4 `Timer`：延迟执行

```py
import threading

ready = threading.Event()   # 线程间共享的布尔标志，初始为 False
# Timer 到期后在独立子线程里调用 ready.set，把标志置为 True
threading.Timer(0.2, ready.set).start()
# 最多等待 1 秒；0.2 秒后被 Timer 唤醒并返回 True（超时则返回 False）
if ready.wait(timeout=1):
    print('开始处理')        # 0.2 秒后输出：开始处理
```

`Timer` 在独立线程里延迟调用指定函数，代码里用它到期后调用 `ready.set`。

### 2.5 `Condition`：满足条件才继续

```py
import threading

cond = threading.Condition()   # 条件变量自带一把底层锁
items: list[str] = []

def consumer() -> None:
    with cond:                 # 进入临界区前必须先持锁
        while not items:       # 必须用 while 而非 if，防止虚假唤醒或被其他消费者抢走
            cond.wait()        # 原子地释放锁并挂起，被唤醒后重新获取锁
        print(items.pop())     # data

t = threading.Thread(target=consumer)
t.start()
with cond:
    items.append('data')       # 修改共享状态后再发通知
    cond.notify()              # 唤醒一个正在 wait() 的线程
t.join()
```

`Condition` 用于“**满足条件才继续**”的循环等待，必须配合锁并写成 `while not 条件: cond.wait()`，被唤醒后重新检查。

### 2.6 `Semaphore`：限制并发数

```py
import threading, time

sem = threading.Semaphore(2)   # 信号量计数器为 2，最多允许 2 个线程同时进入
def worker(n: int) -> None:
    with sem:                  # 计数器 -1（为 0 时阻塞），离开 with 时自动 +1 释放
        time.sleep(0.2)
        print(f'任务 {n} 工作中')

threads = [threading.Thread(target=worker, args=(i,)) for i in range(4)]
for t in threads: t.start()
for t in threads: t.join()
# 4 个任务分两批执行（每批最多 2 个并发），约 0.4 秒共输出 4 行：
# 任务 0 工作中 / 任务 1 工作中 / 任务 2 工作中 / 任务 3 工作中（顺序不固定）
```

`Semaphore(n)` 用 n 个许可限制同时进入的线程数；`BoundedSemaphore` 会在释放超发时报错。

## 3. 高频应用场景

### 3.1 线程池并发发起 I/O

```py
from concurrent.futures import ThreadPoolExecutor

def fetch(i: int) -> str:      # 参数与返回值注解，运行时不做检查
    return f'结果 {i}'          # f-string 把 i 格式化成字符串

# with 退出时自动关闭线程池，并等待已提交任务全部结束
with ThreadPoolExecutor(max_workers=4) as pool:
    # map 并发执行任务，并严格按输入顺序收集结果
    print(list(pool.map(fetch, range(6))))
    # ['结果 0', '结果 1', '结果 2', '结果 3', '结果 4', '结果 5']
```

线程数受目标站点限流和文件描述符限制，通常从 8–32 起步，不是越多越好；任务函数不要无限阻塞，否则池会被占满。规模更大且客户端支持异步时换 `asyncio`。

### 3.2 后台轮询与优雅停止

```py
import threading, time

stop = threading.Event()       # 共享停止标志，初始为 False
def poll() -> None:
    while not stop.is_set():   # 每轮检查是否收到停止信号
        print('轮询一次')
        stop.wait(1)           # 等 1 秒；期间主线程调用 set() 会立刻唤醒，不用干等

# daemon=True：主线程意外退出时该线程随之结束，避免进程挂死
t = threading.Thread(target=poll, daemon=True)
t.start()
time.sleep(2.5)                # 主线程运行约 2.5 秒
stop.set()                     # 发出停止信号，立即唤醒 wait() 中的子线程
t.join()                       # 等待子线程完成最后一轮收尾后退出
print('后台线程已停止')
# 输出：
# 轮询一次
# 轮询一次
# 轮询一次
# 后台线程已停止
```

用 `Event` 而非 `while True` 加 `sleep`，停止信号能立即生效；daemon 防止忘记停止导致进程挂住，但可靠收尾仍要显式 `set()` 再 `join()`。

### 3.3 生产者-消费者队列

```py
import queue, threading

# 变量注解：队列元素是 int 或 None；maxsize 限制缓冲上限为 10
q: queue.Queue[int | None] = queue.Queue(maxsize=10)
def producer() -> None:
    for i in range(3):
        q.put(i)               # 队列满时会阻塞，自然形成背压
    q.put(None)                # 写入哨兵值 None，通知消费者退出循环

def consumer() -> None:
    # 海象运算符 := 先从队列阻塞取出元素赋给 item，再判断是否遇到哨兵
    while (item := q.get()) is not None:
        print('处理', item)

threads = [threading.Thread(target=consumer), threading.Thread(target=producer)]
for t in threads: t.start()
for t in threads: t.join()
# 依次输出：
# 处理 0
# 处理 1
# 处理 2
```

`queue.Queue` 内部已加锁，不要在 `get()` / `put()` 外再套锁；`maxsize` 提供背压，生产过快时 `put()` 会阻塞。用哨兵值结束消费者最直观；若用 `q.join()` 等全部完成，每个取出的元素都要 `task_done()`。

## 4. 高频属性与函数

[width(37,20,43)]

| API                            | 用途            | 返回值与常见坑                                |
| :----------------------------- | :-------------- | :-------------------------------------------- |
| `Thread(target, args, daemon)` | 创建执行流      | `args` 是元组；`daemon` 要在 `start()` 前设置 |
| `start()` / `join()`           | 启动 / 等待     | `start()` 只能一次；join 自己会报错           |
| `Lock` / `RLock`               | 互斥 / 可重入锁 | 前者不可重入，后者释放次数要匹配              |
| `Event.set()/wait()`           | 一次性通知      | `wait()` 可超时并返回布尔值                   |
| `Condition.wait()/notify()`    | 条件等待        | 必须持锁，条件判断用 `while`                  |
| `Semaphore(n)`                 | 限制并发        | 用 `BoundedSemaphore` 防止释放超发            |
| `Timer(interval, fn)`          | 延迟执行        | `Thread` 子类，触发前可 `cancel()`            |
| `ThreadPoolExecutor.submit`    | 提交任务        | 异常延迟到 `result()` 才抛                    |

## 5. 总结

- 线程共享内存，适合 I/O 等待；纯 CPU 计算受 GIL 限制，多线程不会并行加速。
- 任何共享可变状态都要同步，“**GIL 会保护我**”是错误直觉。
- 优先用 `with lock` 和线程池，少手写 `acquire()` / `release()` 与裸 `Thread`。
- daemon 线程不保证清理，可靠退出要显式发信号并 `join()`；规模更大或 CPU 密集时分别改用 `asyncio` 和多进程。

> [!TIP] 选型建议
> I/O 等待多、需要共享内存时用线程；CPU 密集或需要故障隔离改用多进程；高并发网络 I/O 优先 `asyncio`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 有 GIL 了，为什么还会出现数据竞争？

GIL 只保证单条字节码互斥，`count += 1` 包含读取、计算、写回多条字节码，中途可能切换线程。

```py
import threading

count = 0
lock = threading.Lock()
def add() -> None:
    global count            # 声明修改模块级 count
    for _ in range(100_000):
        with lock:          # 锁住“读-改-写”整体，避免中途切换线程丢更新
            count += 1

threads = [threading.Thread(target=add) for _ in range(2)]
for t in threads: t.start()
for t in threads: t.join()
print(count)                # 200000（若去掉 with lock，结果往往小于 200000）
```

### 6.2 同一把 Lock 连续 acquire 两次为什么卡死？

`Lock` 不记录持有者，同一线程第二次 `acquire()` 也会等待永远不会释放的锁；需要重入就换 `RLock`。

```py
import threading

# Lock 不可重入：同一线程连续两次 acquire 会永久阻塞（死锁）
# lock = threading.Lock(); lock.acquire(); lock.acquire()

# RLock（可重入锁）记录持有线程与重入计数，成对退出后才真正释放
rlock = threading.RLock()
with rlock:
    with rlock:
        print('同一线程可安全重入')  # 同一线程可安全重入
```

### 6.3 子线程抛异常，主线程为什么毫不知情？

每个线程都有**独立的调用栈**，子线程里未捕获的异常**不会跨线程传播到主线程的 `try/except` 或 `t.join()`**，只会被 `threading.excepthook` 接住并把堆栈打印到 `stderr`。结果就是：子线程静默失败了，主线程却以为一切正常继续往下跑，进程最终甚至返回退出码 `0`。

```py
import threading

# 1. 现象：主线程的 try/except 完全抓不到子线程里抛出的异常
try:
    t = threading.Thread(target=lambda: 1 / 0)   # 子线程除零抛 ZeroDivisionError
    t.start()
    t.join()                                     # join() 只等线程结束，不会重抛子线程异常
except ZeroDivisionError:
    print('主线程捕获到了')                       # 永远不会执行

print('主线程仍继续执行')
# stderr 打印：Exception in thread Thread-1 (<lambda>): ... ZeroDivisionError: division by zero
# stdout 输出：主线程仍继续执行
```

生产代码里让主线程可靠感知子线程失败，主要有两种标准做法：

- **推荐：改用 `ThreadPoolExecutor` + `future.result()`** — 线程池会自动捕获子线程异常并封装进 `Future` 对象；主线程调用 `future.result()`（或迭代 `pool.map()`）时会把原异常在主线程中重新抛出，可直接用 `try/except` 处理。
- **裸线程兜底：注册 `threading.excepthook`**（Python 3.8+）— 如果历史代码必须手写 `Thread`，可替换全局 `threading.excepthook` 统一记录日志、汇总错误列表或触发告警，避免异常静默丢失。

```py
import threading
from concurrent.futures import ThreadPoolExecutor

# 方案 A（推荐）：通过 ThreadPoolExecutor 提交任务，异常延迟到 future.result() 时在主线程重抛
with ThreadPoolExecutor(max_workers=1) as pool:
    future = pool.submit(lambda: 1 / 0)
    try:
        future.result()                          # 取结果时触发原 ZeroDivisionError
    except ZeroDivisionError as e:
        print('主线程成功捕获:', type(e).__name__, e)
        # 主线程成功捕获: ZeroDivisionError division by zero

# 方案 B（裸线程兜底）：覆盖 threading.excepthook 统一收集未捕获的子线程异常
errors: list[tuple[str, str, str]] = []
# args 是 ExceptHookArgs，包含 thread、exc_type、exc_value、exc_traceback
threading.excepthook = lambda args: errors.append(
    (args.thread.name, args.exc_type.__name__, str(args.exc_value))
)
t = threading.Thread(target=lambda: 1 / 0, name='worker-1')
t.start()
t.join()
print('excepthook 收集到:', errors)
# excepthook 收集到: [('worker-1', 'ZeroDivisionError', 'division by zero')]
```
