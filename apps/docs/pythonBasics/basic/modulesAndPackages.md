---
outline: [2, 3]
---

# 模块与包 (Modules and Packages)

一个 `.py` 文件就是一个模块，一个带 `__init__.py` 的目录就是一个包。`import` 把代码拆成可复用的命名空间，也带来了搜索路径、相对导入、循环导入这些工程问题。

> [!TIP] 相关阅读
> 模块里的顶层代码与名字绑定见 [语法与变量](/pythonBasics/basic/syntaxAndVariables);导入失败会抛异常，见 [异常处理](/pythonBasics/basic/exceptions);包内的类与命名空间见 [类与实例](/pythonBasics/oop/classesAndInstances);企业级 `src` 目录分层、`pyproject.toml` 与容器化构建规范见 [Python 现代工程目录与规范](/pythonBasics/basic/projectStructure)。

## 1. 模块与 import 的几种写法

模块是 Python 的代码复用单位。导入时解释器执行模块顶层代码，把结果放进一个独立的命名空间；模块对象缓存在 `sys.modules`，同一进程里重复 `import` 不会再次执行。

[width(30,24,46)]

| 写法                    | 绑定到当前命名空间 | 说明                                     |
| :---------------------- | :----------------- | :--------------------------------------- |
| `import math`           | `math`             | 通过 `math.sqrt` 访问，命名冲突最少。    |
| `import numpy as np`    | `np`               | 起别名，长模块名常用。                   |
| `from math import sqrt` | `sqrt`             | 直接把名字拿进来，短但可能撞名。         |
| `from math import *`    | 所有公开名字       | 污染命名空间，只适合交互式探索。         |
| `import pkg.sub`        | `pkg`              | 需要再写 `pkg.sub`；子模块不会单独绑定。 |
| `import pkg.sub as sub` | `sub`              | 直接绑定子模块。                         |

```python
import math
from pathlib import Path
import json as js

print(math.sqrt(16))          # 4.0
print(Path('a.txt').suffix)   # .txt
print(js.dumps({'a': 1}))     # {"a": 1}
```

`from module import name` 会把名字**复制**到当前命名空间。之后模块内部重新绑定同名对象，不会影响已经导入的名字；但导入的是可变对象时，双方仍共享同一个对象。

```python
import math
from math import sqrt

math.sqrt = lambda x: -1  # 修改模块属性 将math.sqrt函数返回值变为-1
print(sqrt(4))            # 2.0，from 导入早已绑定原函数
```

> [!WARNING]
> `from x import *` 会跳过以下划线开头的名字（除非 `__all__` 显式包含），但你无法一眼看出某个名字来自哪里。生产代码里禁用星号导入。

## 2. 包、搜索路径与 `__pycache__`

包是带 `__init__.py` 的目录，可以嵌套子包。`__init__.py` 在包第一次被导入时执行，常用来做初始化或导出公开 API；空的也可以。没有 `__init__.py` 的目录在 Python 3 中可能被当作“**命名空间包**”，但常规项目建议保留该文件，行为更可预期。

```tree
shop/
├── __init__.py
├── models.py
├── cli.py
└── utils/
    ├── __init__.py
    └── money.py
```

### 2.1 `__init__.py` 的作用与常见内容

[width(20,30,50)]

| 作用           | 常见写法                                | 说明                                                    |
| :------------- | :-------------------------------------- | :------------------------------------------------------ |
| 标识普通包     | 留空文件即可                            | 让目录成为标准包，避免隐式退化为命名空间包。            |
| 收拢公开 API   | `from .models import Order` + `__all__` | 隐藏内部文件拆分，让外部直接 `from shop import Order`。 |
| 声明包级元数据 | `__version__ = '1.0.0'`                 | 统一暴露版本号等包级常量。                              |
| 轻量初始化     | 如挂载 `logging.NullHandler()`          | 仅在包首次导入时执行一次（缓存于 `sys.modules`）。      |

:::code-group

```py [shop/__init__.py]
# 1. 包级元数据
__version__ = '1.0.0'

# 2. 从子模块提升常用对象到包顶层，屏蔽内部目录结构
from .models import Order
from .utils.money import format_price

# 3. 明确声明对外公开的 API 列表
__all__ = ['Order', 'format_price', '__version__']
```

