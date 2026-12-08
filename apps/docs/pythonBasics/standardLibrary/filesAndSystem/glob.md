---
outline: [2, 3]
---

# 文件名匹配 (glob)

`glob` 用 shell 风格的通配符查找文件：`*` 匹配任意多个字符，`?` 匹配单个字符，`[]` 匹配字符集合。它只返回路径字符串，不读取文件内容，也不保证顺序。

> [!TIP] 相关阅读
> 面向对象的路径操作见 [路径处理 (pathlib)](/pythonBasics/standardLibrary/filesAndSystem/pathlib)；目录遍历见 [操作系统接口 (os)](/pythonBasics/standardLibrary/filesAndSystem/os)；批量复制或删除见 [文件操作 (shutil)](/pythonBasics/standardLibrary/filesAndSystem/shutil)。

## 1. 模块概览

按扩展名、日期前缀或目录层级找文件时，手写 `os.walk` 加字符串判断很啰嗦。`glob` 把常见的 shell 通配符翻译成文件系统查找，一行就能筛出目标路径。

[width(13,37,50)]

| 模式     | 含义                            | 示例                                 |
| :------- | :------------------------------ | :----------------------------------- |
| `*`      | 任意多个字符（不跨目录）        | `*.py` 匹配当前目录的 Python 文件。  |
| `?`      | 单个字符                        | `file?.txt` 匹配 `file1.txt`。       |
| `[abc]`  | 字符集合中的任意一个            | `[ab].txt` 匹配 `a.txt`、`b.txt`。   |
| `[!abc]` | 不在集合中的任意一个            | `[!a].txt` 排除 `a.txt`。            |
| `**`     | 任意层目录，需 `recursive=True` | `**/*.py` 递归匹配所有 Python 文件。 |

**该用**：按文件名模式快速筛选、脚本里做批量处理。**不该用**：需要复杂条件、排序或元数据筛选时，用 `pathlib.Path.glob` 或 `os.scandir` 自己判断更灵活。

## 2. 基础使用

### 2.1 单层匹配

```python
import glob, tempfile
from pathlib import Path

# with 结束时自动删除临时目录，演示不会留下垃圾文件
with tempfile.TemporaryDirectory() as tmp:
    # Path(tmp, name) 把目录和文件名拼成完整路径，write_text 写空文件
    for name in ('a.py', 'b.py', 'c.txt'):
        Path(tmp, name).write_text('', encoding='utf-8')
    # / 运算符用于拼接路径；glob 返回匹配列表，只匹配一层目录
    print(glob.glob(str(Path(tmp) / '*.py')))
```

`glob` 只匹配一层目录，`*` 不会跨过分隔符。返回的路径保留你传入的前缀形式：传相对路径就返回相对路径，传绝对路径就返回绝对路径。

### 2.2 递归匹配

```python
import glob, tempfile
from pathlib import Path

# 临时目录在 with 块结束后自动清理
with tempfile.TemporaryDirectory() as tmp:
    # 用 / 拼出子目录路径，mkdir() 创建这一层目录
    (Path(tmp) / 'sub').mkdir()
    Path(tmp, 'a.py').write_text('', encoding='utf-8')
    Path(tmp, 'sub', 'b.py').write_text('', encoding='utf-8')
    # str() 把 Path 转成字符串模式；** 表示任意层目录
    pattern = str(Path(tmp) / '**' / '*.py')
    # recursive=True 才让 ** 递归；sorted 保证输出顺序稳定
    print(sorted(glob.glob(pattern, recursive=True)))
```

`**` 只有在 `recursive=True` 时才表示“**任意层目录**”；否则它和普通 `*` 一样只匹配一层。

### 2.3 `iglob` 惰性迭代

```python
import glob, tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    for i in range(3):
        # f-string 把整数 i 插进文件名，生成 0.txt、1.txt、2.txt
        Path(tmp, f'{i}.txt').write_text('', encoding='utf-8')
    # iglob 返回迭代器，边匹配边产出，不会一次性建列表
    for path in glob.iglob(str(Path(tmp) / '*.txt')):
        # Path(path).name 只取路径最后一段，即文件名
        print(Path(path).name)
```

`glob()` 一次性返回列表，文件很多时占用内存；`iglob()` 返回迭代器，边找边处理。

## 3. 高频应用场景

### 3.1 批量处理某类文件

```python
import glob, tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    for name in ('a.log', 'b.log', 'c.txt'):
        Path(tmp, name).write_text('x', encoding='utf-8')
    # *.log 只筛出 .log 文件，c.txt 不会出现在结果里
    for path in glob.glob(str(Path(tmp) / '*.log')):
        print(Path(path).name)
```

`glob` 只负责找路径，删除或改写前最好再确认一次文件类型和范围。

### 3.2 生成可复用的匹配模式

```python
import glob
# 文件名里的 [ 和 * 都会被转义，避免被当成通配符
print(glob.escape('data[1]/*.csv'))   # data[[]1]/[*].csv
```

文件名里本身带 `[`、`*`、`?` 时，先用 `glob.escape` 转义，否则 `[1]` 会被当成字符集合。

## 4. 高频属性与函数

[width(33,22,45)]

| API                        | 用途             | 返回值与常见坑                 |
| :------------------------- | :--------------- | :----------------------------- |
| `glob.glob(pattern)`       | 返回匹配路径列表 | 顺序不保证；不匹配返回空列表。 |
| `glob.iglob(pattern)`      | 返回迭代器       | 适合文件很多的场景。           |
| `glob.escape(pathname)`    | 转义通配符       | 处理文件名里的 `*`、`?`、`[`。 |
| `glob.has_magic(pathname)` | 判断是否含通配符 | 纯静态检查，不访问文件系统。   |
| `recursive=True`           | 让 `**` 递归     | 不传时 `**` 只匹配一层。       |

## 5. 总结

- `glob` 用 `*`、`?`、`[]` 按文件名筛选，返回路径字符串。
- `**` 递归必须显式传 `recursive=True`。
- 返回顺序不保证，需要稳定顺序时自己 `sorted()`。
- 文件很多用 `iglob`；需要更多筛选条件用 `pathlib` 或 `os.scandir`。

> [!TIP] 选型建议
> 按文件名模式快速筛选用 `glob`；递归且需要更多条件用 `pathlib.Path.glob`；需要元数据或剪枝用 `os.scandir` / `os.walk`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `**/*.py` 没有递归到子目录？

`**` 的递归语义需要 `recursive=True` 才生效，默认只当普通 `*` 用。加上参数后才会进入子目录。

```python
import glob
# 只有传 recursive=True，** 才会进入子目录递归匹配
print(glob.glob('**/*.py', recursive=True))
```

### 6.2 `glob` 会匹配隐藏文件吗？

默认不会。`*` 不以点开头，就不会匹配 `.git`、`.env` 这类隐藏文件；需要时把点写进模式，例如 `.*` 或 `**/.*`。

```python
import glob, tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    Path(tmp, '.env').write_text('', encoding='utf-8')
    Path(tmp, 'a.txt').write_text('', encoding='utf-8')
    # * 不匹配以点开头的文件，所以结果里没有 .env
    print(glob.glob(str(Path(tmp) / '*')))     # 只有 a.txt
    # 把点写进模式 .* 才能显式匹配隐藏文件
    print(glob.glob(str(Path(tmp) / '.*')))    # 只有 .env
```
