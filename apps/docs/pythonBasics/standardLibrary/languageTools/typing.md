---
outline: [2, 3]
---

# 类型注解 (typing)

`typing` 提供写在函数签名、变量和类属性上的类型提示，让编辑器和 `mypy` / `pyright` 在运行前发现类型错误。注解默认只是元数据，Python 不会在运行时强制检查。

> [!TIP] 相关阅读
> 基本数据类型见 [数据类型](/pythonBasics/basic/dataTypes)；函数参数与返回值见 [函数基础](/pythonBasics/functions/functionBasics)；数据类的字段注解见 [数据类 (dataclasses)](/pythonBasics/standardLibrary/languageTools/dataclasses)。

## 1. 模块概览

Python 是动态类型语言，参数传错类型通常要等运行到那一行才报错。类型注解把“**期望什么类型**”写进代码，静态检查工具据此提前提示；它不改变运行时行为，也不做数据校验。

[width(31,29,40)]

| 写法                      | 含义                     | 说明                            |
| :------------------------ | :----------------------- | :------------------------------ |
| `int`、`str`、`list[int]` | 基础类型与容器           | 3.9+ 可直接用小写容器。         |
| `X \| None`               | 可选值                   | 3.10+；旧版本写 `Optional[X]`。 |
| `Union[A, B]`             | 多选一                   | 3.10+ 可写成 `A \| B`。         |
| `Literal['r', 'w']`       | 只能是列出的字面量       | 适合模式、方向这类固定选项。    |
| `Callable[[int], str]`    | 可调用对象               | 方括号里是参数类型和返回类型。  |
| `TypedDict`               | 字典的固定键与值类型     | 运行时仍是普通 `dict`。         |
| `Protocol`                | 结构化子类型（鸭子类型） | 不要求继承，只要求有对应方法。  |
| `Any`                     | 关闭检查                 | 尽量少用，会丢失后续类型信息。  |

## 2. 基础使用

### 2.1 变量与函数签名

```python
# 参数名后的 : 是类型注解，-> 后是返回值类型
def greet(name: str, times: int = 1) -> str:
    return f'你好，{name}！' * times   # 字符串乘法重复拼接

age: int | None = None        # 变量注解：int 或 None
scores: list[float] = [90.5, 88.0]   # 3.9+ 内置容器可直接写泛型
print(greet('张三', 2), age, scores)
```

参数和返回值用 `:` 与 `->` 标注，变量用 `名字: 类型`。注解不会在运行时阻止 `greet(123)`，只会在静态检查时提示。`int | None` 表示“**整数或空值**”，3.10 起可用。

### 2.2 `Optional`、`Union` 与 `Literal`

```python
from typing import Literal, Optional

# Optional[int] 等价 int | None；Literal 限定只能取列出的值
def connect(host: str, port: Optional[int] = None, mode: Literal['r', 'w']= 'r')-> None:
    print(host, port, mode)

connect('localhost')            # 只传 host，其余用默认值
connect('localhost', 5432, 'w') # 按位置依次传入 host、port、mode
```

`Optional[int]` 等价于 `int | None`，不是“**可选参数**”的意思；参数有没有默认值由 `= None` 决定。`Literal` 把取值限制在几个字面量里，适合方向、模式、级别。

### 2.3 容器与可调用对象

```python
from typing import Callable, Iterable

# Callable[[int], int] 表示“接收 int、返回 int 的可调用对象”
def apply(fn: Callable[[int], int], values: Iterable[int]) -> list[int]:
    return [fn(v) for v in values]   # 列表推导式逐项调用 fn

print(apply(abs, [-1, 2, -3]))    # [1, 2, 3]
```

`Callable[[参数类型], 返回类型]` 描述函数；`Iterable[int]` 表示“**能迭代出整数**”，比具体写 `list` 更宽松，列表、元组、生成器都能传。

### 2.4 泛型：`TypeVar` 与 `Generic`

```python
from typing import Generic, Sequence, TypeVar

# TypeVar 声明类型变量 T，让函数输入和输出保持同一类型
T = TypeVar('T')

def first(items: Sequence[T]) -> T:
    return items[0]   # 返回值类型随传入序列的元素类型自动推导

# 继承 Generic[T] 定义泛型类，实例化时可指定具体元素类型
class Box(Generic[T]):
    def __init__(self, value: T) -> None:
        self.value = value   # 保存任意类型 T 的值

print(first([10, 20]), Box('hello').value)   # 10 hello
```

