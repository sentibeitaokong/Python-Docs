---
outline: [2, 3]
---

# 字符串 (Strings)

字符串是 Python 里最常用的不可变序列：所有“**修改**”都会产生新对象，索引和切片按字符而不是字节工作。

> [!TIP] 相关阅读
> 字符串与字节的区别在 [数据类型](/pythonBasics/basic/dataTypes) 里有整体视角；索引与切片的通用规则见 [列表](/pythonBasics/dataStructures/list)；正则表达式相关模块见 [模块与包](/pythonBasics/basic/modulesAndPackages)；格式化输出常与 [异常处理](/pythonBasics/basic/exceptions) 一起出现在输入校验里。

## 1. 不可变性与字面量写法

字符串一旦创建就不能改：`s[0] = 'H'` 会抛 `TypeError`，所有方法都返回**新字符串**。这让字符串可以安全地共享、当字典键，也意味着循环里反复拼接要付出额外代价。

```python
s = 'hello'
# s[0] = 'H'  # TypeError: 'str' object does not support item assignment

t = s.upper()  # 新对象，s 本身不变
print(s, t)    # hello HELLO
```

单引号和双引号完全等价，选一种能少转义的即可；三引号保留换行，常用于多行文本和文档字符串。

```python
a = 'single'
b = "it's easier"       # 内容有单引号时用双引号
c = '''第一行
第二行'''
d = """也可用于 docstring"""

print(repr(c))  # '第一行\n第二行'
```

转义序列用反斜杠：`\n` 换行、`\t` 制表、`\\` 反斜杠、`\'` 单引号、`\u4f60` Unicode 码点。原始字符串在引号前加 `r`，反斜杠不再转义，写正则和 Windows 路径很方便；但它不能以奇数个反斜杠结尾。

```python
print('C:\\Users\\Ada')  # C:\Users\Ada
print(r'C:\Users\Ada')   # C:\Users\Ada，原始字符串
print(r'\d+')            # \d+，正则里常用

# 相邻的字面量会自动拼接，只能用于字面量，不能用于变量
message = 'hello ' 'world'
print(message)  # hello world
```

## 2. Unicode 与编码

Python 3 的 `str` 是 Unicode 码点序列，不是字节数组。`len('你好')` 是 2（两个字符），`len('你好'.encode('utf-8'))` 是 6（每个汉字 3 字节）。两者之间必须显式转换：

```python
text = '你好'
raw = text.encode('utf-8')    # b'\xe4\xbd\xa0\xe5\xa5\xbd'
print(len(text), len(raw))    # 2 6
print(raw.decode('utf-8'))    # 你好

print(ord('你'), chr(20320))  # 20320 你
```

编码和解码必须使用同一套编码。用错编码会抛 `UnicodeDecodeError`（解码）或 `UnicodeEncodeError`（编码）；处理不可控数据时可以指定 `errors='replace'` 或 `'ignore'`，但要知道这会丢信息。

```py
# 用不兼容的编码解码字节串会抛出 UnicodeDecodeError
try:
    raw.decode('ascii')
except UnicodeDecodeError as e:
    print(type(e).__name__)  # UnicodeDecodeError

print('café'.encode('ascii', errors='replace'))  # b'caf?'
print(b'abc'.decode('utf-8'))  # abc
```

读写文件时显式传 `encoding='utf-8'`，不要依赖操作系统的默认编码；处理带 BOM 的 Windows 文件可以用 `utf-8-sig`。`bytes` 字面量只能写 ASCII，非 ASCII 内容必须 `encode()` 或写转义。

## 3. 索引、切片与遍历

字符串是序列，支持下标、负下标、切片和成员判断：

```python
s = 'Python'
print(s[0], s[-1])   # P n
print(s[1:4])        # yth，左闭右开
print(s[:3], s[3:])  # Pyt hon
print(s[::2])        # Pto
print(s[::-1])       # nohtyP
print(len(s))        # 6
print('th' in s)     # True，子串判断
```

下标越界抛 `IndexError`，切片越界则自动截断，不会报错。遍历字符串得到的是单个字符：

```python
for i, ch in enumerate('abc', start=1):
    print(i, ch)  # 1 a / 2 b / 3 c
```

