---
outline: [2, 3]
---

# 属性管理与描述符 (Properties and Descriptors)

`@property` 把一个方法伪装成属性，让赋值、读取、删除都能经过自定义逻辑；描述符则是更底层的机制，`property`、函数、`classmethod` 全都建立在它之上。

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


print(round(Circle(1).area, 2))  # 3.14，@property 像属性一样访问，不加括号
```

计算属性每次访问都会执行，适合开销小的派生值。如果计算很贵且结果稳定，用下一节的 `cached_property`，或者手动缓存。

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


t = Temperature.from_fahrenheit(212)  # 相当于 Temperature(100)
print(round(t.celsius, 1))            # 100.0
print(Temperature.is_freezing(-1))    # True
```

`classmethod` 的 `cls` 让子类调用时返回子类；`staticmethod` 只是放在类命名空间里的普通函数，既没有 `self` 也没有 `cls`。

## 4. 描述符协议与查找优先级

### 4.1 描述符协议

描述符是定义了 `__get__`、`__set__`、`__delete__` 之一的类。它的实例作为**另一个类的类属性**时，属性访问会被拦截：

[width(20,18,62)]

| 方法           | 调用时机     | 签名                        |
| :------------- | :----------- | :-------------------------- |
| `__get__`      | 读取属性     | `(self, obj, objtype=None)` |
| `__set__`      | 赋值         | `(self, obj, value)`        |
| `__delete__`   | `del obj.x`  | `(self, obj)`               |
| `__set_name__` | 所属类创建时 | `(self, owner, name)`       |

`__get__` 的 `obj` 为 `None` 表示通过类访问（`Config.debug`），此时通常返回描述符自身；`objtype` 是所属类。

### 4.2 数据描述符与非数据描述符

[width(18,33,49)]

| 类型         | 定义                         | 例子                                                   |
| :----------- | :--------------------------- | :----------------------------------------------------- |
| 数据描述符   | 有 `__set__` 或 `__delete__` | `property`、自定义校验字段                             |
| 非数据描述符 | 只有 `__get__`               | 函数、`classmethod`、`staticmethod`、`cached_property` |

::: details 为什么只读 property 也是数据描述符？
`property` 内部始终定义了 `__set__`；没有 setter 时调用它会抛 `AttributeError`，而不是让赋值落到实例字典。因此只读 property 仍然优先于 `c.__dict__['x']`。
:::

### 4.3 属性查找优先级

[width(24,76)]

| 优先级 | 来源                                |
| :----- | :---------------------------------- |
| 1      | 类 MRO 上的数据描述符               |
| 2      | 实例 `__dict__`                     |
| 3      | 类 MRO 上的非数据描述符或普通类属性 |
| 4      | `__getattr__`                       |
| 5      | 抛出 `AttributeError`               |

> [!TIP]
> property 是数据描述符，优先级高于实例字典；而函数是非数据描述符，所以实例属性可以遮蔽方法。

```python
class DataDesc:
    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, obj, objtype=None):
        if obj is None:  # 通过类访问，如 Config.debug
            return self
        return f'数据描述符 {self.name}'

    def __set__(self, obj, value):
        print(f'拦截赋值：{value}')  # 不写实例字典


class NonDataDesc:
    def __get__(self, obj, objtype=None):
        return '非数据描述符'


class Config:
    debug = DataDesc()
    mode = NonDataDesc()


c = Config()
c.__dict__['debug'] = '实例字典里的 debug'
c.__dict__['mode'] = '实例字典里的 mode'

print(c.debug)  # 数据描述符 debug，数据描述符优先于实例字典
print(c.mode)   # 实例字典里的 mode，非数据描述符让位给实例属性

# 通过类访问时 __get__ 收到 obj=None，返回描述符自身
print(Config.debug is Config.__dict__['debug'])  # True

c.debug = False  # 拦截赋值：False，赋值没有写进实例字典
print(c.debug)   # 数据描述符 debug
```

`debug` 定义了 `__set__`，属于数据描述符，实例字典里的同名键遮不住它；`mode` 只有 `__get__`，属于非数据描述符，实例属性可以直接覆盖它。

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

> [!WARNING]
>
> - `__getattr__` 只在常规查找（包括数据描述符、实例字典、非数据描述符、类属性）全部失败后触发。在它内部再用 `getattr(self, name)` 取同一个名字会无限递归；需要绕过时用 `object.__getattribute__(self, name)`。
> - `__setattr__` 拦截**所有**赋值，包括 `self.x = ...`。实现里必须调用 `super().__setattr__(name, value)` 或 `object.__setattr__(self, name, value)`，否则赋值会再次进入自己，直到 `RecursionError`。

## 7. 常见问题 (FAQ) 与 避坑指南

### 7.1 property 和普通属性有什么区别？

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

### 7.2 为什么“**只读 property**”比实例字典优先级还高？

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

### 7.3 `cached_property` 什么时候失效？

第一次访问后把结果写进实例 `__dict__`，之后直接读取；外部数据变化时不会自动失效，需要删除该属性或重新创建实例。并发场景还要考虑重复计算。

```python
from functools import cached_property


class Config:
    # 首次访问时计算并缓存到实例 __dict__
    @cached_property
    def data(self):
        print('只计算一次')
        return {'debug': True}


print(Config().data)  # 先打印 只计算一次，再打印 {'debug': True}
```

### 7.4 描述符为什么放在实例上不生效？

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
print(type(a.y))  # <class '__main__.Desc'>，不会触发 __get__
```

### 7.5 `__getattr__`、`__getattribute__`、`__setattr__` 的边界是什么？

`__getattr__` 只处理常规查找失败；`__getattribute__` 拦截所有读取；`__setattr__` 拦截所有赋值。绝大多数需求用 `__getattr__` 和 property 就够，重写 `__getattribute__` 风险最高。

```python
class Proxy:
    def __init__(self, target):
        object.__setattr__(self, '_target', target)

    def __getattr__(self, name):
        return getattr(self._target, name)
```
