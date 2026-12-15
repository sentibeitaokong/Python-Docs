---
outline: [2, 3]
---

# 配置文件解析 (tomllib & configparser)

Python 标准库内置了两种主流配置文件解析器：`tomllib`（Python 3.11+）用于读取现代项目常用的 TOML 配置（如 `pyproject.toml`），`configparser` 则用于读写传统的 INI 配置。两者分工明确，可按配置格式与读写需求选用。

> [!TIP] 相关阅读
> 配置文件路径操作见 [路径处理 (pathlib)](/standardLibrary/filesAndSystem/pathlib)；字典读取与合并见 [字典](/pythonBasics/dataStructures/dict)；需要跨语言数据交换时看 [JSON 序列化](/standardLibrary/textAndData/json)。

## 1. 模块概览

TOML 语法清晰、原生支持注释、嵌套表、数组和日期时间类型，是 Python 生态（`pyproject.toml`）的官方配置格式；INI 结构扁平（`[section]` + `key = value`），在运维脚本和历史系统里非常常见。

[width(16,42,42)]

| 对比维度 | `tomllib`（Python 3.11+）             | `configparser`                       |
| :------- | :------------------------------------ | :----------------------------------- |
| 支持格式 | TOML 1.0（强类型、支持嵌套和数组）    | INI（节 + 键值对，全按字符串存储）   |
| 读写能力 | **只读**（仅 `load` / `loads`）       | **可读可写**（`read` / `write`）     |
| 数据类型 | 自动转为 `int`、`bool`、`datetime` 等 | 默认全是 `str`，需用 `getint` 等转换 |
| 特色功能 | 原生嵌套表、数组表、ISO 日期时间      | `DEFAULT` 继承与 `%(key)s` 变量插值  |

## 2. 基础使用

### 2.1 `tomllib` 解析字符串：`loads`

`tomllib.loads` 接收 TOML 字符串并返回普通嵌套字典，数字、布尔、列表和日期都会自动还原为对应的 Python 类型。

```python
import tomllib

text = """
[project]
name = "demo-app"
version = "1.2.0"
debug = false
ports = [8000, 8001]
"""
# loads 解析 TOML 字符串，直接返回带原生类型的嵌套 dict
data = tomllib.loads(text)
print(data['project']['name'], data['project']['ports'])  # demo-app [8000, 8001]
```

### 2.2 `tomllib` 读取文件：`load` 与 `'rb'` 模式

从文件读取时使用 `tomllib.load`，文件对象**必须以二进制模式 `'rb'` 打开**，由 `tomllib` 自身按规范以 UTF-8 解码。

```python
from pathlib import Path
import tomllib

Path('sample.toml').write_text('[tool]\nworkers = 4\n', encoding='utf-8')
# tomllib.load 要求传入二进制文件对象，因此必须用 'rb' 打开
with open('sample.toml', 'rb') as f:
    cfg = tomllib.load(f)
print(cfg['tool']['workers'])  # 4
```

### 2.3 `configparser` 读取与类型转换

`ConfigParser` 把 INI 解析成“**节 → 键 → 字符串值**”的两层结构。因为所有值底层都存成字符串，读取数字或布尔值时应调用 `getint`、`getfloat`、`getboolean`，并可传 `fallback` 提供默认值。

```python
import configparser

ini_text = """
[server]
host = 127.0.0.1
port = 8080
debug = yes
"""
cfg = configparser.ConfigParser()
# read_string 从字符串加载配置；从文件加载则用 cfg.read('app.ini', encoding='utf-8')
cfg.read_string(ini_text)
# getint / getboolean 会自动做类型转换；getboolean 识别 yes/on/true/1 等写法
print(cfg.get('server', 'host'))                        # 127.0.0.1
print(cfg.getint('server', 'port'))                     # 8080
print(cfg.getboolean('server', 'debug'))                # True
print(cfg.getint('server', 'workers', fallback=4))      # 4
```

### 2.4 `DEFAULT` 节与变量插值

`[DEFAULT]` 节里的键会被其他所有节自动继承；默认启用的 `BasicInterpolation` 还允许在值里用 `%(key)s` 引用同节或 `DEFAULT` 中的变量。

```python
import configparser

ini_text = """
[DEFAULT]
base_dir = /var/app
log_dir = %(base_dir)s/logs

[prod]
log_file = %(log_dir)s/prod.log
"""
cfg = configparser.ConfigParser()
cfg.read_string(ini_text)
# %(log_dir)s 会先展开为 /var/app/logs，再拼出完整路径
print(cfg['prod']['log_file'])  # /var/app/logs/prod.log
```

如果配置值本身包含字面百分号（如密码或日志格式串），应写双百分号 `%%` 转义，或在构造时传 `interpolation=None` 关闭插值。

### 2.5 修改并写回 INI 文件：`write`

`configparser` 支持直接以字典方式修改配置并写回文件，注意赋值时所有值都必须是字符串（或在赋值前显式 `str(...)`）。

```python
import configparser
import io

cfg = configparser.ConfigParser()
# 直接按节名赋值即可新建节和键值
cfg['database'] = {'host': 'localhost', 'port': '5432'}
cfg['database']['pool_size'] = str(10)
# write 接收文本文件对象；这里用 StringIO 演示输出内容
buf = io.StringIO()
cfg.write(buf)
print(buf.getvalue().strip())
```

## 3. 高频应用场景

### 3.1 读取 `pyproject.toml` 获取项目元信息

打包脚本、CLI 工具或文档生成器经常需要读取 `pyproject.toml` 中的项目名、版本号和依赖列表，直接用 `tomllib` 就能零依赖完成。

