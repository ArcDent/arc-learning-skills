# 学习工作台协议

学习工作台的记录文件、判题规则、网页接口和给 AI 工具用的命令，只在本文件和同目录 `web-api.md` 定义。`scripts/` 照它实现，`web/` 照它取数，各 skill 照它调用命令。改口径时几边一起改。

`{课题}` 指学习仓库根下不以 `.` 开头、且有 `concepts.md` 或 `drills/*.md` 的目录。日期一律 `YYYY-MM-DD`，时刻一律带时区的 ISO 8601。

## 1. 组成

| 文件 | 干什么 |
|---|---|
| `scripts/arc.py` | 给 AI 工具（Claude Code、Codex、AGY 等）用的命令，见第 6 节 |
| `scripts/arc_core.py` | 读写记录、选题、判题、算进度，不碰网络 |
| `scripts/arc_server.py` | 本机网页服务，见 `web-api.md` |
| `web/` | 网页源码，`python3 web/build.py` 拼成一个文件 |
| `assets/workbench.html` | 拼好的网页。服务直接发它，导出也用它 |

- 只用 Python 自带的库，支持 3.9 以上。网页离线可用，不从网上取任何东西。
- 命令和服务都直接读写文件，写之前拿同一把锁。服务没开时，命令照常能用。
- `workbench.html` 里有一行 `<script id="arc-data" type="application/json">__ARC_DATA__</script>`。占位符这样换：
  - 服务发出时：`{"mode":"live"}`。
  - 导出时：`{"mode":"export","generated":"日期","states":{"课题":state}}`，`<` 写成 `\u003c`。`state` 的形状见 `web-api.md`。

## 2. 工作台自己的记录

都在学习仓库的 `.local/arc/` 下，不进 git。没在本节写明的内部字段由 `arc_core.py` 自己定。

| 路径 | 内容 |
|---|---|
| `server.json` | 端口、令牌、进程号、实例编号、协议版本与启动时刻，权限 600 |
| `sessions/<id>.json` | 一场问答或对局。问答 id 为 `q-20261226-1`，对局为 `d-20261226-1`，末尾是当天序号 |
| `keys/<id>.json` | 问答的答案。学生交这道题之前，网页接口不给出其中任何内容 |
| `jobs/<id>.json` | 要当前工具做的事，见第 6 节 |
| `backups/` | markdown 被手改过时，覆盖前的原文件 |
| `owner.json` | 当前接管工作台的客户端身份、接单模式、会话摘要、代际号与接管时刻，权限 600 |
| `waiter.json` | 等待命令的进程号、实例编号、代际号与心跳 |
| `links.json` | 漏洞和针对它出的题怎么对应，改写漏洞描述时一起改 |

进行中以 `sessions/` 为准，每次变化同时写出对应的 markdown。做完以后以 markdown 为准。markdown 和上次写出的不一样，说明被手改过：先备份再写，并在 `state.errors` 里提示备份位置。写文件先写临时文件再改名。

## 3. 学习记录的格式

### concepts.md

条目和「## 重点对照」表的格式见 `arc-distill/assets/concept-format.md`。工作台只改两处：

- 条目的「- 状态：」行。
- 重点对照表的行。标上重点就加一行「网页上标的」，表不存在就新建。取消重点就删掉该 id 的全部行。

### gaps.md

格式见 `arc-gaps/assets/gap-format.md`，不变。只读「## 条目」下的行。网页上改写只换描述，删除只删那一行。

### 问答文件

`{课题}/concept-sessions/YYYY-MM-DD-概念问答.md`，同日加 `-2`、`-3`。只写已经作答的题：

```markdown
<!-- arc-concept: open -->

# 概念问答：{课题}

- 日期：2026-12-26
- 清单：{课题}/concepts.md

### 1. D-036 谐振子本征态的 $\Delta x\,\Delta p$（新题）

- 状态：☐ → 待复验 @ 2026-12-26

**选择题**：{题面}

1. {选项}
2. {选项}

**我的回答**：4

**结论**：错。{结论和讲解}

**订正题**：{题面}

**订正回答**：{回答}

**订正结论**：对。

**填空题**：{题面}

**我的回答**：(n+1/2)hbar/(m omega)

**结论**：对。
```

