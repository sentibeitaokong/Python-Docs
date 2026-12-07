---
outline: [2, 3]
---

# JSON 序列化 (json)

JSON 是一种跨语言、纯文本的数据交换格式，`json` 模块负责把 Python 对象编码成 JSON 字符串，或把 JSON 文本解码回 Python 对象。它适合配置文件、接口响应和日志，但不负责保存 Python 特有的对象与二进制数据。

> [!TIP] 相关阅读
> 数据类型与容器的基础见 [数据类型](/pythonBasics/basic/dataTypes)；字典的遍历与合并见 [字典](/pythonBasics/dataStructures/dict)；配置文件路径操作用 [pathlib](/pythonBasics/standardLibrary/pathlib)。

## 1. 模块概览

程序之间传数据时，需要一种双方都能读的格式。JSON 用对象、数组、字符串、数字、布尔和 `null` 六种结构描述数据，`json` 模块把它们映射成 Python 的 `dict`、`list`、`str`、`int`/`float`、`bool` 和 `None`。

核心对象分两层：`dumps`/`loads` 处理字符串，`dump`/`load` 直接读写文件对象；底层由 `JSONEncoder` 和 `JSONDecoder` 完成转换。Python 与 JSON 的类型并非一一对应：`tuple` 会编码成数组，`int` 作键时会变成字符串，`datetime`、`set`、`Decimal` 默认直接报 `TypeError`。

[width(15,46,39)]

| 方面       | 说明                                   | 注意                       |
| :--------- | :------------------------------------- | :------------------------- |
| 标准库定位 | 内置、零依赖，格式遵循 RFC 8259        | 不支持注释、单引号和尾逗号 |
| 适用场景   | 配置、HTTP API、跨语言交换、JSONL 日志 | 对象键必须是字符串         |
| 不适用场景 | 二进制、循环引用、大量 Python 私有类型 | 改用 pickle 或专用格式     |
| 体积与速度 | 文本可读，体积通常大于二进制           | 超大文件需要流式处理       |

## 2. 基础使用

`dumps` 把对象编码成字符串，`loads` 反过来；`dump`/`load` 只是把结果接到文件对象。`ensure_ascii=False` 保留中文，`indent=2` 美化输出，`sort_keys=True` 让字段顺序稳定。

```python
import json
data = {'name': '张三', 'age': 30, 'tags': ['a', 'b']}
text = json.dumps(data, ensure_ascii=False, sort_keys=True)
print(text)  # {"age": 30, "name": "张三", "tags": ["a", "b"]}
print(json.loads(text)['name'])  # 张三
```

`loads` 只接受标准 JSON：双引号、小写 `true`/`false`、`null`，单引号、注释和尾逗号都会抛 `JSONDecodeError`。

```python
import json
with open('config.json', 'w', encoding='utf-8') as f:
    json.dump({'debug': False, 'name': '示例'}, f, ensure_ascii=False)
with open('config.json', encoding='utf-8') as f:
    print(json.load(f)['name'])  # 示例
```

文件读写要显式指定编码，否则中文环境可能按 GBK 处理。`default` 负责编码未知对象，`object_hook` 负责在解码后构造对象：

```python
import json
from datetime import datetime

def as_point(d):
    return (d['x'], d['y']) if {'x', 'y'} <= d.keys() else d
print(json.dumps({'at': datetime.now()}, default=str))
print(json.loads('{"x": 1, "y": 2}', object_hook=as_point))  # (1, 2)
```

`default=str` 是最省事的兜底，但会把所有对象变成字符串；需要保留结构时，就写一个按类型分派的函数，并在不认识的类型上抛 `TypeError`。

## 3. 高频应用场景

### 3.1 配置读取与默认值合并

配置文件常常只写改动项，代码里保留完整默认值。先读文件再浅合并，缺字段不会触发 `KeyError`；嵌套配置需要递归合并。

```python
import json
from pathlib import Path
DEFAULTS = {'host': '127.0.0.1', 'port': 8000}
Path('app.json').write_text('{"port": 9000}', encoding='utf-8')
config = {**DEFAULTS, **json.loads(Path('app.json').read_text(encoding='utf-8'))}
print(config)  # {'host': '127.0.0.1', 'port': 9000}
```

取舍：JSON 配置没有注释和类型校验，复杂项目应配合 `pydantic` 之类的校验层。

### 3.2 逐行处理 JSONL 日志

日志按行存一个 JSON 对象时，不能把整个文件当一个大 JSON 读。逐行解析内存占用稳定，坏行可以单独跳过并计数。

```python
import json
lines = ['{"level": "INFO"}', '', '{"level": "ERROR"}']
errors = sum(json.loads(s).get('level') == 'ERROR' for s in lines if s.strip())
print(errors)  # 1
```

取舍：逐行解析对单个超大对象无能为力；一行几 MB 时，应改用流式 JSON 解析器或先切分数据。

### 3.3 数据类与字典互转

