---
outline: [2, 3]
---

# 内存流 (io)

`io` 提供统一的文本流和二进制流接口。除了包装真实文件，它还能在内存里读写：`StringIO` 是文本缓冲区，`BytesIO` 是二进制缓冲区。测试、拼装 CSV、处理网络协议时很常用。

> [!TIP] 相关阅读
> 文件路径与读写见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)；CSV 读写见 [CSV 读写 (csv)](/pythonBasics/standardLibrary/textAndData/csv)；临时文件见 [临时文件 (tempfile)](/pythonBasics/standardLibrary/filesAndSystem/tempfile)。

## 1. 模块概览

文件对象、`sys.stdout`、网络响应都遵循同一套“**流**”接口：`read()`、`write()`、`seek()`、`tell()`、`close()`。`io` 把这套接口抽象出来，并提供了内存中的实现，让你可以像操作文件一样操作字符串或字节。

[width(24,26,50)]

| 对象             | 数据形式 | 典型用途                                 |
| :--------------- | :------- | :--------------------------------------- |
| `StringIO`       | `str`    | 在内存中拼文本、测试 `print` 输出。      |
| `BytesIO`        | `bytes`  | 在内存中处理二进制、图片、压缩数据。     |
| `TextIOWrapper`  | `str`    | 给二进制流套一层文本编码。               |
| `BufferedReader` | `bytes`  | 给原始二进制流加缓冲，提高小块读取性能。 |
| `BufferedWriter` | `bytes`  | 给原始二进制流加缓冲，批量写入。         |
| `open()`         | 视模式   | 打开真实文件，返回文本或二进制流。       |

**该用**：需要在内存里暂存或传递“**文件内容**”，又不希望碰磁盘。**不该用**：数据特别大时，内存流会把全部内容放进内存，应改用临时文件。

## 2. 基础使用

### 2.1 `StringIO` 读写文本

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

### 2.2 `BytesIO` 读写二进制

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

### 2.3 用流接口解析文本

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

## 4. 高频属性与函数

[width(30,24,46)]

| API                                  | 用途               | 返回值与常见坑                          |
| :----------------------------------- | :----------------- | :-------------------------------------- |
| `StringIO(initial)`                  | 文本内存流         | 写入 `str`；`getvalue()` 取全部内容。   |
| `BytesIO(initial)`                   | 二进制内存流       | 写入 `bytes`；`getvalue()` 取全部内容。 |
| `TextIOWrapper(binary)`              | 二进制流转文本流   | 需要指定 `encoding`。                   |
| `BufferedReader`                     | 带缓冲的二进制读流 | 适合小块多次读取。                      |
| `BufferedWriter`                     | 带缓冲的二进制写流 | 关闭或 `flush()` 时写出。               |
| `open(path, mode)`                   | 打开真实文件       | 文本模式默认有缓冲和编码。              |
| `seek(pos)` / `tell()`               | 移动/查看位置      | 文本流的偏移量不一定等于字符数。        |
| `SEEK_SET` / `SEEK_CUR` / `SEEK_END` | `seek` 的基准      | 分别表示开头、当前位置、末尾。          |

## 5. 总结

- `StringIO` 处理文本，`BytesIO` 处理二进制，接口和文件对象一致。
- 写入后读取要先 `seek(0)`；`getvalue()` 直接返回全部内容。
- 任何只依赖 `read()` / `write()` 的库都能接收内存流。
- 数据很大时改用临时文件，避免把全部内容放进内存。

> [!TIP] 选型建议
> 需要类文件接口又不想落盘时用 `StringIO` / `BytesIO`；数据量超出内存或需要跨进程时改用临时文件。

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
