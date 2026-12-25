---
outline: [2, 3]
---

# 容器扩展 (collections)

`collections` 提供了一组针对特定场景优化的容器：计数、分组、双端队列、带字段名的元组、有序字典、链式映射。它们不是内置 `list`/`dict` 的替代品，而是在“**内置类型写起来别扭或性能不合适**”时更合适的选择。

> [!TIP] 相关阅读
> 字典的基础操作见 [字典](/pythonBasics/dataStructures/dict)；列表与元组的取舍见 [列表](/pythonBasics/dataStructures/list) 和 [元组](/pythonBasics/dataStructures/tuple)；容器上的迭代写法见 [迭代器](/pythonBasics/functions/iterators)。

## 1. 模块概览

统计词频时手写 `if key not in d`，分组时反复 `setdefault`，做队列时用 `list.pop(0)`，这些写法都能跑，但啰嗦且在数据量大时性能不佳。`collections` 把常见模式封装成类型，接口更直接，复杂度也更明确。

[width(19,20,61)]

| 类型          | 特点            | 适用场景                        |
| :------------ | :-------------- | :------------------------------ |
| `Counter`     | 缺失键按 0 处理 | 词频、投票、事件计数。          |
| `defaultdict` | 缺失键自动建值  | 分组、邻接表、累积容器。        |
| `deque`       | 两端 O(1) 进出  | 队列、栈、滑动窗口。            |
| `namedtuple`  | 元组加字段名    | 轻量只读记录，替代小类。        |
| `ChainMap`    | 多层映射查找链  | 配置覆盖、作用域链。            |
| `OrderedDict` | 显式顺序操作    | 需要 `move_to_end` 等顺序语义。 |

## 2. 基础使用

### 2.1 计数：`Counter`

`Counter` 接收任何可迭代对象或映射，`most_common(n)` 返回按次数排序的列表。访问不存在的键返回 `0` 而不抛 `KeyError`，这让累加非常自然。

```python
from collections import Counter
words = ['a', 'b', 'a', 'c', 'a']
# 传入可迭代对象，Counter 统计每个元素出现的次数
c = Counter(words)
# most_common(n) 按次数降序取前 n 个，返回 (元素, 次数)
print(c.most_common(2))  # [('a', 3), ('b', 1)]
# 下标访问缺失键返回 0，不会抛 KeyError
print(c['missing'])      # 0，不报错也不插入
# update 用另一个可迭代对象累加计数
c.update(['b', 'd'])
print(c['b'])            # 2
```

### 2.2 分组补默认值：`defaultdict`

`defaultdict` 在键不存在时调用工厂函数创建默认值。分组最常用 `list`，计数可以用 `int`，去重可以用 `set`；注意“**读取**”这个动作本身就会创建键。

```python
from collections import defaultdict
# 工厂函数 list：访问缺失键时自动创建空列表
groups = defaultdict(list)
# for 里元组解包，一次取出名字和部门两个字段
for name, dept in [('张三', '研发'), ('李四', '产品'), ('王五', '研发')]:
    # 缺键先补空列表，所以可以直接 append
    groups[dept].append(name)
# 转回普通 dict 再打印，避免展示 defaultdict 类型
print(dict(groups))  # {'研发': ['张三', '王五'], '产品': ['李四']}
```

### 2.3 双端队列：`deque`

`deque` 是两端都能 O(1) 插入删除的队列，`maxlen` 让它自动丢弃另一端的数据，天然适合“**最近 N 条**”。

```python
from collections import deque
# maxlen 限制长度，右端追加时自动从另一端丢弃旧值
dq = deque(maxlen=3)
for i in range(5):
    dq.append(i)
# popleft 从左侧弹出并删除，两端操作都是 O(1)
print(dq)                # deque([2, 3, 4], maxlen=3)
print(dq.popleft())      # 2
```

### 2.4 带字段名的元组：`namedtuple`

`namedtuple` 用字段名访问元组，适合返回多个值又不想定义类。

```python
from collections import namedtuple
# namedtuple 生成带命名字段的元组子类
Point = namedtuple('Point', ['x', 'y'])
# 像普通元组一样按位置构造
p = Point(1, 2)
# _replace 返回修改字段后的新实例，原对象不变
print(p.x, p._replace(x=10))  # 1 Point(x=10, y=2)
```

