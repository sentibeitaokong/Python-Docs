---
outline: [2, 3]
---

# 数学函数 (math)

`math` 提供基于 C 标准库的实数运算：取整、开方、对数、三角函数、组合计数和浮点比较。它只处理 `float` 和整数，不引入第三方依赖。

> [!TIP] 相关阅读
> 整数除法和运算符优先级见 [运算符与控制流](/pythonBasics/basic/operatorsAndControlFlow)；`int`、`float` 的表示范围见 [数据类型](/pythonBasics/basic/dataTypes)；需要随机抽样时见 [随机数](/pythonBasics/standardLibrary/random)。

## 1. 模块概览

日常代码里的 `//`、`%`、`**` 已经覆盖了大部分整数运算；一旦涉及开方、对数、三角函数、组合数和浮点误差判断，手写实现既慢又容易错。`math` 把这些函数直接映射到底层数学库，并统一了返回值类型和异常行为。

[width(15,51,34)]

| 类别       | 代表 API                                          | 说明                         |
| :--------- | :------------------------------------------------ | :--------------------------- |
| 取整       | `floor`、`ceil`、`trunc`                          | 返回 `int`，负数方向不同     |
| 幂与根     | `sqrt`、`isqrt`、`pow`                            | 实数开方；整数开方用 `isqrt` |
| 浮点比较   | `isclose`、`fsum`、`isnan`                        | 处理误差、累加精度和特殊值   |
| 数论与组合 | `gcd`、`lcm`、`factorial`、`comb`、`perm`、`prod` | 整数运算，结果精确           |
| 对数与三角 | `log`、`log2`、`log10`、`sin`、`cos`、`hypot`     | 参数用弧度，不是角度         |

它的定位是“**标量数学工具箱**”。金额计算不要用它，改用 `decimal.Decimal`；数组和矩阵运算不要逐元素调用 `math`，改用 NumPy；需要复数时用 `cmath`，`math.sqrt(-1)` 会直接抛 `ValueError`。整数能精确算的就用 `//`、`divmod`，不要绕成浮点。

## 2. 基础使用

函数都挂在模块下，先 `import math`。下面按“取整、幂根、浮点、数论”四组递进。

**取整方向。** `floor` 向负无穷取整，`ceil` 向正无穷取整，`trunc` 向零取整；三者都返回 `int`：

```python
import math
for x in (2.7, -2.7):
    print(x, math.floor(x), math.ceil(x), math.trunc(x))
```

`int()` 与 `trunc()` 对正数一致，但 `int()` 是类型转换，遇到字符串会走另一套解析规则；处理数值取整时优先用 `math` 的函数，意图更明确。

**幂、根与距离。** `sqrt` 返回 `float`，`isqrt` 返回向下取整的整数平方根；`hypot` 计算欧氏范数，`dist` 计算两点距离：

```python
import math
print(math.sqrt(2))               # 1.4142135623730951
print(math.pow(2, 10))            # 1024.0
print(math.isqrt(17))             # 4
print(math.hypot(3, 4))           # 5.0
```

`math.pow` 总是返回 `float`，而内置 `**` 在整数指数下可保持整数精度；`hypot` 和 `dist` 内部做了溢出保护，比手写 `sqrt(x*x + y*y)` 更稳。

**浮点误差与精确累加。** `0.1 + 0.2` 在二进制浮点里不等于 `0.3`，判断相等要用 `isclose`；大量小数求和时 `fsum` 会补偿误差：

```python
import math
print(0.1 + 0.2 == 0.3)              # False
print(math.isclose(0.1 + 0.2, 0.3))  # True
print(sum([0.1] * 10))               # 0.9999999999999999
print(math.fsum([0.1] * 10))         # 1.0
```

`isclose` 默认 `rel_tol=1e-9`，可同时设 `abs_tol`；它判断的是“足够接近”，不是“精确相等”，不能拿来做金额对账。

**数论、组合与对数。** 这些函数接收整数（`log` 接收正实数），返回精确整数或浮点：

```python
import math
print(math.gcd(12, 18), math.lcm(4, 6))                      # 6 12
print(math.factorial(5), math.comb(5, 2), math.perm(5, 2), math.log2(8))  # 120 10 20 3.0
```

`comb(n, k)` 是不重复组合，`perm(n, k)` 是排列；`prod` 的 `start` 默认为 `1`，空序列返回 `start`。`factorial` 只接受非负整数，传 `5.0` 会抛 `TypeError`。

## 3. 高频应用场景

**场景一：分页数向上取整。** 总条数除以每页条数，有余数就要多一页：

```python
import math
total, per_page = 103, 10
pages = math.ceil(total / per_page)
print(pages)  # 11
# 纯整数写法，避免浮点误差：-(-total // per_page)
```

取舍：数据量可能超过 `2**53` 时，浮点除法会丢精度，改用纯整数写法。

