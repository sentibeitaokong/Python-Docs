---
outline: [2, 3]
---

# 异步上下文变量 (contextvars)

`contextvars` 为异步并发代码提供**协程级隔离的隐式状态存储**。在单线程事件循环同时调度上百个用户请求时，它能让同一个请求链路上的路由、Service、数据库层和日志模块共享同一个 `request_id`、`user_id` 或租户信息，既无需在每个函数签名里层层透传参数，又绝不会与其他并发请求串台。

> [!TIP] 相关阅读
> 事件循环与 `Task` 并发调度机制见 [异步 I/O (asyncio)](/standardLibrary/concurrency/asyncio)；多线程场景对比见 [线程 (threading)](/standardLibrary/concurrency/threading)；结合 `with` 自动还原状态见 [上下文管理工具 (contextlib)](/standardLibrary/languageTools/contextlib)。

## 1. 模块概览

在传统多线程 Web 服务中，每个请求独占一个操作系统线程，可以用 `threading.local()` 存放当前请求的状态。但在 `asyncio`（如 FastAPI）中，**所有并发请求都在同一个线程内通过 `await` 交替执行**：用模块全局变量会被后来的请求瞬间覆盖，用 `threading.local()` 同样会因为共享同一线程而彻底串台。`contextvars` 将状态绑定在当前执行的逻辑上下文（`Context`）上，事件循环每次切换 `Task` 时都会自动切换对应的上下文视图。

[width(34,24,42)]

| 核心对象 / 函数             | 定位                 | 关键行为与规则                                               |
| :-------------------------- | :------------------- | :----------------------------------------------------------- |
| `ContextVar(name, default)` | 声明上下文变量       | 建议定义为模块级顶层常量，不要在函数内部反复新建。           |
| `var.get([default])`        | 读取当前上下文的值   | 未设置且无默认值时抛 `LookupError`。                         |
| `var.set(value)`            | 写入当前上下文的值   | 返回 `Token` 凭证，用于后续精确回退到修改前的旧值。          |
| `var.reset(token)`          | 恢复到修改前的状态   | 配合 `try/finally` 确保请求结束或离开作用域时干净还原。      |
| `copy_context()`            | 获取当前上下文浅拷贝 | 返回 `Context` 对象；`ctx.run(fn, *args)` 在该上下文中执行。 |

## 2. 基础使用

### 2.1 声明、读写与 `Token` 精确还原

把 `ContextVar` 声明在模块顶层。进入请求或子流程时调用 `.set()` 拿到 `Token`，退出时在 `finally` 中调用 `.reset(token)` 还原：

```python
from contextvars import ContextVar

# 模块顶层声明上下文变量，default 设定未赋值时的兜底返回值
trace_id_var: ContextVar[str] = ContextVar('trace_id', default='anonymous')

print(trace_id_var.get())        # anonymous（初始读取默认值）

# set() 修改当前上下文的值，并返回记录旧状态的 Token
token = trace_id_var.set('req-001')
print(trace_id_var.get())        # req-001

# reset(token) 将值精确回退到本次 set 之前的状态（即使支持多层嵌套也不会乱）
trace_id_var.reset(token)
print(trace_id_var.get())        # anonymous
```

### 2.2 并发协程间的完全隔离

当多个协程在同一个事件循环里通过 `gather` 或 `TaskGroup` 并发交错运行时，各自 `.set()` 的值彼此完全独立：

```py
import asyncio
from contextvars import ContextVar

current_user: ContextVar[str] = ContextVar('current_user', default='guest')

async def write_audit_log(action: str) -> str:
    # 故意挂起让出事件循环，让两个并发请求在时间上交错重叠
    await asyncio.sleep(0.02)
    # 恢复执行时，事件循环自动切回属于当前 Task 的上下文
    return f'{current_user.get()} 执行了 {action}'

async def handle_api(username: str, action: str) -> str:
    token = current_user.set(username)
    try:
        return await write_audit_log(action)
    finally:
        current_user.reset(token)

async def main() -> None:
    res = await asyncio.gather(
        handle_api('Alice', '创建知识库'),
        handle_api('Bob', '发起对话'),
    )
    print(res)  # ['Alice 执行了 创建知识库', 'Bob 执行了 发起对话']

asyncio.run(main())
```

### 2.3 父子任务的单向继承规则

用 `asyncio.create_task()` 或 `TaskGroup.create_task()` 派生子任务时，子任务会自动获得**父任务在创建那一刻的上下文浅拷贝**：

- **父传子自动生效**：父任务先 `set('trace-99')`，再创建的子任务直接 `.get()` 就能读到 `'trace-99'`；
- **子改值不反向污染父任务**：子任务内部再调用 `.set('child-trace')`，只会修改子任务自己的上下文副本，父任务和其他兄弟任务的值保持 `'trace-99'` 不变！

