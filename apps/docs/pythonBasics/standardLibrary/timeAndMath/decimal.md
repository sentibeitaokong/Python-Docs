---
outline: [2, 3]
---

# 十进制精确计算 (decimal)

`decimal` 提供与人类书写习惯一致的十进制浮点运算，能够精确表示 `0.1`、`0.01` 这类十进制小数，并支持显式指定精度与舍入规则。它是金融、计费、税率、对账等不允许二进制浮点误差场景的标准选择。

> [!TIP] 相关阅读
> 实数运算与近似比较见 [数学函数](/pythonBasics/standardLibrary/timeAndMath/math)；内置数值类型见 [数据类型](/pythonBasics/basic/dataTypes)；解析接口中的金额字段见 [JSON](/pythonBasics/standardLibrary/textAndData/json)。

## 1. 模块概览

Python 的内置 `float` 采用 IEEE 754 二进制浮点表示，像 `0.1`、`0.2` 这样的十进制小数在二进制里是无限循环小数，只能截断存储，因此会出现 `0.1 + 0.2 == 0.30000000000000004`。`decimal` 按十进制位存储尾数和指数，避免了二进制转换带来的误差，并通过上下文（context）统一控制有效数字位数与舍入策略。

[width(18,39,43)]

| 类别         | 代表 API                         | 定位                                         |
| :----------- | :------------------------------- | :------------------------------------------- |
| 构造         | `Decimal('0.1')`                 | 用字符串或整数精确构造十进制数。             |
| 量化舍入     | `quantize()`、`ROUND_HALF_UP`    | 按指定小数位截断或舍入，常用于保留两位小数。 |
| 上下文控制   | `localcontext()`、`getcontext()` | 临时或全局调整计算精度、舍入方式与陷阱。     |
| 格式化与检查 | `normalize()`、`is_finite()`     | 去除多余尾随零，检查 `NaN` 或无穷大。        |

## 2. 基础使用

### 2.1 用字符串构造 `Decimal`

构造小数时必须传入字符串或整数，不要直接传入 `float`：

```python
from decimal import Decimal

# 字符串按十进制精确解析，不会引入二进制浮点误差
a = Decimal('0.1')
b = Decimal('0.2')
print(a + b == Decimal('0.3'))  # True

# 直接传 float 会把 float 本身的二进制误差原样带入
print(Decimal(0.1))  # 0.1000000000000000055511151231257827021181583404541015625
```

### 2.2 精确运算与类型约束

`Decimal` 支持常规算术运算，可以和 `int` 混合运算，但不能直接和 `float` 混算：

```python
from decimal import Decimal

price = Decimal('19.90')
# Decimal 可以直接与 int 相乘，保留精确小数位
subtotal = price * 3
print(subtotal)  # 59.70

# 与 float 混算会直接抛出 TypeError，防止无意中引入浮点误差
try:
    _ = price * 0.8
except TypeError as exc:
    print(exc)
```

### 2.3 定点舍入：`quantize` 与常用舍入模式

业务中常需要“**精确到分（两位小数）**”，用 `quantize()` 传入目标位数模板和舍入模式：

```python
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_EVEN, ROUND_HALF_UP

value = Decimal('2.345')
# ROUND_HALF_UP：传统四舍五入（远离零方向），财务常用
print(value.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))    # 2.35
# ROUND_HALF_EVEN：银行家舍入（四舍六入五成双），默认模式
print(value.quantize(Decimal('0.01'), rounding=ROUND_HALF_EVEN))  # 2.34
# ROUND_DOWN：直接向零截断，不进位，常用于优惠或利息下取整
print(value.quantize(Decimal('0.01'), rounding=ROUND_DOWN))       # 2.34
```

`quantize(Decimal('0.01'))` 的模板决定了输出的小数位数，保留四位小数就传 `Decimal('0.0001')`。

### 2.4 局部精度与舍入：`localcontext()`

