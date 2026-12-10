---
outline: [2, 3]
---

# 虚拟环境 (Virtual Environments)

虚拟环境是绑定到某个 Python 解释器的独立 `site-packages` 目录。它让每个项目拥有自己的第三方依赖版本，避免“**装一个包，坏一堆项目**”，也让依赖清单可以复现。

> [!TIP] 相关阅读
> 模块、包与 `sys.path` 的查找顺序见 [模块与包](/pythonBasics/basic/modulesAndPackages)；标准库随解释器安装、不受虚拟环境影响，见 [标准库总览](/pythonBasics/standardLibrary/)；导入失败与异常链见 [异常处理](/pythonBasics/basic/exceptions)。

## 1. 为什么需要虚拟环境

系统自带的 Python 通常只有一个全局 `site-packages`。项目 A 要 `requests==2.31`，项目 B 要 `requests==2.32`，全局安装只能二选一；升级某个包还可能连带破坏其他项目的依赖。虚拟环境把依赖装进项目目录，问题就被限制在项目内部。

它解决三件事：

- **版本隔离。** 不同项目可以同时使用同一个包的不同版本。
- **环境可复现。** 依赖清单加锁定版本后，CI、同事和生产环境可以装出同一套包。
- **保护系统解释器。** 不往系统 Python 里装业务依赖，避免影响操作系统工具。

> [!NOTE]
> 虚拟环境隔离的是第三方包，不隔离标准库，也不隔离解释器本身。换 Python 版本要重建环境，旧的 `.venv` 不能直接复用。

## 2. venv：标准库自带

`venv` 从 Python 3.3 起随解释器提供，零依赖，行为最接近“**手工创建一套 `site-packages`**”。它只负责隔离环境，不负责依赖求解，也不生成锁文件。

### 2.1 创建与激活

用当前解释器创建环境，目录名习惯用 `.venv`。创建后必须激活，或者直接使用 `.venv/bin/python`：

```bash
# 在项目根目录创建
python3 -m venv .venv

# macOS / Linux
source .venv/bin/activate

# Windows PowerShell
.venv\Scripts\Activate.ps1

# Windows CMD
.venv\Scripts\activate.bat

# 退出环境
deactivate
```

激活的本质是修改 `PATH`，把 `.venv/bin`（Windows 下是 `.venv\Scripts`）放到最前面。确认当前解释器是否来自环境：

```bash
which python          # macOS / Linux，应指向 .venv/bin/python
where python          # Windows
python -c "import sys; print(sys.prefix)"
```

### 2.2 安装依赖与导出清单

激活后所有`pip`操作都只影响当前环境。推荐统一用`python -m pip`,确保调用的是当前解释器绑定的`pip`：

```bash
python -m pip install --upgrade pip
python -m pip install requests

# 导出当前环境的全部包（包括间接依赖）
python -m pip freeze > requirements.txt

# 在新环境里还原
python -m pip install -r requirements.txt
```

### 2.3 常用参数

```bash
python3 -m venv --clear .venv                 # 清空已有环境后重建
python3 -m venv --prompt shop .venv           # 自定义激活后的提示符
python3 -m venv --system-site-packages .venv  # 复用全局包，谨慎使用
python3 -m venv --upgrade-deps .venv          # 同时升级 pip/setuptools
```

### 2.4 特点与边界

- **优点**：零依赖、所有 Python 3.3+ 可用、不需要学习额外工具；删除环境就是删目录。
- **局限**：`pip freeze`不区分直接依赖和间接依赖，也没有真正的锁定语义;依赖解析较慢，冲突处理能力弱。
- **适用场景**：教学、脚本、依赖简单的小项目，或作为其他工具底层的环境实现。

### 2.5 搭配 pip-tools 锁定依赖

`venv` 本身不生成锁文件。需要把“**直接依赖**”和“**解析后的精确版本**”分开管理时，可以搭配 `pip-tools`：

