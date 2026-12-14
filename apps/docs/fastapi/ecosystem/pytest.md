---
outline: [2, 3]
---

# 现代测试与异步单测 (Pytest)

`Pytest` 是 Python 工程界事实唯一的测试标准框架。相比内置 `unittest` 必须继承 `TestCase` 并记忆一长串 `self.assertEqual` 方法，`Pytest` 直接用普通函数和原生 `assert` 即可写出表达力极强的测试，并通过强大的 **`fixture` 依赖注入夹具、参数化测试以及 `pytest-asyncio` 协程支持**，轻松覆盖 FastAPI 异步路由、数据库回滚和大模型 Mock 测试。

> [!TIP] 相关阅读
> 标准库断言与 `unittest.mock` 替身基础见 [单元测试 (unittest)](/pythonBasics/standardLibrary/languageTools/unittest)；夹具 `yield` 清理原理见 [生成器](/pythonBasics/functions/generators)；内存级 ASGI 客户端见 [异步 HTTP 客户端 (HTTPX)](/fastapi/ecosystem/httpx)。

## 1. 模块概览

在生产项目中，测试工具通常采用“**`Pytest` 负责组织用例与夹具 + `pytest-asyncio` 负责驱动异步协程 + 标准库 `unittest.mock`（`AsyncMock`）负责隔离外部大模型/数据库依赖**”的黄金组合。

```bash
# 将 pytest、异步插件与覆盖率插件安装到开发依赖组（--dev）
uv add --dev pytest pytest-asyncio pytest-cov
```

[width(15,33,52)]

| 核心机制             | 代表写法                    | 工程定位                                                  |
| :------------------- | :-------------------------- | :-------------------------------------------------------- |
| 原生断言与异常检查   | `assert`、`pytest.raises`   | 自动内省表达式中间值，失败时直接展开字典/列表差异。       |
| 夹具（Fixture）      | `@pytest.fixture` + `yield` | 按参数名声明式注入测试资源，自动执行前置准备与后置清理。  |
| 参数化               | `@pytest.mark.parametrize`  | 一套测试逻辑跑多组边界输入，每组独立统计成败。            |
| 内置临时资源与打补丁 | `tmp_path`、`monkeypatch`   | 自动提供隔离临时目录、临时修改环境变量或字典项。          |
| 异步协程测试         | `pytest-asyncio`            | 让 `async def test_*` 与异步夹具直接在事件循环中运行。    |
| 异步替身             | `unittest.mock.AsyncMock`   | 模拟异步 SDK（如 LLM 调用），零网络开销且不消耗真 Token。 |

> [!NOTE]
> 本站浏览器内置的 Pyodide 未预装 `pytest` 插件生态；本页示例请在本地项目中安装开发依赖后，通过命令行 `uv run pytest` 执行。

## 2. 基础使用

### 2.1 原生 `assert`、`pytest.approx` 与 `pytest.raises`

测试文件命名为 `test_*.py`，测试函数以 `test_` 开头。直接写 Python 原生 `assert` 即可（Pytest 会在字节码层重写断言，失败时详细打印左右两侧的具体值）：

```python
import pytest

def calc_cost(tokens: int, price_per_1k: float) -> float:
    if tokens < 0:
        raise ValueError('token 数量不能为负数')
    return (tokens / 1000) * price_per_1k

def test_calc_cost_normal() -> None:
    # 浮点数比较使用 pytest.approx 处理二进制精度误差
    assert calc_cost(1500, 0.002) == pytest.approx(0.003)

def test_calc_cost_invalid() -> None:
    # match 支持正则表达式，精确校验异常类型与报错文案
    with pytest.raises(ValueError, match='不能为负数'):
        calc_cost(-10, 0.002)
```

### 2.2 夹具 `@pytest.fixture` 与 `yield` 资源生命周期

夹具取代了呆板的 `setUp` / `tearDown`：测试函数只要在参数列表里写上**同名参数**，Pytest 就会自动先运行夹具把返回值注入进来；用 `yield` 分隔“**准备阶段**”与“**清理阶段**”，无论测试通过还是失败，`yield` 之后的代码一定会执行：

```python
import pytest

@pytest.fixture
def sample_kb() -> dict[str, list[str]]:
    # 1. 前置准备：每个使用该夹具的测试都会拿到全新字典，互不污染
    store = {'docs': ['FastAPI 入门', 'PostgreSQL 索引']}
    yield store
    # 2. 后置清理：测试函数退出后自动执行（如回滚事务、关闭连接）
    store.clear()

# 参数名 sample_kb 与夹具函数名一致，Pytest 自动注入 yield 产出的对象
def test_add_doc(sample_kb: dict[str, list[str]]) -> None:
    sample_kb['docs'].append('RAG 检索实战')
    assert len(sample_kb['docs']) == 3
```

