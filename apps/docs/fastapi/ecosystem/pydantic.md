---
outline: [2, 3]
---

# 数据校验与配置管理 (Pydantic v2)

`Pydantic` 是现代 Python 工程的“**数据守门员**”：它基于类型注解在**运行时**自动完成数据解析、类型转换、约束校验与高速 JSON 序列化（v2 核心由 Rust 编写）。它不仅是 FastAPI 请求/响应模型的基石，也是主流大模型 SDK 定义结构化输出（Structured Outputs）与工具调用（Tool Calling）的事实标准。

> [!TIP] 相关阅读
> 类型注解语法见 [类型注解 (typing)](/pythonBasics/standardLibrary/languageTools/typing)；不带运行时校验的内置数据容器见 [数据类 (dataclasses)](/pythonBasics/standardLibrary/languageTools/dataclasses)；`@lru_cache` 缓存配置单例见 [高阶函数工具 (functools)](/pythonBasics/standardLibrary/textAndData/functools)；异步网络请求配合见 [异步 HTTP 客户端 (HTTPX)](/fastapi/ecosystem/httpx)。

## 1. 模块概览

标准库的 `dataclasses` 和 `TypedDict` 只提供静态类型提示，外部接口传入脏数据（如把年龄传成 `'abc'` 或漏传必填字段）在运行时不会拦截。`Pydantic` 把“**解析 + 校验 + 序列化**”收拢到 `BaseModel` 中：输入合法则产出类型确定的强类型实例，输入非法则一次性汇总所有字段错误抛出 `ValidationError`。配合独立包 `pydantic-settings`，还能把环境变量与 `.env` 文件自动绑定为强类型配置对象。

```bash
# 使用 uv 安装核心校验库与配置管理扩展（如需邮箱校验可装 pydantic[email]）
uv add pydantic pydantic-settings
```

[width(24,22,54)]

| 核心组件 / API                   | 职责定位         | 关键说明                                               |
| :------------------------------- | :--------------- | :----------------------------------------------------- |
| `BaseModel`                      | 数据模型基类     | 声明字段类型与默认值，实例化时自动触发校验。           |
| `Field(...)`                     | 字段约束与元数据 | 声明数值范围、长度、正则、别名 `alias` 及字段描述。    |
| `model_validate` / `..._json`    | 反序列化与校验   | 从 `dict`、ORM 对象或原始 JSON 字符串构建模型。        |
| `model_dump` / `model_dump_json` | 序列化导出       | 转为 Python `dict` 或 JSON 字符串，支持按需排除字段。  |
| `@field_validator`               | 单字段自定义校验 | 支持 `mode='before'`（转换前清洗）与 `'after'`。       |
| `@model_validator`               | 跨字段联合校验   | 校验多个字段间的业务约束（如起止时间、密码二次确认）。 |
| `BaseSettings`                   | 环境变量配置管理 | 来自 `pydantic-settings`，自动读取环境变量与 `.env`。  |

> [!NOTE]
> 本站浏览器内置的 Pyodide 仅包含官方标准库，未预装第三方包；本页示例请在本地虚拟环境中执行 `uv add pydantic pydantic-settings` 后运行。

## 2. 基础使用

### 2.1 定义模型与自动类型转换

继承 `BaseModel` 并用类型注解声明字段。Pydantic 默认工作在**宽松转换（Lax）**模式：能无损转换的输入（如字符串 `'42'` 转 `int`、ISO 字符串转 `datetime`）会自动转换，无法转换时抛出结构化的 `ValidationError`。

```python
from datetime import datetime
from pydantic import BaseModel, ValidationError

class UserCreate(BaseModel):
    username: str
    age: int
    is_active: bool = True                 # 带默认值即为可选传入字段
    created_at: datetime | None = None     # 允许为 None 的可选时间戳

# 字符串 '24' 和 ISO 时间字符串会被自动解析为 int 与 datetime 对象
user = UserCreate(username='alice', age='24', created_at='2026-05-01T09:30:00Z')
print(user.age, type(user.created_at))     # 24 <class 'datetime.datetime'>

try:
    # 传入无法转为整数的 age，会汇总所有字段错误统一抛出 ValidationError
    UserCreate(username='bob', age='not_a_number')
except ValidationError as exc:
    # errors() 返回结构化列表，包含出错路径 loc、原因 msg 和错误码 type
    print(exc.errors()[0]['loc'], exc.errors()[0]['type'])  # ('age',) int_parsing
```

