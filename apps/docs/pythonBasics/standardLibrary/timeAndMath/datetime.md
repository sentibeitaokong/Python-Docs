---
outline: [2, 3]
---

# 日期与时间 (datetime)

`datetime` 用 `date`、`time`、`datetime`、`timedelta` 和时区对象表达日期、时刻与时间差。它最大的坑不是 API 多，而是**有没有时区**（naive 与 aware）以及夏令时。

> [!TIP] 相关阅读
> 格式化占位符与字符串处理见 [字符串](/pythonBasics/basic/strings)；记录时间戳时常配合 [日志](/pythonBasics/standardLibrary/loggingAndCli/logging)；数值时间戳的本质是 [数据类型](/pythonBasics/basic/dataTypes) 中的浮点数。

## 1. 模块概览

业务里常见的需求是“**当前时间**”“**两个日期差几天**”“**把 UTC 转成用户时区**”“**解析接口返回的 ISO 字符串**”。`datetime` 把这些能力收进标准库，并区分“**只关心日期**”的 `date` 与“**带时分秒**”的 `datetime`。

[width(17,22,61)]

| 类型        | 含义             | 关键点                                         |
| :---------- | :--------------- | :--------------------------------------------- |
| `date`      | 年、月、日       | 适合生日、账期、按天统计                       |
| `time`      | 时、分、秒、微秒 | 可带 `tzinfo`，但很少单独使用                  |
| `datetime`  | 日期 + 时间      | 最常用；可为 naive 或 aware                    |
| `timedelta` | 时间差           | 支持加减、乘除；只有天、秒、微秒               |
| `timezone`  | 固定偏移时区     | `timezone.utc`、`timezone(timedelta(hours=8))` |
| `ZoneInfo`  | IANA 时区规则    | 3.9+，处理夏令时；规则来自系统或 `tzdata`      |

**naive** 表示不带时区信息，`datetime.now()` 返回的就是它；**aware** 带 `tzinfo`，能正确换算到其他时区。跨时区、跨夏令时的数据应存 UTC aware，展示时再转本地时区。`datetime` 不适合高精度计时（用 `time.perf_counter()`），也不适合只表示日期范围的场景（用 `date`）。

## 2. 基础使用

### 2.1 获取当前时间：`date.today` 与 `datetime.now`

```python
from datetime import date, datetime, timezone
# date 只有年月日；today() 取本地日期
print(date.today())                  # 今天，如 2024-05-01
# 不传 tz 得到 naive 时间，不带时区信息
print(datetime.now())                # naive 本地时间
# 传入 tzinfo 得到 aware 时间，明确带时区
print(datetime.now(timezone.utc))    # aware UTC，推荐存库
```

本地时间用 `now()`，UTC 时间显式传 `timezone.utc`。`datetime.utcnow()` 在 3.12 已弃用：它返回 **naive** UTC，容易被误当成本地时间。统一改用 `datetime.now(timezone.utc)`。

### 2.2 日期加减：`date` 与 `timedelta`

```python
from datetime import date, timedelta

start = date(2024, 1, 31)   # 位置参数依次是年、月、日
# date 与 timedelta 相加会正确处理月末进位
print(start + timedelta(days=1))                    # 2024-02-01
```

`timedelta` 表示天、秒、微秒的差值，可直接与日期相加减。

### 2.3 时间差换算：`total_seconds`

```python
from datetime import timedelta

# timedelta 只保存天、秒、微秒，不保存月和年
# total_seconds() 把天、时、分统一换算成秒
print(timedelta(days=2, hours=3).total_seconds())   # 183600.0
```

`timedelta` 没有“**月**”和“**年**”，因为月份长度不固定。加一个月要自己判断月末，或借助第三方库。

### 2.4 格式化与解析：`strftime` 与 `strptime`

```python
from datetime import datetime
dt = datetime(2024, 5, 1, 9, 30)  # 年、月、日、时、分
# strftime 按格式串把时间转成字符串，%Y 等是占位符
text = dt.strftime('%Y-%m-%d %H:%M:%S')
print(text)                                              # 2024-05-01 09:30:00
# strptime 是反向操作：按同一格式把字符串解析成 datetime
print(datetime.strptime(text, '%Y-%m-%d %H:%M:%S').hour) # 9
```

`strftime` 把时间转成字符串，`strptime` 按格式解析。`strptime` 的格式必须与输入完全匹配，失败抛 `ValueError`。日常最常写错的是大小写占位符（如月 `%m` 与分 `%M`、24 小时 `%H` 与 12 小时 `%I`）：

[width(15,33,52)]

