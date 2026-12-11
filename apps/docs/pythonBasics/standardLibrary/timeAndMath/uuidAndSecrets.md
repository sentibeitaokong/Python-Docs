---
outline: [2, 3]
---

# 唯一标识与安全随机 (uuid & secrets)

`uuid` 用于生成全球唯一的 128 位标识符，常作主键、链路追踪 ID 或幂等键；`secrets` 基于操作系统密码学安全随机源（CSPRNG）生成不可预测的令牌、密钥与随机密码，专用于安全敏感场景。

> [!TIP] 相关阅读
> 普通抽样与模拟见 [随机数](/pythonBasics/standardLibrary/timeAndMath/random)；内容摘要与 HMAC 校验见 [哈希摘要](/pythonBasics/standardLibrary/timeAndMath/hashlib)；二进制转 URL 安全文本见 [Base64 编码](/pythonBasics/standardLibrary/textAndData/base64)。

## 1. 模块概览

日常开发常混用“**唯一性**”和“**不可预测性**”：生成订单追踪号只需要全局不冲突，而生成重置密码链接、API 密钥、Session 令牌则必须让攻击者无法从历史输出反推下一个值。标准库将这两类需求拆分为 `uuid` 与 `secrets`：前者遵循 RFC 4122 规范生成标准 128 位 UUID，后者封装了底层安全随机接口并提供防时序攻击的常量时间比较。

[width(16,33,51)]

| 类别           | 代表 API                                | 定位                                             |
| :------------- | :-------------------------------------- | :----------------------------------------------- |
| 随机唯一 ID    | `uuid.uuid4()`                          | 随机生成 128 位 UUID，最常用的主键与追踪 ID。    |
| 确定性 ID      | `uuid.uuid5(namespace, name)`           | 对命名空间与名称做 SHA-1 哈希，同输入必得同 ID。 |
| 格式互转       | `UUID()`、`str(u)`、`u.hex`             | 在带连字符字符串、32 位十六进制串和对象间转换。  |
| 安全令牌       | `secrets.token_hex`、`token_urlsafe`    | 生成密码学强度的十六进制或 URL 安全随机串。      |
| 安全抽样与比较 | `choice`、`randbelow`、`compare_digest` | 生成随机密码，以及恒定时间校验敏感令牌。         |

## 2. 基础使用

### 2.1 随机唯一 ID：`uuid4()` 与格式互转

`uuid4()` 生成完全随机的 UUID，可通过 `str()`、`.hex` 和 `UUID()` 互相转换：

```python
import uuid

# uuid4 基于随机源生成 128 位唯一标识，碰撞概率可忽略不计
uid = uuid.uuid4()
text = str(uid)   # 标准 36 位带连字符格式，如 '550e8400-e29b-41d4-a716-446655440000'
hex_id = uid.hex  # 32 位无连字符十六进制字符串，适合紧凑存储或 URL

# UUID() 可把带或不带连字符的字符串还原为 UUID 对象
restored = uuid.UUID(hex_id)
print(restored == uid, len(text), len(hex_id))  # True 36 32
```

### 2.2 确定性 ID：`uuid5()`

当需要“**同一个业务名称始终映射到同一个 UUID**”时，使用 `uuid5()`（基于 SHA-1）：

```python
import uuid

# 相同命名空间与名称无论何时何地都会生成完全一致的 UUID
u1 = uuid.uuid5(uuid.NAMESPACE_DNS, 'docs.python.org')
u2 = uuid.uuid5(uuid.NAMESPACE_DNS, 'docs.python.org')
# 更换名称或命名空间会得到完全不同的 UUID
u3 = uuid.uuid5(uuid.NAMESPACE_URL, 'https://docs.python.org')

print(u1 == u2, u1 == u3)  # True False
```

标准库内置了 `NAMESPACE_DNS`、`NAMESPACE_URL`、`NAMESPACE_OID`、`NAMESPACE_X500`，也可以把项目专属的固定 `UUID` 作为自定义命名空间。

### 2.3 安全随机令牌：`token_hex` 与 `token_urlsafe`