- 首行标记 `open`、`done`，标题行 `### 序号. id 名称（新题 / 复验 / 重测）` 供程序识别，不得省略。
- 在对话里答的，写「**我的回答**（对话里答的）：」，照片加「（手写照片转录）」。
- 旧格式的文件照常能读，不迁移。`.local/quiz-index.jsonl` 不再写，旧的留着不管。

### 对局文件

`{课题}/drills/YYYY-MM-DD-题目短名.md`，同日同名加 `-2`，由脚本写：

```markdown
<!-- arc-drill: open -->

# 答题：{题目短名}

- 日期：2026-12-26
- 来源：{题目文件路径，或用户给的来源}

## 题目

{题目原文}

## 第 1 轮（摸底）

**问题**：{摸底问题}

**你的回答**：

（手写照片转录）

{回答}

**提示**：（本轮未触发）

**tutor 结论**：{结论}

## 第 2 轮（第 1 步 / 共 3 步）

**问题**：…

## 解题骨架

1. {骨架一行}

## 通关总结

- 收尾结论：{一句话}
```

- 首行标记 `open`、`passed`、`surrendered`。骨架和总结只在结束后写。
- 每轮固定四节：问题、你的回答、提示、tutor 结论。学生中途提问时，在提示后面加「**学生提问**：」和「**回复**：」，可以有多对。
- 照片认出来的回答，第一行写「（手写照片转录）」。最后写骨架那一轮的标题是「第 N 轮（终局：写骨架）」。
- 旧文件照常能读，不迁移。
- 给 AI 自己看的分步计划仍在 `.local/drill-plans/`，由 arc-socratic-drill 直接写，脚本不管。

### 练习题

网页派发的练习题通过 `arc.py problems put` 在仓库锁内统一写题目、答案和 `.local/answers/index.jsonl`；对话里直接点名出题仍由 arc-examiner 按模板写盘。题目和答案文件的格式见它的 `assets/templates.md`，登记表每题一行：

```json
{"date": "2026-12-26", "topic": "量子力学", "topics": ["D-055"], "difficulty": "中", "question_type": "计算",
 "cognitive_level": "应用", "source": "量子力学第 3 章讲义", "problem_file": "量子力学/problems/2026-12-26-能级宽度估算.md",
 "answer_file": ".local/answers/2026-12-26-能级宽度估算.md", "batch": "j-20261226-3", "reason": "针对漏洞 D-055", "gap": "3f9a01c2"}
```

| 字段 | 说明 |
|---|---|
| `topics` | 概念编号，清单外的内容写文字 |
| `cognitive_level` | 记忆 / 理解 / 应用 / 分析 / 评价 / 创造 |
| `source` | 材料出处，自编的写 `self` |
| `difficulty` | 易 / 中 / 难。旧值照原样显示 |
| `question_type` | 计算 / 选择 / 判断 / 证明。旧值照原样显示 |
| `batch` | 新增。这一批的编号，取出题任务的 id。对话里直接出的没有任务，写 `c-日期-序号`，如 `c-20261226-1`。没有这个字段的旧题按日期归为一批 |
| `reason` | 新增。为什么出这批，如「随便出」「针对漏洞 D-063」，取出题任务给的值。对话里直接出的写这批的条件 |
| `gap` | 新增。针对漏洞出题时照抄任务里的 `gap`，没有就不写 |

- **做过**：有一场对局用的是这道题，并且交过至少一次回答。对局的「- 来源：」写的是题目文件路径或 `arc-examiner：<题名>`，都认。
- **能看答案**：那场对局已经 `passed` 或 `surrendered`。
- **漏洞的三档**：
  - `none`：没有针对它的题。
  - `made`：有题，但一道都没做，或者只做了一部分。
  - `done`：全部做过。
- **针对它的题**：先看 `gap` 字段。没有这个字段的旧题，看 `topics` 里有没有该漏洞的概念 id，并且日期不早于漏洞日期。漏洞描述被改写后，关联不能丢。

## 4. 概念问答规则

### 选概念

一组 3、5 或 8 个，按下面的顺序取够为止：

1. 用户点名「考我这个」的概念。
2. `待复验` 且日期早于今天的，日期早的在前。
3. `⚠`。
4. `☐` 且依赖都是 `☑` 或没有依赖的，按清单顺序。
5. 其余 `☐`，按清单顺序。

当天的 `待复验` 和 `☑` 不出，点名的除外：点名 `☑` 或当天 `待复验` 的概念，按复验出题，答错照样退回 `⚠`，答对状态不变。

### 出什么题