全局 `getcontext()` 会影响当前线程的后续所有计算，容易造成隐蔽副作用；临时修改精度或舍入规则应始终使用 `localcontext()`：

```python
from decimal import Decimal, ROUND_HALF_UP, localcontext

# 在 with 块内临时将有效数字精度提高到 10 位，退出后自动恢复
with localcontext() as ctx:
    ctx.prec = 10
    ctx.rounding = ROUND_HALF_UP
    rate = Decimal('1') / Decimal('7')
    print(rate)  # 0.1428571429

# 离开 with 块后恢复默认的 28 位精度
print(Decimal('1') / Decimal('7'))
```

`ctx.prec`控制的是**有效数字总位数**(不是小数位数),且只在运算时生效，不会截断已构造好的`Decimal`对象。

### 2.5 去除尾随零与避免科学计数法

`Decimal` 会保留有效尾随零；展示给用户时可按需格式化：

```python
from decimal import Decimal

d = Decimal('12.5000')
# normalize 会去掉小数部分多余的尾随零，但整十数可能转为科学计数法
print(d.normalize())  # 12.5
# 使用 f-string 的 :f 格式可稳定输出普通十进制形式
print(f'{Decimal("100").normalize():f}')  # 100
```

## 3. 高频应用场景

### 3.1 订单金额汇总与含税价计算

商品明细累加后再统一做舍入，避免每条提前舍入造成累积偏差：

```python
from decimal import Decimal, ROUND_HALF_UP

items = [
    (Decimal('19.99'), 2),
    (Decimal('5.50'), 3),
]
# sum 的起始值显式传 Decimal('0')，避免空列表返回 int 0
subtotal = sum((price * qty for price, qty in items), Decimal('0'))
tax_rate = Decimal('0.06')
# 仅在最终出账金额处用 quantize 保留两位小数
total = (subtotal * (Decimal('1') + tax_rate)).quantize(
    Decimal('0.01'), rounding=ROUND_HALF_UP
)
print(f'小计: {subtotal}, 含税总计: {total}')
```

### 3.2 与 `json` 配合无损解析金额

默认的 `json.loads()` 会把 JSON 数字解析成 `float`，通过 `parse_float=Decimal` 可在反序列化阶段直接保真：

```python
from decimal import Decimal
import json

payload = '{"order_id": "A1001", "amount": 19.99, "discount": 0.15}'
# parse_float 指定将 JSON 浮点数直接构造成 Decimal，绕过 float 精度损失
order = json.loads(payload, parse_float=Decimal)
payable = order['amount'] - order['discount']
print(payable, type(payable).__name__)  # 19.84 Decimal

# 序列化回 JSON 时，通常转为字符串以防前端 JS Number 丢精度
print(json.dumps({'payable': str(payable)}))
```

### 3.3 均摊费用并处理分摊尾差

把总金额均摊给多人时，先向下取整到分，再把剩余的尾差补给最后一份，确保总和严格相等：

```python
from decimal import Decimal, ROUND_DOWN

total = Decimal('100.00')
parts = 3
# 每份先向零截断到分，避免总和超过原金额
each = (total / parts).quantize(Decimal('0.01'), rounding=ROUND_DOWN)
shares = [each] * (parts - 1)
# 最后一份承担剩余尾差，保证 sum(shares) == total
shares.append(total - sum(shares, Decimal('0')))
print(shares)  # [Decimal('33.33'), Decimal('33.33'), Decimal('33.34')]
```

## 4. 高频属性与函数

[width(26,26,48)]

