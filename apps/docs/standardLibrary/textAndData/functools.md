---
outline: [2, 3]
---

# 高阶函数工具 (functools)

`functools` 把“**函数也是对象**”落到实处：包装函数时保留元信息、缓存计算结果、固化部分参数、按类型分派，以及用 `reduce` 把序列折叠成一个值。

> [!TIP] 相关阅读
> 装饰器的完整写法见 [装饰器](/pythonBasics/functions/decorators)；`wraps` 背后依赖闭包，见 [闭包](/pythonBasics/functions/closures)；缓存键必须可哈希，相关规则见 [字典](/pythonBasics/dataStructures/dict)。

## 1. 模块概览

手写装饰器容易丢 `__name__`、`__doc__` 和签名；相同参数反复计算既慢又占内存；有些函数需要“**预设一个参数**”后再传递。`functools` 把这些通用模式收进标准库，避免每个项目各写一套。

[width(11,55,34)]

| 类别       | 代表 API                                         | 适用场景                     |
| :--------- | :----------------------------------------------- | :--------------------------- |
| 包装       | `wraps`、`update_wrapper`                        | 装饰器保留元信息与签名       |
| 缓存       | `lru_cache`、`cache`、`cached_property`          | 纯函数结果复用、实例惰性计算 |
| 组合       | `partial`、`partialmethod`、`reduce`             | 固化参数、把序列归约为单值   |
| 分派与排序 | `singledispatch`、`total_ordering`、`cmp_to_key` | 按类型选实现、补齐比较方法   |

## 2. 基础使用

### 2.1 用 `wraps` 保留元信息

不加 `wraps` 时，被装饰函数的 `__name__` 会变成 `wrapper`，日志和调试信息全部失真：

```python
from functools import wraps
def trace(func):
    # @wraps(func) 把原函数的元信息复制到 wrapper 上
    @wraps(func)
    def wrapper(*args, **kwargs):  # *args/**kwargs 原样转发任意参数
        print(f'调用 {func.__name__}')  # f-string 嵌入表达式
        return func(*args, **kwargs)  # 解包后再调用原函数
    return wrapper
@trace  # 等价于 add = trace(add)，把 add 包进装饰器
def add(a, b):
    return a + b
print(add(1, 2), add.__name__)  # 先打印 调用 add，再打印 3 add
```

`wraps` 复制 `__module__`、`__name__`、`__qualname__`、`__doc__` 和 `__dict__`，并设置 `__wrapped__`，所以 `inspect.signature(add)` 能顺着它找到原签名。

### 2.2 `lru_cache` 缓存纯函数结果

递归斐波那契不加缓存是指数级，加缓存后每个 `n` 只算一次：

```python
from functools import lru_cache
# maxsize 是最多缓存的参数组合数，超出后按最近最少使用淘汰
@lru_cache(maxsize=128)
def fib(n):
    # 递归求斐波那契，结果会被缓存，每个 n 只算一次
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(30))              # 832040
print(fib.cache_info())     # CacheInfo(hits=28, misses=31, ...)
```

`maxsize` 控制最多保留多少组参数，超出后按 LRU 淘汰；`maxsize=None` 表示不限大小，`cache` 就是它的等价写法。缓存键由参数取值组成，因此参数必须可哈希。

### 2.3 用 `partial` 固化部分参数

需要把多参数函数改造成“**预设好部分参数**”的新函数时，可以用 `partial` 提前绑定位置参数或关键字参数：

```python
from functools import partial

def power(base, exponent=2):
    return base ** exponent

# 固化关键字参数，生成一个专门求立方的函数
cube = partial(power, exponent=3)
# 固化内置函数 int 的 base 参数，用来解析二进制字符串
parse_bin = partial(int, base=2)

print(cube(2))              # 8
# 调用时传入同名关键字参数，会覆盖 partial 预设的值
print(cube(2, exponent=4))  # 16
print(parse_bin('1010'))    # 10
```

`partial` 返回一个新的可调用对象，通过 `.func`、`.args` 和 `.keywords` 可以查看原函数与已固化的参数。预设的位置参数会拼在调用时传入参数的最前面，预设的关键字参数则可在调用时被同名参数覆盖。

### 2.4 用 `partialmethod` 在类里固化方法参数

在类定义里复用已有方法、固化部分参数生成快捷方法时，不能直接用 `partial`，而要使用 `partialmethod`：

```python
from functools import partialmethod

class HttpClient:
    def request(self, method, path, timeout=5):
        return f'{method} {path} (timeout={timeout})'

    # partialmethod 实现了描述符协议，通过实例调用时会自动绑定 self，再传入固化参数
    get = partialmethod(request, 'GET')
    post = partialmethod(request, 'POST', timeout=10)

client = HttpClient()
print(client.get('/users'))                # GET /users (timeout=5)
# 调用时传入同名关键字参数，同样可以覆盖预设值
print(client.post('/orders', timeout=30))  # POST /orders (timeout=30)
```

