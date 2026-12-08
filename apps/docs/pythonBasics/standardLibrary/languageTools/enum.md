---
outline: [2, 3]
---

# 枚举 (enum)

`enum` 用一组有名字的常量表示有限取值，比如订单状态、颜色、权限位。枚举成员有稳定的 `name` 和 `value`，可以迭代、比较和按值查找，比散落的字符串或魔法数字更安全。

> [!TIP] 相关阅读
> 类与实例的基础见 [类与实例](/pythonBasics/oop/classesAndInstances)；位运算见 [运算符与控制流](/pythonBasics/basic/operatorsAndControlFlow)；类型注解见 [类型注解 (typing)](/pythonBasics/standardLibrary/languageTools/typing)。

## 1. 模块概览

业务里经常用字符串或整数表示状态：`'pending'`、`200`、`0b101`。这些值没有统一的取值范围，拼错也不会报错。枚举把一组相关常量收进一个类，成员名和值都固定，还能按值反查成员。

[width(15,44,41)]

| 类型      | 特点                                    | 适用场景                     |
| :-------- | :-------------------------------------- | :--------------------------- |
| `Enum`    | 普通枚举，不参与和 `int`/`str` 比较     | 状态、类型、选项。           |
| `IntEnum` | 成员也是 `int`，可与整数比较            | 需要兼容数字接口的旧代码。   |
| `StrEnum` | 成员也是 `str`，可与字符串比较（3.11+） | 需要直接当字符串用的配置值。 |
| `Flag`    | 成员可以按位组合                        | 权限、选项集合。             |
| `IntFlag` | 同 `Flag`，成员是整数                   | 需要把组合结果当整数保存时。 |
| `auto()`  | 自动分配值                              | 不关心具体数值时。           |

**该用**：取值有限且需要名字的场合。**不该用**：取值范围开放、需要动态增删的配置，用常量或配置表更合适。

## 2. 基础使用

### 2.1 定义、访问与迭代

```python
from enum import Enum

# 继承 Enum，类属性就是枚举成员，名字和值在定义时固定
class Color(Enum):
    RED = 'red'
    GREEN = 'green'

# .name 是成员名，.value 是赋的值
print(Color.RED.name, Color.RED.value)   # RED red
# Color('red') 按值查找成员，is 比较的是对象身份
print(Color('red') is Color.RED)         # True
# 枚举类可迭代，按定义顺序产出所有成员
print(list(Color))                       # [<Color.RED: 'red'>, <Color.GREEN: 'green'>]
# 普通 Enum 不与原始值相等
print(Color.RED == 'red')                # False
```

成员通过 `Color.RED` 访问；`name` 是成员名，`value` 是定义时的值。用 `Color('red')` 按值查找，找不到会抛 `ValueError`。普通 `Enum` 不会和原始值相等，想要直接比较就用 `IntEnum` 或 `StrEnum`。

### 2.2 `IntEnum` 整数枚举

```python
from enum import IntEnum

# IntEnum 的成员同时是 int，可以直接和数字比较
class Status(IntEnum):
    OK = 200
    NOT_FOUND = 404

# 成员本身就是 int，所以能和数字直接比较
print(Status.OK == 200)          # True
```

`IntEnum` 的成员可以当作 `int` 使用，适合和 JSON、数据库或命令行参数直接对接。代价是它失去了普通枚举“**只能和同类比较**”的保护，别把它和任意数字混用。

### 2.3 `StrEnum` 字符串枚举

```python
from enum import StrEnum

# StrEnum 的成员同时是 str（3.11+）
class Role(StrEnum):
    ADMIN = 'admin'

# 成员本身就是 str，所以能和字符串直接比较
print(Role.ADMIN == 'admin')     # True
```

`StrEnum` 的成员可以当作 `str` 使用，适合和 JSON、数据库或命令行参数直接对接。代价是它失去了普通枚举“**只能和同类比较**”的保护，别把它和任意字符串混用。

### 2.4 `Flag` 组合选项

```python
from enum import Flag, auto

class Perm(Flag):
    R = auto()   # auto() 自动分配 1、2、4 这样的独立位
    W = auto()
    X = auto()

# 用按位或组合多个标志
p = Perm.R | Perm.W
print(p)                         # Perm.R|W
# 按位与检查是否包含某一位，非零即为 True
print(bool(p & Perm.R))          # True
print(bool(p & Perm.X))          # False
```

