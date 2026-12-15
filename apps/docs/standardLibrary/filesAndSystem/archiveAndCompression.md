---
outline: [2, 3]
---

# 归档与流式压缩 (zipfile、tarfile & gzip)

`shutil.make_archive` 适合把整个文件夹一键打成压缩包，但日常后端与数据处理更常遇到精细需求：**不落盘在内存里检查并读取用户上传的 `.zip` 知识库文档、流式逐行读取几 GB 的 `.jsonl.gz` 大模型语料、以及在解压外部归档前拦截恶意路径穿越攻击**。这三件事分别由标准库的 `zipfile`、`gzip` 和 `tarfile` 承担。

> [!TIP] 相关阅读
> 整目录一键打包与解包见 [高层文件操作 (shutil)](/standardLibrary/filesAndSystem/shutil)；配合内存二进制流无落盘解压见 [文件流与内存流 (io)](/standardLibrary/filesAndSystem/io)；路径越界安全校验见 [路径处理 (pathlib)](/standardLibrary/filesAndSystem/pathlib)。

## 1. 模块概览

[width(15,16,69)]

| 模块      | 处理格式              | 核心定位与典型场景                                              |
| :-------- | :-------------------- | :-------------------------------------------------------------- |
| `zipfile` | `.zip`                | 同时具备多文件归档与单文件随机索引能力，跨平台上传下载首选。    |
| `tarfile` | `.tar`、`.tar.gz` 等  | Unix / 容器镜像 / 开源发布物标准归档格式，保留完整权限位。      |
| `gzip`    | `.gz`（单文件字节流） | 只压缩单个流（不打包多文件），常用于 `.jsonl.gz` 语料与日志流。 |

## 2. 基础使用

### 2.1 `zipfile`：列出清单、按需读取与创建

`ZipFile` 把目录索引存在文件末尾，因此**无需解压整个压缩包**就能瞬间列出所有文件名（`namelist()`），或单独打开其中某一个文件流式读取。注意新建压缩包时必须显式传入 `compression=zipfile.ZIP_DEFLATED`，否则默认 `ZIP_STORED` 只打包不压缩：

```python
import tempfile
import zipfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    zip_path = Path(tmp) / 'docs.zip'

    # ZIP_DEFLATED 启用标准 Deflate 压缩；writestr 可直接把字符串或字节写入归档条目
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr('guide/intro.md', '# 知识库简介\n欢迎使用')
        zf.writestr('guide/config.json', '{"version": 1}')

    # 'r' 模式只读打开：先看清单，再按需读取指定条目，无需解压到磁盘
    with zipfile.ZipFile(zip_path, 'r') as zf:
        print(zf.namelist())  # ['guide/intro.md', 'guide/config.json']
        raw = zf.read('guide/intro.md')
        print(raw.decode('utf-8').splitlines()[0])  # # 知识库简介
```

### 2.2 `gzip`：流式读写单文件压缩流（`.jsonl.gz` / `.log.gz`）

`gzip.open()` 的用法与内置 `open()` 完全一致：传入 `'wt'` / `'rt'`（文本压缩模式）并指定 `encoding='utf-8'`，就能像遍历普通文本文件一样**边解压边逐行迭代**，处理上百万行的大模型评测数据集也只占几 KB 内存：

```python
import gzip
import json
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    gz_path = Path(tmp) / 'dataset.jsonl.gz'

    # 'wt' 表示文本写模式自动做 gzip 压缩，每写一行即流式压缩入盘
    with gzip.open(gz_path, 'wt', encoding='utf-8') as f:
        for i in range(2):
            f.write(json.dumps({'id': i,'prompt':f'问题 {i}'}, ensure_ascii=False)+'\n')

    # 'rt' 表示文本读模式流式解压，for line in f 内存中始终只驻留单行
    with gzip.open(gz_path, 'rt', encoding='utf-8') as f:
        records = [json.loads(line) for line in f]
    print(records[1]['prompt'])  # 问题 1
```

如果数据本身在内存中，也可以直接用 `gzip.compress(b'...')` 和 `gzip.decompress(blob)` 做纯字节串压缩与还原。

### 2.3 `tarfile`：读写 `.tar.gz` 归档与安全过滤

`tarfile.open()` 通过模式串后缀指定压缩算法：`'w:gz'` 创建 `.tar.gz`，`'r:*'` 自动识别未压缩、gzip、bz2 或 xz 格式的 tar 包。在 Python 3.12+ 中调用 `extractall()` 解压时，**务必传入 `filter='data'`**，由标准库自动拦截绝对路径、越界 `../` 和危险设备文件：