生成 API Token、Session ID 或重置链接参数时，直接使用 `secrets` 提供的令牌函数：

```python
import secrets

# 参数 nbytes 指定随机字节数：32 字节对应 256 位熵，hex 输出 64 个字符
api_key = secrets.token_hex(32)
# token_urlsafe 输出 Base64 URL 安全字符，可直接放进查询参数或路径
reset_token = secrets.token_urlsafe(32)

print(len(api_key), len(reset_token))  # 64 43
```

令牌长度建议至少 16 字节（128 位），高安全场景推荐 32 字节（256 位）。

### 2.4 安全随机抽样：`choice` 与 `randbelow`

需要从字符集抽取元素或生成安全范围内的随机整数时，用 `choice` 和 `randbelow`：

```python
import secrets

# choice 从非空序列中等概率安全抽取一个元素
digit = secrets.choice('0123456789')
# randbelow(n) 返回 [0, n) 内的安全随机整数，不含上限 n
code = f'{secrets.randbelow(1_000_000):06d}'  # 补齐前导零的 6 位数字验证码
print(digit, len(code))
```

### 2.5 恒定时间比较：`compare_digest`

校验用户提交的令牌或签名时，用 `compare_digest()` 替代 `==` 防止时序攻击：

```python
import secrets

expected = secrets.token_urlsafe(32)
provided = expected  # 模拟客户端传回的令牌

# compare_digest 耗时与第一个不同字符的位置无关，防止通过耗时逐位猜解
is_valid = secrets.compare_digest(expected, provided)
print(is_valid)  # True
```

两个参数必须同为 `bytes` 或同为 ASCII `str`，混用会抛出 `TypeError`。

## 3. 高频应用场景

### 3.1 请求追踪 ID 与幂等资源键

网关入口用 `uuid4().hex` 串起整条调用链日志，外部同步数据用 `uuid5()` 生成幂等主键避免重复写入：

```python
import uuid

# 每次请求生成独立的 32 位追踪 ID，便于在日志系统中检索
trace_id = uuid.uuid4().hex

# 结合固定命名空间与外部业务键，重复同步同一条记录时主键保持不变
APP_NAMESPACE = uuid.UUID('12345678-1234-5678-1234-567812345678')
idempotent_key = uuid.uuid5(APP_NAMESPACE, 'tenant-42:order-9001')
print(trace_id[:8], idempotent_key)
```

### 3.2 生成与校验一次性密码重置令牌

服务端生成 URL 安全令牌并存入短期缓存，校验时使用恒定时间比较：

```python
import secrets


def create_reset_url(base_url: str) -> tuple[str, str]:
    # 生成 32 字节 URL 安全令牌，不可被枚举或预测
    token = secrets.token_urlsafe(32)
    return token, f'{base_url}?token={token}'


def verify_token(stored: str, received: str) -> bool:
    # 使用恒定时间比较校验令牌，避免泄露前缀匹配信息
    return secrets.compare_digest(stored, received)


token, url = create_reset_url('https://example.com/reset')
print(url.startswith('https://'), verify_token(token, token))  # True True
```

### 3.3 生成满足复杂度的随机密码

使用 `secrets.choice` 配合 `string` 常量生成高强度临时密码，并校验包含必要字符类：

```python
import secrets
import string


def generate_password(length: int = 16) -> str:
    # 组合大小写字母与数字作为候选字符集
    alphabet = string.ascii_letters + string.digits
    while True:
        pwd = ''.join(secrets.choice(alphabet) for _ in range(length))
        # 确保至少包含一个小写字母、一个大写字母和一个数字
        if (
            any(c.islower() for c in pwd)
            and any(c.isupper() for c in pwd)
            and any(c.isdigit() for c in pwd)
        ):
            return pwd


print(len(generate_password(16)))  # 16
```

## 4. 高频属性与函数

[width(27,20,53)]

