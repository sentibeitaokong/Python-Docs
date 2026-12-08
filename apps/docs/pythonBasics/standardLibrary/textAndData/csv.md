---
outline: [2, 3]
---

# CSV 读写 (csv)

CSV 是用逗号分隔字段的纯文本表格格式，`csv` 模块负责在文件的行与 Python 的列表、字典之间转换。它只处理“**一行记录、若干文本字段**”的结构，不负责类型推断、编码检测或复杂嵌套数据。

> [!TIP] 相关阅读
> 文件读写与编码基础见 [异常处理](/pythonBasics/basic/exceptions)；表格数据的字典映射见 [字典](/pythonBasics/dataStructures/dict)；需要结构化配置时看 [JSON 序列化](/pythonBasics/standardLibrary/textAndData/json)。

## 1. 模块概览

CSV 常见于报表导出、数据导入和日志归档。它的“**格式**”其实很松散：分隔符、引号、换行风格都由 dialect 决定，不同软件各有一套默认值。`csv` 模块把这些差异抽象成 `Dialect`，读写时可按名称或参数指定。

[width(13,32,55)]

| 组件     | 代表                       | 用途                               |
| :------- | :------------------------- | :--------------------------------- |
| 行读写   | `reader`、`writer`         | 按列表读写每行，最贴近原始表格。   |
| 表头读写 | `DictReader`、`DictWriter` | 按列名读写，字段顺序不敏感。       |
| 方言     | `Dialect`、`Sniffer`       | 保存或猜测分隔符、引号与换行规则。 |

核心对象有四类：`reader`/`writer` 按行处理列表，`DictReader`/`DictWriter` 按表头处理字典，`Sniffer` 尝试猜测分隔符，`Dialect` 保存分隔符、引号等规则。模块只做文本层面的切分与转义，所有字段读出来都是 `str`。

CSV 没有类型和 schema：`"007"` 和 `7` 读出来都是字符串，空字段与缺失字段也可能无法区分。需要强约束时，应在读取后立刻校验和转换，而不是让脏数据流进业务逻辑。

## 2. 基础使用

### 2.1 写入：`writer`

最常用的写法是 `csv.reader` 和 `csv.writer`。打开文件时必须传 `newline=''`，否则在 Windows 上会多出空行，带换行的引号字段也可能被拆坏。字段里出现逗号、引号或换行时，writer 会自动加引号并转义，reader 再还原，所以不要自己用 `split(',')` 解析。

```python
import csv
# rows 是二维列表，每个子列表对应 CSV 的一行
rows = [['name', 'age'], ['张三', '30'], ['李四', '28']]
# with 打开文件，块结束时自动关闭；newline='' 避免多出空行
with open('people.csv', 'w', encoding='utf-8', newline='') as f:
    csv.writer(f).writerows(rows)  # writerows 一次写入多行
```

### 2.2 读取：`reader`

下面读取上一步写出的 `people.csv`。`reader` 是惰性迭代器，每次产出一行列表，不会一次性读入整个文件。

```python
import csv
# 读取同样用 with 管理文件句柄
with open('people.csv', encoding='utf-8', newline='') as f:
    for row in csv.reader(f):  # reader 是迭代器，每次产出一行列表
        print(row)  # ['name', 'age']、['张三', '30']、...
```

### 2.3 按表头读取：`DictReader`

带表头的数据用 `DictReader`/`DictWriter` 更直观。`DictReader` 用首行作键，缺列时值为 `None`。

```python
import csv
with open('people.csv', encoding='utf-8', newline='') as f:
    # DictReader 用首行作键，每行变成 dict
    for row in csv.DictReader(f):
        print(row['name'], int(row['age']))  # 字段都是 str，需手动转换
```

### 2.4 按表头写入：`DictWriter`

`DictWriter` 必须提供 `fieldnames`，遇到多余键默认抛 `ValueError`。

```python
import csv
with open('out.csv', 'w', encoding='utf-8', newline='') as f:
    # fieldnames 指定列顺序，DictWriter 据此写表头和数据
    writer = csv.DictWriter(f, fieldnames=['name', 'age'])
    writer.writeheader()  # 先写首行表头
    writer.writerows([{'name': '王五', 'age': 25}])  # 接收字典迭代对象
```

