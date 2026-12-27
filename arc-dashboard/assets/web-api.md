# 学习工作台的网页接口

本机服务和网页之间怎么传数据。记录文件和判题规则见 `data-contract.md`，给 AI 工具用的命令见 `commands.md`。

## 谁能连

- 只监听 `127.0.0.1`。端口按学习仓库的绝对路径算出来，每次相同。被别的程序占了就往后找，最多找 20 个。遇到监听权限拒绝时直接报错，不空试端口。
- 每次启动换一个随机令牌。`GET /?k=令牌` 校验通过后写 `HttpOnly; SameSite=Strict` 的 cookie，cookie 名里带端口，再跳到 `/`。查询参数 `p` 是要打开的页，`topic` 是课题，跳转后的地址是 `/?topic=课题#页名`。没有有效 cookie 的 `GET /` 返回 403 和一句「请在对话里运行 `<前缀>arc-dashboard` 打开」。读取归属失败时降级用默认前缀 `/` 并照常返回 403，绝不泄露文件路径或内部错误。
- `GET /health` 只返回 `{"ok":true,"proto":3,"inst":"…"}`，供 `open` 确认存活进程确实是本仓库兼容版本的工作台服务，不更新空闲计时，不返回任何学习数据或凭据。
- 所有 `/api/` 请求都要满足四条：
  - 有效 cookie。
  - `Host` 是 `127.0.0.1:端口` 或 `localhost:端口`。
  - 带请求头 `X-Arc: 1`。
  - 有 `Origin` 时必须同源。
- 令牌不对返回 401，`code` 为 `moved`。
- 请求体最多 256 KB。`topic` 必须是现有课题名，网页不能传任何路径。
- 4 小时没有请求也没有等待命令，服务自己退出。

## 回应

成功返回 `{"ok":true,"state":{…}}`，失败返回 4xx 和 `{"ok":false,"code":"…","msg":"给人看的一句话"}`：

| `code` | 什么时候 |
|---|---|
| `moved` | 令牌失效，服务重开过 |
| `already` | 这道题已经交过，不覆盖 |
| `stale` | 这一组或这一条已经不在了 |
| `locked` | 参考答案还不能看 |
| `nothing` | 没有可出的概念 |
| `busy` | 同类任务还没做完 |
| `bad` | 参数不对 |
| `file` | 文件读写失败，`msg` 写明哪个文件哪一行 |

## GET /api/state?topic=课题&rev=上次的 rev

不带 `topic` 时取最近改过 `concepts.md` 的课题。内容没变时返回 `{"ok":true,"same":true,"now":"…","link":{…}}`。

```json
{
  "rev": "不透明字符串，除 now 和 link 以外的内容变了就变（包含 client）",
  "now": "2026-12-26T10:12:03.120+08:00",
  "topic": "量子力学",
  "topics": [{"name": "量子力学", "concepts": 48, "open": true}],
  "client": {"id": "claude", "label": "Claude", "prefix": "/", "mode": "auto"},
  "link": {"st": "on", "n": 0, "since": null, "mode": "auto", "pending": 0, "stale": 0},
  "today": {"main": "resume", "n": 5, "at": 2, "due": 3, "bad": 3, "fresh": 15,
            "next": {"date": "2026-12-27", "n": 4}},
  "tabs": {"quiz": 5, "drill": 1, "gaps": 3},
  "status": {"mastered": 22, "pending": 8, "misconceived": 3, "untested": 15},
  "courses": [{"name": "量子力学", "mastered": 22, "pending": 8, "misconceived": 3, "untested": 15}],
  "blocked": [{"id": "D-061", "name": "自旋单态", "missing": ["电子自旋"]}],
  "concepts": [{"id": "D-036", "name": "谐振子本征态的 $\\Delta x\\,\\Delta p$", "type": "公式",
                "status": "pending", "date": "2026-12-25", "star": true, "why": "2024 期末卷第 3 题",
                "src": "量子力学第 2 章，第 31 页", "def": "一句定义", "points": ["要点"],
                "missing": ["电子自旋"], "locked": false}],
  "gaps": [{"id": "3f9a01c2", "desc": "把 $\\Delta E$ 当成能量值", "cid": "D-055", "from": "对局",
            "date": "2026-12-22", "st": "made", "batch": "j-20261222-1", "left": 1, "total": 2, "since": null, "queued": false}],
  "batches": [{"id": "j-20261222-1", "date": "2026-12-22", "reason": "针对漏洞 D-055", "gap": "3f9a01c2",
               "items": [{"id": "2026-12-22-能级宽度估算", "name": "能级宽度估算", "level": "中", "kind": "计算",
                          "cids": ["D-055"], "done": false, "key": false, "stem": "题干 markdown",
                          "cmd": "/arc-socratic-drill 量子力学/problems/2026-12-22-能级宽度估算.md"}]}],
  "making": {"n": 1, "total": 3, "since": "时刻", "queued": false},
  "failed": {"quiz": null, "practice": null},
  "activity": [{"date": "2026-12-24", "kind": "对局", "text": "势阱中抛物线初态的能量分布", "tail": "第 2 步"}],
  "undistilled": ["第 3 章讲义"],
  "quiz": null,
  "drill": null,
  "drills": [{"id": "2026-12-22-不确定度估算", "date": "2026-12-22", "title": "不确定度估算谐振子基态能量", "tail": "通关"}],
  "errors": [{"file": "量子力学/gaps.md", "line": 12, "text": "日期写成了「12-2x」，这一条先跳过了"}]
}
```

