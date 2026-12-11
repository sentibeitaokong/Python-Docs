---
outline: [2, 3]
---

# 迭代器工具 (itertools)

`itertools` 提供了一批惰性迭代器：无限序列、组合枚举、链式拼接、分组、累加和分批。它们不一次性生成结果，而是按需产出，适合把数据流拆成可组合的管道。

> [!TIP] 相关阅读
> 迭代器协议与 `iter`/`next` 见 [迭代器](/pythonBasics/functions/iterators)；用 `yield` 自己写惰性序列见 [生成器](/pythonBasics/functions/generators)；列表推导与生成式的基础见 [推导式](/pythonBasics/dataStructures/comprehensions)。

## 1. 模块概览

手写“**每三个一批**”“**两两组合**”“**按字段分组**”需要不少循环和状态变量，而且容易把内存一次性撑大。`itertools` 把这些模式封装成惰性对象，输入一个迭代器，输出另一个迭代器，可以继续 `for`、`sum` 或再套一层工具。

[width(15,48,37)]

| 类别       | 代表                                      | 用途                             |
| :--------- | :---------------------------------------- | :------------------------------- |
| 无限序列   | `count`、`cycle`、`repeat`                | 生成无限流，配合 `islice` 截断。 |
| 拼接与分组 | `chain`、`groupby`、`zip_longest`         | 合并、相邻分组、按最长对齐。     |
| 组合       | `product`、`permutations`、`combinations` | 笛卡尔积、排列、组合。           |
| 累加       | `accumulate`、`batched`                   | 前缀和、分批处理。               |

它的设计核心是“**惰性**”和“**一次性消费**”：大多数函数返回迭代器而不是列表，只有被 `next` 或 `for` 驱动时才计算；同一个迭代器被消费完就空了，不能倒回。什么时候别用：只有一层简单循环、数据量很小，或逻辑需要随机访问时，直接写 `for` 或列表推导更清楚。`itertools` 的价值在于组合和惰性，不是把代码写短。

## 2. 基础使用

无限迭代器本身不会停，必须用 `islice`、`zip` 或 `takewhile` 截断。

### 2.1 无限递增：`count` 与 `islice`

```python
from itertools import count, islice

# count 从 10 开始每次加 2，是无限序列；islice 取前 4 个截断
print(list(islice(count(10, 2), 4)))   # [10, 12, 14, 16]
```

`islice(iterable, stop)` 的 `stop` 是开区间，且不支持负数。

### 2.2 无限循环：`cycle` 与 `islice`

```python
from itertools import cycle, islice

# cycle 无限循环 'ab'，必须用 islice 截取 5 个才会停
print(list(islice(cycle('ab'), 5)))    # ['a', 'b', 'a', 'b', 'a']
```

`cycle` 反复产出输入元素，同样必须用 `islice` 截断。

### 2.3 重复元素：`repeat`

```python
from itertools import repeat

# repeat 把同一对象重复 3 次
print(list(repeat('x', 3)))            # ['x', 'x', 'x']
```

`repeat` 把同一对象重复指定次数，这里重复 3 次。

### 2.4 首尾拼接：`chain`

```python
from itertools import chain

# chain 把多个可迭代对象首尾相接，列表和元组都能接
print(list(chain([1, 2], (3, 4), [5])))              # [1, 2, 3, 4, 5]
# from_iterable 接收嵌套可迭代对象，把内层逐个展开
print(list(chain.from_iterable([[1, 2], [3], []])))  # [1, 2, 3]
```

`chain` 把多个可迭代对象首尾相接；`chain.from_iterable` 接收“**可迭代对象的可迭代对象**”，适合展开嵌套列表。

### 2.5 按最长对齐：`zip_longest`

```python
from itertools import zip_longest

# zip_longest 按最长对齐，短的一侧用 fillvalue 补齐
print(list(zip_longest([1, 2], ['a'], fillvalue='-')))  # [(1, 'a'), (2, '-')]
```

`zip_longest` 在长度不一时用 `fillvalue` 补齐。

### 2.6 相邻分组：`groupby`

```python
from itertools import groupby
records = [('研发', '张三'), ('产品', '王五'), ('研发', '李四')]
# lambda r: r[0] 是匿名函数，按部门排序，让相同键相邻
records.sort(key=lambda r: r[0])
# groupby 按 key 函数分组，返回 (键, 组迭代器) 二元组
for dept, group in groupby(records, key=lambda r: r[0]):
    # 列表推导解包元组，_ 表示忽略部门，只取姓名
    print(dept, [name for _, name in group])  # 产品 ['王五']、研发 ['张三', '李四']
```

