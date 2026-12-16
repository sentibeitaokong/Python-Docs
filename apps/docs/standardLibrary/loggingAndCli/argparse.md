---
outline: [2, 3]
---

# 命令行参数 (argparse)

`argparse` 把 `sys.argv` 里的一串字符串解析成带类型、可校验的参数，自动生成 `--help`，并在用法错误时以退出码 2 结束。它适合标准库级别的命令行工具；需要颜色、交互式提示或插件体系时再考虑 `click`、`typer`。

> [!TIP] 相关阅读
> `sys.argv` 的结构见 [系统相关参数](/standardLibrary/filesAndSystem/sys)；读取环境变量作为默认值见 [操作系统接口](/standardLibrary/filesAndSystem/os)；把 CLI 注册成可安装命令见 [模块与包](/pythonBasics/basic/modulesAndPackages)。

## 1. 模块概览

手写 `sys.argv` 解析很快会变成一堆 `if`，`argparse` 用声明式的 `add_argument()` 统一处理类型转换、默认值、校验与 `--help`。

[width(18,30,52)]

| 组件     | 代表               | 用途                                            |
| :------- | :----------------- | :---------------------------------------------- |
| 解析器   | `ArgumentParser`   | 收集参数声明，生成 `--help` 并解析 `sys.argv`。 |
| 参数声明 | `add_argument()`   | 定义位置参数、可选参数、类型、默认值与动作。    |
| 子命令   | `add_subparsers()` | 把 `git commit` 这类多级命令拆成独立解析器。    |
| 解析结果 | `Namespace`        | 用属性访问参数；`set_defaults` 可挂处理函数。   |

## 2. 基础使用

### 2.1 位置参数与可选参数

```py
import argparse
# 创建解析器，description 会显示在 --help 里
parser = argparse.ArgumentParser(description='复制文件')
# 名字不带 - 前缀就是位置参数，必须按顺序提供
parser.add_argument('src', help='源文件')
# nargs='?' 表示可省略，省略时取 default
parser.add_argument('dst', nargs='?', default='out.txt', help='目标文件')
# 短名 -v 与长名 --verbose 绑定到同一个属性 args.verbose
parser.add_argument('-v', '--verbose', action='store_true', help='输出详情')
# 从 sys.argv 读取并校验，返回 Namespace 对象
args = parser.parse_args()
# 解析结果用属性访问，连字符已转成下划线
print(args.src, args.dst, args.verbose)
```

`parse_args()` 默认读取 `sys.argv[1:]`，返回 `Namespace`。`-v` 和 `--verbose` 绑定到同一个属性 `args.verbose`，连字符会转成下划线。缺少必需的位置参数时，argparse 打印用法并以状态码 2 退出；`-h` / `--help` 以 0 退出。

### 2.2 `type`：类型转换

```python
import argparse
parser = argparse.ArgumentParser()
# type 接受任意可调用对象，这里把字符串转成整数
parser.add_argument('--port', type=int, default=8000)
# 显式传列表，避免依赖真实的 sys.argv
args = parser.parse_args(['--port', '9000'])
# 转换后 args.port 是 int，而不是原始的字符串
print(args.port, type(args.port).__name__)   # 9000 int
```

`type` 接受任意可调用对象，转换失败会由 argparse 报错。

### 2.3 `choices`：限定取值

```python
import argparse
parser = argparse.ArgumentParser()
# choices 限定合法取值，不在列表里直接报错退出
parser.add_argument('--mode', choices=['dev', 'prod'], default='dev')
args = parser.parse_args(['--mode', 'prod'])
# 传入值必须是列表中的一项，否则 argparse 报错并以状态码 2 退出
print(args.mode)   # prod
```

### 2.4 `nargs`：参数个数

```python
import argparse
parser = argparse.ArgumentParser()
# nargs='+' 表示至少一个位置参数，收集成列表
parser.add_argument('files', nargs='+')
args = parser.parse_args(['a.txt', 'b.txt'])
# 多个值被收集进一个列表，顺序与命令行一致
print(args.files)   # ['a.txt', 'b.txt']
```

`nargs='+'` 至少一个、`'*'` 零个或多个、`'?'` 零或一个。

### 2.5 `action`：计数与追加

```python
import argparse
parser = argparse.ArgumentParser()
# action='count' 把重复出现的 -v 累加，-vvv 得到 3
parser.add_argument('-v', '--verbose', action='count', default=0)
# action='append' 每次出现都把值追加进列表
parser.add_argument('--tag', action='append', default=[])
args = parser.parse_args(['-vvv', '--tag', 'a', '--tag', 'b'])
# count 累加出现次数，append 收集每次传入的值
print(args.verbose, args.tag)   # 3 ['a', 'b']
```

`store_true` 是布尔开关，`count` 支持 `-vvv`，`append` 把重复出现的值收集成列表；3.9+ 可用 `BooleanOptionalAction` 自动生成 `--flag/--no-flag`。

### 2.6 子命令 subparsers

