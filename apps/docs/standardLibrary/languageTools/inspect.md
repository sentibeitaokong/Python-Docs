---
outline: [2, 3]
---

# 运行时自省与签名解析 (inspect)

`inspect` 允许程序在运行时“**看清对象自身的结构**”：读取函数的参数列表、默认值、类型注解和文档字符串，判断一个对象究竟是普通函数、协程函数还是异步生成器。它是 FastAPI 依赖注入、装饰器框架以及 AI Agent 自动将 Python 函数转换为大模型 Tool Schema 的底层核心模块。

> [!TIP] 相关阅读
> 五种参数形态的基础规则见 [函数基础与参数模型](/pythonBasics/functions/functionBasics)；装饰器中 `functools.wraps` 保留签名的机制见 [装饰器](/pythonBasics/functions/decorators)；读取解析后的类型提示搭配见 [类型注解 (typing)](/standardLibrary/languageTools/typing)。

## 1. 模块概览

内置的 `type()` 和 `dir()` 只能看到对象表层的类型与属性名列表；一旦要编写通用框架代码——例如“**自动把请求字典里的字段按参数名喂给目标函数**”或“**写一个同时兼容同步 `def` 与异步 `async def` 的装饰器**”——就必须借助 `inspect` 提取精确的签名对象 `Signature` 与可调用特征。

[width(15,51,34)]

| 能力分类     | 代表 API                                               | 典型用途                                                  |
| :----------- | :----------------------------------------------------- | :-------------------------------------------------------- |
| 签名与参数   | `signature`、`Parameter`、`BoundArguments`             | 解析函数入参名、默认值、参数种类，并在调用前预绑定校验。  |
| 可调用判定   | `iscoroutinefunction`、`isasyncgenfunction`、`isclass` | 区分同步函数、协程函数与异步生成器，实现双兼容装饰器。    |
| 文档与源码   | `getdoc`、`cleandoc`、`getsource`、`getfile`           | 提取去缩进的干净 docstring，供 CLI 或大模型工具描述使用。 |
| 类与成员检索 | `getmembers`、`getmro`                                 | 扫描类或模块中符合特定条件的公开方法、插件或路由处理器。  |

## 2. 基础使用

### 2.1 解析函数签名与参数元数据：`signature`

`inspect.signature(fn)` 返回 `Signature` 对象，其 `.parameters` 是一个按声明顺序排列的有序映射，每个条目都是包含名称、种类（`kind`）、默认值和注解的 `Parameter` 对象：

```python
import inspect

def search_docs(query: str, top_k: int = 5, *, rerank: bool = True) -> list[str]:
    return [query] * top_k

sig = inspect.signature(search_docs)
for name, param in sig.parameters.items():
    # Parameter.empty 是特殊哨兵类，用于区分“没写默认值”与“默认值本身是 None”
    has_default = param.default is not inspect.Parameter.empty
    print(name, param.kind.name, param.annotation.__name__, has_default)
# query POSITIONAL_OR_KEYWORD str False
# top_k POSITIONAL_OR_KEYWORD int True
# rerank KEYWORD_ONLY bool True
```

判断参数是否有默认值或注解时，**绝不能写 `if param.default is not None:`**（因为用户很可能显式写了 `timeout: float | None = None`），必须与哨兵 `inspect.Parameter.empty` 比较。

### 2.2 预绑定实参与补齐默认值：`bind`

在实际调用函数前，`sig.bind(*args, **kwargs)` 可以模拟解释器的参数绑定过程：入参缺失或多余会提前抛出 `TypeError`，调用 `.apply_defaults()` 还能把未传的默认参数一并补齐成完整字典，非常适合做审计日志或缓存键归一化：

```python
import inspect

def create_chat(model: str, temperature: float = 0.7) -> None:
    pass

sig = inspect.signature(create_chat)
# 将调用方传入的位置参数和关键字参数统一映射到形参名上
bound = sig.bind('gemini-2.5-pro')
# 补齐未显式传入的默认参数 temperature=0.7
bound.apply_defaults()
print(dict(bound.arguments))  # {'model': 'gemini-2.5-pro', 'temperature': 0.7}
```

### 2.3 精确判定协程与生成器函数

在异步工程中，普通函数、生成器、协程函数和异步生成器的调用方式完全不同，靠 `callable(fn)` 无法区分，应使用 `inspect` 的专用判定函数：

```python
import inspect

def sync_fn():
    return 1

async def coro_fn():
    return 1

async def async_gen_fn():
    yield 1

# iscoroutinefunction 识别 async def + return 的协程函数
print(inspect.iscoroutinefunction(coro_fn))        # True
# 注意：含 yield 的 async def 是异步生成器函数，iscoroutinefunction 会返回 False！
print(inspect.iscoroutinefunction(async_gen_fn))   # False
print(inspect.isasyncgenfunction(async_gen_fn))    # True
print(inspect.isfunction(sync_fn))                 # True
```

如果拿到的不是函数定义而是**调用后的返回值**（如协程对象或 `Future`），则用 `inspect.isawaitable(obj)` 判断它能否放在 `await` 后面。