`in` 做的是子串查找，复杂度与文本长度相关；需要频繁判断大量候选词时，先把它们放进 `set` 再查。

## 4. 常用方法

[width(32,24,44)]

| 方法                                                  | 作用                              | 示例与结果                                 |
| :---------------------------------------------------- | :-------------------------------- | :----------------------------------------- |
| `strip()` / `lstrip()` / `rstrip()`                   | 去掉两端（或左/右）空白或指定字符 | `'  x  '.strip()` → `'x'`                  |
| `split(sep=None)`                                     | 按分隔符切分，默认按任意空白      | `'a,b'.split(',')` → `['a', 'b']`          |
| `rsplit(sep, maxsplit)`                               | 从右侧开始切分，限制次数          | `'a.b.c'.rsplit('.', 1)` → `['a.b', 'c']`  |
| `splitlines()`                                        | 按换行符切分                      | `'a\nb'.splitlines()` → `['a', 'b']`       |
| `join(iterable)`                                      | 用当前字符串连接可迭代对象        | `','.join(['a', 'b'])` → `'a,b'`           |
| `replace(old, new, count=-1)`                         | 替换子串，count 限制次数          | `'aaa'.replace('a', 'b', 2)` → `'bba'`     |
| `find(sub)` / `rfind(sub)`                            | 返回下标，找不到返回 `-1`         | `'abc'.find('z')` → `-1`                   |
| `index(sub)` / `rindex(sub)`                          | 返回下标，找不到抛 `ValueError`   | `'abc'.index('b')` → `1`                   |
| `startswith(prefix)` / `endswith(suffix)`             | 前后缀判断，可传元组              | `'a.py'.endswith(('.py', '.md'))` → `True` |
| `upper()` / `lower()`                                 | 转大写 / 小写                     | `'Ab'.lower()` → `'ab'`                    |
| `title()`                                             | 每个单词首字母大写                | `'hello world'.title()` → `'Hello World'`  |
| `casefold()`                                          | 更彻底的大小写折叠，适合比较      | `'Straße'.casefold()` → `'strasse'`        |
| `isalpha()` / `isdigit()` / `isalnum()` / `isspace()` | 字符类别判断                      | `'123'.isdigit()` → `True`                 |
| `count(sub)`                                          | 统计子串出现次数                  | `'banana'.count('an')` → `2`               |
| `center(w)` / `ljust(w)` / `rjust(w)`                 | 居中 / 左对齐 / 右对齐            | `'ab'.center(6, '-')` → `'--ab--'`         |
| `zfill(w)`                                            | 左侧补零到指定宽度                | `'42'.zfill(5)` → `'00042'`                |

```python
s = '  Hello, World  '
print(s.strip())                  # Hello, World
print('a,b,,c'.split(','))        # ['a', 'b', '', 'c']
print('a b  c'.split())           # ['a', 'b', 'c']，默认按任意空白且去空项
print(','.join(['a', 'b', 'c']))  # a,b,c
print('hello'.replace('l', 'L'))  # heLLo
print('file.txt'.removesuffix('.txt'))  # file，3.9+
```

`split()` 不传参数和传 `','` 行为不同：不传时连续空白算一个分隔符并丢弃空串；传入分隔符时，连续分隔符会产生空字符串。需要保留空字段就用显式分隔符。

> [!NOTE]
> `title()` 按单词边界转换，`"it's"` 会变成 `"It'S"`，并不适合做标题格式化。大小写不敏感的相等比较用 `casefold()`，不要只用 `lower()`。

## 5. `f-string` 格式化

### 5.1 表达式嵌入与格式说明符

`f-string` 在运行时求值，`{}` 里可以放表达式、方法调用、下标和条件表达式，后面接 `:格式说明符`：

```python
name = 'Ada'
score = 92.456

print(f'{name} 得了 {score:.2f} 分')  # Ada 得了 92.46 分
print(f'{name!r}')                    # 'Ada'，repr 形式
print(f'{name.upper():>8}')           #      ADA
print(f'{"yes" if score > 60 else "no"}')  # yes
```

格式说明符的常用部分：`[填充][对齐][符号][宽度][,][.精度][类型]`。对齐用 `<`（左）、`>`（右）、`^`（居中）、`=`（符号后填充），填充字符写在最前面。