```bash
python -m pip install pip-tools

# requirements.in 里只写直接依赖
echo 'requests>=2.32,<3' > requirements.in
pip-compile requirements.in -o requirements.txt   # 生成精确版本
pip-sync requirements.txt                         # 让环境与清单完全一致
```

> [!TIP]
> `pip-compile` 会生成带完整间接依赖的 `requirements.txt`；`pip-sync` 会删除清单外多装的包。这比 `pip freeze` 更适合需要复现的环境，但仍不如 `uv` / `poetry` 的锁文件完整。

## 3. virtualenv：更灵活的 venv

`virtualenv` 是 `venv` 之前就存在的第三方实现，后来两者互相借鉴。它支持更细的创建参数、可以指定任意解释器，创建速度通常也更快，因此仍被很多工具和团队使用。

### 3.1 安装与创建

```bash
# 推荐用 pipx 隔离安装命令行工具
pipx install virtualenv

cd shop
virtualenv .venv                    # 用默认 Python
virtualenv -p python3.12 .venv      # 指定解释器
source .venv/bin/activate           # 激活方式与 venv 一致
```

也可以不安装 CLI，直接用模块方式：`python -m virtualenv .venv`。

### 3.2 常用参数

```bash
virtualenv --clear .venv                  # 清空后重建
virtualenv --prompt shop .venv            # 自定义提示符
virtualenv --system-site-packages .venv   # 复用全局包
virtualenv --no-seed .venv                # 不安装 pip/setuptools 等种子包
```

> [!TIP]
> `virtualenv` 的 `--seeder`、`--no-seed` 等参数可以控制创建时预装哪些引导包；`venv` 对应的是 `--without-pip` 等较少的选择。

### 3.3 与 venv 的区别

[width(15,32,53)]

| 维度       | `venv`                     | `virtualenv`                           |
| :--------- | :------------------------- | :------------------------------------- |
| 来源       | Python 标准库              | 第三方包                               |
| 创建速度   | 一般                       | 通常更快，尤其是需要 seed 引导包时     |
| 解释器支持 | 当前解释器为主             | 可用 `-p` 指定其他解释器               |
| 参数       | 较少                       | 更多，适合自动化脚本和特殊需求         |
| 推荐场景   | 现代 Python 项目的默认选择 | 需要更多控制、兼容旧流程或追求创建速度 |

### 3.4 特点与边界

- **优点**：创建快、参数多、可指定解释器；与 `venv` 创建的目录结构兼容，激活和 `pip` 用法一致。
- **局限**：需要额外安装；多数现代项目用标准库 `venv` 已经足够，没必要为了“**更快**”多引入一个工具。
- **适用场景**：CI 中频繁创建环境、需要兼容旧 Python 或特殊 seed 配置的项目。

## 4. pipenv：Pipfile 与锁文件

`pipenv` 把虚拟环境和依赖管理合在一起：用 `Pipfile` 声明直接依赖，用 `Pipfile.lock` 锁定解析结果，命令会同时管理环境与包。它内部使用 `virtualenv` 创建环境。

### 4.1 安装与初始化

```bash
pipx install pipenv

cd shop
pipenv install --python 3.12      # 创建环境并生成 Pipfile
```

默认情况下，`pipenv` 把环境集中放在缓存目录。希望环境放在项目内时，设置环境变量：

```bash
export PIPENV_VENV_IN_PROJECT=1   # Windows: set PIPENV_VENV_IN_PROJECT=1
```

### 4.2 依赖、锁文件与执行

```bash
pipenv install requests           # 安装并写入 Pipfile
pipenv install --dev pytest       # 开发依赖
pipenv lock                       # 重新解析并生成 Pipfile.lock
pipenv sync                       # 按锁文件安装，不重新解析
pipenv sync --dev                 # 同时安装开发依赖

pipenv shell                      # 进入环境 shell
pipenv run python app.py          # 不激活，直接在环境里执行
pipenv --venv                     # 查看环境路径
pipenv --rm                       # 删除当前项目的环境
```