```py [main.py]
# 调用方直接从包顶层导入，不必关心 Order 和 format_price 位于哪个子文件
from shop import Order, format_price, __version__

print(__version__)       # 1.0.0
print(format_price(99))  # ¥99
```

:::

> [!TIP]
> `__init__.py` 应保持**极简、无重型副作用**（空文件完全合法）。不要在里面建数据库连接、发网络请求或写启动入口（入口放 `__main__.py`），否则只要 `import shop` 就会触发执行，还容易引发循环导入。

### 2.2 搜索路径与 `__pycache__`

导入时，Python 按 `sys.path` 的顺序查找模块。列表通常包括：脚本所在目录（`python script.py`）或当前目录（`python -m`）、`PYTHONPATH` 中的目录、标准库、`site-packages`。

```python
import sys

print(sys.path[0])  # 通常是最先搜索的目录
print(sys.modules['sys'] is sys)  # True，模块只加载一次
```

> [!TIP]
> `__pycache__/` 存放编译后的 `.pyc` 字节码，按解释器版本区分。它可以安全删除，下次运行会自动重建；设置环境变量 `PYTHONDONTWRITEBYTECODE=1` 或运行 `python -B` 可以禁用生成。

## 3. `__name__` 与主程序入口

每个模块都有 `__name__`。被别的模块导入时，它是模块的点分全名（如 `shop.models`）；被直接运行时，它是字符串 `'__main__'`。

```python
def main():
    print('hello from greet')


if __name__ == '__main__':
    main()
```

`python -m shop.cli` 把 `shop.cli` 当作 `__main__` 执行，但它会先按包规则导入 `shop`，因此相对导入可用；直接 `python shop/cli.py` 则没有包上下文。这也是“**模块化项目优先用 `-m` 启动**”的原因。

### 3.1 包的 `__main__.py`

包目录里放 `__main__.py`，`python -m shop` 就会执行它，适合把整个包做成命令行工具：

```tree
shop/
├── __init__.py
├── __main__.py
└── cli.py
```

:::code-group

```py [shop/__main__.py]
from .cli import main

main()
```

:::

入口逻辑放在 `__main__.py` 里，`__init__.py` 只负责导出公开 API，两者职责不要混。

## 4. 绝对、相对与循环导入

### 4.1 绝对导入与相对导入

绝对导入从项目根或已安装包的顶层写起，最清晰：

```py
from shop.models import Order
from shop.utils.money import format_price
```

相对导入用前导点表示当前包，两个点表示上一级，只在包内部有效：

:::code-group

```py [shop/cli.py]
from . import models
from .utils.money import format_price
```

:::

### 4.2 命名冲突与“**复制绑定**”

```py
from a import process  # 第一个 process
from b import process  # 覆盖前一个，前面的完全丢失

# 解决：模块限定或别名
import a
import b as other
a.process()
other.process()
```

`from module import CONFIG` 拿的是当时的值。模块后来执行 `CONFIG = {...}` 重新绑定，导入方仍指向旧对象。需要始终读最新值，就 `import module` 再 `module.CONFIG`。

### 4.3 循环导入

`a.py` 顶层导入 `b`，`b.py` 顶层又导入 `a`，导入到一半的模块还没执行完，另一头就来取名字，于是报 `ImportError: cannot import name ... from partially initialized module ... (most likely due to a circular import)`。

- **抽公共模块。** 把双方都依赖的部分移到 `common.py`，让依赖方向变成单向：`a.py` 和 `b.py` 都只依赖 `common.py`，彼此不再导入。

:::code-group

```py [common.py]
def helper():
    return '共享逻辑'
```

```py [a.py]
from common import helper

def build():
    return helper()
```

```py [b.py]
from common import helper

def run():
    return helper()
```

:::

- **延迟导入。** 把 `import` 放进函数体，调用时才执行，此时模块已经初始化完毕。

:::code-group

```py [a.py]
def build():
    from b import helper  # 调用时才导入
    return helper()
```

:::

