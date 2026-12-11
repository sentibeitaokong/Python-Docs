---
outline: [2, 3]
---

# 数据类 (dataclasses)

`dataclasses` 用装饰器根据类里的类型注解自动生成 `__init__`、`__repr__` 和 `__eq__`，适合承载配置、DTO、接口返回这类“**主要是字段**”的数据。它不负责校验类型，也不替代数据库模型。

> [!TIP] 相关阅读
> 类与实例的基本写法见 [类与实例](/pythonBasics/oop/classesAndInstances)；特殊方法见 [魔术方法](/pythonBasics/oop/magicMethods)；与 JSON 互转见 [JSON 序列化 (json)](/pythonBasics/standardLibrary/textAndData/json)。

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

# @dataclass 读取字段注解，自动生成 __init__、__repr__、__eq__
@dataclass
class User:
    name: str
    age: int = 0                 # 有默认值的字段要排在无默认值之后
    # field(default_factory=list) 每次建实例时调用工厂新建列表
    tags: list[str] = field(default_factory=list)

u = User('张三')             # 自动生成的初始化方法，未传参数用默认值
u.tags.append('admin')       # 每个实例拿到独立的列表，互不影响
print(u)                    # User(name='张三', age=0, tags=['admin'])
print(u == User('张三', 0, ['admin']))  # True
```

有默认值的字段必须排在无默认值字段之后。列表、字典、集合这类可变对象要用 `default_factory`，后面的 FAQ 会解释原因。类型注解不会在运行时检查，`User(123)` 也能创建成功。

### 2.2 `frozen=True` 不可变实例

```python
from dataclasses import dataclass

@dataclass(frozen=True)  # frozen=True 禁止实例创建后再赋值
class Point:
    x: int
    y: int

p = Point(1, 2)
# 字段不可改，因此实例可哈希，能当字典键或放进集合
print(p)                 # Point(x=1, y=2)
```

`frozen=True` 禁止给实例字段赋值，实例可以当字典键或放进集合。

### 2.3 `replace` 复制并修改

```python
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class Point:
    x: int
    y: int

p = Point(1, 2)
q = replace(p, y=9)      # replace 复制字段并覆盖 y，返回新实例
print(p, q)                 # Point(x=1, y=2) Point(x=1, y=9)
```

`replace` 不修改原对象，而是按字段创建一个新实例，适合配置覆盖。

### 2.4 与字典、JSON 互转

```python
import json
from dataclasses import asdict, dataclass

@dataclass
class Config:
    host: str = '127.0.0.1'
    port: int = 8000

cfg = Config(port=9000)      # 关键字参数只覆盖 port
# asdict 把数据类递归转成普通 dict，可直接交给 json.dumps
print(asdict(cfg))                         # {'host': '127.0.0.1', 'port': 9000}
print(json.dumps(asdict(cfg)))             # {"host": "127.0.0.1", "port": 9000}
```

`asdict` 会递归展开嵌套的数据类；反向把字典变回对象没有内置函数，需要自己写构造逻辑或使用 `pydantic`。

### 2.5 `field` 精细控制与 `__post_init__`

```python
from dataclasses import dataclass, field

@dataclass
class Order:
    price: float
    qty: int = 1
    # default_factory 为每个实例生成独立列表，避免共享可变默认值
    tags: list[str] = field(default_factory=list)
    # repr=False 隐藏敏感字段，compare=False 不参与相等性比较
    token: str = field(default='', repr=False, compare=False)
    # init=False 表示不由 __init__ 传入，而在 __post_init__ 里计算
    total: float = field(init=False)

    def __post_init__(self) -> None:
        # __post_init__ 在自动生成的 __init__ 末尾执行，适合校验和计算派生字段
        if self.price < 0 or self.qty <= 0:
            raise ValueError('价格不能为负且数量必须为正')
        self.total = self.price * self.qty

o1 = Order(19.5, 2, token='secret-a')
o2 = Order(19.5, 2, token='secret-b')
print(o1)          # Order(price=19.5, qty=2, tags=[], total=39.0)
print(o1 == o2)    # True（token 不参与比较）
```

`field()` 可以精细控制单个字段的行为：`default_factory` 解决可变默认值，`repr=False` 避免把密钥、令牌打进日志，`compare=False` 让缓存或时间戳不干扰相等判断，`init=False` 配合 `__post_init__` 可以完成参数校验与派生字段计算。如果同时开启了 `frozen=True`，在 `__post_init__` 里给派生字段赋值需要用 `object.__setattr__(self, 'total', ...)`。

### 2.6 常用装饰器参数：`slots`、`kw_only` 与 `order`

```python
from dataclasses import dataclass

