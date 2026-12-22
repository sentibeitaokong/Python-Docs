---
outline: [2, 3]
---

# 上下文管理工具 (contextlib)

`contextlib` 把“**进入时准备资源、退出时清理资源**”的代码封装成 `with` 语句可用的对象。最常用的是 `@contextmanager`，另外还有忽略异常、临时重定向输出和动态管理多个资源的小工具。

> [!TIP] 相关阅读
> `with` 协议的完整写法见 [上下文管理器](/pythonBasics/functions/contextManagers)；生成器与 `yield` 的基础见 [生成器](/pythonBasics/functions/generators)；文件操作见 [操作系统接口 (os)](/standardLibrary/filesAndSystem/os)。

## 1. 模块概览

自己写 `with` 需要实现 `__enter__` 和 `__exit__`，样板代码不少。`contextlib` 提供两种省事的写法：用`@contextmanager`装饰一个生成器，或者直接用现成的`suppress`、`closing`、`redirect_stdout`等工具。

[width(30,30,40)]

| 工具                    | 用途                     | 说明                                                |
| :---------------------- | :----------------------- | :-------------------------------------------------- |
| `contextmanager`        | 把生成器变成上下文管理器 | `yield` 前是进入逻辑，`yield` 后是退出逻辑。        |
| `asynccontextmanager`   | 异步版本                 | 配合 `async with` 使用。                            |
| `suppress(*exceptions)` | 忽略指定异常             | 比 `try/except/pass` 更短。                         |
| `closing(obj)`          | 退出时调用 `obj.close()` | 适合没有实现 `with` 的对象。                        |
| `redirect_stdout(file)` | 临时重定向标准输出       | 测试或捕获 `print` 输出。                           |
| `nullcontext(value)`    | 什么都不做的上下文       | 让“**有时需要 `with`、有时不需要**”的代码保持统一。 |
| `ExitStack`             | 动态管理多个资源         | 资源数量在运行时才确定时使用。                      |

## 2. 基础使用

### 2.1 `@contextmanager`

```python
import time
from contextlib import contextmanager

# 装饰器把生成器函数转换成上下文管理器
@contextmanager
def timer():
    # perf_counter 是高精度计时器，返回秒数
    start = time.perf_counter()
    try:
        # yield 暂停函数，把控制权交给 with 块
        yield                        # with 块在这里执行
    finally:
        # f-string 内嵌表达式，:.3f 表示保留三位小数
        print(f'耗时 {time.perf_counter() - start:.3f}s')

# with 进入时执行 yield 前代码，退出时执行 finally
with timer():
    sum(range(100_000))
```

`yield` 之前是进入逻辑，之后是退出逻辑。必须把 `yield` 放进 `try/finally`，否则 `with` 块里抛异常时清理代码不会执行。生成器只能进入一次，同一个上下文管理器对象不能重复 `with`。

### 2.2 `@asynccontextmanager`

```python
import asyncio
from contextlib import asynccontextmanager

# 装饰器把异步生成器（async def + yield）转换成异步上下文管理器
@asynccontextmanager
async def open_connection(name: str):
    await asyncio.sleep(0.05)            # 模拟异步建连（__aenter__）
    print(f'连接 {name} 已建立')
    conn = {'name': name, 'open': True}
    try:
        # yield 把资源对象交给 async with ... as conn
        yield conn                       # async with 块在这里执行
    finally:
        # 无论块内是否抛异常，退出时都会 await 异步释放资源（__aexit__）
        await asyncio.sleep(0.05)
        conn['open'] = False
        print(f'连接 {name} 已关闭')

async def main() -> None:
    # 必须配合 async with 使用，不能用普通的 with
    async with open_connection('db') as conn:
        print('使用中:', conn['open'])
    print('退出后:', conn['open'])

asyncio.run(main())
# 输出：
# 连接 db 已建立
# 使用中: True
# 连接 db 已关闭
# 退出后: False
```

`@asynccontextmanager` 是 `@contextmanager` 的异步版本，用来替代手写 `__aenter__` / `__aexit__`。适合“**进入和退出本身都需要 `await`**”的场景（例如异步数据库连接、异步客户端会话、FastAPI 的 `lifespan` 生命周期管理）。与同步版本一样，被装饰的函数必须恰好 `yield` 一次、清理逻辑放进 `try/finally`，且同一个管理器实例只能使用一次；使用时必须配合 `async with`，不能用普通的 `with`。

### 2.3 `suppress` 忽略指定异常

```py
import os
from contextlib import suppress

# 参数是异常类型，匹配到的异常在此块内被静默跳过
with suppress(FileNotFoundError):
    os.remove('not-exists.txt')      # 不存在也不报错
```

`suppress` 只吞掉列出的异常类型，其他异常照常抛出。

### 2.4 `closing` 退出时关闭对象

```py
from contextlib import closing

# closing 退出时调用对象的 close()，不抑制异常
with closing(open('a.txt', 'w', encoding='utf-8')) as f:
    f.write('hello')                 # 退出时自动 close
```

`closing` 适合只有 `close()` 没有 `with` 的对象。

### 2.5 `nullcontext` 空上下文

```python
from contextlib import nullcontext

# 空上下文：as 拿到传给 nullcontext 的值
with nullcontext('fallback') as value:
    print(value)                     # fallback
```

`nullcontext` 让可选资源的分支写法保持一致。

