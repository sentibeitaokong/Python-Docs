---
outline: [2, 3]
---

# 单元测试 (unittest)

`unittest` 是 Python 内置的单元测试框架，采用类与方法组织测试用例，提供丰富的断言、生命周期钩子、参数化子测试以及 `unittest.mock` 替身工具，不依赖任何第三方包即可完成测试发现、运行与外部依赖隔离。

> [!TIP] 相关阅读
> 断言异常前可先回顾 [异常与错误处理](/pythonBasics/basic/exceptions)；测试类的继承结构见 [类与实例](/pythonBasics/oop/classesAndInstances)；`@patch`、`@skip` 的语法基础见 [装饰器](/pythonBasics/functions/decorators)。

## 1. 模块概览

手写 `print` 或裸 `assert` 在脚本变大后难以维护：失败时无法汇总全部问题，也没法隔离数据库、网络等外部依赖。`unittest` 将测试按 `TestCase` 子类组织，内置测试发现器自动扫描 `test_*.py`，并自带 `unittest.mock` 用于在测试期间替换外部接口，让测试快速、可重复且彼此独立。

[width(13,39,48)]

| 类别       | 代表 API                                  | 定位                                            |
| :--------- | :---------------------------------------- | :---------------------------------------------- |
| 测试与断言 | `TestCase`、`assertEqual`、`assertRaises` | 组织 `test_` 方法并验证返回值、成员关系与异常。 |
| 生命周期   | `setUp`、`tearDown`、`setUpClass`         | 准备与清理每个测试或整个测试类的共享资源。      |
| 组织控制   | `subTest`、`@skip`、`@skipIf`             | 批量参数化验证，或按条件跳过特定测试。          |
| 依赖隔离   | `Mock`、`MagicMock`、`patch`              | 模拟外部服务、替换函数调用并验证入参。          |

> [!TIP]
> **该用**：标准库零依赖项目、希望开箱即用并保持清晰类结构的代码库，以及需要配合 `unittest.mock` 做依赖隔离的场景。**别用**：需要复杂夹具组合、简洁裸 `assert` 风格或丰富插件生态的大型项目时，通常会改用 `pytest`（同时仍可复用 `unittest.mock`）。

## 2. 基础使用

测试类继承 `unittest.TestCase`，测试方法名必须以 `test_` 开头。

### 2.1 `TestCase` 与常用断言

根据校验语义选择对应断言，失败时会给出更直观的差异信息：

```python
import unittest

def divide(a: float, b: float) -> float:
    if b == 0:
        raise ValueError('除数不能为 0')
    return a / b

class TestMathUtils(unittest.TestCase):
    def test_divide_normal(self) -> None:
        # assertEqual 检查精确相等，assertAlmostEqual 处理浮点误差
        self.assertEqual(divide(10, 2), 5.0)
        self.assertAlmostEqual(divide(1, 3), 0.3333333, places=6)
        # assertIn 检查元素或子串是否存在于容器中
        self.assertIn('0', '除数不能为 0')

    def test_divide_by_zero(self) -> None:
        # assertRaises 上下文验证代码块必须抛出指定异常
        with self.assertRaises(ValueError):
            divide(10, 0)
```

### 2.2 生命周期钩子：`setUp`、`tearDown` 与 `setUpClass`

`setUp`/`tearDown` 在**每个测试方法前后**执行，保证测试相互隔离；`setUpClass`/`tearDownClass` 在**整个类前后**各执行一次，适合较重的只读初始化：

```python
import unittest

class TestCart(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        # 整个测试类只执行一次，适合加载只读配置
        cls.currency = 'CNY'

    def setUp(self) -> None:
        # 每个 test_ 方法运行前都会新建空列表，避免状态串扰
        self.items: list[str] = []

    def tearDown(self) -> None:
        # 测试结束后清理资源，即使断言失败也会执行
        self.items.clear()

    def test_add_item(self) -> None:
        self.items.append('book')
        self.assertEqual(len(self.items), 1)
```

### 2.3 参数化子测试：`subTest`

直接在循环里写断言，第一组失败就会中止整个方法；用 `subTest()` 可以跑完所有样本并分别报告失败项：

