---
outline: [2, 3]
---

# 接口重试与容错 (Tenacity)

在 AI 应用工程中，大模型 API 限流（`HTTP 429`）、网关瞬时抖动（`502/503/504`）和首包超时是家常便饭。`Tenacity` 是 Python 生态事实标准的声明式重试库：一个 `@retry` 装饰器即可同时支持同步函数与 `async def` 异步协程，把**停止条件、指数退避加随机抖动（Jitter）、异常精准过滤与重试告警日志**彻底从业务逻辑中解耦出来。

> [!TIP] 相关阅读
> 装饰器与签名保留原理见 [装饰器](/pythonBasics/functions/decorators)；异步协程非阻塞等待见 [异步 I/O (asyncio)](/pythonBasics/standardLibrary/concurrency/asyncio)；HTTP 状态码与超时异常分类见 [异步 HTTP 客户端 (HTTPX)](/fastapi/ecosystem/httpx)；输出校验结合见 [数据校验与配置 (Pydantic v2)](/fastapi/ecosystem/pydantic)。

## 1. 模块概览

手写 `for attempt in range(3):` 重试代码往往暗藏三个线上隐患：① 误调同步 `time.sleep` 卡死事件循环；② 固定间隔重试引发**惊群效应**（几十个并发任务同时撞上 `429` 限流，又在同一秒齐刷刷重发，再次撞上限流）；③ 盲目 `except Exception` 把参数写错（`400`）或密钥失效（`401`）也跟着重试，白白放大延迟和账单。`Tenacity` 把重试策略拆成正交组合积木，并能自动识别 `async def` 切换为非阻塞的 `asyncio.sleep`。

```bash
uv add tenacity
```

[width(13,48,39)]

| 策略维度       | 代表组件                                        | 解决什么问题                                                |
| :------------- | :---------------------------------------------- | :---------------------------------------------------------- |
| **何时停止**   | `stop_after_attempt(3)`、`stop_after_delay(30)` | 限制最大尝试次数或总耗时上限，防止无限重试拖垮上游。        |
| **等待多久**   | `wait_exponential`、`wait_random_exponential`   | 指数级拉长退避间隔，叠加随机抖动打散并发重试洪峰。          |
| **哪些才重试** | `retry_if_exception_type`、`retry_if_exception` | **只重试瞬时故障**（超时/429/5xx），跳过 400/401 等硬错误。 |
| **耗尽怎么抛** | `reraise=True`                                  | 次数用尽后原样抛出最后一次真实业务异常，而非 `RetryError`。 |
| **可观测钩子** | `before_sleep_log`、自定义 `before_sleep`       | 每次触发重试前记录警告日志，避免服务静默卡顿无从排查。      |
| **动态代码块** | `AsyncRetrying`、`Retrying`                     | 在函数内部按配置动态调整重试次数，无需写死在装饰器上。      |

> [!NOTE]
> 本站浏览器内置的 Pyodide 未预装 `tenacity`；本页示例请在本地虚拟环境中执行 `uv add tenacity` 后运行。

## 2. 基础使用

### 2.1 核心三要素：`stop`、`wait` 与 `reraise=True`

最稳妥的起步模板必须同时声明停止条件 `stop`、退避等待 `wait` 以及 `reraise=True`（注意：**绝不要写光秃秃的 `@retry()`**，不加 `stop` 默认会无限重试到天荒地老！）：

```python
import asyncio
from tenacity import retry, stop_after_attempt, wait_fixed

counter = 0

# 自动识别 async def，等待期间底层调用 asyncio.sleep 不会阻塞其他并发请求
@retry(
    stop=stop_after_attempt(3),  # 含首次调用在内最多尝试 3 次
    wait=wait_fixed(0.2),        # 每次失败后等待 0.2 秒
    reraise=True,                # 3 次全败后直接抛出原始 TimeoutError，方便上层捕获
)
async def unstable_ping() -> str:
    global counter
    counter += 1
    if counter < 3:
        raise TimeoutError(f'第 {counter} 次连接超时')
    return 'pong'

print(asyncio.run(unstable_ping()))  # pong
```

