---
outline: [2, 3]
---

# 路径处理 (pathlib)

`pathlib` 用对象表示路径：`Path('data') / 'a.csv'` 既直观又能跨平台，读写、遍历、判断类型都挂在同一个对象上。新代码里，它通常比 `os.path` 的字符串拼接更安全。

> [!TIP] 相关阅读
> 大文件流式读写与 `open()` 模式见 [文件流与内存流 (io)](/pythonBasics/standardLibrary/filesAndSystem/io)；环境变量与目录操作见 [操作系统接口 (os)](/pythonBasics/standardLibrary/filesAndSystem/os)；临时目录的自动清理见 [临时文件与目录 (tempfile)](/pythonBasics/standardLibrary/filesAndSystem/tempfile)；资源释放见 [上下文管理器](/pythonBasics/functions/contextManagers)；文件异常见 [异常处理](/pythonBasics/basic/exceptions)。

## 1. 模块概览

`pathlib` 解决“**把路径当成值来操作**”的问题。路径不再是要反复拼接、切分的字符串，而是有属性、有方法的对象：`/` 负责拼接，`.parent`、`.suffix`、`.stem` 负责分解，`.exists()`、`.read_text()` 负责访问文件系统。

[width(41,18,41)]

| 类型                                | 是否访问磁盘 | 用途                                                                             |
| :---------------------------------- | :----------- | :------------------------------------------------------------------------------- |
| `PurePath` / `Path`                 | 否 / 是      | `PurePath` 只做字符串运算；`Path` 提供 `exists`、`read_text`、`iterdir` 等 I/O。 |
| `PureWindowsPath` / `PurePosixPath` | 否           | 在任意平台上解析另一种风格的路径。                                               |

## 2. 基础使用

### 2.1 构造、拼接与分解

```python
from pathlib import Path
# / 是 Path 重载的拼接运算符，会自动补上分隔符
p = Path('data') / '2026' / 'report.csv'
print(p)                                  # data/2026/report.csv（Windows 为 \）
# home() 返回用户主目录，cwd() 返回当前工作目录
print(Path.home(), Path.cwd())
# parts 是分段元组；parent 上一级；name 最后一段名称; stem 去掉后缀的名字; suffix 最后后缀
print(p.parts, p.parent, p.name, p.stem, p.suffix)
```

### 2.2 读写与小文件判断

```python
import tempfile
from pathlib import Path
# 临时目录在 with 结束时自动清理
with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / 'note.txt'
    # write_text 一次写入整个字符串，已存在则覆盖
    p.write_text('你好\n', encoding='utf-8')   # 创建或截断
    # read_text 一次读出整个文件内容为 str
    print(p.read_text(encoding='utf-8'))
    # stat() 返回文件元数据，st_size 是字节数
    print(p.exists(), p.is_file(), p.stat().st_size)
```

> [!TIP]
> `read_text`/`write_text` 一次读写整个文件，适合配置和小文本；大文件用 `p.open()` 逐行处理，避免全放进内存。编码始终显式写 `encoding='utf-8'`，否则不同平台会用 locale 默认值。`write_text` 会清空已有内容，不会追加。

### 2.3 遍历目录：`iterdir`

```python
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    # root 是目录 Path，可反复用于拼接
    root = Path(tmp)
    (root / 'x.txt').write_text('x', encoding='utf-8')
    (root / 'y.log').write_text('y', encoding='utf-8')
    # iterdir 只列当前一层；生成器取 name 后排序
    print(sorted(p.name for p in root.iterdir()))        # ['x.txt', 'y.log']
```

`iterdir()` 只返回当前一层的条目，不递归；顺序依赖文件系统，需要稳定输出时自己排序。

### 2.4 `glob` 与 `rglob` 递归匹配

```python
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    (root / 'x.txt').write_text('x', encoding='utf-8')
    (root / 'y.log').write_text('y', encoding='utf-8')
    # glob 里的 ** 表示递归匹配任意层目录
    print(sorted(p.name for p in root.glob('**/*.txt'))) # ['x.txt']
    # rglob('*.txt') 等价于 glob('**/*.txt')
    print(sorted(p.name for p in root.rglob('*.txt')))   # ['x.txt']
```

### 2.5 创建、删除与重命名