# slots=True 省内存；kw_only=True 强制关键字传参；order=True 生成大小比较方法
@dataclass(slots=True, kw_only=True, order=True)
class Task:
    priority: int
    title: str

# kw_only=True 要求必须按字段名传参，字段多时更不容易传错顺序
tasks = [Task(priority=2, title='写文档'), Task(priority=1, title='修 Bug')]
# order=True 按字段声明顺序比较，可直接交给 sorted() 排序
print(sorted(tasks))
```

这三个参数非常实用：`slots=True`（Python 3.10+）省去实例 `__dict__`，能明显降低大量小对象的内存占用并防止误加未知属性；`kw_only=True`（Python 3.10+）强制关键字传参，还解除了“**有默认值字段必须排在后面**”的限制；`order=True` 按字段声明顺序生成 `<`、`<=`、`>`、`>=`，需要忽略某个字段排序时可以给该字段加 `field(compare=False)`。

## 3. 高频应用场景

### 3.1 配置对象合并

```python
from dataclasses import dataclass, replace

@dataclass
class Config:
    host: str = '127.0.0.1'
    port: int = 8000
    debug: bool = False

base = Config()              # 全部字段取默认值
dev = replace(base, port=9000, debug=True)  # 只改两个字段，base 不变
print(base)
print(dev)
```

`replace` 只做浅复制，嵌套的可变字段仍共享；嵌套配置需要自己再复制一层。

### 3.2 接口返回的数据结构

```python
from dataclasses import dataclass

@dataclass
class Item:
    id: int
    name: str

items = [Item(1, '苹果'), Item(2, '香蕉')]  # 位置参数按字段顺序传入
for item in items:
    # f-string 在字符串里直接嵌入表达式
    print(f'{item.id}: {item.name}')
```

数据类适合内部传递；对外接口序列化仍然要经过 `json` 或专门的 schema 库。

## 4. 高频属性与函数

[width(35,21,44)]

| API                          | 用途             | 返回值与常见坑                              |
| :--------------------------- | :--------------- | :------------------------------------------ |
| `@dataclass`                 | 自动生成常用方法 | 默认生成 `__init__`、`__repr__`、`__eq__`。 |
| `field(default_factory=...)` | 可变默认值       | 列表、字典、集合必须这样写。                |
| `field(repr/compare/init)`   | 控制字段行为     | 隐藏敏感字段、排除比较或声明派生字段。      |
| `__post_init__()`            | 初始化后钩子     | 做参数校验或计算派生字段。                  |
| `frozen=True`                | 不可变实例       | 赋值抛 `FrozenInstanceError`。              |
| `order=True`                 | 生成比较方法     | 按字段声明顺序比较。                        |
| `slots=True`                 | 使用 `__slots__` | 3.10+，不能再动态加字段。                   |
| `kw_only=True`               | 强制关键字传参   | 3.10+，字段多时更安全，不限默认值顺序。     |
| `asdict(obj)`                | 转成字典         | 递归展开嵌套数据类。                        |
| `astuple(obj)`               | 转成元组         | 同样递归展开。                              |
| `replace(obj, **kw)`         | 复制并修改字段   | 返回新实例，原实例不变。                    |
| `fields(obj)`                | 获取字段元数据   | 返回 `Field` 对象元组，适合反射处理。       |
| `is_dataclass(obj)`          | 判断是否数据类   | 类和实例都返回 `True`。                     |

## 5. 总结

- `@dataclass` 根据类型注解自动生成初始化、打印和相等比较。
- 可变默认值用 `field(default_factory=...)`，不要直接写 `= []`。
- `frozen=True` 做不可变对象，`replace` 做“**复制并改一个字段**”。
- `asdict` / `astuple` 负责转换，但不做类型校验，也不负责从字典反向构造。

> [!TIP] 选型建议
> 以数据为主、需要自动生成样板方法的类用 `@dataclass`；需要校验或复杂行为时写普通类或引入校验库。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么字段默认值不能写 `= []`？

类的默认值只在定义时创建一次，所有实例会共享同一个列表，一个实例改了就影响其他实例。数据类检测到不可哈希的默认值时直接报 `ValueError`，强制你改用工厂函数。

```python
from dataclasses import dataclass, field

@dataclass
class A:
    # default_factory=list 每次实例化都调用 list() 得到新列表
    items: list[int] = field(default_factory=list)

a, b = A(), A()      # 一条语句创建两个实例（元组解包）
a.items.append(1)    # 只修改 a 的列表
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
        # __post_init__ 在自动生成的 __init__ 末尾被调用，用来做校验
        if self.age < 0:
            raise ValueError('age 不能为负')

try:
    User(-1)                # 触发 __post_init__ 抛异常
except ValueError as e:
    print(e)                # age 不能为负
```
