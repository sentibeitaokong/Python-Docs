---
outline: [2, 3]
---

# URL 解析与基础请求 (urllib)

`urllib` 是 Python 内置的 URL 处理与基础网络请求包。日常开发里最不可替代的是 `urllib.parse`，负责拆解、拼接和编码 URL；`urllib.request` 则在不想引入第三方库的轻量脚本里，承担发送基础 HTTP 请求的任务。

> [!TIP] 相关阅读
> 请求错误处理见 [异常处理](/pythonBasics/basic/exceptions)；查询参数与字典转换见 [字典](/pythonBasics/dataStructures/dict)；接口响应解析见 [JSON 序列化](/pythonBasics/standardLibrary/textAndData/json)。

## 1. 模块概览

`urllib` 不是单个模块，而是由几个子模块组成的标准库包。即便项目里已经装了 `requests` 或 `httpx`，解析 URL、安全拼接相对路径、编解码查询参数时，依然首选 `urllib.parse`，因为它遵循 RFC 3986 且零额外依赖。

[width(22,35,43)]

| 子模块           | 核心职责                       | 适用场景                               |
| :--------------- | :----------------------------- | :------------------------------------- |
| `urllib.parse`   | 拆解、重组、拼接和编解码 URL   | 几乎所有项目都直接用，不可替代         |
| `urllib.request` | 打开 URL、构造带请求头的请求   | 零依赖脚本、一次性工具、受限环境请求   |
| `urllib.error`   | 定义 `URLError` 与 `HTTPError` | 区分网络层失败和服务端返回的 HTTP 错误 |

## 2. 基础使用

### 2.1 拆解与重组 URL：`urlparse` / `urlunparse`

`urlparse` 把 URL 拆成 6 段具名元组（协议、主机、路径、参数、查询串、锚点），修改其中字段后再用 `urlunparse` 拼回完整地址，比手工 `split` 可靠得多。

```python
from urllib.parse import urlparse, urlunparse

url = 'https://example.com:8080/api/items?page=1#top'
# urlparse 把 URL 拆成 6 段具名元组，按属性名直接读取
parts = urlparse(url)
print(parts.scheme, parts.netloc, parts.path)  # https example.com:8080 /api/items
# _replace 返回替换指定字段后的新对象，再交给 urlunparse 重组
new_url = urlunparse(parts._replace(query='page=2', fragment=''))
print(new_url)  # https://example.com:8080/api/items?page=2
```

### 2.2 拼接相对路径：`urljoin`

网页里的链接常是相对路径（如 `../about` 或 `/static/app.js`）。`urljoin` 会按浏览器同样的规则解析基准地址与相对路径，不会出现双斜杠或丢目录的问题。

```python
from urllib.parse import urljoin

base = 'https://example.com/docs/v1/guide.html'
# urljoin 按基准路径解析相对引用，自动处理 ./ 和 ../
print(urljoin(base, 'api.html'))     # https://example.com/docs/v1/api.html
print(urljoin(base, '../v2/index'))  # https://example.com/docs/v2/index
print(urljoin(base, '/login'))       # https://example.com/login
```

### 2.3 查询参数编解码：`urlencode` / `parse_qs` / `parse_qsl`

`urlencode` 把字典或键值对序列编码成查询字符串，`doseq=True` 支持同一键对应多个值；反向解析时，`parse_qs` 返回 `{键: [值列表]}`，`parse_qsl` 返回 `[(键, 值)]` 列表。

```python
from urllib.parse import parse_qs, parse_qsl, urlencode

# doseq=True 让列表值展开为重复键，而不是把列表转成字符串
qs = urlencode({'q': 'Python 教程', 'tag': ['web', 'std']}, doseq=True)
print(qs)  # q=Python+%E6%95%99%E7%A8%8B&tag=web&tag=std
# parse_qs 按键聚合为列表；parse_qsl 保留原始顺序的键值对列表
print(parse_qs(qs))   # {'q': ['Python 教程'], 'tag': ['web', 'std']}
print(parse_qsl(qs))  # [('q', 'Python 教程'), ('tag', 'web'), ('tag', 'std')]
```

### 2.4 百分号编解码：`quote` / `unquote`

路径段里出现中文、空格或特殊字符时，需要用 `quote` 做百分号编码，`unquote` 负责还原。默认 `safe='/'` 会保留路径分隔符，编码单个路径段时可传 `safe=''`。

