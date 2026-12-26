---
name: arc-dashboard
description: 启动本机学习工作台网页并守着处理网页发来的任务，也能导出只读的 dashboard.html。
disable-model-invocation: true
---

# arc-dashboard 学习工作台

打开学习工作台网页，概念问答、出练习题和漏洞都在网页里操作，对局在对话里做并在网页同步显示。数据格式、接口与全部命令见 `assets/data-contract.md`，待命与任务处理见 `assets/loop.md`。

## 铁律

1. **数字只认脚本输出**：不自己算进度、不补数、不估算，也不手改导出文件。
2. **只按协议调脚本**：启动服务、接任务、交结果和导出都调用 `scripts/arc.py`，不手写 `.local/arc/` 下的文件。

## 流程

1. **打开工作台**：在学习仓库根运行 `python3 "{arc-dashboard 路径}/scripts/arc.py" open`（Codex 建议加 `--no-browser`），报出打开的网址。哪个工具运行 `open`，就由哪个工具接管本次工作台任务并顶掉旧会话的后台等待。
2. **接单处理**：按 `assets/loop.md` 依 `open` 返回的 `mode` 分流处理。`auto` 模式（Claude Code、AGY）在后台起 `wait` 并结束本轮，醒来后处理并继续待命；`manual` 模式（Codex）不起 `wait`，提示学生在网页操作完回对话说一声「继续」后运行 `take` 领取处理。
3. **只导出不打开**：用户只想要只读文件时，运行 `python3 "{arc-dashboard 路径}/scripts/arc.py" export`。照脚本输出汇报产物路径，有跳过条目时逐条列出并说明回源文件按格式修正，然后停止。
4. **关闭服务**：用户要求关闭服务时运行 `python3 "{arc-dashboard 路径}/scripts/arc.py" stop`。
