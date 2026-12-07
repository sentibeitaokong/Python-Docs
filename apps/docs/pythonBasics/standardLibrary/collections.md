---
outline: [2, 3]
---

# 容器扩展 (collections)

`collections` 提供了一组针对特定场景优化的容器：计数、分组、双端队列、带字段名的元组、有序字典、链式映射。它们不是内置 `list`/`dict` 的替代品，而是在“内置类型写起来别扭或性能不合适”时更合适的选择。

> [!TIP] 相关阅读
> 字典的基础操作见 [字典](/pythonBasics/dataStructures/dict)；列表与元组的取舍见 [列表](/pythonBasics/dataStructures/list) 和 [元组](/pythonBasics/dataStructures/tuple)；容器上的迭代写法见 [迭代器](/pythonBasics/functions/iterators)。

## 1. 模块概览

统计词频时手写 `if key not in d`，分组时反复 `setdefault`，做队列时用 `list.pop(0)`，这些写法都能跑，但啰嗦且在数据量大时性能不佳。`collections` 把常见模式封装成类型，接口更直接，复杂度也更明确。

核心对象各有分工：`Counter` 计数，`defaultdict` 分组和补默认值，`deque` 双端队列，`namedtuple` 带字段名的轻量记录，`OrderedDict` 强调顺序操作，`ChainMap` 把多个映射串成查找链，`UserDict`/`UserList` 适合被继承扩展。简单场景直接用内置类型：只需要一个字典就用 `dict`，只需要一个栈就用 `list`；引入扩展容器应当换来更清晰的意图或更好的复杂度。

## 2. 基础使用

`Counter` 接收任何可迭代对象或映射，`most_common(n)` 返回按次数排序的列表。访问不存在的键返回 `0` 而不抛 `KeyError`，这让累加非常自然。

```python
from collections import Counter
words = ['a', 'b', 'a', 'c', 'a']
c = Counter(words)
print(c.most_common(2))  # [('a', 3), ('b', 1)]
print(c['missing'])      # 0，不报错也不插入
c.update(['b', 'd'])
print(c['b'])            # 2
```

`defaultdict` 在键不存在时调用工厂函数创建默认值。分组最常用 `list`，计数可以用 `int`，去重可以用 `set`；注意“读取”这个动作本身就会创建键。

```python
from collections import defaultdict
groups = defaultdict(list)
for name, dept in [('张三', '研发'), ('李四', '产品'), ('王五', '研发')]:
    groups[dept].append(name)
print(dict(groups))  # {'研发': ['张三', '王五'], '产品': ['李四']}
```

`deque` 是两端都能 O(1) 插入删除的队列，`maxlen` 让它自动丢弃另一端的数据，天然适合“最近 N 条”。`namedtuple` 用字段名访问元组，适合返回多个值又不想定义类。

```python
from collections import deque, namedtuple
dq = deque(maxlen=3)
for i in range(5):
    dq.append(i)
print(dq, dq.popleft())  # deque([2, 3, 4], maxlen=3) 2
Point = namedtuple('Point', ['x', 'y'])
p = Point(1, 2)
print(p.x, p._replace(x=10))  # 1 Point(x=10, y=2)
```

`ChainMap` 按顺序在多个映射里查找，写入只落到第一个映射；`OrderedDict` 在普通字典已保序的今天，主要价值是 `move_to_end`、`popitem(last=False)` 和顺序敏感的相等比较。

```python
from collections import ChainMap, OrderedDict
config = ChainMap({'port': 9000}, {'host': 'localhost', 'port': 8000})
print(config['port'], config['host'])  # 9000 localhost
od = OrderedDict([('a', 1), ('b', 2)])
od.move_to_end('a')
print(list(od))  # ['b', 'a']
```

## 3. 高频应用场景

### 3.1 统计词频并取 Top N

`Counter` 直接接收单词列表，`most_common(n)` 内部用堆选前 n 个，比先排序整个字典更省。文本预处理通常还要配合正则或 `split` 去掉标点。

