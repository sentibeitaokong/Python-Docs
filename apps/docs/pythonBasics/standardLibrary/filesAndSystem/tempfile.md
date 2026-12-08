---
outline: [2, 3]
---

# 临时文件与目录 (tempfile)

`tempfile` 负责安全地创建临时文件和目录：名字随机、创建过程避免竞争条件、用完能自动清理。它解决的是“**程序运行中需要一个只活一小会儿的落盘位置**”的问题。

> [!TIP] 相关阅读
> `with` 的退出语义见 [上下文管理器](/pythonBasics/functions/contextManagers)；路径对象见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)；删除目录树见 [高层文件操作 (shutil)](/pythonBasics/standardLibrary/filesAndSystem/shutil)；环境变量与权限见 [操作系统接口 (os)](/pythonBasics/standardLibrary/filesAndSystem/os)。

## 1. 模块概览

`tempfile` 的核心价值是**安全创建 + 明确生命周期**。它在系统临时目录（`gettempdir()`）下生成随机名字，用原子的创建方式避免“**先检查再创建**”的竞争；`TemporaryDirectory`、`NamedTemporaryFile` 等还可以在 `with` 退出时自动删除。

[width(29,15,56)]

| API                    | 有可见路径 | 生命周期与用途                               |
| :--------------------- | :--------- | :------------------------------------------- |
| `TemporaryFile`        | 通常没有   | 关闭即删，适合进程内临时数据。               |
| `NamedTemporaryFile`   | 有         | 可把路径交给外部工具，按 `delete` 控制删除。 |
| `TemporaryDirectory`   | 有         | `with` 退出时递归删除整个目录。              |
| `SpooledTemporaryFile` | 没有       | 先放内存，超过阈值再落盘。                   |
| `mkstemp` / `mkdtemp`  | 有         | 只创建，不自动删，调用方负责清理。           |

**该用 `tempfile`**：导出前的暂存文件、需要路径的外部命令、测试用的临时目录、可能很大的中间结果。**不该用**：需要长期保存的文件；需要可预测名字的缓存；`mktemp()` 已弃用且不安全，不要再用。

## 2. 基础使用

### 2.1 `TemporaryDirectory`

```python
import tempfile
from pathlib import Path
# with 进入时创建临时目录，退出时自动递归删除
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)      # tmp 是 str 路径，转成 Path 便于拼接
    # Path 的 / 运算符拼接子路径，write_text 一步写入文本
    (root / 'data.txt').write_text('hello', encoding='utf-8')
    print(root.exists(), (root / 'data.txt').read_text(encoding='utf-8'))
print(root.exists())   # False
```

`with` 退出时，无论正常结束还是抛异常，目录都会被递归删除。返回值是 `str` 路径，可以直接传给 `Path`。支持 `prefix`、`suffix`、`dir` 控制位置；3.10+ 可用 `ignore_cleanup_errors=True` 避免清理失败掩盖原异常。

### 2.2 `TemporaryFile`

```python
import tempfile
# 无路径的临时文件，关闭（离开 with）时自动删除
with tempfile.TemporaryFile(mode='w+', encoding='utf-8') as f:
    f.write('hello')
    f.seek(0)                        # 写指针在末尾，先回到开头再读
    print(f.read(), f.name)   # POSIX 上 name 是文件描述符整数
```

`TemporaryFile` 没有可传递的路径，关闭即删除，适合纯内部使用。

### 2.3 `NamedTemporaryFile`

```python
import tempfile
from pathlib import Path
# delete=False 保留文件，退出 with 后路径仍然有效
with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as f:
    f.write('报告')
    name = f.name
with open(name, encoding='utf-8') as f:   # 关闭后再按路径打开
    print(f.read())
Path(name).unlink()   # delete=False 不会自动删，调用方负责清理
```

`NamedTemporaryFile` 暴露 `name`，可交给其他进程；默认 `delete=True`，`with` 结束或关闭时删除，跨平台需要“**先关闭再按路径打开**”时用 `delete=False` 并手动清理。3.12 新增 `delete_on_close`，区分关闭时删还是退出时删；要完全手动控制时用 `mkstemp`/`mkdtemp`，`gettempdir()` 可查看默认临时目录。

## 3. 高频应用场景

### 3.1 导出前暂存并原子替换

```python
import tempfile
from pathlib import Path
# dir='.' 让临时目录与目标同盘，替换才能原子完成
with tempfile.TemporaryDirectory(dir='.') as tmp:
    target = Path('result.csv')
    staging = Path(tmp) / 'result.csv'   # 在临时目录里准备新内容
    staging.write_text('a,b\n1,2\n', encoding='utf-8')
    staging.replace(target)   # 同一文件系统内原子替换
    print(target.read_text(encoding='utf-8'))
# 清理演示留在当前目录的 result.csv
target.unlink()
```

临时目录必须和目标在同一文件系统，`replace` 才能原子生效；把暂存文件放到系统临时目录，跨盘时会失败。

### 3.2 把临时文件交给外部命令

```python
import subprocess, sys, tempfile
from pathlib import Path
# delete=False：离开 with 后文件仍在，可交给外部命令读取
with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
    f.write('{"ok": true}')
    name = f.name
try:
    # check=True 表示命令返回非零时抛异常；capture_output 收集输出
    result = subprocess.run(
        [sys.executable, '-c', 'import json,sys; print(json.load(open(sys.argv[1]))["ok"])', name],
        text=True, capture_output=True, check=True)
    print(result.stdout.strip())   # True
finally:
    # finally 无论是否异常都会执行，确保临时文件被清理
    Path(name).unlink(missing_ok=True)
```

