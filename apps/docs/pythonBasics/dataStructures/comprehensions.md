---
outline: [2, 3]
---

# 推导式 (Comprehensions)

推导式是 Python 用一行表达式从可迭代对象生成容器的语法。它把“**遍历、过滤、转换**”压缩成一个表达式。

> [!TIP] 相关阅读
> 推导式最常生成 [列表](/pythonBasics/dataStructures/list)、[字典](/pythonBasics/dataStructures/dict) 和 [集合](/pythonBasics/dataStructures/set)；生成器表达式则是惰性版本，适合只消费一次的大数据流。需要理解循环变量作用域时，可对照 [元组](/pythonBasics/dataStructures/tuple) 页里的解包写法。

## 1. 统一语法与四种形式

所有推导式共享同一个骨架：`[表达式 for 变量 in 可迭代对象 if 条件]`。区别只在最外层的括号，以及表达式是单值还是键值对。

[width(18,41,41)]

| 形式         | 语法                               | 结果                           |
| :----------- | :--------------------------------- | :----------------------------- |
| 列表推导式   | `[expr for x in it if cond]`       | 列表，立即求值，有顺序         |
| 字典推导式   | `{key: value for x in it if cond}` | 字典，键唯一，重复键后者覆盖   |
| 集合推导式   | `{expr for x in it if cond}`       | 集合，自动去重，顺序不保证     |
| 生成器表达式 | `(expr for x in it if cond)`       | 生成器，惰性求值，只能消费一次 |

```python
nums = [1, 2, 3]

print([x * x for x in nums])       # [1, 4, 9]
print({x: x * x for x in nums})    # {1: 1, 2: 4, 3: 9}
print(sorted({x * x for x in nums}))  # [1, 4, 9]
gen = (x * x for x in nums)        # 还没开始算
print(list(gen))                   # [1, 4, 9]
```

> [!NOTE]
> 生成器表达式作为函数的唯一参数时，可以省掉一层括号：`sum(x * x for x in nums)`。写成 `sum((x * x for x in nums))` 也对，只是多余。

## 2. 过滤与条件表达式

`if` 在推导式里有两个完全不同的位置：末尾的 `if` 决定“**要不要这个元素**”，表达式里的 `if/else` 决定“**这个元素变成什么**”，**末尾的 if 是过滤**，条件为假的元素不会进入结果：

```python
nums = [-2, -1, 0, 1, 2, 3]

print([x for x in nums if x % 2 == 0])        # [-2, 0, 2]
print([x for x in nums if x > 0])             # [1, 2, 3]
print([x for x in nums if x > 0 if x % 2 == 0])  # [2]，多个 if 等价于逻辑与
```

**表达式里的 if/else 是转换**，每个输入都产出一个结果：

```py
print(['正' if x > 0 else '非正' for x in nums]) # ['非正','非正','非正','正','正','正']
print([x if x > 0 else 0 for x in nums]) # [0, 0, 0, 1, 2, 3]
```

> [!TIP]
> `[x for x in nums if x > 0]` 会改变结果长度；`[x if x > 0 else 0 for x in nums]` 长度不变。末尾的过滤 `if` 不能带 `else`，`[x for x in nums if x > 0 else 0]` 是语法错误。

### 2.1 嵌套循环的求值顺序

多个 `for` 子句按**从左到右**对应从外到内的循环：

```python
pairs = [(x, y) for x in range(2) for y in range(3)]
print(pairs)  # [(0, 0), (0, 1), (0, 2), (1, 0), (1, 1), (1, 2)]

filtered = [(x, y) for x in range(3) for y in range(3) if x != y]
print(filtered)  # [(0, 1), (0, 2), (1, 0), (1, 2), (2, 0), (2, 1)]

points = [(1, 2), (3, 4)]
print([x + y for x, y in points])  # [3, 7]
```

## 3. 字典与集合推导式

字典推导式的表达式部分必须写成 `键: 值`，重复键由后出现的条目覆盖：