> [!TIP] 与 typing.NamedTuple 对比
> 两者运行时都是 `tuple` 子类，开销基本一致。日常更推荐 `typing.NamedTuple`：用类语法写更清晰，还支持类型注解、默认值和方法；只有在字段名需要运行时动态生成，或用 `rename=True` 自动处理非法字段名时，再用 `collections.namedtuple`。
>
> ```py
> from typing import NamedTuple
>
> # 继承 NamedTuple，用类属性声明字段类型和默认值
> class Point(NamedTuple):
>     x: int
>     y: int = 0
>
> p = Point(1)                      # 未传 y 时使用默认值 0
> print(p.x, p._replace(x=10))      # 1 Point(x=10, y=0)
> ```

### 2.5 映射查找链：`ChainMap`

`ChainMap` 按顺序在多个映射里查找，写入只落到第一个映射。

```python
from collections import ChainMap
# ChainMap 按参数顺序查找，前面的映射优先
config = ChainMap({'port': 9000}, {'host': 'localhost', 'port': 8000})
# port 命中第一层；host 在第一层没有，继续查第二层
print(config['port'], config['host'])  # 9000 localhost
```

### 2.6 顺序敏感的字典：`OrderedDict`

`OrderedDict` 在普通字典已保序的今天，主要价值是 `move_to_end`、`popitem(last=False)` 和顺序敏感的相等比较。

```python
from collections import OrderedDict
# 由 (键, 值) 对的可迭代对象构造有序字典
od = OrderedDict([('a', 1), ('b', 2)])
# move_to_end 把指定键移到末尾，改变迭代顺序
od.move_to_end('a')
# list(od) 迭代字典得到的是键
print(list(od))  # ['b', 'a']
```

### 2.7 可继承的容器包装：`UserDict` 与 `UserList`

需要继承定制字典或列表时，优先用 `UserDict` 和 `UserList`（字符串同理用 `UserString`）。它们把真实容器包装在 `self.data` 中，避免直接继承内置类型的常见坑：

- **`UserDict`**：内置 `dict` 的 `__init__`、`update` 等由 C 实现，会绕过重写的 `__setitem__`；`UserDict` 用纯 Python 转发，重写后各入口都能生效。
- **`UserList`**：内置 `list` 切片、拼接后会退回普通 `list`；`UserList` 会保留子类类型，也方便围绕 `self.data` 扩展方法。
- **访问 `.data`**：它们不是原生 `dict`/`list` 的子类，传给 `json.dumps` 等只认原生类型的接口时直接传 `.data` 即可。

```python
from collections import UserDict, UserList

class LowerKeyDict(UserDict):
    # 写入时把键统一转小写存入 self.data；__init__ 和 update 都会走这里
    def __setitem__(self, key, value):
        self.data[key.lower()] = value

d = LowerKeyDict({'Host': 'localhost'})
d.update({'PORT': 8000})
print(d)                                           # {'host': 'localhost', 'port': 8000}
print(isinstance(d, dict), type(d.data).__name__)  # False dict

class TagList(UserList):
    # 底层列表存在 self.data，扩展方法方便且切片后仍保留子类类型
    def add(self, tag):
        if tag not in self.data:
            self.data.append(tag)

tags = TagList(['py'])
tags.add('py')
tags.add('cli')
print(tags, type(tags[:1]).__name__)               # ['py', 'cli'] TagList
```

## 3. 高频应用场景

### 3.1 统计词频并取 Top N

`Counter` 直接接收单词列表，`most_common(n)` 内部用堆选前 n 个，比先排序整个字典更省。文本预处理通常还要配合正则或 `split` 去掉标点。

```python
import re
from collections import Counter
text = 'the quick brown fox jumps over the lazy dog the fox'
# 先 lower 统一小写，避免 The 和 the 被当成两个词
words = re.findall(r'[a-z]+', text.lower())
# 正则 [a-z]+ 找出连续小写字母，返回列表再交给 Counter
print(Counter(words).most_common(3))  # [('the', 3), ('fox', 2), ('quick', 1)]
```

`Counter` 需要把所有不同词装进内存；流式超大语料应使用分片计数或近似算法。

### 3.2 按字段分组记录

把订单按用户聚合，`defaultdict(list)` 比 `setdefault` 更短，也不会在循环里反复判断键是否存在。分组后的字典可以继续排序或序列化。

```python
from collections import defaultdict
# 字典组成的列表，每条记录是一条订单
orders = [{'id': 1, 'user': 'u1'}, {'id': 2, 'user': 'u2'}, {'id': 3, 'user': 'u1'}]
# 键是用户，值是订单 id 的列表
by_user = defaultdict(list)
for order in orders:
    # 用户第一次出现时自动建空列表，再追加 id
    by_user[order['user']].append(order['id'])
# 转成普通 dict，避免对外暴露 defaultdict
print(dict(by_user))  # {'u1': [1, 3], 'u2': [2]}
```

`defaultdict` 读缺失键会悄悄创建空列表；对外返回前转成普通 `dict`，或读取时用 `.get` 避免脏键。

