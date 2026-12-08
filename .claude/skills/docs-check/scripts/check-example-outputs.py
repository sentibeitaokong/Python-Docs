#!/usr/bin/env python3
"""抽查 Python 示例里的输出注释是否和实际运行一致。

这是人工抽查工具，不挂 pre-commit：不同 Python 版本、平台仍可能有正常差异，
所以判定故意做得很保守，只报“确定对不上”的情况。

保守策略：
- 只运行不含外部副作用的代码块（文件、网络、进程、线程、随机、时间等直接跳过）；
- 只比较“看起来就是输出值”的注释，解释性中文注释直接跳过；
- 只有 print 注释数量与 stdout 行数完全一致时才逐行比较，避免循环/条件输出错位；
- 在临时目录、干净环境变量、5 秒超时里运行，避免污染工作区。

用法：
  python3 -I .claude/skills/docs-check/scripts/check-example-outputs.py
  python3 -I .claude/skills/docs-check/scripts/check-example-outputs.py \\
      'apps/docs/pythonBasics/standardLibrary/**/*.md'
"""

from __future__ import annotations

import glob
import io
import os
import re
import subprocess
import sys
import tempfile
import tokenize
from pathlib import Path

FENCE = re.compile(r"```(?:python|py)[^\n]*\n(.*?)```", re.S)

# 有这些内容的块不执行：副作用、并发、随机、时间、外部路径都可能让输出不稳定。
RISKY = re.compile(
    r"\b(subprocess|socket|urllib|http\.|requests|threading|asyncio|"
    r"multiprocessing|concurrent|time\.sleep|datetime\.now|date\.today|"
    r"random|os\.|shutil|tempfile|pathlib|sys\.exit|open\s*\(|input\s*\(|"
    r"glob\.|logging|uuid|secrets|getpass|webbrowser|urlopen|to_thread|"
    r"Popen|Queue|Event|Lock|while\s+True|sleep\s*\()"
)
CJK = re.compile(r"[一-鿿]")
SPLIT = re.compile(r"[，；。！？：（]")
# 输出值常见开头：字符串、数字、容器、True/False/None、构造器/类 repr
VALUE = re.compile(
    r"^(?:(?:b|r|u|br|rb)?['\"]|[-+]?\d|\[|\{|\("
    r"|(?:True|False|None)\b|[A-Za-z_]\w*\()"
)
KWARG = re.compile(r"^\w+=")


def repo_root() -> Path:
    p = Path(__file__).resolve()
    for parent in p.parents:
        if (parent / ".git").exists():
            return parent
    return p.parent


def expected_outputs(src: str) -> list[tuple[int, str]]:
    """找出 print 行尾“像输出值”的注释：[(行号, 期望输出)]。"""
    out: list[tuple[int, str]] = []
    lines = src.splitlines()
    try:
        tokens = list(tokenize.generate_tokens(io.StringIO(src).readline))
    except (tokenize.TokenError, IndentationError, SyntaxError):
        return out
    for tok in tokens:
        if tok.type != tokenize.COMMENT:
            continue
        row, col = tok.start
        code = lines[row - 1][:col]
        if not re.search(r"\bprint\s*\(", code):
            continue
        text = tok.string[1:].strip()
        if "..." in text:
            continue  # 省略写法（哈希、长列表）不比较
        # 解释性后缀通常从中文标点开始，取前面的输出部分
        text = SPLIT.split(text)[0].strip().rstrip(",;")
        if not text or CJK.search(text) or KWARG.search(text):
            continue
        english_sentence = " " in text and len(text) > 15
        if not (VALUE.search(text) or english_sentence):
            continue
        out.append((row, text))
    return out


def run_block(src: str, timeout: int = 5) -> subprocess.CompletedProcess[str]:
    env = {
        "PATH": os.environ.get("PATH", ""),
        "PYTHONIOENCODING": "utf-8",
        "LANG": "C.UTF-8",
    }
    with tempfile.TemporaryDirectory() as d:
        return subprocess.run(
            [sys.executable, "-I", "-c", src],
            cwd=d,
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout,
        )


def matches(want: str, got: str) -> bool:
    want, got = want.strip(), got.strip()
    if want == got:
        return True
    # 文档常用 'aa' 这种带引号写法表示字符串输出
    if len(want) >= 2 and want[0] == want[-1] and want[0] in "'\"":
        return got == want[1:-1]
    return False


def main(argv: list[str]) -> int:
    root = repo_root()
    patterns = argv or [
        str(root / "apps/docs/pythonBasics/standardLibrary/**/*.md")
    ]
    files: list[str] = []
    for pattern in patterns:
        files.extend(sorted(glob.glob(pattern, recursive=True)))

    total = checked = skipped = mismatches = 0
    for f in dict.fromkeys(files):
        text = Path(f).read_text(encoding="utf-8")
        for bi, src in enumerate(FENCE.findall(text), 1):
            total += 1
            if RISKY.search(src):
                skipped += 1
                continue
            expected = expected_outputs(src)
            if not expected:
                skipped += 1
                continue
            try:
                proc = run_block(src)
            except subprocess.TimeoutExpired:
                skipped += 1
                continue
            if proc.returncode != 0:
                skipped += 1
                continue
            actual = proc.stdout.splitlines()
            if len(actual) != len(expected) or any(" at 0x" in a for a in actual):
                skipped += 1
                continue
            checked += 1
            for (line_no, want), got in zip(expected, actual):
                if matches(want, got):
                    continue
                mismatches += 1
                print(f"{f} block {bi} line {line_no}: 期望 {want!r}，实际 {got!r}")

    print(
        f"\n共 {total} 个代码块，抽查 {checked}，跳过 {skipped}，"
        f"输出不一致 {mismatches}"
    )
    return 1 if mismatches else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