```py
import argparse
# prog 指定帮助文本里显示的程序名
parser = argparse.ArgumentParser(prog='tool')
# dest 把选中的子命令名存到 args.command，required 强制必选
sub = parser.add_subparsers(dest='command', required=True)

# 每个子命令用 add_parser 创建独立解析器
init = sub.add_parser('init', help='初始化项目')
init.add_argument('--force', action='store_true')
run = sub.add_parser('run', help='运行项目')
run.add_argument('--port', type=int, default=8000)

args = parser.parse_args()
# 条件表达式按子命令取不同属性，两个解析器属性互不干扰
print(args.command, args.force if args.command == 'init' else args.port)
```

每个子命令有独立的参数集合，解析后通过 `dest` 判断走了哪一支。`required=True` 让不带子命令直接报错；更常见的写法是给每个子解析器 `set_defaults(func=...)`，解析完直接 `args.func(args)`，避免长串 `if/elif`。

## 3. 高频应用场景

### 3.1 环境变量作为默认值

```python
import argparse, os
parser = argparse.ArgumentParser()
# 环境变量不存在时 get 返回 None，作为安全的默认值
parser.add_argument('--token', default=os.environ.get('API_TOKEN'))
args = parser.parse_args()
# 命令行显式传入 --token 时覆盖环境变量的默认值
print(args.token)
```

CI 里通常通过环境变量注入密钥，命令行再覆盖。默认值可能被帮助文本或日志带出，密钥不应直接写进 `default`；更稳妥的是默认 `None`，启动时再检查并报错。

### 3.2 用 set_defaults 分发子命令

```py
import argparse
# 处理函数统一接收解析结果 args，便于复用和测试
def cmd_init(args):
    print('init', args.force)

def cmd_run(args):
    print('run', args.port)

parser = argparse.ArgumentParser()
sub = parser.add_subparsers(required=True)
p_init = sub.add_parser('init')
p_init.add_argument('--force', action='store_true')
# 把处理函数挂到 Namespace 的 func 属性上
p_init.set_defaults(func=cmd_init)
p_run = sub.add_parser('run')
p_run.add_argument('--port', type=int, default=8000)
# 另一个子命令也挂自己的处理函数
p_run.set_defaults(func=cmd_run)

args = parser.parse_args()
# 按子命令调用对应函数，不用写 if/elif 分发
args.func(args)
```

`set_defaults(func=...)` 把处理函数挂到命名空间上，新增子命令时只需加一个解析器和默认函数，主流程不用改。函数签名统一接收 `args`，便于测试和复用。

### 3.3 包装成可安装命令

:::code-group

```py [mypkg/cli.py]
import argparse
# argv 默认 None，此时 parse_args 读取 sys.argv[1:]
def main(argv=None):
    parser = argparse.ArgumentParser(prog='mytool')
    parser.add_argument('--port', type=int, default=8000)
    # 传列表可绕过真实命令行，测试时很方便
    args = parser.parse_args(argv)
    print(args.port)
    # 入口点会以返回值作为退出码，成功时应返回 0 或 None
    return 0
```

```toml [pyproject.toml]
# [project.scripts] 声明安装后要生成的命令行入口
[project.scripts]
# 格式是 "模块:函数"，安装后即可执行 mytool 命令
mytool = "mypkg.cli:main"
```

:::

入口点调用 `main()` 时不传参数，`argv=None` 让 `parse_args()` 自动读取 `sys.argv[1:]`；测试里传 `['--port', '8001']` 就能绕过真实命令行。安装后 `mytool --help` 立即可用。

## 4. 高频属性与函数

[width(27,20,53)]

| API                   | 用途            | 返回值与常见坑                       |
| :-------------------- | :-------------- | :----------------------------------- |
| `ArgumentParser()`    | 创建解析器      | `description`、`prog` 影响帮助文本   |
| `add_argument()`      | 声明参数        | 名字决定 `dest`，连字符转下划线      |
| `parse_args()`        | 解析 `sys.argv` | 错误时直接 `SystemExit(2)`           |
| `parse_known_args()`  | 解析已知参数    | 返回 `(Namespace, 剩余列表)`         |
| `add_subparsers()`    | 子命令          | 用 `dest` 或 `set_defaults` 分发     |
| `action='store_true'` | 布尔开关        | 默认 `False`，别再写 `default=True`  |
| `nargs`               | 参数个数        | `?` / `*` / `+` 与位置参数混用易歧义 |
| `type`                | 类型转换        | 失败时抛 `ArgumentTypeError` 更友好  |

## 5. 总结

- 用 `add_argument()` 声明参数，位置参数放必需输入，可选参数放开关；小型 CLI 用 argparse 足够，复杂交互再换 click/typer。
- 子命令用 `subparsers`，配合 `set_defaults(func=...)` 分发，主流程更干净。
- 入口写成 `main(argv=None)` 方便安装与测试；参数错误以状态码 2 退出是 CLI 约定，不要吞掉。