### 2.6 `ExitStack` 动态管理资源

```python
from contextlib import ExitStack

# ExitStack 动态收集资源，退出时统一按后进先出清理
with ExitStack() as stack:
    # enter_context 手动进入上下文，并登记它的退出动作
    files = [
        # 列表推导式逐个打开文件，结果收集成列表
        stack.enter_context(open(name, 'w', encoding='utf-8'))
        for name in ('a.txt', 'b.txt')
    ]
    for f in files:
        f.write('x')
# 退出时按相反顺序关闭所有文件
```

`ExitStack` 按后进先出的顺序退出，中途任何一步失败也会清理已经进入的资源。资源数量固定时，直接写多个 `with` 更清楚。

## 3. 高频应用场景

### 3.1 捕获 `print` 输出

```python
import io
from contextlib import redirect_stdout

# StringIO 是内存中的文本缓冲区，可像文件一样读写
buffer = io.StringIO()
# 在块内把 sys.stdout 临时指向 buffer
with redirect_stdout(buffer):
    print('你好')
# getvalue 取出全部内容，strip 去掉末尾换行
print(buffer.getvalue().strip())   # 你好
```

测试里捕获输出很方便；业务代码更推荐把结果作为返回值，而不是解析标准输出。

### 3.2 临时切换工作目录

```python
import os, tempfile
from contextlib import contextmanager

# 用生成器实现一个临时切换目录的上下文管理器
@contextmanager
def chdir(path):
    # 先记住进入前的当前工作目录
    old = os.getcwd()
    os.chdir(path)
    try:
        # yield 处暂停，with 块执行完后进入 finally
        yield
    finally:
        # 无论是否异常都恢复原目录
        os.chdir(old)

# TemporaryDirectory 退出时自动删除临时目录
with tempfile.TemporaryDirectory() as tmp:
    # 嵌套 with，两个上下文依次进入、逆序退出
    with chdir(tmp):
        open('a.txt', 'w', encoding='utf-8').close()
    print(os.getcwd() != tmp)        # True，已还原
```

`chdir` 是进程级状态，多线程下不安全；需要并发处理多个目录时用绝对路径。

## 4. 高频属性与函数

[width(34,26,40)]

| API                         | 用途                 | 返回值与常见坑                                 |
| :-------------------------- | :------------------- | :--------------------------------------------- |
| `contextmanager(fn)`        | 生成器转上下文管理器 | `fn` 必须恰好 `yield` 一次。                   |
| `asynccontextmanager(fn)`   | 异步上下文管理器     | 用于 `async with`。                            |
| `closing(obj)`              | 退出时 `close()`     | 不抑制异常；对象必须有 `close`。               |
| `suppress(*exc)`            | 忽略异常             | 只处理列出的类型，其他继续传播。               |
| `redirect_stdout(target)`   | 重定向标准输出       | 目标需要 `write()` 方法。                      |
| `redirect_stderr(target)`   | 重定向标准错误       | 常用于日志或测试。                             |
| `nullcontext(enter_result)` | 空上下文             | `as` 拿到传入的值。                            |
| `ExitStack`                 | 动态资源栈           | `enter_context()`、`callback()`、`pop_all()`。 |

## 5. 总结

- `@contextmanager` 用生成器写 `with`：`yield` 前准备，`yield` 后清理。
- 清理逻辑放 `try/finally`，生成器上下文管理器只能进入一次。
- `suppress`、`closing`、`redirect_stdout` 覆盖常见小需求；资源数量动态时用 `ExitStack`。
- 只需要捕获异常时，`try/except` 比自定义上下文管理器更直接。

> [!TIP] 选型建议
> 临时改变全局状态、成对清理的少量逻辑用 `@contextmanager`；只是捕获异常直接 `try/except`；资源数量动态变化用 `ExitStack`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `@contextmanager` 的函数只能用一次？

它返回的是一次性生成器，第一次 `with` 结束后生成器已经耗尽，再次进入不会重新执行函数体。需要重复使用时，调用一次工厂函数生成新的上下文管理器。

```python
from contextlib import contextmanager

# 装饰后的 tag 是“工厂函数”，每次调用返回新的管理器
@contextmanager
def tag():
    # yield 的值本来会作为 as 接收的结果
    yield 'x'

# 调用一次得到带生成器的管理器
manager = tag()
with manager:
    pass
# 同一个管理器再次进入时生成器已耗尽
try:
    with manager:
        pass
except (RuntimeError, AttributeError) as e:
    # __name__ 取异常类的名字字符串
    print(type(e).__name__)   # 多数版本是 AttributeError
```

### 6.2 `suppress` 会吞掉所有异常吗？

不会。它只忽略参数里列出的异常类型，其他异常照常抛出；也不建议用它包住过大的代码块，否则真正的错误会被掩盖。

```python
from contextlib import suppress

# 只吞 ValueError，其他类型的异常继续向外传播
with suppress(ValueError):
    # int 转换失败抛 ValueError，正好被上面吞掉
    int('abc')           # 被忽略
try:
    with suppress(ValueError):
        # 这里抛的是 ZeroDivisionError，不在忽略名单里
        1 / 0            # ZeroDivisionError 照常抛出
# 外层 try 接住没被 suppress 处理掉的异常
except ZeroDivisionError:
    print('ZeroDivisionError 照常抛出')
```
