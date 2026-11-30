---
outline: [2, 3]
---

# 运算符与流程控制 (Operators and Control Flow)

运算符决定“**怎么算**”，流程控制决定“**按什么顺序算**”。Python 的运算符有几个反直觉之处：`//` 对负数向下取整、`and`/`or` 返回的是操作数而不是布尔值、`**` 是右结合。

> [!TIP] 相关阅读
> 运算符操作的对象类型见 [数据类型](/pythonBasics/basic/dataTypes)；字符串的比较与方法见 [字符串](/pythonBasics/basic/strings)；把循环逻辑收进函数见 [函数基础](/pythonBasics/functions/functionBasics)；条件分支里的异常处理见 [异常处理](/pythonBasics/basic/exceptions)。

## 1. 算术运算符

[width(16,34,50)]

| 运算符 | 含义   | 示例与结果                          |
| :----- | :----- | :---------------------------------- |
| `+`    | 加     | `2 + 3` → `5`                       |
| `-`    | 减     | `5 - 2` → `3`                       |
| `*`    | 乘     | `3 * 4` → `12`                      |
| `/`    | 真除法 | `7 / 2` → `3.5`，**永远返回 float** |
| `//`   | 地板除 | `7 // 2` → `3`，对负数向下取整      |
| `%`    | 取余   | `7 % 2` → `1`，符号跟随除数         |
| `**`   | 幂     | `2 ** 10` → `1024`，右结合          |

```python
print(4 / 2)    # 2.0，即使整除也是 float
print(7 // 2)   # 3
print(-7 // 2)  # -4，向下取整到 -4，不是 -3
print(7 // -2)  # -4
print(-7 % 2)   # 1，余数符号跟随除数
print(7 % -2)   # -1
```

> [!TIP]
> `**` 是右结合：`2 ** 3 ** 2` 等于 `2 ** (3 ** 2) = 512`，不是 `(2 ** 3) ** 2 = 64`。另外一元负号优先级低于 `**`，所以 `-2 ** 2` 是 `-(2 ** 2) = -4`。

## 2. 比较、逻辑、位、成员与身份

### 2.1 比较与链式比较

比较运算符返回 `bool`。Python 支持数学式链式比较，且中间操作数只求值一次：

```python
x = 5
print(0 < x < 10)        # True
print(1 < x == 5 <= 9)   # True，等价于 1 < x and x == 5 and 5 <= 9
print(1 == 1.0)          # True，数值按值比较
print([1, 2] < [1, 3])   # True，列表按字典序比较
```

> [!WARNING]
> 链式比较不要和 `0 < x > 3` 混淆，后者只要求 `x` 同时大于两边，并不表示区间。
>
> Python 3 里不同类型通常不能比较大小：`1 < '2'` 直接抛 `TypeError`；`==` 则总是有结果，不同类型一般返回 `False`。需要比较前先显式转换，别依赖语言的隐式规则。

### 2.2 and / or / not

`and` 和 `or` 会**短路**，并返回决定结果的那个操作数，而不是强制转成 `bool`：

```python
print(0 or '默认值')   # 默认值
print('a' and 'b')     # b
print([] and 1)        # []，左边为假直接返回
print(not [])          # True，not 一定返回 bool

name = ''
display = name or '匿名'  # 常用兜底写法
print(display)            # 匿名
```

短路意味着右边的表达式可能根本不执行，可以安全地写 `if user and user.is_active:`。但要小心 `x = x or 10`：当 `x` 是合法的 `0` 或 `''` 时也会被替换掉。

> [!WARNING]
> `and`/`or` 返回操作数，不是布尔值。需要严格布尔时用 `bool(x and y)`；需要“**有值就用、没值兜底**”时，返回操作数反而正好。

### 2.3 位运算、成员与身份

```python
print(0b1010 & 0b0110)  # 2，按位与
print(0b1010 | 0b0110)  # 14，按位或
print(0b1010 ^ 0b0110)  # 12，按位异或
print(1 << 4, 16 >> 2)  # 16 4

print(3 in [1, 2, 3])   # True，列表是 O(n)
print('k' in {'k': 1})  # True，字典查的是键
print([] is not None)   # True，非 None
```

## 3. 运算符优先级

从高到低记住常用的一层即可，拿不准就加括号：

[width(11,49,40)]

| 优先级 | 运算符                                       | 说明                             |
| :----- | :------------------------------------------- | :------------------------------- |
| 高     | `**`                                         | 右结合。                         |
|        | `+x`、`-x`、`~x`                             | 一元运算。                       |
|        | `*`、`/`、`//`、`%`                          | 乘除类。                         |
|        | `+`、`-`                                     | 加减类。                         |
|        | `&`                                          | 按位与（另含 `^`、`\|`、移位）。 |
|        | `<`、`<=`、`>`、`>=`、`==`、`!=`、`in`、`is` | 比较，可链式。                   |
|        | `not x`                                      | 逻辑非。                         |
|        | `and`                                        | 逻辑与。                         |
| 低     | `or`                                         | 逻辑或；之后是条件表达式。       |

## 4. 条件语句与 match

### 4.1 if / elif / else

```python
def grade(score):
    if score >= 90:
        return 'A'
    elif score >= 60:
        return 'B'
    else:
        return 'C'


print(grade(75))  # B
```

条件按真值测试判断，空容器、`0`、`None` 都为假。不要把“**值存在**”和“**值非零**”混为一谈：允许 `0` 的字段要用 `is not None`。

