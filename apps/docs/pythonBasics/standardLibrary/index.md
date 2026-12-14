---
outline: [2, 3]
---

# Python 标准库总览 (Standard Library)

标准库是随 Python 解释器一起安装、不需要 `pip install` 就能导入的模块集合。它覆盖文件、时间、序列化、正则、并发、日志、命令行等日常任务，是把 Python 当作“**自带工具箱的语言**”来用的基础。

> [!TIP] 相关阅读
> 导入机制与包的搜索路径见 [模块与包](/pythonBasics/basic/modulesAndPackages)；用标准库写脚本前先准备隔离环境，见 [虚拟环境](/pythonBasics/basic/virtualEnvironments)；异常处理与资源释放分别见 [异常处理](/pythonBasics/basic/exceptions) 和 [上下文管理器](/pythonBasics/functions/contextManagers)。

## 1. 什么是标准库

标准库（standard library）指 CPython 发行版自带的模块和包。它们和解释器一起安装、一起升级，导入时不产生额外依赖；但不同 Python 版本可用的模块和 API 会有差异。

[width(13,30,16,41)]

| 类别     | 例子                    | 获取方式      | 说明                                   |
| :------- | :---------------------- | :------------ | :------------------------------------- |
| 内置函数 | `len`、`print`、`open`  | 无需导入      | 由解释器直接提供，是最底层的一层。     |
| 内置类型 | `list`、`dict`、`str`   | 无需导入      | 语法层面可用，方法由类型自身提供。     |
| 标准库   | `os`、`json`、`asyncio` | `import`      | 随解释器安装，版本与解释器绑定。       |
| 第三方库 | `requests`、`numpy`     | `pip install` | 单独发布、单独升级，需要自己管理依赖。 |

## 2. 标准库的常见分类

按日常任务可以把标准库粗分为几类。同一个模块可能横跨多类，例如 `os` 既管文件也管环境变量，这里按最常用的场景归类：

[width(18,46,36)]

| 分类           | 代表模块                                                                | 典型任务                                               |
| :------------- | :---------------------------------------------------------------------- | :----------------------------------------------------- |
| 文件与系统     | `os`、`sys`、`pathlib`、`shutil`、`tempfile`、`io`、`zipfile`、`gzip`   | 路径拼接、目录遍历、文件与内存流读写、归档与流式压缩。 |
| 文本与数据     | `json`、`csv`、`pickle`、`base64`、`re`、`urllib`、`sqlite3`、`tomllib` | 序列化、表格与配置读写、正则、URL、嵌入式关系数据库。  |
| 容器与函数工具 | `collections`、`itertools`、`functools`                                 | 高级容器、惰性迭代组合与高阶函数缓存。                 |
| 时间与数学     | `datetime`、`time`、`math`、`decimal`、`random`、`uuid`、`hashlib`      | 时区时间计算、精确小数、安全随机、唯一标识与摘要校验。 |
| 并发与进程     | `threading`、`multiprocessing`、`asyncio`、`contextvars`、`subprocess`  | 线程、多进程、异步 I/O、协程上下文隔离、调用外部命令。 |
| 日志与命令行   | `logging`、`argparse`                                                   | 分级日志、参数解析、CLI 工具。                         |
| 语言工具       | `contextlib`、`dataclasses`、`enum`、`typing`、`inspect`、`unittest`    | 上下文管理、数据类、枚举、类型注解、签名自省与单测。   |

> [!IMPORTANT]
> 还有部分低频或特定领域模块没有单独成篇，例如 `socket`、`http.server`、`statistics`、`fractions`、`xml.etree`。需要时查官方文档即可，本模块优先覆盖日常开发与后端/AI 工程出现频率最高的一批。

## 3. 如何导入与探索标准库

最推荐的写法是 `import module`，再用模块名限定访问。这样名字来源清晰，也不会被 `from ... import name` 的“**复制绑定**”影响：

```python
import json
from pathlib import Path

# json.loads 把 JSON 字符串解析成 Python 对象（这里是 dict）
data = json.loads('{"name": "Ada"}')
print(data['name'])       # Ada
# Path 把路径字符串包装成对象，.stem 取不带扩展名的文件名
print(Path('a.txt').stem) # a
```

