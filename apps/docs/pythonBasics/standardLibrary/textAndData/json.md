---
outline: [2, 3]
---

# JSON 序列化 (json)

JSON 是一种跨语言、纯文本的数据交换格式，`json` 模块负责把 Python 对象编码成 JSON 字符串，或把 JSON 文本解码回 Python 对象。它适合配置文件、接口响应和日志，但不负责保存 Python 特有的对象与二进制数据。

> [!TIP] 相关阅读
> 数据类型与容器的基础见 [数据类型](/pythonBasics/basic/dataTypes)；字典的遍历与合并见 [字典](/pythonBasics/dataStructures/dict)；配置文件路径操作用 [pathlib](/pythonBasics/standardLibrary/filesAndSystem/pathlib)。

## 1. 模块概览

程序之间传数据时，需要一种双方都能读的格式。JSON 用对象、数组、字符串、数字、布尔和 `null` 六种结构描述数据，`json` 模块把它们映射成 Python 的`dict`、`list`、`str`、`int`/`float`、`bool`和`None`。

核心对象分两层：`dumps`/`loads` 处理字符串，`dump`/`load` 直接读写文件对象；底层由 `JSONEncoder` 和 `JSONDecoder` 完成转换。Python 与 JSON 的类型并非一一对应：`tuple` 会编码成数组，`int` 作键时会变成字符串，`datetime`、`set`、`Decimal` 默认直接报 `TypeError`。

[width(15,46,39)]

| 方面       | 说明                                   | 注意                       |
| :--------- | :------------------------------------- | :------------------------- |
| 标准库定位 | 内置、零依赖，格式遵循 RFC 8259        | 不支持注释、单引号和尾逗号 |
| 适用场景   | 配置、HTTP API、跨语言交换、JSONL 日志 | 对象键必须是字符串         |
| 不适用场景 | 二进制、循环引用、大量 Python 私有类型 | 改用 pickle 或专用格式     |
| 体积与速度 | 文本可读，体积通常大于二进制           | 超大文件需要流式处理       |

## 2. 基础使用

### 2.1 编码字符串：`dumps`

`dumps` 把对象编码成字符串。`ensure_ascii=False` 保留中文，`indent=2` 美化输出，`sort_keys=True` 让字段顺序稳定。

```python
import json
data = {'name': '张三', 'age': 30, 'tags': ['a', 'b']}
# dumps 把 dict 编码成 JSON 字符串；ensure_ascii=False 保留中文
text = json.dumps(data, ensure_ascii=False, sort_keys=True)  # sort_keys 按键名排序
print(text)  # {"age": 30, "name": "张三", "tags": ["a", "b"]}
```

### 2.2 解码字符串：`loads`

`loads` 反过来，把 JSON 字符串解码回 Python 对象。`loads` 只接受标准 JSON：双引号、小写 `true`/`false`、`null`，单引号、注释和尾逗号都会抛 `JSONDecodeError`。

```python
import json
# 与上一步 dumps 得到的字符串相同
text = '{"age": 30, "name": "张三", "tags": ["a", "b"]}'
# loads 把 JSON 字符串解码回 Python 的 dict，再按键取值
print(json.loads(text)['name'])  # 张三
```

### 2.3 写入文件：`dump`

`dump`/`load` 只是把结果接到文件对象。文件读写要显式指定编码，否则中文环境可能按 GBK 处理。

```py
import json
# with 打开文件，块结束时自动关闭；'w' 是写入模式
with open('config.json', 'w', encoding='utf-8') as f:
    # dump 把对象直接写入文件对象，不返回字符串
    json.dump({'debug': False, 'name': '示例'}, f, ensure_ascii=False)
```

### 2.4 读取文件：`load`

`load` 直接从文件对象解析 JSON，返回对应的 Python 对象。

```python
import json
# 再次 with 打开，默认 'r' 读取，load 从文件对象解析 JSON
with open('config.json', encoding='utf-8') as f:
    # config.json 是上一步 dump 写出的文件
    print(json.load(f)) # {'debug': False, 'name': '示例'}
```

### 2.5 编码未知对象：`default`

