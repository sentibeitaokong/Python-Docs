---
outline: [2, 3]
---

# 时间与计时 (time)

`time` 提供时间戳、单调时钟、睡眠和简单的格式化。它偏底层：适合计时和“**现在几点了**”，日期加减、时区和人类可读的日期运算优先用 `datetime`。

> [!TIP] 相关阅读
> 日期、时区与 `timedelta` 见 [日期与时间 (datetime)](/pythonBasics/standardLibrary/timeAndMath/datetime)；定时任务里的线程见 [线程 (threading)](/pythonBasics/standardLibrary/concurrency/threading)；日志时间戳见 [日志 (logging)](/pythonBasics/standardLibrary/loggingAndCli/logging)。

## 1. 模块概览

`time` 的核心是几个数字：`time()` 返回 Unix 时间戳（从 1970-01-01 UTC 起的秒数），`monotonic()` 和 `perf_counter()` 返回只增不减的计时值，`sleep()` 让当前线程暂停。格式化和解析用 `strftime` / `strptime`，中间结果是 `struct_time`。

[width(24,28,48)]

| 函数             | 用途                   | 要点                           |
| :--------------- | :--------------------- | :----------------------------- |
| `time()`         | 当前 Unix 时间戳       | 浮点秒；系统时间调整会跳变。   |
| `time_ns()`      | 纳秒时间戳             | 整数，适合高精度记录。         |
| `monotonic()`    | 单调时钟               | 只增不减，适合算间隔。         |
| `perf_counter()` | 高精度性能计时         | 适合 `timeit` 式的耗时测量。   |
| `sleep(seconds)` | 暂停当前线程           | 精度受操作系统调度影响。       |
| `localtime()`    | 时间戳转本地时间       | 返回 `struct_time`。           |
| `gmtime()`       | 时间戳转 UTC 时间      | 返回 `struct_time`。           |
| `strftime()`     | `struct_time` 转字符串 | 格式码如 `%Y-%m-%d %H:%M:%S`。 |
| `strptime()`     | 字符串转 `struct_time` | 格式必须和输入完全匹配。       |

## 2. 基础使用

### 2.1 时间戳：`time`

`time()` 返回浮点秒，表示 Unix 时间戳：

```python
import time

# Unix 时间戳是从 1970-01-01 UTC 起经过的秒数
now = time.time()   # 返回 Unix 时间戳，单位是浮点秒
print(now)
```

### 2.2 本地时间格式化：`localtime` 与 `strftime`

`localtime()` 按本机时区转成 `struct_time`，`strftime()` 再格式化成字符串。同样的时间戳在 UTC 下用 `gmtime()` 转换（常用 `%Y`、`%m`、`%H` 等占位符对照表见 [日期与时间 (datetime)](/pythonBasics/standardLibrary/timeAndMath/datetime)，注意 `time.strftime` 不支持微秒 `%f`）：

```python
import time

now = time.time()
# localtime 转成本地 struct_time，strftime 再按格式码输出
print(time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(now)))
```

### 2.3 测量耗时

```python
import time

start = time.perf_counter()   # 高精度单调计数器，适合测短间隔
time.sleep(0.1)               # 阻塞当前线程 0.1 秒
elapsed = time.perf_counter() - start
print(f'耗时 {elapsed:.3f}s')  # f-string 的 :.3f 保留 3 位小数
```

测耗时优先用 `perf_counter()` 或 `monotonic()`，不要用 `time()`：系统时间被校准或用户手动修改时，`time()` 可能倒退，算出负数。

### 2.4 字符串与时间戳互转

```python
import time

text = '2026-01-02 03:04:05'
# strptime 按格式解析字符串，mktime 再按本地时区转成时间戳
stamp = time.mktime(time.strptime(text, '%Y-%m-%d %H:%M:%S'))
print(int(stamp))       # 时间戳是浮点，int 去掉小数部分
print(time.strftime('%Y-%m-%d', time.localtime(stamp)))
```

`strptime()` 的格式必须和字符串完全匹配，多一个空格都会失败；`mktime()` 按本地时区把 `struct_time` 转回时间戳。

