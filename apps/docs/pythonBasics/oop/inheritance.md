---
outline: [2, 3]
---

# 继承与多态 (Inheritance and Polymorphism)

继承让子类复用父类的行为，只改写有差异的部分；多态让调用方只依赖共同接口，不关心具体类型。两者配合时，真正决定行为的是 **MRO** 和 **super()**，而不是“**父类**”这个模糊说法。

> [!TIP] 相关阅读
> 类的创建与 `self` 见 [类与实例](/pythonBasics/oop/classesAndInstances)；抽象接口与结构化类型见 [抽象基类与协议](/pythonBasics/oop/abcAndProtocols)；运算符重写见 [魔术方法](/pythonBasics/oop/magicMethods)。

## 1. 继承的基本形态

```python
class Animal:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f'{self.name} 发出声音'


class Dog(Animal):
    def __init__(self, name, breed):
        super().__init__(name)
        self.breed = breed

    def speak(self):
        return f'{super().speak()}：汪汪'


print(Dog('旺财', '柴犬').speak())  # 旺财 发出声音：汪汪
print(isinstance(Dog('旺财', '柴犬'), Animal))  # True
```

> [!TIP]
> 子类自动拥有父类的属性和方法；在子类里重新定义同名方法叫**方法重写**（override）。

## 2. MRO 与 C3 线性化

Python 支持多继承，属性查找顺序由**方法解析顺序**（Method Resolution Order，MRO）决定。MRO 是一个线性列表，由 C3 算法合并父类顺序，保证三点：子类在父类之前、多个父类按声明顺序、每个类只出现一次。

```python
class A:
    pass


class B(A):
    def who(self):
        return 'B'


class C(A):
    pass


class D(B, C):
    pass


print([cls.__name__ for cls in D.__mro__])
# ['D', 'B', 'C', 'A', 'object']
print(D().who())  # B
```

## 3. super() 的正确用法

`super()` 返回一个代理，属性查找从**当前类在 MRO 中的下一个类**开始，不是简单地“**找父类**”。

```python
class Animal:
    def __init__(self, name):
        self.name = name
        self.energy = 100


class Dog(Animal):
    def __init__(self, name, breed):
        super().__init__(name)
        self.breed = breed


d = Dog('旺财', '柴犬')
print(d.name, d.energy, d.breed)  # 旺财 100 柴犬
```

### 3.1 协作式多继承

多继承中的每个类只处理自己的参数，剩下的 `**kwargs` 继续往上传，让整条 MRO 链都跑一遍：

```python
class LoggerMixin:
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        print(f'[LOG] 创建 {type(self).__name__}')


class TimestampMixin:
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.created = '2026-01-01'


class User(LoggerMixin, TimestampMixin):
    def __init__(self, name):
        super().__init__()
        self.name = name


u = User('Ada')  # 先设置 created，再由 LoggerMixin 打印 [LOG] 创建 User
```

`User` 的 MRO 是 `User → LoggerMixin → TimestampMixin → object`。`User` 调 `super()`，进 `LoggerMixin`；它再调 `super()`，进 `TimestampMixin`；最后到 `object`，然后逐层返回，链条末端是 `object.__init__`，它不接受多余参数。所以最外层要确保传下去的关键字参数已经被某个类消费掉，否则会得到 `TypeError`。

## 4. 多态、鸭子类型与类型检查

多态指调用方只依赖 `speak()` 这个接口，不关心对象具体是什么类。把 `Dog` 和任意实现了 `speak()` 的对象放进同一个列表逐个调用，循环里不需要任何类型判断。鸭子类型更进一步：不看类型，只看对象有没有需要的方法，不需要继承任何基类。

[width(19,26,55)]

| 方式         | 依赖                 | 检查时机                      |
| :----------- | :------------------- | :---------------------------- |
| 继承重写     | 共同基类             | 运行时，靠方法查找            |
| 鸭子类型     | 方法名和签名         | 运行时，出错才知道            |
| ABC/Protocol | 显式接口或结构化协议 | ABC 运行时，Protocol 静态检查 |

内置的 `isinstance`、`issubclass` 用来做运行时判断：

```python
class Animal: ...
class Dog(Animal): ...

d = Dog()  # 创建子类实例用于运行时类型判断
print(isinstance(d, Animal))    # True
print(issubclass(Dog, Animal))  # True
print(isinstance(True, int))    # True，bool 是 int 的子类
```