| 旧状态 | 普通概念 | 重点概念 |
|---|---|---|
| `☐`、`⚠` | 选择、填空 | 选择、填空、简答 |
| `待复验`、点名的 `☑` | 填空 | 简答 |

- 题目怎么出、答案限多长，见 `arc-concept-quiz/SKILL.md`。
- 上次只做了一部分就停的，下次只补没做的题。

### 判题

- 选择：程序当场判。
- 填空：把回答和每个可接受写法都规整后比较，相等就对。没对上不判错，记为等人工或 AI 批改。规整按顺序做四步：
  1. 全角转半角。
  2. `\frac{a}{b}` 和 `\dfrac{a}{b}` 换成 `(a)/(b)`。
  3. 去掉空白、`$`、`\`、`{`、`}`、`*`。
  4. 转小写。
- 简答：等 AI 批改。
- 做完一组、点「停止并交卷」或点「现在就批」时，等批的题和判错还缺订正题的题，合成一个 `grade` 任务。

### 状态怎么变

一个概念的题全有结果后才改，并立刻写回 `concepts.md`：

| 情况 | 新题、重测 | 复验 |
|---|---|---|
| 全对 | `待复验 @ 今天` | `☑` |
| 有错 | 答错的题各订正一次。都过了记 `待复验 @ 今天`，有一道没过或选「先不订正」记 `⚠` | `⚠`，不订正 |
| 点了「直接讲给我听」 | `⚠` | `⚠` |
| 只做了一部分 | 不变 | 不变 |

答错过、点过「直接讲给我听」的概念，各记一条漏洞，来源 `问答`，同一概念一场只记一条。答错的描述取批改给的 `miss`，直接讲的写「说不清：{概念名}」。

## 5. 网页接口

开发或排查本机服务和网页时，读同目录 `web-api.md`。

## 6. 给 AI 工具用的命令

`python3 {arc-dashboard}/scripts/arc.py <命令>`，在学习仓库根运行，或者加 `--root 路径`。所有命令都支持可选的 `--client <claude|codex|agy|agent>` 显式指定客户端，任务提交与报障命令支持 `--claim <凭据>`。要传内容的命令从标准输入读 JSON。结果以 JSON 打到标准输出，给人看的说明打到标准错误。

| 退出码 | 意思 |
|---|---|
| 0 | 成功 |
| 1 | 内容不合格，标准错误逐条列出哪里不对 |
| 2 | 用法不对、仓库根不对、客户端环境冲突或当前手动模式接管者调用了 `wait` |
| 3 | 等不到任务，服务已经退出 |
| 4 | 已被另一个会话或工具接管，旧等待命令、旧领取或旧交卷请求失效 |
| 5 | 启动 `wait` 的父会话已结束，等待命令自行退出 |

### 客户端识别与接管

支持四类客户端画像：

| `id` | 界面短名 `label` | 命令前缀 `prefix` | 接单模式 `mode` |
|---|---|---|---|
| `claude` | `Claude` | `/` | `auto` |
| `codex` | `Codex` | `$` | `manual` |
| `agy` | `AGY` | `/` | `auto` |
| `agent` | `助手` | `/` | `auto` |

- **识别优先级**：`--client` 参数 > 非空环境变量 `ARC_CLIENT` > 强会话环境变量（`ANTIGRAVITY_CONVERSATION_ID` → `agy`、`CODEX_THREAD_ID` → `codex`、`CLAUDE_CODE_SESSION_ID` → `claude`）> 客户端标记环境变量（`ANTIGRAVITY_AGENT` → `agy`、`CLAUDECODE` 或 `CLAUDE_CODE_ENTRYPOINT` → `claude`）。
- 同一层同时命中多个不同客户端的环境变量且未显式指定 `--client` 时，返回退出码 2 并提示加 `--client`。`ARC_CLIENT` 为空字符串时忽略并继续自动检测。
- 强会话环境变量取 `SHA-256(client + ":" + 会话值)` 前 16 位记为 `session`，用来区分同一工具的不同对话。没有命中任何环境信号时，`open` 默认记为 `agent`。
- **只有 `open` 改归属**：`open` 先核实运行中服务是否属于本仓库且协议版本一致（旧版本或进程号被非工作台进程占用时先清理再重起，启动失败绝不撤销原归属），确认服务可用后在仓库锁内更新 `owner.json`。若调用方与现有 `owner` 相同（`client` 与 `session` 都一致，且 `session` 非空），视为同一会话切页，保持 `generation`、现有 `waiter` 和进行中的任务不变；否则递增 `generation`、写新 `owner.json`、清空 `waiter.json`，并把上一代未完成的 `taken` 任务收回成 `new`（清掉旧的 `gen`/`by`/`claim`，保留编号、创建时间、已批进度和已完成题数）。
- **领取凭据与归属校验**：仓库存在 `owner.json` 时：
  - `wait`、`take` 在锁内先核对调用方是否匹配当前 `owner`（不匹配直接退出码 4；确认是当前接管者后，若模式为 `manual` 且调用了 `wait` 则退出码 2）。领取时为每条任务签发随机 `claim` 凭据，写进任务文件并附在返回的 `jobs[]` 里（不进入网页 `state` 或 `export`）。
  - `quiz put`、`quiz grade`、`problems put`、`problems progress`、`problems done`、`fail` 在锁内核对调用方匹配当前 `owner`；对仍未完成的任务（`st != 'done'`）还核对 `st == 'taken'`、任务 `gen == owner.generation` 且 `--claim` 与任务当前 `claim` 一致，不匹配一律退出码 4（已完成或不存在的任务交由业务校验返回退出码 1）。
- 仓库尚无 `owner.json` 时（离线使用或旧测试），保持原有无归属兼容行为，不要求 `--claim`。`drill start`/`drill add`/`drill show`、`quiz said`、`status`、`export` 不改归属，也不因跨对话而阻断离线对局或发照片。

### 服务和任务

| 命令 | 做什么 |
|---|---|
| `open [today\|quiz\|drill\|practice\|gaps\|concepts] [--topic 课题] [--no-browser]` | 服务没开就在后台开（权限拒绝时直接提示沙箱放行，不再空试 20 个端口；每次启动使用独立错误文件不互相覆盖），服务已开且版本兼容则直接复用；更新接管归属并视需要打开浏览器。输出 `{"url":"…","started":true,"client":"codex","mode":"manual","browser":false,"waiting":false}`（`waiting` 表示当前自动模式会话已有存活的后台 `wait` 可直接复用）。`.gitignore` 没忽略 `/.local/` 时在标准错误提醒 |
| `wait` | 仅 `auto` 模式可用（先校验归属，非当前接管者退出码 4；当前为 `manual` 模式返回退出码 2）。先校验归属与服务存活（运行中遇到 `stop` 停服返回退出码 3 而非 4），一直等到有任务后取走全部任务并输出 `{"jobs":[…]}` 后退出。放在后台运行，退出时会叫醒会话 |
| `take` | 不等，校验归属后有任务就取走，没有就输出 `{"jobs":[]}`。供 Codex 等手动接单模式使用 |
| `status` | 只读，不改归属。输出 `server`、`quiz`、`drill`、`jobs`（已领取未交）、`pending`（待领取）、`client`、`mode`、`owner_match` |
| `fail <任务id> --msg "原因" [--claim <凭据>]` | 校验归属与领取凭据后标记任务做不成，原因显示在网页上 |
| `stop` | 关掉服务并清空 `waiter.json`，保留 `owner.json`、学习记录和未完成任务 |
| `export [--out 路径]` | 只读，不改归属。写出只读的 `dashboard.html`，标准错误列出跳过的条目 |

- 同一接管者重新开 `wait` 或 `take` 时，先前取走却没交完的任务会重新签发 `claim` 并给出来，所以手上的任务交完再开下一条。同一道题交了两次，以第一次为准。
- `wait` 检测到启动它的父进程已变化时，若自己仍是当前 `waiter` 则清空 `waiter.json`，标准错误写明会话已结束并以退出码 5 退出。

### 任务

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

### 简答在对话里答

`quiz said [D-041] [--topic 课题]`，标准输入 `{"text":"认出来的内容","photo":true}`，打字答的 `photo` 写 `false`。输出 `{"cid":"D-041","key":"D-041.3","fix":false}`。

- 这个概念的简答还没答，就记成作答。简答已经判错、订正题也是简答并且没交，就记成订正，这时 `fix` 为 `true`。
- 不写编号时，等着答的简答和简答订正加起来只有一道才认得出。
- 几门课里都找得到时退出码 1，请他带上 `--topic`。
- 已经交过的退出码 1，写明「已经在网页上交过」。

### 对局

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
