---
outline: [2, 3]
---

# 嵌入式数据库 (sqlite3)

`sqlite3` 是 Python 内置的关系型数据库模块，底层直接嵌入 SQLite 引擎。无需安装独立数据库服务，一个普通文件就是完整数据库，既适合本地缓存、桌面工具和小型脚本，也适合在测试里用 `:memory:` 内存库快速跑 SQL。

> [!TIP] 相关阅读
> 表格文件导入见 [CSV 读写](/pythonBasics/standardLibrary/textAndData/csv)；资源自动关闭见 [上下文管理 (contextlib)](/pythonBasics/standardLibrary/languageTools/contextlib)；多线程并发见 [多线程 (threading)](/pythonBasics/standardLibrary/concurrency/threading)；数据库文件路径管理见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)。

## 1. 模块概览

相比 JSON 或 CSV，`sqlite3` 提供索引、聚合查询、约束检查和 ACID 事务，且不需要启动守护进程。数据库本身就是一个跨平台的单文件，复制文件即备份；传入 `':memory:'` 则完全在内存中运行，连接关闭后自动销毁。

[width(18,36,46)]

| 核心概念     | 说明                           | 常见场景                               |
| :----------- | :----------------------------- | :------------------------------------- |
| `Connection` | 表示一次数据库连接，管理事务   | 控制提交（commit）、回滚与关闭连接     |
| `Cursor`     | 执行 SQL 并逐行获取查询结果    | `execute`、`executemany`、`fetchall`   |
| `Row`        | 替代默认元组，支持按列名访问行 | 避免用 `row[0]`、`row[1]` 硬编码索引   |
| `:memory:`   | 纯内存临时数据库               | 单元测试、一次性数据清洗与临时聚合分析 |

## 2. 基础使用

### 2.1 连接数据库与游标

`sqlite3.connect` 返回连接对象；文件不存在时会自动创建。简单场景可以直接调用 `conn.execute(...)`（内部会自动创建临时游标），也可以显式用 `conn.cursor()` 操作。

```python
import sqlite3

# 传入 ':memory:' 创建内存库；换成本地路径如 'app.db' 则持久化到文件
conn = sqlite3.connect(':memory:')
cur = conn.cursor()
# 执行建表语句，IF NOT EXISTS 避免重复建表报错
cur.execute('CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, age INTEGER)')
conn.commit()  # 显式提交变更
conn.close()   # 使用完毕关闭连接，释放文件句柄
```

### 2.2 参数化查询：`?` 与 `:name` 占位符

向 SQL 传参时必须使用占位符，由数据库驱动安全绑定参数，彻底杜绝 SQL 注入。位置参数用 `?`（传元组或列表），命名参数用 `:name`（传字典）；批量写入用 `executemany`。

```python
import sqlite3

conn = sqlite3.connect(':memory:')
conn.execute('CREATE TABLE users (name TEXT, age INTEGER)')
# 位置占位符 ?，单元素元组别忘了末尾逗号；executemany 批量写入多行
rows = [('张三', 30), ('李四', 28)]
conn.executemany('INSERT INTO users (name, age) VALUES (?, ?)', rows)
# 命名占位符 :name，直接传字典，字段多时可读性更好
conn.execute('INSERT INTO users (name, age) VALUES (:name, :age)', {'name': '王五', 'age': 25})
conn.commit()
print(conn.execute('SELECT name, age FROM users WHERE age >= ?', (28,)).fetchall())
# [('张三', 30), ('李四', 28)]
conn.close()
```

### 2.3 事务与 `with conn:` 上下文管理器

连接对象支持 `with conn:`：代码块正常结束时自动 `commit`，抛出异常时自动 `rollback`。但要注意 **`with conn:` 不会关闭连接**，需要显式 `conn.close()`，或搭配 `contextlib.closing` 自动关闭。

