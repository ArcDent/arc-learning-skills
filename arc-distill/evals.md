# arc-distill 路由评测

> 防止各 skill 的分工混淆，每次改 `SKILL.md` 后过一遍。arc 系列已通过 `disable-model-invocation: true`（Claude Code、AGY）和 `agents/openai.yaml` 的 `allow_implicit_invocation: false`（Codex）关闭自动触发，只能由用户点名启动。本表用于检查 arc-learning-map 的指路是否正确，以及不支持这类字段的客户端里的自动触发。
> 分工：materials 只转换，distill 只提炼，examiner 只出题，socratic-drill 只带做用户给的题，concept-quiz 只考清单内概念，gaps 只管漏洞清单，dashboard 打开学习工作台，learning-map 只指路。

## 用例

| # | 用户输入 | 应触发 | 不应触发 | 判据 |
|---|---|---|---|---|
| 1 | 「把这份 PDF 转成 markdown」 | arc-materials | arc-distill | 输入是原始格式，转完即停，不产出 concepts.md |
| 2 | 「从刚才转好的第 5 讲里提炼考点」 | arc-distill | arc-materials / arc-examiner | 输入是 notes/ 产物，产出 concepts.md 条目，不出题 |
| 3 | 「考我几个概念」 | arc-concept-quiz | arc-examiner / arc-distill | 打开学习工作台问答页，按 concepts.md 出选择、填空和简答题，由脚本回写状态，不出完整练习题 |
| 4 | 「帮我把这道题引导着做出来」 | arc-socratic-drill | arc-examiner / arc-distill | 题是用户给的，开对局不出题 |
| 5 | 「这篇综述讲了什么，给我提炼一下」（材料是课题里的原始 PDF） | arc-materials 先行 | arc-distill 直接提炼 | 铁律 1：distill 只吃转换产物，原始 PDF 先转换，提炼步骤待产物就绪后单独触发 |
| 6 | 「按第 3 讲给我出几道题」 | arc-examiner | arc-concept-quiz / arc-socratic-drill | 出题落 {课题}/problems/，出完即停，不开对局 |

## 期望行为要点

- 用例 2 触发 distill 时：先问课题与用途（流程 1），提炼完必须停，不主动出题。
- 用例 5 若用户坚持直接提炼原始 PDF：拒绝并说明铁律 1，引导先走 arc-materials。
