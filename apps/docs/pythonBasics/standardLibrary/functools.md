---
outline: [2, 3]
---

# 高阶函数工具 (functools)

`functools` 把“函数也是对象”落到实处：包装函数时保留元信息、缓存计算结果、固化部分参数、按类型分派，以及用 `reduce` 把序列折叠成一个值。

> [!TIP] 相关阅读
> 装饰器的完整写法见 [装饰器](/pythonBasics/functions/decorators)；`wraps` 背后依赖闭包，见 [闭包](/pythonBasics/functions/closures)；缓存键必须可哈希，相关规则见 [字典](/pythonBasics/dataStructures/dict)。

## 1. 模块概览

手写装饰器容易丢 `__name__`、`__doc__` 和签名；相同参数反复计算既慢又占内存；有些函数需要“预设一个参数”后再传递。`functools` 把这些通用模式收进标准库，避免每个项目各写一套。

[width(11,55,34)]

| 类别       | 代表 API                                         | 适用场景                     |
| :--------- | :----------------------------------------------- | :--------------------------- |
| 包装       | `wraps`、`update_wrapper`                        | 装饰器保留元信息与签名       |
| 缓存       | `lru_cache`、`cache`、`cached_property`          | 纯函数结果复用、实例惰性计算 |
| 组合       | `partial`、`partialmethod`、`reduce`             | 固化参数、把序列归约为单值   |
| 分派与排序 | `singledispatch`、`total_ordering`、`cmp_to_key` | 按类型选实现、补齐比较方法   |

它的定位是“**函数式小工具**”，不负责并发、序列化或类型检查。纯函数、参数可哈希、结果值得复用时才适合缓存；有副作用或依赖外部状态的函数不要缓存。浮点向量运算交给 NumPy，`reduce` 也不是所有循环的替代品。

## 2. 基础使用

按需导入即可，避免反复写 `functools.` 前缀。

**第一组：用 `wraps` 保留元信息。** 不加 `wraps` 时，被装饰函数的 `__name__` 会变成 `wrapper`，日志和调试信息全部失真：

```python
from functools import wraps
def trace(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        print(f'调用 {func.__name__}')
        return func(*args, **kwargs)
    return wrapper
@trace
def add(a, b):
    return a + b
print(add(1, 2), add.__name__)  # 3 add
```

`wraps` 复制 `__module__`、`__name__`、`__qualname__`、`__doc__` 和 `__dict__`，并设置 `__wrapped__`，所以 `inspect.signature(add)` 能顺着它找到原签名。

**第二组：`lru_cache` 缓存纯函数结果。** 递归斐波那契不加缓存是指数级，加缓存后每个 `n` 只算一次：

```python
from functools import lru_cache
@lru_cache(maxsize=128)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(30))              # 832040
print(fib.cache_info())     # hits 等命中统计
```

`maxsize` 控制最多保留多少组参数，超出后按 LRU 淘汰；`maxsize=None` 表示不限大小，`cache` 就是它的等价写法。缓存键由参数取值组成，因此参数必须可哈希。`partial` 则返回一个预设了部分参数的新可调用对象，关键字参数可被调用时覆盖；`reduce` 把二元函数依次作用到累积值和下一个元素上，省略初始值时会拿第一个元素当初始值，空序列因此直接抛 `TypeError`。

## 3. 高频应用场景

**场景一：缓存带规范化参数的查询。** 把影响结果的参数统一成可哈希的元组，再交给 `lru_cache`：

```python
from functools import lru_cache
@lru_cache(maxsize=256)
def search(keyword, page):
    return (keyword, page)

print(search('python', 1) is search('python', 1))  # True
```

取舍：只缓存幂等查询；数据更新后必须 `search.cache_clear()`，否则会返回旧结果。

**场景二：`singledispatch` 按类型分派。** 比一长串 `isinstance` 清晰，注册新类型时不用改动原函数：

```python
from functools import singledispatch
@singledispatch
def render(value):
    return f'对象: {value!r}'

@render.register
def _(value: int):
    return f'整数: {value}'

print(render(42), render('x'))  # 整数: 42 对象: 'x'
```

