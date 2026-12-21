---
outline: [2, 3]
---

# 复制对象 (copy)

`copy` 提供浅复制和深复制。赋值只是给同一个对象再起一个名字；浅复制新建外层容器但共享内部元素；深复制递归复制所有层级。

> [!TIP] 相关阅读
> 可变与不可变类型见 [数据类型](/pythonBasics/basic/dataTypes)；列表的常见操作见 [列表](/pythonBasics/dataStructures/list)；字典的复制与合并见 [字典](/pythonBasics/dataStructures/dict)。

## 1. 模块概览

`b = a` 不会复制对象，只增加一个引用;`a.copy()`或`copy.copy(a)`只复制最外层；`copy.deepcopy(a)` 递归复制所有嵌套对象。

[width(29,18,53)]

| 方式                   | 复制的层级   | 结果                                |
| :--------------------- | :----------- | :---------------------------------- |
| `b = a`                | 不复制       | `a`、`b` 是同一个对象。             |
| `b = a.copy()`         | 外层容器     | 内层可变元素仍共享。                |
| `b = copy.copy(a)`     | 外层容器     | 与 `.copy()` 相同，适用于任意对象。 |
| `b = copy.deepcopy(a)` | 所有嵌套层级 | 内层对象也是独立副本，开销更大。    |

## 2. 基础使用

### 2.1 赋值：同一个对象

```python
a = [[1, 2], [3, 4]]
# 赋值只给同一个对象再起一个名字，不会复制
b = a
# is 判断两个名字是否指向同一个对象
print(b is a)     # True，同一个对象
# 通过 b 改内层列表，a 看到的是同一份数据
b[0].append(9)
print(a)          # [[1, 2, 9], [3, 4]]
```

赋值不复制对象，`b` 和 `a` 指向同一块数据，通过任一名字修改都会反映到另一处。

### 2.2 浅复制：只复制外层

```python
import copy

a = [[1, 2], [3, 4]]
# copy.copy 只新建外层列表，内层元素仍共享
c = copy.copy(a)
# 改共享的内层列表，a 也会跟着变
c[0].append(9)

print(a)          # [[1, 2, 9], [3, 4]]
print(c is a)     # False，外层是新的
print(c[0] is a[0])  # True，内层仍共享
```

浅复制只新建外层列表，元素还是原来那些对象。所以改 `c[0]` 会同时影响 `a`；换掉 `c[0]` 本身则不会。

### 2.3 深复制

```python
import copy

a = [[1, 2], [3, 4]]
# deepcopy 递归复制每一层，副本与原对象完全独立
b = copy.deepcopy(a)
# 修改副本的内层列表，原对象不会受影响
b[0].append(9)

print(a)          # [[1, 2], [3, 4]]
print(b)          # [[1, 2, 9], [3, 4]]
# 内层对象也不再是同一个，所以 is 为 False
print(b[0] is a[0])  # False
```

`deepcopy` 递归复制每一层，副本和原对象完全独立。代价是内存和 CPU 开销更大，嵌套很深或有循环引用时尤其明显。

### 2.4 字典的复制

```python
import copy

base = {'host': '127.0.0.1', 'opts': {'debug': False}}
# 用原字典构造新字典，同样是浅复制
shallow = dict(base)
# deepcopy 会把嵌套的 opts 字典也复制一份
deep = copy.deepcopy(base)

# 修改浅副本共享的内层字典，原对象跟着变
shallow['opts']['debug'] = True
print(base)       # opts 里的 debug 已变成 True
print(deep)       # 不受影响
```

`dict(base)` 和 `base.copy()` 都是浅复制；嵌套字典、列表仍在共享。需要完全独立时用 `deepcopy`。

## 3. 高频应用场景

### 3.1 配置模板

```python
import copy
from dataclasses import dataclass

# @dataclass 自动生成 __init__、__repr__ 等方法
@dataclass
class Config:
    # 字段后的 : 是类型注解，= 给出默认值
    host: str = '127.0.0.1'
    # dict | None 表示可以是字典或 None
    options: dict | None = None

base = Config(options={'debug': False})
# 深复制整个配置，options 字典也被复制
dev = copy.deepcopy(base)
# 只改副本的嵌套字典，原配置保持不变
dev.options['debug'] = True
print(base.options)    # {'debug': False}
print(dev.options)     # {'debug': True}
```

配置嵌套不深时 `deepcopy` 最省心；特别大的配置对象可以考虑只复制需要修改的分支。

### 3.2 函数参数默认值

```python
def append_item(item, bucket=None):
    # 用 None 占位，避免可变默认值只在定义时创建一次
    if bucket is None:
        # 每次调用到这里都新建一个空列表
        bucket = []
    bucket.append(item)
    return bucket

print(append_item(1))    # [1]
print(append_item(2))    # [2]，不会共享
```

可变默认值只在函数定义时创建一次，所有调用共享；用 `None` 占位并在函数内部新建，是更稳妥的写法。

### 3.3 自定义浅复制：`__copy__()`