`dir()`、`help()` 和 `__doc__` 是最快的离线探索方式。交互式环境里可以先用 `dir(module)` 看有哪些名字，再对具体对象调用 `help()`：

```python
import json

# 列表推导式筛掉下划线开头的内部名字，再用切片取前 10 个
print([name for name in dir(json) if not name.startswith('_')][:10])
help(json.dumps)          # 查看签名与说明，交互式环境里会分页显示
print(json.__doc__[:40])  # __doc__ 是模块文档字符串，[:40] 取前 40 个字符
```

命令行里可以用 `pydoc` 直接查文档，不需要联网：

```bash
# -m 把模块当脚本运行；pydoc 是 Python 自带的离线文档工具
python -m pydoc json
python -m pydoc -b        # 启动本地文档服务器，浏览器里浏览
```

> [!TIP]
> 标准库文档与当前解释器版本绑定。判断某个 API 能不能用，优先在运行时检查 `sys.version_info`，而不是凭记忆：
>
> ```py
> import sys
>
> # sys.version_info 是可比较的版本元组，只有 3.12+ 才有 batched
> if sys.version_info >= (3, 12):
>     from itertools import batched
> ```

## 4. 标准库与第三方库怎么选

标准库的优势是零依赖、稳定、跨平台；第三方库通常在易用性、性能或功能完整度上更强。选型时先问三个问题：任务是否简单稳定、是否值得引入依赖、团队是否愿意维护升级。

[width(15,22,29,34)]

| 任务        | 标准库                 | 常用第三方              | 建议                                                   |
| :---------- | :--------------------- | :---------------------- | :----------------------------------------------------- |
| HTTP 客户端 | `urllib.request`       | `requests`、`httpx`     | 简单请求可用标准库；需要连接池、重试、会话时选第三方。 |
| 命令行工具  | `argparse`             | `click`、`typer`        | 参数少用 `argparse`；复杂 CLI 用 `typer` 更省代码。    |
| 日志        | `logging`              | `structlog`、`loguru`   | 需要结构化日志时再引入第三方，底层仍常接 `logging`。   |
| 数据处理    | `csv`、`json`          | `pandas`、`polars`      | 小数据用标准库；大规模表格分析用 DataFrame 工具。      |
| 日期时间    | `datetime`、`zoneinfo` | `dateutil`、`pendulum`  | 基础计算用标准库；复杂时区/自然语言解析用第三方。      |
| 异步 HTTP   | `asyncio`              | `aiohttp`、`httpx`      | `asyncio` 提供底座，具体协议客户端通常选第三方。       |
| 环境与依赖  | `venv`                 | `uv`、`poetry`、`conda` | 标准库能隔离环境；依赖求解与锁文件交给专业工具。       |
| 测试        | `unittest`             | `pytest`                | 新项目基本默认 `pytest`，语法更简洁、生态更好。        |

> [!WARNING]
> 不要为了“**少一个依赖**”把标准库用成脚手架。标准库适合胶水代码和小工具；需要复杂协议、性能优化或长期维护时，成熟的第三方库通常更划算。

## 5. 文档索引

[width(13,14,33,40)]