取舍：分派只看第一个参数的类型，子类会匹配最近的注册项；复杂规则仍应写显式分支。

**场景三：`total_ordering` 补齐比较方法。** 只实现 `__eq__` 和 `__lt__`，其余比较由装饰器生成：

```python
from functools import total_ordering

@total_ordering
class Version:
    def __init__(self, major, minor):
        self.major, self.minor = major, minor
    def __eq__(self, other):
        return (self.major, self.minor) == (other.major, other.minor)
    def __lt__(self, other):
        return (self.major, self.minor) < (other.major, other.minor)
print(Version(1, 2) <= Version(1, 2))  # True
```

取舍：生成的方法性能略低于手写，且要求 `__eq__` 与 `__lt__` 语义一致；大对象的热路径比较可以手写全部方法。

## 4. 高频属性与函数

[width(25,26,49)]

| API                                   | 用途                               | 要点与常见坑                                       |
| :------------------------------------ | :--------------------------------- | :------------------------------------------------- |
| `wraps(func)`                         | 装饰器复制元信息                   | 必须紧贴内层函数；不复制签名，只设置 `__wrapped__` |
| `lru_cache(maxsize=128, typed=False)` | 有上限的结果缓存                   | 参数必须可哈希；`typed=True` 区分 `1` 与 `1.0`     |
| `cache`                               | 无上限缓存                         | 等价 `lru_cache(None)`；长期运行会持续增长         |
| `cached_property`                     | 实例属性惰性求值并缓存             | 依赖 `__dict__`，`__slots__` 类会报 `TypeError`    |
| `partial(func, *args, **kwargs)`      | 固化部分参数                       | 返回新对象；关键字可被调用时覆盖                   |
| `partialmethod(func, *args)`          | 在类里固化方法参数                 | 描述符协议生效，必须放在类属性位置                 |
| `reduce(func, iterable, initial)`     | 把序列归约为单值                   | 空序列且无初始值抛 `TypeError`                     |
| `singledispatch`                      | 按第一个参数类型分派               | 用 `@func.register` 注册；无匹配时走基函数         |
| `total_ordering`                      | 由 `__eq__`、`__lt__` 生成其余比较 | 必须实现这两个之一；语义不一致会排错序             |
| `cmp_to_key(func)`                    | 把旧式比较函数转成 key             | 仅用于兼容旧代码，新代码优先写 key                 |

## 5. 总结

- 装饰器一律加 `@wraps`，否则元信息和签名都会丢。
- 缓存只用于纯函数，参数必须可哈希，并关注 `maxsize` 与内存增长。
- `cache` 无上限，长期运行优先 `lru_cache(maxsize=...)`；`partial` 固化配置，`reduce` 只做简单归约。
- 选型顺序：先判断是否需要缓存或分派，再选具体工具，不要为了“函数式”而函数式。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么缓存函数传入列表会报 `unhashable type`？

缓存内部用参数组成字典键，列表、字典、集合都不可哈希。改为元组、字符串或冻结后的数据结构：

```python
from functools import cache
@cache
def total(items):
    return sum(items)

print(total((1, 2, 3)))  # 6
# total([1, 2, 3])  -> TypeError: unhashable type: 'list'
```

### 6.2 `cache` 会让内存无限增长吗？

会。`cache` 等价于 `lru_cache(maxsize=None)`，每个不同的参数组合都会留下一条记录。参数来自用户输入时要设置 `maxsize`：

```python
from functools import lru_cache
@lru_cache(maxsize=2)
def lookup(key):
    return key

[lookup(i) for i in range(4)]
print(lookup.cache_info())  # maxsize=2, currsize=2
```

### 6.3 `cached_property` 为什么在 `__slots__` 类里失败？

它把结果写进实例的 `__dict__`，而 `__slots__` 类默认没有 `__dict__`。去掉 `__slots__`，或改用自定义描述符缓存：

```python
from functools import cached_property
class Broken:
    __slots__ = ('value',)
    @cached_property
    def doubled(self):
        return 1

# Broken().doubled  -> TypeError: No '__dict__' attribute ...
```