如果不希望 `'24'` 被悄悄转成整数 `24`，可以在字段或模型配置上开启严格模式（如 `Field(strict=True)` 或 `ConfigDict(strict=True)`）。

### 2.2 字段约束、默认值工厂与别名：`Field`

用 `Field` 为字段附加边界约束（`ge`/`le`/`gt`/`lt`、`min_length`/`max_length`、`pattern`）、可变默认值工厂 `default_factory`，以及对接外部驼峰 JSON 的字段别名 `alias`：

```python
from pydantic import BaseModel, ConfigDict, Field

class ChatRequest(BaseModel):
    # populate_by_name=True 允许同时用 Python 属性名或外部 alias 初始化
    model_config = ConfigDict(populate_by_name=True)

    prompt: str = Field(min_length=1, max_length=4000, description='用户输入提示词')
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    # 外部 JSON 传 modelName，Python 代码内部按 snake_case 访问 model_name
    model_name: str = Field(default='gpt-4o-mini', alias='modelName')
    # 可变默认值使用 default_factory，每次实例化都会新建独立列表
    stop_words: list[str] = Field(default_factory=list)

req = ChatRequest.model_validate({'prompt': '你好', 'modelName': 'gemini-2.5-pro'})
print(req.model_name, req.temperature)             # gemini-2.5-pro 0.7
# by_alias=True 按外部驼峰别名导出，适配前端约定
print(req.model_dump(by_alias=True, exclude_none=True))
```

### 2.3 序列化与反序列化（v2 核心 API）

Pydantic v2 全面统一了命名，废弃了 v1 的 `.dict()`、`.json()`、`.parse_obj()`。当输入已经是原始 JSON 字符串或字节流时，**优先直接调用 `model_validate_json()`**——它在 Rust 层一步完成 JSON 解析与校验，比先 `json.loads()` 再 `model_validate()` 快数倍：

```python
from pydantic import BaseModel

class TokenUsage(BaseModel):
    prompt_tokens: int
    completion_tokens: int
    cached: bool = False

raw_json = '{"prompt_tokens": 120, "completion_tokens": 80}'
# 直接从 JSON 字符串反序列化并校验，无需先调标准库 json.loads
usage = TokenUsage.model_validate_json(raw_json)

# model_dump() 转成 Python 字典；exclude_defaults=True 省去未修改的默认值字段
print(usage.model_dump(exclude_defaults=True))
# {'prompt_tokens': 120, 'completion_tokens': 80}

# model_dump_json() 直接在底层高速序列化为 JSON 字符串
print(usage.model_dump_json())
```

### 2.4 自定义校验器：`@field_validator` 与 `@model_validator`

内置约束不够用时，用 `@field_validator` 处理单字段清洗/校验，用 `@model_validator(mode='after')` 处理多字段关联校验。校验失败一律抛 `ValueError`（Pydantic 会自动捕获并包装为 `ValidationError`）：

```python
from typing import Self
from pydantic import BaseModel, field_validator, model_validator

class DateRangeQuery(BaseModel):
    keyword: str
    start_day: int
    end_day: int

    # mode='before' 在类型转换前运行，适合做去首尾空白等预清洗
    @field_validator('keyword', mode='before')
    @classmethod
    def strip_keyword(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip()
            if not cleaned:
                raise ValueError('搜索词去空白后不能为空')
            return cleaned
        return v

    # mode='after' 在所有单字段校验通过后运行，self 已是完整实例
    @model_validator(mode='after')
    def check_range(self) -> Self:
        if self.end_day < self.start_day:
            raise ValueError('end_day 不能早于 start_day')
        return self

q = DateRangeQuery(keyword='  FastAPI  ', start_day=1, end_day=7)
print(q.keyword)  # FastAPI
```

### 2.5 对接 ORM 对象：`from_attributes=True`

数据库查询返回的是 SQLAlchemy ORM 实例（通过 `user.id` 属性取值，而非字典 `user['id']`）。开启 `ConfigDict(from_attributes=True)`（即 v1 的 `orm_mode`）即可直接把 ORM 对象转换成对外安全的响应模型，自动剔除密码哈希等未声明字段：

