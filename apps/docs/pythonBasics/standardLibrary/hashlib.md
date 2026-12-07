---
outline: [2, 3]
---

# 哈希与摘要 (hashlib)

`hashlib` 把任意字节序列映射成固定长度的摘要，用于完整性校验、内容寻址和缓存键。它是单向函数，不是加密，也不能直接拿来做密码存储。

> [!TIP] 相关阅读
> 读取大文件时用 [pathlib](/pythonBasics/standardLibrary/pathlib) 打开文件；临时文件可用 [tempfile](/pythonBasics/standardLibrary/tempfile) 管理；摘要常作为键放进 [字典](/pythonBasics/dataStructures/dict)。

## 1. 模块概览

下载文件后核对校验值、判断两份内容是否相同、给缓存生成稳定键，这些场景只需要“内容变了摘要就变”，不需要还原原文。`hashlib` 覆盖 MD5、SHA-1、SHA-2、SHA-3 和 BLAKE2，接口统一为“创建哈希对象、`update` 喂数据、`digest`/`hexdigest` 取结果”。

[width(16,25,59)]

| 算法       | 摘要长度              | 适用场景                             |
| :--------- | :-------------------- | :----------------------------------- |
| `md5`      | 128 位                | 仅非安全的校验和、去重；碰撞已被构造 |
| `sha1`     | 160 位                | 兼容旧系统；安全用途应淘汰           |
| `sha256`   | 256 位                | 默认选择：完整性、签名、内容寻址     |
| `sha512`   | 512 位                | 需要更长摘要或特定协议时使用         |
| `sha3_256` | 256 位                | 与 SHA-2 不同的结构，作为备选        |
| `blake2b`  | 可配置（默认 512 位） | 追求速度，支持密钥和个性化参数       |

它的定位是“**完整性工具**”。它不提供机密性，别把哈希当加密；MD5/SHA-1 只适合非安全校验，安全场景用 `usedforsecurity=False` 显式声明。密码存储应使用带盐、可调成本的 KDF（如 `pbkdf2_hmac`），生产环境优先 Argon2 或 bcrypt，而不是一次 SHA-256。

## 2. 基础使用

**对字节串求摘要。** `hexdigest()` 返回十六进制字符串，`digest()` 返回原始字节：

```python
import hashlib
data = b'hello'
print(hashlib.md5(data).hexdigest())     # 5d41402abc4b2a76b9719d911017c592
print(hashlib.sha256(data).hexdigest())  # 2cf24dba...938b9824
print(hashlib.sha256(data).digest()[:4]) # b',\xf2M\xba'
```

同一个内容、同一种算法，摘要永远相同；不同内容理论上可能碰撞，但 SHA-256 的碰撞在实际中不可行。`hexdigest()` 长度是 `digest()` 的两倍，因为每个字节写成两个十六进制字符。

**增量更新。** 大文件不可能一次读进内存，可以分多次 `update`，结果与一次传入完全相同：

```python
import hashlib
h = hashlib.sha256()
h.update(b'hello ')
h.update(b'world')
print(h.hexdigest() == hashlib.sha256(b'hello world').hexdigest())  # True
```

`update()` 只接受 bytes-like 对象，字符串要先 `encode()`。哈希对象是一次性的累积器，取完摘要后继续 `update` 会改变状态；需要保留中间状态时用 `h.copy()`。

**按名称创建与文件摘要。** `new()` 适合算法名来自配置的场景；3.11 起 `file_digest()` 直接对文件对象分块计算：

```python
import hashlib
import io
print(hashlib.new('sha256', b'hello').hexdigest())
h = hashlib.file_digest(io.BytesIO(b'hello'), 'sha256')
print(h.hexdigest() == hashlib.sha256(b'hello').hexdigest())  # True
```

`new()` 的算法名大小写不敏感，但拼错会抛 `ValueError`。`file_digest()` 从文件当前位置读到末尾，不会关闭文件。

## 3. 高频应用场景

**场景一：大文件完整性校验。** 固定块大小循环读取，避免把几 GB 文件一次性载入内存：

```python
import hashlib
import tempfile
from pathlib import Path
path = Path(tempfile.gettempdir()) / 'hashlib-demo.bin'
path.write_bytes(b'x' * 100_000)
h = hashlib.sha256()
with path.open('rb') as f:
    for chunk in iter(lambda: f.read(8192), b''):
        h.update(chunk)
print(h.hexdigest()[:16])
```

取舍：块大小在 8 KB 到 1 MB 之间都合理；校验只能发现传输损坏，不能防御恶意篡改，后者需要签名或 HMAC。

**场景二：给缓存生成稳定键。** 把请求参数规范化后哈希，避免超长键和敏感原文进入缓存：