```python
import copy

class Document:
    def __init__(self, title, tags, cache=None):
        self.title = title
        self.tags = tags
        self.cache = cache if cache is not None else {}

    # copy.copy(obj) 会优先调用类的 __copy__ 方法，覆盖默认浅复制逻辑
    def __copy__(self):
        # 保留对 tags 的共享引用，但按自定义逻辑重置临时缓存
        return Document(self.title, self.tags)

doc = Document('指南', ['python'], cache={'rendered': True})
# 触发自定义 __copy__，得到新的 Document 实例
shallow = copy.copy(doc)

print(shallow is doc)            # False，外层是新实例
print(shallow.tags is doc.tags)  # True，内层列表仍共享
print(shallow.cache)             # {}，临时缓存已重置
```

类实现 `__copy__()` 后，`copy.copy(obj)` 会调用它覆盖默认逻辑，常用于在浅复制时重置缓存、连接或句柄等不应复用的状态。

### 3.4 自定义深复制：`__deepcopy__(memo)`

```python
import copy

class Node:
    def __init__(self, name, children=None):
        self.name = name
        self.children = children if children is not None else []

    # copy.deepcopy(obj) 会调用 __deepcopy__，并传入记录已复制对象的 memo 字典
    def __deepcopy__(self, memo):
        # 已复制过的对象直接从 memo 取回，避免重复复制
        if id(self) in memo:
            return memo[id(self)]
        # 先创建空壳实例并登记到 memo，再递归复制属性，防止循环引用死循环
        cls = self.__class__
        result = cls.__new__(cls)
        memo[id(self)] = result
        # 递归调用 copy.deepcopy 时必须透传同一个 memo
        result.name = copy.deepcopy(self.name, memo)
        result.children = copy.deepcopy(self.children, memo)
        return result

root = Node('root')
# 构造自引用循环，验证 memo 能阻止无限递归
root.children.append(root)

cloned = copy.deepcopy(root)
print(cloned is root)                # False，副本是独立的新对象
print(cloned.children[0] is cloned)  # True，循环引用指向新副本自身
print(cloned.name)                   # root
```

自定义 `__deepcopy__(memo)` 时，必须先把新对象以 `id(self)` 为键登记到 `memo`，再把 `memo` 透传给内部属性的 `copy.deepcopy(..., memo)`，否则遇到循环引用会触发递归溢出。

## 4. 高频属性与函数

[width(30,22,48)]

| API                       | 用途             | 返回值与常见坑                     |
| :------------------------ | :--------------- | :--------------------------------- |
| `copy.copy(obj)`          | 浅复制           | 只复制最外层，内层仍共享。         |
| `copy.deepcopy(obj)`      | 深复制           | 递归复制所有层级，支持循环引用。   |
| `obj.copy()`              | 容器自带的浅复制 | 列表、字典、集合都有。             |
| `dict(obj)` / `list(obj)` | 构造新容器       | 同样是浅复制。                     |
| `__copy__()`              | 自定义浅复制行为 | 类可以实现这个方法覆盖默认逻辑。   |
| `__deepcopy__(memo)`      | 自定义深复制行为 | 需要把结果登记到 `memo` 防止循环。 |

## 5. 总结

- 赋值不复制对象，只是多一个引用。
- 浅复制新建外层容器，内层可变元素仍共享。
- 深复制递归复制所有层级，副本完全独立，开销更大。
- 不可变对象和只读数据通常不需要复制。

> [!TIP] 选型建议
> 只读不可变数据直接赋值；外层可变、内层只读用浅复制；嵌套可变结构需要完全独立时用 `deepcopy`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `b = a` 之后改 `b` 会影响 `a`？

赋值只是把同一个对象的引用再绑定一次，`a` 和 `b` 指向同一块内存。要独立修改，必须显式复制。

```python
a = [1, 2]
# 赋值只复制引用，a 和 b 指向同一个列表
b = a
# 通过 b 修改的正是 a 所指向的对象
b.append(3)
print(a)          # [1, 2, 3]
# is 为 True，说明两个名字仍是同一对象
print(a is b)     # True
```

### 6.2 `deepcopy` 遇到循环引用会死循环吗？

不会。`deepcopy` 用一个 `memo` 字典记录已经复制过的对象，循环引用会直接复用已复制的副本。

```python
import copy

a = []
# 把列表自身放进去，形成循环引用
a.append(a)
# deepcopy 用 memo 记录已复制的对象，不会无限递归
b = copy.deepcopy(a)
# 副本里的自引用指向副本自身
print(b is b[0])   # True
```

### 6.3 所有对象都需要 `deepcopy` 吗？

不需要。`int`、`str`、`bytes` 等不可变对象没有“**内部可改**”的层级，浅复制甚至直接返回自身；只读数据也不必复制，避免无谓开销。

```python
import copy

x = 42
# int 不可变，deepcopy 无需复制，直接返回原对象
print(copy.deepcopy(x) is x)    # True
s = 'abc'
# str 同样不可变，copy.copy 直接返回原对象
print(copy.copy(s) is s)          # True
```