条件表达式适合简单的二选一，嵌套超过一层就该改回 `if`：

```python
age = 20
label = '成年' if age >= 18 else '未成年'
print(label)  # 成年
```

### 4.2 match / case

`match` 做的是**结构模式匹配**，不是简单的值比较。它从上到下尝试，命中一个分支就结束，不需要 `break`。

```python
# 帮你自动写 __init__、__repr__、__eq__ 的“代码生成器”
from dataclasses import dataclass

@dataclass
class Point:
    x: int
    y: int

def describe(command):
    match command:
        case 'quit':
            return '退出'
        case ['go', direction]:
            return f'向 {direction} 走'
        case {'type': 'move', 'dx': dx, 'dy': dy} if dx or dy:
            return f'移动 ({dx}, {dy})'
        case Point(x=0, y=0):
            return '原点'
        case _:
            return '未知命令'


print(describe(['go', 'north']))            # 向 north 走
print(describe({'type': 'move', 'dx': 1, 'dy': 0}))  # 移动 (1, 0)
print(describe(Point(0, 0)))                # 原点
```

`match` 适合处理“**形状不同**”的数据（命令、AST、协议消息）；普通区间判断用 `if` 更直接。

## 5. 循环与迭代工具

### 5.1 while 与 for

`while`在条件为真时重复，适合**不知道要循环多少次**的场景；`for`遍历任何可迭代对象，是Python的首选。

```python
count = 0
while count < 3:
    print(count)
    count += 1

for ch in 'abc':
    print(ch)

for key, value in {'a': 1, 'b': 2}.items():
    print(key, value)
```

### 5.2 range / enumerate / zip

```python
print(list(range(5)))          # [0, 1, 2, 3, 4]
print(list(range(1, 10, 2)))   # [1, 3, 5, 7, 9]
print(list(range(5, 0, -1)))   # [5, 4, 3, 2, 1]

names = ['Ada', 'Bob']
for i, name in enumerate(names, start=1):
    if not name:
        continue  # 跳过空名字
    print(i, name)  # 1 Ada / 2 Bob

for name, score in zip(names, [95, 88]):
    print(name, score)
```

`range` 是惰性序列，不会真的创建列表；`enumerate` 比 `for i in range(len(seq))` 更清晰；`zip` 默认以最短为准，需要严格对齐时加 `strict=True`。

## 6. 循环控制与 else 子句

`break` 跳出**最近一层**循环，`continue` 跳过本轮剩余语句。嵌套循环里 `break` 只影响内层，需要跳出多层时用函数返回或标志变量。

```python
for n in range(2, 10):
    for factor in range(2, n):
        if n % factor == 0:
            break  # 只跳出内层
    else:
        print(f'{n} 是质数')
```

`for`/`while` 可以带 `else`：**没有执行过 `break`** 时运行，正常结束和零次迭代都算。它常用来表达“**找遍了都没找到**”：

```python
target = 7
for x in [1, 3, 5]:
    if x == target:
        print('找到了')
        break
else:
    print('没找到')  # 会执行
```

> [!WARNING]
> `else` 不是“**循环体没执行才运行**”，而是“**没有被 `break` 打断**”。`while True` 配 `break` 时，`else` 基本不会触发。

## 7. 常见问题 (FAQ) 与 避坑指南

### 7.1 为什么 `-7 // 2` 等于 `-4`，而不是 `-3`？

`//` 是向下取整（floor），结果不大于真实商，负数方向比截断更小。需要向零截断时用 `int(-7 / 2)` 或 `math.trunc(-7 / 2)`；`%` 的符号跟随除数，`divmod()` 可以同时拿到商和余数并保持 `a == b * q + r`。

```python
print(-7 // 2)      # -4，向下取整
print(-7 % 2)       # 1，符号跟随除数
print(int(-7 / 2))  # -3，向零截断
```

### 7.2 `and`/`or` 返回的为什么不是 `True`/`False`？

它们短路求值并返回决定结果的那个操作数：`a or b` 在 `a` 为真时返回 `a`，否则返回 `b`；`a and b` 在 `a` 为假时返回 `a`，否则返回 `b`。常用 `name = user_input or 'anonymous'`，但这也意味着返回值可能是任意类型。

```python
print(0 or '默认值')      # 默认值
print('a' and 'b')        # b
print(bool('a' and 'b'))  # True
```

### 7.3 `match` 和 `if/elif` 应该怎么选？

`match` 是结构模式匹配，用来按数据的“**形状**”分流（序列、映射、类实例、字面量、守卫条件），不是普通的值 switch。条件只是布尔判断、没有结构可匹配时，`if/elif` 更直接。

```python
command = ['go', 'north']

match command:
    case ['go', direction]:
        print(f'向 {direction} 走')  # 向 north 走
    case _:
        print('未知命令')
```

### 7.4 `for ... else` 的 `else` 什么时候执行？

循环正常结束（没有 `break`）时执行；`break` 跳出就跳过。适合“**找遍所有元素都没有命中**”的语义，比额外维护标志位清晰。

```python
for x in [1, 3, 5]:
    if x == 7:
        break
else:
    print('没找到')  # 会执行
```

### 7.5 为什么 `0.1 + 0.2 == 0.3` 是 `False`？

浮点数二进制表示有误差，比较应使用 `math.isclose()`；不涉及浮点的整数比较才可以放心用 `==`。

```python
print(0.1 + 0.2 == 0.3)  # False
```
