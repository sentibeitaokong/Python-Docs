---
outline: [2, 3]
---

# 线程 (threading)

`threading` 让同一进程内的多条执行流并发运行，线程共享内存和全局变量。它适合网络、磁盘等 I/O 等待密集的场景；受 GIL 限制，纯 Python 的 CPU 密集任务不会因多线程而变快。

> [!TIP] 相关阅读
> 单线程支撑大量并发连接见 [异步 I/O](/pythonBasics/standardLibrary/concurrency/asyncio)；锁可以用 `with` 自动释放，见 [上下文管理器](/pythonBasics/functions/contextManagers)；绕开 GIL 做 CPU 并行可改用 [子进程](/pythonBasics/standardLibrary/concurrency/subprocess)。

## 1. 模块概览

Python 启动时只有一个主线程。读文件、发请求、等数据库时 CPU 往往空闲，`threading` 把这些等待时间让给其他线程。线程共享同一份内存，通信没有序列化开销，代价是共享可变状态必须显式同步。核心对象包括 `Thread`（`start()` 启动、`join()` 等待）、同步原语 `Lock`/`RLock`/`Event`/`Condition`/`Semaphore`，以及高层线程池 `ThreadPoolExecutor`。

[width(9,39,52)]

| 类别 | 代表                              | 定位                                         |
| :--- | :-------------------------------- | :------------------------------------------- |
| 线程 | `Thread`、`ThreadPoolExecutor`    | 手动创建或交给线程池调度，`join` 等待结束。  |
| 互斥 | `Lock`、`RLock`                   | 保护共享可变状态，`RLock` 允许同一线程重入。 |
| 协作 | `Event`、`Condition`、`Semaphore` | 用标志、条件或配额协调多个线程。             |
| 队列 | `queue.Queue`                     | 线程安全的生产者-消费者缓冲。                |

它是标准库最底层的并发工具，`queue`、`socketserver` 和许多第三方库都建立在它之上。**该用**：调用没有异步版本的阻塞库、需要共享内存中的大对象、任务在几十到几百之间。**别用**：想靠线程加速纯计算、需要隔离崩溃和内存、需要复杂任务编排，这些情况改用多进程或任务队列。

## 2. 基础使用

### 2.1 创建线程与 join

```python
import threading, time

def worker() -> None:      # -> None 是返回值注解，表示不返回数据
    time.sleep(0.2)        # 模拟 I/O 等待，让出 GIL
    print('子线程结束')

# 列表推导式创建 3 个 Thread，target 指定线程要运行的函数
threads = [threading.Thread(target=worker) for _ in range(3)]
for t in threads: t.start()   # 启动后立即返回
for t in threads: t.join()    # 主线程阻塞到该线程结束
```

`start()` 只是把线程交给操作系统，执行顺序不确定。`join()` 阻塞调用它的线程。非 daemon 线程在解释器退出前会被等待；`daemon=True` 的线程随主线程结束被终止，清理代码可能来不及执行。

### 2.2 共享状态与 Lock

```python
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

```python
import threading

ready = threading.Event()   # 线程间共享的布尔标志，初始为 False

def worker():
    ready.wait()            # 阻塞，直到别的线程 set()
    print('开始处理')

t = threading.Thread(target=worker)
t.start()
ready.set()                 # 通知等待中的线程
t.join()
```

`Event` 是带超时的布尔标志，适合一次性通知。

### 2.4 `Timer`：延迟执行

```python
import threading

ready = threading.Event()   # 线程间共享的布尔标志，初始为 False
# Timer 到期后在独立线程调用 ready.set，把标志置为 True
threading.Timer(0.2, ready.set).start()  # Timer 在独立线程延迟执行
if ready.wait(timeout=1):                 # 超时返回 False
    print('开始处理')
```

`Timer` 在独立线程里延迟调用指定函数，代码里用它到期后调用 `ready.set`。

### 2.5 `Condition`：满足条件才继续

```python
import threading

cond = threading.Condition()   # 条件变量自带一把锁
items = []
def consumer():
    with cond:                 # 进入前自动获取锁
        while not items:       # 被唤醒后要重新检查条件
            cond.wait()
        print(items.pop())