```python
import tempfile
from pathlib import Path

# 用临时目录演示文件与目录操作，离开 with 块后自动清理，不污染磁盘
with tempfile.TemporaryDirectory() as tmp:
    sub = Path(tmp) / 'a' / 'b'
    # parents=True 递归创建父目录，exist_ok=True 目录已存在时不报错
    sub.mkdir(parents=True, exist_ok=True)

    f1 = sub / 'draft.txt'
    f1.write_text('hello', encoding='utf-8')

    # rename 重命名或移动；返回值是新路径的 Path 对象
    f2 = f1.rename(sub / 'final.txt')
    # replace 覆盖式替换目标文件，在 Windows 与 POSIX 上行为一致
    f3 = f2.replace(sub / 'release.txt')
    print(f3.name, f3.read_text(encoding='utf-8'))   # release.txt hello

    # unlink 删除文件；missing_ok=True（3.8+）在文件不存在时也不报错
    f3.unlink(missing_ok=True)
    f3.unlink(missing_ok=True)   # 重复删除不会抛 FileNotFoundError

    # rmdir 只能删除空目录；删完文件后再删除目录
    sub.rmdir()
    print(sub.exists())          # False
```

`mkdir(parents=True, exist_ok=True)` 是最常用的幂等建目录写法。重命名时要注意区分 `rename()` 和 `replace()`：目标文件已存在时，`rename()` 在 Windows 上会抛 `FileExistsError`，而 `replace()` 在各平台都会直接覆盖目标。删除单个文件用 `unlink(missing_ok=True)`，删除空目录用 `rmdir()`；如果目录非空，需用 `shutil.rmtree()` 递归删除。

## 3. 高频应用场景

### 3.1 按扩展名分组文件

```python
import tempfile
from collections import defaultdict
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    for name in ('a.py', 'b.txt'):
        (root / name).write_text('', encoding='utf-8')
    # defaultdict(list) 给缺失的键自动创建空列表
    groups = defaultdict(list)
    for p in root.iterdir():
        # 用扩展名做分组键，把文件名追加到对应列表
        groups[p.suffix].append(p.name)
    # dict() 把 defaultdict 转成普通字典再打印
    print(dict(groups))   # {'.py': ['a.py'], '.txt': ['b.txt']}
```

`iterdir` 适合单层；要递归换成 `rglob('*')`，但每个条目都可能触发 `stat`，目录特别大时 `os.walk` 更可控。

### 3.2 原子写配置文件

```python
import os, tempfile
from pathlib import Path
# 类型注解：path 是 Path，text 是 str，-> None 表示无返回值
def write_atomic(path: Path, text: str) -> None:
    # exist_ok=True 让目录已存在时也不报错
    path.parent.mkdir(parents=True, exist_ok=True)
    # mkstemp 返回 (文件描述符, 临时文件路径)
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    # fdopen 把文件描述符包装成文本文件对象
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        f.write(text)
    # os.replace 在同一文件系统内原子替换目标文件
    os.replace(tmp, path)

# gettempdir() 返回系统临时目录，再用 / 拼出文件路径
write_atomic(Path(tempfile.gettempdir()) / 'demo.txt', 'ok')
```

同目录临时文件加 `os.replace` 才能保证同文件系统内的原子替换；写入失败时临时文件可能残留，生产代码应加 `try/finally` 清理。

### 3.3 防止路径穿越

```python
from pathlib import Path
# 参数带类型注解，-> Path 表示返回 Path 对象
def safe_join(root: Path, user_path: str) -> Path:
    # resolve() 消除 .. 并解析符号链接，得到真实路径
    target = (root / user_path).resolve()
    # is_relative_to 判断 target 是否位于根目录之下
    if not target.is_relative_to(root.resolve()):
        # 越界就抛异常，拒绝访问根目录外的文件
        raise ValueError('路径越界')
    return target

# 正常相对路径会拼到 /srv/data 下并通过校验
print(safe_join(Path('/srv/data'), 'reports/2026.csv'))
```

`resolve()` 会解析符号链接，能挡住`../`和链接逃逸;如果业务允许链接指向外部，需要改用其他校验策略。

## 4. 高频属性与函数

[width(34,15,51)]