```python
from contextlib import closing
import sqlite3

# closing(connect(...)) 负责退出时自动 close；内层 with conn 负责提交或回滚
with closing(sqlite3.connect(':memory:')) as conn:
    with conn:
        conn.execute('CREATE TABLE accounts (name TEXT, balance INTEGER)')
        conn.execute('INSERT INTO accounts VALUES (?, ?)', ('A', 100))
        # 若此处抛异常，整个 with conn 块内的写入都会自动回滚
    print(conn.execute('SELECT * FROM accounts').fetchone())  # ('A', 100)
```

### 2.4 按列名访问：`row_factory = sqlite3.Row`

默认查询结果是普通元组，列顺序一变代码就容易出错。把 `conn.row_factory` 设为 `sqlite3.Row` 后，每行既能按列名取值，也能转成普通 `dict`。

```python
from contextlib import closing
import sqlite3

with closing(sqlite3.connect(':memory:')) as conn:
    # 设置 row_factory 后，所有查询结果都返回支持列名访问的 Row 对象
    conn.row_factory = sqlite3.Row
    with conn:
        conn.execute('CREATE TABLE items (id INTEGER, title TEXT)')
        conn.execute('INSERT INTO items VALUES (1, ?)', ('Python 手册',))
    row = conn.execute('SELECT id, title FROM items').fetchone()
    print(row['title'], dict(row))  # Python 手册 {'id': 1, 'title': 'Python 手册'}
```

## 3. 高频应用场景

### 3.1 本地键值缓存与配置表

用 `INSERT INTO ... ON CONFLICT(key) DO UPDATE`（Upsert）可以在单条 SQL 里实现“**不存在就插入，存在就更新**”，非常适合做轻量本地缓存或持久化配置。

```python
from contextlib import closing
import sqlite3

with closing(sqlite3.connect(':memory:')) as conn:
    with conn:
        conn.execute('CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT)')
        # ON CONFLICT 在主键冲突时改为更新值，避免先查再写
        sql = 'INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'
        conn.execute(sql, ('theme', 'light'))
        conn.execute(sql, ('theme', 'dark'))
    print(conn.execute('SELECT v FROM kv WHERE k = ?', ('theme',)).fetchone()[0])  # dark
```

### 3.2 导入 CSV 到 SQLite 并做聚合查询

面对几十万行的 CSV，把数据流式导入 SQLite 后再用 SQL 做过滤、分组和排序，既省内存又比手写循环更清晰。

```python
from contextlib import closing
import csv
import io
import sqlite3

raw_csv = 'region,amount\n华东,1200\n华南,800\n华东,300\n'
with closing(sqlite3.connect(':memory:')) as conn:
    conn.row_factory = sqlite3.Row
    with conn:
        conn.execute('CREATE TABLE sales (region TEXT, amount INTEGER)')
        # DictReader 逐行产出字典，配合命名占位符直接批量入库
        reader = csv.DictReader(io.StringIO(raw_csv))
        conn.executemany('INSERT INTO sales VALUES (:region, :amount)', reader)
    # 借助 SQL 的 GROUP BY 直接完成按地区汇总
    rows = conn.execute('SELECT region, SUM(amount) AS total FROM sales GROUP BY region').fetchall()
    print({r['region']: r['total'] for r in rows})  # {'华东': 1500, '华南': 800}
```

大文件导入时，把所有 `executemany` 放进同一个 `with conn:` 事务里，吞吐量往往比逐条提交快数十倍。

## 4. 高频属性与函数

### 4.1 连接与游标高频方法

[width(36,24,40)]

| API                            | 用途                     | 返回值与常见坑                                 |
| :----------------------------- | :----------------------- | :--------------------------------------------- |
| `sqlite3.connect(db)`          | 打开或创建数据库         | 返回 `Connection`；`':memory:'` 为纯内存库     |
| `cur.execute(sql, params)`     | 执行单条 SQL 语句        | `params` 为单值时须传 `(val,)` 元组            |
| `cur.executemany(sql, seq)`    | 批量执行同一条参数化 SQL | 适合批量导入，放同一事务内速度极快             |
| `cur.executescript(sql)`       | 一次执行多条分号分隔 SQL | 执行前会自动提交未完成事务，不支持参数占位符   |
| `cur.fetchone()`               | 获取下一行结果           | 无更多数据时返回 `None`                        |
| `cur.fetchall()`               | 一次性取回剩余全部结果   | 返回列表；结果集极大时请直接 `for row in cur:` |
| `conn.commit()` / `rollback()` | 提交或回滚当前事务       | 推荐用 `with conn:` 自动托管                   |