```py
import asyncio
from contextvars import ContextVar

span_var: ContextVar[str] = ContextVar('span', default='root')

async def child_worker() -> str:
    inherited = span_var.get()      # 自动继承父任务创建它时的 'parent-span'
    span_var.set('child-span')      # 子任务内部改写，不会反向影响父任务
    await asyncio.sleep(0.01)
    return f'子任务读取={inherited}, 改后={span_var.get()}'

async def main() -> None:
    span_var.set('parent-span')
    child_res = await asyncio.create_task(child_worker())
    # 子任务虽然改过 span_var，但父任务依然稳稳保持 'parent-span'
    print(child_res, '| 父任务当前=', span_var.get())
    # 子任务读取=parent-span, 改后=child-span | 父任务当前= parent-span

asyncio.run(main())
```

### 2.4 跨线程池传播：`to_thread` 与 `copy_context()`

如果在异步路由里需要把同步阻塞任务丢进工作线程，上下文能否带过去取决于调用方式：

- **`asyncio.to_thread(fn, ...)`**：Python 标准库内部**已经自动调用了 `copy_context()`**，工作线程里的 `fn` 可以直接 `.get()` 读到当前协程的 `trace_id`！
- **手动用 `ThreadPoolExecutor.submit(fn)`**：新线程默认是空白上下文，读不到协程里的值；必须先在协程里 `ctx = copy_context()`，再提交 `pool.submit(ctx.run, fn, ...)`：

```py
from concurrent.futures import ThreadPoolExecutor
from contextvars import ContextVar, copy_context

tenant_var: ContextVar[str] = ContextVar('tenant', default='none')

def sync_heavy_parse() -> str:
    return f'工作线程读到租户: {tenant_var.get()}'

tenant_var.set('acme_corp')
# 先捕获当前上下文快照，再用 ctx.run 包裹目标函数交给线程池执行
ctx = copy_context()
with ThreadPoolExecutor(max_workers=1) as pool:
    print(pool.submit(ctx.run, sync_heavy_parse).result())
    # 工作线程读到租户: acme_corp
```

## 3. 高频应用场景

### 3.1 搭配 `@contextmanager` 封装优雅的作用域开关

每次手写 `token = var.set(...)` + `try/finally: var.reset(token)` 容易漏写 `reset`。用 `contextlib.contextmanager` 包成上下文管理器后，无论是中间件还是多租户定时任务切换租户，一行 `with` 就能自动进出且支持嵌套：

```python
from contextlib import contextmanager
from contextvars import ContextVar

tenant_id_var: ContextVar[str | None] = ContextVar('tenant_id', default=None)

@contextmanager
def use_tenant(tenant_id: str):
    # 进入 with 块时绑定新租户，离开（含抛异常）时精准回退到外层原租户
    token = tenant_id_var.set(tenant_id)
    try:
        yield
    finally:
        tenant_id_var.reset(token)

with use_tenant('tenant_A'):
    print('外层:', tenant_id_var.get())     # 外层: tenant_A
    with use_tenant('tenant_B'):
        print('内层:', tenant_id_var.get()) # 内层: tenant_B
    print('恢复:', tenant_id_var.get())     # 恢复: tenant_A
```

### 3.2 给标准库 `logging` 自动注入当前协程的 `trace_id`

结合 `logging.Filter` 与 `ContextVar`，可以让全项目（甚至第三方库）打出的每一条标准日志都自动附带当前异步请求的追踪号，业务代码打日志时完全无需手动拼 `trace_id`：

```python
import logging
from contextvars import ContextVar

trace_var: ContextVar[str] = ContextVar('trace_id', default='-')

class TraceIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        # 每条日志输出前，动态从当前协程上下文取出 trace_id 挂到 record 属性上
        record.trace_id = trace_var.get()
        return True

handler = logging.StreamHandler()
handler.addFilter(TraceIdFilter())
handler.setFormatter(logging.Formatter('[%(trace_id)s] %(levelname)s: %(message)s'))

log = logging.getLogger('demo.ctx')
log.handlers = [handler]
log.setLevel(logging.INFO)
log.propagate = False

token = trace_var.set('req-8f3a')
log.info('开始调用向量检索')  # 输出: [req-8f3a] INFO: 开始调用向量检索
trace_var.reset(token)
```

## 4. 高频属性与函数

[width(26,28,46)]

| API                                | 用途                 | 返回值与常见坑                                                 |
| :--------------------------------- | :------------------- | :------------------------------------------------------------- |
| `ContextVar(name, *, default=...)` | 定义上下文变量       | 必须在模块顶层创建一次；**切勿把 `[]` 或 `{}` 设为 `default`** |
| `var.get([default])`               | 读取当前上下文值     | 未设置且未给 `default` 时抛 `LookupError`                      |
| `var.set(value)`                   | 设置新值             | 返回单次有效的 `Token` 对象                                    |
| `var.reset(token)`                 | 回退到旧值           | 同一个 `Token` 只能 reset 一次，重复调用抛 `RuntimeError`      |
| `copy_context()`                   | 浅拷贝当前 `Context` | 跨手动线程池传递上下文时配合 `ctx.run(fn, *args)`              |
| `asyncio.to_thread(fn, *args)`     | 异步桥接同步阻塞函数 | 标准库已自动传播当前 `Context`，无需手动 `copy_context()`      |

## 5. 总结