```python
import tarfile
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    src_file = root / 'hello.txt'
    src_file.write_text('tar 内容', encoding='utf-8')
    tar_path = root / 'bundle.tar.gz'

    # 'w:gz' 创建经 gzip 压缩的 tar 包；arcname 控制包内保存的相对路径名
    with tarfile.open(tar_path, 'w:gz') as tf:
        tf.add(src_file, arcname='docs/hello.txt')

    out_dir = root / 'extracted'
    # 'r:*' 自动探测压缩算法；filter='data'（3.12+）开启严格数据安全过滤防路径逃逸
    with tarfile.open(tar_path, 'r:*') as tf:
        tf.extractall(out_dir, filter='data')
    print((out_dir / 'docs' / 'hello.txt').read_text(encoding='utf-8'))  # tar 内容
```

## 3. 高频应用场景

### 3.1 结合 `BytesIO` 在内存中无落盘解析上传的 `.zip`

在 FastAPI 文件上传接口中，用户传来的小型 `.zip` 文档包往往只有几 MB。用 `io.BytesIO` 把字节流直接交给 `ZipFile`，即可在内存里筛选 `.md` / `.txt` 文本送去向量化分块，全程零磁盘临时文件开销：

```python
import io
import zipfile

def parse_uploaded_zip(raw_bytes: bytes) -> dict[str, str]:
    docs: dict[str, str] = {}
    # BytesIO 把网络收到的 bytes 包装成类文件流，直接在内存中随机读取 zip 索引
    with zipfile.ZipFile(io.BytesIO(raw_bytes), 'r') as zf:
        for info in zf.infolist():
            # 跳过目录条目、macOS 自动生成的隐藏垃圾目录以及非 Markdown 文件
            if info.is_dir() or info.filename.startswith('__MACOSX/'):
                continue
            if info.filename.endswith('.md') and info.file_size <= 2_000_000:
                docs[info.filename] = zf.read(info.filename).decode('utf-8')
    return docs

# 构造一份内存 zip 字节流验证无落盘提取
buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr('faq.md', '# 常见问题')
    z.writestr('__MACOSX/._faq.md', 'junk')
print(parse_uploaded_zip(buf.getvalue()))  # {'faq.md': '# 常见问题'}
```

### 3.2 安全解压不可信 `.zip`（防御 Zip Slip 与炸弹）

攻击者可以手工构造包内文件名为 `../../etc/cron.d/evil` 的恶意压缩包（**Zip Slip 漏洞**），或构造几 KB 解压出几十 GB 的**压缩炸弹（Zip Bomb）**。生产后端解压用户上传的 `.zip` 时，必须逐条校验目标路径与累计解压字节上限：

```python
import shutil
import tempfile
import zipfile
from pathlib import Path

def safe_extract_zip(zip_path: Path, dest_dir: Path, max_total_bytes: int = 50_000_000) -> None:
    dest_root = dest_dir.resolve()
    total_written = 0

    with zipfile.ZipFile(zip_path, 'r') as zf:
        for info in zf.infolist():
            # 1. 解析真实目标路径，确认严格位于目标根目录之下，拦截 ../ 越界
            target = (dest_root / info.filename).resolve()
            if not target.is_relative_to(dest_root):
                raise ValueError(f'拒绝越界归档路径: {info.filename}')

            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue

            # 2. 流式按块拷贝并实时累加真实写出字节（不可轻信包头伪造的 info.file_size）
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info, 'r') as src, open(target, 'wb') as dst:
                while chunk := src.read(65536):
                    total_written += len(chunk)
                    if total_written > max_total_bytes:
                        raise ValueError('解压体积超出安全上限，疑似压缩炸弹')
                    dst.write(chunk)

with tempfile.TemporaryDirectory() as tmp:
    z_file = Path(tmp) / 'ok.zip'
    with zipfile.ZipFile(z_file, 'w') as z:
        z.writestr('sub/a.txt', 'safe')
    out = Path(tmp) / 'out'
    safe_extract_zip(z_file, out)
    print((out / 'sub' / 'a.txt').read_text(encoding='utf-8'))  # safe
```

## 4. 高频属性与函数

[width(46,15,39)]