普通 `partial` 不是描述符，放在类里访问时不会自动把实例绑定为 `self`，调用时会参数错位并报 `TypeError`。`partialmethod` 通过描述符协议正确绑定 `self`，必须定义在类属性位置，不能像 `partial` 那样当作普通函数直接调用。

### 2.5 用 `reduce` 把序列归约为单值

`reduce` 把二元函数从左到右依次作用到累积值和下一个元素上，把整个序列折叠成一个结果：

```python
from functools import reduce

nums = [2, 3, 4]
# 依次计算 ((2 * 3) * 4)，acc 为当前累积值，x 为下一个元素
product = reduce(lambda acc, x: acc * x, nums)
# 传入初始值 1，空序列时不会报错而是直接返回初始值
empty_product = reduce(lambda acc, x: acc * x, [], 1)

print(product)        # 24
print(empty_product)  # 1
```

省略第三个参数（初始值）时，`reduce` 会把第一个元素当作初始累积值；如果此时序列为空，会直接抛出 `TypeError`。传入初始值既能指定累积起点，也能安全处理空序列。简单的求和或极值优先用内置的 `sum`、`min`、`max`，`reduce` 更适合自定义的累积逻辑。

### 2.6 用 `cached_property` 惰性缓存实例属性

当某个实例属性的计算成本较高、且在对象生命周期内结果不会频繁变化时，可以用 `cached_property`（Python 3.8+）把方法变成“**首次访问才计算、随后直接缓存**”的属性：

```python
from functools import cached_property

class DataSet:
    def __init__(self, numbers):
        self.numbers = numbers

    # 首次读取 stats 时才执行计算，并把结果写进实例的 __dict__
    @cached_property
    def stats(self):
        print('开始计算统计信息')
        return {'count': len(self.numbers), 'total': sum(self.numbers)}

ds = DataSet([10, 20, 30])
print(ds.stats)  # 先打印 开始计算统计信息，再输出统计字典
print(ds.stats)  # 第二次直接命中实例属性缓存，不再打印提示
del ds.stats     # 删除属性即可清空缓存，下次访问会重新计算
```

与 `@property` 每次访问都重新执行不同，`cached_property` 在首次求值后会直接把结果存为同名的实例属性；它依赖实例的 `__dict__`，因此不能直接用在未包含 `__dict__` 的 `__slots__` 类上。

### 2.7 用 `cmp_to_key` 把比较函数转为排序键

Python 3 的 `sorted()` 和 `list.sort()` 只接受单参数的 `key` 函数。遇到旧代码迁移，或排序规则必须“**两两比较**”才能决定先后时，可以用 `cmp_to_key` 把二元比较函数包装成 `key`：

```python
from functools import cmp_to_key

def compare_concat(a, b):
    # 返回负数表示 a 排在 b 前面，正数表示 a 在后面，0 表示相等
    if a + b > b + a:
        return -1
    if a + b < b + a:
        return 1
    return 0

nums = ['3', '30', '34', '5', '9']
# 把两两比较规则转为 key，拼出字典序最大的组合结果
ordered = sorted(nums, key=cmp_to_key(compare_concat))
print(''.join(ordered))  # 9534330
```

比较函数 `cmp(a, b)` 必须遵循“**小于返回负数、等于返回 0、大于返回正数**”的约定。常规排序优先直接写 `key` 函数（每个元素只算一次，性能更高），只有在规则无法拆成单元素映射或兼容旧式比较函数时再使用 `cmp_to_key`。

## 3. 高频应用场景

### 3.1 缓存带规范化参数的查询

把影响结果的参数统一成可哈希的元组，再交给 `lru_cache`：

```python
from functools import lru_cache
@lru_cache(maxsize=256)
def search(keyword, page):
    # 用来演示参数组合，返回值本身不重要
    return (keyword, page)

# 相同参数第二次调用直接命中缓存，返回同一个对象
print(search('python', 1) is search('python', 1))  # True
```

只缓存幂等查询；数据更新后必须 `search.cache_clear()`，否则会返回旧结果。

### 3.2 `singledispatch` 按类型分派

比一长串 `isinstance` 清晰，注册新类型时不用改动原函数：

```python
from functools import singledispatch
# @singledispatch 标记基函数，作为没有匹配类型时的默认实现
@singledispatch
def render(value):
    return f'对象: {value!r}'   # !r 用 repr 显示，字符串带引号

@render.register   # 按参数注解的类型注册专用实现
def _(value: int):
    return f'整数: {value}'

# 调用时按第一个参数的实际类型自动选择实现
print(render(42), render('x'))  # 整数: 42 对象: 'x'
```

分派只看第一个参数的类型，子类会匹配最近的注册项；复杂规则仍应写显式分支。

### 3.3 `total_ordering` 补齐比较方法

只实现 `__eq__` 和 `__lt__`，其余比较由装饰器生成：