:::code-group

```toml [Pipfile]
[[source]]
url = "https://pypi.org/simple"
verify_ssl = true
name = "pypi"

[packages]
requests = "*"

[dev-packages]
pytest = "*"

[requires]
python_version = "3.12"
```

:::

> [!TIP]
> `Pipfile` 只记录直接依赖，`Pipfile.lock` 记录解析后的精确版本和哈希。CI 里用 `pipenv sync --dev` 还原，或在 `pipenv install` 时加 `--deploy`，锁文件过期就直接失败。

### 4.3 特点与边界

- **优点**：一个工具同时管环境和依赖；锁文件带哈希；区分开发依赖；命令直观。
- **局限**：解析和加锁速度较慢；环境默认不在项目内，排查时要先 `pipenv --venv`；不支持打包发布。
- **适用场景**：已有 `Pipfile` 的项目、依赖不复杂的应用；新项目通常优先 `uv` 或 `poetry`。

## 5. conda：数据科学与二进制依赖

`conda` 不只是 Python 环境管理器，它管理的是跨语言的二进制包。NumPy 背后的 MKL、CUDA 运行时、编译器等非 Python 依赖，都可以由 conda 一起安装和隔离。

### 5.1 安装与初始化

推荐安装 Miniconda:它只带 `conda` 和 Python，体积比 Anaconda 小，需要什么再装。安装后初始化shell：

```bash
conda --version
conda init zsh                   # bash 用户改成 conda init bash
conda config --set auto_activate_base false  # 不自动激活 base
conda update -n base -c defaults conda       # 升级 conda 自身
```

`conda init` 会修改 shell 配置，执行后需要重开终端；`auto_activate_base false` 可以避免每次打开终端都进入 `base` 环境。

### 5.2 环境管理

conda 的环境默认不放在项目目录，而是集中存放在 conda 的 `envs/` 下，通过名字或路径引用：

```bash
conda create -n shop python=3.12
conda create -n shop python=3.12 numpy pandas -c conda-forge
conda activate shop
conda deactivate

conda env list                  # 查看所有环境
conda info --envs               # 同上
conda env remove -n shop        # 删除环境
conda create -n shop-backup --clone shop   # 复制环境
```

`-n` 指定环境名，`-p` 可以直接指定目录；`conda activate` 依赖前面的 `conda init`。环境名只在 conda 内部使用，和项目目录没有绑定关系。

### 5.3 包管理与渠道

优先从 conda 渠道安装包；`conda-forge` 通常更新更快、包更全。只有 conda 没有的包再用 pip：

```bash
conda install numpy pandas                     # 安装到当前激活环境
conda install -c conda-forge polars           # 指定 conda-forge 渠道
conda install -n shop numpy=2.1               # 指定环境，并固定版本

conda search numpy                            # 搜索可用版本和渠道
conda list                                    # 列出当前环境已安装的包
conda update numpy                            # 升级指定包
conda remove numpy                            # 卸载包
conda clean --all                             # 清理包缓存和下载文件
```

渠道配置：

```bash
conda config --add channels conda-forge       # 添加 conda-forge 渠道
conda config --set channel_priority strict    # 优先使用排在前面的渠道
conda config --show channels                  # 查看当前渠道顺序
```

`channel_priority strict` 让 conda 优先使用排在前面的渠道，减少不同渠道同名包混装导致的冲突。渠道不是越多越好，通常只保留 `conda-forge` 和必要的私有源。

### 5.4 environment.yml 与复现

```bash
# 导出完整环境（含精确版本、构建号和平台信息）
conda env export > environment.yml

# 只导出你显式安装过的包，可读性更好
conda env export --from-history > environment.yml

conda env create -f environment.yml
conda env update -f environment.yml --prune   # 按文件更新，删除多余包
```

