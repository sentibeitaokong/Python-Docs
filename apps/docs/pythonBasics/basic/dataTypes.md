---
outline: [2, 3]
---

# 数据类型 (Data Types)

Python 的每个值都是对象，都有自己的类型；类型决定了它能做什么、能不能被修改、能不能当字典键。

> [!TIP] 相关阅读
> 变量如何绑定对象见 [语法与变量](/pythonBasics/basic/syntaxAndVariables)；字符串的细节见 [字符串](/pythonBasics/basic/strings)；容器用法见 [列表](/pythonBasics/dataStructures/list) 和 [字典](/pythonBasics/dataStructures/dict)。

## 1. 内置类型全景

### 1.1 基础数据类型

[width(16,11,23,9,41)]

| 类型       | 类别   | 示例              | 可变 | 说明                                   |
| :--------- | :----- | :---------------- | :--- | :------------------------------------- |
| `NoneType` | 单例   | `None`            | 否   | 表示“**没有值**”，全程序只有一个实例。 |
| `bool`     | 数值   | `True`、`False`   | 否   | `int` 的子类，`True == 1`。            |
| `int`      | 数值   | `42`、`-7`        | 否   | 任意精度整数，不会溢出。               |
| `float`    | 数值   | `3.14`、`1e-3`    | 否   | IEEE 754 双精度浮点，有精度误差。      |
| `complex`  | 数值   | `3+4j`            | 否   | 复数，工程计算之外的场景很少用。       |
| `str`      | 文本   | `'你好'`          | 否   | Unicode 字符序列。                     |
| `bytes`    | 二进制 | `b'\xe4\xbd\xa0'` | 否   | 0–255 的字节序列。                     |

### 1.2 复杂数据类型

[width(18,13,18,13,38)]

| 类型        | 类别     | 示例                | 可变 | 说明                                   |
| :---------- | :------- | :------------------ | :--- | :------------------------------------- |
| `bytearray` | 二进制   | `bytearray(b'ab')`  | 是   | 可原地修改的字节序列。                 |
| `list`      | 序列容器 | `[1, 'a']`          | 是   | 有序、可重复、按下标访问。             |
| `tuple`     | 序列容器 | `(1, 2)`            | 否   | 有序、可重复，元素可哈希时自身可哈希。 |
| `dict`      | 映射容器 | `{'a': 1}`          | 是   | 键值映射，键必须可哈希。               |
| `set`       | 集合容器 | `{1, 2}`            | 是   | 无序、去重，元素必须可哈希。           |
| `frozenset` | 集合容器 | `frozenset({1, 2})` | 否   | 不可变集合，可哈希，能当字典键。       |

## 2. 基础数据类型

### 2.1 数值类型

#### 2.1.1 整数与布尔

`int` 是任意精度的：内存允许就能一直算，不存在 C 语言那种 32/64 位溢出。

```python
big = 2 ** 200
print(big)  # 1606938044258990275541962092341162602522202993782792835301376
print(10 ** 1000 % 97)  # 大整数取模也正常

# bool 是 int 的子类，可以参与算术
print(True + True)  # 2
print(isinstance(True, int))  # True
```

#### 2.1.2 浮点数与精度

`float` 是 IEEE 754 双精度（64 位），有效数字约 15–17 位。十进制小数多数无法用二进制精确表示，于是出现“**看起来算错**”的结果。

```python
print(0.1 + 0.2)          # 0.30000000000000004
print(0.1 + 0.2 == 0.3)  # False

import math

print(math.isclose(0.1 + 0.2, 0.3))  # True，推荐用容差比较
print(round(2.675, 2))  # 2.67，底层表示并非 2.675
```

比较浮点数用 `math.isclose()`（或 `pytest.approx`），不要写 `==`。需要十进制精确计算时用 `Decimal`；需要精确分数时用 `Fraction`。

```python
from decimal import Decimal
from fractions import Fraction

print(Decimal('0.1') + Decimal('0.2') == Decimal('0.3'))  # True
print(Fraction(1, 3) + Fraction(1, 6))  # 1/2

# Decimal 默认 28 位有效数字，可按需调整
print(Decimal(1) / Decimal(3))  # 0.3333333333333333333333333333
```

