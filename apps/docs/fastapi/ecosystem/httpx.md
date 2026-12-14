---
outline: [2, 3]
---

# 异步 HTTP 客户端 (HTTPX)

`HTTPX` 是现代 Python 的事实标准 HTTP 客户端：它保持了与经典 `requests` 几乎一致的直观 API，同时原生支持 **`async/await` 异步请求、连接池复用、HTTP/2、细粒度超时以及流式响应读取**。在 FastAPI 异步后端、大模型 SSE 流式转发以及 ASGI 接口自动化测试中，它是完全替代 `urllib.request` 和同步 `requests` 的首选工具。

> [!TIP] 相关阅读
> 协程调度、并发限流与超时见 [异步 I/O (asyncio)](/pythonBasics/standardLibrary/concurrency/asyncio)；URL 编码与拆解搭配见 [URL 解析 (urllib)](/pythonBasics/standardLibrary/textAndData/urllib)；响应体强类型校验见 [数据校验与配置 (Pydantic v2)](/fastapi/ecosystem/pydantic)；网络抖动自动重试见 [接口重试与容错 (Tenacity)](/aiEngineering/foundation/tenacity)。

## 1. 模块概览

在 FastAPI 的 `async def` 路由中，如果调用标准库 `urllib.request.urlopen` 或同步库 `requests.get`，网络等待期间会**直接阻塞整个事件循环线程**，导致所有其他用户的并发请求全部排队卡死。`HTTPX` 提供同步 `Client` 与异步 `AsyncClient` 双套客户端：写一次性本地脚本用 `httpx.Client`，写 FastAPI 路由、并发抓取与 AI 模型调用一律用 `httpx.AsyncClient`。

```bash
# 安装 httpx（如需开启 HTTP/2 支持可装 httpx[http2]）
uv add httpx
```

[width(31,25,44)]

| 核心对象 / 方法          | 定位                 | 关键要点                                                       |
| :----------------------- | :------------------- | :------------------------------------------------------------- |
| `httpx.AsyncClient`      | 异步连接池客户端     | 必须在 `async with` 或应用 `lifespan` 中复用，切勿每请求新建。 |
| `httpx.Client`           | 同步连接池客户端     | 适合 CLI 脚本与纯同步项目，API 与 `AsyncClient` 对称。         |
| `client.stream(...)`     | 流式读取响应体       | 边收边读不占内存，**大模型 SSE 打字机流式转发核心接口**。      |
| `httpx.Timeout(...)`     | 四维细粒度超时       | 可分别控制连接 `connect`、读取 `read`、写入与连接池等待。      |
| `resp.raise_for_status`  | HTTP 状态码异常检查  | 4xx/5xx 不会自动抛错，调用此方法才抛出 `HTTPStatusError`。     |
| `ASGITransport(app=...)` | 内存级 ASGI 测试传输 | 不开真实端口直接在内存中调用 FastAPI 应用，单测极快。          |

> [!NOTE]
> 本站浏览器内置的 Pyodide 仅包含官方标准库，未预装第三方包且受浏览器沙箱跨域限制；本页示例请在本地虚拟环境中执行 `uv add httpx` 后运行。

## 2. 基础使用

### 2.1 异步连接池复用：`AsyncClient`

发异步请求时，**不要在循环或高频函数里直接调顶层 `httpx.get()`**（顶层函数每次都会新建并销毁连接池，无法复用 TCP/TLS 握手）。始终通过 `async with httpx.AsyncClient(...)` 复用客户端，统一配置 `base_url`、公共请求头和默认超时：

```python
import asyncio
import httpx

async def fetch_repo_info() -> None:
    # base_url 与 headers 会在该客户端发起的所有请求间自动复用 TCP 连接池
    async with httpx.AsyncClient(
        base_url='https://api.github.com',
        headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'PythonDocs-Demo'},
        timeout=10.0,
    ) as client:
        # params 自动完成 URL 查询参数编码；json=... 自动序列化并设 Content-Type
        resp = await client.get('/repos/encode/httpx', params={'per_page': 1})
        # 4xx / 5xx 默认不抛异常，显式调用 raise_for_status() 及时拦截错误状态码
        resp.raise_for_status()
        data = resp.json()
        print(resp.status_code, data['full_name'])  # 200 encode/httpx

asyncio.run(fetch_repo_info())
```

