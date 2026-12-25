---
outline: [2, 3]
---

# 日志 (logging)

`logging` 提供分级、可路由、可格式化的日志系统：`Logger` 产生记录，`Handler` 决定写到哪里，`Formatter` 决定长什么样,`Filter`决定收不收。库代码只获取自己的logger，不应替宿主程序做全局配置。

> [!TIP] 相关阅读
> 记录异常堆栈用 `exc_info`，异常体系见 [异常处理](/pythonBasics/basic/exceptions)；结构化日志常输出 JSON，见 [JSON 处理](/standardLibrary/textAndData/json)；日志文件路径用 [路径操作](/standardLibrary/filesAndSystem/pathlib)。

## 1. 模块概览

`print()` 只能往标准输出写一段文本：没有级别、没有时间、无法按模块关闭，也不能同时写终端和轮转文件。`logging` 把这些需求拆成可组合的组件，并且被绝大多数第三方库采用，配置一次就能收拢所有日志。

[width(14,44,42)]

| 组件      | 代表                                                  | 职责                                                   |
| :-------- | :---------------------------------------------------- | :----------------------------------------------------- |
| Logger    | `getLogger(name)`                                     | 程序调用的入口，点分名字构成 `app.db` → `app` → root。 |
| Handler   | `StreamHandler`、`FileHandler`、`RotatingFileHandler` | 决定日志写往终端、文件或轮转文件。                     |
| Formatter | `Formatter`                                           | 决定每条记录的最终文本或 JSON 结构。                   |
| Filter    | `Filter`                                              | 在记录进入 Handler 前过滤或补充字段。                  |

级别从低到高是 `DEBUG`、`INFO`、`WARNING`、`ERROR`、`CRITICAL`。Logger 和 Handler 各有一道级别门槛，**两边都放行**才会输出。Logger 默认把记录沿树向上传播（`propagate=True`），最终到达 root；这也是重复输出的常见来源。

## 2. 基础使用

### 2.1 basicConfig：脚本的最短路径

```python
import logging
# 一次性配置 root：级别门槛与输出格式；不传 filename 就写 stderr
logging.basicConfig(
    level=logging.INFO,
    # %(字段)s 引用 LogRecord 属性，不是 f-string
    format='%(asctime)s %(levelname)s %(name)s: %(message)s',
)
# 模块级 info() 等价于 root.info()
logging.info('服务启动')   # 默认输出到 stderr
```

`basicConfig()` 只在 root 还没有 handler 时生效，重复调用不会改变已有配置；Python 3.8+ 可以传 `force=True` 强制重建。不传 `level` 时 root 是 `WARNING`，所以 `info()` 默认看不到。

### 2.2 命名 Logger 与层级

项目中通常不直接调用模块级的 `logging.info()`（它全部落到全局 `root`），而是按模块名创建命名 Logger（习惯传 `__name__`），通过点号自动形成树形层级：

```python
import logging
# 点分名字构成层级：app.db 的父级是 app，再到 root
logger = logging.getLogger('app.db')   # 同名多次调用返回同一对象
logger.setLevel(logging.INFO)          # 门槛设为 INFO，DEBUG 级别低于 INFO 会被过滤
# 级别不够时直接丢弃，不会进入格式化
logger.debug('查询开始')
```

> [!TIP]命名 Logger 与层级机制主要解决三个实际问题：
>
> - **标识日志来源**：配合格式里的 `%(name)s`，每条日志都能直接定位到具体模块（例如 `app.db`、`app.auth`），排查多模块交错输出时一目了然。
> - **按模块/子树精细控噪**：`app.db` 属于 `app` 的子节点、最终归到 `root`。未单独设级别的子 Logger 会继承父级级别，也可以随时单独覆写——例如生产环境全局设为 `INFO`，排障时只把 `app.db` 调到 `DEBUG`，或把嘈杂的第三方库（如 `urllib3`）单独调高到 `WARNING`，无需改动业务代码。
> - **集中配置、随处复用**：`getLogger(name)` 是全局单例注册表，同名多次调用返回同一对象。入口文件统一给 `root` 或 `app` 配好 Handler 和格式后，子模块只需 `getLogger(__name__)` 直接写日志，记录会自动沿树向上传播（默认 `propagate=True`），不必在函数间层层传参。

