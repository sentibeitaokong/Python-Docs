---
outline: [2, 3]
---

# 日志 (logging)

`logging` 提供分级、可路由、可格式化的日志系统：`Logger` 产生记录，`Handler` 决定写到哪里，`Formatter` 决定长什么样，`Filter` 决定收不收。库代码只获取自己的 logger，不应替宿主程序做全局配置。

> [!TIP] 相关阅读
> 记录异常堆栈用 `exc_info`，异常体系见 [异常处理](/pythonBasics/basic/exceptions)；结构化日志常输出 JSON，见 [JSON 处理](/pythonBasics/standardLibrary/json)；日志文件路径用 [路径操作](/pythonBasics/standardLibrary/pathlib)。

## 1. 模块概览

`print()` 只能往标准输出写一段文本：没有级别、没有时间、无法按模块关闭，也不能同时写终端和轮转文件。`logging` 把这些需求拆成可组合的组件，并且被绝大多数第三方库采用，配置一次就能收拢所有日志。

- **Logger**：程序调用的入口，用点分名字构成树（`app.db` → `app` → root）。
- **Handler**：输出目标，如 `StreamHandler`、`FileHandler`、`RotatingFileHandler`。
- **Formatter**：把 `LogRecord` 渲染成一行文本或 JSON。
- **Filter**：在记录进入 handler 前做过滤或补充字段。

级别从低到高是 `DEBUG`、`INFO`、`WARNING`、`ERROR`、`CRITICAL`。Logger 和 Handler 各有一道级别门槛，**两边都放行**才会输出。Logger 默认把记录沿树向上传播（`propagate=True`），最终到达 root；这也是重复输出的常见来源。

**该用**：任何需要保留运行痕迹、排查线上问题的程序。**别用**：临时调试的 `print()`、库代码里的 `basicConfig()`；库只应 `getLogger(__name__)` 并加 `NullHandler`。

## 2. 基础使用

### 2.1 basicConfig：脚本的最短路径

```python
import logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s %(levelname)s %(name)s: %(message)s',
)
logging.info('服务启动')   # 默认输出到 stderr
```

`basicConfig()` 只在 root 还没有 handler 时生效，重复调用不会改变已有配置；Python 3.8+ 可以传 `force=True` 强制重建。不传 `level` 时 root 是 `WARNING`，所以 `info()` 默认看不到。

### 2.2 命名 Logger、Handler 与 propagate

```python
import logging
logger = logging.getLogger('app.db')   # 同名多次调用返回同一对象
logger.setLevel(logging.DEBUG)

handler = logging.StreamHandler()
handler.setFormatter(logging.Formatter('%(levelname)s %(message)s'))
handler.setLevel(logging.DEBUG)        # handler 也有自己的门槛
logger.addHandler(handler)
logger.propagate = False               # 不再交给 root，避免重复输出
logger.debug('查询开始')
```

Logger 按点分名字组成层级，子 logger 默认把记录交给父级 handler。`propagate=False` 只影响向上传递，不影响自己的 handler。级别判断发生在记录产生时，`logger.debug()` 被过滤掉的开销远小于格式化字符串。

### 2.3 dictConfig 与文件轮转

```python
import logging.config
logging.config.dictConfig({
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {'std': {'format': '%(asctime)s %(levelname)s %(name)s %(message)s'}},
    'handlers': {
        'file': {
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': 'app.log', 'maxBytes': 1_000_000,
            'backupCount': 3, 'encoding': 'utf-8', 'formatter': 'std',
        },
    },
    'root': {'level': 'INFO', 'handlers': ['file']},
})
logging.getLogger(__name__).info('写入文件')
```

`dictConfig()` 一次性替换整棵配置树，适合从 YAML/JSON 读取；老的 `fileConfig()` 读取 `.ini` 文件，语法更简单但能力有限。`disable_existing_loggers=False` 会保留已经创建的 logger，避免第三方库的 logger 被静默关闭。按大小轮转用 `RotatingFileHandler`，按时间轮转用 `TimedRotatingFileHandler`。

## 3. 高频应用场景

### 3.1 结构化 JSON 日志