| API                             | 用途             | 返回值与常见坑                                       |
| :------------------------------ | :--------------- | :--------------------------------------------------- |
| `uuid.uuid4()`                  | 生成随机 UUID    | 返回 `UUID` 对象；转字符串用 `str(u)` 或 `u.hex`     |
| `uuid.uuid5(ns, name)`          | 生成确定性 UUID  | 基于 SHA-1；`ns` 必须是 `UUID` 对象而非普通字符串    |
| `uuid.UUID(hex_str)`            | 解析 UUID 字符串 | 格式非法会抛 `ValueError`；忽略大小写和连字符        |
| `u.hex` / `str(u)`              | 格式化 UUID      | `.hex` 为 32 位无连字符，`str()` 为 36 位标准格式    |
| `secrets.token_hex(nbytes)`     | 十六进制随机令牌 | 返回长度 `2 * nbytes` 的 `str`；默认 32 字节         |
| `secrets.token_urlsafe(nbytes)` | URL 安全随机令牌 | Base64 编码的 `str`，长度约为 `1.3 * nbytes`         |
| `secrets.token_bytes(nbytes)`   | 随机字节串       | 返回 `bytes`，适合作为对称加密密钥或盐值             |
| `secrets.choice(seq)`           | 安全随机选元素   | 序列为空抛 `IndexError`；不可设固定种子              |
| `secrets.randbelow(n)`          | 安全随机整数     | 返回 `[0, n)` 内的 `int`；`n <= 0` 会抛 `ValueError` |
| `secrets.compare_digest(a, b)`  | 恒定时间比较     | 防时序攻击；两边需同为 `bytes` 或 ASCII `str`        |

## 5. 总结

- 全局唯一标识优先用 `uuid4()`；需要同一输入映射同一 ID 时用 `uuid5()`。
- 令牌、密码、验证码、盐值等安全随机需求一律使用 `secrets`，严禁使用 `random`。
- 校验令牌、API Key、签名时始终用 `secrets.compare_digest()`，不要用 `==`。
- 合理区分语义：UUID 侧重“**唯一标识**”，安全令牌侧重“**高熵且不可预测**”。

> [!TIP] 选型建议
> 分布式主键和链路追踪用 `uuid4()`；幂等去重键用 `uuid5()`；认证令牌和随机密码用 `secrets`；可复现的模拟、洗牌与抽样用 `random`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `uuid1`、`uuid4`、`uuid5` 怎么选？

- **`uuid4()`（默认首选）**：纯随机生成，不暴露主机信息，适合主键、请求 ID、文件名。
- **`uuid5()`（确定性映射）**：同一命名空间 + 名称恒得同一结果，适合幂等键或为外部实体生成稳定 ID（比基于 MD5 的 `uuid3()` 更安全）。
- **`uuid1()`（谨慎使用）**：基于时间戳和本机网卡 MAC 地址生成，按时间递增但会泄露机器标识和生成时间，公开接口通常避免直接暴露。

```python
import uuid

# 日常唯一主键选 uuid4，确定性映射选 uuid5
random_id = uuid.uuid4()
stable_id = uuid.uuid5(uuid.NAMESPACE_DNS, 'api.example.com')
print(random_id.version, stable_id.version)  # 4 5
```

### 6.2 为什么比较令牌要用 `compare_digest` 而不是 `==`？

普通的 `==` 字符串比较采用“**短路机制**”：遇到第一个不相等的字符就立即返回 `False`。攻击者可以通过海量请求统计响应耗时的微弱差异，逐位猜出正确前缀（时序攻击）。`compare_digest()` 会遍历全部字符，耗时恒定：

```python
import secrets

server_token = secrets.token_hex(16)
client_token = '0' * 32
# 无论前缀匹配了多少位，compare_digest 的执行时间都保持一致
print(secrets.compare_digest(server_token, client_token))  # False
```

### 6.3 `secrets` 和 `random` 有什么区别？

`random` 使用梅森旋转伪随机算法，速度快且支持 `seed()` 复现结果，适合游戏、仿真、测试数据构造；但只要观测到足够多的输出就能预测后续值，**绝不能用于安全场景**。`secrets` 直接读取操作系统的密码学安全随机源（如 `os.urandom`），不支持设定种子，专用于密码、令牌与密钥生成。