### 2.5 猜测分隔符：`Sniffer`

分隔符不一定是逗号。`delimiter` 指定分隔符，`quotechar` 指定引号字符；格式未知时可以用 `Sniffer` 从样本里猜，但猜错时要显式传 dialect，不要让程序“**碰运气**”。

```python
import csv
sample = 'name;age\n张三;30\n李四;28\n'  # \n 是换行转义
# Sniffer().sniff() 从样本猜分隔符和引号规则，返回 Dialect
dialect = csv.Sniffer().sniff(sample)
print(dialect.delimiter)  # ;
# splitlines() 按行拆成列表；[1] 取索引 1 的行，跳过表头
print(list(csv.reader(sample.splitlines(), dialect=dialect))[1])  # ['张三', '30']
```

## 3. 高频应用场景

### 3.1 导入数据并做类型转换

CSV 读出来全是字符串，统计前要先转成数字。逐行读取并累加，内存占用与文件大小无关；代价是没有全局校验，遇到坏值要在循环里处理。

```python
import csv
from pathlib import Path
# Path.write_text 一行写出整个文件，省去手动 open/close
Path('sales.csv').write_text('region,amount\n华东,1200\n华南,800\n华东,300\n', encoding='utf-8')
totals = {}  # 用字典按地区累计金额
with open('sales.csv', encoding='utf-8', newline='') as f:
    for row in csv.DictReader(f):
        # dict.get(key, 默认值) 取不到时返回 0，避免 KeyError
        totals[row['region']] = totals.get(row['region'], 0) + int(row['amount'])
print(totals)  # {'华东': 1500, '华南': 800}
```

流式累加适合大文件，但坏数据会直接中断；需要报告错误行号时，应显式捕获 `ValueError` 并记录行内容。

### 3.2 导出报表并控制多余字段

数据库记录往往比报表需要的列多。`extrasaction='ignore'` 会丢掉多余键，`restval` 则给缺失键补默认值；默认的严格模式能在字段漂移时尽早报错。

```python
import csv
from pathlib import Path
# 第二个字典缺少 note 键，多余键由 extrasaction 决定怎么处理
rows = [{'name': '张三', 'age': 30, 'note': 'x'}, {'name': '李四', 'age': 28}]
with open('report.csv', 'w', encoding='utf-8', newline='') as f:
    # ignore 丢弃 fieldnames 以外的键，默认 raise 会抛 ValueError
    writer = csv.DictWriter(f, fieldnames=['name', 'age'], extrasaction='ignore')
    writer.writeheader()  # 写表头
    writer.writerows(rows)  # 逐行写入字典
# read_text 一次性读回整个文件内容
print(Path('report.csv').read_text(encoding='utf-8'))
```

忽略多余字段很省事，却会掩盖上游 schema 变化；对内报表建议保持严格模式，让问题在导出阶段暴露。

### 3.3 流式处理大文件

`reader` 本身是迭代器，但真正的内存优势来自“**读一行、处理一行、不保留结果**”。把读取封装成生成器，调用方可以继续用 `for` 或 `sum` 组合，文件也会在结束后自动关闭。

```python
import csv
def iter_rows(path):
    # yield from 把 reader 的每行原样交给调用方，函数因此是生成器
    with open(path, encoding='utf-8', newline='') as f:
        yield from csv.reader(f)
with open('big.csv', 'w', encoding='utf-8', newline='') as f:
    # 生成器表达式逐行产出元组，writerows 直接消费
    csv.writer(f).writerows((i, i * i) for i in range(5))
# 生成器表达式求和，int 把字段从 str 转成数字
print(sum(int(row[1]) for row in iter_rows('big.csv')))  # 30
```

生成器只能消费一次，且文件在整个迭代期间保持打开；要多次遍历就重新调用函数，或把结果落到数据库。

## 4. 高频属性与函数

[width(31,24,45)]

