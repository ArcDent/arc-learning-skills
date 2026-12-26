#!/usr/bin/env python3
"""把 web/ 里的样式和脚本拼成单文件 assets/workbench.html。"""
import re
from pathlib import Path

WEB = Path(__file__).resolve().parent
OUT = WEB.parent / "assets" / "workbench.html"
TOKEN = "__ARC_" + "DATA__"


def read(name: str) -> str:
    return (WEB / name).read_text(encoding="utf-8")


def inline_css(m: re.Match) -> str:
    css = re.sub(r"</(style)", r"<\/\1", read(m.group(1)), flags=re.I)
    return f"<style>\n{css}\n</style>"


def inline_js(m: re.Match) -> str:
    js = re.sub(r"</(script)", r"<\/\1", read(m.group(1)), flags=re.I)
    return f"<script>\n{js}\n</script>"


def main() -> None:
    html = read("index.html")
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', inline_css, html)
    html = re.sub(r'<script src="([^"]+)"></script>', inline_js, html)
    n = html.count(TOKEN)
    if n != 1:
        raise SystemExit(f"占位符数量应为 1，实际为 {n}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main()
