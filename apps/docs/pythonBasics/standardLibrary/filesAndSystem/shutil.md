---
outline: [2, 3]
---

# 高层文件操作 (shutil)

`shutil` 把“**复制文件、搬目录、删整棵树、打压缩包**”这类 shell 常用操作收进标准库。它建立在 `os` 之上，处理的是**文件内容与目录结构**，不负责解析路径。

> [!TIP] 相关阅读
> 路径对象见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)；底层目录与环境操作见 [操作系统接口 (os)](/pythonBasics/standardLibrary/filesAndSystem/os)；临时目录的自动清理见 [临时文件与目录 (tempfile)](/pythonBasics/standardLibrary/filesAndSystem/tempfile)；资源释放见 [上下文管理器](/pythonBasics/functions/contextManagers)。

## 1. 模块概览

`shutil` 解决“**整文件、整目录地搬运数据**”的问题：`copy`/`copy2` 复制文件，`copytree` 复制目录树，`move` 移动，`rmtree` 删除非空目录，`make_archive`/`unpack_archive` 打包解包，`disk_usage`/`which`/`get_terminal_size` 提供系统辅助信息。参数普遍接受 `os.PathLike`，返回路径时多为 `str`。

[width(15,44,41)]

| 任务       | 代表 API                              | 特点                                 |
| :--------- | :------------------------------------ | :----------------------------------- |
| 复制文件   | `copy`、`copy2`、`copyfile`           | 元数据保留程度不同，按需选择。       |
| 目录树     | `copytree`、`move`、`rmtree`          | 递归复制、移动、删除，注意符号链接。 |
| 归档与系统 | `make_archive`、`disk_usage`、`which` | 压缩/解压、查磁盘、找可执行文件。    |

## 2. 基础使用

### 2.1 `copy`：复制内容与权限

```python
import shutil, tempfile
from pathlib import Path

# with 保证退出时自动删除临时目录
with tempfile.TemporaryDirectory() as tmp:
    # pathlib 的 / 运算符用来拼接路径
    src = Path(tmp) / 'a.txt'
    # 写入文本，并显式指定编码
    src.write_text('hello', encoding='utf-8')
    # copy 复制内容，同时复制权限位
    shutil.copy(src, Path(tmp) / 'b.txt')       # 内容 + 权限
    # 排序后列出目录内容，确认目标文件已生成
    print([p.name for p in sorted(Path(tmp).iterdir())])   # ['a.txt', 'b.txt']
```

`copy` 的目标可以是文件路径或已存在的目录（传目录时沿用源文件名），复制内容的同时复制权限位。源和目标相同会抛 `SameFileError`；返回目标路径。

### 2.2 `copy2`：额外保留时间戳

```python
import shutil, tempfile
from pathlib import Path

# with 保证退出时自动删除临时目录
with tempfile.TemporaryDirectory() as tmp:
    # pathlib 的 / 运算符用来拼接路径
    src = Path(tmp) / 'a.txt'
    # 写入文本，并显式指定编码
    src.write_text('hello', encoding='utf-8')
    # copy2 在 copy 基础上再复制时间戳
    shutil.copy2(src, Path(tmp) / 'c.txt')      # 再加时间戳
    # 排序后列出目录内容，确认目标文件已生成
    print([p.name for p in sorted(Path(tmp).iterdir())])   # ['a.txt', 'c.txt']
```

`copy2` 在 `copy` 基础上再尽力复制访问/修改时间。它不保留属主、ACL 和扩展属性，跨平台不要把“**元数据完整**”当保证。

### 2.3 `copyfile`：只复制字节

```python
import shutil, tempfile
from pathlib import Path

# with 保证退出时自动删除临时目录
with tempfile.TemporaryDirectory() as tmp:
    # pathlib 的 / 运算符用来拼接路径
    src = Path(tmp) / 'a.txt'
    # 写入文本，并显式指定编码
    src.write_text('hello', encoding='utf-8')
    # copyfile 只搬字节，不复制任何元数据
    shutil.copyfile(src, Path(tmp) / 'd.txt')   # 只复制内容
    # 排序后列出目录内容，确认目标文件已生成
    print([p.name for p in sorted(Path(tmp).iterdir())])   # ['a.txt', 'd.txt']
```

`copyfile` 只搬字节，不复制任何元数据(**描述文件本身的信息**)。与 `copy` 不同，它要求目标必须是文件路径（传目录会抛 `IsADirectoryError`），源和目标相同会抛 `SameFileError`。

### 2.4 `copytree`：递归复制目录树

