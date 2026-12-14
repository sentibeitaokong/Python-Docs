---
outline: [2, 3]
---

# 文件流与内存流 (io)

`io` 是 Python 读写数据的底层核心模块，内置函数 `open()` 本质上就是 `io.open()`。它把磁盘文件与内存缓冲区统一成相同的“**流（Stream）**”接口：真实文件持久化用 `open()`，内存里零落盘拼装文本或字节用 `StringIO` 与 `BytesIO`。

> [!TIP] 相关阅读
> `with` 自动关闭资源的机制见 [上下文管理器](/pythonBasics/functions/contextManagers)；小文件快捷读写与路径拼接见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)；CSV 读写见 [CSV 读写 (csv)](/pythonBasics/standardLibrary/textAndData/csv)；临时文件见 [临时文件 (tempfile)](/pythonBasics/standardLibrary/filesAndSystem/tempfile)。

## 1. 模块概览

文件对象、`sys.stdout`、网络响应都遵循同一套“**流**”接口：`read()`、`write()`、`seek()`、`tell()`、`flush()`、`close()`，并且文本流天然支持 `for line in stream:` 逐行迭代。`io` 模块按数据类型把流分为**文本流**（读写 `str`，自动编解码与换行转换）和**二进制流**（读写 `bytes`，原样传输字节）。

[width(24,26,50)]

| 对象             | 数据形式 | 典型用途                                 |
| :--------------- | :------- | :--------------------------------------- |
| `open()`         | 视模式   | 打开真实磁盘文件，返回文本流或二进制流。 |
| `StringIO`       | `str`    | 在内存中拼文本、测试 `print` 输出。      |
| `BytesIO`        | `bytes`  | 在内存中处理二进制、图片、压缩数据。     |
| `TextIOWrapper`  | `str`    | 给二进制流套一层文本编码与换行处理。     |
| `BufferedReader` | `bytes`  | 给原始二进制流加缓冲，提高小块读取性能。 |
| `BufferedWriter` | `bytes`  | 给原始二进制流加缓冲，攒够或关闭时落盘。 |

调用 `open(file, mode='r', ...)` 时，`mode` 决定了读写方向、是否清空原文件以及按文本还是二进制传输，可把“**主模式**”与 `b`（二进制）、`+`（读写兼具）组合使用：

[width(10,18,28,44)]

| 模式  | 含义         | 文件不存在时           | 指针起点与注意事项                           |
| :---- | :----------- | :--------------------- | :------------------------------------------- |
| `'r'` | 只读（默认） | 抛 `FileNotFoundError` | 指针在开头；不能写入。                       |
| `'w'` | 覆盖写       | 自动创建               | **打开瞬间即清空原文件**，指针在开头。       |
| `'a'` | 追加写       | 自动创建               | 保留原内容，每次写入都追加到文件末尾。       |
| `'x'` | 独占创建写   | 自动创建               | 文件已存在则抛 `FileExistsError`，防误覆盖。 |
| `'b'` | 二进制标志   | 随主模式（如 `'rb'`）  | 读写 `bytes`，**不能**传 `encoding` 参数。   |
| `'+'` | 读写更新标志 | 随主模式（如 `'r+'`）  | `'r+'` 不清空原内容；`'w+'` 仍会先清空文件。 |

## 2. 基础使用

### 2.1 真实文件读写：`open()`、编码与错误处理

打开真实文件应始终配合 `with` 语句保证异常时也能关闭句柄，并在文本模式下**显式声明 `encoding='utf-8'`**。

```python
import tempfile
from pathlib import Path

# 用临时目录演示真实文件读写，离开 with 块自动清理磁盘
with tempfile.TemporaryDirectory() as tmp:
    log_path = Path(tmp) / 'app.log'

    # 'w' 覆盖写：文件不存在会自动创建，存在则清空重写
    with open(log_path, 'w', encoding='utf-8') as f:
        f.write('第一条记录\n')
        f.flush()  # 立即将缓冲区刷入操作系统，不等 close()

    # 'a' 追加写：保留已有内容，新文本直接接在文件末尾
    with open(log_path, 'a', encoding='utf-8') as f:
        f.write('第二条记录\n')

    # errors='replace' 遇到非法字节时替换为 U+FFFD 占位符，避免整次读取崩溃
    with open(log_path, 'r', encoding='utf-8', errors='replace') as f:
        print(f.read().splitlines())  # ['第一条记录', '第二条记录']
```

除了 `encoding`，文本模式还有两个高频参数：

- **`errors`**：默认 `'strict'` 遇到非法编码字节即抛 `UnicodeDecodeError`；清洗脏日志时常用 `'replace'`（替换成占位符 `\ufffd`）或 `'ignore'`（跳过坏字节）。
- **`newline`**：默认 `None` 会开启“**通用换行模式**”，读取时把 `\r\n`、`\r` 统一转成 `\n`，写出时转成当前系统换行符；传 `newline=''` 则关闭转换（写 CSV 时必加，见 [CSV 读写](/pythonBasics/standardLibrary/textAndData/csv)）。

### 2.2 大文件流式读取：逐行迭代 vs 整块读取