:::code-group

```yaml [environment.yml]
name: shop
channels:
  - conda-forge
dependencies:
  - python=3.12
  - numpy=2.1
  - pandas=2.2
  - pip
  - pip:
      - requests==2.32.3
```

:::

如果只关心当前平台的精确复现，还可以导出显式 URL 清单：

```bash
conda list --explicit > spec-file.txt
conda create -n shop --file spec-file.txt
```

### 5.5 在环境中运行命令

```bash
conda run -n shop python app.py   # 在 shop 环境里运行脚本，无需激活
conda run -n shop pytest          # 在 shop 环境里运行测试
```

### 5.6 conda 与 pip 混用

- 先装完所有 conda 包，再装 pip 包；始终用 `python -m pip`，确保装进当前环境。
- 不要把项目依赖装进 `base`，每个项目建独立环境。
- 混装后不要再用`conda install`大改依赖，否则求解器可能覆盖或卸载pip安装的包;需要大改时重建环境。
- `environment.yml` 里把 pip 包放在 `pip:` 子节点下，conda 会先装 conda 包，再执行 pip。

```bash
conda activate shop
conda install numpy pandas
python -m pip install requests
```

> [!WARNING]
> 在 conda 环境里用 pip 时，先装完所有 conda 包，再装 pip 包，并且始终用 `python -m pip`。混装后不要再用 `conda install` 大改依赖，否则求解器可能把 pip 安装的包覆盖或卸载。

### 5.7 特点与边界

- **优点**：能装非 Python 依赖，数据科学和深度学习生态成熟；环境切换不依赖当前目录；`conda-forge` 覆盖大量科学计算包。
- **局限**：体积大，依赖求解可能很慢；包生态与 PyPI 独立，同一环境混用 conda 和 pip 容易破坏依赖关系；没有原生的跨平台锁文件。
- **适用场景**：数据科学、机器学习、需要特定 CUDA/编译器的项目。

> [!TIP]
> 依赖求解太慢时，可以用 `mamba` 或 `micromamba`；它们兼容 conda 的包格式和大部分命令，求解速度更快。

## 6. uv：现代高速方案

`uv` 用 Rust 实现，把解释器安装、虚拟环境、依赖解析、锁文件和命令执行集中到一个工具里。它默认使用 `pyproject.toml` 声明依赖，并自动生成 `uv.lock`。安装和升级只需要一条命令：

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh  # 官方独立安装脚本（macOS / Linux）
brew install uv          # macOS（升级用 brew upgrade uv）
pipx install uv          # 跨平台，隔离安装（升级用 pipx upgrade uv）
uv self update           # 仅独立安装脚本支持由 uv 自己升级
```

### 6.1 初始化项目

```bash
uv init shop             # 默认创建应用项目

# 或者创建库项目 / 单文件脚本
uv init --lib mylib      # 库项目：src 布局 + 构建配置
uv init --script run.py  # 单文件脚本：内联依赖元数据
```

`uv init` 生成 `pyproject.toml`、`.python-version`、`README.md` 和入口文件；`--lib` 会额外配置构建后端，`--script` 适合只有一个文件的工具脚本。

### 6.2 管理 Python 版本

```bash
uv python install 3.12   # 下载并安装由 uv 管理的解释器
uv python list           # 查看本机可用版本
uv python pin 3.12       # 写入 .python-version
uv run python --version  # 验证项目使用的版本
```

`uv python install` 不依赖系统包管理器，下载的解释器由 uv 统一缓存；`uv python pin` 把版本写进项目，之后 `uv venv`、`uv run` 都会按这个版本创建或选择环境，不需要手动激活。

### 6.3 添加、删除与查看依赖

```bash
uv add requests                  # 写入 [project].dependencies
uv add --dev pytest              # 开发依赖，写入 dev 分组
uv add --group docs sphinx       # 自定义分组
uv add --optional plot pandas    # 可选依赖，extra 名为 plot
uv remove requests
uv tree                          # 查看依赖树
```

:::code-group

```toml [pyproject.toml]
[project]
name = "shop"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = ["requests>=2.32,<3"]