停止条件支持用 `|`（任一满足即停）组合，例如 `stop=(stop_after_attempt(5) | stop_after_delay(15))` 表示“**最多试 5 次，或者总耗时超过 15 秒就立即放弃**”。

### 2.2 AI 接口首选退避：指数退避 + 随机抖动（Jitter）

当多个协程同时触发大模型厂商的 TPM / RPM 速率限制时，标准的 `1s -> 2s -> 4s` 确定性等待会让所有协程依然在同一时刻撞车。使用 **`wait_random_exponential`**（Full Jitter 算法）会在 `[0, min(max, multiplier * 2^n)]` 区间内随机取等待时长，把重试请求均匀摊平：

```python
from tenacity import retry, stop_after_attempt, wait_random_exponential

@retry(
    stop=stop_after_attempt(5),
    # 随失败次数指数拉长上限，并在区间内随机取值，最长单次等待封顶 20 秒
    wait=wait_random_exponential(multiplier=1, max=20),
    reraise=True,
)
async def call_embedding_api(texts: list[str]) -> list[list[float]]:
    ...
```

### 2.3 精准过滤：只对“可恢复瞬时异常”重试

默认情况下，`Tenacity` 遇到**任何异常**都会重试。生产环境必须用 `retry_if_exception_type` 或自定义谓词函数 `retry_if_exception` 收窄范围：

```python
import httpx
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

def is_retryable_http_error(exc: BaseException) -> bool:
    # 1. 连接超时、读取超时、网络闪断等底层传输异常 -> 值得重试
    if isinstance(exc, httpx.RequestError):
        return True
    # 2. 服务端已响应：仅对 429 限流与 502/503/504 网关暂时不可用重试
    if isinstance(exc, httpx.HTTPStatusError):
        return exc.response.status_code in {429, 502, 503, 504}
    # 其余如 400 参数错误、401 鉴权失败、代码拼写 TypeError 一律不重试，立即暴露
    return False

@retry(
    retry=retry_if_exception(is_retryable_http_error),
    stop=stop_after_attempt(4),
    wait=wait_exponential(multiplier=1, min=1, max=10),
    reraise=True,
)
async def post_to_llm(client: httpx.AsyncClient, payload: dict) -> dict:
    resp = await client.post('https://api.example.com/v1/chat', json=payload)
    resp.raise_for_status()
    return resp.json()
```

### 2.4 可观测性钩子：`before_sleep` 记录重试现场

如果接口在后台默默重试了 3 次、耗时多出 12 秒却没有任何日志，线上排查延迟毛刺时就会一头雾水。通过 `before_sleep` 可以在每次进入退避睡眠前打印当前尝试次数、异常原因和即将等待的秒数：

```python
import logging
from tenacity import RetryCallState, retry, stop_after_attempt, wait_fixed

logging.basicConfig(level=logging.WARNING, format='%(levelname)s: %(message)s')
logger = logging.getLogger('ai.client')

def log_retry(state: RetryCallState) -> None:
    # RetryCallState 封装了本轮失败异常、当前次数与即将等待的秒数
    exc = state.outcome.exception() if state.outcome else None
    wait_sec = state.next_action.sleep if state.next_action else 0.0
    logger.warning(
        '调用失败，准备第 %s 次重试（等待 %.1fs），原因: %r',
        state.attempt_number + 1,
        wait_sec,
        exc,
    )

# before_sleep 在每次进入退避睡眠前触发回调；最后一次彻底失败不再睡眠也不触发
@retry(stop=stop_after_attempt(3), wait=wait_fixed(0.1), before_sleep=log_retry, reraise=True)
def flaky_job() -> None:
    raise ConnectionError('上游连接重置')
```

标准库 `logging` 用户也可直接使用内置快捷函数 `before_sleep=before_sleep_log(logger, logging.WARNING)`。

### 2.5 运行时动态配置重试：`AsyncRetrying`

装饰器参数在模块导入时就固定死了；如果最大重试次数来自数据库配置或 `Settings` 环境变量，可以在函数体内使用 `AsyncRetrying` 异步迭代上下文：

