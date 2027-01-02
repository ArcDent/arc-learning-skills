<h1 align="center">arc-learning-skills</h1>

<p align="center">8 个学习 skill，帮学生把一门课从讲义学到会做题。</p>
<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

<p align="center"><img src="docs/images/flow-zh.svg" alt="流程图：arc-materials 把课程文件转成 markdown，arc-distill 提炼概念清单。在 arc-dashboard 打开的学习工作台里，arc-concept-quiz 逐个检验概念，隔天复验再答对就算已掌握。答错的记进 arc-gaps，arc-examiner 针对漏洞出练习题，做不出来就用 arc-socratic-drill 在对话里引导解题，新的漏洞再记回 arc-gaps。" width="100%"></p>

支持 Claude Code、Codex 和 Antigravity（AGY）。把讲义和课件交给这组 skill，先弄清自己懂了多少，再专门练不会的地方。每个 skill 都由你点名启动，彼此不互相调用。对话和工作台界面都是中文。

## 怎么运作

1. 用 `arc-materials` 把课程文件转成 markdown。
2. 用 `arc-distill` 提炼概念清单。每个概念都带原文摘录和出处，随时能翻回原文。
3. 用 `arc-concept-quiz` 在学习工作台做概念问答。当场答对先记为待复验，隔天再答对才算掌握。
4. 专门补不会的地方。概念问答里暴露的漏洞会记进 `arc-gaps`，`arc-examiner` 针对你挑的漏洞出练习题。做不出来就用 `arc-socratic-drill` 开对局，它会在对话里一步步引导你做出来。对局里新暴露的漏洞也会记回 `arc-gaps`，接着补下一轮。

## 8 个 skill

| Skill | 做什么 | 什么时候用 |
|---|---|---|
| [`arc-materials`](arc-materials/SKILL.md) | 把 PDF、Office 文档、EPUB、图片和网页转成 markdown。 | 拿到新的课程文件时。 |
| [`arc-distill`](arc-distill/SKILL.md) | 提炼定义、公式等概念，结合往年试卷和作业标出重点。 | 文件转完，想要一份概念清单时。 |
| [`arc-concept-quiz`](arc-concept-quiz/SKILL.md) | 出选择、填空和简答题并批改，更新每个概念的掌握状态。 | 想知道一个概念到底懂没懂时。 |
| [`arc-examiner`](arc-examiner/SKILL.md) | 出 1 到 5 道练习题，答案先藏起来。 | 想按范围、难度或某条漏洞练题时。 |
| [`arc-socratic-drill`](arc-socratic-drill/SKILL.md) | 在对话里一步步问你怎么做，最多提示两次，还卡住才讲解。打字或发手写照片都行。 | 有道题做不出来，又想自己做出来时。 |
| [`arc-gaps`](arc-gaps/SKILL.md) | 每门课一份漏洞清单，可以增、改、删。 | 想记一条漏洞，或挑一条来练时。 |
| [`arc-dashboard`](arc-dashboard/SKILL.md) | 打开学习工作台，也能导出只读的 `dashboard.html`。 | 想看今天该做什么、学到哪了时。 |
| [`arc-learning-map`](arc-learning-map/SKILL.md) | 列出每个 skill 管什么、怎么调用。 | 忘了该用哪个时。 |

## 学习工作台

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/workbench-dark.png">
    <img src="docs/images/workbench-light.png" alt="学习工作台首页，示例课题是量子力学：上方是开始今天概念问答的按钮，下方是已掌握、待复验、有误解和未测的概念数，以及还没补的漏洞" width="100%">
  </picture>
</p>

- 概念问答、练习题、漏洞和进度都在同一个网页里。对局在对话里做，网页只同步显示。
- 练习题的参考答案，要等对应的对局通关或认输后才能看。
- 哪个工具打开工作台，就由哪个工具出题和批改。Claude Code 和 AGY 会自动处理你在网页上提交的内容，用 Codex 时要回对话说一声「继续」。
- 可以导出只读的 `dashboard.html`，离线也能看。

## 快速开始

选你用的客户端，一次装好全部 8 个 skill：

<details open><summary>Claude Code</summary>