[dependency-groups]
dev = ["pytest>=8"]
docs = ["sphinx>=7"]
```

:::

`uv add` 会同时更新 `pyproject.toml`、`uv.lock` 和 `.venv`，不需要再手动 `pip install`。开发分组默认安装；可选依赖只在 `uv sync --extra plot` 或 `--all-extras` 时安装。

### 6.4 锁文件与同步

```bash
uv lock                          # 按 pyproject.toml 重新解析并写 uv.lock
uv lock --upgrade                # 升级所有依赖后重锁
uv lock --upgrade-package requests

uv sync                          # 让 .venv 与锁文件完全一致
uv sync --no-dev                 # 不安装 dev 分组
uv sync --extra plot             # 安装指定可选依赖
uv sync --all-extras             # 安装所有可选依赖
uv sync --locked                 # 锁文件必须最新，否则失败
uv sync --frozen                 # 直接按现有锁文件安装，不检查一致性
```

`uv sync` 会删除环境里多余、不在锁文件中的包，适合本地和 CI 复现。CI 里用 `--locked`：`pyproject.toml` 和 `uv.lock` 不一致时直接失败；`--frozen` 不检查一致性，适合确定锁文件不会再变的部署镜像。

### 6.5 运行命令与临时工具

```bash
uv run pytest                    # 运行前自动同步环境
uv run python app.py
uv run --with httpx python -c "import httpx; print(httpx.__version__)"

uvx ruff check .                 # 临时运行 CLI，不写入项目
uv tool install ruff             # 把 CLI 安装到 uv 的工具目录
uv tool list
```

`uv run` 会在项目环境里执行命令，并在依赖变化时自动同步；`--with` 为这一次执行临时加一个包，不修改 `pyproject.toml`。`uvx` 等价于 `uv tool run`，适合只跑一次的工具；需要长期使用时再 `uv tool install`。

### 6.6 与 pip / requirements.txt 互操作

```bash
uv pip install -r requirements.txt   # 在虚拟环境里安装
uv pip compile requirements.in -o requirements.txt
uv pip sync requirements.txt         # 让环境与清单完全一致

uv export --format requirements.txt -o requirements.txt  # 从 uv.lock 导出
```

`uv` 有两套使用方式：项目模式用 `uv add` / `uv sync`，以 `pyproject.toml` 和 `uv.lock` 为准；pip 模式用 `uv pip ...`，以 `requirements.txt` 为准。同一个项目里选一种，不要混用，否则 `uv pip install` 安装的包不会写进 `pyproject.toml` 和锁文件。

### 6.7 特点与边界

- **优点**：解析和安装速度极快；默认生成锁文件；能管理 Python 解释器版本；兼容 pip 工作流；`uv run` / `uvx` 省去手动激活。
- **局限**：需要额外安装；生态较新，团队要统一版本；项目模式和 pip 模式语义不同，不要混用。
- **适用场景**：新项目、Web 服务、CI、需要可复现环境又不想忍受慢解析的团队。

> [!TIP]
> CI 里用 `uv sync --locked` 而不是 `--frozen`：前者会校验锁文件是否最新，后者只按现有锁文件安装。已有 `requirements.txt` 的项目可以用 `uv pip install -r requirements.txt` 平滑过渡。

## 7. poetry：依赖管理与打包

`poetry` 同时管理虚拟环境、依赖和项目打包。它的强项是库项目：`pyproject.toml` 是单一事实来源，`poetry.lock` 锁定依赖，`poetry build` / `poetry publish` 负责发布。

### 7.1 安装与初始化

```bash
pipx install poetry          # 推荐用 pipx 隔离安装
poetry --version