**场景二：几何距离与向量长度。** 二维、三维点之间的距离用 `dist`，任意维向量长度用 `hypot`：

```python
import math
a, b = (0.0, 0.0, 0.0), (3.0, 4.0, 12.0)
print(math.dist(a, b))        # 13.0
print(math.hypot(3, 4, 12))   # 13.0
```

取舍：只做一次距离计算时 `math` 足够；批量坐标运算用 NumPy，避免 Python 层循环。

**场景三：带容差的测量值比较。** 传感器、统计结果通常只需在误差范围内相等，用相对容差加绝对容差：

```python
import math
measured, expected = 10.000000001, 10.0
print(math.isclose(measured, expected, rel_tol=1e-9, abs_tol=1e-12))
print(math.isclose(0.0, 1e-13, abs_tol=1e-12))  # True
```

取舍：`isclose` 适合物理量和统计量；金额、库存等精确值应使用 `Decimal` 或整数分。

## 4. 高频属性与函数

[width(37,18,45)]

| API                                          | 用途                   | 要点与常见坑                                           |
| :------------------------------------------- | :--------------------- | :----------------------------------------------------- |
| `ceil / floor / trunc`                       | 三种取整方向           | 都返回 `int`；负数时 `floor` 更小、`trunc` 向零        |
| `sqrt(x)` / `isqrt(n)`                       | 平方根                 | `sqrt` 返回 `float` 且负数报错；`isqrt` 仅接受非负整数 |
| `pow(x, y)`                                  | 幂运算                 | 总返回 `float`；整数精确幂用内置 `**`                  |
| `isclose(a, b, rel_tol=1e-9, abs_tol=0.0)`   | 浮点近似相等           | 容差要按量纲设置；不适用于精确金额                     |
| `fsum(iterable)`                             | 高精度浮点求和         | 返回 `float`，比 `sum` 少累积误差；仍不是无限精度      |
| `prod(iterable, start=1)`                    | 连乘                   | 空序列返回 `start`；大整数乘积增长很快                 |
| `gcd(*integers)` / `lcm(*integers)`          | 最大公约数、最小公倍数 | 支持多个参数；`lcm` 在 3.9 加入                        |
| `factorial(n)` / `comb(n, k)` / `perm(n, k)` | 阶乘、组合、排列       | 只接受非负整数；`k > n` 时 `comb`/`perm` 返回 0        |
| `log(x, base)` / `log2` / `log10`            | 对数                   | 参数必须为正；`log(x, base)` 有额外除法误差            |
| `sin / cos / tan`                            | 三角函数               | 参数是弧度，角度先 `math.radians()`                    |
| `dist(p, q)` / `hypot(*coords)`              | 点距、范数             | 支持多维；`dist` 的两点维度必须一致                    |
| `pi / e / inf / nan`                         | 常用常量               | `nan != nan`；用 `math.isnan` 判断                     |

## 5. 总结

- 取整先确认方向：`floor` 向负无穷、`ceil` 向正无穷、`trunc` 向零。
- 浮点相等用 `isclose`，累加用 `fsum`，金额用 `Decimal`；整数开方用 `isqrt`、整数幂用 `**`。
- 组合计数、`gcd`/`lcm` 返回精确整数，适合直接用于业务规则。
- `math` 面向标量；数组运算交给 NumPy，复数交给 `cmath`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么 `0.1 + 0.2 != 0.3`？

`float` 用二进制表示十进制小数，`0.1`、`0.2`、`0.3` 都无法精确存储，相加后留下极小误差。判断相等用 `isclose`，金额用 `Decimal`：

```python
import math

print(0.1 + 0.2)                     # 0.30000000000000004
print(0.1 + 0.2 == 0.3)              # False
print(math.isclose(0.1 + 0.2, 0.3))  # True
```

### 6.2 `floor(-2.7)` 为什么是 `-3`，和 `int()` 不一样？

`floor` 朝负无穷方向取整，`int()` 和 `trunc()` 朝零方向截断。负数场景要明确业务语义：库存下限用 `floor`，单纯去掉小数用 `trunc`：

```python
import math

print(math.floor(-2.7))   # -3
print(math.ceil(-2.7))    # -2
print(math.trunc(-2.7))   # -2
print(int(-2.7))          # -2
```

### 6.3 为什么 `math.sqrt(-1)` 报错，而 `(-1) ** 0.5` 得到复数？

`math` 只处理实数，负数开方直接抛 `ValueError`；内置 `**` 在结果为复数时会进入复数域。需要复数就显式使用 `cmath`：

```python
import cmath
import math

try:
    math.sqrt(-1)
except ValueError as exc:
    print(exc)          # math domain error

print((-1) ** 0.5)      # (6.123233995736766e-17+1j)
print(cmath.sqrt(-1))   # 1j
```
