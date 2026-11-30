---
outline: [2, 3]
---

# 属性管理与描述符 (Properties and Descriptors)

`@property` 把一个方法伪装成属性，让赋值、读取、删除都能经过自定义逻辑；描述符则是更底层的机制，`property`、函数、`classmethod` 全都建立在它之上。理解描述符，才能解释“**为什么这个属性有时被实例字典遮住，有时又不会**”。

> [!TIP] 相关阅读
> 类属性与实例属性的基础见 [类与实例](/pythonBasics/oop/classesAndInstances)；`__getattr__` 等钩子见 [魔术方法](/pythonBasics/oop/magicMethods)；`@classmethod` 与装饰器的通用写法见 [装饰器](/pythonBasics/functions/decorators)。

## 1. @property 的 getter、setter 与 deleter

最直接的用法是把字段改成受控属性：外部仍然写 `c.radius`，但读取和赋值都会经过方法。

```python
class Circle:
    def __init__(self, radius):
        self.radius = radius  # 会触发 setter

    @property
    def radius(self):
        """半径，必须非负。"""
        return self._radius

    @radius.setter
    def radius(self, value):
        if value < 0:
            raise ValueError('半径不能为负')
        self._radius = value

    @radius.deleter
    def radius(self):
        del self._radius


c = Circle(2)
print(c.radius)  # 2
c.radius = 3
print(c.radius)  # 3
del c.radius
# print(c.radius)  # AttributeError: 'Circle' object has no attribute '_radius'
```

`@property` 把 `radius` 变成一个 `property` 对象，`@radius.setter` 和 `@radius.deleter` 基于它派生出新的 property。三个函数共用同一个名字，但内部用 `_radius` 存真实数据，避免和属性名冲突。

只写 getter、不写 setter 就是只读属性：读取正常，赋值直接抛 `AttributeError`（提示 property 没有 setter）。只读视图适合暴露内部状态，同时禁止外部修改。

## 2. 计算属性与校验

property 不要求底层一定有一个字段。每次访问都重新计算的值也可以做成属性：

```python
import math


class Circle:
    def __init__(self, radius):
        self.radius = radius

    @property
    def area(self):
        return math.pi * self.radius ** 2


print(round(Circle(1).area(), 2))  # 3.14
```

计算属性每次访问都会执行，适合开销小的派生值。如果计算很贵且结果稳定，用下一节的 `cached_property`，或者手动缓存。

校验放在 setter 里，所有赋值路径都会经过它。注意 `bool` 是 `int` 的子类，`isinstance(True, int)` 为 `True`，做数字校验时要单独排除。`__init__` 里写 `self.price = price` 会立刻触发 setter；如果 setter 依赖另一个尚未初始化的属性，就要调整赋值顺序。

## 3. property、cached_property、classmethod、staticmethod

[width(25,14,21,40)]

| 装饰器             | 首个参数 | 结果存放        | 典型场景                           |
| :----------------- | :------- | :-------------- | :--------------------------------- |
| `@property`        | `self`   | 每次计算        | 校验、计算属性、只读视图           |
| `@cached_property` | `self`   | 实例 `__dict__` | 开销大、结果稳定的计算属性         |
| `@classmethod`     | `cls`    | 不涉及实例      | 替代构造器、访问类状态             |
| `@staticmethod`    | 无       | 不涉及实例      | 与类相关、但不需要 self/cls 的工具 |

`cached_property` 第一次访问后把结果写进实例字典，之后实例字典直接命中，不再调用描述符：

```python
from functools import cached_property


class Report:
    def __init__(self, rows):
        self.rows = rows

    @cached_property
    def total(self):
        print('只计算一次')
        return sum(self.rows)


r = Report([1, 2, 3])
print(r.total)  # 只计算一次，然后 6
print(r.total)  # 6
```

它要求实例有 `__dict__`；使用 `__slots__` 且没有字典时不能用。Python 3.12 起去掉了内部锁，多线程同时首次访问可能重复计算。

`classmethod` 和 `staticmethod` 的区别在于绑定：

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @classmethod
    def from_fahrenheit(cls, fahrenheit):
        return cls((fahrenheit - 32) * 5 / 9)

    @staticmethod
    def is_freezing(celsius):
        return celsius <= 0