### 4.2 常用属性与连接参数

[width(24,26,50)]

| 属性 / 参数              | 作用                   | 常见坑                                        |
| :----------------------- | :--------------------- | :-------------------------------------------- |
| `conn.row_factory`       | 定制查询行的构造方式   | 设为 `sqlite3.Row` 即可按列名访问             |
| `cur.lastrowid`          | 最近插入行的主键 ID    | 仅对单条 `execute` 有效，`executemany` 不更新 |
| `cur.rowcount`           | 受影响的行数           | `SELECT` 语句中通常返回 `-1`                  |
| `timeout=5.0`            | 锁等待超时秒数         | 并发写入时遇到 `database is locked` 可调大    |
| `check_same_thread=True` | 禁止跨线程复用同一连接 | 多线程建议每线程独立连接，不要盲目设 `False`  |

## 5. 总结

- `sqlite3` 零配置、单文件、支持 `:memory:` 内存库，是本地结构化存储和临时 SQL 分析的首选。
- 所有外部参数一律使用 `?` 或 `:name` 占位符绑定，绝不手拼 SQL 字符串。
- `with conn:` 只管事务（自动 commit/rollback），不管关闭连接；配合 `contextlib.closing` 或显式 `conn.close()` 才完整。
- 设 `conn.row_factory = sqlite3.Row` 能大幅提升代码可读性，避免依赖列下标。

> [!TIP] 选型建议
> 单机工具、桌面应用、本地缓存、轻量 Web 站点和单元测试优先 SQLite；需要多机高并发写入或细粒度权限控制时，再迁移到 PostgreSQL / MySQL。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么绝不能用 f-string 拼接 SQL？

用 f-string 把用户输入直接拼进 SQL，攻击者只需传入特殊字符（如 `' OR '1'='1`）就能改写语句语义，导致越权查询甚至删表（SQL 注入）。参数化查询会把输入严格当成“**数据**”而不是“**指令**”，同时还能让驱动自动处理引号转义和类型转换。

```python
import sqlite3

conn = sqlite3.connect(':memory:')
conn.execute('CREATE TABLE users (name TEXT)')
conn.execute('INSERT INTO users VALUES (?)', ('alice',))
# 恶意输入在参数化查询里只会被当成普通字符串去匹配，不会破坏 SQL 结构
user_input = "' OR '1'='1"
res = conn.execute('SELECT * FROM users WHERE name = ?', (user_input,)).fetchall()
print(res)  # []
conn.close()
```

### 6.2 `with conn:` 退出后会关闭连接吗？

**不会。** Python 的 `sqlite3.Connection` 上下文管理器只负责事务边界：无异常时 `commit()`，有异常时 `rollback()`，退出 `with` 块后连接仍然保持打开。要确保连接被关闭，应在 `finally` 中调用 `conn.close()`，或在外层套一层 `contextlib.closing(sqlite3.connect(...))`。

### 6.3 多线程访问 SQLite 报 `same thread` 错误怎么处理？

默认情况下，SQLite 连接只允许在创建它的线程里使用，跨线程调用会抛 `ProgrammingError: SQLite objects created in a thread can only be used in that same thread`。推荐做法有两种：

1. **每个线程各自创建独立连接**，并开启 WAL 模式（`PRAGMA journal_mode=WAL`）提升读写并发。
2. **用单线程写入队列**（如 `queue.Queue`），把所有写操作收敛到同一个专用线程执行。

虽然可以把 `check_same_thread=False` 关掉检查，但同时必须自己用 `threading.Lock` 保护共享连接，否则多线程交错执行 SQL 会引发数据损坏或事务错乱。
