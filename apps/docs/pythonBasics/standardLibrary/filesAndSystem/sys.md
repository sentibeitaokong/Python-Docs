---
outline: [2, 3]
---

# 解释器与运行时 (sys)

`sys` 暴露的是**解释器自身**的状态：命令行参数、导入搜索路径、已加载模块、标准输入输出、版本信息和运行限制。`os` 面向操作系统，`sys` 面向当前这个 Python 进程。

> [!TIP] 相关阅读
> 导入路径与模块缓存见 [模块与包](/pythonBasics/basic/modulesAndPackages)；系统层面的环境与文件操作见 [操作系统接口 (os)](/pythonBasics/standardLibrary/filesAndSystem/os)；标准库全貌见 [标准库总览](/pythonBasics/standardLibrary/)；`SystemExit` 的异常语义见 [异常处理](/pythonBasics/basic/exceptions)。

## 1. 模块概览

`sys` 是内置模块，任何解释器启动后都能直接导入，不依赖标准库文件是否完整。它没有复杂的类层次，核心是一组模块级属性和函数：`argv` 是参数列表，`path` 是导入搜索路径，`modules` 是已加载模块的字典，`stdin`/`stdout`/`stderr` 是三个文件对象。

[width(15,37,48)]

| 分类       | 代表                                                  | 说明                             |
| :--------- | :---------------------------------------------------- | :------------------------------- |
| 进程入口   | `argv`、`exit`                                        | 读命令行参数、以指定状态码退出。 |
| 导入系统   | `path`、`modules`                                     | 模块从哪里找、已经加载了哪些。   |
| 标准流     | `stdin`、`stdout`、`stderr`                           | 文本输入输出，可重定向。         |
| 版本与限制 | `version`、`platform`、`maxsize`、`getrecursionlimit` | 判断版本、平台和运行时参数。     |

## 2. 基础使用

### 2.1 `argv` 与退出码

```python
import sys
# 注解 list[str] 和 -> int 说明参数类型与返回值
def main(argv: list[str]) -> int:
    # argv[0] 是脚本名，所以期望总长度为 2
    if len(argv) != 2:
        # file=sys.stderr 把用法信息写到标准错误
        print(f'用法: {argv[0]} <name>', file=sys.stderr)
        # 返回非零值，作为失败退出码
        return 2
    # f-string 把 argv[1] 插进字符串
    print(f'hello, {argv[1]}')
    return 0

# 仅当脚本被直接运行时才执行下面这行
if __name__ == '__main__':
    # 用返回值作为进程退出码，沿途 finally 仍会执行
    raise SystemExit(main(sys.argv))
```

`sys.argv[0]` 是脚本名（用 `-m` 时是模块路径），后面才是用户参数，全部是字符串。`sys.exit(code)` 抛出 `SystemExit`，`finally` 仍会执行；`0` 表示成功，非零表示失败。库函数应 `return` 或抛业务异常，把退出码留给入口。

### 2.2 版本、平台与运行限制

```python
import sys
# version_info 是具名元组，可以直接和元组比较大小
print(sys.version_info)                       # 具名元组，可比较
# platform 是系统标识，implementation.name 是解释器实现
print(sys.platform, sys.implementation.name)  # darwin/linux/win32，cpython
# 元组比较逐项进行，可用来判断主次版本
if sys.version_info < (3, 12):
    raise RuntimeError('需要 Python 3.12+')
# maxsize 是平台指针能表示的最大整数索引
print(sys.maxsize, sys.getrecursionlimit())
```

`version_info` 是 `(major, minor, micro, ...)`，直接和元组比较即可。

### 2.3 导入路径与模块缓存：`path` 与 `modules`

```python
import sys

# path 是模块搜索路径列表，path[0] 是首个搜索目录
# modules 缓存已导入的模块，重复 import 不会再次执行顶层代码
print(sys.path[0], 'json' in sys.modules)
```

### 2.4 标准流：`stdout`、`stderr` 与 `stdin`

```python
import sys

# write 原样写出字符串，换行符要自己加
sys.stdout.write('hello\n')          # 不会自动换行
# 错误信息写到 stderr，不混进正常输出
print('oops', file=sys.stderr)       # 错误输出走 stderr
# isatty 判断是否连着终端，encoding 是流编码
print(sys.stdin.isatty(), sys.stdin.encoding)
```

## 3. 高频应用场景

### 3.1 从参数或标准输入读文本的小工具

```python
import sys

# 条件表达式：有参数就拼接，否则读整个标准输入
text = ' '.join(sys.argv[1:]) if len(sys.argv) > 1 else sys.stdin.read()
# split() 按任意空白把文本切成单词列表
words = text.split()
# f-string 中嵌入 len() 的返回值
print(f'{len(words)} words, {len(text)} chars')
```

### 3.2 诊断运行环境

```python
import sys
# executable 是当前解释器的完整路径
print('executable:', sys.executable)
# version 是字符串，split()[0] 取出纯版本号
print('version:', sys.version.split()[0])
# prefix 是当前环境的安装前缀
print('prefix:', sys.prefix)
# 处于虚拟环境时 prefix 与 base_prefix 不同
print('venv:', sys.prefix != sys.base_prefix)
# 文件系统编码与平台和 locale 有关
print('encoding:', sys.getfilesystemencoding())
```

### 3.3 捕获 `print` 输出

