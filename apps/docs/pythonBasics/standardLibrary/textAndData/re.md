---
outline: [2, 3]
---

# 正则表达式 (re)

正则表达式用一小段模式描述一类字符串，`re` 模块负责匹配、提取、替换和切分。它适合格式固定的日志、表单校验和文本清洗，但不适合解析嵌套结构，更不能拿来当 HTML 解析器。

> [!TIP] 相关阅读
> 字符串的查找与格式化见 [字符串](/pythonBasics/basic/strings);列表推导与生成式的组合见 [推导式](/pythonBasics/dataStructures/comprehensions);逐个产出匹配结果的方式见 [迭代器](/pythonBasics/functions/iterators)。

## 1. 模块概览

手写 `in`、`startswith` 和循环能解决简单查找，但一旦涉及“**若干个数字**”“**可选前缀**”“**重复分组**”，代码就会迅速膨胀。正则把这类模式压缩成字符串，由 `re` 引擎编译后执行。

[width(14,36,50)]

| 对象/函数 | 代表                           | 用途                               |
| :-------- | :----------------------------- | :--------------------------------- |
| 模式对象  | `compile`、`Pattern`           | 预编译并复用同一个正则。           |
| 匹配入口  | `match`、`search`、`fullmatch` | 从头匹配、任意位置搜索、整串匹配。 |
| 批量查找  | `findall`、`finditer`          | 一次取全部结果或逐个产出 `Match`。 |
| 替换切分  | `sub`、`split`                 | 按模式替换文本或切分字符串。       |
| 分组结果  | `group`、`groupdict`、`span`   | 取编号分组、命名分组和匹配位置。   |

写模式前先掌握最核心的元字符、量词与分组写法（均建议放在原始字符串 `r'...'` 中）：

[width(23,41,36)]

| 语法                      | 含义                                                 | 示例与说明                     |
| :------------------------ | :--------------------------------------------------- | :----------------------------- |
| `.`                       | 除换行 `\n` 外的任意单字符（`DOTALL` 下含换行）      | `r'a.c'` 匹配 `'abc'`、`'a1c'` |
| `\d` / `\D`               | 数字字符 / 非数字字符                                | `r'\d{4}'` 匹配 `'2026'`       |
| `\w` / `\W`               | 单词字符（字母、数字、下划线、汉字） / 非单词字符    | `r'\w+'` 匹配 `'user_1'`       |
| `\s` / `\S`               | 空白字符（空格、`\t`、`\n`、`\r`） / 非空白字符      | `r'\s+'` 匹配连续空白          |
| `^` / `$` / `\b`          | 串首 / 串尾（`MULTILINE` 下为行首尾） / 单词边界     | `r'\bcat\b'` 不匹配 `'cat1'`   |
| `[abc]` / `[^abc]`        | 字符集任取其一 / 排除集合内的字符                    | `r'[0-9a-f]'`、`r'[^,\s]+'`    |
| `A\|B`                    | 分支“或”，匹配左边或右边子模式                       | `r'INFO\|WARN\|ERROR'`         |
| `*` / `+` / `?`           | 0 次及以上 / 1 次及以上 / 0 或 1 次（加 `?` 非贪婪） | `r'https?'`、`r'<.*?>'`        |
| `{m}` / `{m,n}`           | 恰好 `m` 次 / `m` 到 `n` 次                          | `r'\d{3,4}'` 匹配 3~4 位数字   |
| `(...)` / `(?P<name>...)` | 编号捕获组 / 命名捕获组，用于单独提取子串            | `r'(\d{4})-(\d{2})'`           |
| `(?:...)`                 | 非捕获组：只用于组合 `\|` 或量词，不单独产出分组     | `r'(?:http\|https)://\S+'`     |

## 2. 基础使用

### 2.1 匹配入口：`match`、`search`、`fullmatch`

`match` 只从开头试，`search` 扫描任意位置，`fullmatch` 要求整个字符串都匹配。

```python
import re
text = '订单 A123 金额 99 元'
# 模式用 r'...' 原始字符串，反斜杠不被 Python 先转义
# search 扫描任意位置：一个大写字母后跟三个数字
print(re.search(r'[A-Z]\d{3}', text).group())  # A123
# match 只从字符串开头尝试匹配
print(re.match(r'订单', text).group())          # 订单
# fullmatch 要求整串匹配，\d+ 表示一个或多个数字
print(re.fullmatch(r'\d+', '2024').group())     # 2024
```

### 2.2 查找全部：`findall`

`findall` 返回所有匹配的列表；模式里有捕获组 `(...)` 时，返回的是分组内容而不是整个匹配。如果括号只是为了配合 `|` 或量词、仍希望拿回完整匹配串，应改用**非捕获组 `(?:...)`**：

```python
import re
text = 'a1 b22 c333'
# 模式含捕获组 (\d+) 时，findall 只返回括号里的内容
print(re.findall(r'[a-z](\d+)', text))  # ['1', '22', '333']

urls = '访问 http://a.com 或 https://b.org'
# (?:http|https) 只做分组选择而不捕获，findall 仍返回整条 URL
print(re.findall(r'(?:http|https)://\S+', urls))  # ['http://a.com', 'https://b.org']
```