```python
from functools import total_ordering

@total_ordering  # 只实现 __eq__ 和 __lt__，其余比较自动生成
class Version:
    def __init__(self, major, minor):
        self.major, self.minor = major, minor   # 同时赋两个属性
    def __eq__(self, other):   # == 比较：比较元组
        return (self.major, self.minor) == (other.major, other.minor)
    def __lt__(self, other):   # < 比较：元组按字典序比较
        return (self.major, self.minor) < (other.major, other.minor)
# <= 由 __lt__ 与 __eq__ 组合推导出来
print(Version(1, 2) <= Version(1, 2))  # True
```

生成的方法性能略低于手写，且要求`__eq__`与`__lt__`语义一致；大对象的热路径比较可以手写全部方法。

## 4. 高频属性与函数

[width(25,27,48)]

| API                                   | 用途                                   | 返回值与常见坑                                                                                   |
| :------------------------------------ | :------------------------------------- | :----------------------------------------------------------------------------------------------- |
| `wraps(func)`                         | 装饰器复制元信息                       | 必须紧贴内层函数；不复制签名，只设置 `__wrapped__`                                               |
| `lru_cache(maxsize=128, typed=False)` | 有上限的结果缓存                       | 参数必须可哈希；`typed=True` 区分 `1` 与 `1.0`                                                   |
| `cache`                               | 无上限缓存                             | 等价 `lru_cache(None)`；长期运行会持续增长                                                       |
| `cached_property`                     | 实例属性惰性求值并缓存                 | 依赖 `__dict__`，`__slots__` 类会报 `TypeError`；可 `del` 清缓存                                 |
| `partial(func, *args, **kwargs)`      | 固化部分参数                           | 返回新对象；关键字可被调用时覆盖                                                                 |
| `partialmethod(func, *args)`          | 在类里固化方法参数                     | 描述符协议生效，必须放在类属性位置                                                               |
| `reduce(func, iterable, initial)`     | 把序列归约为单值                       | 空序列且无初始值抛 `TypeError`                                                                   |
| `singledispatch`                      | 按第一个参数类型分派                   | 用 `@func.register` 注册；无匹配时走基函数                                                       |
| `total_ordering`                      | 由 `__eq__` 和一个排序方法生成其余比较 | 必须至少实现 `__lt__`/`__le__`/`__gt__`/`__ge__` 之一（并建议实现 `__eq__`）；语义不一致会排错序 |
| `cmp_to_key(func)`                    | 把二元比较函数转成 key                 | `func` 需返回负/零/正数；用于旧代码兼容或必须两两比较的场景                                      |

## 5. 总结

- 装饰器一律加 `@wraps`，否则元信息和签名都会丢。
- 缓存只用于纯函数，参数必须可哈希，并关注 `maxsize` 与内存增长。
- `cache` 无上限，长期运行优先 `lru_cache(maxsize=...)`;`partial`固化配置，`reduce`只做简单归约。
- 选型顺序：先判断是否需要缓存或分派，再选具体工具，不要为了“**函数式**”而函数式。

> [!TIP] 选型建议
> 装饰器一律加 `wraps`；纯函数复用结果用缓存；参数固化用 `partial`；类型分派用 `singledispatch`，简单需求别硬套函数式工具。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么缓存函数传入列表会报 `unhashable type`？

缓存内部用参数组成字典键，列表、字典、集合都不可哈希。改为元组、字符串或冻结后的数据结构：

```python
from functools import cache
# @cache 等价 lru_cache(maxsize=None)，无上限地缓存结果
@cache
def total(items):
    # 参数会当作缓存键，因此 items 必须可哈希（元组可以，列表不行）
    return sum(items)

print(total((1, 2, 3)))  # 6
# total([1, 2, 3])  -> TypeError: unhashable type: 'list'
```

### 6.2 `cache` 会让内存无限增长吗？

会。`cache` 等价于 `lru_cache(maxsize=None)`，每个不同的参数组合都会留下一条记录。参数来自用户输入时要设置 `maxsize`：

```python
from functools import lru_cache
@lru_cache(maxsize=2)   # 只保留最近使用的 2 条结果
def lookup(key):
    return key

# 列表推导式依次调用 4 个不同参数，超出上限的旧记录被淘汰
[lookup(i) for i in range(4)]
print(lookup.cache_info())  # maxsize=2, currsize=2
```

### 6.3 `cached_property` 为什么在 `__slots__` 类里失败？

它把结果写进实例的 `__dict__`，而 `__slots__` 类默认没有 `__dict__`。去掉 `__slots__`，或改用自定义描述符缓存：

```python
from functools import cached_property
class Broken:
    __slots__ = ('value',)   # __slots__ 类没有 __dict__
    # cached_property 把首次结果写进 __dict__，因此这里会失败
    @cached_property
    def doubled(self):
        return 1

# Broken().doubled  -> TypeError: No '__dict__' attribute ...
```