```python
from urllib.parse import quote, unquote

# quote 默认保留 '/'，适合编码 URL 路径；safe='' 则连 '/' 一并编码
encoded = quote('/files/2026 报告.pdf')
print(encoded)           # /files/2026%20%E6%8A%A5%E5%91%8A.pdf
print(unquote(encoded))  # /files/2026 报告.pdf
```

### 2.5 基础请求：`urlopen` 与 `Request`

需要发简单请求又不想装第三方库时，可以用 `urllib.request.urlopen`。自定义请求头或发送 POST 数据时，先构造 `Request` 对象，并务必传入 `timeout` 防止脚本永久卡死。

```python
import json
from urllib.request import Request, urlopen

# 发送 POST 时 data 必须是 bytes；headers 指定内容类型与身份标识
payload = json.dumps({'name': 'demo'}).encode('utf-8')
req = Request(
    'https://httpbin.org/post',
    data=payload,
    headers={'Content-Type': 'application/json', 'User-Agent': 'py-script/1.0'},
    method='POST',
)
# with 确保响应连接及时关闭，timeout 限制等待秒数
with urlopen(req, timeout=5) as resp:
    print(resp.status, resp.headers.get_content_charset())
```

### 2.6 捕获异常：`HTTPError` 与 `URLError`

`urlopen` 遇到 4xx/5xx 状态码会直接抛 `HTTPError`，遇到 DNS 失败、连接超时或断网会抛 `URLError`。因为 `HTTPError` 是 `URLError` 的子类，必须先捕获 `HTTPError`。

```python
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

# 先捕获子类 HTTPError 处理状态码错误，再捕获父类 URLError 处理网络故障
try:
    with urlopen('https://example.com/not-found', timeout=5) as resp:
        body = resp.read().decode('utf-8')
except HTTPError as e:
    print(f'HTTP 错误: {e.code} {e.reason}')
except URLError as e:
    print(f'网络错误: {e.reason}')
```

## 3. 高频应用场景

### 3.1 给现有 URL 安全追加或修改查询参数

直接用字符串拼接 `?key=val` 很容易在已有参数时拼出两个 `?`。标准做法是先拆解、解析成键值对并更新，再重新编码拼回。

```python
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

def update_query(url, **params):
    parts = urlparse(url)
    # dict(parse_qsl(...)) 保留原有参数，再用新参数覆盖或追加
    query = dict(parse_qsl(parts.query))
    query.update(params)
    # 重新编码查询串并写回原 URL 的其余部分
    return urlunparse(parts._replace(query=urlencode(query)))

url = 'https://example.com/search?q=python&page=1'
print(update_query(url, page=2, sort='desc'))
# https://example.com/search?q=python&page=2&sort=desc
```

如果原 URL 允许同名多值参数（如 `?tag=a&tag=b`），应保留 `parse_qs` 的列表结构并配合 `urlencode(..., doseq=True)`，避免转成普通字典时丢失重复键。

### 3.2 批量把相对链接转为绝对地址

抓取网页或解析站内索引时，提取出的 `href` 往往混着相对路径、根路径和完整链接，统一交给 `urljoin` 处理最稳妥。

```python
from urllib.parse import urljoin

base_url = 'https://docs.python.org/3/library/urllib.html'
links = ['json.html', '../tutorial/index.html', 'https://python.org/']
# urljoin 遇到已是完整地址的链接会直接返回，不会重复拼接
abs_links = [urljoin(base_url, link) for link in links]
print(abs_links)
# ['https://docs.python.org/3/library/json.html', 'https://docs.python.org/3/tutorial/index.html', 'https://python.org/']
```

### 3.3 零依赖脚本抓取 JSON API

在 CI 容器、系统初始化脚本等不方便 `pip install` 的环境中，`urllib.request` 配 `json` 就能完成简单的 API 拉取。

```python
import json
from urllib.request import Request, urlopen

def fetch_json(url, timeout=5):
    req = Request(url, headers={'Accept': 'application/json'})
    with urlopen(req, timeout=timeout) as resp:
        # 优先使用响应头声明的字符集，缺省按 utf-8 解码
        charset = resp.headers.get_content_charset('utf-8')
        return json.loads(resp.read().decode(charset))
```

这种写法没有连接池复用和自动重试；一旦需要会话保持、代理配置或并发拉取，应尽快切换到第三方库。

## 4. 高频属性与函数

### 4.1 `urllib.parse` 高频函数

[width(26,27,47)]