## 5. 多继承、mixin 与类钩子

### 5.1 mixin 模式

mixin 是只提供一小块能力、通常不单独实例化的类，习惯以 `Mixin` 结尾。它适合放日志、序列化、权限检查这类横切功能，不应该和主类争抢同一个属性，mixin 通常没有自己的`__init__`，或者只写协作式`__init__(**kwargs)`并调用`super()`。如果mixin需要保存状态，优先用组合，而不是继续往继承链上堆。

```python
import json


class LogMixin:
    def log(self, message):
        print(f'[{type(self).__name__}] {message}')


class JsonMixin:
    def to_json(self):
        return json.dumps(self.__dict__, ensure_ascii=False)


class User(LogMixin, JsonMixin):
    def __init__(self, name):
        self.name = name


u = User('Ada')
u.log('登录成功')   # [User] 登录成功
print(u.to_json())  # {"name": "Ada"}
```

`User` 的 MRO 是 `User → LogMixin → JsonMixin → object`；两个 mixin 都没有 `__init__`，所以构造链直接穿过它们，字段由 `User` 自己初始化。

### 5.2 菱形继承与 super 协作链

```python
class A:
    def ping(self):
        return ['A']


class B(A):
    def ping(self):
        return ['B'] + super().ping()


class C(A):
    def ping(self):
        return ['C'] + super().ping()


class D(B, C):
    def ping(self):
        return ['D'] + super().ping()


print(D().ping())  # ['D', 'B', 'C', 'A']
```

> [!WARNING]
> `super()` 的意义不是“**调用父类**”，而是“**继续走 MRO**”。

### 5.3 `__init_subclass__` 与类注册表

`__init_subclass__` 是隐式的类方法，在子类创建完成后自动调用。在基类里写 `Plugin.registry[cls.__name__] = cls`，所有子类一创建就会自动登记，不需要手写装饰器：

```python
class Plugin:
    registry = {}

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        Plugin.registry[cls.__name__] = cls


class JsonPlugin(Plugin):
    pass


class CsvPlugin(Plugin):
    pass


print(list(Plugin.registry))  # ['JsonPlugin', 'CsvPlugin']
```

> [!TIP]
> 它比元类(创建类的类)轻量，能拿到子类对象，但拿不到类体内部的细节。需要改命名空间、拦截属性定义时，才轮到元类，type 是默认元类。

## 6. 组合优于继承

继承表达 **is-a**（是一种），组合表达 **has-a**（拥有一个）。多数“**想复用代码**”的场景其实是 has-a：

```python
class Engine:
    def start(self):
        return '引擎启动'


class Car:
    def __init__(self):
        self.engine = Engine()

    def start(self):
        return f'汽车：{self.engine.start()}'


print(Car().start())  # 汽车：引擎启动
```

[width(16,42,42)]

| 判断     | 用继承                     | 用组合                       |
| :------- | :------------------------- | :--------------------------- |
| 关系     | 子类确实是父类的一种       | 一个对象拥有另一个对象       |
| 复用目标 | 复用接口和默认实现         | 只复用实现，不想暴露全部接口 |
| 变化方式 | 父类稳定，子类只改少量行为 | 部件可替换、可独立测试       |
| 代价     | 父类改动影响所有子类       | 需要多写转发代码             |

> [!TIP]
> 如果你说不清“**子类是一种父类**”，或者子类只需要父类的一两个方法，就用组合。

## 7. 常见问题 (FAQ) 与 避坑指南

### 7.1 MRO 是怎么算的，为什么多继承顺序会报错？

Python 用 C3 线性化，保证每个类在 MRO 中排在它的父类之前，并保持父类列表的顺序。无法同时满足这些约束时，类定义阶段就抛 `TypeError`；用 `Cls.mro()` 查看实际顺序。

```python
class A: pass
class B(A): pass
class C(A): pass
class D(B, C): pass


print([cls.__name__ for cls in D.mro()])
# ['D', 'B', 'C', 'A', 'object']
```

### 7.2 `super()` 就是调用父类吗？

不完全是。`super()` 沿 MRO 找“**下一个**”实现，在多继承里可能不是直接父类。协作式多继承要求每一层都调用 `super()` 并把 `**kwargs` 继续传下去。

