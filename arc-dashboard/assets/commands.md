# 学习工作台命令

各 skill 交题、批改、写练习题和对局记录时用的命令和 JSON，只在本文件定义。记录文件和判题规则见同目录 `data-contract.md`。

`python3 {arc-dashboard}/scripts/arc.py <命令>`，在学习仓库根运行，或者加 `--root 路径`。所有命令都支持可选的 `--client <claude|codex|agy|agent>` 显式指定客户端，任务提交与报障命令支持 `--claim <凭据>`。要传内容的命令从标准输入读 JSON，用 `json.dumps` 或 `JSON.stringify` 生成，公式写成原始字符串 `r"…"` 或 ``String.raw`…` ``，不然反斜杠会丢。结果以 JSON 打到标准输出，给人看的说明打到标准错误。

| 退出码 | 意思 |
|---|---|
| 0 | 成功 |
| 1 | 内容不合格，标准错误逐条列出哪里不对，公式丢了反斜杠也在这里拦下 |
| 2 | 用法不对、仓库根不对、客户端环境冲突、当前手动模式接管者调用了 `wait`，或者命令没带会话标识、认不出是不是接管者。最后一种 Codex 换 `exec_command` 重跑 |
| 3 | 等不到任务，服务已经退出 |
| 4 | 已被另一个会话或工具接管，旧等待命令、旧领取或旧交卷请求失效 |
| 5 | 启动 `wait` 的父会话已结束，等待命令自行退出 |

## 服务和任务

| 命令 | 做什么 |
|---|---|
| `open [today\|quiz\|drill\|practice\|gaps\|concepts] [--topic 课题] [--no-browser]` | 服务没开就在后台开，已开且版本兼容就直接复用。然后更新接管归属，视需要打开浏览器 |
| `wait` | 仅 `auto` 模式可用。先校验归属与服务存活，再一直等到有任务，取走全部任务并输出 `{"jobs":[…]}` 后退出。放在后台运行，退出时会叫醒会话 |
| `take` | 不等，校验归属后有任务就取走，没有就输出 `{"jobs":[]}`。供 Codex 等手动接单模式使用 |
| `status` | 只读，不改归属。输出 `server`、`quiz`、`drill`、`jobs`（已领取未交）、`pending`（待领取）、`client`、`mode`、`owner_match` |
| `fail <任务id> --msg "原因" [--claim <凭据>]` | 校验归属与领取凭据后标记任务做不成，原因显示在网页上 |
| `stop` | 关掉服务并清空 `waiter.json`，保留 `owner.json`、学习记录和未完成任务 |
| `export [--out 路径]` | 只读，不改归属。写出只读的 `dashboard.html`，标准错误列出跳过的条目 |

- `open`：
  - 输出 `{"url":"…","started":true,"client":"codex","mode":"manual","browser":false,"waiting":false}`。`waiting` 为 `true` 表示当前自动模式会话已有存活的后台 `wait`，可以直接复用。
  - 监听权限被拒绝时直接提示沙箱放行，不再空试 20 个端口。
  - 每次启动用独立的错误文件，不互相覆盖。
  - `.gitignore` 没忽略 `/.local/` 时在标准错误提醒。
- `wait` 的退出码：
  - 非当前接管者为 4，没带会话标识认不出来的为 2，这一项最先校验。
  - 是接管者但当前为 `manual` 模式为 2。
  - 运行中遇到 `stop` 停服为 3，不是 4。
- 同一接管者重新开 `wait` 或 `take` 时，先前取走却没交完的任务会重新签发 `claim` 并给出来，所以手上的任务交完再开下一条。同一道题交了两次，以第一次为准。
- `wait` 检测到启动它的父进程已变化时，若自己仍是当前 `waiter` 就把 `waiter.json` 的心跳记成 0，标准错误写明会话已结束并以退出码 5 退出。

## 任务

每个任务都有 `id`（`j-20261226-1`）、`type`、`topic`。