### 2.3 Handler 与 Formatter

```python
import logging
logger = logging.getLogger('app.db')
logger.setLevel(logging.DEBUG)
# StreamHandler 默认写 stderr；FileHandler 才写文件
handler = logging.StreamHandler()
# Formatter 决定每条记录最终长什么样
handler.setFormatter(logging.Formatter('%(levelname)s %(message)s'))
handler.setLevel(logging.DEBUG)        # handler 也有自己的门槛
logger.addHandler(handler)
# 两级门槛都放行，记录才会被格式化并输出
logger.debug('查询开始')
```

`StreamHandler` 写到 stderr，`FileHandler` 才写文件；`Formatter` 决定每条记录的最终文本。`handler.setLevel()` 是第二道门槛，Logger 和 Handler 都放行才会输出。

### 2.4 propagate：避免重复输出

```python
import logging
# 用独立名字，避免和上一节的 logger 共用 handler
logger = logging.getLogger('app.prop')
logger.setLevel(logging.DEBUG)
handler = logging.StreamHandler()
handler.setFormatter(logging.Formatter('%(levelname)s %(message)s'))
logger.addHandler(handler)
# 子 logger 默认还会把记录交给父级 root 的 handler
logger.propagate = False               # 不再交给 root，避免重复输出
# 只由自己的 handler 输出一次，不再向上传播给 root
logger.debug('查询开始')
```

Logger 默认把记录沿树向上传播（`propagate=True`）；父级也有 handler 时，同一条日志会被写多次。`propagate=False` 只影响向上传递，不影响自己的 handler。

### 2.5 dictConfig 字典配置

```python
import logging.config
# dictConfig 用普通字典描述整棵配置树，适合从 YAML/JSON 加载
logging.config.dictConfig({
    'version': 1,                              # 配置格式版本，目前固定为 1
    'disable_existing_loggers': False,         # 保留已创建的 logger
    'formatters': {'std': {'format': '%(asctime)s %(levelname)s %(name)s %(message)s'}},
    'handlers': {
        'file': {
            # class 写完整导入路径，由配置动态实例化
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': 'app.log', 'maxBytes': 1_000_000,
            'backupCount': 3, 'encoding': 'utf-8', 'formatter': 'std',
        },
    },
    # root 指定默认级别和挂载哪些 handler
    'root': {'level': 'INFO', 'handlers': ['file']},
})
# __name__ 是当前模块名，方便按模块区分日志来源
logging.getLogger(__name__).info('写入文件')
```

`dictConfig()` 一次性替换整棵配置树，适合从 YAML/JSON 读取；老的 `fileConfig()` 读取 `.ini` 文件，语法更简单但能力有限。`disable_existing_loggers=False` 会保留已经创建的 logger，避免第三方库的 logger 被静默关闭。

### 2.6 `RotatingFileHandler` 按大小轮转

普通 `FileHandler` 会一直往同一个文件追加，服务长期运行后单个日志文件会越来越大甚至撑满磁盘。`RotatingFileHandler` 在文件达到指定大小时自动切分并清理最旧备份，从而把磁盘占用控制在可预测的上限内：

```python
import logging
from logging.handlers import RotatingFileHandler
# maxBytes 是单文件大小阈值，backupCount 是保留的旧文件份数
handler = RotatingFileHandler(
    'app.log', maxBytes=1_000_000, backupCount=3, encoding='utf-8',
)
logger = logging.getLogger('app')
# 日志先过 logger 门槛，再由 handler 写入并按大小轮转
logger.addHandler(handler); logger.setLevel(logging.INFO)
# 文件超过 maxBytes 后会自动切分，旧文件按 backupCount 保留
logger.info('写入文件')
```

- **滚动规则**：每次写入前都会检查当前文件加上新记录是否超过 `maxBytes`。一旦超出，就将历史文件依次向后改名（`app.log.2` → `app.log.3`、`app.log.1` → `app.log.2`、`app.log` → `app.log.1`，原 `app.log.3` 被覆盖删除），再新建空的 `app.log` 继续写入。磁盘上最多保留 `1 + backupCount` 个文件（当前文件 + 3 份备份），总占用上限约为 `(1 + backupCount) × maxBytes`。
- **常见注意点**：`maxBytes=0` 或 `backupCount=0` 时都不会触发轮转；切分发生在整条日志之间，不会把一条日志从中间截断；它只保证**多线程**安全，多进程同时写同一个轮转文件会在改名时冲突。按大小轮转用 `RotatingFileHandler`，按时间轮转用 `TimedRotatingFileHandler`。