```py
class Base:
    def __init__(self, **kwargs):
        super().__init__(**kwargs)


class Child(Base):
    def __init__(self, name, **kwargs):
        self.name = name
        super().__init__(**kwargs)
```

### 7.3 什么时候该用 mixin？

mixin 回答的是“**这个类还能做什么**”，而不是“**这个类是什么**”。它适合横切关注点，不承担完整的 is-a 关系。判断一块能力该不该做成 mixin，可以看三条：

- **是横切能力**：日志、序列化、缓存、重试、审计、权限检查，和主类的业务逻辑无关；
- **能独立叠加**：换一个主类照样能用，和主类之间没有固定的 is-a 关系；
- **不抢主类的命名空间**：方法名、属性名不会和主类或其他 mixin 冲突。

```python
import json


class JsonMixin:
    def to_json(self):
        return json.dumps(self.__dict__, ensure_ascii=False)


class TimestampMixin:
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.created_at = '2026-01-01'


class User(JsonMixin, TimestampMixin):
    def __init__(self, name, **kwargs):
        super().__init__(**kwargs)
        self.name = name


u = User('Ada')
print(u.created_at)  # 2026-01-01
print(u.to_json())   # {"created_at": "2026-01-01", "name": "Ada"}
print([cls.__name__ for cls in User.__mro__])
# ['User', 'JsonMixin', 'TimestampMixin', 'object']
```

### 7.4 继承和组合怎么选？

子类确实是父类的一种特化、并且愿意完整继承父类接口时用继承；只是“**拥有**”另一个对象的能力时用组合。拿不准时优先组合，耦合更低。

```py
class Engine:
    def start(self):
        return '引擎启动'


class Car:
    def __init__(self):
        self.engine = Engine()  # 组合：has-a
```

### 7.5 鸭子类型、ABC 和 Protocol 怎么选？

三者不是互斥的，可以同时出现：框架内部的核心层次用 ABC 约束，对外暴露的依赖用 Protocol 描述，临时脚本或完全动态的插件只靠鸭子类型。区别主要在**要不要显式继承**、**什么时候检查**：

- **鸭子类型**：不要求继承，运行时只看对象有没有需要的方法。最灵活、耦合最低，但错误只有真正调用时才暴露，IDE 和类型检查器也给不了提示；适合小脚本、动态插件、测试替身。
- **ABC**：用 `abc.ABC` 和 `@abstractmethod` 显式声明接口，子类没实现抽象方法就无法实例化，`isinstance` 也能识别。约束强、错误出现得早，但要求对方继承你的类，跨库或第三方对象很难接入；适合框架内部的稳定层次。
- **Protocol**：用 `typing.Protocol` 定义结构，任何具有对应方法的类都算匹配，不需要继承。由 mypy、pyright 这类类型检查器静态校验，运行时完全不强制；加 `@runtime_checkable` 后可以用于 `isinstance`，但只检查方法名是否存在，不检查签名、参数和返回类型。适合给第三方对象做标注、解耦库与库之间的依赖。

约束越强，运行时保障越多，耦合也越重。选择时可以简单记：需要运行时保障、且能要求对方继承 → ABC；只做静态检查、不想强迫继承 → Protocol；完全动态、写起来优先 → 鸭子类型。

```python
from abc import ABC, abstractmethod
from typing import Protocol, runtime_checkable


# 1. 鸭子类型：只要对象有 quack()，就能传进来
class Duck:
    def quack(self) -> str:
        return '嘎'


# 2. ABC：必须显式继承并实现抽象方法
class Quacker(ABC):
    @abstractmethod
    def quack(self) -> str: ...


class RubberDuck(Quacker):
    def quack(self) -> str:
        return '吱'


# 3. Protocol：结构匹配即可，不需要继承
@runtime_checkable
class CanQuack(Protocol):
    def quack(self) -> str: ...


def noise(x: CanQuack) -> str:
    return x.quack()


print(noise(Duck()))                  # 嘎
print(noise(RubberDuck()))            # 吱
print(isinstance(Duck(), CanQuack))   # True
# class Broken(Quacker): pass
# Broken()  # TypeError: Can't instantiate abstract class Broken ...
```

`Duck` 和 `RubberDuck` 都没有继承 `CanQuack`，但都满足协议；ABC 那条路线则必须显式继承，否则抽象方法检查不会生效。