- `contextvars` 解决的是 **横切关注点（请求追踪 ID、多租户标识、语言区域、鉴权身份)** 的隐式传递，避免“为了最后一层打日志，把 `trace_id` 加进中间 10 层所有函数的参数里”。
- 不要滥用 `contextvars` 替代正常的业务函数入参！核心业务输入（如订单号、查询词）依然应显式通过函数参数传递，以保证代码可读、可单测。
- 牢记父子单向隔离：**创建子任务时自动继承快照，子任务内部 `.set()` 不影响父任务**。

> [!TIP] 选型建议
> 纯多线程程序可用 `threading.local()`；只要代码中包含 `async/await`（或同时混用协程与 `to_thread` 线程池），**一律统一使用 `contextvars`**（它在普通同步多线程中也同样具备线程隔离能力，一个机制通吃同步与异步）。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `ContextVar('history', default=[])` 会导致不同用户看到彼此的聊天记录？

- 如果把可变列表 `default=[]` 传给 `ContextVar`，所有没调用过 `.set()` 的请求执行 `var.get().append(msg)` 时，操作的都是**同一个全局默认列表**；
- 即便父任务调用了 `var.set([])`，派生子任务时 `copy_context()` 做的是**浅拷贝**——父子任务拿到的仍是同一个列表引用，原地 `.append()` 依然会互相看见！

**铁律**：`default` 只放 `None` 或不可变值；如果要存集合数据，每次进入新请求都显式 `var.set([])` 新建容器，或尽量存入不可变元组 `tuple` / `frozenset`。

```python
from contextvars import ContextVar

# 正确：默认值用 None，进入每个独立请求时再显式 set 一个全新列表
items_var: ContextVar[list[str] | None] = ContextVar('items', default=None)

def init_request_items() -> list[str]:
    buf: list[str] = []
    items_var.set(buf)
    return buf

print(init_request_items() is init_request_items())  # False，两次请求完全隔离
```

### 6.2 在异步生成器（如 FastAPI SSE 流式响应）里用 `contextvars` 有什么要注意的？

如果在请求中间件里写了 `try: return await call_next(request)` 并在 `finally: var.reset(token)`，要注意对于 `StreamingResponse`，`call_next` 返回响应头时中间件的 `finally` 可能已经提前执行完毕，而异步生成器函数体是在后续逐块发送响应体时才继续运行的。因此在 SSE 流式生成器内部需要用到的 `trace_id` 或 `user_id`，最稳妥的做法是在创建流生成器时**作为显式参数传入生成器函数**：

```py
import asyncio
from collections.abc import AsyncIterator
from contextvars import ContextVar

trace_var: ContextVar[str] = ContextVar('trace_id', default='none')

async def bad_stream() -> AsyncIterator[str]:
    # 误区：流式迭代发生在中间件 finally reset 之后，此时已读不到请求 trace_id
    for i in range(2):
        await asyncio.sleep(0.01)
        yield f'[{trace_var.get()}] chunk-{i}'

async def safe_stream(trace_id: str) -> AsyncIterator[str]:
    # 推荐：在创建生成器时显式捕获并传入 trace_id，不依赖外层上下文生命周期
    for i in range(2):
        await asyncio.sleep(0.01)
        yield f'[{trace_id}] chunk-{i}'

async def middleware(use_safe: bool) -> AsyncIterator[str]:
    token = trace_var.set('req-101')
    try:
        # 模拟 StreamingResponse：只返回异步生成器对象，尚未开始逐块消费
        return safe_stream(trace_var.get()) if use_safe else bad_stream()
    finally:
        trace_var.reset(token)     # 返回响应对象时即刻重置，早于后续逐块迭代

async def main() -> None:
    bad_chunks = [c async for c in await middleware(use_safe=False)]
    safe_chunks = [c async for c in await middleware(use_safe=True)]
    print('错误写法:', bad_chunks)  # 错误写法: ['[none] chunk-0', '[none] chunk-1']
    print('推荐写法:', safe_chunks) # 推荐写法: ['[req-101] chunk-0','[req-101] chunk-1']

asyncio.run(main())
```

### 6.3 `contextvars` 在普通同步多线程代码里能用吗？

完全可以！`Context` 在底层本身就是线程局部（Thread-Local）且协程局部（Task-Local）的：不同操作系统线程天然拥有各自独立的顶层 `Context`。因此编写通用基础库时直接使用 `contextvars`，无需再维护一套 `threading.local` 和一套 `ContextVar`：

```py
import threading, time
from contextvars import ContextVar

user_var: ContextVar[str] = ContextVar('user', default='main')
results: dict[str, str] = {}

def worker(name: str) -> None:
    # 每个操作系统线程拥有独立的顶层 Context，set() 互不干扰
    user_var.set(name)
    time.sleep(0.05)               # 故意停顿，让多个线程的执行期重叠
    results[name] = user_var.get()

threads = [threading.Thread(target=worker, args=(u,)) for u in ('Alice', 'Bob')]
for t in threads: t.start()
for t in threads: t.join()

print(results['Alice'], results['Bob'])  # Alice Bob
print('主线程:', user_var.get())          # 主线程: main
```