t = Temperature.from_fahrenheit(212)
print(round(t.celsius, 1))            # 100.0
print(Temperature.is_freezing(-1))    # True
```

`classmethod` 的 `cls` 让子类调用时返回子类；`staticmethod` 只是放在类命名空间里的普通函数，既没有 `self` 也没有 `cls`。

## 4. 描述符协议与查找优先级

描述符是定义了 `__get__`、`__set__`、`__delete__` 之一的类。它的实例作为**另一个类的类属性**时，属性访问会被拦截：

[width(20,18,62)]

| 方法           | 调用时机     | 签名                        |
| :------------- | :----------- | :-------------------------- |
| `__get__`      | 读取属性     | `(self, obj, objtype=None)` |
| `__set__`      | 赋值         | `(self, obj, value)`        |
| `__delete__`   | `del obj.x`  | `(self, obj)`               |
| `__set_name__` | 所属类创建时 | `(self, owner, name)`       |

`__get__` 的 `obj` 为 `None` 表示通过类访问（`Config.debug`），此时通常返回描述符自身；`objtype` 是所属类。

[width(18,33,49)]

| 类型         | 定义                         | 例子                                                   |
| :----------- | :--------------------------- | :----------------------------------------------------- |
| 数据描述符   | 有 `__set__` 或 `__delete__` | `property`、自定义校验字段                             |
| 非数据描述符 | 只有 `__get__`               | 函数、`classmethod`、`staticmethod`、`cached_property` |

属性查找的优先级（简化）：

[width(24,76)]

| 优先级 | 来源                                |
| :----- | :---------------------------------- |
| 1      | 类 MRO 上的数据描述符               |
| 2      | 实例 `__dict__`                     |
| 3      | 类 MRO 上的非数据描述符或普通类属性 |
| 4      | `__getattr__`                       |
| 5      | 抛出 `AttributeError`               |

这解释了为什么给实例字典塞一个和 property 同名的键，也遮不住 property：property 是数据描述符，优先级高于实例字典；而函数是非数据描述符，所以实例属性可以遮蔽方法。

::: details 为什么只读 property 也是数据描述符？
`property` 内部始终定义了 `__set__`；没有 setter 时调用它会抛 `AttributeError`，而不是让赋值落到实例字典。因此只读 property 仍然优先于 `c.__dict__['x']`。
:::

## 5. 用描述符实现可复用校验

多个字段需要同一种校验时，把规则写进描述符，比在每个 property 里复制代码更干净。`__set_name__` 会在类创建时自动告诉描述符自己叫什么：

```python
class Positive:
    def __set_name__(self, owner, name):
        self.public_name = name
        self.private_name = '_' + name

    def __get__(self, obj, objtype=None):
        if obj is None:
            return self
        return getattr(obj, self.private_name)

    def __set__(self, obj, value):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise TypeError(f'{self.public_name} 必须是数字')
        if value <= 0:
            raise ValueError(f'{self.public_name} 必须为正数')
        setattr(obj, self.private_name, value)


class Product:
    price = Positive()
    stock = Positive()

    def __init__(self, price, stock):
        self.price = price
        self.stock = stock


p = Product(9.9, 10)
print(p.price)  # 9.9
```

`__get__` 里 `obj is None` 时返回自身，所以 `Product.price` 能拿到描述符，方便内省。`setattr(obj, '_price', ...)` 的私有名没有同名描述符，不会递归。`isinstance(value, bool)` 要单独排除，因为 `bool` 是 `int` 的子类。

## 6. `__getattr__`、`__getattribute__`、`__setattr__` 的边界

[width(25,18,23,34)]

| 方法               | 调用范围         | 典型用途                 | 风险                          |
| :----------------- | :--------------- | :----------------------- | :---------------------------- |
| `__getattribute__` | 所有属性读取     | 统一拦截、审计           | 极易递归，拖慢所有访问        |
| `__getattr__`      | 仅常规查找失败后 | 代理、懒加载、兼容旧属性 | 拼错的属性名被吞掉            |
| `__setattr__`      | 所有属性赋值     | 校验、只读对象、日志     | 忘记调用 `super()` 会无限递归 |
| `__delattr__`      | 所有 `del`       | 受控删除                 | 同上                          |

```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __getattr__(self, name):
        if name in ('z', 'w'):
            return 0
        raise AttributeError(f'{type(self).__name__!r} 没有属性 {name!r}')