多个测试文件共用的夹具（如数据库连接池、测试客户端、登录态 Token）统一放进 `tests/conftest.py`，无需 `import` 即可被同目录及子目录下的所有测试自动发现。通过 `scope` 参数可控制复用粒度：`function`（默认，每函数新建）、`module`（每文件一次）、`session`（整次测试运行仅创建一次，适合启动测试容器）。

### 2.3 参数化测试：`@pytest.mark.parametrize`

校验多种边界输入（空串、超长字符、特殊符号、正常值）时，不要在单个测试里写 `for` 循环，也不要复制粘贴多个函数。用 `@pytest.mark.parametrize` 会把每组数据展开成一条独立用例，某一组失败不影响其余组合：

```python
import pytest

def is_valid_api_key(key: str) -> bool:
    return key.startswith('sk-') and len(key) >= 10

@pytest.mark.parametrize(
    ('raw_key', 'expected'),
    [
        ('sk-1234567890', True),   # 合法密钥
        ('sk-short', False),       # 长度不足
        ('pk-1234567890', False),  # 前缀错误
        ('', False),               # 空字符串边界
    ],
)
def test_api_key_validation(raw_key: str, expected: bool) -> None:
    assert is_valid_api_key(raw_key) is expected
```

### 2.4 异步测试：`pytest-asyncio`

测试 `async def` 协程函数或异步数据库查询时，只需安装 `pytest-asyncio` 并在 `pyproject.toml` 中设置 `asyncio_mode = "auto"`，所有 `async def test_*` 和异步夹具就会自动由事件循环调度，无需在每个函数上重复贴装饰器：

```python
import asyncio
import pytest

async def async_embed_text(text: str) -> list[float]:
    await asyncio.sleep(0.01)  # 模拟异步调用 Embedding 接口
    return [float(len(text)), 0.5, -0.2]

# 开启 asyncio_mode = "auto" 后，直接写 async def 即可作为异步用例运行
async def test_async_embed() -> None:
    vec = await async_embed_text('你好')
    assert len(vec) == 3
    assert vec[0] == 2.0
```

### 2.5 隔离环境变量与异步大模型调用（`monkeypatch` + `AsyncMock`）

单元测试绝不能真去请求外部收费的大模型接口或污染本机环境变量：

- 临时覆写环境变量、字典键值或对象属性用 Pytest 内置的 **`monkeypatch`** 夹具（用例结束自动还原）；
- 替换 `async def` 异步外部方法用标准库的 **`unittest.mock.AsyncMock`**：

```python
from unittest.mock import AsyncMock
import os

class LLMService:
    async def ask(self, prompt: str) -> str:
        # 生产中会发起真实网络请求
        raise RuntimeError('单测不应触发真实 LLM 请求')

async def summarize_doc(svc: LLMService, content: str) -> dict[str, str]:
    answer = await svc.ask(f'请总结：{content}')
    return {'env': os.getenv('APP_ENV', 'dev'), 'summary': answer.strip()}

async def test_summarize_with_mock(monkeypatch) -> None:
    # monkeypatch 修改环境变量，当前测试结束后自动恢复原状
    monkeypatch.setenv('APP_ENV', 'test')

    fake_llm = LLMService()
    # AsyncMock 专门模拟可被 await 的异步方法，预设返回值并记录调用入参
    fake_llm.ask = AsyncMock(return_value='  核心结论  ')

    result = await summarize_doc(fake_llm, '长篇技术文档...')
    assert result == {'env': 'test', 'summary': '核心结论'}
    # 断言外部异步方法恰好被 await 了一次，且提示词拼接正确
    fake_llm.ask.assert_awaited_once_with('请总结：长篇技术文档...')
```

## 3. 高频应用场景

### 3.1 FastAPI 异步接口与依赖覆盖（`conftest.py` 标准模板）

测试 FastAPI 应用时，通过异步夹具提供搭载 `ASGITransport` 的 `httpx.AsyncClient`，并用 FastAPI 的 `app.dependency_overrides` 把真实数据库或鉴权依赖替换成测试桩，测试跑完立即清空覆盖：

```python
# 典型 tests/conftest.py 组织方式（需环境中已安装 fastapi 与 httpx）
import httpx
import pytest

@pytest.fixture
async def api_client(app):
    # 假设 get_current_user 是原路由依赖，测试期间替换为固定测试用户
    # app.dependency_overrides[get_current_user] = lambda: {'id': 1, 'role': 'admin'}
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url='http://test') as client:
        yield client
    # 离开测试时清空依赖覆盖，防止影响其他用例
    app.dependency_overrides.clear()
```

### 3.2 用内置 `tmp_path` 测试文件读写

凡是涉及文件导出、知识库文档解析的测试，直接声明内置夹具 `tmp_path`（它本身就是一个隔离的 `pathlib.Path` 临时目录对象），无需手动管理 `tempfile`：

```python
from pathlib import Path

def save_chunks(out_dir: Path, chunks: list[str]) -> Path:
    target = out_dir / 'chunks.txt'
    target.write_text('\n---\n'.join(chunks), encoding='utf-8')
    return target

# tmp_path 是 Pytest 内置夹具，类型为 pathlib.Path，测试后自动定期清理
def test_save_chunks(tmp_path: Path) -> None:
    saved = save_chunks(tmp_path, ['第一段', '第二段'])
    assert saved.exists()
    assert '---' in saved.read_text(encoding='utf-8')
```