`read()` 和 `readlines()` 会把整个文件一次性读入内存，几百 MB 的日志或数据文件很容易撑爆内存。大文本文件应直接 `for line in f:` 惰性迭代；大二进制文件应给 `read(size)` 传固定块大小循环读取：

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / 'access.log'
    p.write_text('INFO start\nERROR timeout\nERROR retry\n', encoding='utf-8')

    # 推荐：文件对象本身是惰性迭代器，内存中同时只保留当前这一行
    with open(p, 'r', encoding='utf-8') as f:
        errors = [line.strip() for line in f if line.startswith('ERROR')]
    print(errors)  # ['ERROR timeout', 'ERROR retry']

    # 二进制大文件按固定块（如 64 KiB）循环读取，读到末尾返回空字节 b''
    total_bytes = 0
    with open(p, 'rb') as bf:
        while chunk := bf.read(16):  # 海象运算符：边读块边判断是否到文件尾
            total_bytes += len(chunk)
    print(total_bytes)  # 37
```

[width(21,17,62)]

| 读取方式        | 返回类型    | 内存特征与适用场景                               |
| :-------------- | :---------- | :----------------------------------------------- |
| `for line in f` | 逐次 `str`  | $O(1)$ 行级内存，**大文本文件逐行处理首选**。    |
| `f.read(size)`  | 定长块      | 按指定字符数或字节数分块读，适合大二进制流。     |
| `f.readline()`  | 单行 `str`  | 每次只读一行（保留末尾 `\n`），到末尾返回 `''`。 |
| `f.read()`      | 完整内容    | 一次性装入内存，仅适合几 MB 以内的配置或小文件。 |
| `f.readlines()` | `list[str]` | 一次性生成所有行的列表，大文件切勿使用。         |

### 2.3 `StringIO` 读写文本

```python
from io import StringIO

buf = StringIO()               # 在内存里创建文本缓冲区
buf.write('第一行\n')          # write 接受 str，\n 表示换行
buf.write('第二行\n')
# getvalue() 返回缓冲区全部内容，不受当前位置影响
print(buf.getvalue())          # 得到完整文本
buf.seek(0)                    # 回到开头才能读
# readline 读一行，strip 去掉行尾换行符
print(buf.readline().strip())  # 第一行
```

写入后位置在末尾，直接 `read()` 会得到空字符串；先 `seek(0)` 再读。`getvalue()` 不受当前位置影响，直接返回缓冲区全部内容。

### 2.4 `BytesIO` 读写二进制

```python
from io import BytesIO

buf = BytesIO()                # 二进制内存流，只接受 bytes
buf.write(b'\x01\x02')         # \x01、\x02 是十六进制字节转义
buf.seek(0)                    # 写入后位置在末尾，先回到开头
# read 读当前位置起的内容，读完指针后移
print(buf.read())              # b'\x01\x02'
# getvalue 始终返回缓冲区全部字节，与指针位置无关
print(buf.getvalue())          # b'\x01\x02'
```

`BytesIO` 只接受 `bytes`，写入 `str` 会抛 `TypeError`。它适合在内存中拼接二进制数据，再一次性写出或发送。

### 2.5 用流接口解析文本

```python
import csv
from io import StringIO

text = 'name,age\n张三,30\n'   # \n 分隔表头和数据行
# StringIO 把字符串包装成带 read() 的类文件对象供解析
reader = csv.DictReader(StringIO(text))
# DictReader 用首行做键，把每行解析成 dict；list 取出全部
print(list(reader))            # [{'name': '张三', 'age': '30'}]
```

很多库只要求传入“**有 `read()` 方法的对象**”，不关心它是文件还是内存流。用 `StringIO` 包住字符串，就能直接复用这些接口。

## 3. 高频应用场景

### 3.1 在内存中生成 CSV

```python
import csv
from io import StringIO

buf = StringIO()               # csv.writer 需要可写流，这里用内存缓冲区
writer = csv.writer(buf)
writer.writerow(['name', 'age'])   # writerow 写一行，非字符串会被转成文本
writer.writerow(['张三', 30])
print(buf.getvalue().strip())  # 取出全部 CSV 文本并去掉末尾换行
```

数据量大时不要全部堆在内存里，边写文件边处理更稳。

### 3.2 测试中替代真实文件

```python
from io import StringIO

def count_lines(stream) -> int:    # -> int 是返回值类型注解，不影响运行
    # 生成器表达式逐行迭代，_ 表示不关心行内容，sum 每行加 1
    return sum(1 for _ in stream)

print(count_lines(StringIO('a\nb\nc\n')))   # 3
```

函数接收流对象而不是路径，测试时传 `StringIO` 即可，不必创建临时文件。

### 3.3 边读边写过滤大日志文件

利用双文件 `with open(...)` 流式过滤，可以把数 GB 日志中的目标行提取到新文件，而内存占用始终维持在单行级别：

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    src = Path(tmp) / 'raw.log'
    dst = Path(tmp) / 'error.log'
    src.write_text('200 OK\n500 Internal Error\n502 Bad Gateway\n', encoding='utf-8')

    # 同时打开输入流和输出流，逐行读取并写出匹配行，不把全文加载进内存
    with (
        open(src, 'r', encoding='utf-8') as fin,
        open(dst, 'w', encoding='utf-8') as fout,
    ):
        for line in fin:
            if line.startswith('5'):
                fout.write(line)

    print(dst.read_text(encoding='utf-8').splitlines())
    # ['500 Internal Error', '502 Bad Gateway']
```