| API                         | 用途                  | 返回值与常见坑                                                       |
| :-------------------------- | :-------------------- | :------------------------------------------------------------------- |
| `Decimal(str \| int)`       | 构造十进制数          | 切勿传 `float`；支持 `'NaN'`、`'Infinity'`                           |
| `d.quantize(exp, rounding)` | 定点舍入              | `exp` 为目标精度模板如 `Decimal('0.01')`；位数超上下文 `prec` 会报错 |
| `ROUND_HALF_UP`             | 四舍五入              | 逢 5 远离零进位；国内商业与财务最常用                                |
| `ROUND_HALF_EVEN`           | 银行家舍入            | `decimal` 默认模式；逢 5 趋向最近偶数                                |
| `ROUND_DOWN` / `ROUND_UP`   | 向零截断 / 远离零进位 | 负数时与 `ROUND_FLOOR` / `ROUND_CEILING` 方向不同                    |
| `localcontext()`            | 局部上下文管理器      | 仅在 `with` 块内生效，避免污染全局精度配置                           |
| `getcontext()`              | 获取当前线程上下文    | 修改全局 `prec` 会影响同线程其他模块，慎用                           |
| `d.normalize()`             | 去除多余尾随零        | 整百整千可能返回科学计数法 `1E+2`，展示时配合 `:f`                   |
| `Decimal.from_float(f)`     | 从浮点显式转换        | 保留 `float` 的真实二进制值，仅用于调试或兼容旧数据                  |

## 5. 总结

- 只要涉及金额、费率、精确对账，从源头就用字符串构造 `Decimal`，严禁先经过 `float` 再转换。
- 明确业务要求的舍入规则：商业结算通常显式传入 `ROUND_HALF_UP`，不要依赖默认模式。
- 需要调整精度时用 `localcontext()` 局部修改，不要随意改动全局 `getcontext()`。
- 与 JSON 或数据库交互时，解析用 `parse_float=Decimal`，传输金额优先使用字符串或最小货币单位（如整数“分”）。

> [!TIP] 选型建议
> 金融计费与精确小数运算用 `decimal.Decimal`；简单整数币种记账也可用整数“分”；物理测量、统计分析与大规模数值运算用 `float` 或 NumPy。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `Decimal(0.1)` 不等于 `Decimal('0.1')`？

Python 在调用 `Decimal(0.1)` 之前，字面量 `0.1` 已经先被解析成了二进制 `float`，其真实值略大于 `0.1`。`Decimal` 如实记录了这个二进制误差，因此两者并不相等：

```python
from decimal import Decimal

# float 0.1 本身就有误差，Decimal(0.1) 只是精确展示了这个误差
print(Decimal(0.1) == Decimal('0.1'))  # False
# 正确做法：始终传入字符串，或对已有数字先用 str() 显式确认
print(Decimal('0.1') == Decimal('0.10'))  # True
```

### 6.2 银行家舍入（`ROUND_HALF_EVEN`）和传统四舍五入（`ROUND_HALF_UP`）有什么区别？

`decimal` 默认采用银行家舍入（四舍六入五成双）：当舍去部分恰好等于 5 时，会向最近的**偶数**靠拢，用于在大量统计中消除向上进位的系统性偏差；而商业结算通常要求逢 5 必进，需要显式指定 `ROUND_HALF_UP`：

```python
from decimal import Decimal, ROUND_HALF_EVEN, ROUND_HALF_UP

for text in ('2.345', '2.355'):
    d = Decimal(text)
    # 2.345 银行家舍入到 2.34（4 是偶数），2.355 舍入到 2.36（6 是偶数）
    even = d.quantize(Decimal('0.01'), rounding=ROUND_HALF_EVEN)
    up = d.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    print(f'{text} -> EVEN: {even}, HALF_UP: {up}')
```

### 6.3 什么时候不该用 `Decimal`？

- **高频科学计算与机器学习**：`Decimal` 运算开销比原生 `float` 高一个数量级，且不支持硬件向量化，应使用 `float` 或 NumPy。
- **本身就带测量误差的物理量**：温度、经纬度、传感器读数天然存在误差，用 `float` 配合 `math.isclose()` 更合适。
- **只需整数最小单位的场景**：如果系统全链路都以“分”为单位做整数加减，直接用 Python `int` 更简单且零舍入歧义。
