---
name: arc-dashboard
description: 启动本机学习工作台网页并守着处理网页发来的任务，也能导出只读的 dashboard.html。
disable-model-invocation: true
---

# arc-dashboard 学习工作台

打开学习工作台网页，概念问答、出练习题和漏洞都在网页里操作，对局在对话里做并在网页同步显示。

下文的 `arc.py` 都指 `python3 "{本 skill 路径}/scripts/arc.py"`，执行时写全，在学习仓库根运行。

## 铁律

1. **数字只认脚本输出**：不自己算进度、不补数、不估算，也不手改导出文件。
2. **只按协议调脚本**：启动服务、接任务、交结果和导出都调用 `arc.py`，不手写 `.local/arc/` 下的文件。

## 流程

1. **打开并接单**：按 `assets/loop.md` 打开工作台，不带页名，报出网址，再接管并处理网页发来的任务。
2. **只导出不打开**：用户只想要只读文件时，运行 `arc.py export`。照脚本输出汇报产物路径，有跳过条目时逐条列出并说明回源文件按格式修正，然后停止。
3. **关闭服务**：用户要求关闭服务时运行 `arc.py stop`。

改脚本、接口或记录格式前读 `assets/data-contract.md`，改网页接口再读 `assets/web-api.md`。