```python
import shutil, tempfile
from pathlib import Path
# 临时目录在 with 结束时自动清理
with tempfile.TemporaryDirectory() as tmp:
    # 用 / 拼接出源目录路径
    src = Path(tmp) / 'src'
    # parents=True 会顺带创建缺失的上级目录
    (src / 'sub').mkdir(parents=True)
    (src / 'a.txt').write_text('a', encoding='utf-8')
    dst = Path(tmp) / 'dst'
    # 递归复制整棵目录树，目标默认须不存在
    shutil.copytree(src, dst)                 # 目标默认不能已存在
```

`copytree` 默认 `symlinks=False`，会把链接指向的内容复制成普通文件；`symlinks=True` 保留链接本身，但可能带出悬空链接。3.8+ 可用 `dirs_exist_ok=True` 合并到已存在目录。

### 2.5 `move`：移动文件或目录

```python
import shutil, tempfile
from pathlib import Path
# 临时目录在 with 结束时自动清理
with tempfile.TemporaryDirectory() as tmp:
    # 用 / 拼接出源目录路径
    src = Path(tmp) / 'src'
    src.mkdir()
    (src / 'a.txt').write_text('a', encoding='utf-8')
    # 同盘移动是改名，跨盘则复制后删除
    shutil.move(src, Path(tmp) / 'moved')
```

### 2.6 `rmtree`：递归删除目录树

```python
import shutil, tempfile
from pathlib import Path
# 临时目录在 with 结束时自动清理
with tempfile.TemporaryDirectory() as tmp:
    target = Path(tmp) / 'moved'
    target.mkdir()
    (target / 'a.txt').write_text('a', encoding='utf-8')
    # 递归删除整个目录树，操作不可逆
    shutil.rmtree(target)
    # exists() 确认目录已被删除
    print((Path(tmp) / 'moved').exists())     # False
```

## 3. 高频应用场景

### 3.1 同步静态资源

```python
import shutil
from pathlib import Path
# 参数注解 : Path 和返回注解 -> None 只是类型提示
def sync_static(src: Path, dst: Path) -> None:
    # dirs_exist_ok 允许合并到已存在目录，symlinks 保留链接本身
    shutil.copytree(src, dst, dirs_exist_ok=True, symlinks=True,
                    # ignore_patterns 返回忽略函数，按名字排除文件
                    ignore=shutil.ignore_patterns('*.map', '__pycache__', '.DS_Store'))

# 实际调用示例，需先准备好源目录
# sync_static(Path('public'), Path('dist/static'))
```

`copytree` 只覆盖同名文件，**不会删除**目标里已废弃的文件；要真正镜像，先用 `rmtree` 清空或交给 `rsync`。`ignore_patterns` 按名字匹配，不是完整路径。

### 3.2 打包发布产物

```python
import shutil, tempfile
from pathlib import Path
# with 结束后临时目录自动删除
with tempfile.TemporaryDirectory() as tmp:
    # 构造用来打包的源目录
    src = Path(tmp) / 'build'
    # 创建这个目录
    src.mkdir()
    # 放入一个示例文件
    (src / 'index.html').write_text('ok', encoding='utf-8')
    # 首个参数是归档名（不含扩展名），'gztar' 指定压缩格式
    archive = shutil.make_archive(str(Path(tmp) / 'release'), 'gztar', root_dir=src)
    # make_archive 返回归档文件的完整路径
    print(Path(archive).name)   # release.tar.gz
```

`gztar` 体积小、保留权限，适合 Unix 部署；`zip` 跨平台更稳。归档不是增量备份，每次都会重新打包。

### 3.3 检查磁盘空间与解释器

```python
import shutil
# disk_usage 返回具名元组，.free 是剩余字节；1024**3 换算成 GiB
free_gb = shutil.disk_usage('.').free / 1024**3
# 剩余不足 1 GiB 时用 SystemExit 退出脚本
if free_gb < 1:
    raise SystemExit('磁盘空间不足')
# which 在 PATH 中查找，找不到返回 None，or 取下一个候选
python = shutil.which('python3') or shutil.which('python')
# f-string 的 :.1f 保留一位小数；fallback 用于非终端环境
print(f'{free_gb:.1f} GiB free, python={python}', shutil.get_terminal_size(fallback=(80, 24)))
```

`disk_usage` 在部分网络文件系统上可能返回误导值;`which`只看`PATH`,找不到已安装但未加入路径的程序。

## 4. 高频属性与函数

[width(28,20,52)]