```sh
# 选一行运行：全局装到 ~/.claude/skills/，项目级装到 .claude/skills/
npx skills add ArcDent/arc-learning-skills -g -a claude-code -y
npx skills add ArcDent/arc-learning-skills -a claude-code -y
```
</details>

<details><summary>Codex</summary>

```sh
# 选一行运行：全局装到 ~/.agents/skills/，项目级装到 .agents/skills/
npx skills add ArcDent/arc-learning-skills -g -a codex -y
npx skills add ArcDent/arc-learning-skills -a codex -y
```
</details>

<details><summary>Antigravity（AGY）</summary>

```sh
# 选一行运行：全局装到 ~/.gemini/config/skills/，项目级装到 .agents/skills/
npx skills add ArcDent/arc-learning-skills -g -a antigravity -y
npx skills add ArcDent/arc-learning-skills -a antigravity -y
```
</details>

`-a` 指定客户端，`-y` 跳过确认直接装全部 8 个。用 Cursor 等其他客户端时，去掉 `-a ...` 按提示选。Codex 和 AGY 共用项目级目录 `.agents/skills/`，装一次就行。

在学习仓库里把 `.local/` 加进 `.gitignore`，免得把里面的参考答案、token 和登记表提交进 git：

```sh
echo "/.local/" >> .gitignore
```

按客户端对应的前缀依次启动：

| 客户端 | 命令前缀 | 首次使用顺序 |
|---|---|---|
| Claude Code / AGY | `/arc-...` | `/arc-materials` 导入讲义 → `/arc-distill` 提炼概念 → `/arc-dashboard` 打开工作台 |
| Codex | `$arc-...` | `$arc-materials` 导入讲义 → `$arc-distill` 提炼概念 → `$arc-dashboard` 打开工作台 |

Codex 第一次打开工作台时，沙箱可能会拦住本机服务，按提示放行一次就行。如果装完看不到这些命令，重开一次客户端会话。

## 需要准备什么

| 工具 | 什么时候用到 |
|---|---|
| [Node.js](https://nodejs.org) 22.20 以上 | 用 `npx skills` 安装时 |
| Python 3.9 以上 | 运行学习工作台，系统自带的就行 |
| [uv](https://docs.astral.sh/uv/) | 转换课程文件，依赖在第一次运行时自动安装 |
| [MinerU](https://mineru.net) 的 API token | 默认用来在云端解析 PDF 和 Office 文档，没有也能用 |
| `officecli` | 转换 Excel 表格，或者不用 MinerU 处理 Office 文档时 |

## 隐私

学习记录都存成你电脑上的文件，工作台只监听本机地址，别人打不开。

转换文件是例外。`arc-materials` 默认把 PDF、Word、PPT 和 HTML 文件上传到 MinerU 云端解析，上传前会列出文件，等你同意才传。你不同意，它就改用本地转换或看图转写。

## 更新和卸载

```sh
npx skills update        # 更新项目级安装
npx skills update -g     # 更新全局安装
npx skills remove ArcDent/arc-learning-skills       # 卸载项目级安装
npx skills remove ArcDent/arc-learning-skills -g    # 卸载全局安装
```

项目级安装会在仓库根目录生成 `skills-lock.json`，记下装了哪些 skill。更新时要用到，别删。

<details><summary>没装 Node 时手动安装</summary>

macOS 和 Linux 上用 git 克隆本仓库，再软链进去：

```sh
git clone https://github.com/ArcDent/arc-learning-skills.git ~/arc-learning-skills

# Claude Code（项目级换成 .claude/skills）
mkdir -p ~/.claude/skills
ln -s ~/arc-learning-skills/arc-* ~/.claude/skills/

# Codex（项目级换成 .agents/skills 或 .codex/skills）
mkdir -p ~/.codex/skills
ln -s ~/arc-learning-skills/arc-* ~/.codex/skills/

# Antigravity / AGY（项目级换成 .agents/skills）
mkdir -p ~/.gemini/config/skills
ln -s ~/arc-learning-skills/arc-* ~/.gemini/config/skills/
```

以后更新只要运行 `git -C ~/arc-learning-skills pull`。

</details>

## 许可证

采用 MIT 许可证，详见 [LICENSE](LICENSE)。