### 2.3 逐个迭代：`finditer`

需要位置或逐个处理时用 `finditer`，它产出 `Match` 对象且不一次性建列表。

```python
import re
text = 'a1 b22 c333'
# finditer 逐个产出 Match 对象，不一次性建列表
for m in re.finditer(r'[a-z](\d+)', text):
    # group(0) 是整段匹配，group(1) 是分组，start() 是起点
    print(m.group(0), m.group(1), m.start())  # a1 1 0、b22 22 3、c333 333 7
```

### 2.4 命名分组：`(?P<name>...)`

分组可以用 `(?P<name>...)` 命名，`groupdict()` 直接给出字典。

```python
import re
# (?P<name>...) 给分组命名，便于后面按名字取值
m = re.match(r'(?P<year>\d{4})-(?P<month>\d{2})', '2024-06')
# groupdict() 把命名分组返回成字典
print(m.groupdict())  # {'year': '2024', 'month': '06'}
```

### 2.5 替换：`sub`

替换用 `sub`，`\1` 或 `\g<name>` 引用分组。

```python
import re
# sub 把一段或多段空白 \s+ 替换成一个空格
# 第一个参数是模式，第二个是替换文本，第三个是原字符串
# strip 去掉替换后仍在首尾的空格
print(re.sub(r'\s+', ' ', '  a   b  ').strip())  # a b
```

### 2.6 切分：`split`

`split` 的分隔符也是正则。

```python
import re
# split 的分隔符也是正则，[,;] 表示逗号或分号
# \s* 吃掉分隔符后面可能出现的空白
# 返回按分隔符切开后的字符串列表
print(re.split(r'[,;]\s*', 'a, b;c'))  # ['a', 'b', 'c']
```

### 2.7 预编译与标志

重复使用的模式用 `re.compile` 预编译。`MULTILINE` 让 `^`/`$` 匹配每行首尾，`IGNORECASE` 忽略大小写，`DOTALL` 让 `.` 匹配换行，`VERBOSE` 允许在模式里写空白和注释。标志可以按位或组合，如 `re.I | re.M`；`VERBOSE` 下模式里的空白会被忽略，字面空格需要转义或放进字符类。

```python
import re
# compile 预编译模式；MULTILINE 让 ^ $ 匹配每行首尾
pattern = re.compile(r'^ERROR\s+(?P<msg>.+)$', re.MULTILINE)
# \n 是换行符，这段文本共有三行
text = 'INFO ok\nERROR disk full\nERROR timeout\n'
# 有命名分组时，findall 返回分组内容的列表
print(pattern.findall(text))  # ['disk full', 'timeout']
# IGNORECASE 忽略大小写，所以 AbC 也能匹配 abc
print(re.compile('abc', re.IGNORECASE).match('AbC').group())  # AbC
```

## 3. 高频应用场景

### 3.1 解析固定格式的日志

日志行结构稳定时，命名分组比按空格切分更稳：字段顺序变了会直接匹配失败，而不是悄悄错位。预编译模式还能在循环里复用。

```python
import re
# 三个命名分组依次匹配时间、级别和消息
LOG = re.compile(r'(?P<ts>\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s+(?P<level>INFO|WARN|ERROR)\s+(?P<msg>.+)')
# match 从开头匹配，命名分组会自动填入字典
m = LOG.match('2024-06-01 08:30:00 ERROR disk full')
# groupdict 按分组名返回字典，不用记编号
print(m.groupdict())  # {'ts': '2024-06-01 08:30:00', 'level': 'ERROR', 'msg': 'disk full'}
```

正则适合固定单行格式；日志一旦允许多行堆栈或字段乱序，就应该换成结构化日志解析。

### 3.2 清洗与规范化文本

把用户输入里的非数字字符去掉，再按固定格式重排，是正则最常见的清洗用法。`\D` 表示非数字，`sub` 直接替换掉。

```python
import re
# 用函数封装清洗逻辑，便于复用和测试
def normalize_phone(s):
    # \D 匹配非数字，sub 把它们全部删掉
    digits = re.sub(r'\D', '', s)
    # 长度不是 11 位就返回 None，表示号码无效
    if len(digits) != 11:
        return None
    # f-string 中 [a:b] 是切片，按 3-4-4 位拼接
    return f'{digits[:3]}-{digits[3:7]}-{digits[7:]}'
print(normalize_phone('138 0013 8000'))  # 138-0013-8000
```

### 3.3 模板占位符替换

用回调函数替换占位符，可以在缺失值时保留原样，避免 `KeyError`。`re.sub` 的第二个参数可以是函数，返回值就是替换文本。

```python
import re
# 占位符名到实际值的映射
values = {'name': '张三', 'order': 'A123'}
# 模板里的 {name}、{order} 等待被替换
template = '你好 {name}，订单 {order} 已发货'
# sub 的替换参数可以是函数，它接收 Match 并返回替换文本
result = re.sub(r'\{(\w+)\}', lambda m: values.get(m.group(1), m.group(0)), template)
# lambda 中 group(1) 是占位符名，字典缺失时保留原样
print(result)  # 你好 张三，订单 A123 已发货
```