```python
value = 42
print(f'{value:5d}|')      #    42|
print(f'{value:<5d}|')     # 42   |
print(f'{value:05d}')      # 00042
print(f'{value:+d}')       # +42
print(f'{1234567:,}')      # 1,234,567
print(f'{0.256:.1%}')      # 25.6%
print(f'{3.14159:.3f}')    # 3.142
print(f'{"hello":.3}')     # hel，字符串按精度截断
```

### 5.2 调试自省语法 `f'{expr=}'` 与转换标志

在表达式末尾加 `=` 是日常排障最高效的语法糖：它会**同时输出“表达式原文 + 求值结果”**（默认自动调用 `repr` 展示带引号形式，一眼看穿字符串首尾隐藏的空格或换行；若追加 `:格式说明符` 则切换为 `str` 格式化）。配合 `!r`（`repr()`）、`!s`（`str()`）、`!a`（`ascii()`）转换标志可精确控制展示形态：

```python
user_id = 42
raw_token = '  sk-demo\n'
cost = 0.156

# f'{变量=}' 默认带出 repr 形态，raw_token 里的空格与 \n 清晰可见
print(f'{user_id=}, {raw_token=}')   # user_id=42, raw_token='  sk-demo\n'
# 同时叠加等号两侧空格与数值精度说明符
print(f'{cost = :.2f}')              # cost = 0.16
# 任意运算表达式同样支持 = 自省
print(f'{len(raw_token.strip())=}')  # len(raw_token.strip())=7
```

### 5.3 动态宽度、日期格式化与花括号转义

宽度和精度可以嵌套变量，日期时间对象也能直接按 `strftime` 占位符格式化；需要输出字面量花括号时，把左右花括号各自双写（如 <code v-pre>{{role}}</code>）：

```python
from datetime import datetime

width, precision = 8, 3
print(f'{3.14159:{width}.{precision}f}')  #    3.142

dt = datetime(2026, 11, 27, 9, 5)
print(f'{dt:%Y-%m-%d %H:%M}')  # 2026-11-27 09:05

# 双写花括号转义为普通字符，常用于构造要求大模型输出 JSON 的 Prompt
role = 'assistant'
print(f'请按 {{"role": "{role}"}} 格式返回')  # 请按 {"role": "assistant"} 格式返回
```

### 5.4 `f-string` 语法解禁（PEP 701）

在 `Python 3.11` 及更早版本中，`f-string` 的 `{}` 内部既不能复用外层同种引号，也不能出现任何反斜杠 `\` 或 `#` 注释。`Python 3.12+`彻底解除了这三项历史限制：

```python
user = {'name': 'Ada', 'tags': ['python', 'ai']}

# 1. 允许在 {} 内直接复用与外层相同的引号
print(f'用户: {user['name']}')  # 用户: Ada

# 2. 允许在 {} 内使用含反斜杠的转义字符（如直接用 '\n'.join 拼多行列表）
print(f'标签:\n{'\n'.join(user['tags'])}')

# 3. 允许在多行 f-string 的 {} 表达式内部写 # 行内注释
summary = f"""统计: {
    len(user['tags'])  # 标签总数
} 项"""
print(summary)  # 统计: 2 项
```

## 6. 旧式格式化

`%` 格式化来自 C 风格，仍在日志和旧代码中大量存在：

```python
name, score = 'Ada', 92.5
print('%s 得了 %.1f 分' % (name, score))  # Ada 得了 92.5 分
print('%(name)s: %(score).1f' % {'name': name, 'score': score})
```

`str.format()` 用位置或名字占位，适合把格式串单独存放：

```py
print('{} 得了 {:.1f} 分'.format(name, score))       # Ada 得了 92.5 分
print('{n} 得了 {s:.1f} 分'.format(n=name, s=score))
print('{0!r}'.format(name))  # 'Ada'
```

## 7. 文本处理套路与性能

### 7.1 清洗与归一化

```python
raw = '  Hello,   WORLD!  '

cleaned = raw.strip()                 # 去两端空白
normalized = ' '.join(cleaned.split())  # 连续空白压成一个空格
print(normalized)                     # Hello, WORLD!

key = normalized.casefold()           # 比较用的归一化
print(key == 'hello, world!')         # True

# 去掉标点：str.translate 比逐个 replace 快
table = str.maketrans('', '', '!,')
print(normalized.translate(table))    # Hello WORLD
```

