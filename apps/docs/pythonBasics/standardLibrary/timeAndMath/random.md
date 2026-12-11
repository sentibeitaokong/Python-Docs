---
outline: [2, 3]
---

# 随机数 (random)

`random` 提供伪随机数生成、随机抽样和洗牌：它由种子确定序列，适合模拟、游戏和数据划分，但**不适合密码学**。

> [!TIP] 相关阅读
> 列表、字典的索引与切片见 [列表](/pythonBasics/dataStructures/list) 和 [字典](/pythonBasics/dataStructures/dict)；加权抽样后的数值处理可配合 [数学函数](/pythonBasics/standardLibrary/timeAndMath/math)。

## 1. 模块概览

需要“**看起来无规律**”的数值时用 `random`：抽奖、洗牌、生成测试数据、蒙特卡洛模拟、划分训练集和测试集。它基于 Mersenne Twister 算法，速度快、分布好，但输出可被预测，绝不能用于密码、令牌或密钥。

[width(13,46,41)]

| 用途       | 代表 API                                 | 说明                                                 |
| :--------- | :--------------------------------------- | :--------------------------------------------------- |
| 均匀实数   | `random`、`uniform`                      | `random()` 是 `[0.0, 1.0)`；`uniform` 两端都可能取到 |
| 随机整数   | `randint`、`randrange`、`getrandbits`    | `randint` 含右端点，`randrange` 不含                 |
| 序列抽样   | `choice`、`choices`、`sample`、`shuffle` | 有无放回、是否加权要分清                             |
| 概率分布   | `gauss`、`normalvariate`                 | 正态分布；`gauss` 稍快但非线程安全                   |
| 可控与隔离 | `seed`、`Random`、`SystemRandom`         | 模块级函数共享全局状态；实例互不干扰                 |

> [!TIP]
> 模块级函数（`random.random()`、`random.randint()`）共用同一个全局生成器，任何一处调用都会推进它的状态。需要可复现又互不干扰时，创建独立的 `Random(seed)` 实例。真随机或安全场景用 `secrets` 模块或 `SystemRandom`，不要用 `random`。

## 2. 基础使用

### 2.1 固定种子与 `random`

固定种子后序列可复现；`random()` 返回左闭右开的浮点数：

```python
import random
# 固定种子后，每次运行都会得到同一串伪随机数
random.seed(42)
# random() 返回 [0.0, 1.0) 的浮点数
print(random.random())            # 0.6394267984578837
```

`seed()` 只影响后续序列；相同种子、相同调用顺序才得到相同结果。

### 2.2 整数区间：`randint` 与 `randrange`

`randint(a, b)` 是闭区间，`randrange(start, stop, step)` 是左闭右开；`randint(a, b)` 等价于 `randrange(a, b + 1)`，所以右端点包含在内：

```python
import random
# 用独立的 Random(42)，结果不受其他示例影响
rng = random.Random(42)
# randint(a, b) 是闭区间，两端都可能取到
print(rng.randint(1, 6))          # 6
# randrange(start, stop, step) 左闭右开，step 是步长
print(rng.randrange(0, 10, 2))    # 0，从 0、2、4、6、8 中选
```

### 2.3 浮点区间：`uniform`

`uniform(a, b)` 返回区间内的浮点数：

```python
import random
rng = random.Random(42)           # 独立生成器，结果可复现
# uniform(a, b) 返回区间内的浮点数
print(rng.uniform(1, 3))          # 2.2788535969157673
```

### 2.4 抽取单个元素：`choice`

`choice` 从序列中随机取一个元素：

```python
import random
items = ['a', 'b', 'c', 'd']
# Random(seed) 创建独立生成器，状态不与全局共享
rng = random.Random(7)
# choice 从序列中随机取一个元素
print(rng.choice(items))          # c
```

### 2.5 有放回与无放回：`choices`、`sample`

`choices` 有放回且可加权，`sample` 无放回：

