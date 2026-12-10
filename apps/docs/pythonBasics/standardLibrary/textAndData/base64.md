---
outline: [2, 3]
---

# Base64 编码 (base64)

`base64` 把任意二进制数据编码成只含 ASCII 字符的文本，便于放进 JSON、URL、邮件或配置文件。它是编码，不是加密：任何人都能解码，不能用来保护敏感信息。

> [!TIP] 相关阅读
> 字节与字符串见 [数据类型](/pythonBasics/basic/dataTypes)；JSON 里保存二进制前通常先做 Base64，见 [JSON 序列化 (json)](/pythonBasics/standardLibrary/textAndData/json)；摘要与校验见 [哈希摘要 (hashlib)](/pythonBasics/standardLibrary/timeAndMath/hashlib)。

## 1. 模块概览

很多文本协议只能传输可打印字符，而图片、压缩包、加密后的字节是任意二进制。Base64 用 64 个 ASCII 字符表示每 6 位数据，把二进制“**翻译**”成文本；代价是体积增加约三分之一。

[width(33,28,39)]

| 函数                       | 用途                   | 要点                               |
| :------------------------- | :--------------------- | :--------------------------------- |
| `b64encode(data)`          | 标准 Base64 编码       | 输入 `bytes`，返回 `bytes`。       |
| `b64decode(data)`          | 标准 Base64 解码       | 输入 `bytes` 或 ASCII 字符串。     |
| `urlsafe_b64encode(data)`  | URL 安全编码           | 用 `-`、`_` 替代 `+`、`/`。        |
| `urlsafe_b64decode(data)`  | URL 安全解码           | 与上一个配对使用。                 |
| `b32encode(data)`          | Base32 编码            | 只用大写字母和数字，适合人工输入。 |
| `b16encode(data)`          | Base16（十六进制）编码 | 每个字节两个字符，体积翻倍。       |
| `standard_b64encode(data)` | 强制标准字母表         | 明确不受 URL 安全变体影响时使用。  |

## 2. 基础使用

### 2.1 编码与解码

```python
import base64

data = b'hello'                   # b'...' 是 bytes 字面量，不是 str
encoded = base64.b64encode(data)  # 输入 bytes，返回 bytes
print(encoded)                    # b'aGVsbG8='
print(base64.b64decode(encoded))  # b'hello'，解码后仍是 bytes
```

编码输入必须是 `bytes`，编解码输出都是 `bytes`（`b64decode` 也接受 ASCII 字符串）。编码结果末尾可能带 `=` 作为填充，Python 的 `b64decode` 要求长度是 4 的倍数，缺 `=` 会报 `binascii.Error`。

### 2.2 字符串要先编码

```python
import base64

text = '你好'
# 先 encode 成 UTF-8 字节，因为 base64 只接受 bytes
encoded = base64.b64encode(text.encode('utf-8'))
print(encoded)                                    # b'5L2g5aW9'
# 解码拿到 bytes，再 decode 回字符串；两端字符集要一致
print(base64.b64decode(encoded).decode('utf-8'))   # 你好
```

字符串要先 `encode()` 成字节，解码后再 `decode()` 回字符串。编码本身不关心字符集，但两端必须约定同一种编码，通常用 UTF-8。

### 2.3 URL 安全变体

```python
import base64

data = b'\xfb\xff'                       # \xfb、\xff 是十六进制字节转义
print(base64.b64encode(data))            # b'+/8='，含 URL 里有特殊含义的 + 和 /
print(base64.urlsafe_b64encode(data))    # b'-_8='，换成安全的 - 和 _
```

标准 Base64 的 `+` 和 `/` 在 URL 里有特殊含义，放进查询参数或 JWT 时要用 `urlsafe_*` 变体；解码时也要配对使用，不能混用。

## 3. 高频应用场景

### 3.1 生成 data URI

