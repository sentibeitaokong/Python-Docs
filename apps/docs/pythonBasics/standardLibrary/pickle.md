---
outline: [2, 3]
---

# 对象序列化 (pickle)

`pickle` 把 Python 对象转成字节流，再还原成对象。它能保存列表、字典、自定义类实例等任意 Python 对象，但只在 Python 之间通用，而且反序列化不可信数据等同于执行代码。

> [!TIP] 相关阅读
> 跨语言的 JSON 格式见 [JSON 序列化 (json)](/pythonBasics/standardLibrary/json)；对象复制的浅拷贝与深拷贝见 [复制对象 (copy)](/pythonBasics/standardLibrary/copy)；文件读写见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/pathlib)。

## 1. 模块概览

`pickle` 直接保存对象的内存结构：类型、字段、嵌套引用都能保留，因此比 JSON 更“原样”。代价是格式只属于 Python、版本之间有兼容性要求，而且反序列化时会执行对象的重建逻辑。

[width(28,26,46)]

| API                | 用途                 | 要点                     |
| :----------------- | :------------------- | :----------------------- |
| `dump(obj, file)`  | 对象写入二进制文件   | 文件必须以 `wb` 打开。   |
| `load(file)`       | 从二进制文件读取对象 | 文件必须以 `rb` 打开。   |
| `dumps(obj)`       | 对象转字节串         | 返回 `bytes`，适合缓存。 |
| `loads(blob)`      | 字节串转对象         | 只能加载可信来源。       |
| `HIGHEST_PROTOCOL` | 最高协议版本         | 新代码建议显式指定。     |

> [!WARNING]
> 永远不要 `pickle.loads` 来自网络、用户上传或不可信缓存的数据。攻击者可以构造在反序列化时执行任意代码的载荷。

**该用**：进程内或可信环境里的缓存、临时保存复杂 Python 对象。**不该用**：跨语言交换、对外接口、长期存储，这些场景用 JSON 或专用格式。

## 2. 基础使用

### 2.1 `dumps` 与 `loads`

```python
import pickle

data = {'name': '张三', 'scores': [90, 85]}
blob = pickle.dumps(data)
print(type(blob))              # <class 'bytes'>
print(pickle.loads(blob))      # {'name': '张三', 'scores': [90, 85]}
```

`dumps` 返回字节串，`loads` 还原出新的对象。还原后的对象和原对象内容相同，但不是同一个对象。

### 2.2 写入文件与读取

```python
import pickle, tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / 'data.pkl'
    with path.open('wb') as f:
        pickle.dump({'a': 1, 'b': [2, 3]}, f)
    with path.open('rb') as f:
        print(pickle.load(f))  # {'a': 1, 'b': [2, 3]}
```

`dump` / `load` 操作的是二进制文件对象，模式必须是 `wb` / `rb`；用文本模式会直接报错。

### 2.3 指定协议版本

```python
import pickle

blob = pickle.dumps([1, 2, 3], protocol=pickle.HIGHEST_PROTOCOL)
print(pickle.loads(blob))      # [1, 2, 3]
```

协议版本越高，通常体积越小、速度越快，但旧版本 Python 可能读不了。只在 Python 之间传递时，显式写 `HIGHEST_PROTOCOL` 最省事；需要兼容旧解释器时再降低版本。

## 3. 高频应用场景

### 3.1 缓存中间结果

```python
import pickle, tempfile
from pathlib import Path

def save_cache(path: Path, value) -> None:
    path.write_bytes(pickle.dumps(value, protocol=pickle.HIGHEST_PROTOCOL))

with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / 'cache.pkl'
    save_cache(path, {'total': 42})
    print(pickle.loads(path.read_bytes()))
```

取舍：只缓存自己生成、自己读取的数据；缓存文件要带版本号，结构变化后旧缓存可能无法还原。

### 3.2 在进程间传递对象

```python
import pickle

payload = {'job': 'resize', 'size': (800, 600)}
blob = pickle.dumps(payload)
print(len(blob))               # 字节数
print(pickle.loads(blob))
```

取舍：多进程、消息队列等场景常用 pickle 传递 Python 对象；跨语言或跨团队时改用 JSON。

## 4. 高频属性与函数

[width(36,22,42)]

| API                            | 用途             | 要点                                   |
| :----------------------------- | :--------------- | :------------------------------------- |
| `pickle.dump(obj, file)`       | 写入二进制文件   | 文件需 `wb` 模式。                     |
| `pickle.load(file)`            | 从文件读取       | 文件需 `rb` 模式。                     |
| `pickle.dumps(obj)`            | 转成字节串       | 返回 `bytes`。                         |
| `pickle.loads(blob)`           | 从字节串还原     | 只加载可信数据。                       |
| `pickle.HIGHEST_PROTOCOL`      | 最新协议         | 新代码建议显式指定。                   |
| `pickle.DEFAULT_PROTOCOL`      | 默认协议         | 通常比最高协议旧，兼容性更好。         |
| `pickle.Pickler` / `Unpickler` | 可配置的序列化器 | 适合需要控制文件对象或分批处理的场景。 |

## 5. 总结

- `pickle` 能原样保存 Python 对象，包括自定义类实例和嵌套结构。
- `dump` / `load` 面向文件，`dumps` / `loads` 面向字节串。
- 文件必须用二进制模式；新代码显式指定 `HIGHEST_PROTOCOL`。
- 只在可信环境使用；对外交换用 JSON，跨语言用通用格式。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `pickle` 和 `json` 应该怎么选？

需要跨语言、可读文本或对外接口时用 JSON；只在 Python 内部保存复杂对象、需要保留类型信息时用 pickle。两者都不适合保存二进制大文件本身。

```python
import json, pickle

data = {'a': 1}
print(json.dumps(data))                 # {"a": 1}
print(pickle.loads(pickle.dumps(data))) # {'a': 1}
```

### 6.2 为什么不能加载不可信的 pickle 数据？

反序列化会按字节流里的指令重建对象，可能触发任意函数或导入。来源不可控时，等于把代码执行权交给对方；只加载自己生成或可信进程写出的数据。

```python
import pickle

# 不要这样处理网络或用户上传的数据
blob = pickle.dumps({'ok': True})
print(pickle.loads(blob))
```

### 6.3 哪些对象不能被 pickle？

lambda、局部函数、打开的文件、线程、数据库连接等依赖运行时状态的对象通常无法序列化。需要保存时，改成模块级函数、保存可重建的参数，或实现 `__getstate__` / `__setstate__`。

```python
import pickle

try:
    pickle.dumps(lambda x: x)
except (AttributeError, pickle.PicklingError) as e:
    print(type(e).__name__)     # PicklingError 或 AttributeError
```