```python
import unittest

class TestEven(unittest.TestCase):
    def test_multiple_cases(self) -> None:
        cases = [(2, True), (3, False), (0, True), (-4, True)]
        for num, expected in cases:
            # subTest 为每组参数创建独立子上下文，单个失败不中断后续循环
            with self.subTest(num=num):
                self.assertEqual(num % 2 == 0, expected)
```

### 2.4 跳过测试：`@skip` 与 `@skipIf`

当某项测试依赖特定平台或功能尚未就绪时，显式标记跳过而不是注释代码：

```python
import sys
import unittest

class TestPlatform(unittest.TestCase):
    @unittest.skip('等待新版本接口落地')
    def test_future_feature(self) -> None:
        # 无条件跳过并记录原因
        self.fail('不应执行')

    @unittest.skipIf(sys.platform == 'win32', '仅在类 Unix 系统运行')
    def test_posix_only(self) -> None:
        # 条件为 True 时跳过该测试
        self.assertTrue(True)
```

### 2.5 命令行发现与运行

在项目根目录使用 `-m unittest discover` 自动发现并执行所有测试，无需在文件末尾手写入口：

```bash
# 递归扫描 tests 目录下符合 test*.py 命名的测试文件，-v 输出详细用例名
python -m unittest discover -s tests -p "test_*.py" -v

# 也可以只运行单个模块、类或具体方法
python -m unittest tests.test_math.TestMathUtils.test_divide_normal
```

## 3. 高频应用场景

### 3.1 用 `Mock` 与 `MagicMock` 构造替身对象

当被测函数依赖外部客户端时，传入 `Mock` 或支持魔术方法（如 `len()`、`with`）的 `MagicMock`，既能预设返回值，又能断言调用参数：

```python
from unittest.mock import MagicMock, Mock

def notify_user(client: object, user_id: int) -> bool:
    return client.send(user_id, '欢迎注册')

# Mock 可直接指定 return_value 模拟外部接口返回
fake_client = Mock()
fake_client.send.return_value = True
assert notify_user(fake_client, 42) is True
# 验证外部方法恰好被调用一次且参数完全匹配
fake_client.send.assert_called_once_with(42, '欢迎注册')

# MagicMock 额外支持 __len__、__enter__ 等魔术方法
fake_store = MagicMock()
fake_store.__len__.return_value = 3
assert len(fake_store) == 3
```

### 3.2 用 `patch` 替换外部依赖

对模块内部直接调用的网络请求、系统时间或环境变量，用 `patch` 在测试期间临时替换，退出后自动还原：

```python
import unittest
from unittest.mock import patch

def fetch_price(symbol: str) -> float:
    # 生产环境会请求外部行情接口，测试时将被替换
    raise RuntimeError('测试不应发起真实网络请求')

def calc_order_total(symbol: str, qty: int) -> float:
    return fetch_price(symbol) * qty

class TestOrder(unittest.TestCase):
    # with patch 仅在代码块内替换目标函数，退出时自动恢复原实现
    def test_calc_order_total(self) -> None:
        with patch(f'{__name__}.fetch_price', return_value=12.5) as mock_fetch:
            self.assertEqual(calc_order_total('AAPL', 4), 50.0)
            mock_fetch.assert_called_once_with('AAPL')
```

### 3.3 用 `side_effect` 模拟异常与连续返回

`side_effect` 传入异常类可模拟外部故障，传入列表可让多次调用依次返回不同结果（常用于测试重试逻辑）：

```python
from unittest.mock import Mock

# 第一次调用抛超时异常，第二次返回成功结果
api = Mock(side_effect=[TimeoutError('超时'), {'status': 'ok'}])

try:
    api()
except TimeoutError:
    # 捕获首次超时后触发重试，拿到第二次预设结果
    result = api()
print(result)  # {'status': 'ok'}
```

## 4. 高频属性与函数

[width(29,18,53)]