数据类可以用 `dataclasses.asdict` 转成普通字典再交给 `json`，比给每个对象写 `default` 更直观；但 `asdict` 会递归展开所有字段，字段很多时开销不小。

```python
import json
from dataclasses import asdict, dataclass
@dataclass
class User:
    name: str
    age: int
print(json.dumps(asdict(User('张三', 30)), ensure_ascii=False))
# {"name": "张三", "age": 30}
```

取舍：`asdict` 只处理数据类；反向从字典构造对象要自己写 `object_hook` 或校验逻辑。

## 4. 高频属性与函数

[width(33,26,41)]

| API                        | 用途                 | 返回值与要点                               |
| :------------------------- | :------------------- | :----------------------------------------- |
| `json.dumps(obj, **kw)`    | 对象编码为字符串     | 返回 `str`；参数最多，日常首选             |
| `json.loads(s, **kw)`      | 解析 JSON 字符串     | 返回 Python 对象；失败抛 `JSONDecodeError` |
| `json.dump(obj, fp, **kw)` | 编码并写入文件对象   | 返回 `None`；文件需以文本模式打开          |
| `json.load(fp, **kw)`      | 从文件对象读取并解析 | 返回 Python 对象；编码由 `open` 决定       |
| `json.JSONEncoder`         | 自定义编码器基类     | 重写 `default` 可集中处理类型              |
| `json.JSONDecoder`         | 自定义解码器基类     | 配合 `object_hook`/`object_pairs_hook`     |

[width(31,22,47)]

| 参数                     | 作用              | 常见坑                         |
| :----------------------- | :---------------- | :----------------------------- |
| `ensure_ascii=False`     | 保留非 ASCII      | 默认 `True` 会把中文转义       |
| `sort_keys=True`         | 按键排序输出      | 只影响编码，不代表解码顺序稳定 |
| `default=func`           | 自定义对象兜底    | 函数必须返回可序列化对象       |
| `object_hook=func`       | 每个对象解码回调  | 对非目标字典要原样返回         |
| `object_pairs_hook=func` | 用键值对列表解码  | 可检测重复键，需返回字典       |
| `parse_float=Decimal`    | 精确解析小数      | 后续运算需使用 `Decimal`       |
| `separators=(',', ':')`  | 紧凑输出          | 同时去掉默认的空格             |
| `skipkeys=True`          | 跳过非法键        | 默认遇到元组键会抛 `TypeError` |
| `allow_nan=False`        | 拒绝 NaN/Infinity | 默认允许，但输出不是标准 JSON  |

## 5. 总结

- `dumps`/`loads` 处理字符串，`dump`/`load` 处理文件，底层都是 `JSONEncoder`/`JSONDecoder`。
- 中文输出要 `ensure_ascii=False`，文件读写要显式 `encoding='utf-8'`。
- `default` 负责编码未知对象，`object_hook` 负责解码后构造对象；JSON 只保证基本类型，`tuple` 变数组、整数键变字符串、`datetime` 需要自己转换。
- 保存 Python 私有类型、循环引用或二进制时考虑 pickle；跨语言交换时坚持 JSON。

选型建议：配置和接口优先 JSON；日志用 JSONL 逐行写；性能极敏感时再评估 `orjson` 等第三方库。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么中文都变成了 `\uXXXX`？

`json.dumps` 默认 `ensure_ascii=True`，会把所有非 ASCII 字符转义。这不影响数据正确性，但人读不了；输出给人看或写配置文件时显式设成 `False`，并确保写文件用 UTF-8。

```python
import json
print(json.dumps({'城市': '北京'}))
# 输出中的中文是转义序列
print(json.dumps({'城市': '北京'}, ensure_ascii=False))
# {"城市": "北京"}
```

### 6.2 为什么 `NaN` 和 `Infinity` 别的语言解析失败？

Python 默认允许非标准值，输出 `NaN`、`Infinity`、`-Infinity`，而 RFC 8259 只定义了数字。跨语言传输时设 `allow_nan=False`，让问题在编码阶段就暴露，并提前把缺失值换成 `null`。

```python
import json
print(json.dumps({'v': float('nan')}))  # {"v": NaN}
try:
    json.dumps({'v': float('nan')}, allow_nan=False)
except ValueError as e:
    print(type(e).__name__)  # ValueError
```

### 6.3 `json` 和 `pickle` 应该怎么选？

JSON 是文本、跨语言、可读，但只支持基本类型；pickle 能保存任意 Python 对象和二进制，但只能在 Python 之间用，且反序列化不可信数据等同于执行代码。对外接口用 JSON，进程内缓存才考虑 pickle。

```python
import json, pickle
print(json.dumps({'a': 1}))        # {"a": 1}
print(pickle.dumps({'a': 1})[:2])  # b'\x80\x04'
```

> [!WARNING]
> 永远不要 `pickle.loads` 来自网络或用户上传的数据。攻击者可以构造在反序列化时执行任意代码的载荷。