| API                       | 用途                     | 返回值与常见坑                                  |
| :------------------------ | :----------------------- | :---------------------------------------------- |
| `urlparse(url)`           | 拆解 URL 为 6 段具名元组 | 无协议头时整串会落进 `path`，不会自动补 `https` |
| `urlunparse(parts)`       | 把 6 段序列重组为 URL    | 必须传入长度恰为 6 的元组或 `ParseResult`       |
| `urljoin(base, url)`      | 拼接基准地址与相对路径   | `base` 末尾是否带 `/` 会影响目录层级            |
| `urlencode(query, doseq)` | 字典/序列编码为查询串    | 值为列表时记得加 `doseq=True`                   |
| `parse_qs(qs)`            | 查询串解析为字典         | 每个值都是 `list[str]`；默认忽略空值            |
| `parse_qsl(qs)`           | 查询串解析为元组列表     | 保留参数顺序与重复键，适合重建查询串            |
| `quote(s, safe='/')`      | URL 路径百分号编码       | 空格编成 `%20`；编码单段参数时设 `safe=''`      |
| `unquote(s)`              | 还原 `%XX` 百分号编码    | 不会把 `+` 还原为空格（需要用 `unquote_plus`）  |

### 4.2 `urllib.request` 与异常

[width(19,30,51)]

| API                       | 用途                     | 返回值与常见坑                               |
| :------------------------ | :----------------------- | :------------------------------------------- |
| `urlopen(url, timeout=N)` | 发起请求并返回响应对象   | 必须设 `timeout`；响应体 `read()` 返回 bytes |
| `Request(url, data, ...)` | 构造带请求头与方法的请求 | `data` 必须是 `bytes`，传入后默认切为 `POST` |
| `HTTPError`               | 服务端返回 4xx/5xx 异常  | 是 `URLError` 的子类，需先于 `URLError` 捕获 |
| `URLError`                | DNS、超时、断网等异常    | 通过 `e.reason` 查看底层失败原因             |

## 5. 总结

- URL 的拆解、拼接、查询串编解码一律优先用 `urllib.parse`，不要手写正则或字符串拼接。
- 改写查询参数走 `urlparse` → `parse_qsl` / `parse_qs` → `urlencode` → `urlunparse` 闭环，避免出现双 `?` 或漏编码。
- `urllib.request` 适合零依赖的简单请求：始终传 `timeout`、用 `with` 关闭响应、先捕 `HTTPError` 再捕 `URLError`。

> [!TIP] 选型建议
> 解析和构造 URL 永远用 `urllib.parse`；真正发业务 HTTP 请求时，有条件装依赖就选 `requests`（同步简单）或 `httpx`（支持异步与 HTTP/2）。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `quote` 和 `quote_plus` 有什么区别？

主要差别在**空格**和**斜杠**的处理：`quote` 按 URL 路径规范把空格编成 `%20` 并默认保留 `/`；`quote_plus` 按表单查询规范把空格编成 `+`，同时也会把 `/` 编成 `%2F`。解码时要一一对应（`unquote` 对 `quote`，`unquote_plus` 对 `quote_plus`）。

```python
from urllib.parse import quote, quote_plus

text = 'a/b c'
# quote 适合 URL 路径：保留 '/'，空格转 %20
print(quote(text))       # a/b%20c
# quote_plus 适合查询参数值：'/' 转 %2F，空格转 +
print(quote_plus(text))  # a%2Fb+c
```

### 6.2 什么时候应该换 `requests` 或 `httpx`？

当你需要**连接池复用、自动 Cookie 会话、JSON 请求/响应一步完成、文件上传（multipart）、细粒度超时或异步并发**时，直接换 `requests` 或 `httpx`。`urllib.request` 定位是“**标准库兜底**”，只在不能引入外部依赖的轻量脚本里使用。

### 6.3 为什么 `parse_qs` 的值都是列表？

HTTP 规范允许查询字符串里同一个参数名出现多次（例如 `?tag=a&tag=b`）。如果返回普通字符串，就会静默丢弃重复值，所以 `parse_qs` 统一把每个键的值都包成列表；确定只有一个值时取 `[0]`，或用 `dict(parse_qsl(qs))` 取最后一个值。

```python
from urllib.parse import parse_qs

# 即使只出现一次，parse_qs 也会把值包在列表里以保持结构一致
params = parse_qs('page=1&tag=py&tag=web')
print(params['page'][0])  # 1
print(params['tag'])      # ['py', 'web']
```