### 2.7 五个日志级别与选用原则

`logging`内置了五个按严重程度递增的级别,每个级别对应一个整数值,用来决定哪些记录该放行、哪些该过滤：

[width(12,9,79)]

| 级别       | 数值 | 含义与选用原则                                                                       |
| :--------- | :--- | :----------------------------------------------------------------------------------- |
| `DEBUG`    | 10   | 详细诊断信息（变量值、分支走向、SQL 参数），只在排障或开发环境开启。                 |
| `INFO`     | 20   | 正常的业务里程碑（服务启动、定时任务完成、关键状态变更），生产环境默认级别。         |
| `WARNING`  | 30   | 预期之外但不影响继续运行的状况（配置回退默认值、重试、磁盘空间偏低），提示需要关注。 |
| `ERROR`    | 40   | 某次操作或请求失败（接口超时、单条数据解析报错），程序本身仍可继续服务。             |
| `CRITICAL` | 50   | 严重故障导致程序无法继续运行（核心依赖不可用、进程即将退出），通常需要立即告警。     |

```python
import logging

# 配置为 INFO 后，低于 INFO(20) 的 DEBUG(10) 会被直接过滤
logging.basicConfig(level=logging.INFO, format='%(levelname)s: %(message)s')
logger = logging.getLogger('app.order')

logger.debug('进入校验分支')        # 低于 INFO，不输出
logger.info('订单服务已就绪')       # 正常生命周期节点
logger.warning('库存低于安全阈值')  # 异常苗头，但仍可继续
logger.error('支付回调验签失败')    # 单次业务失败
logger.critical('数据库连接池耗尽')  # 影响整体可用性的致命故障
```

选用原则很简单：正常能跑就用 `INFO`，需要盯一下用 `WARNING`，这次失败了用 `ERROR`，整个服务快挂了用 `CRITICAL`，只在查问题时才看的内容放到 `DEBUG`。

### 2.8 异常堆栈记录：`exception` 与 `exc_info`

只写 `logger.error(f'失败: {e}')` 会丢失调用栈，线上很难定位报错行。捕获异常后应使用 `logger.exception()` 或传入 `exc_info=True`，把完整的 Traceback 一起写进日志：

```python
import logging

logger = logging.getLogger('app.calc')

try:
    result = 1 / 0
except ZeroDivisionError:
    # logger.exception() 固定以 ERROR 级别输出，并自动附带当前异常堆栈
    logger.exception('计算失败')
    # 需要用 WARNING 等其他级别附带堆栈时，显式传 exc_info=True
    logger.warning('已降级返回默认值', exc_info=True)
```

`logger.exception()` 等价于 `logger.error(..., exc_info=True)`，只能在 `except` 块里调用；如果在异常处理块之外想记录已捕获的异常对象，可以直接传 `exc_info=err`。

### 2.9 延迟格式化：占位符传参 vs f-string

记录带变量的日志时，推荐把格式化模板和参数分开传给 logger，而不是先用 f-string 拼成字符串：

```python
import logging

logger = logging.getLogger('app.auth')
logger.setLevel(logging.INFO)
uid = 10086

# 推荐：采用 %s 延迟格式化，级别被过滤时不会执行字符串拼接
logger.debug('user=%s 权限校验详情=%s', uid, {'role': 'admin'})

# 不推荐：无论 DEBUG 是否开启，f-string 都会先求值并构造新字符串
logger.debug(f'user={uid} 权限校验详情={{"role": "admin"}}')

# 线上开启 INFO 时，占位符写法还能让监控工具按模板聚合同类日志
logger.info('user=%s 登录成功', uid)
```

延迟格式化带来两个实际好处：一是**性能**，当日志因级别不够被丢弃时，不会白白执行对象转字符串和拼接开销；二是**日志聚合**，Sentry 等错误与日志平台会以原始模板 `record.msg`（如 `'user=%s 登录成功'`）作为分组依据，用 f-string 会把每个不同 `uid` 的日志拆成无数条独立事件。