| API                                            | 用途                 | 返回值与常见坑                                                           |
| :--------------------------------------------- | :------------------- | :----------------------------------------------------------------------- |
| `Path('...')` / `/`                            | 构造与拼接           | 返回 `Path`；绝对路径操作数会丢弃左边。                                  |
| `name` / `stem` / `suffix` / `parts`           | 取文件名各部分与分段 | 均为 `str` 或元组；`suffix` 可能为空。                                   |
| `exists` / `is_file` / `is_dir` / `is_symlink` | 存在、类型与链接判断 | `bool`；类型判断默认跟随链接。                                           |
| `resolve` / `absolute` / `relative_to`         | 绝对化与相对路径     | `resolve` 解析链接；`relative_to` 不在基准下抛 `ValueError`。            |
| `with_suffix()` / `with_name()`                | 替换后缀、文件名     | 返回新 `Path`；不改原对象。                                              |
| `as_posix()`                                   | 转 POSIX 风格字符串  | 统一用 `/`，适合清单和 URL。                                             |
| `iterdir()` / `glob` / `rglob`                 | 列目录、模式匹配     | 迭代器；顺序不保证，`glob` 默认不递归。                                  |
| `mkdir` / `unlink` / `rename`                  | 创建、删文件、改名   | `mkdir` 常用 `parents=True, exist_ok=True`；`unlink` 支持 `missing_ok`。 |
| `replace(target)`                              | 覆盖式重命名/移动    | 跨平台覆盖已有目标；`rename` 在 Windows 目标存在会报错。                 |
| `rmdir()`                                      | 删除空目录           | 目录非空抛 `OSError`；删除非空目录树用 `shutil.rmtree()`。               |
| `read_text` / `write_text`                     | 读写文本             | 整文件操作；始终显式 `encoding`。                                        |

> [!WARNING]
> `Path('a') / 'b'` 得到相对路径，不会自动转成绝对路径；`resolve()` 会访问文件系统并解析链接，`absolute()` 只做字符串层面的绝对化。两者不要混用，也不要在路径不存在时假设 `resolve(strict=True)` 会成功。

## 5. 总结

- `pathlib` 把路径封装成对象，`/` 拼接、属性分解、方法访问文件系统；只做字符串运算时用 `PurePath`。
- 小文件用 `read_text`/`write_text`，大文件用 `open()`；编码显式写。
- `glob` 不递归，`rglob`/`**` 才递归；顺序不稳定，需要时排序。
- 跨平台清单用 `as_posix()`，判断子路径用 `is_relative_to()`。

> [!TIP] 选型建议
> 路径要参与拼接、判断、遍历就用 `pathlib`；必须兼容只收字符串或 `bytes` 的旧接口时，用 `str(p)`/`os.fspath(p)` 转出去；复制、移动、删树仍交给 `shutil`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `Path('a') + 'b'` 会报 `TypeError`？

`Path` 没有为 `+` 定义字符串拼接，应该用 `/`。需要传给只接受字符串的旧 API 时，显式 `str(p)`；不要用 `+` 或 `os.sep` 手动拼接，否则 Windows 和 POSIX 的规则要自己维护。

```python
from pathlib import Path
# Path 不支持 + 拼接字符串，路径拼接要用 /
p = Path('data') / 'a.csv'
print(p, str(p))                    # data/a.csv data/a.csv
# with_suffix 返回替换后缀的新 Path，原对象不变
print(p.with_suffix('.txt').name)   # a.txt
```

### 6.2 `resolve()` 和 `absolute()` 有什么区别？

`resolve()` 会解析符号链接、消除 `..`，并访问文件系统；`absolute()` 只是把路径变为绝对路径，不解析链接。3.6+ 的 `resolve(strict=False)` 默认允许路径不存在，`strict=True` 时不存在会抛 `FileNotFoundError`。

```python
from pathlib import Path
# 构造带 .. 的相对路径，此时还未访问文件系统
p = Path('logs') / '..' / 'config.toml'
# absolute 只补全为绝对路径，不消除 ..
print(p.absolute())   # /当前目录/logs/../config.toml
# resolve 会访问文件系统，规范化 .. 并解析链接
print(p.resolve())    # /当前目录/config.toml，且已解析链接
```

### 6.3 `relative_to()` 为什么抛 `ValueError`？

它要求调用者确实位于参数所表示的路径之下，且默认做纯字符串比较，不解析 `..` 或链接。先对两边 `resolve()`，或先用 `is_relative_to()` 判断；只想要“**任意两点的相对路径**”时，用 `os.path.relpath()`。

```python
from pathlib import Path
# 两边都 resolve，保证相对比较的基准一致
root = Path('/srv/app').resolve()
target = Path('/srv/app/logs/a.txt').resolve()
# relative_to 求相对路径，as_posix 统一用 / 分隔
print(target.relative_to(root).as_posix())   # logs/a.txt
```