### 2.4 提取整洁文档与源码位置：`getdoc`

直接读 `fn.__doc__` 会保留函数体内的缩进空格和首尾空行；`inspect.getdoc(obj)` 会自动按最小公共缩进对齐并清理首尾空白，输出干净的多行文本：

```python
import inspect

def fetch_weather(city: str) -> str:
    """
    查询指定城市的实时天气。
    参数 city 为城市中文名。
    """
    return f'{city}: 晴'

# getdoc 自动剥离函数级缩进，非常适合提取出来塞进大模型 Tool 的 description 字段
print(inspect.getdoc(fetch_weather))
# 查询指定城市的实时天气。\n参数 city 为城市中文名。
```

## 3. 高频应用场景

### 3.1 自动生成大模型 Tool Calling 的 JSON Schema（AI Agent 核心原理）

LangChain、FastMCP 等框架之所以贴一个 `@tool` 就能把普通 Python 函数变成大模型可调用的工具，底层正是组合了 `inspect.signature`、`inspect.getdoc` 和 `typing.get_type_hints`：

```python
import inspect
import json
from typing import get_type_hints

PY_TO_JSON_TYPE = {str: 'string', int: 'integer', float: 'number', bool: 'boolean'}

def build_tool_schema(fn) -> dict:
    sig = inspect.signature(fn)
    # get_type_hints 能正确解析字符串延迟注解，比直接读 param.annotation 更稳健
    hints = get_type_hints(fn)
    properties, required = {}, []

    for name, param in sig.parameters.items():
        py_type = hints.get(name, str)
        properties[name] = {'type': PY_TO_JSON_TYPE.get(py_type, 'string')}
        # 没有默认值的参数即视为大模型调用时的必填字段
        if param.default is inspect.Parameter.empty:
            required.append(name)

    return {
        'name': fn.__name__,
        'description': inspect.getdoc(fn) or '',
        'parameters':{'type': 'object', 'properties': properties, 'required': required},
    }

def query_stock(symbol: str, days: int = 7) -> dict:
    """查询股票最近 N 天的收盘价序列。"""
    return {'symbol': symbol, 'days': days}

print(json.dumps(build_tool_schema(query_stock), ensure_ascii=False))
```

### 3.2 编写同步 / 异步双兼容的通用装饰器

工程工具库里的计时、鉴权、埋点装饰器往往既要能装饰同步函数，也要能装饰 `async def` 路由。用 `inspect.iscoroutinefunction` 在装饰阶段一次分流即可零开销兼容两者：

```py
import asyncio
import functools
import inspect

def trace_call(fn):
    # 定义阶段一次性判断目标是否为协程函数，返回对应形态的包装器
    if inspect.iscoroutinefunction(fn):
        @functools.wraps(fn)
        async def async_wrapper(*args, **kwargs):
            print(f'[async] 进入 {fn.__name__}')
            return await fn(*args, **kwargs)
        return async_wrapper

    @functools.wraps(fn)
    def sync_wrapper(*args, **kwargs):
        print(f'[sync] 进入 {fn.__name__}')
        return fn(*args, **kwargs)
    return sync_wrapper

@trace_call
def add(a: int, b: int) -> int:
    return a + b

@trace_call
async def async_add(a: int, b: int) -> int:
    await asyncio.sleep(0)
    return a + b

print(add(1, 2))  # [sync] 进入 add \n 3
# 注：浏览器在线运行时可将下行改为 print(await async_add(3, 4))
print(asyncio.run(async_add(3, 4)))
```

### 3.3 按函数签名自动按需注入上下文依赖（极简 FastAPI `Depends` 原理）

当框架持有一个包含 `request`、`db`、`current_user` 的上下文池，而某个处理函数只声明了其中一部分参数时，用 `inspect.signature` 按名字挑选注入，调用方无需接收用不到的参数：

```python
import inspect

def invoke_with_di(handler, context: dict):
    sig = inspect.signature(handler)
    # 只从上下文池中挑出目标函数签名里声明过的参数传入
    kwargs = {
        name: context[name]
        for name in sig.parameters
        if name in context
    }
    return handler(**kwargs)

def get_profile(current_user: str) -> str:
    return f'当前登录: {current_user}'

ctx = {'request': '<Req>', 'db': '<Session>', 'current_user': 'alice'}
print(invoke_with_di(get_profile, ctx))  # 当前登录: alice
```

## 4. 高频属性与函数

[width(27,17,56)]