## 3. 高频应用场景

### 3.1 结构化 JSON 日志

```python
import json, logging
# 继承 Formatter 并重写 format()，把记录渲染成 JSON
class JsonFormatter(logging.Formatter):
    # record 的类型注解是 LogRecord，-> str 表示返回字符串
    def format(self, record: logging.LogRecord) -> str:
        # 手动挑选要输出的字段，组成可 JSON 序列化的字典
        data = {
            'level': record.levelname,
            'message': record.getMessage(),
            'time': self.formatTime(record, '%Y-%m-%dT%H:%M:%S'),
        }
        # ensure_ascii=False 保留中文，不转成 \uXXXX
        return json.dumps(data, ensure_ascii=False)

logger = logging.getLogger('app')
handler = logging.StreamHandler()
handler.setFormatter(JsonFormatter())
logger.addHandler(handler); logger.setLevel(logging.INFO)
# 用 %s 占位并传参，格式化推迟到确实要输出时
logger.info('订单创建 order_id=%s', 42)
```

JSON 便于采集和检索，但本地阅读体验差，通常按环境切换 Formatter；`record.getMessage()` 才会把 `%s` 参数格式化成最终消息。

### 3.2 按天轮转文件

```python
import logging
from logging.handlers import TimedRotatingFileHandler
# when='midnight' 每天零点切分，backupCount 限制保留份数
handler = TimedRotatingFileHandler(
    'app.log', when='midnight', backupCount=7, encoding='utf-8',
)
logger = logging.getLogger('app')
# 多进程共用同一文件轮转会在改名时互相踩踏，需分别写文件
logger.addHandler(handler); logger.setLevel(logging.INFO)
```

按天切割、保留 7 份，适合常驻服务。多个进程同时写同一个文件并轮转，会在改名时互相踩踏，导致日志丢失；多进程应各写各的文件，或交给集中式日志采集。

### 3.3 降低第三方库噪音

```python
import logging
# getLogger() 不传名字时返回 root，可分别调整各 logger
logging.getLogger('urllib3').setLevel(logging.WARNING)   # 单独调高
# 分号可把多条简单语句写在一行，可读性差，不推荐常用
logging.getLogger().setLevel(logging.INFO)
logging.getLogger('app').setLevel(logging.DEBUG)
```

全局设 INFO，只对嘈杂的库单独调高；反过来把 root 设成 DEBUG 再逐个关闭，容易漏掉某个库。

## 4. 高频属性与函数

[width(33,22,45)]

| API                             | 用途             | 返回值与常见坑                            |
| :------------------------------ | :--------------- | :---------------------------------------- |
| `getLogger(name)`               | 获取命名 logger  | 同名返回同一对象，通常传 `__name__`       |
| `basicConfig()`                 | 快速配置 root    | 已有 handler 时无效，必要时 `force=True`  |
| `setLevel()`                    | 设置级别         | Logger 与 Handler 两级都要放行            |
| `StreamHandler` / `FileHandler` | 终端 / 文件输出  | 文件要显式 `encoding='utf-8'`             |
| `RotatingFileHandler`           | 按大小轮转       | 设置 `maxBytes` 和 `backupCount`          |
| `TimedRotatingFileHandler`      | 按时间轮转       | 多进程写同一文件会冲突                    |
| `Formatter`                     | 定义输出格式     | 字段名写错运行时才报错                    |
| `Filter`                        | 过滤或补充字段   | 过滤越早，格式化开销越小                  |
| `dictConfig()`                  | 字典配置整棵树   | 适合从 YAML/JSON 加载                     |
| `fileConfig()`                  | ini 配置         | 老项目常见，功能少于 dictConfig           |
| `DEBUG` ~ `CRITICAL`            | 五个标准日志级别 | 数值 10 ~ 50，按严重程度选用              |
| `logger.exception(msg, *args)`  | 记录异常与堆栈   | 固定 `ERROR` 级别，仅在 `except` 块中调用 |
| `exc_info=True`                 | 附带异常堆栈     | 可用于任意日志级别，也可直接传异常对象    |
| `logger.info('k=%s', v)`        | 延迟格式化传参   | 被过滤时不拼接，且便于监控按模板聚合      |