- **只导入模块或仅用于类型。** 用 `import b` 而不是 `from b import X`，让名字在真正使用时才解析；只用于类型注解的导入放进 `TYPE_CHECKING` 守卫，运行时完全跳过。

:::code-group

```py [a.py]
import b

def build():
    return b.helper()
```

```py [shipping.py]
from typing import TYPE_CHECKING

if TYPE_CHECKING:  # 只给类型检查器看，运行时不导入
    from shop.models import Order


def ship(order: 'Order') -> None:
    ...
```

:::

> [!NOTE]
> 循环导入往往说明模块职责划分有问题。优先调整依赖方向，延迟导入是止血手段，不是长期架构。

## 5. 导出约定：`__all__` 与私有命名

`__all__` 是一个字符串列表，决定 `from module import *` 导出哪些名字，也向读者声明公开 API。它**不阻止**直接访问其他名字。

:::code-group

```py [shop/utils/money.py]
__all__ = ['format_price']   # 暴露子模块的方法或者属性

def format_price(amount: int) -> str:
    return f'¥{_round(amount)}'

def _round(amount: int) -> int:  # 单下划线：内部使用
    return round(amount)
```

:::

[width(22,46,32)]

| 写法 / 位置                | 作用                                     | 说明                               |
| :------------------------- | :--------------------------------------- | :--------------------------------- |
| 单下划线 `_name`           | 约定内部使用，`import *` 会跳过。        | 非访问控制，仍可显式导入。         |
| 双下划线 `__name`          | 类内触发名称改写（`_ClassName__name`）。 | 用于防子类覆盖，并非访问控制。     |
| `__init__.py` 写 `__all__` | 收拢子模块的公开 API。                   | 提供稳定包入口，屏蔽内部目录结构。 |

## 6. 常见问题 (FAQ) 与 避坑指南

### 6.1 `from module import name` 之后，为什么修改 `module.name` 不影响已导入的 `name`？

`from ... import` 是把模块里的名字复制到当前命名空间，两边各自绑定；之后模块里重新赋值只改变模块自己的名字。需要跟随变化就 `import module` 再用 `module.name` 访问。

```python
import math
from math import sqrt

math.sqrt = lambda x: -1
print(sqrt(4))  # 2.0，导入时已经绑定了原函数
```

### 6.2 为什么直接运行包里的文件会报 `attempted relative import with no known parent package`？

相对导入依赖 `__package__`，直接 `python pkg/module.py` 时该文件是 `__main__`，没有包上下文。要么从项目根目录用 `python -m pkg.module`，要么在入口文件里改用绝对导入。

```shell
python -m shop.cli    # 有包上下文，相对导入可用
python shop/cli.py    # 没有包上下文，相对导入报错
```

### 6.3 一个模块为什么会被执行两次？

同一个文件既作为脚本运行（`__name__ == '__main__'`）又被别的模块以模块名导入时，会在 `sys.modules` 里存在两份，模块级代码执行两次。把副作用放进 `if __name__ == '__main__':`，运行方式统一用 `python -m`。

:::code-group

```py [greet.py]
if __name__ == '__main__':
    main()
```

:::

### 6.4 `__all__` 能阻止外部访问私有名字吗？

不能。`__all__` 只控制 `from module import *` 时导出哪些名字；单下划线 `_name` 是约定，双下划线会触发名称改写，但它们都不是访问控制。真正的隔离靠模块和包的边界。

:::code-group

```py [utils.py]
__all__ = ['format_price']  # 仅约束 from utils import * 的导出范围

def format_price(amount):
    return f'¥{amount:.2f}'

def _round(amount):  # 单下划线仅表示内部约定，并非私有访问限制
    return round(amount)
```

```py [main.py]
# 1. 星号导入受 __all__ 限制：只导入 format_price，_round 不会被导入
from utils import *
print(format_price(9.9))  # ¥9.90
# _round(9.9)             # NameError: name '_round' is not defined

# 2. 显式导入或模块属性访问不受 __all__ 阻止：_round 依然可以直接访问
from utils import _round
import utils
print(_round(9.9))        # 10
print(utils._round(9.9))  # 10
```

:::