```python
import random
items = ['a', 'b', 'c', 'd']
rng = random.Random(7)
# choices 有放回抽样；weights 是相对权重，k 是数量
print(rng.choices(items, weights=[4, 3, 2, 1], k=3))  # ['a', 'a', 'b']
# sample 无放回抽取 k 个，返回新列表
print(rng.sample(items, k=2))                         # ['a', 'c']
```

`choices` 允许 `k` 大于序列长度，因为元素可重复；`sample` 要求 `k <= len(序列)`，否则抛 `ValueError`。

### 2.6 原地洗牌：`shuffle`

`shuffle` 原地洗牌，返回 `None`，修改的是原列表：

```python
import random
items = ['a', 'b', 'c', 'd']
rng = random.Random(7)
# shuffle 原地打乱列表，返回值是 None
rng.shuffle(items)
# 原列表 items 已被修改
print(items)                      # ['d', 'b', 'a', 'c']
```

### 2.7 独立生成器：`Random`

用 `Random` 实例隔离状态，同一实例内调用顺序固定，结果可复现：

```python
import random
# Random(seed) 创建独立生成器，状态不与全局共享
rng = random.Random(2024)
# 同一实例内调用顺序固定，结果可复现
print(rng.randint(1, 100))        # 61
```

### 2.8 指定位数随机整数：`getrandbits`

`getrandbits(k)` 返回 `k` 位无符号整数：

```python
import random
# 独立实例的初始状态只由种子决定
rng = random.Random(1)
# getrandbits(8) 返回 8 位无符号整数，范围 0..255
print(rng.getrandbits(8))         # 34，0..255
```

它适合生成 ID 或做位运算；但仍然不是密码学安全的。

### 2.9 正态分布：`gauss`

`gauss(mu, sigma)` 生成正态分布样本：

```python
import random
# 独立实例的初始状态只由种子决定
rng = random.Random(1)
# gauss(mu, sigma) 生成正态分布样本，round 保留 3 位
print(round(rng.gauss(0, 1), 3))  # 1.288
```

## 3. 高频应用场景

### 3.1 可复现的训练集/测试集划分

固定种子，保证每次运行得到同一划分：

```python
import random
rows = list(range(10))
# 固定种子，保证每次运行得到同一划分
rng = random.Random(2024)
# 无放回抽 3 个当测试集，转成 set 便于判断成员
test = set(rng.sample(rows, 3))
# 列表推导：筛选出不在测试集里的元素
train = [x for x in rows if x not in test]
# sorted 排序后便于对照输出
print(sorted(test), train)  # [2, 4, 7] [0, 1, 3, 5, 6, 8, 9]
```

`seed` 只能保证同版本、同调用顺序下复现；生产划分应把种子写进配置并记录版本。

### 3.2 按权重模拟抽样

`choices` 的 `weights` 不必归一化，内部会按比例处理：

```python
import random
# 独立生成器让结果可复现
rng = random.Random(3)
# 用字典累计每个元素出现的次数
counts = {}
# _ 表示不关心循环变量，只重复 1000 次
for _ in range(1000):
    # choices 返回列表，[0] 取第一个；权重按 3:1 分配
    item = rng.choices(['a', 'b'], weights=[3, 1])[0]
    # dict.get(key, 默认值) 在键不存在时返回 0
    counts[item] = counts.get(item, 0) + 1
print(counts)  # 大约 {'a': 750, 'b': 250}
```

权重抽样适合模拟和推荐冷启动；需要严格配额时，用无放回的 `sample` 或按权重分配名额。

### 3.3 抽奖不重复

中奖名单不能重复，用 `sample`；如果允许重复中奖，用 `choices`：

```python
import random
people = ['金', '木', '水', '火', '土']
# 固定种子便于复现
rng = random.Random(42)
# sample 无放回，两个中奖者不会重复
print(rng.sample(people, 2))                 # ['金', '土']
# choices 有放回，可能出现重复中奖
print(rng.choices(people, k=2))              # 可重复
```

`sample` 适合抽奖、分组、随机座位；`choices` 适合独立重复试验。

## 4. 高频属性与函数