### 3.3 `pyproject.toml` 推荐工程配置与常用命令

把配置统一收进 `pyproject.toml`，省去单独的 `pytest.ini`：

```toml
[tool.pytest.ini_options]
testpaths = ["tests"]
# 自动识别所有 async def 测试与异步夹具，免写 @pytest.mark.asyncio
asyncio_mode = "auto"
# -ra 汇总打印所有非通过用例原因；--strict-markers 防止拼错标记名
addopts = "-ra --strict-markers"
```

日常开发最高频的命令行参数组合：

```bash
uv run pytest                           # 运行全部测试
uv run pytest tests/test_auth.py -k login  # 只跑文件名与函数名匹配 login 的用例
uv run pytest -x -vv                    # 遇到第一个失败立刻停下（-x），并展开详细对比（-vv）
uv run pytest --lf                      # 只重跑上一次失败的用例（Last Failed），修 Bug 极快
uv run pytest --cov=src                 # 统计 src 目录的代码测试覆盖率
```

## 4. 高频属性与函数

[width(38,20,42)]

| API / 夹具 / 参数                       | 用途                 | 返回值与常见坑                                         |
| :-------------------------------------- | :------------------- | :----------------------------------------------------- |
| `@pytest.fixture(scope=...)`            | 声明依赖夹具         | 默认 `'function'`；有可变状态的夹具慎用 `'session'`    |
| `@pytest.mark.parametrize(names, rows)` | 批量参数化用例       | 单参数时列表元素可直接写值；多参数用元组列表           |
| `pytest.raises(Exc, match=...)`         | 断言代码块必抛异常   | `with` 块内一旦抛异常后续行不执行，块内只放触发语句    |
| `pytest.approx(val, rel=1e-6)`          | 浮点近似比较         | 用于科学计算与浮点估算；金额比较仍用 `Decimal`         |
| `tmp_path`（内置夹具）                  | 临时目录 `Path` 对象 | 每个用例独立子目录，直接配合 `pathlib` 操作            |
| `monkeypatch`（内置夹具）               | 临时改环境/属性/字典 | `setenv`、`setattr`、`setitem`，用例退出自动还原       |
| `capsys` / `caplog`（内置夹具）         | 捕获标准输出与日志   | 校验 `print` 内容或 `logging` 是否打出了预期告警       |
| `unittest.mock.AsyncMock`               | 异步协程替身         | 断言用 `assert_awaited_once_with`，而非同步的 `called` |

## 5. 总结

- **测试代码保持扁平直白**：普通函数 + 原生 `assert` + `@pytest.mark.parametrize`，拒绝在测试里写复杂分支循环。
- **状态与清理全部收进 `fixture`**：共享夹具放 `conftest.py`，进入动作写在 `yield` 前，回滚/关闭动作写在 `yield` 后。
- **异步后端开 `asyncio_mode = "auto"`**：搭配 `httpx.ASGITransport` 和 `AsyncMock`，单测不占端口、不连外网、毫秒级跑完。

> [!TIP] 选型建议
> 所有现代 Python Web 与 AI 工程项目一律默认使用 `Pytest` + `pytest-asyncio`，同时直接复用标准库 `unittest.mock` 中的 `Mock`、`AsyncMock` 和 `patch` 做依赖替身。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么加了 `@lru_cache` 的 `get_settings()` 在测试里 `monkeypatch.setenv` 不生效？

如果在第一个测试中已经调用过带 `@lru_cache` 的 `get_settings()`，配置对象就会被永久缓存在内存里，后续测试即使通过 `monkeypatch.setenv` 改了环境变量，拿到的仍是旧缓存！解决方法是在测试或夹具中调用 `get_settings.cache_clear()` 清空缓存，或直接用 `app.dependency_overrides[get_settings]` 注入测试配置实例。

### 6.2 用普通 `Mock` 替换 `async def` 方法为什么报 `TypeError: object MagicMock can't be used in 'await' expression`？

普通 `Mock` / `MagicMock` 调用后返回的是同步假对象，不能被 `await`。凡是被测代码里写了 `await client.xxx()` 的异步方法，替身必须使用 **`AsyncMock`**（如果用 `patch` 装饰异步函数，`patch` 默认会自动识别并创建 `AsyncMock`）。

### 6.3 为什么在 `with pytest.raises(ValueError):` 块里写多行代码很危险？

`with pytest.raises(ValueError):` 只要块内**任意一行**抛出了 `ValueError` 就算测试通过。如果你把数据准备代码和真正要测的函数调用全塞进同一个 `with` 块，可能是准备代码意外抛了 `ValueError`，从而掩盖了被测函数其实根本没校验的 Bug！务必把准备动作写在 `with` 外面，块内只留触发异常的那一行调用。