poetry new shop              # 新建库项目
# 或者在已有目录里
poetry init
poetry env use python3.12    # 指定创建环境所用的解释器
```

默认情况下，poetry 把虚拟环境集中放在缓存目录；如果希望放在项目内，可以设置：

```bash
poetry config virtualenvs.in-project true
```

Poetry 2.x 使用 PEP 621 的 `[project]` 元数据；首次执行 `poetry install` 或 `poetry add` 时会自动创建虚拟环境。

### 7.2 依赖分组

```bash
poetry add requests                    # 添加主依赖，写入 [project].dependencies
poetry add --group dev pytest          # 添加 dev 分组依赖
poetry add --group docs sphinx         # 添加 docs 分组依赖
poetry remove requests                 # 移除依赖
poetry show --tree                     # 以树形展示依赖关系
poetry show --outdated                 # 查看可升级的包
```

:::code-group

```toml [pyproject.toml]
# 项目元数据
[project]
name = "shop"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = ["requests>=2.32,<3"]   # 主依赖

# 开发分组
[tool.poetry.group.dev.dependencies]
pytest = "^8.0"

# 文档分组
[tool.poetry.group.docs.dependencies]
sphinx = "^7.0"
```

:::

### 7.3 锁文件与同步

```bash
poetry lock                  # 根据 pyproject.toml 更新 poetry.lock
poetry lock --regenerate     # 忽略旧锁文件，从头解析
poetry sync                  # 按锁文件精确同步环境，会删除环境里不在锁文件中的包
poetry sync --without dev    # 不安装 dev 分组
poetry sync --only main      # 只安装主依赖
poetry install               # 安装锁文件中的依赖
poetry install --with docs   # 额外安装 docs 分组
poetry install --no-root     # 不安装项目自身，适合 Docker
```

### 7.4 环境与运行

```bash
poetry run pytest
poetry run python app.py
poetry env info --path       # 查看当前环境位置
poetry env activate          # 打印激活命令（2.0+）
eval $(poetry env activate)  # macOS / Linux 直接进入环境
poetry env remove --all      # 删除项目关联的所有环境
```

### 7.5 打包与发布

```bash
poetry check                 # 校验 pyproject.toml 格式
poetry check --lock          # 同时校验锁文件与 pyproject 一致
poetry build                 # 生成 dist/ 下的 sdist 和 wheel
poetry publish --dry-run     # 演练发布，不上传
poetry publish               # 上传到 PyPI
poetry publish --build       # 先构建再上传
```

发布前先在 PyPI 配置 token：

```bash
poetry config pypi-token.pypi "$PYPI_TOKEN"   # 从环境变量读取 token
```

Poetry 2.x 默认不再内置 `poetry export`；需要导出 `requirements.txt` 时安装插件：

```bash
poetry self add poetry-plugin-export
poetry export -f requirements.txt -o requirements.txt
```

### 7.6 特点与边界

- **优点**：依赖管理、锁文件、打包、发布一体化；对库项目的元数据和构建流程支持完整。
- **局限**：依赖解析相对较慢；虚拟环境默认不放在项目内，排查时要先 `poetry env info`；应用项目会觉得打包能力冗余。
- **适用场景**：需要发布到 PyPI 的库、长期维护的包、希望用一套工具覆盖开发到发布的项目。

## 8. 总结

[width(13,24,16,22,25)]

| 方案         | 环境隔离                     | 依赖声明           | 锁文件                       | 适用场景                             |
| :----------- | :--------------------------- | :----------------- | :--------------------------- | :----------------------------------- |
| `venv`       | 项目目录下的 `site-packages` | `requirements.txt` | 无（可配 `pip-tools`）       | 小项目、脚本、教学，零额外依赖。     |
| `virtualenv` | 项目目录下的 `site-packages` | `requirements.txt` | 无（可配 `pip-tools`）       | 需要更多创建参数、更快创建或旧流程。 |
| `pipenv`     | 默认集中管理，可配置到项目内 | `Pipfile`          | `Pipfile.lock`               | 已有 Pipfile、想要简单锁文件。       |
| `conda`      | 集中管理的独立环境           | `environment.yml`  | 无原生锁文件，可导出精确环境 | 数据科学、需要非 Python 二进制依赖。 |
| `uv`         | 自动创建项目内的 `.venv`     | `pyproject.toml`   | `uv.lock`，默认生成          | 新项目、Web 服务、CI，追求速度。     |
| `poetry`     | 独立虚拟环境，默认集中存放   | `pyproject.toml`   | `poetry.lock`                | 需要打包发布的库项目。               |

## 9. 常见问题 (FAQ) 与 避坑指南

### 9.1 激活后 `python` 还是系统版本，怎么办？

先确认激活命令是否生效，再看 `PATH` 和 `sys.prefix`。常见原因是激活了另一个环境，或终端开了新标签页但没重新激活。也可以绕过激活，直接用环境里的解释器：

```bash
echo $VIRTUAL_ENV        # 应指向项目下的 .venv
which python
.venv/bin/python -c "import sys; print(sys.prefix)"
```

### 9.2 为什么推荐 `python -m pip` 而不是直接写 `pip`？

`pip` 是一个独立可执行文件，可能来自系统或另一个环境；`python -m pip` 明确使用当前 `python` 对应的 pip 模块。两者指向不同解释器时，会出现“**装上了但导入不到**”的怪现象。

```bash
python -m pip --version
python -c "import sys; print(sys.executable)"
```

### 9.3 `.venv` 要提交到版本库吗？

不要。它包含平台相关的二进制和本机绝对路径，提交后体积大且不可移植。提交依赖声明、锁文件，把环境目录写进 `.gitignore`。

```gitignore
.venv/
__pycache__/
*.py[cod]
```

### 9.4 conda 环境里还能用 pip 吗？

可以，但顺序要正确：先用 conda 装完能装的包，再装 pip 包；始终用 `python -m pip`；混装后避免再用 `conda install` 大改依赖。能用 conda 渠道解决的，优先 conda。

```bash
conda install numpy pandas
python -m pip install requests
```

### 9.5 `venv` 和 `virtualenv` 怎么选？

现代 Python 直接用 `venv`；需要指定其他解释器、更多创建参数或更快创建时再用 `virtualenv`。两者创建出的环境结构基本一致，`pip` 和激活方式也相同，切换成本很低。

```bash
python3 -m venv .venv
virtualenv -p python3.12 .venv
```

### 9.6 `pipenv`、`poetry`、`uv` 怎么选？

- `pipenv`：已有 `Pipfile`，或想要“**环境 + 简单锁文件**”的一体化工具。
- `poetry`：库项目，需要打包和发布。
- `uv`：新项目、CI，优先速度和标准 `pyproject.toml`。

> [!TIP]
> 新项目优先 `uv`；需要发布到 PyPI 用 `poetry`；已有 Pipfile 的项目继续用 `pipenv` 即可。

### 9.7 如何删除一个环境？

删除环境就是删除对应的目录或让工具清理；删除后依赖需要重新安装：

```bash
rm -rf .venv                     # venv / virtualenv
conda env remove -n shop         # conda
pipenv --rm                      # pipenv
poetry env remove --all          # poetry
uv venv --clear                  # uv，清空并重建
```

### 9.8 `requirements.txt` 和锁文件有什么区别？

`pip freeze` 记录的是“**当前装了什么**”，包括间接依赖，但不区分直接依赖，也没有哈希；锁文件记录的是“**根据声明解析出的完整结果**”，通常带版本和哈希，能更可靠地复现环境。

```bash
python -m pip freeze > requirements.txt
uv lock                          # 生成 uv.lock
poetry lock                      # 生成 poetry.lock
```