```python
import asyncio
from tenacity import AsyncRetrying, stop_after_attempt, wait_fixed

async def fetch_with_dynamic_retries(max_attempts: int) -> str:
    attempts = 0
    # AsyncRetrying 允许在运行时根据参数或租户等级动态决定重试次数
    async for attempt in AsyncRetrying(
        stop=stop_after_attempt(max_attempts),
        wait=wait_fixed(0.05),
        reraise=True,
    ):
        with attempt:
            attempts += 1
            if attempts < max_attempts:
                raise TimeoutError('模拟瞬时超时')
            return f'在第 {attempts} 次成功'

print(asyncio.run(fetch_with_dynamic_retries(3)))  # 在第 3 次成功
```

## 3. 高频应用场景

### 3.1 尊重上游 `Retry-After` 响应头的智能限流退避

许多大模型网关在返回 `429 Too Many Requests` 时，会在响应头里附上 `Retry-After: 5` 明确告知冷却秒数。自定义一个等待函数，优先听从服务端的 `Retry-After`，没有时再回退到指数随机抖动，恢复速度最快且最礼貌：

```python
import httpx
from tenacity import RetryCallState, wait_random_exponential

# 兜底的随机指数退避策略对象
_fallback_wait = wait_random_exponential(multiplier=1, max=30)

def wait_respecting_retry_after(state: RetryCallState) -> float:
    if state.outcome and state.outcome.failed:
        exc = state.outcome.exception()
        if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 429:
            header = exc.response.headers.get('Retry-After')
            if header and header.isdigit():
                # 限制单次最大听从上限为 60 秒，防止异常响应头卡死协程太久
                return min(float(header), 60.0)
    return _fallback_wait(state)
```

把 `wait=wait_respecting_retry_after` 传给 `@retry(...)` 即可无缝接入。

### 3.2 大模型结构化输出校验失败自动自愈

大模型偶尔会漏掉 JSON 右括号或输出超出枚举范围的值导致 `pydantic.ValidationError`。针对非确定性的模型生成，可以专门对 `ValidationError` 做有限次（如 2 次）快速重试：

```python
from pydantic import BaseModel, ValidationError
from tenacity import retry, retry_if_exception_type, stop_after_attempt

class SentimentResult(BaseModel):
    label: str
    score: float

# 仅当模型吐出的 JSON 未通过 Pydantic 校验时自动重抽一次，无需额外 sleep 等待
@retry(
    retry=retry_if_exception_type(ValidationError),
    stop=stop_after_attempt(2),
    reraise=True,
)
async def extract_sentiment(raw_llm_callable, text: str) -> SentimentResult:
    raw_json = await raw_llm_callable(text)
    return SentimentResult.model_validate_json(raw_json)
```

### 3.3 主备大模型自动降级（Retry + Fallback）

高可用 AI 服务不能把可用性押在单一厂商上：先用 `Tenacity` 对主力模型做短平快重试（例如最多 2 次），一旦耗尽仍抛异常，在外层捕获并立即切到备用模型（Fallback），保证用户侧不断服：

```python
import asyncio
from tenacity import retry, stop_after_attempt, wait_fixed

@retry(stop=stop_after_attempt(2), wait=wait_fixed(0.1), reraise=True)
async def call_primary_model(prompt: str) -> str:
    raise TimeoutError('主力模型集群繁忙')

async def call_backup_model(prompt: str) -> str:
    return f'[备用模型回复] 已处理: {prompt}'

async def resilient_chat(prompt: str) -> str:
    try:
        return await call_primary_model(prompt)
    except Exception:
        # 主力模型重试耗尽后仍不可用，平滑降级至异构备用模型
        return await call_backup_model(prompt)

print(asyncio.run(resilient_chat('总结今日财报')))
# [备用模型回复] 已处理: 总结今日财报
```

## 4. 高频属性与函数

[width(47,15,38)]