### 3.3 滑动窗口与移动平均

固定长度的 `deque` 在追加时自动从另一头丢弃旧值，实现滑动窗口不需要手动切片。窗口大小固定时，每次只需处理进出的两个元素。

```python
from collections import deque
# size 是窗口长度，函数逐个处理数值并返回平均值列表
def moving_average(values, size):
    # 固定长度窗口，append 时自动淘汰最旧的值
    window = deque(maxlen=size)
    result = []
    for v in values:
        window.append(v)
        # 窗口填满后才开始输出平均值
        if len(window) == size:
            # / 得到浮点结果，sum 对窗口内元素求和
            result.append(sum(window) / size)
    return result
print(moving_average([1, 2, 3, 4, 5], 3))  # [2.0, 3.0, 4.0]
```

## 4. 高频属性与函数

[width(35,26,39)]

| API                          | 用途                 | 返回值与常见坑                   |
| :--------------------------- | :------------------- | :------------------------------- |
| `Counter(iterable)`          | 统计元素出现次数     | 缺失键返回 `0`；`update` 累加    |
| `defaultdict(factory)`       | 缺失键自动创建       | `factory` 必须是可调用对象       |
| `deque(iterable, maxlen=n)`  | 双端队列             | 两端操作 O(1)；满时自动丢另一端  |
| `namedtuple(name, fields)`   | 带字段名的元组       | 不可变；`_replace` 返回新实例    |
| `OrderedDict.move_to_end(k)` | 把键移到末尾         | `last=False` 移到开头            |
| `ChainMap(*maps)`            | 多层映射查找         | 写操作只作用于第一个映射         |
| `UserDict`/`UserList`        | 可安全继承的容器包装 | 内部数据在 `.data`，适合定制行为 |

## 5. 总结

- `Counter` 解决计数，`defaultdict` 解决分组和默认值，二者都不要和普通 `dict` 混着手写。
- `deque` 适合队列和滑动窗口，两端操作 O(1)，但按下标随机访问是 O(n)。
- 普通 `dict` 自 3.7 起保持插入顺序，`OrderedDict` 只在需要 `move_to_end` 或顺序敏感比较时才有优势；`ChainMap` 适合配置分层，但写入只改第一层。

> [!TIP] 选型建议
> 先问“**内置类型是否够用**”，再按操作复杂度选容器；需要被继承定制时优先 `UserDict`/`UserList`，而不是直接继承 `dict`/`list`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么只是读取 `defaultdict`，键就出现了？

`defaultdict.__getitem__` 在键缺失时会先调用工厂函数、插入默认值再返回。用 `in` 判断、`.get()` 读取，或先转成普通 `dict`，都能避免意外创建键。

```python
from collections import defaultdict
# 缺失键的默认值由工厂函数 list() 创建
d = defaultdict(list)
# in 只做成员判断，不会触发工厂函数
print('x' in d)  # False
# get 读缺失键返回 None，同样不插入
print(d.get('x'))  # None，不插入
# 下标读取会触发 __missing__，顺带把键写进去
_ = d['x']
print('x' in d)  # True，读取创建了键
```

### 6.2 `Counter` 缺失键返回 0，为什么 `in` 却是 False？

`Counter` 重写了 `__missing__`，取值时返回 0，但不会把键写进字典，所以成员判断仍为 False。需要区分“**次数为 0**”和“**从未出现**”时，用 `in` 或 `c.get(key)`。

```python
from collections import Counter
# 字符串也可迭代，Counter 按字符统计次数
c = Counter('ab')
# 下标访问缺失键走 __missing__，返回 0 但不写入
print(c['z'], 'z' in c)  # 0 False
# get 缺失返回 None；第二个参数可指定缺省值
print(c.get('z'), c.get('z', -1))  # None -1
```

### 6.3 `deque` 能当列表用吗？

两端插入删除是 O(1)，但中间插入和按下标访问是 O(n)，因为它不是连续数组。需要频繁随机访问就用 `list`；需要线程安全的队列考虑 `queue.Queue`，`deque` 的 `append`/`popleft` 虽是原子操作，但组合操作仍需加锁。

```python
from collections import deque
# 由可迭代对象构造双端队列
dq = deque(range(5))
# 支持下标访问，但底层不是连续数组，复杂度 O(n)
print(dq[2])       # 2，随机访问 O(n)
# rotate(1) 把所有元素整体右移一位，移出的补到开头
dq.rotate(1)       # 整体右移一位，O(1)（旋转 k 步为 O(k)）
# list() 把 deque 转成普通列表再打印
print(list(dq))    # [4, 0, 1, 2, 3]
```
