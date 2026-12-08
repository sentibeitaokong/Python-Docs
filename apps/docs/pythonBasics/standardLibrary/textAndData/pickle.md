---
outline: [2, 3]
---

# 对象序列化 (pickle)

`pickle` 把 Python 对象转成字节流，再还原成对象。它能保存列表、字典、自定义类实例等任意 Python 对象，但只在 Python 之间通用，而且反序列化不可信数据等同于执行代码。

> [!TIP] 相关阅读
> 跨语言的 JSON 格式见 [JSON 序列化 (json)](/pythonBasics/standardLibrary/textAndData/json)；对象复制的浅拷贝与深拷贝见 [复制对象 (copy)](/pythonBasics/standardLibrary/languageTools/copy)；文件读写见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)。

## 1. 模块概览

`pickle` 直接保存对象的内存结构：类型、字段、嵌套引用都能保留，因此比 JSON 更“**原样**”。代价是格式只属于 Python、版本之间有兼容性要求，而且反序列化时会执行对象的重建逻辑。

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

# 嵌套的字典和列表可以整体序列化
data = {'name': '张三', 'scores': [90, 85]}
# dumps 把对象转成 bytes，不写文件
blob = pickle.dumps(data)
# 序列化结果是 bytes，而不是 str
print(type(blob))              # <class 'bytes'>
# loads 从 bytes 还原出一个新对象
print(pickle.loads(blob))      # {'name': '张三', 'scores': [90, 85]}
```

`dumps` 返回字节串，`loads` 还原出新的对象。还原后的对象和原对象内容相同，但不是同一个对象。

### 2.2 写入文件与读取

```python
import pickle, tempfile
from pathlib import Path

# 临时目录保证文件在 with 结束后自动删除
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / 'data.pkl'
    # 'wb' 是二进制写模式，pickle 只能写 bytes
    with path.open('wb') as f:
        pickle.dump({'a': 1, 'b': [2, 3]}, f)
    # 'rb' 是二进制读模式，与 dump 写入的格式对应
    with path.open('rb') as f:
        print(pickle.load(f))  # {'a': 1, 'b': [2, 3]}
```

`dump` / `load` 操作的是二进制文件对象，模式必须是 `wb` / `rb`；用文本模式会直接报错。

### 2.3 指定协议版本

```python
import pickle

# protocol 指定协议版本，HIGHEST_PROTOCOL 是当前最新
blob = pickle.dumps([1, 2, 3], protocol=pickle.HIGHEST_PROTOCOL)
# loads 不用指定协议，会按字节流内的信息自动识别
print(pickle.loads(blob))      # [1, 2, 3]
```

协议版本越高，通常体积越小、速度越快，但旧版本 Python 可能读不了。只在 Python 之间传递时，显式写 `HIGHEST_PROTOCOL` 最省事；需要兼容旧解释器时再降低版本。

## 3. 高频应用场景

### 3.1 缓存中间结果

```python
import pickle, tempfile
from pathlib import Path

# 类型注解说明参数类型，-> None 表示不返回结果
def save_cache(path: Path, value) -> None:
    # write_bytes 一次写入 bytes，省去手动 open
    path.write_bytes(pickle.dumps(value, protocol=pickle.HIGHEST_PROTOCOL))

with tempfile.TemporaryDirectory() as tmp:
    # pathlib 的 / 拼接临时目录与文件名
    path = Path(tmp) / 'cache.pkl'
    save_cache(path, {'total': 42})
    # read_bytes 读回 bytes，再交给 loads 还原对象
    print(pickle.loads(path.read_bytes()))
```

只缓存自己生成、自己读取的数据；缓存文件要带版本号，结构变化后旧缓存可能无法还原。

### 3.2 在进程间传递对象

```python
import pickle

# 字典里包含元组，pickle 能保留元组类型
payload = {'job': 'resize', 'size': (800, 600)}
blob = pickle.dumps(payload)
# len 可查看序列化后的字节数，用于估算传输量
print(len(blob))               # 字节数
# 还原后的 size 仍是 tuple，而不是 list
print(pickle.loads(blob))
```

多进程、消息队列等场景常用 pickle 传递 Python 对象；跨语言或跨团队时改用 JSON。

## 4. 高频属性与函数

[width(36,22,42)]

| API                            | 用途             | 返回值与常见坑                         |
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

> [!TIP] 选型建议
> 进程内或可信环境保存 Python 对象用 `pickle`；对外交换用 `json`，跨语言用通用格式，绝不对不可信数据 `loads`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `pickle` 和 `json` 应该怎么选？

需要跨语言、可读文本或对外接口时用 JSON；只在 Python 内部保存复杂对象、需要保留类型信息时用 pickle。两者都不适合保存二进制大文件本身。

```python
import json, pickle

# 同一个对象分别用两种序列化方式处理
data = {'a': 1}
# json.dumps 返回可读的 str 文本
print(json.dumps(data))                 # {"a": 1}
# pickle 往返后仍是原 Python 字典对象内容
print(pickle.loads(pickle.dumps(data))) # {'a': 1}
```

### 6.2 为什么不能加载不可信的 pickle 数据？

反序列化会按字节流里的指令重建对象，可能触发任意函数或导入。来源不可控时，等于把代码执行权交给对方；只加载自己生成或可信进程写出的数据。

```python
import pickle

# 不要这样处理网络或用户上传的数据
# 这里仅演示可信数据；来源不可控时绝不能 loads
blob = pickle.dumps({'ok': True})
# loads 会执行字节流内的指令，因此只用于可信来源
print(pickle.loads(blob))
```

### 6.3 哪些对象不能被 pickle？

lambda、局部函数、打开的文件、线程、数据库连接等依赖运行时状态的对象通常无法序列化。需要保存时，改成模块级函数、保存可重建的参数，或实现 `__getstate__` / `__setstate__`。

```python
import pickle

# lambda 没有可导入的模块级名字，无法被 pickle
try:
    pickle.dumps(lambda x: x)
# 元组可一次捕获多种异常，as e 把异常对象绑定到 e
except (AttributeError, pickle.PicklingError) as e:
    # type(e).__name__ 取异常类名，如 PicklingError
    print(type(e).__name__)     # PicklingError 或 AttributeError
```
