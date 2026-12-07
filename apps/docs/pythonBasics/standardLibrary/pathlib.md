---
outline: [2, 3]
---

# 路径处理 (pathlib)

`pathlib` 用对象表示路径：`Path('data') / 'a.csv'` 既直观又能跨平台，读写、遍历、判断类型都挂在同一个对象上。新代码里，它通常比 `os.path` 的字符串拼接更安全。

> [!TIP] 相关阅读
> 环境变量与目录操作见 [操作系统接口 (os)](/pythonBasics/standardLibrary/os)；临时目录的自动清理见 [临时文件与目录 (tempfile)](/pythonBasics/standardLibrary/tempfile)；资源释放见 [上下文管理器](/pythonBasics/functions/contextManagers)；文件异常见 [异常处理](/pythonBasics/basic/exceptions)。

## 1. 模块概览

`pathlib` 解决“**把路径当成值来操作**”的问题。路径不再是要反复拼接、切分的字符串，而是有属性、有方法的对象：`/` 负责拼接，`.parent`、`.suffix`、`.stem` 负责分解，`.exists()`、`.read_text()` 负责访问文件系统。

[width(41,18,41)]

| 类型                                | 是否访问磁盘 | 用途                                                                             |
| :---------------------------------- | :----------- | :------------------------------------------------------------------------------- |
| `PurePath` / `Path`                 | 否 / 是      | `PurePath` 只做字符串运算；`Path` 提供 `exists`、`read_text`、`iterdir` 等 I/O。 |
| `PureWindowsPath` / `PurePosixPath` | 否           | 在任意平台上解析另一种风格的路径。                                               |

**该用 `pathlib`**：新代码的路径拼接、读写小文件、遍历与 glob、取文件名/扩展名、做相对路径。**不该用**：必须传 `bytes` 路径的底层接口；URL 解析用 `urllib.parse`；压缩包内部成员名用 `PurePosixPath` 或字符串，别用本机 `Path` 判断。

## 2. 基础使用

### 2.1 构造、拼接与分解

```python
from pathlib import Path
p = Path('data') / '2026' / 'report.csv'
print(p)                                  # data/2026/report.csv
print(Path.home(), Path.cwd())
print(p.parts, p.parent, p.name, p.stem, p.suffix)
```

`/` 是 `__truediv__` 的重载，遇到绝对路径会丢弃左边：`Path('a') / '/b'` 得到 `/b`。`parts` 是各段元组，`parent` 是上一级，`name` 是最后一段，`stem` 去掉最后一个后缀，`suffix` 是最后后缀（可能为空）。传给旧接口用 `str(p)` 或 `os.fspath(p)`。

### 2.2 读写与小文件判断

```python
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / 'note.txt'
    p.write_text('你好\n', encoding='utf-8')   # 创建或截断
    print(p.read_text(encoding='utf-8'))
    print(p.exists(), p.is_file(), p.stat().st_size)
```

`read_text`/`write_text` 一次读写整个文件，适合配置和小文本；大文件用 `p.open()` 逐行处理，避免全放进内存。编码始终显式写 `encoding='utf-8'`，否则不同平台会用 locale 默认值。`write_text` 会清空已有内容，不会追加。

### 2.3 遍历与 glob

```python
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    (root / 'x.txt').write_text('x', encoding='utf-8')
    (root / 'y.log').write_text('y', encoding='utf-8')
    print(sorted(p.name for p in root.iterdir()))        # ['x.txt', 'y.log']
    print(sorted(p.name for p in root.glob('**/*.txt'))) # ['x.txt']
    print(sorted(p.name for p in root.rglob('*.txt')))   # ['x.txt']
```

`iterdir()` 只列一层；`glob('*.txt')` 不递归；`**` 递归，`rglob('*.txt')` 等价于 `glob('**/*.txt')`。`pathlib` 的 glob 会匹配点开头的文件，这与 shell 不同；顺序依赖文件系统，需要稳定输出时排序。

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
    groups = defaultdict(list)
    for p in root.iterdir():
        groups[p.suffix].append(p.name)
    print(dict(groups))   # {'.py': ['a.py'], '.txt': ['b.txt']}
```

取舍：`iterdir` 适合单层；要递归换成 `rglob('*')`，但每个条目都可能触发 `stat`，目录特别大时 `os.walk` 更可控。

### 3.2 原子写配置文件

```python
import os, tempfile
from pathlib import Path
def write_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        f.write(text)
    os.replace(tmp, path)