切分与拼接是文本处理的主线：`split` 把文本变成列表，处理完再用 `join` 拼回去。解析结构化文本时优先用 `csv`、`json` 或正则，而不是手写多层 `split`。

### 7.2 循环拼接的性能

字符串不可变，循环里 `s += piece` 每次都可能新建对象，长度一大就是 $O(n^2)$ 的搬运

```python
# 不推荐：大量小块拼接
result = ''
for i in range(10000):
    result += str(i)

# 推荐：先收集，再统一 join
parts = [str(i) for i in range(10000)]
result = ''.join(parts)
```

CPython 对“**引用计数为 1 的字符串 +=**”有局部优化，某些写法看起来不慢，但这是实现细节，换解释器或换上下文就失效。跨实现稳定的写法是 `''.join()`。

> [!TIP]
> `join` 只接受字符串元素。混合类型先转换：`','.join(map(str, numbers))`；生成器也可以直接传，`join` 会在内部物化。

### 7.3 Unicode 归一化

同一个字符可能有“**预组合**”和“**组合字符**”两种码点表示，肉眼完全相同，`==` 却判为不相等。

```python
import unicodedata

a = 'é'                # 单个码点 U+00E9
b = 'e' + '\u0301'     # e + 组合重音
print(a == b)          # False
print(len(a), len(b))  # 1 2

print(unicodedata.normalize('NFC', b) == a)  # True
```

存储和比较统一用 `NFC`（预组合）；搜索、索引可以再考虑 `NFKC`，它还会合并全角字母、连字等兼容字符。大小写不敏感的比较则先 `casefold()` 再比。

## 8. 常见问题 (FAQ) 与 避坑指南

### 8.1 字符串不可变，为什么循环里 `s += chunk` 有时并不慢？

CPython 对引用计数为 1 的字符串做 `+=` 时会尝试原地扩容，这是实现优化，不是语言保证。数据量大、实现换到 PyPy 或引用被共享时性能会退化，通用写法是先收集到列表再用 `''.join(parts)`。

```python
parts = [str(i) for i in range(10_000)]
result = ''.join(parts)  # 先收集再拼接
```

### 8.2 `split()` 和 `split(' ')` 有什么区别？

不带参数的 `split()` 按任意连续空白切分并丢弃首尾空白和空项，适合解析用户输入；`split(' ')` 只按单个空格切分，连续空格会产生空字符串，需要自己过滤。

```python
print('a b  c'.split())     # ['a', 'b', 'c']
print('a b  c'.split(' '))  # ['a', 'b', '', 'c']
```

### 8.3 `str` 和 `bytes` 怎么互相转换？

`text.encode('utf-8')` 得到 `bytes`，`data.decode('utf-8')` 还原文本。编码必须显式指定并保持两端一致；无法解码的字节可以用 `errors='replace'` 或 `'ignore'`，但要清楚这会丢信息。

```python
text = '你好'
raw = text.encode('utf-8')
print(raw.decode('utf-8'))  # 你好
```

### 8.4 f-string 里可以写表达式吗？能嵌套引号吗？

可以写任意表达式和格式化说明符，如 `f'{price:,.2f}'`、`f'{name!r}'`。Python 3.12 起允许在表达式里复用与外层相同的引号；3.12 之前需要内外使用不同引号（如外单内双）。

```python
price = 12.5
user = {'name': 'Ada'}
print(f'{price:,.2f}')             # 12.50，千分位并保留两位小数
print(f"你好，{user['name']}")      # 你好，Ada（所有版本均支持内外不同引号）
# print(f'你好，{user['name']}')   # Python 3.12+ 起支持复用同种引号
```

### 8.5 `find` 和 `index` 有什么区别？

`find` 找不到返回 `-1`，`index` 抛 `ValueError`，`rfind`/`rindex` 同理。需要判断子串是否存在时直接用 `in` 更清楚，只有需要位置时才在两者中取舍。

```python
print('abc'.find('z'))  # -1
# 'abc'.index('z')      # ValueError: substring not found
```