```python
from dataclasses import dataclass
from pydantic import BaseModel, ConfigDict

@dataclass
class UserORM:
    id: int
    username: str
    password_hash: str  # 数据库敏感字段，不应暴露给接口响应

class UserPublic(BaseModel):
    # 允许从任意对象的属性读取字段，直接衔接 SQLAlchemy 模型实例
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str

db_obj = UserORM(id=1, username='alice', password_hash='pbkdf2_sha256$...')
# 自动提取 id 和 username，敏感的 password_hash 不会进入响应对象
public_user = UserPublic.model_validate(db_obj)
print(public_user.model_dump())  # {'id': 1, 'username': 'alice'}
```

## 3. 高频应用场景

### 3.1 `pydantic-settings` + `@lru_cache` 管理项目配置

真实后端服务绝不硬编码密钥或手写一堆 `int(os.getenv(...))`。用 `BaseSettings` 声明配置类，它会自动按“**系统环境变量 > `.env` 文件 > 代码默认值**”的优先级加载并做类型校验；缺少必填密钥（如 `OPENAI_API_KEY`）时在服务启动瞬间立刻报错，避免带病上线：

```python
from functools import lru_cache
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    # 自动读取项目根目录 .env 文件，extra='ignore' 忽略无关环境变量
    model_config = SettingsConfigDict(
        env_file='.env',
        env_file_encoding='utf-8',
        extra='ignore',
    )

    app_name: str = 'AI-Backend'
    debug: bool = False
    database_url: str = 'postgresql+asyncpg://user:pass@localhost:5432/app'
    # SecretStr 在打印日志和 repr 时自动脱敏为 '**********'，防止密钥泄漏
    openai_api_key: SecretStr = SecretStr('sk-demo-placeholder')

# 用 lru_cache 缓存单例，避免每次请求重复读取和解析 .env 文件
@lru_cache
def get_settings() -> Settings:
    return Settings()

cfg = get_settings()
print(cfg.app_name, cfg.openai_api_key)  # AI-Backend **********
# 真正发请求时才通过 get_secret_value() 取出明文密钥
print(cfg.openai_api_key.get_secret_value().startswith('sk-'))  # True
```

### 3.2 FastAPI 读写模型分离（Create / Update / Public）

工程实践中通常按“**公共基类 → 创建入参 → 局部更新入参（全部可选） → 公开响应**”拆分 Schema，职责清晰且能用 `exclude_unset=True` 精准实现 `PATCH` 局部更新：

```python
from pydantic import BaseModel, Field

class DocumentBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    category: str = 'general'

class DocumentCreate(DocumentBase):
    content: str  # 创建时必须提交正文

class DocumentUpdate(BaseModel):
    # PATCH 更新时所有字段均可选，未传的字段不覆盖数据库原值
    title: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = None

patch_body = DocumentUpdate.model_validate({'title': '新标题'})
# exclude_unset=True 只导出客户端真正传过的字段，不会把未传的 category=None 写进库
print(patch_body.model_dump(exclude_unset=True))  # {'title': '新标题'}
```

### 3.3 为大模型生成 JSON Schema 并校验结构化输出

在 AI 应用中，我们可以直接把 `BaseModel` 传给 OpenAI / Gemini SDK 的 `response_format` 或工具定义，或者调用 `model_json_schema()` 生成标准 JSON Schema，并用 `model_validate_json()` 校验模型返回的 JSON 文本：

```python
from typing import Literal
from pydantic import BaseModel, Field

class TicketExtraction(BaseModel):
    """从用户反馈文本中提取结构化工单信息。"""

    intent: Literal['bug', 'feature', 'billing'] = Field(description='工单分类')
    urgency: int = Field(ge=1, le=5, description='紧急程度 1~5')
    summary: str = Field(description='一句话问题摘要')

# 自动导出包含 description 与枚举约束的 JSON Schema，可直接塞入 LLM Tool 定义
schema = TicketExtraction.model_json_schema()
print(schema['required'])  # ['intent', 'urgency', 'summary']

# 校验大模型吐出的 JSON 字符串，一旦格式越界立即捕获并触发重试修复
llm_output = '{"intent": "bug", "urgency": 4, "summary": "导出 PDF 时报 502"}'
ticket = TicketExtraction.model_validate_json(llm_output)
print(ticket.intent, ticket.urgency)  # bug 4
```

## 4. 高频属性与函数

[width(35,25,40)]

