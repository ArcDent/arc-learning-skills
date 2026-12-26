<p align="center">
  <img alt="arc-learning-skills" src="https://capsule-render.vercel.app/api?type=waving&color=0:1F6FEB,100:8250DF&height=200&section=header&text=arc-learning-skills&fontSize=60&fontColor=FFFFFF&fontAlignY=35">
</p>

<p align="center">
  <img alt="把讲义和课件转成 markdown，提炼出能追回原文的概念清单，用问答、练习和引导式解题学会它" src="https://readme-typing-svg.demolab.com?font=Fira+Code&pause=1000&color=1F6FEB&center=true&vCenter=true&width=480&lines=%E6%8A%8A%E8%AE%B2%E4%B9%89%E5%92%8C%E8%AF%BE%E4%BB%B6%E8%BD%AC%E6%88%90+markdown;%E6%8F%90%E7%82%BC%E5%87%BA%E8%83%BD%E8%BF%BD%E5%9B%9E%E5%8E%9F%E6%96%87%E7%9A%84%E6%A6%82%E5%BF%B5%E6%B8%85%E5%8D%95;%E7%94%A8%E9%97%AE%E7%AD%94%E3%80%81%E7%BB%83%E4%B9%A0%E5%92%8C%E5%BC%95%E5%AF%BC%E5%BC%8F%E8%A7%A3%E9%A2%98%E5%AD%A6%E4%BC%9A%E5%AE%83">
</p>

<p align="center">
  <a href="#功能"><img alt="Skills：8 个" src="https://img.shields.io/badge/Skills-8_%E4%B8%AA-2ea44f?style=for-the-badge"></a>
  <a href="#快速开始"><img alt="快速开始：安装" src="https://img.shields.io/badge/%E5%BF%AB%E9%80%9F%E5%BC%80%E5%A7%8B-%E5%AE%89%E8%A3%85-0969da?style=for-the-badge"></a>
  <a href="arc-learning-map/assets/skeleton.md"><img alt="学习地图：查看" src="https://img.shields.io/badge/%E5%AD%A6%E4%B9%A0%E5%9C%B0%E5%9B%BE-%E6%9F%A5%E7%9C%8B-8250df?style=for-the-badge"></a>
</p>

<p align="center">
  <a href="https://skillicons.dev"><img alt="技术栈：Markdown、Python、HTML、CSS、JavaScript" src="https://skillicons.dev/icons?i=md,py,html,css,js"></a>
</p>

## 关于

arc-learning-skills 是一组 Claude Code skill，帮学生把一门课从讲义学到会做题。你把讲义和课件交给它，它先转成 markdown、提炼出概念清单，再打开本机学习工作台陪你做概念问答、出练习题、管漏洞、看进度，遇到不会的题回到对话里一步步引导你做出来。

每个 skill 都只在你用斜杠命令如 `/arc-distill` 点名时才启动，彼此不会互相调用，全程用中文交流。

## 功能

先用前两个 skill 把材料变成概念清单，之后运行 `/arc-dashboard` 打开本机学习工作台，问答、出题、漏洞和进度都在同一个网页里操作，对局则在对话里进行并同步到网页。所有学习记录都保存在自己电脑上，网页只监听本机地址，别人打不开。网页内置口试、讲义、实验台三种界面风格，还能切浅色或深色，右上角随时切换，不丢草稿和进度。

```text
arc-materials → arc-distill → ┬ arc-concept-quiz 网页概念问答
                              ├ arc-examiner 出练习题 → arc-socratic-drill 对话对局解题
                              ├ arc-gaps 网页漏洞清单
                              └ → arc-dashboard 学习工作台
```