`groupby` 只把**相邻**的相同键合并，所以分组前必须按同一个键排序。它返回 `(key, group_iterator)`，每个 group 也是迭代器，过期后不能再用。

### 2.7 笛卡尔积：`product`

```python
from itertools import product
# 笛卡尔积：两个集合“所有可能的配对组合”
# product 求笛卡尔积，repeat=2 表示输入和自己组合两次
print(list(product('AB', repeat=2)))
# [('A', 'A'), ('A', 'B'), ('B', 'A'), ('B', 'B')]
```

### 2.8 有序排列：`permutations`

```python
from itertools import permutations

# permutations 讲顺序，(A,B) 与 (B,A) 算两个不同结果
print(list(permutations('ABC', 2)))
# [('A', 'B'), ('A', 'C'), ('B', 'A'), ('B', 'C'), ('C', 'A'), ('C', 'B')]
```

### 2.9 无序组合：`combinations`

```python
from itertools import combinations

# combinations 不讲顺序且元素不重复使用
print(list(combinations('ABC', 2)))
# [('A', 'B'), ('A', 'C'), ('B', 'C')]
```

### 2.10 可重复组合：`combinations_with_replacement`

```python
from itertools import combinations_with_replacement

# with_replacement 允许同一个元素被重复选中
print(list(combinations_with_replacement('AB', 2)))
# [('A', 'A'), ('A', 'B'), ('B', 'B')]
```

### 2.11 展平嵌套序列：`chain.from_iterable`

当输入本身是一个嵌套的可迭代对象（尤其是生成器）时，优先用 `chain.from_iterable` 而不是 `chain(*nested)`：

```python
from itertools import chain

# 模拟按块产出的生成器，外层与内层都保持惰性
chunks = (range(i, i + 2) for i in (1, 10, 20))
# from_iterable 惰性展开外层，不会像 chain(*chunks) 那样先把外层全部解包进内存
print(list(chain.from_iterable(chunks)))  # [1, 2, 10, 11, 20, 21]
```

`chain.from_iterable` 只展开一层嵌套；多层任意深度嵌套需要递归生成器处理。

### 2.12 累积计算：`accumulate`

`accumulate` 逐个消费输入并产出每一步的中间累积结果，默认做前缀和，也可以传入任意二元函数（如乘法、取极值）：

```python
import operator
from itertools import accumulate

nums = [2, 3, 4]
# 默认累加，产出前缀和
print(list(accumulate(nums)))                      # [2, 5, 9]
# 传入 operator.mul 做前缀累乘，initial=1 指定起始累积值
print(list(accumulate(nums, operator.mul, initial=1)))  # [1, 2, 6, 24]
```

与 `functools.reduce` 只返回最终单值不同，`accumulate` 会保留每一步的累积状态；传入 `initial` 后，输出长度会比原序列多 1。

### 2.13 固定大小分批：`batched`

Python 3.12 新增的 `batched(iterable, n)` 按固定数量把数据流切成元组，省去手写切片循环：

```python
from itertools import batched

# 每 2 个元素划为一批，返回元组迭代器；最后一批不足 2 个会按实际长度产出
print(list(batched('ABCDE', 2)))  # [('A', 'B'), ('C', 'D'), ('E',)]
```

`batched` 的 `n` 必须大于等于 1，否则会抛 `ValueError`；Python 3.13+ 还支持 `strict=True`，当最后一批不足 `n` 个元素时直接报错。

## 3. 高频应用场景

### 3.1 分批调用接口

一次处理太多记录会压垮接口或内存。`batched` 把可迭代对象切成固定大小的元组，最后一批可能不足 n，调用方按实际长度处理即可。

```python
from itertools import batched
# batched 每 3 个元素切成一个元组，最后一批不足 3 个也照样产出
for batch in batched(range(1, 8), 3):
    print(batch)  # (1, 2, 3)、(4, 5, 6)、(7,)
```

`batched` 是 Python 3.12 新增；更早版本用 `islice` 循环或自定义生成器，别为了它强行升级运行时。

### 3.2 对任意可迭代对象分页

`islice` 按位置截取，不要求输入是列表。先跳过前 `(page-1)*size` 个，再取 `size` 个，适合数据库游标或文件行流；但每次翻页都要从头消费。

```python
from itertools import islice
items = list(range(100))
def page(items, page_no, size):
    start = (page_no - 1) * size      # 第 2 页从下标 10 开始
    # islice(iterable, start, stop) 左闭右开，截取后转成列表返回
    return list(islice(items, start, start + size))
print(page(items, 2, 10))  # [10, 11, ..., 19]
```

`islice` 不能从中间随机跳转；需要高效随机分页时，应让数据源支持 `offset`/`limit`，而不是反复迭代。

### 3.3 计算运行总额