| API                               | 用途           | 返回值与常见坑                               |
| :-------------------------------- | :------------- | :------------------------------------------- |
| `copyfile` / `copy` / `copy2`     | 复制文件       | 返回目标路径；元数据保留程度递增。           |
| `copymode` / `copystat`           | 复制权限/状态  | 只改元数据；权限失败可能抛 `OSError`。       |
| `copytree`                        | 复制目录树     | 目标默认须不存在；3.8+ 有 `dirs_exist_ok`。  |
| `move`                            | 移动文件或目录 | 同盘改名，跨盘复制后删除。                   |
| `rmtree`                          | 删除非空目录树 | 拒绝符号链接；3.12+ 用 `onexc` 处理错误。    |
| `ignore_patterns`                 | 构造忽略规则   | 返回函数，按名字匹配，配合 `copytree`。      |
| `disk_usage(path)`                | 磁盘容量       | `(total, used, free)` 字节；网络盘可能不准。 |
| `which(cmd)`                      | 查找可执行文件 | 返回路径或 `None`；Windows 查 `PATHEXT`。    |
| `make_archive` / `unpack_archive` | 创建/解压归档  | 格式可按扩展名推断；解压不防路径穿越。       |
| `get_terminal_size`               | 终端宽高       | 非 TTY 时读 `COLUMNS`/`LINES` 或 fallback。  |
| `chown`                           | 修改属主       | 仅 Unix；Windows 不可用。                    |

> [!WARNING]
> `shutil.rmtree` 是不可逆操作。删除前确认路径来自可信配置，并避免把变量直接拼进根目录；在 Windows 上只读文件可能导致删除失败，需要先处理权限。

## 5. 总结

- `shutil` 处理整文件、整目录的高层操作，路径运算仍交给 `pathlib` 或 `os.path`。
- 复制三件套按元数据需求选：`copyfile` < `copy` < `copy2`。
- `copytree` 是合并复制，不是镜像同步；`rmtree` 删除整棵树且不可逆。
- 归档适合发布物搬运，但解压不可信压缩包前必须校验路径；系统探测工具不替代专业监控。

> [!TIP] 选型建议
> 只要“**复制/移动/删除/打包**”就用 `shutil`；需要原子替换用 `os.replace`；需要同步语义用 `rsync` 或在应用层实现删除多余文件。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `copy2` 没有保留所有元数据？

`copy2` 只尽力复制权限位和访问/修改时间，属主、ACL、扩展属性都不保证。

```python
import shutil, tempfile
from pathlib import Path
# 临时目录在 with 结束时自动删除
with tempfile.TemporaryDirectory() as tmp:
    # 分号把两条简单语句写在同一行
    src = Path(tmp) / 'a.txt'; src.write_text('x', encoding='utf-8')
    dst = Path(tmp) / 'b.txt'
    # copy2 会尽力复制权限和时间等元数据
    shutil.copy2(src, dst)
    # stat().st_mode 含权限位，比较两者是否相同
    print(dst.stat().st_mode == src.stat().st_mode)   # 权限位通常一致
```

### 6.2 `copytree` 目标已存在为什么报 `FileExistsError`？

默认语义要求目标不存在，避免误覆盖。3.8+ 传 `dirs_exist_ok=True` 可以合并到已存在目录，但它只覆盖同名文件，不会删除目标里多出来的内容；需要镜像时先清理目标。

```python
import shutil, tempfile
from pathlib import Path
# 临时目录用完自动删除
with tempfile.TemporaryDirectory() as tmp:
    # 创建源目录
    src = Path(tmp) / 'src'
    src.mkdir()
    # 源目录里放一个文件
    (src / 'a.txt').write_text('a', encoding='utf-8')
    # 目标目录刻意先创建好
    dst = Path(tmp) / 'dst'
    dst.mkdir()
    # dirs_exist_ok=True 时才允许目标已存在
    shutil.copytree(src, dst, dirs_exist_ok=True)
    # 确认文件已复制到目标目录
    print((dst / 'a.txt').exists())   # True
```

### 6.3 `rmtree` 删除失败或误删符号链接怎么办？

`rmtree` 遇到符号链接会拒绝执行，这是保护；删除失败常见于 Windows 只读文件、文件仍被占用或权限不足。3.12+ 用 `onexc` 记录并处理单个错误，不要轻易 `ignore_errors=True` 掩盖问题。执行前务必打印并校验绝对路径。

```python
import shutil, tempfile
from pathlib import Path
# onexc 回调接收函数、路径和异常，用于处理单个删除错误
def on_error(func, path, exc):
    print('删除失败:', path, exc)

with tempfile.TemporaryDirectory() as tmp:
    # 构造待删除的目录路径
    target = Path(tmp) / 'build'
    # parents=True 自动创建缺失的上级目录
    (target / 'sub').mkdir(parents=True)
    # onexc 逐条报告错误，不中断整次删除
    shutil.rmtree(target, onexc=on_error)
    # 检查目标目录是否已不存在
    print(target.exists())   # False
```
