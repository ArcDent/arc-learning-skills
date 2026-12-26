# 对局范例

一场完整对局在对话里长什么样，以曾谨言《量子力学教程》习题 3.11 为例：两个大步，第 1 步卡过一次。规则见 `SKILL.md` 与 `plan-format.md`，本文件只做参照，不参与流程。

## 题目

利用不确定度关系估算谐振子的基态能量。

来源：`量子力学/notes/2026-10-16-量子力学作业3-力学量用算符表达原题.md`，习题 3.11。

## 计划文件

摸底批完后写入 `.local/drill-plans/2026-10-17-不确定度估算谐振子基态能量.md`，只给 Claude 看：

```markdown
# 计划：不确定度估算谐振子基态能量

- 对局文件：量子力学/drills/2026-10-17-不确定度估算谐振子基态能量.md

| 步 | 做什么 | 核对要点 | 状态 |
|---|---|---|---|
| 1 | 把能量写成 $\Delta x$、$\Delta p$ 的函数 | $H$ 由 $x$、$p$ 决定，选 $\Delta x\,\Delta p\ge\hbar/2$；基态 $\bar x=\bar p=0$，$\overline{x^2}=(\Delta x)^2$、$\overline{p^2}=(\Delta p)^2$ | 通过 |
| 2 | 用不确定度关系求下界 | $E\ge\hbar\omega/2$，与精确解一致 | 通过 |

第 1 步在第 2 轮给过一级提示：平均值换成方差。
```

## 对话过程

### 第 1 轮：摸底

开局运行 `python3 {arc-dashboard 路径}/scripts/arc.py drill start` 建局，在对话里提问：

**Claude**：这题求什么、已知什么、哪个词是关键条件？再说说你打算怎么入手，联想到什么方法或公式。没思路就说「没思路，卡在读题」。

**学生**：求谐振子基态能量，关键条件是不确定度关系。想不出来，只感觉跟 $\Delta E\,\Delta t$ 有关。

先运行 `python3 {arc-dashboard 路径}/scripts/arc.py drill add <id>` 只记 `answer`，写好计划文件后，再在对话里回话并调用 `drill add <id>` 记下摸底结论、`steps: 2`、`fold` 和第 1 步问题：

**Claude**：摸底结论如下：
- 可用联想：无
- 存疑联想：用 $\Delta E\,\Delta t$ 入手，第 1 步批改时裁决
- 空白：能量和哪些量挂钩、不确定度怎么代进能量

进入第 1 步。要用不确定度关系估能量，第一步你打算做什么？先说打算和理由，再动手写出来。

### 第 2 轮：第 1 步，触发一级提示

**学生**：先写出哈密顿量 $H=\dfrac{p^2}{2m}+\dfrac12 m\omega^2x^2$，能量由 $p$ 和 $x$ 决定，所以该用 $\Delta x\,\Delta p\ge\hbar/2$。但 $E$ 里是 $\overline{p^2}$、$\overline{x^2}$，不知道怎么换成 $\Delta p$、$\Delta x$。

先记 `answer`，想好后回话并调用 `drill add <id>` 记 `verdict`、`hint` 和重问 `ask`：

**Claude**：打算对了，选 $\Delta x\,\Delta p$ 的理由是 $H$ 由 $x$、$p$ 决定。你摸底想到的 $\Delta E\,\Delta t$ 约束的是能量散布，和能量本身不同，这里用不上。现在卡在把平方平均换成方差。

提示：$(\Delta x)^2$ 按定义和 $\overline{x^2}$ 差一项，想想那一项在基态等于多少。

看提示后接着做：打算怎么把 $\overline{x^2}$、$\overline{p^2}$ 换掉？写出理由和换完的 $E$。

### 第 3 轮：第 1 步通过

**学生**：$(\Delta x)^2=\overline{x^2}-\bar x^2$。基态是偶函数，$\bar x=\bar p=0$，所以 $E=\dfrac{(\Delta p)^2}{2m}+\dfrac12 m\omega^2(\Delta x)^2$。

先记 `answer`，回话并调用 `drill add <id>` 记 `verdict`、`fold` 和第 2 步 `ask`：

**Claude**：第 1 步走通。手上有这个 $E$ 和 $\Delta x\,\Delta p\ge\hbar/2$，下一步打算怎么得到基态能量的估计？先说打算，再算出来。

### 第 4 轮：第 2 步通过

**学生**：用 $a^2+b^2\ge 2ab$ 把两项合起来，再代不确定度关系：$E\ge\omega\,\Delta x\,\Delta p=\dfrac{\hbar\omega}{2}$。

先记 `answer`，回话并调用 `drill add <id>` 记 `verdict`、`fold` 和终局 `ask`：

**Claude**：第 2 步走通，用均值不等式比求极小值更短。最后一个 $=$ 应为 $\ge$，算笔误，照常判对。

进入终局，请完成两件事：
1. 回头看整道题，用 3 到 5 行写出解题骨架，每行一步说清做什么、为什么。
2. 小检查：某个态 $\bar x=a\ne0$，$\overline{x^2}=b$，$(\Delta x)^2$ 等于多少？

### 第 5 轮：终局，写骨架并通关

**学生**：
1. 骨架：
   - 写出 $H$，能量由 $x$、$p$ 决定，所以用 $\Delta x\,\Delta p\ge\hbar/2$。
   - 基态 $\bar x=\bar p=0$，把 $\overline{x^2}$、$\overline{p^2}$ 换成 $(\Delta x)^2$、$(\Delta p)^2$。
   - 均值不等式加不确定度关系，得 $E\ge\hbar\omega/2$，下界就是基态能量的估计。
2. $b-a^2$

先记 `answer`，再调用 `drill add <id>` 传 `verdict` 和 `end`，其中 `state` 为 `passed`，`bones` 填入三行定稿骨架，`text` 写「用 $\Delta E\,\Delta t$ 入手验证为错；用了 1 次提示，两个大步都由学生自己提出，骨架完整」，`gaps` 记入第 1 步卡住的方差换算漏洞：

**Claude**：骨架三步完整，小检查也对，通关。本场用了 1 次提示，已把「没想到用方差把平方平均换掉」记进漏洞清单。
