---
outline: [2, 3]
---

# 子进程 (subprocess)

`subprocess` 从 Python 启动外部程序，用参数列表传参，并控制标准输入输出、退出码、环境变量和工作目录。它默认不经过 shell，能避免大部分命令注入；只有确实需要管道、通配符等 shell 特性时才显式开启。

> [!TIP] 相关阅读
> 环境变量与进程信息见 [操作系统接口](/pythonBasics/standardLibrary/filesAndSystem/os)；脚本参数 `sys.argv` 见 [系统相关参数](/pythonBasics/standardLibrary/filesAndSystem/sys)；拼接路径用 [路径操作](/pythonBasics/standardLibrary/filesAndSystem/pathlib)。

## 1. 模块概览

很多任务已经有成熟的外部工具：`git`、`ffmpeg`、`docker`、系统监控命令。`subprocess` 负责启动它们、传参、收集输出和判断成败，替代了旧的 `os.system()` 和 `os.popen()`。

核心接口只有两个：`subprocess.run()` 启动、等待、收集结果，适合一次性命令，返回 `CompletedProcess`；`subprocess.Popen()` 不阻塞，自己管理管道、输入和等待，适合长时间运行或需要流式读输出的程序。

`check=True` 让非零退出码抛 `CalledProcessError`，`timeout` 到期抛 `TimeoutExpired`，两者都定义在本模块。`PIPE`、`DEVNULL`、`STDOUT` 是特殊的流常量。

**该用**：调用外部工具、复用已有 CLI、隔离不稳定的原生程序。**别用**：纯 Python 能完成的工作（多一层进程更慢更难调试）、需要交互式终端（用 `pexpect` 等第三方库）、盲目 `shell=True` 拼字符串。

[width(18,26,56)]

| 接口      | 适用场景         | 特点                                     |
| :-------- | :--------------- | :--------------------------------------- |
| `run()`   | 一次性命令       | 阻塞直到结束，返回退出码与输出           |
| `Popen()` | 长任务、流式输出 | 手动读写管道、`wait()` / `communicate()` |

> [!NOTE]
> 本站的「运行」按钮使用浏览器内的 Pyodide，不提供启动真实子进程的能力。下面的示例请在本地 Python 环境中运行。

## 2. 基础使用

### 2.1 run 与退出码

```python
import subprocess

# 参数用列表传，每个元素是一个独立的 argv
result = subprocess.run(['echo', 'hello'])   # 不经过 shell，参数原样传递
# returncode 为 0 表示命令成功
print(result.returncode)   # 0
# args 保留实际传入的参数列表
print(result.args)         # ['echo', 'hello']
```

`run()` 默认继承父进程的 stdin/stdout/stderr，所以输出直接出现在终端。参数列表的每个元素是独立的 argv，元素里的空格不会被再次拆分，这是它与 shell 字符串最本质的区别。

### 2.2 捕获输出、检查退出码与超时

```python
import subprocess
# run 阻塞到进程结束，返回 CompletedProcess
result = subprocess.run(
    ['python', '-c', 'print("你好")'],   # -c 让 Python 执行这段代码
    capture_output=True,   # 等价于 stdout=PIPE, stderr=PIPE
    text=True,             # 解码为 str，跨平台建议再显式指定 encoding='utf-8'
    check=True,            # 非 0 退出码抛 CalledProcessError
    timeout=10,            # 超时杀进程并抛 TimeoutExpired
)
# stdout 是捕获到的标准输出，strip 去掉末尾换行
print(result.stdout.strip())   # 你好
print(result.stderr)           # 空字符串
```

`check=True` 只在需要“**失败即中断**”时使用；想自己处理不同退出码就保持默认，读取 `returncode`。被信号杀死的进程，`returncode` 是负数（如 `-9`）。`timeout` 到期会先终止子进程，再抛异常，捕获后可以读取部分输出。

### 2.3 Popen 与 communicate

```python
import subprocess
# Popen 启动后立即返回，不阻塞等待进程结束
proc = subprocess.Popen(
    ['python', '-c', 'import sys; print(sys.stdin.read().upper())'],
    # PIPE 表示由父进程通过管道提供 stdin/stdout
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    text=True,
)
# communicate 写入输入并读回输出，返回 (stdout, stderr)
out, err = proc.communicate('hello\n', timeout=5)
# returncode 为 0，out 是子进程转成大写后的文本
print(proc.returncode, out)   # 0 HELLO
```

`communicate()` 会同时写 stdin、读 stdout 和 stderr，等待进程结束，是“**有管道又要等退出**”的标准做法。直接 `wait()` 而不读管道，输出一大就会把管道缓冲区写满，双方互相等待形成死锁。

## 3. 高频应用场景

### 3.1 调用 git 并解析输出

```python
import subprocess
# 列表参数逐项传给 git，不需要经过 shell
rev = subprocess.run(
    ['git', 'rev-parse', '--short', 'HEAD'],
    cwd='.',   # 当前仓库根目录
    capture_output=True, text=True, check=True,
)
# stdout 末尾带换行，strip 去掉首尾空白
print(rev.stdout.strip())
```

用 `cwd` 指定工作目录，不要用 `cd xxx && git ...`；需要合并 stderr 时传 `stderr=subprocess.STDOUT`，否则错误信息在另一条管道里。

### 3.2 用管道连接两个进程