write_atomic(Path(tempfile.gettempdir()) / 'demo.txt', 'ok')
```

取舍：同目录临时文件加 `os.replace` 才能保证同文件系统内的原子替换；写入失败时临时文件可能残留，生产代码应加 `try/finally` 清理。

### 3.3 防止路径穿越

```python
from pathlib import Path
def safe_join(root: Path, user_path: str) -> Path:
    target = (root / user_path).resolve()
    if not target.is_relative_to(root.resolve()):
        raise ValueError('路径越界')
    return target

print(safe_join(Path('/srv/data'), 'reports/2026.csv'))
```

取舍：`resolve()` 会解析符号链接，能挡住 `../` 和链接逃逸；如果业务允许链接指向外部，需要改用其他校验策略。

## 4. 高频属性与函数

[width(39,15,46)]

| API                                            | 用途                 | 返回值与常见坑                                                  |
| :--------------------------------------------- | :------------------- | :-------------------------------------------------------------- |
| `Path('...')` / `/`                            | 构造与拼接           | 返回 `Path`；绝对路径操作数会丢弃左边。                         |
| `name` / `stem` / `suffix` / `parts`           | 取文件名各部分与分段 | 均为 `str` 或元组；`suffix` 可能为空。                          |
| `exists` / `is_file` / `is_dir` / `is_symlink` | 存在、类型与链接判断 | `bool`；类型判断默认跟随链接。                                  |
| `resolve` / `absolute` / `relative_to`         | 绝对化与相对路径     | `resolve` 解析链接；`relative_to` 不在基准下抛 `ValueError`。   |
| `with_suffix()` / `with_name()`                | 替换后缀、文件名     | 返回新 `Path`；不改原对象。                                     |
| `as_posix()`                                   | 转 POSIX 风格字符串  | 统一用 `/`，适合清单和 URL。                                    |
| `iterdir()` / `glob` / `rglob`                 | 列目录、模式匹配     | 迭代器；顺序不保证，`glob` 默认不递归。                         |
| `mkdir` / `unlink` / `rename`                  | 创建、删文件、改名   | `unlink` 有 `missing_ok`；`rmdir` 只删空目录，删树用 `shutil`。 |
| `read_text` / `write_text`                     | 读写文本             | 整文件操作；始终显式 `encoding`。                               |

> [!WARNING]
> `Path('a') / 'b'` 得到相对路径，不会自动转成绝对路径；`resolve()` 会访问文件系统并解析链接，`absolute()` 只做字符串层面的绝对化。两者不要混用，也不要在路径不存在时假设 `resolve(strict=True)` 会成功。

## 5. 总结

- `pathlib` 把路径封装成对象，`/` 拼接、属性分解、方法访问文件系统；只做字符串运算时用 `PurePath`。
- 小文件用 `read_text`/`write_text`，大文件用 `open()`；编码显式写。
- `glob` 不递归，`rglob`/`**` 才递归；顺序不稳定，需要时排序。
- 跨平台清单用 `as_posix()`，判断子路径用 `is_relative_to()`。

选型建议：路径要参与拼接、判断、遍历就用 `pathlib`；必须兼容只收字符串或 `bytes` 的旧接口时，用 `str(p)`/`os.fspath(p)` 转出去；复制、移动、删树仍交给 `shutil`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `Path('a') + 'b'` 会报 `TypeError`？

`Path` 没有为 `+` 定义字符串拼接，应该用 `/`。需要传给只接受字符串的旧 API 时，显式 `str(p)`；不要用 `+` 或 `os.sep` 手动拼接，否则 Windows 和 POSIX 的规则要自己维护。

```python
from pathlib import Path
p = Path('data') / 'a.csv'
print(p, str(p))                    # data/a.csv data/a.csv
print(p.with_suffix('.txt').name)   # a.txt
```

### 6.2 `resolve()` 和 `absolute()` 有什么区别？

`resolve()` 会解析符号链接、消除 `..`，并访问文件系统；`absolute()` 只是把路径变为绝对路径，不解析链接。3.6+ 的 `resolve(strict=False)` 默认允许路径不存在，`strict=True` 时不存在会抛 `FileNotFoundError`。

```python
from pathlib import Path
p = Path('logs') / '..' / 'config.toml'
print(p.absolute())   # /当前目录/logs/../config.toml
print(p.resolve())    # /当前目录/config.toml，且已解析链接
```

### 6.3 `relative_to()` 为什么抛 `ValueError`？

它要求调用者确实位于参数所表示的路径之下，且默认做纯字符串比较，不解析 `..` 或链接。先对两边 `resolve()`，或先用 `is_relative_to()` 判断；只想要“任意两点的相对路径”时，用 `os.path.relpath()`。

```python
from pathlib import Path
root = Path('/srv/app').resolve()
target = Path('/srv/app/logs/a.txt').resolve()
print(target.relative_to(root).as_posix())   # logs/a.txt
```