`delete=False` 并先关闭文件，孩子进程才能可靠打开；Windows 对已打开文件的重开有共享限制。用 `sys.executable` 启动同版本解释器，避免依赖系统里的 `python`。

### 3.3 用 `SpooledTemporaryFile` 缓冲结果

```python
import tempfile
# max_size 是字节阈值，超过后内容自动从内存转移到磁盘
with tempfile.SpooledTemporaryFile(max_size=64 * 1024, mode='w+', encoding='utf-8') as spool:
    for i in range(10_000):
        spool.write(f'row {i}\n')     # f-string 把循环变量插入字符串
    spool.seek(0)                     # 读之前把位置移回开头
    print(sum(1 for _ in spool))      # 文件可逐行迭代，统计总行数
```

小结果留在内存，超过 `max_size` 才自动落盘，兼顾速度和内存；它没有路径，不能交给外部命令，默认是二进制模式，文本模式要显式写 `mode='w+'` 和编码。

## 4. 高频属性与函数

[width(34,20,46)]

| API                          | 返回值          | 生命周期与平台注意                                  |
| :--------------------------- | :-------------- | :-------------------------------------------------- |
| `TemporaryDirectory`         | `str` 路径      | `with` 退出时递归删除；可 `ignore_cleanup_errors`。 |
| `TemporaryFile`              | 文件对象        | 关闭即删；POSIX 上 `.name` 是 fd 整数。             |
| `NamedTemporaryFile`         | 文件对象        | 默认关闭即删；有 `.name`，可传外部工具。            |
| `SpooledTemporaryFile`       | 文件对象        | 内存转磁盘；无路径；默认二进制模式。                |
| `mkstemp`                    | `(fd, path)`    | 不自动删；必须关闭或 `fdopen`。                     |
| `mkdtemp`                    | `str` 路径      | 不自动删；用 `shutil.rmtree` 清理。                 |
| `gettempdir` / `gettempdirb` | `str` / `bytes` | 读环境变量并缓存；可用 `dir=` 覆盖。                |
| `mktemp`                     | `str` 路径      | 已弃用，存在竞争和安全风险。                        |
| `delete` / `delete_on_close` | 参数            | `delete_on_close` 为 3.12+；Windows 行为不同。      |

> [!WARNING]
> 不要用“**自己生成随机文件名 + `open()`**”代替 `tempfile`。检查和创建之间的时间差会让攻击者有机会抢占路径；`mkstemp` 的原子创建才是安全做法。

## 5. 总结

- `tempfile` 解决安全创建和生命周期管理，优先用 `with` 让清理自动化。
- 纯内部数据用 `TemporaryFile`；需要路径用 `NamedTemporaryFile`；整目录用 `TemporaryDirectory`。
- `mkstemp`/`mkdtemp` 只负责创建，fd 和目录都要调用方清理；临时目录不能当持久化存储。
- 跨平台重开临时文件时先关闭；Windows 对已打开文件有共享限制。

> [!TIP] 选型建议
> 能 `with` 就不要手动删；需要原子替换时让临时目录和目标同盘；需要外部命令读文件时用 `NamedTemporaryFile(delete=False)` 并 `try/finally` 清理。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 Windows 上 `NamedTemporaryFile` 关不掉或打不开？

Windows 对已打开文件的重开有共享限制，默认的删除语义还可能让路径在关闭前不可用。跨平台最稳的写法是 `delete=False`、离开 `with` 后再按路径打开，最后手动删除；3.12+ 也可用 `delete_on_close=False` 调整删除时机。

```python
import tempfile
from pathlib import Path
# 先写入并关闭，Windows 上才能按路径重新打开
with tempfile.NamedTemporaryFile('w', delete=False, encoding='utf-8') as f:
    f.write('data')
    name = f.name
try:
    print(Path(name).read_text(encoding='utf-8'))  # 按保存的路径读回
finally:
    Path(name).unlink(missing_ok=True)   # 手动删除，delete=False 不会自动删
```

### 6.2 `TemporaryDirectory` 退出时为什么删不掉？

常见原因是目录里还有打开的文件（尤其 Windows）、文件只读或权限不足。先确保所有文件句柄已关闭；清理失败但不想中断主流程时用 `ignore_cleanup_errors=True`，并记录日志，别静默忽略。

```python
import tempfile
from pathlib import Path
# 清理失败时只记录错误，不抛异常中断主流程
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    # Path 可接收多个片段拼接路径，等价于 Path(tmp) / 'a.txt'
    Path(tmp, 'a.txt').write_text('x', encoding='utf-8')
```

### 6.3 `mkstemp` 返回的文件描述符不关会怎样？

fd 会一直占用，直到进程结束；大量调用会耗尽描述符，Windows 上还会锁住文件导致删除失败。用 `os.fdopen(fd, ...)` 接管并在 `with` 中关闭，或显式 `os.close(fd)`；不要改用不安全的 `mktemp()`。

```python
import os, tempfile
from pathlib import Path
fd, name = tempfile.mkstemp()   # 返回 (文件描述符, 路径)，不自动删除
# 用文件对象接管 fd，with 退出时自动关闭
with os.fdopen(fd, 'w', encoding='utf-8') as f:
    f.write('ok')
Path(name).unlink(missing_ok=True)   # 调用方负责清理文件
```