```python
import hashlib
import json
payload = json.dumps({'user': 42, 'page': 2}, sort_keys=True).encode()
key = hashlib.sha256(payload).hexdigest()
print(key[:16])
```

取舍：字典必须先排序再序列化，否则键顺序不同会得到不同摘要；需要抗碰撞攻击时加盐或改用 HMAC。

**场景三：密码存储的最小示例。** 每个用户独立随机盐，使用慢速 KDF，并用常量时间比较：

```python
import hashlib
import hmac
import os
salt = os.urandom(16)
digest = hashlib.pbkdf2_hmac('sha256', b'correct horse', salt, 200_000)
print(hmac.compare_digest(digest, hashlib.pbkdf2_hmac('sha256', b'correct horse', salt, 200_000)))
```

取舍：`pbkdf2_hmac` 比一次 SHA-256 慢得多，能提高暴力破解成本；迭代次数要随硬件调整，生产环境优先 Argon2id。

## 4. 高频属性与函数

[width(37,20,43)]

| API                                             | 用途                | 要点与常见坑                                                   |
| :---------------------------------------------- | :------------------ | :------------------------------------------------------------- |
| `md5(data)` / `sha1(data)`                      | 创建旧算法哈希对象  | 碰撞已可行；安全场景禁用，非安全场景加 `usedforsecurity=False` |
| `sha256(data)` / `sha512(data)`                 | 创建 SHA-2 哈希对象 | 默认选 `sha256`；`data` 必须是字节                             |
| `new(name, data=b'')`                           | 按名称创建          | 算法名拼错抛 `ValueError`；名称来自配置时先校验                |
| `file_digest(fileobj, name)`                    | 文件分块摘要        | 3.11+；从当前位置读到 EOF，不关闭文件                          |
| `pbkdf2_hmac(name, password, salt, iterations)` | 密码派生            | `password`、`salt` 都是字节；迭代次数要实测                    |
| `update(data)`                                  | 追加数据            | 只接受 bytes-like；顺序影响结果                                |
| `digest()` / `hexdigest()`                      | 取摘要              | 前者是 bytes，后者是 str；十六进制长度是两倍                   |
| `copy()`                                        | 复制哈希状态        | 用于保留中间结果后继续更新                                     |
| `name` / `digest_size` / `block_size`           | 元信息              | `digest_size` 是字节数，不是十六进制长度                       |
| `usedforsecurity`                               | 声明非安全用途      | 仅部分构建环境（如 FIPS）会限制 MD5/SHA-1                      |

## 5. 总结

- 同一内容、同一算法摘要固定；SHA-256 是大多数场景的默认选择。
- 大文件用 `update()` 分块或 3.11 的 `file_digest()`，不要整文件读入内存。
- `hexdigest()` 是字符串，`digest()` 是字节；MD5/SHA-1 只做非安全校验。
- 密码不要直接 SHA-256，用带盐的慢速 KDF，并用 `compare_digest` 比较。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 MD5 和 SHA-1 还能用吗？

能用于非安全的完整性校验和去重，但它们已被证明可以构造碰撞，不能用于签名、证书或密码。明确非安全用途时传 `usedforsecurity=False`，避免在 FIPS 环境被拒绝：

```python
import hashlib
print(hashlib.md5(b'x', usedforsecurity=False).hexdigest())
# 9dd4e461268c8034f5c8564e155c67a6
```

### 6.2 为什么中文文本的摘要和在线工具对不上？

哈希处理的是字节，不是字符。先按约定编码（通常 UTF-8），再计算；换行符、空格或编码不同都会得到完全不同的摘要：

```python
import hashlib
text = '你好'
print(hashlib.sha256(text.encode('utf-8')).hexdigest())
# 换用 GBK 会得到另一个摘要，双方必须约定编码
```

### 6.3 直接对密码做 SHA-256 有什么问题？

没有盐时相同密码得到相同摘要，彩虹表可直接反查；SHA-256 太快，攻击者可高速爆破。正确做法是每用户随机盐 + 慢速 KDF + 常量时间比较：

```python
import hashlib
salt = b'fixed-demo-salt'  # 实际应为 os.urandom(16)
digest = hashlib.pbkdf2_hmac('sha256', b'secret', salt, 200_000)
print(digest.hex()[:16])
```

### 6.4 `file_digest()` 会从文件开头读吗？

不会，它从文件对象当前的位置读到 EOF，也不会关闭文件。复用文件对象前先 `seek(0)`，否则只会摘要剩余部分：

```python
import hashlib
import io
f = io.BytesIO(b'hello world')
f.read(6)
print(hashlib.file_digest(f, 'sha256').hexdigest())
# 等价于对 b'world' 求摘要
```