浮点还有两个特殊值：`float('inf')` 和 `float('nan')`。`nan` 不等于任何值，包括它自己，判断要用 `math.isnan()`。

```python
import math

inf = float('inf')  # 正无穷
nan = float('nan')  # 非数字，与任何值比较（包括自身）都为 False
print(inf > 10 ** 100)  # True
print(nan == nan)       # False
print(math.isnan(nan))  # True
```

#### 2.1.3 字面量与进制

```python
print(0b1010, 0o17, 0xFF)  # 10 15 255
print(1_000_000)           # 1000000，下划线只为可读
print(1.5e-3)              # 0.0015
print(1_000.5)             # 1000.5，整数和小数部分都能加下划线

# print(010)  # SyntaxError：Python 3 不允许前导零表示八进制
```

#### 2.1.4 数值类型怎么选

[width(16,22,24,38)]

| 类型       | 典型用途                     | 精度与范围                           | 注意                                               |
| :--------- | :--------------------------- | :----------------------------------- | :------------------------------------------------- |
| `int`      | 计数、索引、ID、任意精度计算 | 任意精度，不会溢出                   | 大整数转 `float` 可能丢精度或触发 `OverflowError`  |
| `float`    | 科学计算、统计、近似值       | IEEE 754 双精度，约 15–17 位有效数字 | 不要用 `==` 比较，金额等场景不要用                 |
| `Decimal`  | 金额、账单、需要十进制的业务 | 十进制浮点，精度可配置（默认 28 位） | 从字符串构造 `Decimal('0.1')`，别写 `Decimal(0.1)` |
| `Fraction` | 比例、精确分数运算           | 有理数，分子分母都是 `int`           | 自动约分；转成 `float` 会丢精度                    |
| `complex`  | 信号处理、数学变换           | 两个 `float`（实部 + 虚部）          | 日常业务几乎用不到                                 |

> [!TIP] 选型顺序
> 能整数就整数；需要小数默认 `float`；涉及金额、可审计的十进制用 `Decimal`；需要精确比例用 `Fraction`；批量数值计算用 NumPy 的向量化类型，而不是逐个 `float`。

### 2.2 文本与字节

#### 2.2.1 编码与解码

`str` 是 Unicode 码点序列，`bytes` 是 0–255 的原始字节序列。两者不能直接拼接，必须显式编码或解码。

```python
text = '你好'
raw = text.encode('utf-8')   # b'\xe4\xbd\xa0\xe5\xa5\xbd'
print(len(text), len(raw))   # 2 6，一个汉字 3 字节
print(raw.decode('utf-8'))   # 你好

# 用错编码会抛 UnicodeDecodeError
try:
    raw.decode('ascii')
except UnicodeDecodeError as e:
    print(type(e).__name__)  # UnicodeDecodeError

print(raw.decode('ascii', errors='replace'))  # 乱码替换，不抛异常
```

`bytes` 字面量只能写 ASCII，非 ASCII 字符必须用转义或 `encode()`。文件读写时，文本模式返回 `str`，二进制模式（`'rb'`）返回 `bytes`，选错模式是最常见的编码问题来源。

#### 2.2.2 十六进制互转与文件头魔数校验：`.hex()` 与 `fromhex()`

排查二进制协议、校验哈希字节或判断用户上传文件的**真实格式**（防止把可执行文件改后缀伪装成 `.pdf` / `.png` 上传到知识库）时，常在 `bytes` 与十六进制字符串之间互转，并用 `startswith` 比对文件头魔数：

```python
# fromhex 支持空格分隔的十六进制文本，直观构造 PNG 标准 8 字节文件头魔数
PNG_MAGIC = bytes.fromhex('89 50 4E 47 0D 0A 1A 0A')

uploaded_head = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR'
# 直接按前缀字节判断文件真实类型，比只信文件名后缀 .png 可靠得多
print(uploaded_head.startswith(PNG_MAGIC))  # True
# .hex() 把原始字节转成可读十六进制串，支持传入分隔符便于日志阅读
print(PNG_MAGIC[:4].hex(':'))               # 89:50:4e:47
```

