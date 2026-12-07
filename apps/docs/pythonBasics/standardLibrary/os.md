---
outline: [2, 3]
---

# 操作系统接口 (os)

`os` 把环境变量、进程状态、目录遍历和路径操作暴露成 Python 函数。它是最贴近系统的一层标准库接口，`pathlib`、`shutil`、`tempfile` 都在它之上或与它配合。

> [!TIP] 相关阅读
> 面向对象的路径写法见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/pathlib)；临时目录见 [临时文件与目录 (tempfile)](/pythonBasics/standardLibrary/tempfile)；解释器状态见 [解释器与运行时 (sys)](/pythonBasics/standardLibrary/sys)；文件异常见 [异常处理](/pythonBasics/basic/exceptions)。

## 1. 模块概览

`os` 解决“**让 Python 调用操作系统能力**”的问题：读环境变量、切换工作目录、遍历目录、增删文件、获取路径信息。它大多返回 `str` 或 `bytes`，路径参数接受字符串、字节以及实现了 `os.PathLike` 的对象（包括 `pathlib.Path`）。

[width(18,15,67)]

| 层次         | 代表      | 定位                                                   |
| :----------- | :-------- | :----------------------------------------------------- |
| 系统接口     | `os`      | 函数式，直接对应系统调用，跨平台差异由标准库抹平。     |
| 路径工具     | `os.path` | `join`、`split`、`exists`，处理字符串或做少量 `stat`。 |
| 对象路径     | `pathlib` | 把路径封装成 `Path`，可读性更好，新代码优先。          |
| 高层文件操作 | `shutil`  | 复制、移动、删除目录树、打包，内部调用 `os`。          |

**该用 `os`**：环境变量、`getcwd`/`chdir`、`scandir`/`walk` 遍历、需要文件描述符或权限位、兼容只收字符串路径的旧接口。**不该用**：拼路径优先 `pathlib`；执行外部命令用 `subprocess`；复制目录用 `shutil.copytree`。`os.path` 在 POSIX 上对应 `posixpath`，Windows 上对应 `ntpath`。

## 2. 基础使用

### 2.1 工作目录、环境变量与路径

```python
import os
old = os.getcwd()
try:
    os.chdir(os.path.expanduser('~'))        # 进程级切换，所有线程共享
    os.environ['APP_MODE'] = 'dev'           # 只影响当前进程和子进程
    print(os.getcwd(), os.getenv('APP_MODE'))

    base = os.path.join('data', '2026', 'report.csv')
    print(base, os.path.split(base), os.path.splitext(base))
    print(os.path.abspath(base), os.path.isdir('data'), os.path.isfile(base))
finally:
    os.chdir(old)                            # 必须还原
```

`chdir` 切走后，相对路径以新目录为基准。环境变量的键和值都是字符串；`environ['X']` 缺键抛 `KeyError`，`getenv` 返回默认值，修改不会回写父进程，Windows 的变量名不区分大小写。`join` 用平台分隔符拼接但不会规范化 `..`，后一个参数是绝对路径时会丢弃前面的部分；`abspath` 不解析符号链接，`realpath` 才解析。

### 2.2 遍历：`listdir`、`scandir`、`walk`

```python
import os, tempfile

with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, 'a', 'b'))
    with open(os.path.join(tmp, 'a', 'b', 'x.txt'), 'w', encoding='utf-8') as f:
        f.write('hello')
    print(os.listdir(tmp))          # 顺序不保证，只返回名字
    with os.scandir(tmp) as entries:
        print([(e.name, e.is_dir()) for e in entries])
    for root, dirs, files in os.walk(tmp):
        print(root, dirs, files)    # 自顶向下，逐层产出
```

`scandir` 返回 `DirEntry`，在支持的系统上自带缓存的 `stat`，比 `listdir` 加 `stat` 更快，且应放进 `with` 关闭。`walk` 默认自顶向下，原地修改 `dirs` 可以剪枝：`dirs[:] = [d for d in dirs if d != '.git']`。

## 3. 高频应用场景

### 3.1 批量整理文件名

```python
import os, tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    for name in ('Report Final.TXT', '  Data 2026.CSV'):
        Path(tmp, name).write_text('x', encoding='utf-8')
    for entry in os.scandir(tmp):
        stem, ext = os.path.splitext(entry.name)
        new = f'{stem.strip().lower().replace(" ", "_")}{ext.lower()}'
        if new != entry.name:
            os.rename(entry.path, os.path.join(tmp, new))
    print(sorted(os.listdir(tmp)))   # ['data_2026.csv', 'report_final.txt']
```

取舍：`scandir` 适合只处理一层目录；改名没有冲突检测，真实脚本应先判断目标是否存在，或改成带日期、ID 的天然唯一规则。

### 3.2 遍历目录统计扩展名

```python
import os, tempfile
from collections import Counter
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    for name in ('a.py', 'b.PY'):
        Path(tmp, name).write_text('', encoding='utf-8')
    counts = Counter()
    for _, dirs, files in os.walk(tmp):
        dirs[:] = [d for d in dirs if not d.startswith('.')]
        counts.update(os.path.splitext(n)[1].lower() for n in files)
    print(counts)                    # Counter({'.py': 2})
```