```python
nums = [1, 2, 3, 4]

squares = {x: x * x for x in nums}
print(squares)  # {1: 1, 2: 4, 3: 9, 4: 16}
print({k: v for k, v in squares.items() if v >= 9})  # {3: 9, 4: 16}

prices = {'apple': 3, 'banana': 2}
print({v: k for k, v in prices.items()})  # {3: 'apple', 2: 'banana'}，反转

print({x % 3: x for x in range(6)})  # {0: 3, 1: 4, 2: 5}，重复键后者胜出
```

集合推导式就是没有键的字典推导式，天然去重：

```python
print(sorted({x * x for x in [1, 2, 2, 3]}))  # [1, 4, 9]
print(sorted({w.lower() for w in ['Python', 'python', 'Go']}))  # ['go', 'python']
```

集合去重不保留顺序。需要“**去重但保留第一次出现的顺序**”时，用 `dict.fromkeys()`：

```python
print(list(dict.fromkeys(['b', 'a', 'b', 'c'])))  # ['b', 'a', 'c']
```

空集合只能写 `set()`；`{}` 是空字典，所以也没有“**空集合推导式**”。

## 4. 生成器表达式

把方括号换成圆括号，得到的就是生成器表达式。它不会立刻计算，而是每次被迭代时才算一个元素。

```python
gen = (x * x for x in range(5))

print(next(gen))   # 0
print(list(gen))   # [1, 4, 9, 16]，剩下的元素
print(list(gen))   # []，已经消费完了
```

生成器不把结果存进内存，适合大数据或流式处理：`sum(x * x for x in range(1_000_000))` 不会创建一百万个整数的列表。代价是它**只能消费一次**，没有 `len()`，不能下标访问，也不能重新开始；需要反复使用就先 `list(gen)`。

生成器只有“**元素计算**”是惰性的，最外层的可迭代对象在创建时就会求值：

```python
def source():
    print('source 被调用')
    return range(3)


gen = (x for x in source())  # 这里立刻打印“source 被调用”
print('创建完成')
```

[width(41,18,41)]

| 场景                                   | 推荐         | 原因                               |
| :------------------------------------- | :----------- | :--------------------------------- |
| 结果要多次遍历、取长度、按下标访问     | 列表推导式   | 生成器不能重复消费，也没有这些操作 |
| 数据量大，只需要 `sum` / `any` / `max` | 生成器表达式 | 不占整份结果的内存                 |
| 结果传给 `join`、`sorted` 等聚合函数   | 生成器表达式 | 这些函数只遍历一次，惰性足够       |

## 5. 嵌套推导式与典型模式

**展平二维列表**：第一个 `for` 是外层循环，顺序不能写反。

```python
matrix = [[1, 2, 3], [4, 5, 6]]

print([x for row in matrix for x in row])  # [1, 2, 3, 4, 5, 6]
# [x for x in row for row in matrix] 会 NameError：row 尚未定义
```

**矩阵转置与生成**：

```py
transposed = [[row[i] for row in matrix] for i in range(len(matrix[0]))]
print(transposed)  # [[1, 4], [2, 5], [3, 6]]
print(list(zip(*matrix)))  # [(1, 4), (2, 5), (3, 6)]，更简洁

table = [[i * j for j in range(1, 4)] for i in range(1, 4)]
print(table)  # [[1, 2, 3], [2, 4, 6], [3, 6, 9]]，每行都是新列表
```

**过滤 + 转换**：条件写在末尾，转换写在前面的表达式。

```python
names = ['  Amy ', 'Bob', '', 'Cara']
print([name.strip().title() for name in names if name.strip()]) # ['Amy', 'Bob', 'Cara']
```

**建查找表**：把列表转成以某个字段为键的字典，重复键由后者覆盖。

```python
users =[{'id': 1, 'name': 'Amy', 'dept': 'dev'},{'id': 2, 'name': 'Bob', 'dept': 'ops'}]
by_id = {user['id']: user for user in users}
print(by_id[2]['name'])  # Bob
```

**条件计数与查找**：布尔值是 `int` 的子类，可以直接求和。

```python
nums = [-2, -1, 0, 1, 2, 3]
print(sum(1 for x in nums if x > 0))  # 3
print(sum(x > 0 for x in nums))       # 3，True 当 1

first_big = next((x for x in nums if x > 1), None)
print(first_big)  # 2，找不到时返回 None
```