## 5. 总结

- Logger 产生记录，Handler 决定去向，Formatter 决定格式，Filter 决定取舍。
- 级别是 Logger 与 Handler 的双重门槛，任一处过高都会看不到日志。
- 脚本可以用 `basicConfig()`；库代码只 `getLogger(__name__)`，加 `NullHandler`。
- 复杂项目用 `dictConfig()` 集中配置；多进程写文件避免共享轮转，结构化日志按环境选 Formatter。

> [!TIP] 选型建议
> 任何需要保留运行痕迹的程序都该用 `logging`；临时调试才用 `print()`；库代码只 `getLogger(__name__)` 并加 `NullHandler`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么每条日志打印了两次？

- **向上传播导致父子重复输出（最常见）**：Logger 默认 `propagate=True`。如果你给子 Logger（如 `app`）挂了一个 `StreamHandler`，同时 `root` 也通过 `basicConfig()` 或 Web/测试框架挂了 `StreamHandler`，同一条记录会先被 `app` 自己的 Handler 输出一遍，再沿树向上传播到 `root` 再输出一遍。解决方法二选一：**把 Handler 统一只配在 `root`（推荐）**，子 Logger 不单独挂 Handler；若该 Logger 确实需要独立格式或独立文件，则设置 `logger.propagate = False` 阻断向上传播。
- **对同一个 Logger 反复调用 `addHandler()`**：`getLogger('app')` 每次返回的都是同一个全局对象。把 `addHandler()` 写在会被重复调用的函数里，或在交互式环境/热重载中多次运行初始化代码，会给同一个 Logger 叠加多个 Handler，调一次就多打一遍。应在程序入口只初始化一次，或添加前先判断 `if not logger.handlers:`。

```python
import logging

# 模拟宿主程序已经给 root 配好了一个 StreamHandler
logging.basicConfig(level=logging.INFO, format='[root] %(message)s')

logger = logging.getLogger('app.dup')
logger.setLevel(logging.INFO)

# 1. 避免在重复执行的函数里反复 addHandler（同名 logger 是全局单例）
if not logger.handlers:
    h = logging.StreamHandler()
    h.setFormatter(logging.Formatter('[app] %(message)s'))
    logger.addHandler(h)

# 2. 若不关闭传播，下面这行会同时触发 [app] 和 [root] 各打一次
logger.propagate = False       # 阻断向上传播，只由自己的 handler 输出一次
logger.info('只输出一次')      # stderr 输出：[app] 只输出一次
```

### 6.2 库代码为什么不能调用 basicConfig？

`basicConfig()` 会修改全局 `root`，库在被 `import` 时调用会抢占或覆盖宿主应用的日志配置。库代码只应通过 `getLogger(__name__)` 记录日志，并在顶层包挂载 `NullHandler()`：宿主未配置时静默丢弃，宿主配置后仍会沿 `propagate=True` 正常输出。

```python
import logging

# 库代码（通常写在顶层包的 __init__.py）：只声明命名 logger 并挂 NullHandler
lib_logger = logging.getLogger('mylib')
lib_logger.addHandler(logging.NullHandler())

# 1. 宿主未配置日志时：NullHandler 静默吸收，不会触发 lastResort 刷屏 stderr
lib_logger.warning('重试第 1 次')

# 2. 宿主按需配置 root 后，库日志仍会沿树向上传播，按宿主格式正常输出
logging.basicConfig(level=logging.WARNING, format='%(name)s-%(levelname)s: %(message)s')
lib_logger.warning('重试第 2 次')   # stderr 输出：mylib - WARNING: 重试第 2 次
```

### 6.3 为什么设置了 level 还是看不到日志？

Logger 和 Handler 各有一道级别门槛，且 `basicConfig()` 在已有 handler 时不生效。检查两者的 `level`，必要时用 `force=True` 重建 root。

```python
import logging
logger = logging.getLogger('app')
logger.setLevel(logging.DEBUG)
# handler 默认级别为 NOTSET（全部放行）；若曾调高为 INFO/WARNING，需同步调低才会放行 debug
handler = logging.StreamHandler()
handler.setLevel(logging.DEBUG)
logger.addHandler(handler)
```
