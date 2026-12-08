---
outline: [2, 3]
---

# 操作系统接口 (os)

`os` 把环境变量、进程状态、目录遍历和路径操作暴露成 Python 函数。它是最贴近系统的一层标准库接口，`pathlib`、`shutil`、`tempfile` 都在它之上或与它配合。

> [!TIP] 相关阅读
> 面向对象的路径写法见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)；临时目录见 [临时文件与目录 (tempfile)](/pythonBasics/standardLibrary/filesAndSystem/tempfile)；解释器状态见 [解释器与运行时 (sys)](/pythonBasics/standardLibrary/filesAndSystem/sys)；文件异常见 [异常处理](/pythonBasics/basic/exceptions)。

## 1. 模块概览

`os` 解决“**让 Python 调用操作系统能力**”的问题：读环境变量、切换工作目录、遍历目录、增删文件、获取路径信息。它大多返回 `str` 或 `bytes`，路径参数接受字符串、字节以及实现了 `os.PathLike` 的对象（包括 `pathlib.Path`）。

[width(18,15,67)]

| 层次         | 代表      | 定位                                                   |
| :----------- | :-------- | :----------------------------------------------------- |
| 系统接口     | `os`      | 函数式，直接对应系统调用，跨平台差异由标准库抹平。     |
| 路径工具     | `os.path` | `join`、`split`、`exists`，处理字符串或做少量 `stat`。 |
| 对象路径     | `pathlib` | 把路径封装成 `Path`，可读性更好，新代码优先。          |
| 高层文件操作 | `shutil`  | 复制、移动、删除目录树、打包，内部调用 `os`。          |

## 2. 基础使用

### 2.1 工作目录：`getcwd` 与 `chdir`

```python
import os

old = os.getcwd()                        # 返回绝对路径
print(old)

try:
    os.chdir(os.path.expanduser('~'))    # 切到用户主目录
    print(os.getcwd())                   # 相对路径现在以此目录为基准
finally:
    os.chdir(old)                        # 必须还原，避免影响后续代码
```

`chdir` 修改的是进程级状态，所有线程共享；切走后，相对路径都以新目录为基准。脚本里通常用 `try/finally` 保证还原。`expanduser('~')` 把 `~` 展开成当前用户的主目录。

### 2.2 环境变量：`environ` 与 `getenv`

```python
import os

os.environ['APP_MODE'] = 'dev'           # 键和值都必须是 str
print(os.environ['APP_MODE'])            # dev

print(os.getenv('APP_MODE'))             # dev，缺键返回 None
print(os.getenv('APP_DEBUG', '0'))       # 0，缺键时用默认值
```

`environ['X']` 缺键会抛 `KeyError`，`getenv` 则返回默认值。修改只对当前进程和之后启动的子进程生效，不会回写父进程；Windows 下变量名不区分大小写。

### 2.3 路径工具：`join`、`split`、`splitext`、`abspath`

```python
import os

base = os.path.join('data', '2026', 'report.csv')  # 用平台分隔符拼接
print(base)                                  # data/2026/report.csv（Windows 为 \）
print(os.path.split(base))                   # ('data/2026', 'report.csv')
print(os.path.splitext(base))                # ('data/2026/report', '.csv')
print(os.path.abspath(base))                 # 补成绝对路径，不解析符号链接
print(os.path.isdir('data'), os.path.isfile(base))  # 取决于当前目录是否存在
```

`join` 用平台分隔符拼接，但不会规范化 `..`；后一个参数是绝对路径时会丢弃前面的部分。`split` 拆目录和文件名，`splitext` 只按最后一个点拆扩展名。`abspath` 不解析符号链接，`realpath` 才解析。`isdir`/`isfile` 返回 `bool`，权限不足时可能返回 `False`。

### 2.4 单层遍历：`listdir`

```python
import os, tempfile

# 创建临时目录
# TemporaryDirectory 在 with 结束时自动删除整个目录
with tempfile.TemporaryDirectory() as tmp:
    # makedirs 递归创建缺失的父目录
    os.makedirs(os.path.join(tmp, 'a', 'b'))
    # with open(...) 保证文件用完自动关闭
    with open(os.path.join(tmp, 'a', 'b', 'x.txt'), 'w', encoding='utf-8') as f:
        f.write('hello')
    # listdir 只返回名字，不保证顺序
    print(os.listdir(tmp))          # ['a']，不进入子目录
```

`listdir` 只返回当前一层的名字，不进入子目录，顺序也不保证。需要文件类型或大小，改用 `scandir`。

### 2.5 带属性的遍历：`scandir`

```python
import os, tempfile

with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, 'a', 'b'))
    with open(os.path.join(tmp, 'a', 'b', 'x.txt'), 'w', encoding='utf-8') as f:
        f.write('hello')
    # scandir 返回 DirEntry，条目自带 is_dir 等属性缓存
    with os.scandir(tmp) as entries:
        # 列表推导式把每个条目转成 (名字, 是否目录) 元组
        print([(e.name, e.is_dir()) for e in entries])  # [('a', True)]
```