## 3. 高频应用场景

### 3.1 给日志加时间戳

```python
import time

def log(message: str) -> None:   # 参数注解 str，-> None 表示无返回
    # localtime() 省略参数，取当前时间；strftime 只保留时分秒
    stamp = time.strftime('%H:%M:%S', time.localtime())
    print(f'[{stamp}] {message}')   # f-string 嵌入变量

log('任务开始')
```

### 3.2 限速与重试等待

```python
import time

for attempt in range(3):     # range(3) 产生 0、1、2，共循环 3 次
    print('尝试', attempt + 1)
    # sleep 的参数单位为秒，会阻塞当前线程
    time.sleep(0.2)          # 实际项目中常用指数退避
```

`sleep` 会阻塞当前线程；需要同时处理其他任务时，改用 `asyncio.sleep` 或把等待放到线程池。

## 4. 高频属性与函数

[width(27,28,45)]

| API                   | 用途                   | 返回值与常见坑                          |
| :-------------------- | :--------------------- | :-------------------------------------- |
| `time()`              | 当前时间戳             | 会受系统时钟调整影响。                  |
| `time_ns()`           | 纳秒时间戳             | 返回整数，精度更高。                    |
| `monotonic()`         | 单调时钟               | 只用于算间隔，不能映射到日历时间。      |
| `perf_counter()`      | 性能计时               | 分辨率最高，适合短间隔测量。            |
| `sleep(sec)`          | 暂停                   | 传入负数会抛 `ValueError`。             |
| `localtime(sec=None)` | 本地 `struct_time`     | 省略参数表示当前时间。                  |
| `gmtime(sec=None)`    | UTC `struct_time`      | 不受本机时区影响。                      |
| `strftime(fmt, st)`   | 格式化为字符串         | 常见码：`%Y` `%m` `%d` `%H` `%M` `%S`。 |
| `strptime(text, fmt)` | 解析字符串             | 格式不匹配抛 `ValueError`。             |
| `mktime(st)`          | `struct_time` 转时间戳 | 按本地时区解释。                        |

## 5. 总结

- `time()` 是日历时间戳，会被系统时钟调整影响；算间隔用 `monotonic()` / `perf_counter()`。
- `sleep()` 阻塞当前线程，精度受操作系统调度影响。
- `struct_time` 是格式化和解析的中间结构，用 `strftime` / `strptime` 转换。
- 日期加减、时区和月份边界交给 `datetime`。

> [!TIP] 选型建议
> 只测耗时或休眠用 `time`；日期加减、时区和格式化用 `datetime`；高精度计时优先 `perf_counter()`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么计时不要用 `time()`？

`time()` 是墙上时钟，系统对时或用户改时间时可能跳变，导致耗时变负或偏大。`perf_counter()` 和 `monotonic()` 只增不减，专门用于测量间隔。

```python
import time

start = time.monotonic()   # 单调时钟只增不减，不受系统改时间影响
time.sleep(0.05)
# 两次读数相减就是等待时长；比较结果为布尔值
print(time.monotonic() - start >= 0.05)   # True
```

### 6.2 `sleep(0)` 会立刻返回吗？

`sleep(0)` 只是让出一次 CPU 时间片，不保证立刻返回，也不保证其他线程已经执行。需要等待某个条件时，用 `Event.wait()` 或锁，而不是靠 `sleep` 轮询。

```python
import time

# 参数是秒数，0 表示主动让出一次 CPU 时间片
time.sleep(0)            # 让出调度，不保证发生什么
print('继续执行')
```

### 6.3 为什么时间戳转字符串后时区不对？

`localtime()` 用本机时区，`gmtime()` 用 UTC；服务器和开发机的时区不同，结果就会差几个小时。跨时区场景优先用 `datetime` 配合 `zoneinfo`，不要依赖运行环境的本地时区。

```python
import time

# gmtime 按 UTC 转换，localtime 按本机时区转换
print(time.strftime('%Y-%m-%d %H:%M', time.gmtime()))   # UTC
print(time.strftime('%Y-%m-%d %H:%M', time.localtime()))  # 本机时区
```