[width(30,24,46)]

| API                                      | 返回/参数             | 常见坑                                                                           |
| :--------------------------------------- | :-------------------- | :------------------------------------------------------------------------------- |
| `random()`                               | `[0.0, 1.0)` 的浮点数 | 不是 `[0, 1]`，理论上取不到 1.0                                                  |
| `uniform(a, b)`                          | 区间内浮点数          | 端点是否取到依赖浮点舍入，别依赖                                                 |
| `randint(a, b)`                          | 闭区间整数            | 含 `b`；若 `a > b` 会抛 `ValueError`                                             |
| `randrange(start, stop, step)`           | 左闭右开整数          | 不含 `stop`；`step` 不能为 0                                                     |
| `choice(seq)`                            | 一个元素              | 空序列抛 `IndexError`；只支持可索引序列                                          |
| `choices(population, weights=None, k=1)` | 长度为 `k` 的列表     | 有放回；`weights` 长度必须与总体一致                                             |
| `sample(population, k)`                  | 长度为 `k` 的列表     | 无放回；`k` 超长抛 `ValueError`                                                  |
| `shuffle(x)`                             | 返回 `None`           | 原地修改；需要保留原序先用 `list.copy()`                                         |
| `seed(a=None)`                           | 无                    | 影响全局生成器；不传时用系统熵源                                                 |
| `getrandbits(k)`                         | `k` 位无符号整数      | 非密码学安全；`k` 必须是非负整数（`k=0` 返回 `0`）                               |
| `gauss(mu, sigma)`                       | 正态分布浮点数        | `sigma` 为 0 时返回 `mu`；非线程安全，多线程共享实例请加锁或改用 `normalvariate` |
| `Random(seed)`                           | 独立生成器实例        | 实例方法同名；不要与模块级函数混用                                               |
| `SystemRandom()`                         | 使用系统熵源的实例    | 不可复现；仍建议密码场景直接用 `secrets`                                         |

## 5. 总结

- 可复现实验用 `Random(seed)` 实例，不要依赖全局 `seed()` 的隐式状态。
- `randint` 含右端点，`randrange` 不含；`sample` 无放回，`choices` 有放回。
- `shuffle` 原地修改并返回 `None`，需要保留原数据时先复制。
- 权重抽样用 `choices(weights=...)`，权重无需手动归一化。
- 密码、令牌、验证码一律用 `secrets`，`random` 的输出可被预测。

> [!TIP] 选型建议
> 可复现的模拟和抽样用 `random`；令牌、密码、验证码等安全敏感场景一律用 `secrets`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 固定了 `seed`，为什么结果还是和教程不同？

教程可能用了不同的 Python 版本、不同的调用顺序，或中途有其他代码消耗了全局生成器。可复现逻辑应封装成独立实例：

```python
import random
# 用独立实例封装状态，不受其他代码影响
rng = random.Random(2024)
print(rng.randint(1, 100))  # 61
# 不要写成 random.seed(2024) 后依赖全局状态
```

### 6.2 `randint(1, 6)` 和 `randrange(1, 6)` 有什么区别？

`randint`是闭区间,包含右端点;`randrange`是左闭右开,不包含右端点。掷骰子要 1 到 6 用`randint(1, 6)`：

```python
import random
# 同一实例如按相同顺序调用，结果一致
rng = random.Random(1)
# 闭区间 [1, 6]，6 可能被取到
print(rng.randint(1, 6))    # 可能取到 6
# 左闭右开 [1, 6)，最大只到 5
print(rng.randrange(1, 6))  # 只到 5
```

### 6.3 为什么不能用 `random` 生成密码或令牌？

Mersenne Twister 不是密码学安全的，攻击者拿到足够输出后可推断内部状态。密码、会话令牌、验证码用 `secrets`：

```python
import secrets
# secrets 使用操作系统熵源，适合生成令牌
token = secrets.token_urlsafe(16)
# token_urlsafe 返回 URL 安全字符串，长度不少于 16
print(len(token) >= 16)  # True
```