| 占位符            | 含义                                    | 示例与避坑说明                                    |
| :---------------- | :-------------------------------------- | :------------------------------------------------ |
| `%Y` / `%y`       | 四位年份 / 两位年份                     | `2024` / `24`；业务统一用大写 `%Y` 避免世纪歧义   |
| `%m` / `%d`       | 补零月份（01–12） / 补零日期（01–31）   | `05` / `01`；小写 `%m` 是月，切勿与分钟 `%M` 混用 |
| `%H` / `%I`       | 24 小时制（00–23） / 12 小时制（01–12） | `14` / `02`；用 `%I` 时需搭配 `%p`（`AM`/`PM`）   |
| `%M` / `%S`       | 补零分钟（00–59） / 补零秒数（00–59）   | `30` / `00`；均为大写字母                         |
| `%f`              | 6 位微秒（000000–999999）               | `123456`；仅 `datetime` 支持，`time` 模块不支持   |
| `%z` / `%Z`       | UTC 偏移量 / 时区名称                   | `+0800` / `UTC`；naive 对象格式化结果为空字符串   |
| `%a` / `%A`、`%j` | 星期缩写或全称、年内第几天（001–366）   | `Wed`、`122`；星期文本会随系统 locale 语言变化    |

### 2.5 ISO 8601：`isoformat` 与 `fromisoformat`

```python
from datetime import datetime
dt = datetime(2024, 5, 1, 9, 30)
# isoformat 输出 ISO 8601 字符串，日期与时间用 T 分隔
print(dt.isoformat())                                    # 2024-05-01T09:30:00
print(datetime.fromisoformat('2024-05-01T09:30:00+08:00'))
```

`isoformat`与`fromisoformat`处理ISO 8601；`fromisoformat`在3.11起支持更多ISO变体，包括末尾的`Z`。

### 2.6 时区换算：`astimezone`

```py
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
# tzinfo=... 构造时就指定时区，得到 aware 时间
utc = datetime(2024, 5, 1, 1, 0, tzinfo=timezone.utc)
# astimezone 按目标时区换算，时刻不变，只改显示偏移
sh = utc.astimezone(ZoneInfo('Asia/Shanghai'))
print(sh)   # 2024-05-01 09:00:00+08:00
```

aware 时间用 `astimezone` 转换，`replace(tzinfo=...)` 只是“**贴标签**”，不会换算时刻。`ZoneInfo` 依赖 IANA 时区数据库；Windows 或精简镜像可能需要额外安装 `tzdata` 包。固定偏移用 `timezone(timedelta(hours=8))` 即可，跨夏令时必须用 `ZoneInfo`。

### 2.7 时间戳：`timestamp` 与 `fromtimestamp`

```py
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
# 先转成 aware 时间，再取 Unix 时间戳
sh = datetime(2024,5,1,1,0,tzinfo=timezone.utc).astimezone(ZoneInfo('Asia/Shanghai'))
# timestamp() 返回 Unix 时间戳；fromtimestamp(0) 是 1970-01-01 UTC
print(sh.timestamp(), datetime.fromtimestamp(0, tz=timezone.utc))
# 1714525200.0 1970-01-01 00:00:00+00:00
```

`timestamp()` 返回 Unix 时间戳，`fromtimestamp(0, tz=timezone.utc)` 给出 1970-01-01 UTC 这个纪元起点。

## 3. 高频应用场景

### 3.1 统一 UTC 日志时间戳

存储和传输用 UTC，输出 ISO 字符串；需要毫秒时用 `timespec`：

```python
from datetime import datetime, timezone
now = datetime.now(timezone.utc)   # 显式取 UTC aware 时间
# timespec 控制秒以下精度，这里是毫秒（3 位小数）
print(now.isoformat(timespec='milliseconds'))
```

UTC 便于排序和跨时区排查；展示给用户时再转本地时区，不要直接存本地时间。

### 3.2 跨时区会议时间

先确定 UTC 时刻，再分别转换到参会者所在时区：

```py
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
meeting = datetime(2024, 3, 10, 15, 0, tzinfo=timezone.utc)  # 统一存 UTC
for zone in ('Asia/Shanghai', 'America/New_York'):
    # 每个时区都用 astimezone 换算，夏令时由 ZoneInfo 自动处理
    print(zone, meeting.astimezone(ZoneInfo(zone)))
```

`ZoneInfo` 会自动处理夏令时；固定偏移时区在 DST 切换日会差一小时。

### 3.3 计算账期与剩余天数

只关心日期时用 `date`，两者相减得到 `timedelta`：

```python
from datetime import date
today = date(2024, 5, 1)
due = date(2024, 5, 31)
# 两个 date 相减得到 timedelta，.days 取出整天数
print((due - today).days)       # 30
```