| API                                    | 用途                 | 返回值与常见坑                                                |
| :------------------------------------- | :------------------- | :------------------------------------------------------------ |
| `ZipFile(file, mode, compression=...)` | 打开/创建 ZIP 归档   | **默认 `ZIP_STORED` 不压缩**；写压缩包需传 `ZIP_DEFLATED`     |
| `zf.namelist()` / `zf.infolist()`      | 文件名列表 / 元数据  | `ZipInfo.file_size` 为未压缩大小（但恶意包可伪造包头数值）    |
| `zf.open(name)` / `zf.read(name)`      | 流式打开 / 整块读取  | `zf.open` 返回二进制流，大条目优先流式读取避免撑爆内存        |
| `zf.writestr(arcname, data)`           | 直接把内存数据写进包 | 无需先落盘临时文件即可生成归档条目                            |
| `gzip.open(file, 'rt', encoding=...)`  | 流式读写 `.gz` 文本  | 默认 `'rb'` 二进制模式；读文本记得写 `'rt'` 并显式指定编码    |
| `gzip.compress(data)` / `decompress`   | 内存字节串压缩/解压  | 适合 HTTP 载荷压缩与 Redis 大字段缓存压缩                     |
| `tarfile.open(name, 'r:*')`            | 自动识别并打开 tar   | `extractall` 在 3.12+ 务必加 `filter='data'` 防路径与链接逃逸 |

## 5. 总结

- **多文件跨平台分发与内存随机读取选 `zipfile`**（写文件记得开 `ZIP_DEFLATED`）；**单文件大文本流（`.jsonl.gz`）选 `gzip.open(..., 'rt')`**；**Linux 部署包选 `tarfile`**。
- **不可信归档绝不裸调 `extractall()`**：`tarfile` 开启 `filter='data'`，`zipfile` 逐条做 `is_relative_to` 路径边界检查与真实写出字节限流。
- 配合 `io.BytesIO`，`zipfile`、`tarfile` 与 `gzip` 全部支持纯内存流式打包与解析，非常适合 Web 上传下载接口。

> [!TIP] 选型建议
> 信任的本地目录整包备份直接用 `shutil.make_archive` 最省事；一旦涉及**读取包内指定文件、内存流无落盘处理或解压外部用户上传文件**，改用 `zipfile` / `tarfile` / `gzip` 精细控制。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么用 `ZipFile('a.zip', 'w')` 打出来的包体积和原文件一样大？

因为 `ZipFile` 为了兼容连 `zlib` 都没编译的极简环境，默认参数是 `compression=zipfile.ZIP_STORED`（只归档不压缩）。创建压缩包时养成显式写 `ZipFile(path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6)` 的习惯即可：

```python
import io
import zipfile

payload = 'Python 归档压缩测试\n' * 500  # 重复文本便于直观对比压缩前后体积

buf_stored, buf_deflated = io.BytesIO(), io.BytesIO()
# 默认 ZIP_STORED 只打包不压缩；显式开启 ZIP_DEFLATED 才会压缩内容
with zipfile.ZipFile(buf_stored, 'w') as zf:
    zf.writestr('demo.txt', payload)
with zipfile.ZipFile(buf_deflated, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    zf.writestr('demo.txt', payload)

print('ZIP_STORED  :', buf_stored.tell(), 'bytes')    # ZIP_STORED  : 13114 bytes
print('ZIP_DEFLATED:', buf_deflated.tell(), 'bytes')  # ZIP_DEFLATED: 203 bytes
```

### 6.2 解压老旧 Windows 打出的中文 `.zip` 文件名变成乱码怎么办？

早期部分 Windows 压缩软件未设置 UTF-8 标志位，而是用本地 `gbk`（或 `cp437` 误解码）写入文件名。Python 3.11+ 的 `ZipFile` 新增了 `metadata_encoding='gbk'` 参数，读取这类历史压缩包时传入即可正确还原中文文件名：

```py
import zipfile

# Python 3.11+ 直接指定 metadata_encoding='gbk' 解码非 UTF-8 标记的中文条目名
with zipfile.ZipFile('legacy_win.zip', 'r', metadata_encoding='gbk') as zf:
    print(zf.namelist())  # ['报表/2026汇总.xlsx']
```

### 6.3 为什么判断压缩炸弹不能只看 `ZipInfo.file_size`？

`.zip` 文件头里的 `file_size` 只是一个静态声明字段，攻击者可以把实际解压后有 10 GB 的条目在文件头里篡改声明为 `100` 字节。只有像 `3.2` 节那样通过 `zf.open()` 按块读取并实时统计真实产出的字节数，超过阈值立即中断抛错，才能真正防住压缩炸弹：

```python
import io
import zipfile

# 100 KB 重复字节压缩后极小，模拟高压缩比载荷
buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.writestr('big.bin', b'0' * 100_000)

buf.seek(0)
limit = 10_000
with zipfile.ZipFile(buf, 'r') as zf:
    # 不轻信包头 info.file_size，改用 zf.open() 分块读取并累加真实解压字节
    with zf.open('big.bin') as src:
        total = 0
        while chunk := src.read(4096):
            total += len(chunk)
            if total > limit:
                print(f'超出上限 {limit} B，已中断（已读 {total} B）')  # 超出上限 10000 B，已中断（已读 12288 B）
                break
```