**`make_quiz`**：给出每个概念要出哪几道题。

```json
{"id": "j-20261226-1", "type": "make_quiz", "topic": "量子力学",
 "concepts": [{"cid": "D-036", "name": "…", "mode": "新题", "types": ["choice", "fill"],
               "def": "…", "points": ["…"], "quote": "原文", "src": "…", "missed": "上次的误解，没有为 null"}]}
```

用 `quiz put <任务id>` 交题：

```json
{"concepts": [{"cid": "D-036", "items": [
  {"type": "choice", "stem": "…", "options": ["…", "…", "…"], "right": 0, "traps": [null, "误解", "误解"]},
  {"type": "fill", "stem": "…", "accept": ["(n+1/2)hbar/(m omega)"], "show": "$…$", "hint": "例如 hbar/2"},
  {"type": "essay", "stem": "…", "points": ["答到这点就算过"]}]}]}
```

脚本检查，不合格退出码 1，整组都不收：

- 概念和题型与任务一致，顺序相同。
- 选项 3 到 4 个，规整后不重复。
- `right` 有效，除正确项外 `traps` 都有内容。
- `accept` 至少一个，规整后每个不超过 40 个字符。
- 题面和选项里没有本组任何概念的名称。
- 填空的可接受写法不出现在本组其他题的题面和选项里，长度不足 3 个字符的不查。
- 公式的 `$` 成对。

**`grade`**：`items` 里 `need` 为 `judge` 的要判对错，为 `fix` 的已经判错，只要讲解和订正题。

```json
{"id": "j-20261226-2", "type": "grade", "topic": "量子力学", "quiz": "q-20261226-1",
 "items": [{"key": "D-036.1", "need": "fix", "mode": "新题", "type": "choice", "stem": "…", "options": ["…"],
            "answer": 3, "right": 0, "accept": null, "points": null, "trap": "选的这项对应的误解", "via": "web",
            "concept": {"cid": "D-036", "name": "…", "def": "…", "points": ["…"], "quote": "…"}}]}
```

用 `quiz grade <任务id>` 交结果，可以批完一道交一道，全部交齐任务才算完：

```json
{"items": [{"key": "D-036.1", "ok": false, "lead": "一句结论", "why": "讲解", "miss": "写进漏洞的一句话",
            "fix": {"type": "fill", "stem": "换个问法", "accept": ["3hbar/2"], "show": "$\\frac{3\\hbar}{2}$"}}]}
```

- `ok` 为 `false` 时，`lead`、`why`、`miss` 必填。不是复验的还要有 `fix`，`type` 取 `fill` 或 `essay`，`essay` 用 `points` 代替 `accept`。
- `ok` 为 `true` 时，`lead`、`why` 可以不写。`need` 为 `fix` 的不能写 `true`。

**`grade_fix`**：学生交的订正程序判不了，`items` 同上，每项多一个 `fix`，是订正题和学生的回答。用 `quiz grade` 交，只要 `key`、`ok`、`lead`、`why`，判对时后两项可以不写。

**`make_problems`**：按 arc-examiner 的规则出题，经 `problems put` 在仓库锁内原子写盘并登记。

```json
{"id": "j-20261226-3", "type": "make_problems", "topic": "量子力学", "n": 3, "range": "都行", "level": "中",
 "kind": "都行", "reason": "随便出", "gap": null, "gapDesc": null, "cids": ["建议的概念 id"], "claim": "a1b2c3d4e5f60708"}
```

- 如果这一批已有部分题目写盘并登记（换会话接管或中途恢复重领时），任务对象会额外带上 `"done": 1` 和 `"done_files": ["量子力学/problems/..."]`，新会话只补写剩下的题，不重复出已登记的题。

条件的取值，「随便出 3 道」是 都行、中、都行、3：

- `range`：都行 / 有误解的 / 重点 / 没测过的
- `level`：易 / 中 / 难
- `kind`：都行 / 计算 / 选择 / 判断 / 证明
- `n`：1 / 3 / 5