### 2.3 空值类型：`None` 的语义

`None` 是 `NoneType` 的唯一实例，表示“**没有值**”。它不等于 `0`、`''`、`False`，也不等于任何其他假值。

```python
print(type(None))       # <class 'NoneType'>
print(None == 0)        # False
print(None == False)    # False
print(bool(None))       # False
```

判断 `None` 永远用 `is` / `is not`：

```python
value = None
print(value is None)    # 推荐
print(value == None)    # 能跑，但可能被自定义 __eq__ 干扰
```

典型用法是**默认值 + 哨兵**：函数默认参数写 `None`，函数体内再换成真正的默认值，避免可变默认参数被共享；如果 `None` 本身是合法输入，就用一个独立对象当哨兵。

```python
def connect(host, timeout=None):
    if timeout is None:
        timeout = 30.0
    return host, timeout


_MISSING = object()


def set_value(value=_MISSING):
    if value is _MISSING:
        print('没传参数')
    else:
        print(f'收到 {value!r}')
```

## 3. 复杂数据类型

### 3.1 可变、不可变与可哈希

可变对象能原地修改，所有指向它的名字都会看到变化;不可变对象一旦创建就不能改,所谓**修改**都是新建对象。

[width(11,89)]

| 分类   | 类型                                                                            |
| :----- | :------------------------------------------------------------------------------ |
| 不可变 | `None`、`bool`、`int`、`float`、`complex`、`str`、`bytes`、`tuple`、`frozenset` |
| 可变   | `list`、`dict`、`set`、`bytearray`、大多数自定义类实例                          |

**可哈希**意味着对象有一个在生命周期内不变的哈希值，并且相等对象哈希值相同。不可变类型通常可哈希；`tuple` 只有在所有元素都可哈希时才可哈希。

```python
print(hash((1, 2)))       # 正常
print(hash(frozenset({1, 2})))  # 正常

try:
    hash((1, [2]))
except TypeError as e:
    print(e)  # unhashable type: 'list'
```

`list` 不能当 `dict` 的键或 `set` 的元素，因为它的内容会变，哈希值随之改变，字典就找不到原来的位置了。需要把一组值当键时，转成 `tuple`；需要把集合当键时，转成 `frozenset`。

```python
# 错误：TypeError: unhashable type: 'list'
# d = {[1, 2]: 'value'}

d = {(1, 2): 'value'}  # 正确：元组不可变且元素可哈希
print(d[(1, 2)])       # value
```

> [!NOTE]
> 自定义类默认按对象身份哈希，可以直接当键。一旦你定义了 `__eq__` 却没定义 `__hash__`，Python 会把该类设为不可哈希。需要两者兼得时，两个方法一起实现。

### 3.2 二进制缓冲与零拷贝视图：`bytes`、`bytearray` 与 `memoryview`

处理语音流（TTS/ASR PCM 音频块）、图片切片或 WebSocket 二进制分包时，标准内置的三种二进制对象分工明确：

[width(18,9,11,29,33)]

| 类型         | 可变 | 可哈希 | 切片 `obj[a:b]` 是否拷贝 | 典型工程定位                                       |
| :----------- | :--- | :----- | :----------------------- | :------------------------------------------------- |
| `bytes`      | 否   | 是     | **是**（分配新字节对象） | 只读传输载荷、字典键、签名摘要、`b''.join` 结果。  |
| `bytearray`  | 是   | 否     | **是**（分配新缓冲区）   | 动态追加字节流、按索引原地改写协议头字节。         |
| `memoryview` | 视源 | 否     | **否（零拷贝内存窗口）** | 大缓冲区切片解析包头/载荷、向底层 I/O 零拷贝读写。 |

在循环里接收分片时，避免反复写 `buf += chunk` 产生多次内存拷贝，推荐以下两种工程模式：