模板来自可信代码时 `str.format` 更简单；模板来自用户输入时，正则加白名单字典能避免格式串注入。

## 4. 高频属性与函数

### 4.1 高频函数

[width(35,24,41)]

| API                          | 用途                 | 返回值与常见坑                       |
| :--------------------------- | :------------------- | :----------------------------------- |
| `re.search(pattern, s)`      | 任意位置查找首个匹配 | 返回 `Match` 或 `None`               |
| `re.match(pattern, s)`       | 只从字符串开头匹配   | 返回 `Match` 或 `None`，不是整串验证 |
| `re.fullmatch(pattern, s)`   | 要求整串匹配         | 返回 `Match` 或 `None`，适合校验     |
| `re.findall(pattern, s)`     | 找出所有匹配         | 有分组时返回分组内容，不是整段匹配   |
| `re.finditer(pattern, s)`    | 逐个产出匹配         | 返回迭代器，元素是 `Match`           |
| `re.sub(pattern, repl, s)`   | 替换匹配             | `repl` 可以是字符串或函数            |
| `re.subn(pattern, repl, s)`  | 替换并计数           | 返回 `(新字符串, 替换次数)`          |
| `re.split(pattern, s)`       | 按正则切分           | 分隔符可带分组，分组会保留在结果里   |
| `re.compile(pattern, flags)` | 预编译模式           | 返回 `Pattern`，可复用且更易读       |
| `re.escape(text)`            | 转义正则元字符       | 把用户输入当字面量匹配时使用         |

### 4.2 高频属性

[width(24,30,46)]

| 标志            | 作用                    | 常见坑                               |
| :-------------- | :---------------------- | :----------------------------------- |
| `re.IGNORECASE` | 忽略大小写              | 只影响字母，不改变其他元字符         |
| `re.MULTILINE`  | `^`/`$` 匹配每行首尾    | 不加时只匹配整个字符串的首尾         |
| `re.DOTALL`     | `.` 匹配换行            | 不加时 `.` 遇到 `\n` 就停            |
| `re.VERBOSE`    | 允许空白和 `#` 注释     | 模式里的字面空格必须转义或放进字符类 |
| `re.ASCII`      | `\w`、`\d` 只匹配 ASCII | 默认这些类别支持 Unicode             |

## 5. 总结

- `search` 找任意位置，`match` 只试开头，`fullmatch` 要求整串匹配。
- 有分组时 `findall` 返回分组内容；需要位置和完整信息用 `finditer`。
- 重复使用的模式用 `re.compile` 预编译，并给复杂分组起名字。
- 模式字符串一律用原始字符串 `r'...'`，避免反斜杠被 Python 先转义一次。
- 贪婪量词 `*`、`+` 会尽量多匹配，需要最短结果时加 `?` 变成非贪婪。

> [!TIP] 选型建议
> 简单查找用字符串方法；固定格式提取用正则；嵌套结构交给解析器；对不可信输入限制长度，避免灾难性回溯。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么模式要写成 `r'...'`？

普通字符串里的 `\d`、`\s` 不是合法转义，Python 可能报警告或按字面保留；原始字符串不做转义处理，正则引擎看到的才是你写的反斜杠。匹配字面量元字符时用 `re.escape`。

```python
import re
# r'\d+' 是原始字符串，\d 不会被 Python 当成转义序列
print(re.findall(r'\d+', 'a12'))  # ['12']
# escape 给元字符加反斜杠，按字面量匹配
print(re.escape('a.b*c'))         # a\.b\*c
```

### 6.2 贪婪和非贪婪有什么区别？

`.*` 会尽可能多匹配，`.*?` 则尽可能少。解析成对标签时，贪婪模式往往一口吞到最后一个结束符，非贪婪才会在第一个结束符停下。

```python
import re
s = '<b>bold</b>'
# .* 是贪婪量词，尽量多匹配，直到最后一个 >
print(re.findall(r'<.*>', s))   # ['<b>bold</b>']
# .*? 加 ? 变非贪婪，遇到第一个 > 就停下
print(re.findall(r'<.*?>', s))  # ['<b>', '</b>']
```

### 6.3 什么是灾难性回溯？

嵌套量词（如 `(a+)+`）在匹配失败时会产生指数级回溯，短字符串不明显，长字符串能把 CPU 打满。把模式写得更具体，避免嵌套重复，并限制输入长度。

```python
import re
# 嵌套量词 (a+)+ 在匹配失败时产生指数级回溯
bad = re.compile(r'(a+)+$')   # 长串失败时回溯爆炸
# 去掉嵌套后语义相同，复杂度降到线性
good = re.compile(r'a+$')     # 等价但线性
# 两者都不匹配 aaaX，但 bad 要慢得多
print(bool(bad.match('aaaX')), bool(good.match('aaaX')))  # False False
```