> [!TIP] 选型建议
> 标准库脚本、需要稳定 `--help` 和退出码时用 `argparse`；复杂交互或自动补全改用 `click` / `typer`。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 store_true 又写了 default=True 会怎样？

`store_true` 只在参数出现时存 `True`，不出现时用你给的默认值；默认值写成 `True`，开关就永远为真。要默认开启用 `store_false`，或直接用 `BooleanOptionalAction`。

```python
import argparse

# 1. 错误写法：不传走 default=True，传了又触发 store_true，开关永远为 True
bad = argparse.ArgumentParser()
bad.add_argument('--cache', action='store_true', default=True)
print('错误写法:', bad.parse_args([]).cache, bad.parse_args(['--cache']).cache)
# 错误写法: True True

# 2. 正确写法 A：用 --no-cache 配合 store_false，默认 True，出现时改为 False
p1 = argparse.ArgumentParser()
p1.add_argument('--no-cache', action='store_false', dest='cache')
print('store_false:', p1.parse_args([]).cache, p1.parse_args(['--no-cache']).cache)
# store_false: True False

# 3. 正确写法 B（推荐，3.9+）：BooleanOptionalAction 同时支持 --cache 与 --no-cache
p2 = argparse.ArgumentParser()
p2.add_argument('--cache', action=argparse.BooleanOptionalAction, default=True)
print(
    'BooleanOptionalAction:',
    p2.parse_args([]).cache,
    p2.parse_args(['--no-cache']).cache,
    p2.parse_args(['--cache']).cache,
)
# BooleanOptionalAction: True False True
```

### 6.2 为什么参数解析失败时程序直接退出了？

`parse_args()` 遇到错误会打印用法并调用 `sys.exit(2)`，不会抛 `ValueError`。库代码或测试里应把 argv 作为参数传入，并捕获 `SystemExit`；Python 3.9+ 也可在创建解析器时传入 `exit_on_error=False` 改抛 `ArgumentError`。

```python
import argparse

# 1. 默认行为：类型转换或校验失败时，打印用法到 stderr 并抛 SystemExit(2)
parser = argparse.ArgumentParser(prog='app')
parser.add_argument('--port', type=int, default=8000)

try:
    # 显式传入列表代替 sys.argv，方便单元测试构造非法参数
    parser.parse_args(['--port', 'abc'])
except SystemExit as e:
    print('捕获 SystemExit，退出码:', e.code)
# stderr 打印：usage: app [-h] [--port PORT] ... invalid int value: 'abc'
# stdout 输出：捕获 SystemExit，退出码: 2

# 2. Python 3.9+ 可设 exit_on_error=False，改抛 ArgumentError 而不直接退出进程
safe_parser = argparse.ArgumentParser(prog='app', exit_on_error=False)
safe_parser.add_argument('--port', type=int, default=8000)

try:
    safe_parser.parse_args(['--port', 'abc'])
except argparse.ArgumentError as e:
    print('捕获 ArgumentError:', e)
# 捕获 ArgumentError: argument --port: invalid int value: 'abc'
```

### 6.3 nargs='*' 的位置参数和选项混排时为什么报 unrecognized arguments？

`parse_args()` 在遇到选项 `--verbose` 时会打断前面的 `files` 位置参数收集，导致后面的 `b.txt` 无处安放而报 `unrecognized arguments: b.txt`。把选项放在位置参数前面，或用 `parse_intermixed_args()`，或把列表改成 `--files` 可选参数。

```python
import argparse

parser = argparse.ArgumentParser(prog='tool')
parser.add_argument('files', nargs='*')        # 零个或多个位置参数
parser.add_argument('--verbose', action='store_true')

# 1. 复现报错：--verbose 截断了 files 的收集，后面的 b.txt 变成未识别参数
try:
    parser.parse_args(['a.txt', '--verbose', 'b.txt'])
except SystemExit as e:
    print('混排触发退出，退出码:', e.code)
# stderr 打印：tool: error: unrecognized arguments: b.txt
# stdout 输出：混排触发退出，退出码: 2

# 2. 解法 A：把可选参数放在位置参数前面
args1 = parser.parse_args(['--verbose', 'a.txt', 'b.txt'])
print('选项前置:', args1.files, args1.verbose)
# 选项前置: ['a.txt', 'b.txt'] True

# 3. 解法 B（3.7+）：改用 parse_intermixed_args()，允许选项与位置参数混排
args2 = parser.parse_intermixed_args(['a.txt', '--verbose', 'b.txt'])
print('混排解析:', args2.files, args2.verbose)
# 混排解析: ['a.txt', 'b.txt'] True

# 4. 解法 C：把变长输入改成可选参数 --files，彻底避免位置参数歧义
p2 = argparse.ArgumentParser(prog='tool')
p2.add_argument('--files', nargs='+', required=True)
p2.add_argument('--verbose', action='store_true')
args3 = p2.parse_args(['--files', 'a.txt', 'b.txt', '--verbose'])
print('改可选参数:', args3.files, args3.verbose)
# 改可选参数: ['a.txt', 'b.txt'] True
```