| 分类           | 文档                                                                                          | 一句话说明                                     | 高频 API                                                  |
| :------------- | :-------------------------------------------------------------------------------------------- | :--------------------------------------------- | :-------------------------------------------------------- |
| 文件与系统     | [os](/pythonBasics/standardLibrary/filesAndSystem/os)                                         | 环境变量、工作目录、目录遍历与 `os.path`。     | `environ`、`getcwd`、`walk`、`path.join`                  |
| 文件与系统     | [sys](/pythonBasics/standardLibrary/filesAndSystem/sys)                                       | 解释器信息、命令行参数、模块路径与标准流。     | `argv`、`path`、`modules`、`version_info`                 |
| 文件与系统     | [pathlib](/pythonBasics/standardLibrary/filesAndSystem/pathlib)                               | 面向对象的路径操作，跨平台拼接与文件读写。     | `Path`、`/`、`read_text`、`glob`、`resolve`               |
| 文件与系统     | [shutil](/pythonBasics/standardLibrary/filesAndSystem/shutil)                                 | 高层文件复制、移动、删除与打包解包。           | `copy2`、`copytree`、`rmtree`、`make_archive`             |
| 文件与系统     | [tempfile](/pythonBasics/standardLibrary/filesAndSystem/tempfile)                             | 安全的临时文件与临时目录。                     | `TemporaryDirectory`、`NamedTemporaryFile`                |
| 文件与系统     | [io](/pythonBasics/standardLibrary/filesAndSystem/io)                                         | 真实文件流 `open()` 与内存文本/二进制流。      | `open`、`StringIO`、`BytesIO`、`seek`                     |
| 文件与系统     | [glob](/pythonBasics/standardLibrary/filesAndSystem/glob)                                     | 用通配符按文件名查找路径。                     | `glob`、`iglob`、`escape`                                 |
| 文件与系统     | [zipfile、tarfile & gzip](/pythonBasics/standardLibrary/filesAndSystem/archiveAndCompression) | 压缩归档精细读写、内存解包与 `.gz` 流式处理。  | `ZipFile`、`gzip.open`、`tarfile.open`                    |
| 文本与数据     | [json](/pythonBasics/standardLibrary/textAndData/json)                                        | JSON 编解码与配置文件读写。                    | `dumps`、`loads`、`dump`、`load`                          |
| 文本与数据     | [csv](/pythonBasics/standardLibrary/textAndData/csv)                                          | CSV 流式读写与 `DictReader` / `DictWriter`。   | `reader`、`writer`、`DictReader`                          |
| 文本与数据     | [pickle](/pythonBasics/standardLibrary/textAndData/pickle)                                    | Python 对象序列化与缓存。                      | `dump`、`load`、`dumps`、`loads`                          |
| 文本与数据     | [base64](/pythonBasics/standardLibrary/textAndData/base64)                                    | 二进制转 ASCII 编码。                          | `b64encode`、`b64decode`、`urlsafe_*`                     |
| 文本与数据     | [re](/pythonBasics/standardLibrary/textAndData/re)                                            | 正则匹配、提取、替换与预编译。                 | `search`、`findall`、`sub`、`compile`                     |
| 文本与数据     | [urllib](/pythonBasics/standardLibrary/textAndData/urllib)                                    | URL 拆分拼接、查询参数编码与基础 HTTP 请求。   | `urlparse`、`urlencode`、`urljoin`、`urlopen`             |
| 文本与数据     | [sqlite3](/pythonBasics/standardLibrary/textAndData/sqlite3)                                  | 零配置嵌入式关系数据库与参数化查询。           | `connect`、`execute`、`executemany`、`Row`                |
| 文本与数据     | [tomllib & configparser](/pythonBasics/standardLibrary/textAndData/tomllibAndConfigparser)    | 读取 TOML 配置与读写 INI 配置文件。            | `tomllib.load`、`ConfigParser`、`getint`                  |
| 容器与函数工具 | [collections](/pythonBasics/standardLibrary/textAndData/collections)                          | `Counter`、`deque`、`defaultdict` 等容器扩展。 | `Counter`、`defaultdict`、`deque`、`namedtuple`           |
| 容器与函数工具 | [itertools](/pythonBasics/standardLibrary/textAndData/itertools)                              | 惰性迭代器组合、切片、分组与笛卡尔积。         | `chain`、`islice`、`groupby`、`product`                   |
| 容器与函数工具 | [functools](/pythonBasics/standardLibrary/textAndData/functools)                              | 缓存、偏函数、装饰器辅助与单分派。             | `lru_cache`、`wraps`、`partial`、`reduce`                 |
| 时间与数学     | [datetime](/pythonBasics/standardLibrary/timeAndMath/datetime)                                | 日期时间、时区、格式化与时间差。               | `datetime`、`timedelta`、`strftime`、`zoneinfo`           |
| 时间与数学     | [time](/pythonBasics/standardLibrary/timeAndMath/time)                                        | 时间戳、单调时钟、睡眠与格式化。               | `time`、`monotonic`、`sleep`、`strftime`                  |
| 时间与数学     | [math](/pythonBasics/standardLibrary/timeAndMath/math)                                        | 数值计算、取整、对数与组合数学。               | `sqrt`、`floor`、`isclose`、`prod`                        |
| 时间与数学     | [random](/pythonBasics/standardLibrary/timeAndMath/random)                                    | 伪随机数、抽样、洗牌与可复现实验。             | `random`、`randint`、`choice`、`shuffle`                  |
| 时间与数学     | [hashlib](/pythonBasics/standardLibrary/timeAndMath/hashlib)                                  | 哈希摘要、文件校验与安全相关说明。             | `sha256`、`md5`、`file_digest`、`hexdigest`               |
| 时间与数学     | [decimal](/pythonBasics/standardLibrary/timeAndMath/decimal)                                  | 十进制精确运算与可控舍入模式。                 | `Decimal`、`quantize`、`ROUND_HALF_UP`、`localcontext`    |
| 时间与数学     | [uuid & secrets](/pythonBasics/standardLibrary/timeAndMath/uuidAndSecrets)                    | 唯一标识生成与密码学安全随机数/令牌。          | `uuid4`、`uuid5`、`token_urlsafe`、`compare_digest`       |
| 并发与进程     | [threading](/pythonBasics/standardLibrary/concurrency/threading)                              | 线程、锁与线程池，适合 I/O 密集任务。          | `Thread`、`Lock`、`Event`、`ThreadPoolExecutor`           |
| 并发与进程     | [multiprocessing](/pythonBasics/standardLibrary/concurrency/multiprocessing)                  | 多进程绕过 GIL 与统一线程池/进程池执行器。     | `Process`、`Queue`、`ProcessPoolExecutor`、`as_completed` |
| 并发与进程     | [asyncio](/pythonBasics/standardLibrary/concurrency/asyncio)                                  | 事件循环、协程并发与异步 I/O。                 | `run`、`create_task`、`gather`、`TaskGroup`               |
| 并发与进程     | [contextvars](/pythonBasics/standardLibrary/concurrency/contextvars)                          | 异步协程级隔离的隐式上下文状态与链路追踪。     | `ContextVar`、`get`、`set`、`reset`、`copy_context`       |
| 并发与进程     | [subprocess](/pythonBasics/standardLibrary/concurrency/subprocess)                            | 调用外部命令、捕获输出与退出码。               | `run`、`Popen`、`check_output`、`communicate`             |
| 日志与命令行   | [logging](/pythonBasics/standardLibrary/loggingAndCli/logging)                                | 分级日志、Handler、格式化与轮转。              | `getLogger`、`basicConfig`、`dictConfig`                  |
| 日志与命令行   | [argparse](/pythonBasics/standardLibrary/loggingAndCli/argparse)                              | 命令行参数解析与子命令。                       | `ArgumentParser`、`add_argument`、`subparsers`            |
| 语言工具       | [contextlib](/pythonBasics/standardLibrary/languageTools/contextlib)                          | 上下文管理器、忽略异常与资源栈。               | `contextmanager`、`suppress`、`ExitStack`                 |
| 语言工具       | [dataclasses](/pythonBasics/standardLibrary/languageTools/dataclasses)                        | 自动生成初始化、打印与比较的数据类。           | `dataclass`、`field`、`asdict`、`replace`                 |
| 语言工具       | [enum](/pythonBasics/standardLibrary/languageTools/enum)                                      | 有名字的有限常量与位标志。                     | `Enum`、`IntEnum`、`Flag`、`auto`                         |
| 语言工具       | [typing](/pythonBasics/standardLibrary/languageTools/typing)                                  | 类型注解与静态检查辅助类型。                   | `Optional`、`Literal`、`TypedDict`、`Protocol`            |
| 语言工具       | [inspect](/pythonBasics/standardLibrary/languageTools/inspect)                                | 运行时签名解析、协程判定与文档提取。           | `signature`、`Parameter`、`iscoroutinefunction`、`getdoc` |
| 语言工具       | [copy](/pythonBasics/standardLibrary/languageTools/copy)                                      | 浅复制与深复制。                               | `copy`、`deepcopy`                                        |
| 语言工具       | [unittest](/pythonBasics/standardLibrary/languageTools/unittest)                              | 标准库单元测试框架与 Mock 替身。               | `TestCase`、`subTest`、`Mock`、`patch`                    |