| API                                  | 用途                 | 返回值与常见坑                                                   |
| :----------------------------------- | :------------------- | :--------------------------------------------------------------- |
| `inspect.signature(callable)`        | 获取可调用对象签名   | 默认自动顺着 `__wrapped__` 穿透装饰器（前提是用了 `@wraps`）     |
| `inspect.Parameter.empty`            | 无默认值/无注解哨兵  | 必须用 `is Parameter.empty` 判断，切勿用 `is None`               |
| `sig.bind(*args, **kwargs)`          | 预绑定实参到形参     | 返回 `BoundArguments`；调 `.apply_defaults()` 补齐默认值         |
| `inspect.iscoroutinefunction(obj)`   | 是否为 `async def`   | 支持穿透 `@wraps` 与 `functools.partial`；异步生成器返回 `False` |
| `inspect.isasyncgenfunction(obj)`    | 是否为异步生成器函数 | 识别含 `yield` 的 `async def`                                    |
| `inspect.isawaitable(obj)`           | 对象能否被 `await`   | 检查的是**调用后的返回值**（协程对象/Task/Future），而非函数本身 |
| `inspect.getdoc(obj)`                | 提取去缩进文档字符串 | 无文档时返回 `None`，拼接前常写 `getdoc(fn) or ''`               |
| `inspect.getsource(obj)`             | 获取对象 Python 源码 | 动态 `exec` 生成或交互式终端输入的函数可能抛 `OSError`           |
| `inspect.getmembers(obj, predicate)` | 列出满足条件的属性   | 返回按名字排序的 `(name, value)` 列表                            |

## 5. 总结

- `inspect.signature` 是连接“**函数声明**”与“**框架自动化调度**”（依赖注入、参数绑定、AI Tool Schema 生成）的核心桥梁。
- 自定义装饰器务必加上 `@functools.wraps(fn)`，否则 `inspect.signature` 只能看到外层 `(*args, **kwargs)`，会导致 FastAPI 路由和 Agent 工具解析彻底失效。
- 区分“**检查函数定义**”（`iscoroutinefunction`）与“**检查调用结果**”（`isawaitable`），并注意含 `yield` 的 `async def` 属于 `isasyncgenfunction`。

> [!TIP] 选型建议
> 业务常规分支优先用多态或字典分派；只有在编写**通用装饰器、插件注册器、依赖注入容器或大模型函数工具转换器**这类基础设施代码时，才引入 `inspect` 自省。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么装饰器忘了写 `@functools.wraps`，FastAPI 路由或 Agent 工具就报错了？

`inspect.signature(fn)` 默认设置 `follow_wrapped=True`，会沿着函数对象上的 `__wrapped__` 属性一直找到最里层的原始业务函数签名。如果你的装饰器直接返回裸 `def wrapper(*args, **kwargs):` 而没加 `@functools.wraps(fn)`，就没有 `__wrapped__` 链，框架看到的签名就变成了宽泛的 `args` 和 `kwargs`，自然无法提取真实的业务参数名与类型。

```python
import functools
import inspect

def bad_deco(fn):
    def wrapper(*args, **kwargs):
        return fn(*args, **kwargs)
    return wrapper

def good_deco(fn):
    @functools.wraps(fn)  # 自动挂载 __wrapped__，让 signature 穿透回原函数
    def wrapper(*args, **kwargs):
        return fn(*args, **kwargs)
    return wrapper

@bad_deco
def f1(user_id: int) -> None: ...

@good_deco
def f2(user_id: int) -> None: ...

print(inspect.signature(f1))  # (*args, **kwargs) -> 原始签名丢失！
print(inspect.signature(f2))  # (user_id: int) -> None -> 完整保留
```

### 6.2 为什么读类型注解推荐用 `typing.get_type_hints(fn)` 而不是直接用 `param.annotation`？

当模块顶部开启了 `from __future__ import annotations`（延迟求值）或写了字符串前向引用 `'User'` 时，`inspect.signature(fn)` 里的 `param.annotation` 拿到的只是**纯字符串 `'int'`** 而非真正的类型对象 `int`！把 `inspect.signature`（拿参数顺序与默认值）和 `typing.get_type_hints(fn)`（拿解析还原后的真实类型对象）配合使用最稳妥：

```python
from __future__ import annotations  # 开启后，所有类型注解在运行时都以字符串保存
import inspect
import typing

def load_user(uid: int, limit: int = 10) -> User:
    return User()

class User:
    pass

sig = inspect.signature(load_user)
# 直接读 param.annotation 拿到的是纯字符串 'int'，而非真正的 int 类型对象
raw_ann = sig.parameters['uid'].annotation
print(repr(raw_ann), raw_ann is int)                  # 'int' False

# get_type_hints() 会在命名空间中解析延迟注解与前向引用，还原真实类型对象
hints = typing.get_type_hints(load_user)
print(hints['uid'] is int, hints['return'] is User)   # True True

# 推荐组合：signature 拿顺序与是否必填，get_type_hints 拿真实类型
schema = {
    name: (hints[name].__name__, p.default is inspect.Parameter.empty)
    for name, p in sig.parameters.items()
}
print(schema)  # {'uid': ('int', True), 'limit': ('int', False)}
```

### 6.3 `inspect.signature` 在高频循环里反复调用慢吗？

相比普通属性访问，`inspect.signature()` 每次构造 `Signature` 和参数字典有一定反射开销。像 FastAPI 和各类 Agent 框架都是在**路由注册 / `@tool` 装饰阶段（服务启动时）解析一次并把结果缓存起来**，请求到来时直接查缓存，不要在每秒上万次的内层热循环里重复调用 `inspect.signature`。