```python
import io, sys
from contextlib import redirect_stdout
# StringIO 把文本写进内存缓冲区
buf = io.StringIO()
# redirect_stdout 临时把 sys.stdout 指向 buf
with redirect_stdout(buf):
    # 这条 print 写进缓冲区，不会出现在终端
    print('hello')
# getvalue 取出内容，repr 显示换行转义
print(repr(buf.getvalue()))   # 'hello\n'
```

## 4. 高频属性与函数

[width(36,18,46)]

| API                               | 用途                 | 返回值与常见坑                                       |
| :-------------------------------- | :------------------- | :--------------------------------------------------- |
| `sys.argv`                        | 命令行参数           | `list[str]`；`argv[0]` 是脚本名。                    |
| `sys.exit(code=0)`                | 退出解释器           | 抛 `SystemExit`；`finally` 会执行。                  |
| `sys.path`                        | 模块搜索路径         | `list[str]`；可修改，但库代码不应依赖。              |
| `sys.modules`                     | 已加载模块缓存       | `dict[str, module]`；键是点分全名。                  |
| `sys.version` / `version_info`    | 解释器版本           | 字符串 / 具名元组；比较用 `version_info`。           |
| `sys.platform` / `implementation` | 运行平台与实现       | `darwin`、`linux`、`win32`；`.name` 常为 `cpython`。 |
| `sys.stdin/stdout/stderr`         | 标准流               | 文本文件对象；可重定向，注意缓冲。                   |
| `sys.maxsize`                     | 最大整数索引         | 64 位为 `2**63 - 1`。                                |
| `sys.getrecursionlimit()`         | 递归深度上限         | 默认 1000；是 Python 层限制。                        |
| `sys.setrecursionlimit(n)`        | 修改递归上限         | 调太高可能导致 C 栈溢出。                            |
| `sys.getdefaultencoding()`        | 内部默认编码         | 通常 `utf-8`，不是 `open()` 默认值。                 |
| `sys.getfilesystemencoding()`     | 文件系统编码         | 与平台和 locale 有关。                               |
| `sys.executable` / `prefix`       | 解释器路径与安装前缀 | 虚拟环境中 `prefix != base_prefix`。                 |

> [!WARNING]
> 不要把 `sys.setrecursionlimit()` 当成解决递归溢出的常规手段。它只提高 Python 层的计数上限，C 栈并不会跟着变大，设得过高可能直接让进程崩溃；优先把递归改成迭代。

## 5. 总结

- `sys` 管解释器自身：参数、导入路径、模块缓存、标准流、版本和限制。
- `argv` 适合简单脚本，复杂命令行交给 `argparse`。
- `version_info` 做版本分支，`platform`/`implementation` 识别环境。
- 标准流可重定向；并发场景优先 `logging`，别依赖全局 `stdout`。
- 递归限制、`sys.path` 都是全局状态，修改要收窄范围。

> [!TIP] 选型建议
> 入口脚本用 `sys.argv` 和 `sys.exit` 管参数与状态码；库代码保持“**只抛异常、不退出进程**”；涉及操作系统能力时转到 `os`，涉及命令行解析时转到 `argparse`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `sys.exit()` 和 `return` 有什么区别？

`return` 只结束当前函数；`sys.exit()` 抛出 `SystemExit`，会终止整个进程（线程里只终止该线程），沿途的 `finally` 仍会执行。库函数里不要调用它，否则调用方无法复用你的代码。

```python
import sys
# 注解说明输入是 str，返回 int
def parse(text: str) -> int:
    # isdigit 判断字符串是否全由数字组成
    if not text.isdigit():
        raise ValueError('需要数字')   # 库代码抛异常
    return int(text)

# 捕获异常后，统一在入口转换成退出码
try:
    parse('abc')
except ValueError:
    # SystemExit 会被解释器当作退出状态处理
    raise SystemExit(2)
```

### 6.2 为什么 `sys.path` 里找不到自己的模块？

直接运行脚本时，`sys.path[0]` 是脚本所在目录；用 `python -m` 时是当前目录。模块在别的目录时，可以设置 `PYTHONPATH`、以包的形式安装（`pip install -e .`），或统一用 `-m` 启动；不要在库代码里 `sys.path.insert(0, ...)` 掩盖结构问题。

```bash
# -m 把模块当脚本运行，sys.path[0] 是当前目录
python -m shop.cli            # 以包上下文运行，当前目录可导入 shop
# -e 是可编辑安装：指向源码目录，改代码不用重装
pip install -e .              # 开发时把项目装进环境
```

### 6.3 重定向了 `sys.stdout`，为什么原来的 `print` 没变？

`from sys import stdout` 在导入时就把名字绑定到了旧对象，之后 `sys.stdout = ...` 不会更新它。用 `redirect_stdout`，或始终通过 `sys.stdout` 访问；另外管道输出默认块缓冲，需要及时看到输出时加 `flush=True` 或运行 `python -u`。

```python
import sys
from contextlib import redirect_stdout
# 一个 with 同时管理文件和 stdout 重定向
with open('out.log', 'w', encoding='utf-8') as f, redirect_stdout(f):
    # 这条 print 被重定向，写进 out.log
    print('写入文件')
# with 结束后 sys.stdout 恢复，这条写到 stderr
print('继续走原来的 stdout', file=sys.stderr)
```