| API                             | 用途               | 返回值与常见坑                         |
| :------------------------------ | :----------------- | :------------------------------------- |
| `csv.reader(f)`                 | 逐行读取为列表     | 返回迭代器；每行是 `list[str]`         |
| `csv.writer(f)`                 | 逐行写入列表       | 返回 writer；`writerows` 接收可迭代行  |
| `csv.DictReader(f)`             | 以首行为键读取字典 | 行是 `dict`；缺列为 `None`             |
| `csv.DictWriter(f, fieldnames)` | 按表头写字典       | 需先 `writeheader()`；多余键默认报错   |
| `csv.Sniffer()`                 | 猜测 dialect       | `sniff(sample)` 可能失败，样本要足够长 |
| `csv.field_size_limit()`        | 调整单字段上限     | 默认 131072 字节，超长字段会报错       |

[width(22,32,46)]

| 参数           | 作用         | 常见坑                             |
| :------------- | :----------- | :--------------------------------- |
| `delimiter`    | 字段分隔符   | 默认逗号；分号文件必须显式指定     |
| `quotechar`    | 引号字符     | 与数据里的引号冲突时需要换一个     |
| `quoting`      | 引号策略     | `QUOTE_MINIMAL` 只给必要字段加引号 |
| `doublequote`  | 引号转义方式 | `True` 用两个引号表示一个字面引号  |
| `extrasaction` | 多余键的处理 | `ignore` 丢弃，默认 `raise` 报错   |

## 5. 总结

- 读写 CSV 一律加 `newline=''`；`reader`/`writer` 处理列表，`DictReader`/`DictWriter` 处理带表头的字典。
- 所有字段读出来都是字符串，数字和日期必须在业务层显式转换；逗号、引号、换行由模块转义，不要自己切分。
- 大文件用迭代器逐行处理，别 `list(reader)` 把整个文件装进内存。

> [!TIP] 选型建议
> 给 Excel 用户导出时用 `utf-8-sig`；格式固定的内部交换用严格 `DictWriter`；列结构经常变化或需要嵌套时，JSON 更合适。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 为什么写出的 CSV 在 Windows 上每行之间多一个空行？

`csv.writer` 默认用 `\r\n` 作为行结束符，文本模式又会把 `\n` 再翻译一次，于是出现空行。打开文件时传 `newline=''`，把换行控制完全交给 csv 模块。

```python
import csv
# newline='' 把换行控制交给 csv 模块，避免 Windows 上多空行
with open('ok.csv', 'w', encoding='utf-8', newline='') as f:
    csv.writer(f).writerow(['a', 'b'])  # writerow 写单行
```

### 6.2 用 Excel 打开中文 CSV 乱码怎么办？

Excel 在 Windows 上常按本地编码或依赖 BOM 判断 UTF-8。写文件时用 `encoding='utf-8-sig'` 加 BOM，读取带 BOM 的文件也用同一编码，BOM 会被自动去掉。

```python
import csv
# utf-8-sig 写入 BOM，Excel 能识别为 UTF-8 而不再乱码
with open('excel.csv', 'w', encoding='utf-8-sig', newline='') as f:
    csv.writer(f).writerow(['城市', '北京'])
with open('excel.csv', encoding='utf-8-sig', newline='') as f:
    # next() 从迭代器取第一行；读取时 BOM 会被自动去掉
    print(next(csv.reader(f)))  # ['城市', '北京']
```

### 6.3 `DictWriter` 报 `ValueError: dict contains fields not in fieldnames` 怎么办？

字典里有 `fieldnames` 之外的键。要么收窄数据，要么显式设 `extrasaction='ignore'`；反过来，字典缺少某些键时会写入空字符串，可用 `restval` 指定其他填充值。

```python
import csv
row = {'name': '张三', 'age': 30, 'note': '多余'}  # note 不在 fieldnames 里
with open('strict.csv', 'w', encoding='utf-8', newline='') as f:
    # ignore 让多余键被跳过，默认 raise 会抛 ValueError
    writer = csv.DictWriter(f, fieldnames=['name', 'age'], extrasaction='ignore')
    writer.writeheader()
    writer.writerow(row)  # 写入单个字典
```