## 6. 总结

- 标准库是零依赖的基线能力，适合脚本、胶水代码、小工具和需要长期稳定的基础层。
- 日常最常用的是文件（`pathlib` / `os` / `shutil`）、数据（`json` / `csv` / `re` / `collections`）、时间（`datetime`）和日志（`logging`）。
- 并发选型先看任务类型：I/O 密集用 `threading` 或 `asyncio`，CPU 密集考虑 `multiprocessing`，调用外部程序用 `subprocess`。
- 标准库遵循向后兼容策略，但不是永不变化：废弃分阶段进行，删除通常会跨多个版本，并用 `DeprecationWarning` 提前提示。
- 遇到需要复杂协议、性能优化或更友好的 API 时，优先选成熟第三方库；标准库负责兜底和基础设施。

## 7. 常见问题 (FAQ) 与 避坑指南

### 7.1 内置函数、内置类型和标准库是什么关系？

内置函数和内置类型由解释器直接提供（挂载在 `builtins` 模块下），不需要导入；标准库是需要 `import` 的模块集合。已加载的模块（包括标准库、第三方库与 `builtins`）会缓存在 `sys.modules` 中，而所有标准库模块名则列在 `sys.stdlib_module_names` 中。

```python
import sys

# dir(__builtins__) 列出内置名字；stdlib_module_names 是标准库模块名集合
print('len' in dir(__builtins__))          # 内置函数
print('json' in sys.stdlib_module_names)   # 标准库
```