`scandir` 返回 `DirEntry`，在支持的系统上自带缓存的 `stat`，比 `listdir` 加 `stat` 更快，且应放进 `with` 关闭。列表推导式把每个条目转成 `(名字, 是否目录)`。

### 2.6 递归遍历：`walk`

```python
import os, tempfile

with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, 'a', 'b'))
    with open(os.path.join(tmp, 'a', 'b', 'x.txt'), 'w', encoding='utf-8') as f:
        f.write('hello')
    # walk 逐层产出 (当前目录, 子目录名列表, 文件名列表)
    for root, dirs, files in os.walk(tmp):
        print(root, dirs, files)    # 自顶向下，逐层产出
```

`walk` 默认自顶向下，每次产出 `(当前目录, 子目录列表, 文件列表)`。原地修改 `dirs` 可以剪枝：`dirs[:] = [d for d in dirs if d != '.git']`。

## 3. 高频应用场景

### 3.1 批量整理文件名

```python
import os, tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    # 先造两个大小写和空格都不规范的文件名
    for name in ('Report Final.TXT', '  Data 2026.CSV'):
        Path(tmp, name).write_text('x', encoding='utf-8')
    for entry in os.scandir(tmp):
        # splitext 只按最后一个点拆成基名和扩展名
        stem, ext = os.path.splitext(entry.name)
        # f-string 里可调用方法：去空格、转小写、空格换下划线
        new = f'{stem.strip().lower().replace(" ", "_")}{ext.lower()}'
        if new != entry.name:
            os.rename(entry.path, os.path.join(tmp, new))
    # sorted 让输出顺序稳定，便于核对
    print(sorted(os.listdir(tmp)))   # ['data_2026.csv', 'report_final.txt']
```

### 3.2 遍历目录统计扩展名

```python
import os, tempfile
from collections import Counter
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    for name in ('a.py', 'b.PY'):
        Path(tmp, name).write_text('', encoding='utf-8')
    # Counter 是专用计数字典，缺失的键按 0 处理
    counts = Counter()
    # 用 _ 忽略不需要的当前目录名
    for _, dirs, files in os.walk(tmp):
        # 切片赋值原地修改 dirs，walk 会据此跳过隐藏目录
        dirs[:] = [d for d in dirs if not d.startswith('.')]
        # 生成器表达式逐个产出扩展名，update 批量计数
        counts.update(os.path.splitext(n)[1].lower() for n in files)
    print(counts)                    # Counter({'.py': 2})
```

### 3.3 读取环境变量作为配置

```python
import os
# getenv 查不到时返回第二个参数，避免 KeyError
host = os.getenv('APP_HOST', '127.0.0.1')
# 环境变量值都是 str，要显式 int() 转成整数
port = int(os.getenv('APP_PORT', '8000'))
# in {...} 判断是否属于允许的真值集合，返回 bool
debug = os.getenv('APP_DEBUG', '').lower() in {'1', 'true', 'yes'}
print(host, port, debug)
```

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

> [!TIP] 选型建议
> 少量环境变量和目录操作直接用 `os`；路径一旦要拼接、判断、相对化，换成 `pathlib.Path`；整目录复制或删除再引入 `shutil`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么手写 `'dir' + '/' + 'file'` 在 Windows 上会出问题？

Windows 接受 `/`，但旧接口和日志常显示 `\`，而且你无法保证边界处是否已经带分隔符。用 `os.path.join` 或 `pathlib` 的 `/`，它们会处理分隔符和绝对路径规则。

```python
import os
# join 按当前平台选 / 或 \，不要自己拼分隔符
print(os.path.join('data', '2026', 'a.csv'))  # 自动用平台分隔符
```

### 6.2 修改 `os.environ` 后，为什么父进程看不到？

`environ` 是当前进程的副本，修改只对当前进程和之后启动的子进程生效。跨进程传递配置时，由父进程设置环境变量后再启动子进程，或改用命令行参数、配置文件。

```py
import os, subprocess, sys
# 字典的 | 合并生成新副本，不修改当前进程的 environ
env = os.environ | {'APP_MODE': 'test'}
# 把 env 传给子进程；sys.executable 是当前解释器路径
subprocess.run([sys.executable,'-c','import os;print(os.getenv("APP_MODE"))'],env=env)
```

### 6.3 `os.remove` 删目录、`os.rmdir` 删非空目录为什么都报错？

`remove` 只删文件，`rmdir` 只删空目录，这是有意的保护。删除整棵目录树用 `shutil.rmtree`；执行前确认路径不是 `/` 或用户目录，避免误删。

```python
import shutil, tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    # pathlib 的 / 运算符用于拼接路径
    target = Path(tmp) / 'build'
    # parents=True 递归创建缺失的父目录
    (target / 'sub').mkdir(parents=True)
    (target / 'sub' / 'a.txt').write_text('x', encoding='utf-8')
    # rmtree 递归删除整棵目录树
    shutil.rmtree(target)          # 非空目录也能删
    # 删除后 exists() 返回 False
    print(target.exists())         # False
```