`default` 负责编码未知对象。`default=str` 是最省事的兜底，但会把所有对象变成字符串；需要保留结构时，就写一个按类型分派的函数，并在不认识的类型上抛 `TypeError`。

```python
import json
from datetime import datetime
# datetime 不是 JSON 原生类型，直接编码会抛 TypeError
# default 遇到无法编码的对象时调用，str 把 datetime 转成文本
print(json.dumps({'at': datetime.now()}, default=str))
```

### 2.6 解码后构造对象：`object_hook`

`object_hook` 负责在每个 JSON 对象解码成 `dict` 后构造自定义对象；对不需要转换的普通字典必须原样返回。

```python
import json
def as_point(d):
    # 集合 <= d.keys() 判断键是否齐全；条件表达式按条件二选一返回
    return (d['x'], d['y']) if {'x', 'y'} <= d.keys() else d
# object_hook 在每个 JSON 对象解码后调用，可返回自定义结构
print(json.loads('{"x": 1, "y": 2}', object_hook=as_point))  # (1, 2)
```

## 3. 高频应用场景

### 3.1 配置读取与默认值合并

配置文件常常只写改动项，代码里保留完整默认值。先读文件再浅合并，缺字段不会触发 `KeyError`；嵌套配置需要递归合并。

```python
import json
from pathlib import Path
DEFAULTS = {'host': '127.0.0.1', 'port': 8000}
Path('app.json').write_text('{"port": 9000}', encoding='utf-8')
# {**a, **b} 是字典解包合并，后面的键会覆盖前面的同名键
config = {**DEFAULTS, **json.loads(Path('app.json').read_text(encoding='utf-8'))}
print(config)  # {'host': '127.0.0.1', 'port': 9000}
```

JSON 配置没有注释和类型校验，复杂项目应配合 `pydantic` 之类的校验层。

### 3.2 逐行处理 JSONL 日志

日志按行存一个 JSON 对象时，不能把整个文件当一个大 JSON 读。逐行解析内存占用稳定，坏行可以单独跳过并计数。

```python
import json
lines = ['{"level": "INFO"}', '', '{"level": "ERROR"}']
# 生成器表达式逐行解析，if s.strip() 跳过空行；get 缺键时返回 None
errors = sum(json.loads(s).get('level') == 'ERROR' for s in lines if s.strip())
# sum 把比较结果 True 按 1 累加，得到 ERROR 条数
print(errors)  # 1
```

逐行解析对单个超大对象无能为力；一行几 MB 时，应改用流式 JSON 解析器或先切分数据。

### 3.3 数据类与字典互转

数据类可以用 `dataclasses.asdict` 转成普通字典再交给 `json`，比给每个对象写 `default` 更直观；但 `asdict` 会递归展开所有字段，字段很多时开销不小。

```python
import json
from dataclasses import asdict, dataclass
@dataclass                         # @dataclass 自动生成 __init__ 等方法
class User:
    name: str                      # : str / : int 是字段类型注解
    age: int
# asdict 把数据类实例转成普通 dict，再交给 json 编码
print(json.dumps(asdict(User('张三', 30)), ensure_ascii=False))
# {"name": "张三", "age": 30}
```

`asdict` 只处理数据类；反向从字典构造对象要自己写 `object_hook` 或校验逻辑。

## 4. 高频属性与函数

### 4.1 高频函数

[width(33,26,41)]

| API                        | 用途                 | 返回值与常见坑                             |
| :------------------------- | :------------------- | :----------------------------------------- |
| `json.dumps(obj, **kw)`    | 对象编码为字符串     | 返回 `str`；参数最多，日常首选             |
| `json.loads(s, **kw)`      | 解析 JSON 字符串     | 返回 Python 对象；失败抛 `JSONDecodeError` |
| `json.dump(obj, fp, **kw)` | 编码并写入文件对象   | 返回 `None`；文件需以文本模式打开          |
| `json.load(fp, **kw)`      | 从文件对象读取并解析 | 返回 Python 对象；编码由 `open` 决定       |
| `json.JSONEncoder`         | 自定义编码器基类     | 重写 `default` 可集中处理类型              |
| `json.JSONDecoder`         | 自定义解码器基类     | 配合 `object_hook`/`object_pairs_hook`     |