| API                                    | 用途           | 返回值与常见坑                                                                 |
| :------------------------------------- | :------------- | :----------------------------------------------------------------------------- |
| `assertEqual(a, b)` / `assertIn(a, b)` | 相等与包含断言 | 比裸 `assert` 提供更清晰的失败对比信息                                         |
| `assertAlmostEqual(a, b, places=7)`    | 浮点近似相等   | 默认比较小数点后 7 位；金额仍应使用 `Decimal`                                  |
| `assertRaises(ExcType)`                | 断言抛出异常   | 推荐 `with` 上下文写法；可用 `assertRaisesRegex` 校验消息                      |
| `setUp()` / `tearDown()`               | 单测前后钩子   | 每个 `test_` 方法各执行一次；清理资源防泄漏                                    |
| `setUpClass()` / `tearDownClass()`     | 类级前后钩子   | 必须加 `@classmethod`；勿放会被单测修改的可变状态                              |
| `subTest(**params)`                    | 参数化子测试   | 循环中单个失败不会中止其余参数组合                                             |
| `@skip(reason)` / `@skipIf(cond, msg)` | 跳过测试       | 条件满足时跳过并在报告中标为 `s`，而非静默消失                                 |
| `Mock` / `MagicMock`                   | 构造替身对象   | 拼错断言方法名（如 `assret_called`）可能静默变成新建属性，可用 `autospec=True` |
| `patch(target, ...)`                   | 临时替换依赖   | `target` 必须写“使用处”的导入路径，而非“定义处”                                |

## 5. 总结

- 优先用语义化断言（`assertEqual`、`assertRaises`、`assertAlmostEqual`），让失败报告直接指出根因。
- 每个测试方法保持独立：可变状态放 `setUp`，批量样例用 `subTest`，外部 I/O 用 `unittest.mock.patch` 隔离。
- 命令行用 `python -m unittest discover` 统一发现和执行，方便接入 CI 流水线。
- 搭配 `autospec=True` 可以让 `Mock` 校验真实函数签名，避免因拼写错误或参数变更导致假通过。

> [!TIP] 选型建议
> 追求零外部依赖或编写标准库风格项目时直接用 `unittest`；中大型业务项目需要更简洁的测试写法与夹具复用时推荐 `pytest`，并可继续使用 `unittest.mock`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `unittest` 和 `pytest` 怎么选？

- **`unittest`**：Python 内置、零安装成本，适合教学、脚本工具或严格限制第三方依赖的环境；缺点是必须写测试类和 `self.assert*` 样板代码。
- **`pytest`**：直接用普通函数和原生 `assert`，支持强大的 `fixture`、参数化 `@pytest.mark.parametrize` 和丰富插件，并且能直接运行现有的 `unittest.TestCase` 用例。大多数工程项目会优先选 `pytest`。

### 6.2 为什么 `patch` 路径要写“使用处”而不是“定义处”？

如果模块 `service.py` 写了 `from gateway import send_mail`，那么 `service` 命名空间里已经绑定了一份独立引用。此时去 `patch('gateway.send_mail')` 只会改掉 `gateway` 模块里的名字，`service.py` 里拿到的仍是旧函数。正确做法是始终 patch **被测代码查找该名字的位置**：

```python
# 假设 service.py 内部执行了：from gateway import send_mail
# 正确：patch 使用处的名字 'service.send_mail'
# 错误：patch 定义处的名字 'gateway.send_mail'（service 内部引用不会被替换）
from unittest.mock import patch

# 演示在当前模块命名空间内替换被测函数所调用的符号
with patch(f'{__name__}.print') as mock_print:
    print('hello')
    mock_print.assert_called_once_with('hello')
```

### 6.3 测试之间互相污染状态怎么办？

最常见的原因是把列表、字典等可变对象定义成**类属性**或在 `setUpClass` 中共享，导致前一个测试的修改残留到下一个测试。解决方法是将可变状态移到 `setUp()` 中每次重建，并用 `addCleanup()` 注册清理回调确保异常时也能回收：

```python
import unittest

class TestIsolation(unittest.TestCase):
    def setUp(self) -> None:
        # 每个测试独立创建新字典，避免类属性在测试间残留数据
        self.cache: dict[str, int] = {}
        # addCleanup 保证即使测试中途抛异常也会执行清理
        self.addCleanup(self.cache.clear)

    def test_first(self) -> None:
        self.cache['a'] = 1
        self.assertEqual(len(self.cache), 1)

    def test_second(self) -> None:
        # 不受 test_first 影响，cache 依然为空
        self.assertEqual(len(self.cache), 0)
```