### 7.2 标准库会不会被删除或改名？

会，但流程很保守。标准库遵循 PEP 387 的向后兼容策略，废弃通常先发 `DeprecationWarning`，保留多个版本后才移除。跨大版本升级时，先看官方 “**What's New**” 的 Removed 部分，再跑测试确认。

```py
import warnings

# filterwarnings 按类别设置过滤规则：这里把废弃警告升级为异常
warnings.filterwarnings('error', category=DeprecationWarning)
# 在测试里把废弃警告变成错误，提前发现将来会失效的用法
```

### 7.3 为什么推荐 `import module` 而不是 `from module import *`？

`import module` 让名字来源清晰，也不会因为模块内部重新绑定而拿到旧值；`from module import *` 会污染命名空间，还可能覆盖同名变量。需要短名字时用别名：

```python
import json as js          # as 给模块起别名，之后用 js 访问
from pathlib import Path   # from 只导入指定名字，不用再加模块前缀

print(js.dumps({'a': 1}))  # dumps 把 Python 对象转成 JSON 字符串 → {"a": 1}
print(Path('x.txt').suffix)  # suffix 取扩展名 .txt
```

### 7.4 标准库能直接用于生产吗？

可以，但要把版本和安全更新纳入流程。标准库的安全修复随 Python 补丁版本发布，使用已停止维护的 Python 版本就拿不到修复；锁定生产环境的 Python 小版本，并定期升级。

```bash
python --version
# -c 直接执行后面这段代码，适合在命令行里临时检查
python -c "import sys; print(sys.version_info)"
```

### 7.5 虚拟环境会影响标准库吗？

不会。虚拟环境只隔离 `site-packages` 里的第三方包，标准库仍然来自创建该环境时使用的解释器。换 Python 版本要重建虚拟环境，标准库的可用模块也会随之变化。

```bash
python3.12 -m venv .venv   # 用指定版本创建隔离环境到 .venv 目录
.venv/bin/python -c "import sys; print(sys.version)"  # 用环境内的解释器
```