### 2.2 区分“网络层异常”与“HTTP 状态码异常”

`HTTPX` 的异常体系非常清晰，排查线上故障时务必区分两类错误：

1. **`httpx.RequestError`**（网络根本没通或超时，如 `ConnectTimeout`、`ReadTimeout`、`ConnectError`）：通常适合结合 `Tenacity` 自动重试；
2. **`httpx.HTTPStatusError`**（服务端已返回响应，但状态码是 4xx/5xx，由 `raise_for_status()` 触发）：`429`（限流）和 `502/503/504` 适合重试，而 `400/401/403/404` 属于参数或凭证错误，重试也必败，应立即报错。

```python
import asyncio
import httpx

async def safe_request(url: str) -> dict | None:
    async with httpx.AsyncClient(timeout=5.0) as client:
        try:
            resp = await client.get(url)
            resp.raise_for_status()
            return resp.json()
        except httpx.TimeoutException as exc:
            # 连接或读取超时，属于 RequestError 子类
            print(f'请求超时: {exc}')
        except httpx.HTTPStatusError as exc:
            # 服务端返回 4xx / 5xx，可通过 exc.response 读取错误详情体
            print(f'HTTP 错误 {exc.response.status_code}: {exc.response.text[:100]}')
        except httpx.RequestError as exc:
            # DNS 解析失败、连接被拒绝等底层网络错误
            print(f'网络请求失败: {exc}')
    return None

# 使用 MockTransport 在本地无网络环境下也能验证状态码分支
asyncio.run(safe_request('https://httpbin.org/status/404'))
```

### 2.3 大模型场景必配：细粒度 `Timeout`

`HTTPX` 默认全局超时只有 **5 秒**。常规微服务接口 5 秒足够，但调用大模型生成长文本或推理模型（Reasoning Model）时，首 Token 等待往往需要 10~60 秒！工程上应把**连接超时设短**（快速发现死节点），把**读取超时设长**：

```python
import httpx

# connect=5s 连不上立刻报错；read=120s 允许大模型慢慢思考并流式吐字
llm_timeout = httpx.Timeout(timeout=30.0, connect=5.0, read=120.0)

client = httpx.AsyncClient(
    timeout=llm_timeout,
    # limits 控制连接池上限，防止高并发打爆下游连接数
    limits=httpx.Limits(max_connections=100, max_keepalive_connections=20),
)
print(client.timeout)  # Timeout(connect=5.0, read=120.0, write=30.0, pool=30.0)
```

### 2.4 流式读取响应：`client.stream()`

普通 `await client.post(...)` 会等服务端把整个响应体全部发完才返回；面对几百 MB 文件下载或 **大模型 SSE（Server-Sent Events）流式输出**，必须改用 `async with client.stream(...) as resp:` 按行或按字节块增量消费：

```python
import asyncio
import json
import httpx

async def stream_chat_completion(api_key: str) -> None:
    headers = {'Authorization': f'Bearer {api_key}'}
    payload = {
        'model': 'gpt-4o-mini',
        'messages': [{'role': 'user', 'content': '用一句话介绍 FastAPI'}],
        'stream': True,  # 开启大模型 SSE 流式输出
    }
    timeout = httpx.Timeout(30.0, connect=5.0, read=120.0)

    async with httpx.AsyncClient(timeout=timeout) as client:
        # stream 上下文不会一次性读取响应体，而是建立流式通道
        async with client.stream(
            'POST',
            'https://api.openai.com/v1/chat/completions',
            headers=headers,
            json=payload,
        ) as resp:
            # 注意：进入 stream 后若状态码非 2xx，需先 aread() 才能读到错误详情文本
            if resp.is_error:
                body = await resp.aread()
                raise RuntimeError(f'上游错误 {resp.status_code}: {body.decode()}')

            # aiter_lines() 按行异步产出文本，非常适合解析 SSE 的 "data: {...}" 协议
            async for line in resp.aiter_lines():
                if not line.startswith('data: '):
                    continue
                raw = line.removeprefix('data: ').strip()
                if raw == '[DONE]':
                    break
                chunk = json.loads(raw)
                delta = chunk['choices'][0]['delta'].get('content', '')
                print(delta, end='', flush=True)
```