`accumulate` 对序列做前缀聚合，默认是累加，也可以传函数做累乘、最大值等。加 `initial=0` 可以保留起点，方便和原始流水对齐。

```python
from itertools import accumulate
changes = [100, -30, -20, 50]
# accumulate 逐个累加，产出每一步的前缀和
print(list(accumulate(changes, initial=0)))          # [0, 100, 70, 50, 100]
# 第二个参数可换成任意二元函数，这里 max 取前缀最大值
print(list(accumulate([1, 2, 3, 4], max)))           # [1, 2, 3, 4]，自定义函数
```

`accumulate` 是惰性的，适合流式处理；需要按某个键分别累计时，先按该键排序再配合 `groupby`，或改用字典维护状态。

## 4. 高频属性与函数

[width(38,28,34)]

| API                             | 用途                   | 返回值与常见坑                              |
| :------------------------------ | :--------------------- | :------------------------------------------ |
| `count(start, step)`            | 无限递增序列           | 必须截断；支持浮点步长                      |
| `cycle(iterable)`               | 无限循环序列           | 会缓存输入元素，输入不能无限                |
| `repeat(obj, times)`            | 重复同一对象           | 省略 times 时无限；共享同一对象引用         |
| `islice(it, start, stop, step)` | 按位置截取             | 返回迭代器；不支持负索引                    |
| `product(*its, repeat)`         | 笛卡尔积               | 结果数等于各输入长度之积                    |
| `permutations(it, r)`           | 有序排列               | 元素不重复使用；结果数 P(n, r)              |
| `combinations(it, r)`           | 无序组合               | 元素不重复使用；结果数 C(n, r)              |
| `chain(*its)`                   | 首尾拼接多个可迭代对象 | 传入多个参数，惰性依次迭代                  |
| `chain.from_iterable(its)`      | 展平单层嵌套可迭代对象 | 外层也惰性消费，避免 `chain(*its)` 提前解包 |
| `groupby(it, key)`              | 按相邻键分组           | 必须先排序；group 也是迭代器                |
| `accumulate(it, func, initial)` | 累积计算 / 前缀聚合    | 默认求和；`initial` 指定起点且结果多 1 项   |
| `starmap(func, it)`             | 用参数元组调用函数     | 等价于 `map(lambda args: func(*args), it)`  |
| `batched(it, n)`                | 按固定大小分批         | Python 3.12+；返回元组迭代器，末批可不足 n  |

## 5. 总结

- `itertools` 返回迭代器，惰性计算、一次性消费；无限序列必须截断，`islice` 不支持负数。
- `groupby` 只合并相邻元素，分组前先按同一个键排序。
- 组合类函数的结果数量增长很快，使用前先估算规模；`chain`、`islice`、`accumulate`、`batched` 能覆盖大多数流式场景。

> [!TIP] 选型建议
> 数据流处理优先 `itertools`；需要随机访问或多次遍历时用列表；复杂分组聚合交给 `collections.Counter`/`defaultdict` 或数据库。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `groupby` 把相同键拆成了多组？

`groupby` 只比较相邻元素，不负责全局分组。输入中相同键被其他键隔开时，就会产生多个组；先按分组键排序，或改用 `defaultdict(list)`。

```python
from itertools import groupby
data = [('a', 1), ('b', 2), ('a', 3)]
# 列表推导解包 groupby 的 (键, 组)，len(list(g)) 统计每组个数
print([(k, len(list(g))) for k, g in groupby(data, key=lambda x: x[0])])
# [('a', 1), ('b', 1), ('a', 1)]
```

### 6.2 为什么迭代器第二次遍历是空的？

迭代器只能消费一次，`list(it)` 已经把它耗尽，再遍历自然没有元素。需要多次使用就重新创建，或先转成列表；不要在多个消费者之间共享同一个迭代器。

```python
it = iter([1, 2, 3])       # iter 从列表得到一次性迭代器
# 第一次 list(it) 已耗尽迭代器，第二次自然得到空列表
print(list(it), list(it))  # [1, 2, 3] []
```

### 6.3 `islice` 能用负索引吗？

不能。`islice` 面向任意迭代器，无法从末尾倒推，负的 `start`/`stop` 会抛 `ValueError`。需要取最后几个元素时，先转成列表或 `deque(maxlen=n)`。

```python
from itertools import islice
# islice 不支持负索引，传入 -2 会抛 ValueError
try:
    list(islice([1, 2, 3, 4], -2, None))
except ValueError as e:
    # type(e).__name__ 取异常类名字符串
    print(type(e).__name__)  # ValueError
# 正索引从下标 2 取到末尾，左闭右开
print(list(islice([1, 2, 3, 4], 2, None)))  # [3, 4]
```