- **材料入库** [`/arc-materials`](arc-materials/SKILL.md)：把 PDF、Office 文档、EPUB、图片和网页转成 markdown，存进课题的 `notes/` 并登记。默认交给 MinerU 云端解析，用不了或不想上传时，改走本地转换或看图转写。
- **提炼概念** [`/arc-distill`](arc-distill/SKILL.md)：从 `notes/` 里的 markdown 提炼定义、公式等概念，合并进课题的 `concepts.md`，再结合往年试卷和作业标出重点概念。每条都附原文摘录和出处，随时能追回原文。
- **概念问答** [`/arc-concept-quiz`](arc-concept-quiz/SKILL.md)：打开学习工作台的问答页，按概念出选择、填空，重点概念加一道简答，简答也能在对话里发手写照片作答。选择题和标准填空当场出结果，其余由 Claude 批改，答错的换个问法出订正题，状态和漏洞由脚本自动写回。当场答对先记为待复验，隔天复验通过才算掌握。
- **出练习题** [`/arc-examiner`](arc-examiner/SKILL.md)：打开练习页选条件或针对某条漏洞出题，也可以在对话里直接点名。题目写进 `problems/`，参考答案藏在 `.local/answers/`，只有对应的对局通关或认输后才能在网页里查看。
- **引导解题** [`/arc-socratic-drill`](arc-socratic-drill/SKILL.md)：在对话里接一道题开对局，可以直接打字或发手写照片，网页同步显示题目、步骤和结论。每轮先问你下一步怎么做，卡住最多给两级提示，你自己写出解题骨架才算通关。
- **漏洞清单** [`/arc-gaps`](arc-gaps/SKILL.md)：打开漏洞页直接新增、改写、删除漏洞，或点一下针对某条漏洞出练习题，在对话里说「帮我记一条」也能记。问答和对局里暴露的漏洞会自动写进同一份 `gaps.md`，旧记录里的漏洞行可以问过你再迁进来。
- **学习工作台** [`/arc-dashboard`](arc-dashboard/SKILL.md)：启动本机服务并打开网页首页，集中看今天该做什么、概念掌握进度、待补漏洞、练习题和对局同步画面，也可以导出一份只读的 `dashboard.html` 随时离线查看。
- **学习地图** [`/arc-learning-map`](arc-learning-map/SKILL.md)：在对话里列出每个 arc skill 管什么、怎么调用，并讲清三个做题类 skill 的区别。忘了该用哪个时，先看它。

## 快速开始

需要 [Node.js](https://nodejs.org) 22.20 以上。在终端里选一种装法运行：

```sh
# 全局安装：装进 ~/.claude/skills/，所有项目都能用
npx skills add ArcDent/arc-learning-skills -g -a claude-code -y

# 项目级安装：在你的学习仓库根目录运行，装进 .claude/skills/
npx skills add ArcDent/arc-learning-skills -a claude-code -y
```

`-a claude-code` 表示装给 Claude Code，`-y` 跳过安装过程中的提问，直接装全部 8 个。用 Codex、Cursor 等其他 agent 时，去掉 `-a claude-code`，按提示选择。

装好后，在学习仓库里把 `.local/` 加进 `.gitignore`。参考答案、token 和登记表都放在这里，别提交进 git：

```sh
echo "/.local/" >> .gitignore
```

然后在 Claude Code 里输入 `/arc-learning-map` 看速查表，或者直接用 `/arc-materials` 导入第一份讲义。看不到这些命令时，重开一次 Claude Code 会话。

以后更新或卸载：

```sh
npx skills update        # 更新项目级安装
npx skills update -g     # 更新全局安装
npx skills remove ArcDent/arc-learning-skills       # 卸载项目级安装
npx skills remove ArcDent/arc-learning-skills -g    # 卸载全局安装
```

项目级安装会在仓库根目录生成 `skills-lock.json`，记下装了哪些 skill，更新时要用到，别删。

网页服务要用 Python 3.9 以上，系统自带的就行。

材料转换还会用到：

- [uv](https://docs.astral.sh/uv/)：运行转换脚本，依赖在第一次运行时自动安装。
- [MinerU](https://mineru.net) 的 API token：PDF 和 Office 文档默认交给 MinerU 云端解析。没有 token 或不想上传时，`/arc-materials` 会改走本地转换或看图转写。
- `officecli`：转换 Excel 表格，或者不用 MinerU 处理 Office 文档时使用。

### 没装 Node 时手动安装

macOS 和 Linux 上用 git 克隆本仓库，再软链进去：

```sh
git clone https://github.com/ArcDent/arc-learning-skills.git ~/arc-learning-skills
mkdir -p ~/.claude/skills
ln -s ~/arc-learning-skills/arc-* ~/.claude/skills/
```

这样是全局安装。只想装进一个学习仓库，就把后两行的 `~/.claude/skills` 换成那个仓库里的 `.claude/skills`。以后更新只要运行 `git -C ~/arc-learning-skills pull`。

## 许可证

MIT 许可证，详见 [LICENSE](LICENSE)。

<p align="center">
  <img alt="" src="https://capsule-render.vercel.app/api?type=waving&color=0:1F6FEB,100:8250DF&height=120&section=footer">
</p>