| API                              | 用途                | 返回值与常见坑                                                  |
| :------------------------------- | :------------------ | :-------------------------------------------------------------- |
| `Model.model_validate(obj)`      | 从字典/对象解析校验 | 替代 v1 的 `parse_obj` / `from_orm`                             |
| `Model.model_validate_json(raw)` | 从 JSON 串/字节解析 | Rust 直接解析，比 `json.loads` + `model_validate` 更快          |
| `instance.model_dump(...)`       | 导出为 `dict`       | 常用 `exclude_unset=True`、`exclude_none=True`、`by_alias`      |
| `instance.model_dump_json(...)`  | 导出为 JSON 字符串  | 自动序列化 `datetime`、`UUID`、`Decimal` 等标准 json 不支持类型 |
| `Model.model_json_schema()`      | 生成 JSON Schema    | 字段 `Field(description=...)` 会成为大模型理解参数的提示        |
| `TypeAdapter(T)`                 | 校验非类顶层类型    | 无需建类即可直接校验 `list[User]` 等顶层列表结构                |
| `ConfigDict(extra='forbid')`     | 拒绝未知多余字段    | 默认 `'ignore'` 静默丢弃多余键；严格接口建议设为 `'forbid'`     |
| `SecretStr`                      | 敏感凭证包装类型    | 打印与异常中自动脱敏，取真值需调 `.get_secret_value()`          |
| `BaseSettings`                   | 环境变量与 `.env`   | 需单独安装 `pydantic-settings`                                  |

## 5. 总结

- **边界必校验，内部传强类型**：在 HTTP 入参、`.env` 启动配置、大模型 JSON 输出三道外部边界第一时间用 Pydantic 转成 `BaseModel`，内部业务代码就不再需要反复写 `isinstance` 和 `.get()`。
- **全面使用 v2 API**：统一用 `model_validate` / `model_validate_json` / `model_dump` / `model_dump_json` 与 `model_config = ConfigDict(...)`，不要混写 v1 已废弃的 `.dict()` 和内部 `class Config:`。
- **`PATCH` 更新认准 `exclude_unset=True`**：把“**客户端没传该字段**”与“**客户端显式传了 `null` 要清空该字段**”精确区分开。

> [!TIP] 选型建议
> 凡是涉及外部不可信输入（Web 请求、配置文件、消息队列载荷、LLM 输出）或需要高速 JSON 互转，一律选 `Pydantic`；纯进程内部的轻量值对象且零外部输入时，用标准库 `dataclass(slots=True)` 开销更小。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `exclude_none=True` 和 `exclude_unset=True` 有什么区别？

在 `PATCH /users/1` 局部更新接口里非常容易踩坑：假设模型有 `nickname: str | None = None`，前端想把用户的昵称清空，于是传了 `{"nickname": null}`。

- 用 `exclude_none=True` 会把所有值为 `None` 的字段全删掉，导致“清空昵称”失效；
- 用 `exclude_unset=True` 只剔除**请求体里压根没出现**的字段，前端显式传的 `{"nickname": null}` 会保留为 `{'nickname': None}`，语义完全正确。

```python
from pydantic import BaseModel

class ProfilePatch(BaseModel):
    nickname: str | None = None
    bio: str | None = None

# 客户端只传了 nickname=None（意图清空昵称），没有传 bio（意图保持原样）
p = ProfilePatch.model_validate({'nickname': None})
print(p.model_dump(exclude_none=True))   # {} -> 误把清空操作吃掉了
print(p.model_dump(exclude_unset=True))  # {'nickname': None} -> 精准保留客户端意图
```

### 6.2 为什么不校验就直接构造对象时要用 `model_construct()`？

在极少数极端性能敏感路径，数据刚从自己完全受控的内部缓存读出、100% 确定类型合法时，`Model.model_construct(**data)` 可以完全跳过校验直接组装实例。但**绝不能对任何外部请求或大模型输出调用 `model_construct`**，否则脏数据会穿透到业务逻辑深处再引发难以排查的异常。

### 6.3 顶层就是 JSON 数组 `[{...}, {...}]` 时怎么直接解析？

不用为了包一层列表专门建个空壳类，直接用 `TypeAdapter` 包装 `list[Item]` 即可享受同样的高速 JSON 解析与序列化：

```python
from pydantic import BaseModel, TypeAdapter

class Tag(BaseModel):
    id: int
    name: str

# TypeAdapter 可复用，建议定义为模块级常量避免重复编译校验器
TagListAdapter = TypeAdapter(list[Tag])
tags = TagListAdapter.validate_json('[{"id": 1, "name": "python"}, {"id": 2, "name": "ai"}]')
print([t.name for t in tags])  # ['python', 'ai']
```