```python
import base64

png = b'\x89PNG\r\n\x1a\n'  # PNG 文件头的 8 个字节
# b64encode 返回 bytes，用 decode('ascii') 转成 str 才能和前缀拼接
uri = 'data:image/png;base64,' + base64.b64encode(png).decode('ascii')
print(uri)
```

小图标嵌入 HTML/CSS 很方便；大文件不要用 data URI，会显著增大页面体积。

### 3.2 HTTP Basic Auth

```python
import base64

# 用户名和密码用冒号拼成 bytes，编码后再转回 str
credentials = base64.b64encode(b'user:pass').decode('ascii')
print('Basic ' + credentials)  # 结果是 "Basic dXNlcjpwYXNz"
```

Basic Auth 只是把用户名和密码编码后放进请求头，必须配合 HTTPS 使用，否则等同于明文传输。

## 4. 高频属性与函数

[width(39,18,43)]

| API                              | 用途            | 返回值与常见坑                                           |
| :------------------------------- | :-------------- | :------------------------------------------------------- |
| `b64encode(data)`                | 标准编码        | 输入 `bytes`，输出带填充的 `bytes`。                     |
| `b64decode(data)`                | 标准解码        | 默认忽略非字母表字符，填充/长度错误抛 `binascii.Error`。 |
| `urlsafe_b64encode(data)`        | URL 安全编码    | 输出使用 `-` 和 `_`。                                    |
| `urlsafe_b64decode(data)`        | URL 安全解码    | 必须与 URL 安全编码配对。                                |
| `b32encode` / `b32decode`        | Base32          | 体积更大，字符集更窄。                                   |
| `b16encode` / `b16decode`        | Base16/十六进制 | 体积翻倍，便于人工核对。                                 |
| `standard_b64encode(data)`       | 强制标准变体    | 用于需要明确字母表的场景。                               |
| `b64decode(data, validate=True)` | 严格校验        | 遇到非字母表字符直接报错。                               |

## 5. 总结

- Base64 把二进制转成 ASCII 文本，是编码不是加密。
- 输入和输出都是 `bytes`；字符串先 `encode()`，结果再 `decode()`。
- URL、JWT 等场景用 `urlsafe_*`，解码时配对使用。
- 体积会增加约三分之一，大文件不适合放进文本字段。

> [!TIP] 选型建议
> 需要把二进制塞进文本协议(JSON、URL、邮件)时用 Base64;要保密请用加密，不要拿编码当安全措施。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 Base64 能用来加密吗？

不能。Base64 没有密钥，任何人拿到编码结果都能直接解码。需要保密时使用加密算法和 HTTPS；Base64 只负责让二进制能安全地放进文本协议。

```python
import base64

encoded = base64.b64encode(b'password')
# 解码不需要密钥，说明 Base64 只是编码
print(base64.b64decode(encoded))    # b'password'，直接还原
```

### 6.2 为什么编码后数据变长了？

Base64 用 4 个字符表示 3 个字节，体积约为原来的 4/3，末尾还会补 `=`。这是为了只使用可打印字符，属于预期开销。

```python
import base64

data = b'abc'
# 每 3 个字节编码成 4 个 ASCII 字符，体积约为原来的 4/3
print(len(data), len(base64.b64encode(data)))   # 3 4
```

### 6.3 解码时报 `Incorrect padding` 怎么办？

编码结果的长度必须是 4 的倍数，末尾缺失的 `=` 可以手动补齐再解码。数据被截断或混入换行、空格时也会报错，先确认传输过程没有改动内容。

```python
import base64

# rstrip('=') 去掉末尾的填充符 '='，得到长度为 3 的编码
encoded = base64.b64encode(b'hi').decode('ascii').rstrip('=')
print(encoded)                                        # aGk
# -len(encoded) % 4 算出还差几个 =，用字符串乘法补齐后再解码
print(base64.b64decode(encoded + '=' * (-len(encoded) % 4)))  # b'hi'
```
