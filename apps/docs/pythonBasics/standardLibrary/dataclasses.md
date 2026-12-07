---
outline: [2, 3]
---

# 数据类 (dataclasses)

`dataclasses` 用装饰器根据类里的类型注解自动生成 `__init__`、`__repr__` 和 `__eq__`，适合承载配置、DTO、接口返回这类“主要是字段”的数据。它不负责校验类型，也不替代数据库模型。

> [!TIP] 相关阅读
> 类与实例的基本写法见 [类与实例](/pythonBasics/oop/classesAndInstances)；特殊方法见 [魔术方法](/pythonBasics/oop/magicMethods)；与 JSON 互转见 [JSON 序列化 (json)](/pythonBasics/standardLibrary/json)。

## 1. 模块概览

普通类写三个字段就要手写初始化、打印和比较，重复且容易漏。`@dataclass` 读取类属性上的类型注解，自动补齐这些方法；字段默认值、不可变对象、排序和嵌套转换由参数控制。

[width(18,36,46)]

| 概念          | 写法                          | 说明                                 |
| :------------ | :---------------------------- | :----------------------------------- |
| 声明          | `@dataclass`                  | 装饰器，类属性写类型注解即可。       |
| 可变默认值    | `field(default_factory=list)` | 不能直接写 `= []`。                  |
| 不可变实例    | `@dataclass(frozen=True)`     | 实例创建后不能赋值。                 |
| 排序          | `@dataclass(order=True)`      | 按字段顺序生成比较方法。             |
| 节省内存      | `@dataclass(slots=True)`      | 3.10+，用 `__slots__` 减少实例字典。 |
| 转字典 / 元组 | `asdict(obj)` / `astuple`     | 递归转换嵌套的数据类。               |
| 复制并修改    | `replace(obj, port=9000)`     | 返回新实例，原实例不变。             |

**该用**：字段为主、需要可读的 `repr` 和值比较。**不该用**：需要复杂校验、懒加载或 ORM 行为时，用普通类或 `pydantic` 更合适。

## 2. 基础使用

### 2.1 声明与默认值

```python
from dataclasses import dataclass, field

@dataclass
class User:
    name: str
    age: int = 0
    tags: list[str] = field(default_factory=list)

u = User('张三')
u.tags.append('admin')
print(u)                    # User(name='张三', age=0, tags=['admin'])
print(u == User('张三', 0, ['admin']))  # True
```

有默认值的字段必须排在无默认值字段之后。列表、字典、集合这类可变对象要用 `default_factory`，后面的 FAQ 会解释原因。类型注解不会在运行时检查，`User(123)` 也能创建成功。

### 2.2 不可变与复制

```python
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class Point:
    x: int
    y: int

p = Point(1, 2)
q = replace(p, y=9)
print(p, q)                 # Point(x=1, y=2) Point(x=1, y=9)
```

`frozen=True` 禁止给实例字段赋值，实例可以当字典键或放进集合。`replace` 不修改原对象，而是按字段创建一个新实例，适合配置覆盖。

### 2.3 与字典、JSON 互转

```python
import json
from dataclasses import asdict, dataclass

@dataclass
class Config:
    host: str = '127.0.0.1'
    port: int = 8000

cfg = Config(port=9000)
print(asdict(cfg))                         # {'host': '127.0.0.1', 'port': 9000}
print(json.dumps(asdict(cfg)))             # {"host": "127.0.0.1", "port": 9000}
```

`asdict` 会递归展开嵌套的数据类；反向把字典变回对象没有内置函数，需要自己写构造逻辑或使用 `pydantic`。

## 3. 高频应用场景

### 3.1 配置对象合并

```python
from dataclasses import dataclass, replace

@dataclass
class Config:
    host: str = '127.0.0.1'
    port: int = 8000
    debug: bool = False

base = Config()
dev = replace(base, port=9000, debug=True)
print(base)
print(dev)
```

取舍：`replace` 只做浅复制，嵌套的可变字段仍共享；嵌套配置需要自己再复制一层。

### 3.2 接口返回的数据结构

```python
from dataclasses import dataclass

@dataclass
class Item:
    id: int
    name: str

items = [Item(1, '苹果'), Item(2, '香蕉')]
for item in items:
    print(f'{item.id}: {item.name}')
```

取舍：数据类适合内部传递；对外接口序列化仍然要经过 `json` 或专门的 schema 库。

## 4. 高频属性与函数

[width(35,22,43)]

| API / 参数                   | 用途             | 要点                                        |
| :--------------------------- | :--------------- | :------------------------------------------ |
| `@dataclass`                 | 自动生成常用方法 | 默认生成 `__init__`、`__repr__`、`__eq__`。 |
| `field(default_factory=...)` | 可变默认值       | 列表、字典、集合必须这样写。                |
| `frozen=True`                | 不可变实例       | 赋值抛 `FrozenInstanceError`。              |
| `order=True`                 | 生成比较方法     | 按字段声明顺序比较。                        |
| `slots=True`                 | 使用 `__slots__` | 3.10+，不能再动态加字段。                   |
| `asdict(obj)`                | 转成字典         | 递归展开嵌套数据类。                        |
| `astuple(obj)`               | 转成元组         | 同样递归展开。                              |
| `replace(obj, **kw)`         | 复制并修改字段   | 返回新实例，原实例不变。                    |
| `is_dataclass(obj)`          | 判断是否数据类   | 类和实例都返回 `True`。                     |

## 5. 总结

- `@dataclass` 根据类型注解自动生成初始化、打印和相等比较。
- 可变默认值用 `field(default_factory=...)`，不要直接写 `= []`。
- `frozen=True` 做不可变对象，`replace` 做“复制并改一个字段”。
- `asdict` / `astuple` 负责转换，但不做类型校验，也不负责从字典反向构造。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么字段默认值不能写 `= []`？

类的默认值只在定义时创建一次，所有实例会共享同一个列表，一个实例改了就影响其他实例。数据类检测到不可哈希的默认值时直接报 `ValueError`，强制你改用工厂函数。

```python
from dataclasses import dataclass, field

@dataclass
class A:
    items: list[int] = field(default_factory=list)

a, b = A(), A()
a.items.append(1)
print(a.items, b.items)     # [1] []
```

### 6.2 数据类会检查类型吗？

不会。类型注解只是给阅读和类型检查工具看的，运行时不会阻止 `User('张三', '不是数字')`。需要运行时校验时改用 `pydantic`，或在 `__post_init__` 里自己检查。

```python
from dataclasses import dataclass

@dataclass
class User:
    age: int

    def __post_init__(self):
        if self.age < 0:
            raise ValueError('age 不能为负')

try:
    User(-1)
except ValueError as e:
    print(e)                # age 不能为负
```