## 3. 高频应用场景

### 3.1 在 FastAPI `lifespan` 中全局共享单个 `AsyncClient`

如果在每个 FastAPI 路由函数里都写 `async with httpx.AsyncClient()`，每次用户请求依然会新建连接池，高并发下极易耗尽本机端口并拖慢延迟。正确做法是在应用生命周期 `lifespan` 启动时创建一个全局客户端挂到 `app.state`，在应用退出时统一关闭：

```python
from contextlib import asynccontextmanager
import httpx

# 伪代码结构示意：在 FastAPI lifespan 中托管单个长连接池实例
@asynccontextmanager
async def lifespan(app):
    # 服务启动：初始化全局共享连接池
    app.state.http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(15.0, connect=3.0),
        limits=httpx.Limits(max_connections=200, max_keepalive_connections=50),
    )
    try:
        yield
    finally:
        # 服务关闭：优雅释放所有底层网络连接
        await app.state.http_client.aclose()
```

### 3.2 受控并发批量请求（`TaskGroup` + `Semaphore`）

RAG 检索或批量调用外部 API 时，不能一次性无上限发几百个请求把对方打成 `429`。共享同一个 `AsyncClient`，配合 `asyncio.Semaphore` 限制在途请求数：

```python
import asyncio
import httpx

async def fetch_all(urls: list[str], max_concurrency: int = 5) -> list[int]:
    sem = asyncio.Semaphore(max_concurrency)

    # MockTransport 用于本地无网络自测，生产环境去掉 transport 参数即可
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={'url': str(req.url)}))

    async with httpx.AsyncClient(transport=transport) as client:
        async def fetch_one(url: str) -> int:
            # Semaphore 保证同一时刻最多只有 5 个请求在途
            async with sem:
                resp = await client.get(url)
                resp.raise_for_status()
                return resp.status_code

        # TaskGroup 结构化并发管理所有任务
        async with asyncio.TaskGroup() as tg:
            tasks = [tg.create_task(fetch_one(u)) for u in urls]
    return [t.result() for t in tasks]

print(asyncio.run(fetch_all([f'https://example.com/{i}' for i in range(8)])))
# [200, 200, 200, 200, 200, 200, 200, 200]
```

### 3.3 零端口测试 FastAPI / ASGI 应用：`ASGITransport`

测试自己的 FastAPI 接口时，不需要真的启动 Uvicorn 监听 `8000` 端口。`httpx.ASGITransport` 可以直接在进程内存里把请求发给 ASGI 应用对象，既支持完整异步链路，速度又比走真实网卡快一个数量级：

```python
import asyncio
import httpx

# 一个极简原生 ASGI 应用（FastAPI 实例本质上也是同款 ASGI 可调用对象）
async def mini_asgi_app(scope, receive, send):
    await send({'type': 'http.response.start', 'status': 200, 'headers': [[b'content-type', b'application/json']]})
    await send({'type': 'http.response.body', 'body': b'{"ok": true}'})

async def test_asgi() -> None:
    # ASGITransport 直接在内存中对接 ASGI 应用，base_url 仅作主机头占位
    transport = httpx.ASGITransport(app=mini_asgi_app)
    async with httpx.AsyncClient(transport=transport, base_url='http://testserver') as client:
        resp = await client.get('/health')
        print(resp.status_code, resp.json())  # 200 {'ok': True}

asyncio.run(test_asgi())
```

## 4. 高频属性与函数

[width(44,20,36)]