```python
import re
from collections import Counter
text = 'the quick brown fox jumps over the lazy dog the fox'
words = re.findall(r'[a-z]+', text.lower())
print(Counter(words).most_common(3))  # [('the', 3), ('fox', 2), ('quick', 1)]
```

取舍：`Counter` 需要把所有不同词装进内存；流式超大语料应使用分片计数或近似算法。

### 3.2 按字段分组记录

把订单按用户聚合，`defaultdict(list)` 比 `setdefault` 更短，也不会在循环里反复判断键是否存在。分组后的字典可以继续排序或序列化。

```python
from collections import defaultdict
orders = [{'id': 1, 'user': 'u1'}, {'id': 2, 'user': 'u2'}, {'id': 3, 'user': 'u1'}]
by_user = defaultdict(list)
for order in orders:
    by_user[order['user']].append(order['id'])
print(dict(by_user))  # {'u1': [1, 3], 'u2': [2]}
```

取舍：`defaultdict` 读缺失键会悄悄创建空列表；对外返回前转成普通 `dict`，或读取时用 `.get` 避免脏键。

### 3.3 滑动窗口与移动平均

固定长度的 `deque` 在追加时自动从另一头丢弃旧值，实现滑动窗口不需要手动切片。窗口大小固定时，每次只需处理进出的两个元素。

```python
from collections import deque
def moving_average(values, size):
    window = deque(maxlen=size)
    result = []
    for v in values:
        window.append(v)
        if len(window) == size:
            result.append(sum(window) / size)
    return result
print(moving_average([1, 2, 3, 4, 5], 3))  # [2.0, 3.0, 4.0]
```

取舍：这里每一步都 `sum(window)`，窗口很大时是 O(n·k)；可以额外维护运行和，把每步降到 O(1)。

## 4. 高频属性与函数

[width(31,22,47)]

| API                      | 用途              | 返回值与要点                           |
| :----------------------- | :---------------- | :------------------------------------- |
| `Counter(iterable)`      | 统计元素出现次数  | 缺失键返回 `0`；`update` 累加          |
| `Counter.most_common(n)` | 取出现最多的 n 个 | 返回 `[(元素, 次数)]`，省略 n 返回全部 |

[width(35,26,39)]

| API                          | 用途                 | 返回值与要点                     |
| :--------------------------- | :------------------- | :------------------------------- |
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

选型建议：先问“内置类型是否够用”，再按操作复杂度选容器；需要被继承定制时优先 `UserDict`/`UserList`，而不是直接继承 `dict`/`list`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么只是读取 `defaultdict`，键就出现了？

`defaultdict.__getitem__` 在键缺失时会先调用工厂函数、插入默认值再返回。用 `in` 判断、`.get()` 读取，或先转成普通 `dict`，都能避免意外创建键。

```python
from collections import defaultdict
d = defaultdict(list)
print('x' in d)  # False
print(d.get('x'))  # None，不插入
_ = d['x']
print('x' in d)  # True，读取创建了键
```

### 6.2 `Counter` 缺失键返回 0，为什么 `in` 却是 False？

`Counter` 重写了 `__missing__`，取值时返回 0，但不会把键写进字典，所以成员判断仍为 False。需要区分“次数为 0”和“从未出现”时，用 `in` 或 `c.get(key)`。

```python
from collections import Counter
c = Counter('ab')
print(c['z'], 'z' in c)  # 0 False
print(c.get('z'), c.get('z', -1))  # None -1
```

### 6.3 `deque` 能当列表用吗？

两端插入删除是 O(1)，但中间插入和按下标访问是 O(n)，因为它不是连续数组。需要频繁随机访问就用 `list`；需要线程安全的队列考虑 `queue.Queue`，`deque` 的 `append`/`popleft` 虽是原子操作，但组合操作仍需加锁。

```python
from collections import deque
dq = deque(range(5))
print(dq[2])       # 2，随机访问 O(n)
dq.rotate(1)       # 整体右移一位，O(n)
print(list(dq))    # [4, 0, 1, 2, 3]
```