t = threading.Thread(target=consumer); t.start()
with cond:
    items.append('data'); cond.notify()   # 唤醒一个等待中的线程
t.join()
```

`Condition` 用于“**满足条件才继续**”的循环等待，必须配合锁并写成 `while not 条件: cond.wait()`，被唤醒后重新检查。

### 2.6 `Semaphore`：限制并发数

```python
import threading, time

sem = threading.Semaphore(2)   # 最多允许 2 个线程同时进入
def worker():
    with sem:                  # 获取许可，离开时自动释放
        time.sleep(0.2)
        print('工作中')

threads = [threading.Thread(target=worker) for _ in range(4)]
for t in threads: t.start()
for t in threads: t.join()
```

`Semaphore(n)` 用 n 个许可限制同时进入的线程数；`BoundedSemaphore` 会在释放超发时报错。

## 3. 高频应用场景

### 3.1 线程池并发发起 I/O

```python
from concurrent.futures import ThreadPoolExecutor

def fetch(i: int) -> str:      # 参数与返回值注解，运行时不做检查
    return f'结果 {i}'          # f-string 把 i 格式化成字符串

# with 退出时自动关闭线程池，并等待已提交任务结束
with ThreadPoolExecutor(max_workers=4) as pool:
    print(list(pool.map(fetch, range(6))))   # 并发执行，按输入顺序返回
```

线程数受目标站点限流和文件描述符限制，通常从 8–32 起步，不是越多越好；任务函数不要无限阻塞，否则池会被占满。规模更大且客户端支持异步时换 `asyncio`。

### 3.2 后台轮询与优雅停止

```python
import threading, time

stop = threading.Event()   # 共享停止标志，初始未设置
def poll() -> None:
    while not stop.is_set():   # 每轮检查是否收到停止信号
        stop.wait(1)       # 等 1 秒，set() 立刻唤醒

# daemon=True：主线程退出时该线程随之结束
t = threading.Thread(target=poll, daemon=True)
t.start()
time.sleep(2.5)            # 主线程等待约 2.5 秒
stop.set()                 # 设置标志，唤醒 wait 中的子线程
t.join()                   # 等待子线程真正结束
```

用 `Event` 而非 `while True` 加 `sleep`，停止信号能立即生效；daemon 防止忘记停止导致进程挂住，但可靠收尾仍要显式 `set()` 再 `join()`。

### 3.3 生产者-消费者队列

```python
import queue, threading

# 变量注解：队列元素是 int 或 None；maxsize 限制最多 10 个
q: queue.Queue[int | None] = queue.Queue(maxsize=10)
def producer() -> None:
    for i in range(3):
        q.put(i)           # put 在队列满时会阻塞，形成背压
    q.put(None)            # 哨兵：通知消费者结束

def consumer() -> None:
    # 海象运算符 := 先把 get() 的结果赋给 item 再判断
    while (item := q.get()) is not None:
        print('处理', item)

threads = [threading.Thread(target=consumer), threading.Thread(target=producer)]
for t in threads: t.start()
for t in threads: t.join()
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

```python
import threading; count = 0; lock = threading.Lock()   # 分号分隔多条简单语句
def add():
    global count        # 声明修改模块级 count
    for _ in range(100_000):
        with lock:      # 锁保证自增整体不被其他线程打断
            count += 1
```

### 6.2 同一把 Lock 连续 acquire 两次为什么卡死？

`Lock` 不记录持有者，同一线程第二次 `acquire()` 也会等待永远不会释放的锁；需要重入就换 `RLock`。

```python
# Lock 不可重入：同一线程第二次 acquire 会一直等这把锁
import threading; lock = threading.Lock(); lock.acquire(); lock.acquire()   # 永久阻塞
```

### 6.3 子线程抛异常，主线程为什么毫不知情？

未捕获的异常只通过 `threading.excepthook` 打印堆栈，不会传播到 `join()`；需要感知失败就用 `ThreadPoolExecutor`，异常在 `result()` 时重新抛出。

```python
import threading
# lambda 是匿名函数，这里故意除零制造未捕获异常
t = threading.Thread(target=lambda: 1 / 0); t.start()
t.join()          # 只打印异常，主线程继续
```