| API                                       | 用途                 | 返回值与常见坑                                                |
| :---------------------------------------- | :------------------- | :------------------------------------------------------------ |
| `AsyncClient(base_url, headers, timeout)` | 异步连接池客户端     | 务必在进程/任务期复用，退出时用 `async with` 或 `aclose()`    |
| `client.get/post(..., params, json)`      | 发送异步请求         | 传 `json=` 自动编码 JSON；传表单用 `data=`；传文件用 `files=` |
| `client.stream(method, url, ...)`         | 流式响应上下文       | 用 `aiter_lines()` 读 SSE，用 `aiter_bytes()` 流式下大文件    |
| `resp.raise_for_status()`                 | 检查 4xx/5xx 状态码  | 不调此方法时 500 错误不会抛异常，`resp.json()` 可能解析报错   |
| `httpx.Timeout(default, connect, read)`   | 分阶段超时配置       | 默认仅 5 秒；调大模型务必调大 `read` 超时                     |
| `httpx.Limits(max_connections, ...)`      | 连接池容量控制       | 默认最大 100 连接，超高并发网关需按需调优                     |
| `follow_redirects=False`                  | 是否自动跟随 30x     | **注意与 `requests` 不同：HTTPX 默认不自动跟随重定向！**      |
| `httpx.ASGITransport(app)`                | 内存测试 ASGI 应用   | 搭配 `pytest-asyncio` 编写高速异步接口测试                    |
| `httpx.MockTransport(handler)`            | 单元测试伪造外部响应 | 无需打 `patch` 即可完整模拟外部第三方接口各种状态码与延迟     |

## 5. 总结

- **异步服务禁调同步请求库**：在 `async def` 链路中一律用 `httpx.AsyncClient`，并在应用生命周期内共享连接池。
- **三个与 `requests` 不同的高频默认行为**：① 默认**不自动跟随 301/302 重定向**（需要时传 `follow_redirects=True`）；② 默认自带 **5 秒超时**（调慢接口需显式调大 `Timeout`）；③ 4xx/5xx 同样需调 `raise_for_status()` 才会抛 `HTTPStatusError`。
- **流式场景用 `client.stream()`**：配合 `aiter_lines()` 或 `aiter_bytes()`，既省内存又能做低延迟的 AI 打字机流式透传。

> [!TIP] 选型建议
> 新项目（无论是同步脚本还是异步 FastAPI / AI 应用）统一使用 `HTTPX` 即可覆盖全部场景；只有在极少数单线程每秒上万请求、极端压榨底层 C 性能的爬虫/网关场景下，才需要额外评估 `aiohttp`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `requests.get` 能拿到的页面，换成 `httpx.get` 返回了 `301` / `302` 空内容？

这是从 `requests` 迁移到 `HTTPX` 头号常见坑：出于安全考虑（防止重定向时把敏感 `Authorization` 头或 `POST` 请求体泄漏到第三方域名），**`HTTPX` 默认 `follow_redirects=False`**。确需跟随跳转时显式开启即可：

```python
import httpx

# 显式开启 follow_redirects=True 后才会自动跟踪 301 / 302 跳转
client = httpx.AsyncClient(follow_redirects=True)
```

### 6.2 在 `client.stream()` 块里直接读 `resp.text` 为什么报 `ResponseNotRead`？

进入 `stream()` 上下文时，响应体字节尚未从网络读入内存，直接访问 `resp.text` 或 `resp.json()` 会抛 `httpx.ResponseNotRead`。正常流应该用 `async for chunk in resp.aiter_text():` 逐块消费；只有在发现 `resp.is_error`（如 400/500 错误响应体通常很小）需要打印完整报错详情时，才先执行一次 `await resp.aread()` 再读 `resp.text`。

### 6.3 为什么高并发下每次新建 `AsyncClient()` 会变慢甚至报连接耗尽？

每次 `httpx.AsyncClient()` 都会建立全新的连接池，请求结束即断开 TCP 连接，不仅每次请求都要重新经历 TCP 三次握手 + TLS 握手（多出几十到上百毫秒延迟），还会让机器堆积大量处于 `TIME_WAIT` 状态的套接字。把 `AsyncClient` 提升到应用 `lifespan` 全局共享，吞吐量往往能直接提升数倍。