日期差按“**日历天**”计算，不涉及时区和夏令时；需要精确到小时就用 aware `datetime`。

## 4. 高频属性与函数

[width(35,18,47)]

| API                                           | 用途          | 返回值与常见坑                                     |
| :-------------------------------------------- | :------------ | :------------------------------------------------- |
| `date.today()`                                | 本地当前日期  | 依赖系统时区；跨时区服务要显式换算                 |
| `datetime.now(tz=None)`                       | 当前时间      | 不传 `tz` 得到 naive；传 `timezone.utc` 得到 aware |
| `datetime.utcnow()`                           | 当前 UTC 时间 | 3.12 起弃用；返回 naive，改用 `now(timezone.utc)`  |
| `strftime(format)` / `strptime(text, format)` | 格式化与解析  | 占位符区分大小写；格式不匹配抛 `ValueError`        |
| `isoformat(timespec=...)`                     | 输出 ISO 8601 | aware 时间带偏移；UTC 默认输出 `+00:00` 而非 `Z`   |
| `fromisoformat(text)`                         | 解析 ISO 8601 | 3.11+ 支持 `Z` 和更多格式；解析失败抛 `ValueError` |
| `replace(...)`                                | 替换字段      | 替换 `tzinfo` 不换算时刻，只改标签                 |
| `timestamp()` / `fromtimestamp(ts, tz=None)`  | 时间戳互转    | naive 按本地时区解释；建议显式传 UTC               |
| `astimezone(tz)`                              | 时区换算      | naive 会按本地时区解释；跨时区应先补 `tzinfo`      |
| `timedelta(days, seconds, microseconds)`      | 时间差        | 没有月和年；只存天、秒、微秒                       |
| `timezone(timedelta(...))`                    | 固定偏移时区  | 不处理 DST；跨夏令时用 `ZoneInfo`                  |
| `ZoneInfo('Area/City')`                       | IANA 时区     | 3.9+；名字拼错抛 `ZoneInfoNotFoundError`           |

## 5. 总结

- 存储和传输统一用 UTC aware；`utcnow()` 已弃用，改用 `now(timezone.utc)`。
- naive 与 aware 不能直接相减或比较，先统一时区。
- `replace(tzinfo=...)` 只改标签，`astimezone()` 才换算；`timedelta` 没有月年，跨 DST 用 `ZoneInfo`。

> [!TIP] 选型建议
> 需要日期运算、时区换算用 `datetime`；只测耗时用 `time.perf_counter()`；只关心日历日期可用 `date`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 naive 和 aware 时间相减为什么会报错？

两者缺少共同的时区基准，Python 拒绝直接比较或相减。先把 naive 时间补上明确的时区，或全部转成 UTC：

```python
from datetime import datetime, timezone
naive = datetime(2024, 1, 1)                        # 不带时区
aware = datetime(2024, 1, 1, tzinfo=timezone.utc)   # 带 UTC 时区
try:
    # naive 与 aware 缺少共同基准，相减会抛 TypeError
    print(naive - aware)
except TypeError as exc:
    print(exc)  # can't subtract offset-naive and offset-aware datetimes
```

### 6.2 `timestamp()` 为什么会随机器时区变化？

对 naive `datetime`，`timestamp()` 假设它属于本地时区，再换算成 UTC 时间戳。同一段代码在不同时区的服务器上结果不同。使用 aware 时间即可消除歧义：

```python
from datetime import datetime, timezone
naive = datetime(2024, 1, 1, 0, 0)                   # 无时区信息
aware = datetime(2024, 1, 1, 0, 0, tzinfo=timezone.utc)
# naive 的 timestamp() 按系统本地时区解释，换机器结果会变
print(naive.timestamp())  # 取决于本地时区
# aware 有明确时区，结果与机器设置无关
print(aware.timestamp())  # 固定值 1704067200.0
```

### 6.3 夏令时切换时的时间为什么不存在或重复？

春季某一天 2:00 直接跳到 3:00，本地时间 2:30 不存在；秋季 1:30 会出现两次。`ZoneInfo` 能给出正确偏移，但不会阻止你构造不存在的本地时间，跨时区业务最好全程用 UTC：

```py
from datetime import datetime
from zoneinfo import ZoneInfo
ny = ZoneInfo('America/New_York')   # 加载 IANA 时区规则
spring = datetime(2024, 3, 10, 2, 30, tzinfo=ny)  # 实际不存在
fall = datetime(2024, 11, 3, 1, 30, tzinfo=ny)
print(spring)                    # 仍会构造，偏移 -05:00
# fold=1 表示重复时段里的第二次出现，用来消歧
print(fall.replace(fold=1))      # 第二次出现，偏移 -05:00
```
