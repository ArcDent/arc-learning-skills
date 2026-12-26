# arc 系列静态骨架

arc-learning-map 的静态数据：只有流程顺序或易混关系变化时才改本文件，新增 `arc-*` skill 无需改。

## 流程顺序

```
arc-materials → arc-distill → ┬ arc-concept-quiz 网页概念问答
                              ├ arc-examiner 出练习题 → arc-socratic-drill 对话对局解题
                              ├ arc-gaps 网页漏洞清单
                              └ → arc-dashboard 学习工作台
```

支线说明：
- 入库与提炼：`materials` 把新材料转成 markdown，`distill` 提炼成概念清单 `concepts.md` 并标出重点概念。
- 学习工作台：运行 `/arc-dashboard`（Codex 中为 `$arc-dashboard`）在同一网页做概念问答、出练习题、管漏洞和看进度，也可用 `arc-concept-quiz`、`arc-examiner`、`arc-gaps` 直达对应页。哪个工具打开工作台，就由哪个工具接管后续出题和批改。
- 对局与记录：拿练习题用 `/arc-socratic-drill`（Codex 中为 `$arc-socratic-drill`）在对话里开对局，支持手写照片并同步到网页。所有记录由脚本维护，三条支线靠 `concepts.md` 的概念编号如 `D-012` 对上。

## 使用场景

按流程位置写死。

| skill | 什么时候用 |
|---|---|
| arc-materials | 拿到新材料想入库时，常见 PDF、讲义、图片、EPUB |
| arc-distill | 材料转完 markdown 后想提炼概念清单并标出重点概念时 |
| arc-concept-quiz | 想打开网页做概念问答、检验概念懂没懂时 |
| arc-examiner | 想打开练习页或在对话里出一批练习题时 |
| arc-socratic-drill | 有一道题做不出来，想在对话里被引导着做时 |
| arc-gaps | 想打开漏洞页或在对话里补记、改写、删除漏洞时 |
| arc-dashboard | 想打开学习工作台总览进度、处理任务或导出只读页时 |

## 易混区别

三个都和「做题」有关，按目的区分。

| skill | 一句话区别 |
|---|---|
| arc-concept-quiz | 在学习工作台网页里按概念出选择、填空和简答题，判概念懂没懂，脚本自动改 `concepts.md` 状态并记漏洞 |
| arc-examiner | 只出完整练习题，出完即停，题目写进 `{课题}/problems/`，参考答案藏在 `.local/answers/` |
| arc-socratic-drill | 不出题，接你给的题在对话里一步步反问引导你写出解题骨架，网页同步显示，不改概念状态 |