- 每出一道题，用 `problems put <任务id> --claim <凭据>` 从标准输入提交 JSON，脚本在锁内校验归属、凭据和批次余量后，一次性写出题目文件、答案文件、追加 `.local/answers/index.jsonl` 并更新进度，返回 `{"problem_file":"…","answer_file":"…","count":1,"total":3}`：

```json
{"title": "能级宽度估算", "topics": ["D-055"], "difficulty": "中", "question_type": "计算",
 "cognitive_level": "应用", "source": "量子力学第 3 章讲义", "stem": "题干 markdown",
 "answer": "## 参考答案\n\n...\n\n## 分步要点\n\n...\n\n## 常见错误\n\n..."}
```

- 全部写完后运行 `problems done <任务id> --claim <凭据>`，脚本检查这一批的登记行和文件都在并完结任务。`problems progress <任务id> <已完成几道> [--claim <凭据>]` 仍保留用于兼容。

## 简答在对话里答

`quiz said [D-041] [--topic 课题]`，标准输入 `{"text":"认出来的内容","photo":true}`，打字答的 `photo` 写 `false`。输出 `{"cid":"D-041","key":"D-041.3","fix":false}`。

- 这个概念的简答还没答，就记成作答。简答已经判错、订正题也是简答并且没交，就记成订正，这时 `fix` 为 `true`。
- 不写编号时，等着答的简答和简答订正加起来只有一道才认得出。
- 几门课里都找得到时退出码 1，请他带上 `--topic`。
- 已经交过的退出码 1，写明「已经在网页上交过」。

## 对局

| 命令 | 标准输入 |
|---|---|
| `drill start` | `{"topic":"…","title":"题目短名","source":"来源","problem":"题目 markdown","ask":"摸底问题"}`，输出 `{"id":"…","file":"…"}` |
| `drill add <id>` | 见下 |
| `drill show [id]` | 无。输出 `web-api.md` 里的 `drill` 和对局文件路径，不写 id 时取最近一场没做完的 |

`drill add` 一次可以带下面几项，按这个顺序记：

```json
{"answer": {"text": "…", "photo": true},
 "question": "学生的提问",
 "reply": "对提问的回答",
 "verdict": {"ok": true, "lead": "一句结论", "text": "讲解", "kind": "verdict"},
 "hint": "提示内容",
 "steps": 3,
 "fold": "走完的这一步的一句话小结",
 "goto": 2,
 "ask": "下一问",
 "end": {"state": "passed", "bones": ["…"], "text": "收尾结论", "gaps": [{"cid": "D-046", "desc": "…"}]}}
```

- 只带 `answer` 时状态变成 `wait`，带了 `verdict`、`ask` 或 `end` 后回到 `turn` 或结束。
- `verdict.kind` 为 `teach` 表示这是讲解。`verdict.ok` 为 `true` 时必须带 `fold`，并带 `ask` 或 `end`，步骤往前走一步。判对时 `text` 可以不写。
- `goto` 可以不带。带了就不按顺序走，`ask` 算到指定的步骤里。取第几大步的数字，或者 `"骨架"`：
  - 学生说会做，直接写骨架：`goto` 写 `"骨架"`。跳过的步骤在 `steps` 里 `st` 为 `skip`，`note` 为「跳过」。摸底后直接跳的，可以还没给过 `steps`，这时步骤只有「摸底」和「写骨架」。
  - 骨架缺了一步：`verdict.ok` 为 `false`，`goto` 写要补的那一步。那一步重新变成进行中，补完以后回到「写骨架」，中间已经走通的不用再走。没给过 `steps` 的，这时一起给。
- `steps` 是一共几大步，摸底批完给一次。最后一步走通后，下一步自动是「写骨架」。
- `end.state` 取 `passed` 或 `surrendered`。脚本把 `gaps` 写进 `gaps.md`，来源分别为 `对局` 和 `对局（认输）`。