```python
import json, logging
class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        data = {
            'level': record.levelname,
            'message': record.getMessage(),
            'time': self.formatTime(record, '%Y-%m-%dT%H:%M:%S'),
        }
        return json.dumps(data, ensure_ascii=False)

logger = logging.getLogger('app')
handler = logging.StreamHandler()
handler.setFormatter(JsonFormatter())
logger.addHandler(handler); logger.setLevel(logging.INFO)
logger.info('订单创建 order_id=%s', 42)
```

JSON 便于采集和检索，但本地阅读体验差，通常按环境切换 Formatter；`record.getMessage()` 才会把 `%s` 参数格式化成最终消息。

### 3.2 按天轮转文件

```python
import logging
from logging.handlers import TimedRotatingFileHandler
handler = TimedRotatingFileHandler(
    'app.log', when='midnight', backupCount=7, encoding='utf-8',
)
logger = logging.getLogger('app')
logger.addHandler(handler); logger.setLevel(logging.INFO)
```

按天切割、保留 7 份，适合常驻服务。多个进程同时写同一个文件并轮转，会在改名时互相踩踏，导致日志丢失；多进程应各写各的文件，或交给集中式日志采集。

### 3.3 降低第三方库噪音

```python
import logging
logging.getLogger('urllib3').setLevel(logging.WARNING)   # 单独调高
logging.getLogger().setLevel(logging.INFO); logging.getLogger('app').setLevel(logging.DEBUG)
```

全局设 INFO，只对嘈杂的库单独调高；反过来把 root 设成 DEBUG 再逐个关闭，容易漏掉某个库。

## 4. 高频属性与函数

[width(37,20,43)]

| API                             | 用途            | 要点与坑                                 |
| :------------------------------ | :-------------- | :--------------------------------------- |
| `getLogger(name)`               | 获取命名 logger | 同名返回同一对象，通常传 `__name__`      |
| `basicConfig()`                 | 快速配置 root   | 已有 handler 时无效，必要时 `force=True` |
| `setLevel()`                    | 设置级别        | Logger 与 Handler 两级都要放行           |
| `StreamHandler` / `FileHandler` | 终端 / 文件输出 | 文件要显式 `encoding='utf-8'`            |
| `RotatingFileHandler`           | 按大小轮转      | 设置 `maxBytes` 和 `backupCount`         |
| `TimedRotatingFileHandler`      | 按时间轮转      | 多进程写同一文件会冲突                   |
| `Formatter`                     | 定义输出格式    | 字段名写错运行时才报错                   |
| `Filter`                        | 过滤或补充字段  | 过滤越早，格式化开销越小                 |
| `dictConfig()`                  | 字典配置整棵树  | 适合从 YAML/JSON 加载                    |
| `fileConfig()`                  | ini 配置        | 老项目常见，功能少于 dictConfig          |

## 5. 总结

- Logger 产生记录，Handler 决定去向，Formatter 决定格式，Filter 决定取舍。
- 级别是 Logger 与 Handler 的双重门槛，任一处过高都会看不到日志。
- 脚本可以用 `basicConfig()`；库代码只 `getLogger(__name__)`，加 `NullHandler`。
- 复杂项目用 `dictConfig()` 集中配置；多进程写文件避免共享轮转，结构化日志按环境选 Formatter。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么每条日志打印了两次？

logger 自己挂了 handler，又把记录传播给 root，而 root 也有 handler，同一条记录被写了两遍。设置 `propagate=False`，或者只给 root 配 handler。

```python
import logging; logger = logging.getLogger('app')
logger.addHandler(logging.StreamHandler())
logger.propagate = False   # 不再交给 root
```

### 6.2 库代码为什么不能调用 basicConfig？

`basicConfig()` 改的是全局 root，库在 import 时调用会覆盖宿主的日志配置，还可能重复添加 handler。库只获取自己的 logger 并加 `NullHandler`，把配置权留给应用。

```python
import logging
logger = logging.getLogger(__name__)
logger.addHandler(logging.NullHandler())  # 没有配置时静默丢弃
```

### 6.3 为什么设置了 level 还是看不到日志？

Logger 和 Handler 各有一道级别门槛，且 `basicConfig()` 在已有 handler 时不生效。检查两者的 `level`，必要时用 `force=True` 重建 root。

```python
import logging; logger = logging.getLogger('app'); logger.setLevel(logging.DEBUG)
handler = logging.StreamHandler(); handler.setLevel(logging.DEBUG)  # 少这一行，debug 仍被丢弃
```