`TypeVar` 可以把函数参数与返回值的类型关联起来，避免为了通用性退化成 `Any`；自定义容器类继承 `Generic[T]` 后就能写出 `Box[int]` 这样的类型注解。Python 3.12+ 引入了更简洁的内置泛型语法（PEP 695），无需手动定义 `TypeVar`：

```python
# Python 3.12+ 可在函数名或类名后直接用 [T] 声明类型参数
def first[T](items: list[T]) -> T:
    return items[0]   # 等价于先定义 TypeVar('T') 再标注

print(first(['a', 'b']))   # a
```

### 2.5 高频注解：`TypedDict`、`Annotated`、`Final`、`ClassVar` 与 `NoReturn`

```python
from typing import Annotated, ClassVar, Final, NoReturn, TypedDict

# Final 表示常量，静态检查器会阻止后续重新赋值
MAX_RETRIES: Final[int] = 3

# Annotated 在类型之外附加元数据，供校验框架或文档工具读取
Port = Annotated[int, '范围 1~65535']

# TypedDict 为字典声明固定的键名与值类型
class UserDict(TypedDict):
    name: str
    port: Port

class Client:
    # ClassVar 标记类级共享属性，不应通过实例覆盖（dataclass 也会跳过它）
    default_host: ClassVar[str] = '127.0.0.1'

# NoReturn 表示函数永远不会正常返回（总是抛异常或终止进程）
def fail(msg: str) -> NoReturn:
    raise RuntimeError(msg)

user: UserDict = {'name': '张三', 'port': 8080}
print(MAX_RETRIES, Client.default_host, user)
```

### 2.6 类型别名 `type` 与多签名重载 `@overload`

```python
from typing import Literal, overload

# Python 3.12+ 用 type 声明类型别名，原生支持泛型参数与自身递归引用
type JSONValue = dict[str,JSONValue] | list[JSONValue] | str | int | float | bool | None

# @overload 分支只给 IDE 推导“不同入参对应不同返回类型”，最后紧跟不带装饰器的真实现
@overload
def parse(raw: str, *, binary: Literal[False] = False) -> str: ...
@overload
def parse(raw: str, *, binary: Literal[True]) -> bytes: ...
def parse(raw: str, *, binary: bool = False) -> str | bytes:
    return raw.encode('utf-8') if binary else raw

data: JSONValue = {'stream': True}
print(parse('ok', binary=True), data['stream'])  # b'ok' True
```

复杂联合类型用 `type` 起别名能显著简化函数签名。业务代码很少自己写 `@overload`，但阅读 FastAPI、HTTPX、OpenAI SDK 源码时随处可见——记住“**前面带 `@overload` 的只声明类型映射，最后一个才是运行时执行的函数体**”即可。

## 3. 高频应用场景

### 3.1 描述 JSON 配置

```python
from typing import TypedDict

# 继承 TypedDict，用类属性语法声明字典的键与值类型
class Config(TypedDict):
    host: str
    port: int

config: Config = {'host': '127.0.0.1', 'port': 8000}  # 运行时仍是普通 dict
print(config)
```

`TypedDict` 只影响静态检查，运行时仍然得到普通 `dict`；缺少键或类型不对不会自动报错，需要自己校验。

### 3.2 用 `Protocol` 做鸭子类型

```python
from typing import Protocol

# Protocol 定义结构化接口：只约束方法签名，不要求显式继承
class Greeter(Protocol):
    def greet(self) -> str: ...   # ... 表示方法体省略，只保留签名

class Chinese:
    def greet(self) -> str:
        return '你好'

def welcome(g: Greeter) -> str:   # 任何有 greet() 的对象都算 Greeter
    return g.greet()

print(welcome(Chinese()))          # 你好
```

`Protocol` 不要求显式继承，只要结构匹配即可；适合给第三方对象写接口，但运行时不会检查，传错仍要等调用时才发现。

### 3.3 静态检查工具最小上手（`mypy` 与 `pyright`）

类型注解本身不会在运行时报错，需要配合静态检查工具才能发挥价值。最常用的是 `mypy` 和 `pyright`（VS Code 的 Pylance 底层即基于 `pyright`）：