- **收集后一次拼接**：只追加不原地修改时，把收到的 `bytes` 分片先存入列表，最后用 `b''.join(chunks)` 先统计总长度再一次性分配连续内存：

```python
chunks: list[bytes] = []
# 模拟分三次接收网络或音频二进制分片，列表 append 只存对象引用、不拷贝字节
for part in (b'HTTP/1.1 ', b'200 ', b'OK'):
    chunks.append(part)

# b''.join 先统计所有分片总字节数，一次性分配连续内存完成拼接
payload = b''.join(chunks)
print(payload)  # b'HTTP/1.1 200 OK'
```

- **原地可变缓冲 + 零拷贝切片视图**：需要边收边改写字节或高频切片拆包时，用 `bytearray` 配合 **`memoryview`**（对可变 `bytearray` 建立的视图甚至支持原地切片覆写，全程不分配临时副本）：

```python
# bytearray 可原地追加与修改单个字节（单下标元素取值为 0~255 的整数）
buf = bytearray(b'HTTP')
buf.extend(b'/1.1 200 OK')
buf[0] = ord('h')               # 原地改首字节，不分配新缓冲区

# 普通切片 buf[9:15] 会复制新字节；memoryview 切片只建立零拷贝窗口
with memoryview(buf) as view:
    status_slice = view[9:15]   # 不拷贝内存，直接映射原 buf 的第 9~15 字节
    print(status_slice.tobytes())  # b'200 OK'
    # 通过可写视图直接原地修改底层 bytearray 的区间字节（长度须一致）
    view[9:12] = b'201'

print(bytes(buf))               # b'hTTP/1.1 201 OK'
```

> [!WARNING] `memoryview` 锁定大小限制
> 当某个 `bytearray` 仍被未释放的 `memoryview` 引用时，**不能对 `bytearray` 做 `append` / `extend` 等改变长度的操作**（会抛 `BufferError: Existing exports of data: object cannot be re-sized`），以防底层内存重分配导致视图悬空。用 `with memoryview(buf) as view:` 或显式 `view.release()` 即可及时解除锁定。

## 4. 类型通用机制

### 4.1 真值测试与类型判断

#### 4.1.1 真值测试

`if`、`while`、`and`、`or`、`not` 都会把值转成布尔。**假值**只有下面这些，其余一律为真，包括 `'False'`、`[0]`、`-1` 和 `float('nan')`。

[width(51,49)]

| 假值                                          | 说明                     |
| :-------------------------------------------- | :----------------------- |
| `None`、`False`                               | 单例与布尔假。           |
| `0`、`0.0`、`0j`、`Decimal(0)`、`Fraction(0)` | 各种数值零。             |
| `''`、`b''`、`[]`、`()`、`{}`、`set()`        | 空序列、空映射、空集合。 |
| `range(0)`                                    | 空范围。                 |

```python
print(bool(''), bool('0'), bool([]), bool([0]))  # False True False True
print(bool(float('nan')))  # True

value = 0
if value:  # 0 是假值，这里不会进入
    print('有值')

if value is not None:  # 0 是合法值时，用 is not None 判断“有没有给”
    print('不是 None')
```

自定义对象可以实现 `__bool__`（返回布尔）或 `__len__`（返回 0 即假）来控制真值：

```python
class Flag:
    def __init__(self, value):
        self.value = value

    def __bool__(self):
        return self.value


class Box:
    def __init__(self, items):
        self.items = items

    def __len__(self):
        return len(self.items)


print(bool(Flag(False)))  # False
print(bool(Box([])))      # False，__len__ 返回 0
print(bool(Box([1])))     # True


class Both:
    def __bool__(self):
        return True

    def __len__(self):
        return 0


print(bool(Both()))  # True，__bool__ 优先于 __len__
```

#### 4.1.2 类型判断

[width(36,26,38)]

| 写法                          | 含义                  | 建议                           |
| :---------------------------- | :-------------------- | :----------------------------- |
| `type(x) is int`              | 类型**恰好**是 `int`  | 少数需要排除子类的场景。       |
| `isinstance(x, int)`          | 是 `int` 或其子类实例 | 默认选它，兼容继承与鸭子类型。 |
| `isinstance(x, (int, float))` | 命中元组中任一类型    | 接受多种输入时使用。           |