取舍：`walk` 简单直观，但只拿到文件名，需要大小时还得 `getsize`；目录特别大时，用 `scandir` 自己递归更可控。

### 3.3 读取环境变量作为配置

```python
import os
host = os.getenv('APP_HOST', '127.0.0.1')
port = int(os.getenv('APP_PORT', '8000'))
debug = os.getenv('APP_DEBUG', '').lower() in {'1', 'true', 'yes'}
print(host, port, debug)
```

取舍：`getenv` 适合少量配置；需要类型校验、必填检查和 `.env` 文件时用 `pydantic-settings`，别在业务代码里散落 `int(os.environ[...])`。

## 4. 高频属性与函数

[width(30,20,50)]

| API                                     | 用途                 | 返回值与常见坑                                                 |
| :-------------------------------------- | :------------------- | :------------------------------------------------------------- |
| `os.getcwd` / `os.chdir`                | 读取或切换工作目录   | `getcwd` 返回绝对路径；`chdir` 无返回，影响所有线程。          |
| `os.environ` / `getenv`                 | 读写环境变量         | 值为 `str`；缺键抛 `KeyError` 或返回默认值。                   |
| `os.scandir(path='.')`                  | 带属性的目录项迭代   | `DirEntry` 迭代器，需 `with`；比 `listdir` 少一次 `stat`。     |
| `os.walk(top)`                          | 递归遍历目录树       | 产出 `(dirpath, dirnames, filenames)`；改 `dirnames` 可剪枝。  |
| `os.mkdir` / `makedirs`                 | 创建目录             | `mkdir` 单层；`makedirs` 递归，`exist_ok` 控制已存在。         |
| `os.remove` / `rename`                  | 删除或改名           | `remove` 只删文件；`rename` 同盘移动，Windows 目标存在会失败。 |
| `os.path.join(*parts)`                  | 拼路径               | `str`；绝对路径参数会丢弃前面的部分。                          |
| `os.path.split` / `splitext`            | 拆目录、拆扩展名     | 均为二元组；`splitext` 只认最后一个点。                        |
| `os.path.abspath` / `realpath`          | 转绝对路径           | `abspath` 不解析链接，`realpath` 会访问文件系统。              |
| `os.path.exists` / `isdir` / `isfile`   | 存在与类型判断       | `bool`；权限不足可能返回 `False`。                             |
| `os.path.getsize(path)`                 | 文件大小             | 字节数；目录上的行为依赖平台。                                 |
| `os.sep` / `os.linesep` / `os.PathLike` | 平台分隔符与路径协议 | POSIX `/`、`\n`；Windows `\`、`\r\n`。                         |

> [!WARNING]
> 不要把 `os.sep` 拼进要写入配置文件或 URL 的路径。对外交换用 `pathlib.Path.as_posix()`，否则 Windows 生成的 `\` 在 Unix 上无法解析。

## 5. 总结

- `os` 是函数式的系统接口层，负责环境变量、进程状态、目录遍历和底层文件操作。
- `os.path` 抹平了分隔符差异，但不做规范化，也不解析符号链接。
- 新代码的路径拼接和属性访问优先 `pathlib`；整目录复制、删除交给 `shutil`。
- 遍历优先 `os.scandir`，递归用 `os.walk` 并修改 `dirnames` 剪枝。

选型建议：少量环境变量和目录操作直接用 `os`；路径一旦要拼接、判断、相对化，换成 `pathlib.Path`；整目录复制或删除再引入 `shutil`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么手写 `'dir' + '/' + 'file'` 在 Windows 上会出问题？

Windows 接受 `/`，但旧接口和日志常显示 `\`，而且你无法保证边界处是否已经带分隔符。用 `os.path.join` 或 `pathlib` 的 `/`，它们会处理分隔符和绝对路径规则。

```python
import os
print(os.path.join('data', '2026', 'a.csv'))  # 自动用平台分隔符
```

### 6.2 修改 `os.environ` 后，为什么父进程看不到？

`environ` 是当前进程的副本，修改只对当前进程和之后启动的子进程生效。跨进程传递配置时，由父进程设置环境变量后再启动子进程，或改用命令行参数、配置文件。

```python
import os, subprocess, sys
env = os.environ | {'APP_MODE': 'test'}
subprocess.run([sys.executable, '-c', 'import os; print(os.getenv("APP_MODE"))'], env=env)
```

### 6.3 `os.remove` 删目录、`os.rmdir` 删非空目录为什么都报错？

`remove` 只删文件，`rmdir` 只删空目录，这是有意的保护。删除整棵目录树用 `shutil.rmtree`；执行前确认路径不是 `/` 或用户目录，避免误删。

```python
import shutil, tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    target = Path(tmp) / 'build'
    (target / 'sub').mkdir(parents=True)
    (target / 'sub' / 'a.txt').write_text('x', encoding='utf-8')
    shutil.rmtree(target)          # 非空目录也能删
    print(target.exists())         # False
```