p = Point(1, 2)
print(p.z)  # 0
# p.nope    # AttributeError
```

`__getattr__` 只在常规查找（包括数据描述符、实例字典、非数据描述符、类属性）全部失败后触发。在它内部再用 `getattr(self, name)` 取同一个名字会无限递归；需要绕过时用 `object.__getattribute__(self, name)`。

`__setattr__` 拦截**所有**赋值，包括 `self.x = ...`。实现里必须调用 `super().__setattr__(name, value)` 或 `object.__setattr__(self, name, value)`，否则赋值会再次进入自己，直到 `RecursionError`。

## 7. 常见模式

### 7.1 懒加载属性

懒加载属性的做法是用 `_pixels = None` 记录缓存，getter 第一次访问时计算并写回。简单场景直接用 `cached_property` 更短；需要手动失效、刷新缓存时，手写 property 更灵活。只读属性、类型校验、ORM 字段都是同一套思路：把存储细节藏在 `_name` 或描述符里，对外只暴露受控接口。ORM 的 `Field` 描述符通常在 `__set_name__` 里记录列名，在 `__get__`/`__set__` 里做类型转换。

## 8. 常见问题 (FAQ) 与 避坑指南

### 8.1 property 和普通属性有什么区别？

property 是定义在类上的数据描述符，读、写、删都会走它注册的 getter/setter/deleter；普通类属性没有这层拦截。只有 getter 的 property 仍然拦截赋值，写入会抛 `AttributeError`。

```python
class User:
    def __init__(self, name):
        self._name = name

    @property
    def name(self):
        return self._name


u = User('Ada')
print(u.name)  # Ada
# u.name = 'Bob'  # AttributeError，只读 property
```

### 8.2 为什么“**只读 property**”比实例字典优先级还高？

property 实现了 `__set__`，属于数据描述符；属性查找时数据描述符优先于实例 `__dict__`。所以给实例塞一个同名的键也遮不住 property。

```python
class A:
    @property
    def x(self):
        return 'property'


a = A()
a.__dict__['x'] = 'instance'
print(a.x)  # property，数据描述符优先
```

### 8.3 `cached_property` 什么时候失效？

第一次访问后把结果写进实例 `__dict__`，之后直接读取；外部数据变化时不会自动失效，需要删除该属性或重新创建实例。并发场景还要考虑重复计算。

```python
from functools import cached_property


class Config:
    @cached_property
    def data(self):
        print('只计算一次')
        return {'debug': True}


print(Config().data)  # 只计算一次 {'debug': True}
```

### 8.4 描述符为什么放在实例上不生效？

描述符协议只在类属性查找时触发；`self.x = SomeDescriptor()` 只是普通实例属性，`__get__`/`__set__` 不会被调用。

```python
class Desc:
    def __get__(self, obj, owner):
        return 'descriptor'


class A:
    x = Desc()


a = A()
print(a.x)        # descriptor
a.y = Desc()
print(type(a.y))  # <class 'Desc'>，不会触发 __get__
```

### 8.5 `__getattr__`、`__getattribute__`、`__setattr__` 的边界是什么？

`__getattr__` 只处理常规查找失败；`__getattribute__` 拦截所有读取；`__setattr__` 拦截所有赋值。绝大多数需求用 `__getattr__` 和 property 就够，重写 `__getattribute__` 风险最高。

```python
class Proxy:
    def __init__(self, target):
        object.__setattr__(self, '_target', target)

    def __getattr__(self, name):
        return getattr(self._target, name)
```

### 8.6 还有哪些容易踩的坑？

- **只读 property 也能拦截赋值**：需要允许设置就显式写 setter。
- **`__init__` 里触发 setter**：setter 依赖的其他属性可能还没初始化，先赋值再启用校验。
- **描述符放类上**：放实例上不会生效。
- **`cached_property` 不感知变化**：数据源可变时手动失效或改用普通 property。
- **`__getattr__` 内递归**：内部访问用 `super().__getattribute__`，并记得对未知名字抛 `AttributeError`。