| API                                       | 用途                 | 返回值与常见坑                                                 |
| :---------------------------------------- | :------------------- | :------------------------------------------------------------- |
| `@retry(stop=..., wait=..., retry=...)`   | 声明式重试装饰器     | **务必指定 `stop`**，否则默认无限重试；建议常驻 `reraise=True` |
| `stop_after_attempt(n)`                   | 最大尝试次数上限     | `n` **包含第一次正常调用**（`n=3` 即首次失败后再重试 2 次）    |
| `stop_after_delay(seconds)`               | 最大总等待耗时上限   | 可用 `\|` 与次数上限组合，防止长尾请求拖超时网关               |
| `wait_random_exponential(multiplier,max)` | 随机抖动指数退避     | AI / 分布式并发调用首选，打散同一秒的限流重试洪峰              |
| `wait_exponential(multiplier, min, max)`  | 标准指数退避         | 间隔固定可预测，多客户端高并发下不如带 random 抖动稳妥         |
| `retry_if_exception_type((E1, E2))`       | 按异常类型白名单重试 | 支持传入异常元组；避免把 `ValueError`/`KeyError` 纳入重试      |
| `retry_if_exception(predicate)`           | 按自定义函数判定重试 | 最适合检查 `HTTPStatusError` 的状态码是否为 `429` 或 `5xx`     |
| `before_sleep` / `before_sleep_log`       | 重试睡眠前回调钩子   | 接入监控指标与告警日志，看清上游真实故障率                     |
| `fn.retry.statistics`                     | 查看最近调用统计信息 | 字典记录尝试次数与累计睡眠耗时，单测验证重试逻辑时很实用       |

## 5. 总结

- **无上限不重试**：任何 `@retry` 都必须配 `stop`（次数或总时长上限）与 `reraise=True`。
- **非幂等写操作慎重试**：扣款、发邮件、无幂等键的 `INSERT` 一旦因为“服务端已执行成功、但响应在回程超时”而盲目重试，就会造成重复扣费或脏数据；写接口重试前必须先保证下游具备**幂等键（Idempotency Key）**。
- **注意与 SDK 内置重试叠加**：OpenAI / Anthropic 官方 Python SDK 内部默认自带 `max_retries=2`！如果你在外面又套了一层 `stop_after_attempt(4)` 的 `Tenacity`，一次故障实际会放大成 $3 \times 4 = 12$ 次请求！用 `Tenacity` 精细接管时，记得先把官方 SDK 客户端初始化为 `max_retries=0`。

> [!TIP] 选型建议
> 简单的单次固定重试用循环即可；只要涉及**异步非阻塞退避、随机抖动防惊群、按 HTTP 状态码过滤、日志埋点或大模型高可用容错**，直接上 `Tenacity`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么配了 3 次重试，抓包却看到发了 9 次请求、接口卡了半分钟？

最典型原因是“**多层重试乘法放大**”：`HTTPX` 传输层或 OpenAI SDK 默认开了 `max_retries=2`（共尝试 3 次），业务函数又贴了 `@retry(stop_after_attempt(3))`（再乘 3 次），最外层网关又重试了一次。工程规范是**整条调用链只在一处做重试**：如果由业务层 `Tenacity` 统一控制重试与主备降级，就把底层 SDK 的 `max_retries` 显式设为 `0`。

### 6.2 为什么流式输出（SSE `StreamingResponse`）已经吐了一半字时不能直接对整个函数重试？

一旦服务端已经向前端发出了 HTTP `200` 响应头并吐出了前半句文本，中途流断开时就无法撤回已发出的字节；如果此时从头重试再吐一遍完整回答，前端用户就会看到两段拼接错乱的重复文字。流式接口的正确做法是：只在**建立流连接阶段（拿到首个 Chunk 之前）**用 `Tenacity` 重试；流传输中途断开则向前端发送错误事件，由前端携带已收到的上下文发起续写或重新提问。

### 6.3 单元测试里怎么测带 `@retry(wait=wait_exponential(...))` 的函数才不用傻等几十秒？

测试时千万不要真等指数退避跑完。`Tenacity` 装饰后的函数暴露了 `.retry.sleep` 属性，或者可以直接配合 Pytest 的 `monkeypatch` 把睡眠函数替换成空操作，毫秒级测完所有重试分支：

```python
import asyncio

# 在 pytest 用例中可通过 monkeypatch.setattr(target_fn.retry, 'sleep', async_noop) 跳过等待
async def async_noop(seconds: float) -> None:
    await asyncio.sleep(0)
```