`Flag` 成员可以用 `|` 组合、用 `&` 判断是否包含。权限、复选框这类“**可以同时选多个**”的场景比多个布尔字段更清晰。

## 3. 高频应用场景

### 3.1 状态判断

```python
from enum import Enum

class State(Enum):
    PENDING = 'pending'
    DONE = 'done'

# state: State 是参数注解，-> str 是返回值注解
def describe(state: State) -> str:
    # 用枚举成员作字典键，最后 [state] 按成员查表
    return {
        State.PENDING: '处理中',
        State.DONE: '已完成',
    }[state]

print(describe(State.DONE))      # 已完成
```

用枚举做字典键比用字符串少打错字；如果状态还会继续增加，记得同时更新映射表。

### 3.2 解析外部值

```python
from enum import Enum

class Level(Enum):
    LOW = 1
    HIGH = 2

raw = '2'                  # 外部输入是字符串，先 int 转成数字
try:
    level = Level(int(raw))   # 按值查成员，找不到抛 ValueError
except ValueError:
    level = Level.LOW         # 非法输入时兜底
print(level)                     # Level.HIGH
```

外部输入不可信，`Level(value)` 找不到时要显式兜底，不要假设数据一定合法。

## 4. 高频属性与函数

[width(29,24,47)]

| API                      | 用途               | 返回值与常见坑                     |
| :----------------------- | :----------------- | :--------------------------------- |
| `Enum`                   | 普通枚举           | 成员不与原始值相等。               |
| `IntEnum` / `StrEnum`    | 整数/字符串枚举    | 可直接当 `int` / `str` 用。        |
| `Flag` / `IntFlag`       | 位标志组合         | 用 `                               | ` 组合、`&` 判断。 |
| `auto()`                 | 自动分配值         | 默认从 1 开始递增。                |
| `unique`                 | 禁止重复值         | 装饰器写在枚举类上。               |
| `Enum.__members__`       | 成员名到成员的映射 | 包含别名。                         |
| `member.name` / `.value` | 成员名与值         | 序列化时通常取 `.value`。          |
| `Enum('Name', 'A B')`    | 动态创建枚举       | 成员名来自字符串，适合运行时生成。 |

## 5. 总结

- 枚举把有限取值收进一个类，成员有稳定的 `name` 和 `value`。
- 普通 `Enum` 不与原始值比较；需要兼容 `int` / `str` 时用 `IntEnum` / `StrEnum`。
- 多选、权限用 `Flag` / `IntFlag`，用位运算组合和判断。
- 外部值通过 `Enum(value)` 解析，失败时显式兜底。

> [!TIP] 选型建议
> 取值有限且需要稳定名字或序列化时用 `Enum`；需要与整数或字符串直接互操作时选 `IntEnum` / `StrEnum`；权限位用 `Flag`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `Color.RED == 'red'` 是 `False`？

普通 `Enum` 成员和它的值是两个对象，相等比较只看身份，所以不相等。需要直接和字符串比较时用 `StrEnum`，或者显式取 `Color.RED.value`。

```python
from enum import Enum, StrEnum

class Color(Enum):
    RED = 'red'

class Role(StrEnum):
    ADMIN = 'admin'

# 普通 Enum 成员和它的值是两个对象，不相等
print(Color.RED == 'red')        # False
# 取出 .value 才能和字符串比较
print(Color.RED.value == 'red')  # True
# StrEnum 成员本身就是 str，可直接比较
print(Role.ADMIN == 'admin')     # True
```

### 6.2 两个成员值相同会发生什么？

后面的成员会成为前面成员的别名，不会出现在迭代结果里；按值查找仍然返回第一个成员。想禁止这种情况，就在枚举类上加减 `@unique`。

```python
from enum import Enum, unique  # unique 是装饰器，可禁用重复值

# 两个成员值相同：后一个成为前一个的别名
class Color(Enum):
    RED = 1
    CRIMSON = 1

# 别名指向同一个成员对象，is 判断为 True
print(Color.CRIMSON is Color.RED)   # True
# 迭代会跳过别名，只列出第一个成员
print(list(Color))                  # [<Color.RED: 1>]
```