```bash
# 安装并检查单个文件或整个目录（mypy）
pip install mypy
mypy app.py
mypy src/ --strict

# 使用 pyright 检查（可通过 npm 或 pip 安装）
pip install pyright
pyright app.py
```

老项目引入类型检查时，不必一开始就加 `--strict`，可以先针对新文件或核心模块运行 `mypy 文件名`，把明显错误修完后再在 `pyproject.toml` 里逐步收紧规则。

## 4. 高频属性与函数

[width(35,22,43)]

| API                           | 用途             | 返回值与常见坑                       |
| :---------------------------- | :--------------- | :----------------------------------- |
| `Optional[X]`                 | `X` 或 `None`    | 3.10+ 可写 `X \| None`。             |
| `Union[A, B]`                 | 多选一           | 3.10+ 可写 `A \| B`。                |
| `Literal[...]`                | 限定字面量       | 值必须是写出的常量之一。             |
| `Callable[[A], B]`            | 函数类型         | 第一项是参数列表，第二项是返回类型。 |
| `Iterable[X]` / `Sequence[X]` | 可迭代/序列      | 参数尽量写抽象类型，调用方更自由。   |
| `TypedDict`                   | 字典结构         | 只做静态检查，运行时是普通 `dict`。  |
| `Protocol`                    | 结构化接口       | 不要求继承，按方法签名匹配。         |
| `Any`                         | 跳过检查         | 会传播，尽量限制在边界处。           |
| `TypeVar`                     | 泛型变量         | 让函数保持输入输出类型一致。         |
| `Generic[T]`                  | 定义泛型类       | 3.12+ 可直接写 `class Box[T]:`。     |
| `Annotated[T, meta]`          | 附加类型元数据   | 检查器只看 `T`，框架可读取元数据。   |
| `Final`                       | 禁止重赋值/覆写  | 仅静态检查生效，运行时不阻止修改。   |
| `ClassVar[T]`                 | 标记类属性       | 与实例属性区分，`dataclass` 会跳过。 |
| `NoReturn`                    | 永不正常返回     | 适用于总是抛异常或退出的函数。       |
| `type Name[T] = ...`          | 类型别名语句     | 3.12+ 语法，原生支持泛型与递归引用。 |
| `@overload`                   | 多签名类型重载   | 后面必须紧跟一个不带装饰器的真实现。 |
| `Self`                        | 返回当前类实例   | 3.11+，链式调用或工厂方法子类友好。  |
| `get_type_hints(obj)`         | 读取解析后的注解 | 比直接读 `__annotations__` 更可靠。  |

## 5. 总结

- 类型注解是给编辑器和静态检查工具看的，运行时不做强制校验。
- 容器优先用内置泛型 `list[int]`、`dict[str, int]`，可选值用 `X | None`。
- `TypedDict` 描述字典结构，`Protocol` 描述结构化接口，两者都不改变运行时行为。
- 公共接口值得标注，局部变量不必为了注解而注解。

> [!TIP] 选型建议
> 公共接口和跨模块边界写注解；局部简单变量不必注解；运行时要校验数据请用专门的校验库。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 类型注解会在运行时检查吗？

不会。传错类型照样能运行，只有静态检查工具会提示。需要运行时校验时用 `pydantic`、`dataclasses` 的 `__post_init__` 或自己写判断。

```python
def double(x: int) -> int:   # 注解只是元数据，运行时不校验实参
    return x * 2

print(double('a'))      # aa，运行时不会报错
```

### 6.2 应该写 `list[int]` 还是 `List[int]`？

3.9+ 直接用内置的 `list[int]`；只有需要兼容更老版本或运行时求值时，才从 `typing` 导入 `List`。新代码统一用内置泛型即可。

```python
from typing import List

a: list[int] = [1, 2]    # 3.9+ 可直接用内置 list 下标泛型
b: List[int] = [1, 2]    # 旧写法：从 typing 导入 List，二者等价
print(a, b)
```

### 6.3 类引用自己时怎么写？

在类定义里引用自身，直接写类名会触发 `NameError`。可以写成字符串，或在文件开头加 `from __future__ import annotations`，让所有注解延迟求值。

```python
from __future__ import annotations   # 让注解延迟求值，类内可引用自身

class Node:
    # __init__ 是构造方法，self 指向实例；next 默认 None
    def __init__(self, value: int, next: Node | None = None) -> None:
        self.value = value   # 把参数保存为实例属性
        self.next = next

print(Node(1))
```