**分组**：分组键事先已知时可以一行搞定，但每个组都要扫一遍全表：

```py
# 外层遍历已知分组键，内层按部门筛选用户名列表
grouped = {dept: [u['name'] for u in users if u['dept'] == dept] for dept in {'dev', 'ops'}}
```

## 6. 性能与可读性

列表推导式在字节码层面使用专门的 `LIST_APPEND`，循环由解释器直接驱动，不用每轮查找 `append` 方法，常见情况下比显式 `for + append` 快一些：

```python
squares = [x * x for x in range(1000)]  # 通常更快

squares = []
for x in range(1000):
    squares.append(x * x)
```

计算本身很重时，这点差距会被摊薄。生成器表达式的单元素开销通常更高，但省内存；如果最后还是要 `list(...)`，直接用列表推导式往往更划算。

## 7. 作用域与海象运算符

### 7.1 独立作用域，不泄漏循环变量

Python 3 的推导式有自己的函数作用域，循环变量不会泄漏到外层：

```python
x = 'outer'
result = [x for x in range(3)]
print(result, x)  # [0, 1, 2] outer
```

外层没有同名变量时，循环结束后也访问不到它：

```py
def build():
    result = [i for i in range(3)]
    return i  # NameError: name 'i' is not defined
```

### 7.2 海象运算符 `:=`

赋值表达式可以在推导式里边算边存，绑定到**外层作用域**：

```python
results = [(y := x * 2) for x in range(3)]
print(results, y)  # [0, 2, 4] 4

values = [1, 2, 3, 4]
filtered = [y for x in values if (y := x * 2) > 4]
print(filtered)  # [6, 8]，条件里算一次，结果里直接用
```

> [!WARNING]
> 不能把海象运算符的目标设成循环变量（`[z := z + 1 for z in range(3)]` 是 `SyntaxError`），也不能用在外层可迭代对象里（`[i for i in (q := range(3))]` 同样报错）。它可读性争议大，除非确实消除了重复计算，否则优先用普通写法。

## 8. 常见问题 (FAQ) 与 避坑指南

### 8.1 多个 `for` 的执行顺序是什么？

从左到右，等价于嵌套循环，最左边的 `for` 是最外层；`[f(x, y) for x in xs for y in ys]` 等同于先遍历 `x` 再遍历 `y`。

```python
print([(x, y) for x in [1, 2] for y in ['a', 'b']])
# [(1, 'a'), (1, 'b'), (2, 'a'), (2, 'b')]
```

### 8.2 末尾的 `if` 和表达式里的 `if/else` 有什么区别？

末尾的 `if cond` 是过滤，只保留满足条件的元素；表达式部分的 `if cond else other` 是逐元素转换，每个元素都会产生结果。两者的位置和语义都不能互换。

```python
nums = [1, 2, 3, 4]

print([x for x in nums if x % 2 == 0])              # [2, 4]
print(['偶' if x % 2 == 0 else '奇' for x in nums])  # ['奇', '偶', '奇', '偶']
```

### 8.3 生成器表达式为什么只能遍历一次？

生成器表达式返回的是迭代器，边算边产出，遍历完状态就耗尽。需要多轮遍历就物化成列表，或每次重新创建生成器。

```python
gen = (x * x for x in range(3))
print(list(gen))  # [0, 1, 4]
print(list(gen))  # []
```

### 8.4 推导式会泄漏循环变量吗？

Python 3 中推导式有独立作用域，变量不会泄漏到外层；例外是海象运算符 `:=` 绑定的变量会留在包含它的作用域里，并且有额外限制。

```python
x = 'outer'
result = [x for x in range(3)]
print(result, x)  # [0, 1, 2] outer
```

### 8.5 什么时候不该用推导式？

循环体有副作用、嵌套超过两层、需要 `try`/`break` 或复杂状态时，普通 `for` 更清楚。推导式是表达式，不是万能缩写。

```python
nums = [1, -2, 3]
for x in nums:
    if x < 0:
        break
    print(x)  # 1
```