```python
import subprocess

# 第一个进程把输出写进管道
p1 = subprocess.Popen(['ps', 'aux'], stdout=subprocess.PIPE)
# 第二个进程从 p1 的管道读输入，相当于 shell 里的 |
p2 = subprocess.Popen(
    ['grep', 'python'], stdin=p1.stdout,
    stdout=subprocess.PIPE, text=True,
)
# 关闭父进程持有的读端，让管道能正常结束
p1.stdout.close()          # 关闭本进程持有的读端
# communicate 等待 p2 结束；_ 表示忽略 stderr
out, _ = p2.communicate()
# 打印 grep 过滤后的结果
print(out)
```

这比 `shell=True` 拼 `ps aux | grep python` 安全，但必须逐个等待进程；只调用 `p2.communicate()` 时，`p1` 仍可能留下僵尸，必要时再 `p1.wait()`。

### 3.3 流式读取与环境变量

```python
import os, subprocess

# {**a, **b} 合并字典，新键会覆盖旧键
env = {**os.environ, 'LANG': 'C.UTF-8'}   # 合并而不是替换整个环境
# Popen 支持上下文管理器，退出时关闭管道并等待子进程
with subprocess.Popen(
    ['ping', '-c', '3', '127.0.0.1'],
    stdout=subprocess.PIPE, text=True, env=env,
) as proc:
    # 逐行迭代管道输出，适合流式处理
    for line in proc.stdout:
        # rstrip 去掉行尾换行后再打印
        print('LOG', line.rstrip())
```

逐行读取适合日志和进度，但迭代 `stdout` 会阻塞到下一行；如果同时产生大量 stderr，必须用线程分别读或用 `communicate()`，否则缓冲区写满同样会死锁。`Popen` 的上下文管理器退出时会关闭管道并等待子进程。

## 4. 高频属性与函数

[width(26,20,54)]

| API                  | 用途            | 返回值与常见坑                                                      |
| :------------------- | :-------------- | :------------------------------------------------------------------ |
| `run(args, ...)`     | 执行并等待      | 返回 `CompletedProcess`，默认不检查退出码                           |
| `Popen(args, ...)`   | 启动不等待      | 必须 `wait()` / `communicate()`，否则可能僵尸                       |
| `check_output()`     | 只取 stdout     | 非零退出码抛异常，等价于 `run(..., check=True, stdout=PIPE).stdout` |
| `check_call()`       | 只关心成功      | 失败抛异常，成功返回 0                                              |
| `CompletedProcess`   | 结果对象        | `args`、`returncode`、`stdout`、`stderr`                            |
| `PIPE` / `DEVNULL`   | 管道 / 丢弃     | 用 PIPE 就必须读，否则死锁                                          |
| `communicate(input)` | 写输入并读输出  | 避免管道死锁的首选                                                  |
| `returncode`         | 退出状态        | 负数表示被信号终止                                                  |
| `timeout`            | 超时限制        | 到期杀进程，抛 `TimeoutExpired`                                     |
| `shell=True`         | 交给 shell 解析 | 有注入风险，只传固定字符串                                          |
| `env` / `cwd`        | 环境与目录      | `env` 是整体替换，记得合并 `os.environ`                             |
| `text` / `encoding`  | 文本模式        | 跨平台显式指定 `encoding='utf-8'`                                   |

## 5. 总结

- 一次性命令用 `run()`，长任务或流式输出用 `Popen()`；纯 Python 能完成的不要起进程。
- 参数一律用列表传递；`shell=True` 只用于固定命令字符串，绝不拼接用户输入。
- 用了 `PIPE` 就要读取，`communicate()` 最省心；子进程必须 `wait()` / `communicate()`，否则可能留下僵尸。
- 退出码不会自动报错，需要失败即中断就加 `check=True`。

> [!TIP] 选型建议
> 只需执行一条外部命令用 `run()`；需要持续读写或长驻进程用 `Popen()`；纯 Python 能完成的任务不要起子进程。

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 shell=True 拼接用户输入有什么风险？

shell 会把 `;`、`|`、`$()` 当成语法执行，用户输入可以注入任意命令。能用列表参数就不要用 shell。

```python
import subprocess; name = 'a; echo injected'   # 分号把两条语句写在一行
# 列表参数不经 shell，分号只是文件名的一部分
subprocess.run(['ls', name])              # 安全：整体是一个参数
# f-string 拼出的字符串交给 shell，分号被当成命令分隔符
subprocess.run(f'ls {name}', shell=True)  # 危险：又执行了 echo
```

### 6.2 为什么 Popen 加了 stdout=PIPE 后 wait() 卡住？

管道缓冲区有限，子进程写满后阻塞，父进程却在 `wait()`，双方永远等不到对方。用 `communicate()` 或持续读走输出。

```python
import subprocess
# 子进程一次输出约 200 KB，远超管道缓冲区
p = subprocess.Popen(['python', '-c', 'print("x" * 200_000)'], stdout=subprocess.PIPE)
# wait 只等退出不读管道，写满后双方互相等待
# p.wait()        # 错误：输出填满缓冲区后永久阻塞
# communicate 边读边等，避免死锁
p.communicate()   # 正确：一边读一边等
```

### 6.3 命令失败了为什么没有异常？

`run()` 默认只返回 `CompletedProcess`，非零退出码不会抛异常，脚本会带着错误继续往下跑。

```python
import subprocess; r = subprocess.run(['false'])   # false 命令总是以 1 退出
# 默认不检查退出码，所以脚本会继续往下执行
print(r.returncode)                    # 1，但不报错
# check=True 才会把非零退出码变成异常
subprocess.run(['false'], check=True)  # CalledProcessError
```