```python
print(type(True) is int)        # False，bool 是子类但不是 int 本身
print(isinstance(True, int))    # True
print(isinstance(3, (int, float)))  # True
```

### 4.2 类型转换

内置类型同时也是转换函数。转换失败通常抛`ValueError`(内容不合法)或 `TypeError`(类型根本不支持)。

```python
print(int('42'))        # 42
print(int('0x1f', 16))  # 31，指定进制
print(int(3.9), int(-3.9))  # 3 -3，向零截断
print(float('3.14'))    # 3.14
print(float('inf'))     # inf
print(str(3.0))         # 3.0，转成字符串
print(bool('False'))    # True，非空字符串都是真
```

容器之间也能转换：

```python
print(list('abc'))          # ['a', 'b', 'c']
print(tuple([1, 2]))        # (1, 2)
print(set('hello'))         # {'h', 'e', 'l', 'o'}，去重且无序
print(dict([('a', 1), ('b', 2)]))  # {'a': 1, 'b': 2}
```

常见失败情况：

```py
# int() 只接受整数形式的字符串，不接受小数串或 None
int('3.9')    # ValueError: invalid literal for int() with base 10: '3.9'
int(None)     # TypeError: int() argument must be a string...
float(10 ** 400)  # OverflowError: int too large to convert to float
```

要解析小数形式的字符串，先 `float('3.9')` 再按需 `int()`；要处理用户输入，始终假定它可能不合法，捕获 `ValueError` 而不是让程序崩掉。

## 5. 常见问题 (FAQ) 与 避坑指南

### 5.1 为什么 `0.1 + 0.2 != 0.3`？

`float` 是 IEEE 754 双精度二进制浮点数，`0.1`、`0.2` 都无法精确表示，相加后有微小误差。比较用 `math.isclose(a, b)`；涉及金额等精确十进制运算用 `decimal.Decimal`，需要分数时用 `fractions.Fraction`。

```python
import math

print(0.1 + 0.2 == 0.3)              # False
print(math.isclose(0.1 + 0.2, 0.3))  # True
```

### 5.2 为什么 `1 == True` 成立，`1 is True` 却不成立？

`bool` 是 `int` 的子类，`True` 的值就是 1，所以 `==` 成立；但 `True` 和 `1` 是两个不同的对象，`is` 比较身份自然为假。反过来，用 `True`/`False` 做字典键或成员判断时，注意它会和 1/0 混在一起。

```python
print(1 == True)  # True，bool 是 int 的子类
print(1 is True)  # False，两个不同的对象
print({1: 'int', True: 'bool'})  # {1: 'bool'}，同一个键
```

### 5.3 什么时候该用 `bytes` 而不是 `str`？

`bytes` 表示原始字节序列，适合文件、网络、图片、加密等二进制边界；`str` 表示 Unicode 文本。两者不会隐式转换，读入字节后要按已知编码 `decode()`，写出前 `encode()`，编码错误要在边界显式处理。

```python
text = '你好'
raw = text.encode('utf-8')
print(raw)                  # b'\xe4\xbd\xa0\xe5\xa5\xbd'
print(raw.decode('utf-8'))  # 你好
```

### 5.4 为什么列表不能当字典键，元组却可以？

字典键必须可哈希，而可哈希要求对象在整个生命周期内哈希值不变。列表可变，不能哈希；元组本身不可变，只要所有元素都可哈希，就可以做键。

```python
d = {(1, 2): 'ok'}
print(d[(1, 2)])  # ok

# d = {[1, 2]: 'bad'}  # TypeError: unhashable type: 'list'
```

### 5.5 `if value:` 和 `if value is not None:` 怎么选？

`0`、`""`、`[]` 都是合法值时，必须用 `is not None`；只有“**空/零就等同于没有**”的语义时才用真值测试。

```python
value = 0
print(value is not None)  # True，0 是合法值
print(bool(value))        # False
```