## 4. 高频属性与函数

[width(28,20,52)]

| API                                  | 用途               | 返回值与常见坑                                          |
| :----------------------------------- | :----------------- | :------------------------------------------------------ |
| `open(path, mode, encoding, errors)` | 打开真实文件       | 文本模式务必显式指定 `encoding='utf-8'`。               |
| `for line in f` / `readline()`       | 逐行读取文本       | 行尾保留换行符 `\n`，比较前常配合 `rstrip('\r\n')`。    |
| `read(size=-1)` / `readlines()`      | 整块或全量读取     | 不传 `size` 会一次读完整个文件，大文件慎用。            |
| `write(s)` / `writelines(lines)`     | 写入内容           | `write` 返回写入长度；`writelines` **不会**自动补换行。 |
| `flush()`                            | 刷新写缓冲         | 强制把内存缓冲区推给系统，日志实时落盘时常用。          |
| `StringIO(initial)`                  | 文本内存流         | 写入 `str`；`getvalue()` 取全部内容。                   |
| `BytesIO(initial)`                   | 二进制内存流       | 写入 `bytes`；`getvalue()` 取全部内容。                 |
| `TextIOWrapper(binary, encoding)`    | 二进制流转文本流   | 给套接字或二进制管道包一层字符编解码。                  |
| `BufferedReader` / `BufferedWriter`  | 带缓冲的二进制读写 | 合并零碎系统调用，关闭或 `flush()` 时写出。             |
| `seek(pos, whence=0)` / `tell()`     | 移动/查看位置      | 文本模式非 0 偏移只允许移到 `tell()` 返回过的位置。     |
| `SEEK_SET` / `SEEK_CUR` / `SEEK_END` | `seek` 的基准      | 分别表示开头（0）、当前位置（1）、末尾（2）。           |

## 5. 总结

- `open()`（即 `io.open()`）与 `StringIO` / `BytesIO` 共享同一套流接口，始终优先用 `with` 管理真实文件句柄。
- 文本模式切记显式传 `encoding='utf-8'`；`'w'` 会清空已有文件，防误删可用 `'x'`，持续记日志用 `'a'`。
- 大文件读文本用 `for line in f:`，读二进制用 `while chunk := f.read(65536):`，避免 `read()` / `readlines()` 撑爆内存。
- 内存流写入后指针停在末尾，继续 `read()` 前先 `seek(0)`，或直接用 `getvalue()` 取全量内容。

> [!TIP] 选型建议
> 一次性读写几 KB 的小配置直接用 `Path.read_text()` / `write_text()`；大文件流式处理、追加写入或精细控制编码缓冲用 `with open(...)`；需要类文件接口又不想落盘时用 `StringIO` / `BytesIO`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `StringIO` 和 `open()` 该怎么选？

需要真实文件、持久化或大文件时用 `open()`；只是临时拼装、测试或传给只接收流的函数时用 `StringIO`。两者接口一致，替换成本很低。

```python
from io import StringIO

buf = StringIO()         # 接口与 open() 返回的文件对象一致
buf.write('hello')
print(buf.getvalue())    # hello
```

### 6.2 为什么写入后读不到内容？

流的读写位置在写入后停在末尾，直接 `read()` 自然读不到。读写切换前先 `seek(0)` 回到开头。

```python
from io import StringIO

buf = StringIO()
buf.write('abc')          # 写入后读写位置停在末尾
# repr 显示空字符串的引号形式，便于看出确实为空
print(repr(buf.read()))   # ''
buf.seek(0)               # 回到开头，再读才有内容
print(buf.read())         # abc
```

### 6.3 关闭后还能取内容吗？

不能。`close()` 之后 `getvalue()`、`read()` 都会抛 `ValueError`；需要保留内容时，在关闭前先取出。

```python
from io import StringIO

buf = StringIO('x')
value = buf.getvalue()    # 关闭前先取出内容保存
buf.close()
try:                      # try/except 捕获关闭后访问缓冲区的异常
    buf.getvalue()
except ValueError as e:
    print(e)              # I/O operation on closed file
print(value)              # x
```

### 6.4 为什么在 Windows 上不写 `encoding='utf-8'` 读中文文件常报错？

`open()` 在文本模式下如果不指定 `encoding`，在 Python 3.14 之前默认使用操作系统的本地编码（macOS / Linux 通常是 UTF-8，而简体中文 Windows 往往是 `gbk` / `cp936`）。同一份 UTF-8 文件放到 Windows 上直接 `open(path)` 读取就会触发 `UnicodeDecodeError`；养成每次文本读写都显式写 `encoding='utf-8'` 的习惯即可跨平台一致。

```python
import locale

# getencoding() 查看当前平台 open() 未传 encoding 时的默认编码
print(locale.getencoding())
```