```python
import tomllib

pyproject = """
[project]
name = "my-tool"
version = "0.3.1"
dependencies = ["httpx>=0.27", "click>=8.1"]
"""
data = tomllib.loads(pyproject)
# 逐层安全读取，缺少 [project] 或字段时用默认值兜底
proj = data.get('project', {})
print(f"{proj.get('name')} v{proj.get('version')}")  # my-tool v0.3.1
print(proj.get('dependencies', []))                  # ['httpx>=0.27', 'click>=8.1']
```

### 3.2 读取多环境 INI 配置并支持默认值

把公共配置放进 `[DEFAULT]`，各环境只覆盖差异项，运行时按环境变量切换节名即可。

```python
import configparser

ini_text = """
[DEFAULT]
timeout = 5
debug = false

[dev]
host = 127.0.0.1
debug = true

[prod]
host = api.example.com
"""
cfg = configparser.ConfigParser()
cfg.read_string(ini_text)
env = 'prod'
# 选中对应环境的节对象后，未覆盖的键会自动回退到 DEFAULT
section = cfg[env]
print(section['host'], section.getint('timeout'), section.getboolean('debug'))
# api.example.com 5 False
```

## 4. 高频属性与函数

### 4.1 `tomllib` 高频函数

[width(27,16,57)]

| API                       | 用途                 | 返回值与常见坑                                     |
| :------------------------ | :------------------- | :------------------------------------------------- |
| `tomllib.loads(s)`        | 解析 TOML 字符串     | 返回 `dict`；语法错误抛 `tomllib.TOMLDecodeError`  |
| `tomllib.load(fp)`        | 从二进制文件对象解析 | 文件必须用 `'rb'` 打开，传文本模式会抛 `TypeError` |
| `parse_float=Decimal`     | 定制浮点数解析函数   | 适合对精度敏感的配置，不可返回 `dict` 或 `list`    |
| `tomllib.TOMLDecodeError` | TOML 语法错误异常类  | 继承自 `ValueError`，可按需捕获并提示行号          |

### 4.2 `configparser` 高频方法与属性

[width(30,28,42)]

| API / 属性                               | 用途                               | 返回值与常见坑                               |
| :--------------------------------------- | :--------------------------------- | :------------------------------------------- |
| `cfg.read(path, encoding='utf-8')`       | 读取一个或多个 INI 文件            | 文件不存在时**静默跳过**，返回成功读取的列表 |
| `cfg.read_string(s)`                     | 从字符串加载 INI 配置              | 适合测试或内嵌默认配置                       |
| `cfg.getint` / `getboolean` / `getfloat` | 按目标类型读取配置值               | 传 `fallback=...` 避免缺键抛 `NoOptionError` |
| `cfg.write(fp)`                          | 把配置写回文本文件对象             | 写回不会保留原文件中的注释                   |
| `cfg.optionxform`                        | 键名规范化函数（默认 `str.lower`） | 设为 `str` 可保留键名原始大小写              |
| `interpolation=None`                     | 关闭 `%` 变量插值                  | 配置含密码或 `%Y-%m-%d` 时建议关闭           |

## 5. 总结

- 新项目配置文件优先用TOML(`tomllib`读取，Python 3.11+ 内置)，有注释、强类型、原生支持嵌套结构。
- `tomllib.load` 必须传 `'rb'` 二进制文件句柄；需要写回 TOML 时再选用第三方库 `tomli-w` 或 `tomlkit`。
- 维护旧系统 INI 或需要零依赖读写配置时用 `configparser`，数值与布尔值用 `getint`/`getboolean` 读取，巧用 `DEFAULT` 减少重复。

> [!TIP] 选型建议
> 现代项目配置选 TOML；简单运维或老项目兼容选 INI；需要程序频繁读写或跨语言接口交互时选 JSON。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `tomllib.load` 必须用 `'rb'` 模式打开文件？

TOML 规范强制要求文件使用 UTF-8 编码，且不允许出现非法 UTF-8 字节或错误换行翻译。如果交给文本模式 `open(path, 'r')`，在 Windows 上默认可能按 GBK 解码并改写换行符，导致规范违背。强制 `'rb'` 让 `tomllib` 直接按标准统一解码：

```python
import tempfile
import tomllib
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / 'app.toml'
    path.write_text('[app]\nname = "demo"\n', encoding='utf-8')

    # 文本模式 'r' 传入 tomllib.load 会直接抛出 TypeError
    try:
        with open(path, 'r', encoding='utf-8') as f:
            tomllib.load(f)
    except TypeError as e:
        print('文本模式报错:', e)  # File must be opened in binary mode, ...

    # 二进制模式 'rb' 打开，由 tomllib 统一按 UTF-8 规范解码
    with open(path, 'rb') as f:
        print('二进制模式成功:', tomllib.load(f))  # {'app': {'name': 'demo'}}
```

### 6.2 为什么 `tomllib` 只支持读不支持写？

写配置文件往往涉及**保留原注释、键顺序和空白排版**，这需要完整的格式保留型 AST，设计复杂度远超只读解析器。PEP 680 决定让标准库只提供小巧稳定的只读解析器（基于 `tomli`）；若需写出 TOML，简单场景可用 `tomli-w`，要保留注释和排版则用 `tomlkit`。

### 6.3 `configparser` 为什么把键名全转成小写？

`ConfigParser` 默认把所有键名传给 `self.optionxform` 处理，而该属性默认指向 `str.lower`，让 INI 键名在历史习惯上大小写不敏感。如果需要保留大小写（例如映射环境变量名），在读取前把 `cfg.optionxform = str` 即可。

```python
import configparser

cfg = configparser.ConfigParser()
# 覆盖 optionxform 为 str，禁止把键名自动转小写
cfg.optionxform = str
cfg.read_string('[env]\nAPI_KEY = secret\n')
print(list(cfg['env'].keys()))  # ['API_KEY']
```