- `client`：当前接管工作台的客户端公开信息（`id`、`label`、`prefix`、`mode`），参与 `rev` 计算，切端时立刻触发网页刷新文案与复制命令。仓库尚无 `owner.json` 时默认为 `claude`。绝不下发 `session`、`generation` 等内部字段。`batches[].items[].cmd` 按 `client.prefix` 生成（Claude 和 AGY 为 `/arc-socratic-drill …`，Codex 为 `$arc-socratic-drill …`）。
- `link` 含 `st`、`n`、`since`、`mode`、`pending`、`stale`。`same` 响应只有 `ok`、`same`、`now`、`link` 四个顶层键。`st` 的取值：
  - `busy`：有任务被取走还没做完，并且 10 分钟内有进展。`n` 是剩余题数，`since` 取「取走时刻」和「最近一次有进展的时刻」里较晚的。
  - `on`：`mode` 为 `auto`，15 秒内有心跳，或者刚交过任务。
  - `wait`：`mode` 为 `auto`，打开工作台后等待命令还没来过第一次心跳，网页显示「等待连接」。
  - `off`：`mode` 为 `auto`，来过心跳，但超过 15 秒既没有心跳，任务也没有进展。
  - `manual`：`mode` 为 `manual` 且不忙。
- `link.st` 为 `manual` 时：
  - `pending` 是待领取的 `new` 任务数，`stale` 是超过 10 分钟无进展的 `taken` 任务数。两者用来区分「手动空闲」「已交好，等回对话说继续」和「处理超时，回对话说继续恢复」。
  - `since` 在 `pending > 0` 时为最早一条 `new` 任务的创建时间，否则为 `null`。
- 「45 秒没进展」由网页用 `now` 和 `since` 在 `st === "busy"` 时自己算。
- `today.main`，同时满足几条时取前面的：
  - `fix`：有批好等订正的，`n` 题。
  - `resume`：有没做完的，还剩 `n` 题，停在第 `at` 个概念。
  - `grading`：只剩等批改的。
  - `making`：正在出题。
  - `start`：可以开始。
  - `first`：全都没测过。
  - `rest`：今天没有可做的。
  - `empty`：没有概念。
- `concepts[].locked`：正在作答、还没出小结的概念。这时 `name`、`def`、`points` 都给空，`type` 照给。`missing` 是还没掌握的前置名称。
- `concepts` 按清单顺序，`gaps` 按记录先后，`batches`、`activity`、`drills` 新的在前。`activity` 最多 5 条。
- `making` 没有出题任务时为 `null`。有任务时 `queued` 为 `true` 表示任务仍为 `new`（尚未被领取）。针对漏洞出题时，那条漏洞的 `since` 是开始时刻，`queued` 同样表示是否尚未领取。
- `failed` 是上次没做成的原因，`quiz` 管问答的出题和批改，`practice` 管练习题。重新开始同类任务时清掉。批改没做成时，再发一次 `quiz/grade` 就重新送去批。
- 文本字段都是 markdown，公式用 `$…$`、`$$…$$`。

`quiz` 是当前这一组，做完后留到开始下一组为止：

```json
{
  "id": "q-20261226-1", "st": "ask", "since": "时刻", "size": 3, "queued": false,
  "order": ["D-036.2", "D-041.1"], "waiting": 1, "grading": null,
  "drafts": {"D-036.2": "(n+1/2)hbar"},
  "concepts": [{
    "id": "D-036", "name": null, "star": true, "mode": "新题", "taught": false,
    "items": [{"key": "D-036.1", "type": "choice", "stem": "题面", "options": ["…", "…"], "hint": null,
               "st": "bad", "later": false, "answer": 3, "via": "web", "right": 0, "show": null}],
    "sum": {"lead": "一句结论", "why": "讲解", "def": "定义", "points": ["要点"], "src": "出处"},
    "fixes": [{"key": "D-036.1", "type": "fill", "stem": "换个问法", "hint": null, "st": "todo", "answer": null, "show": null}],
    "result": {"status": "pending", "text": "过了，明天复验"}
  }]
}
```