### 4.2 高频属性

[width(31,22,47)]

| 参数                     | 作用              | 常见坑                                               |
| :----------------------- | :---------------- | :--------------------------------------------------- |
| `ensure_ascii=False`     | 保留非 ASCII      | 默认 `True` 会把中文转义                             |
| `sort_keys=True`         | 按键排序输出      | 只影响编码，不代表解码顺序稳定                       |
| `default=func`           | 自定义对象兜底    | 函数必须返回可序列化对象                             |
| `object_hook=func`       | 每个对象解码回调  | 对非目标字典要原样返回                               |
| `object_pairs_hook=func` | 用键值对列表解码  | 可检测重复键，可返回任意对象（会覆盖 `object_hook`） |
| `parse_float=Decimal`    | 精确解析小数      | 后续运算需使用 `Decimal`                             |
| `separators=(',', ':')`  | 紧凑输出          | 同时去掉默认的空格                                   |
| `skipkeys=True`          | 跳过非法键        | 默认遇到元组键会抛 `TypeError`                       |
| `allow_nan=False`        | 拒绝 NaN/Infinity | 默认允许，但输出不是标准 JSON                        |

## 5. 总结

- `dumps`/`loads` 处理字符串，`dump`/`load` 处理文件，底层都是 `JSONEncoder`/`JSONDecoder`。
- 中文输出要 `ensure_ascii=False`，文件读写要显式 `encoding='utf-8'`。
- `default` 负责编码未知对象，`object_hook` 负责解码后构造对象；JSON 只保证基本类型，`tuple` 变数组、整数键变字符串、`datetime` 需要自己转换。
- 保存 Python 私有类型、循环引用或二进制时考虑 pickle；跨语言交换时坚持 JSON。

> [!TIP] 选型建议
> 配置和接口优先 JSON；日志用 JSONL 逐行写；性能极敏感时再评估 `orjson` 等第三方库。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么中文都变成了 `\uXXXX`？

`json.dumps` 默认 `ensure_ascii=True`，会把所有非 ASCII 字符转义。这不影响数据正确性，但人读不了；输出给人看或写配置文件时显式设成 `False`，并确保写文件用 UTF-8。

```python
import json
# 默认 ensure_ascii=True，中文会被转成 \uXXXX 转义序列
print(json.dumps({'城市': '北京'}))
# 输出中的中文是转义序列
print(json.dumps({'城市': '北京'}, ensure_ascii=False))  # 关掉后中文原样输出
# {"城市": "北京"}
```

### 6.2 为什么 `NaN` 和 `Infinity` 别的语言解析失败？

Python 默认允许非标准值，输出 `NaN`、`Infinity`、`-Infinity`，而 RFC 8259 只定义了数字。跨语言传输时设 `allow_nan=False`，让问题在编码阶段就暴露，并提前把缺失值换成 `null`。

```python
import json
# float('nan') 构造非数字，默认允许输出这种非标准值
print(json.dumps({'v': float('nan')}))  # {"v": NaN}
# allow_nan=False 让编码阶段就抛 ValueError，跨语言更安全
try:
    json.dumps({'v': float('nan')}, allow_nan=False)
except ValueError as e:
    print(type(e).__name__)  # ValueError
```

### 6.3 `json` 和 `pickle` 应该怎么选？

JSON 是文本、跨语言、可读，但只支持基本类型；pickle 能保存任意 Python 对象和二进制，但只能在 Python 之间用，且反序列化不可信数据等同于执行代码。对外接口用 JSON，进程内缓存才考虑 pickle。

```python
import json, pickle
# json 输出可读文本
print(json.dumps({'a': 1}))        # {"a": 1}
# pickle 输出二进制 bytes，[:2] 取协议头
print(pickle.dumps({'a': 1})[:2])  # b'\x80\x04'
```

> [!WARNING]
> 不要`pickle.loads`来自网络或用户上传的数据。攻击者可以构造在反序列化时执行任意代码的载荷。
