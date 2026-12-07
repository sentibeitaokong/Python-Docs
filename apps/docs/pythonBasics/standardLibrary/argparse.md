---
outline: [2, 3]
---

# 命令行参数 (argparse)

`argparse` 把 `sys.argv` 里的一串字符串解析成带类型、可校验的参数，自动生成 `--help`，并在用法错误时以退出码 2 结束。它适合标准库级别的命令行工具；需要颜色、交互式提示或插件体系时再考虑 `click`、`typer`。

> [!TIP] 相关阅读
> `sys.argv` 的结构见 [系统相关参数](/pythonBasics/standardLibrary/sys)；读取环境变量作为默认值见 [操作系统接口](/pythonBasics/standardLibrary/os)；把 CLI 注册成可安装命令见 [模块与包](/pythonBasics/basic/modulesAndPackages)。

## 1. 模块概览

命令行参数到手时全是字符串，还要处理可选值、默认值、类型转换和帮助文本。手写 `sys.argv` 解析很快会变成一堆 `if`，而 `argparse` 把这些声明集中到 `add_argument()`。核心对象是 `ArgumentParser`、`add_argument()` 返回的 `Action`、解析结果 `Namespace`，以及用于子命令的 `add_subparsers()`。参数分为位置参数（`src`）和可选参数（`--output` / `-o`）；`parse_args()` 负责校验并返回命名空间，`parse_known_args()` 则把不认识的参数留给你。

它是标准库中功能最完整的 CLI 解析器，`getopt` 和 `optparse` 更老、能力更弱。**该用**：脚本、运维工具、需要稳定 `--help` 与退出码的入口。**别用**：需要复杂交互或自动补全的大型 CLI（用 `click` / `typer`）；参数已经完全由框架（如 pytest、uvicorn）接管时。

## 2. 基础使用

### 2.1 位置参数与可选参数

```python
import argparse
parser = argparse.ArgumentParser(description='复制文件')
parser.add_argument('src', help='源文件')
parser.add_argument('dst', nargs='?', default='out.txt', help='目标文件')
parser.add_argument('-v', '--verbose', action='store_true', help='输出详情')
args = parser.parse_args()
print(args.src, args.dst, args.verbose)
```

`parse_args()` 默认读取 `sys.argv[1:]`，返回 `Namespace`。`-v` 和 `--verbose` 绑定到同一个属性 `args.verbose`，连字符会转成下划线。缺少必需的位置参数时，argparse 打印用法并以状态码 2 退出；`-h` / `--help` 以 0 退出。

### 2.2 type、choices、nargs 与 action

```python
import argparse
parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, default=8000)
parser.add_argument('--mode', choices=['dev', 'prod'], default='dev')
parser.add_argument('files', nargs='+')
parser.add_argument('-v', '--verbose', action='count', default=0)
parser.add_argument('--tag', action='append', default=[])

args = parser.parse_args()
print(args)
```

`type` 接受任意可调用对象，转换失败会由 argparse 报错；`choices` 做枚举校验。`nargs='+'` 至少一个、`'*'` 零个或多个、`'?'` 零或一个。`store_true` 是布尔开关，`count` 支持 `-vvv`，`append` 把重复出现的值收集成列表；3.9+ 可用 `BooleanOptionalAction` 自动生成 `--flag/--no-flag`。

### 2.3 子命令 subparsers

```python
import argparse
parser = argparse.ArgumentParser(prog='tool')
sub = parser.add_subparsers(dest='command', required=True)

init = sub.add_parser('init', help='初始化项目')
init.add_argument('--force', action='store_true')
run = sub.add_parser('run', help='运行项目')
run.add_argument('--port', type=int, default=8000)

args = parser.parse_args()
print(args.command, args.force if args.command == 'init' else args.port)
```

每个子命令有独立的参数集合，解析后通过 `dest` 判断走了哪一支。`required=True` 让不带子命令直接报错；更常见的写法是给每个子解析器 `set_defaults(func=...)`，解析完直接 `args.func(args)`，避免长串 `if/elif`。

## 3. 高频应用场景

### 3.1 环境变量作为默认值

```python
import argparse, os
parser = argparse.ArgumentParser()
parser.add_argument('--token', default=os.environ.get('API_TOKEN'))
args = parser.parse_args()
print(args.token)
```

CI 里通常通过环境变量注入密钥，命令行再覆盖。默认值可能被帮助文本或日志带出，密钥不应直接写进 `default`；更稳妥的是默认 `None`，启动时再检查并报错。

### 3.2 用 set_defaults 分发子命令

```python
import argparse
def cmd_init(args):
    print('init', args.force)

def cmd_run(args):
    print('run', args.port)

parser = argparse.ArgumentParser()
sub = parser.add_subparsers(required=True)
p_init = sub.add_parser('init')
p_init.add_argument('--force', action='store_true')
p_init.set_defaults(func=cmd_init)
p_run = sub.add_parser('run')
p_run.add_argument('--port', type=int, default=8000)
p_run.set_defaults(func=cmd_run)

args = parser.parse_args()
args.func(args)
```

`set_defaults(func=...)` 把处理函数挂到命名空间上，新增子命令时只需加一个解析器和默认函数，主流程不用改。函数签名统一接收 `args`，便于测试和复用。

### 3.3 包装成可安装命令

:::code-group

```py [mypkg/cli.py]
import argparse
def main(argv=None):
    parser = argparse.ArgumentParser(prog='mytool')
    parser.add_argument('--port', type=int, default=8000)
    return parser.parse_args(argv)
```

```toml [pyproject.toml]
[project.scripts]
mytool = "mypkg.cli:main"
```

:::

入口点调用 `main()` 时不传参数，`argv=None` 让 `parse_args()` 自动读取 `sys.argv[1:]`；测试里传 `['--port', '8001']` 就能绕过真实命令行。安装后 `mytool --help` 立即可用。

## 4. 高频属性与函数

[width(27,20,53)]

| API                   | 用途            | 要点与坑                             |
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

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 store_true 又写了 default=True 会怎样？

`store_true` 只在参数出现时存 `True`，不出现时用你给的默认值；默认值写成 `True`，开关就永远为真。要默认开启用 `store_false`，或直接用 `BooleanOptionalAction`（示例假设 `parser` 已创建）。

```python
parser.add_argument('--cache', action='store_true', default=True)  # 永远 True
# 改用：parser.add_argument('--cache', action='store_false')       # 默认 True，出现则 False
```

### 6.2 为什么参数解析失败时程序直接退出了？

`parse_args()` 遇到错误会打印用法并调用 `sys.exit(2)`，不会抛 `ValueError`。库代码或测试里应把 argv 作为参数传入，并捕获 `SystemExit`（示例假设 `import argparse` 且 `parser` 已创建）。

```python
try:
    args = parser.parse_args(['--port', 'abc'])
except SystemExit as e:
    print('退出码', e.code)   # 2
```

### 6.3 nargs='*' 的位置参数为什么吞掉了后面的选项？

可选的位置参数会贪婪匹配，和选项混排时容易产生歧义，出现 `unrecognized arguments`。把选项放在位置参数前面，或用 `parse_intermixed_args()`（3.7+），或把列表改成 `--files` 可选参数（示例假设 `parser` 已创建）。

```python
parser.add_argument('files', nargs='*')
parser.add_argument('--verbose', action='store_true')
parser.parse_args(['a.txt', '--verbose', 'b.txt'])  # b.txt 可能无法识别
```