- `st`：`making` 正在出题（`queued` 为 `true` 表示 `make_quiz` 任务还在排队等待领取），`ask` 正在答，`settle` 已经交卷，还有等批或等订正的，`done` 全部有结果。
- `order` 是还没答的题，按出现顺序。跳过的挪到末尾，并且 `later` 为 `true`。选了「下次再做」的从 `order` 去掉。
- 题的 `st`：`todo` 没答，`wait` 已收下等批，`ok`、`bad` 有结果，`dropped` 下次再做。
- `answer`：选择题是从 0 起的序号，其余是文字。`via`：`web`，`chat` 在对话里打字答的，`photo` 在对话里发照片答的。
- `right`（选择题正确序号）和 `show`（填空的标准写法）只在这道题有结果后给。
- `name` 和 `sum` 只在这个概念的题都有结果、或点了「直接讲给我听」、或交卷后给。没答过任何题的概念，交卷后也不给。
- `sum.lead`、`sum.why` 是批改给的。还没批时，选错的题给这个选项对应的误解，没有就是 `null`。
- `fixes[].st`：`todo`、`wait`、`ok`、`bad`、`given`（先不订正）。
- `grading` 批改任务进行中或排队中时为 `{"n":2,"since":"时刻","queued":false}`（所有未完批改任务都仍为 `new` 时 `queued` 为 `true`）。

`drill` 是最近一场没做完的对局：

```json
{
  "id": "d-20261226-1", "title": "势阱中抛物线初态的能量分布", "date": "2026-12-26",
  "problem": "题目 markdown", "st": "turn", "since": "时刻",
  "steps": [{"name": "摸底", "note": "1 轮", "st": "done"}, {"name": "第 1 步", "note": "进行中", "st": "now"}],
  "log": [{"name": "摸底", "sum": "想到了按本征态展开", "turns": []}],
  "turns": [{"by": "me", "kind": "answer", "photo": true, "lead": null, "text": "…"}],
  "q": "现在这一问", "hints": ["第一级提示"], "end": null
}
```

- `st`：`turn` 轮到学生，`wait` 助手在看，`passed` 通关，`surrendered` 认输。通关或认输后，`drill` 再保留到学生翻过它，也就是网页发 `drill/seen` 为止。
- `turns[].kind`：`ask` 提问，`answer` 学生的回答，`verdict` 结论，`question` 学生的提问，`reply` 对提问的回答，`teach` 讲解。`by` 是 `me` 或 `claude`（内部样式标记保持不变，界面按当前客户端名称或中性称呼展示）。
- `state.drills` 里也有没做完的，`tail` 写走到哪一步。
- `log` 是走完的步骤，`turns` 只放当前这一步的，还没回答的那一问只在 `q` 里。没到的步骤只在 `steps` 里占位，`note` 为空、`st` 为 `todo`。学生说会做而跳过的，`st` 为 `skip`、`note` 为「跳过」。
- `end` 在通关或认输后给：`{"bones":["…"],"text":"用了 1 次提示，新记 1 条漏洞。","gaps":[{"cid":"D-046","desc":"…"}]}`。

## 其他接口

| 请求 | 参数 | 做什么 |
|---|---|---|
| `GET /api/drill` | `topic`、`id` | 看 `drills` 里的一场，返回 `{"ok":true,"drill":{…}}`，形状同上，旧文件读不出的字段给空 |
| `GET /api/answer` | `topic`、`id` | 看练习题的参考答案，返回 `{"ok":true,"text":"markdown"}`，还不能看时 `locked` |
| `POST /api/quiz/start` | `topic`、`size`、`focus` 可空 | 开一组，建 `make_quiz` 任务。已有没答完的一组时 `busy` |
| `POST /api/quiz/answer` | `quiz`、`key`、`answer` | 交一道题 |
| `POST /api/quiz/skip` | `quiz`、`key` | 跳过，挪到末尾 |
| `POST /api/quiz/drop` | `quiz`、`key` | 下次再做 |
| `POST /api/quiz/teach` | `quiz`、`cid` | 直接讲给我听 |
| `POST /api/quiz/grade` | `quiz` | 现在就批 |
| `POST /api/quiz/stop` | `quiz` | 停止并交卷 |
| `POST /api/quiz/quit` | `quiz` | 放弃本组。已交的题照样算数，照样送去批 |
| `POST /api/quiz/fix` | `quiz`、`key`、`answer` | 交订正 |
| `POST /api/quiz/nofix` | `quiz`、`cid` | 先不订正 |
| `POST /api/draft` | `quiz`、`key`、`text` | 存草稿，只返回 `{"ok":true}`。订正的草稿 `key` 后加 `.fix` |
| `POST /api/star` | `topic`、`cid`、`on` | 标上或取消重点，下一组开始生效 |
| `POST /api/gaps/add` | `topic`、`desc`、`cid` 可空 | 加一条，来源 `手动` |
| `POST /api/gaps/edit` | `topic`、`id`、`desc` | 改写描述 |
| `POST /api/gaps/delete` | `topic`、`id` | 删除 |
| `POST /api/problems/make` | `topic`、`range`、`level`、`kind`、`n`，或 `topic`、`gap` | 建 `make_problems` 任务，条件的取值见 `commands.md`「任务」一节 |
| `POST /api/drill/seen` | `topic`、`id` | 看过通关页了 |
| `POST /api/export` | 无 | 写出 `dashboard.html`，返回 `{"ok":true,"file":"dashboard.html"}` |
