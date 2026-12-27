/* 样式稿的其余页面：练习、漏洞、概念、对局列表和结果，以及只在样式稿里有的「演示状态」。 */
(function () {
  "use strict";
  var A = window.ARC, D = window.DATA, $ = A.$, $$ = A.$$, rich = A.rich, icon = A.icon, btn = A.btn, page = A.page, S = A.S;
  var ST = { m: "mastered", p: "pending", x: "misconceived", u: "untested" }, NAME = { mastered: "已掌握", pending: "待复验", misconceived: "有误解", untested: "未测" };
  function now(txt) { return '<span class="tick" data-since="' + Date.now() + '">' + txt + "</span>"; }
  function chips(k, list, cur) { return '<div class="chips" role="group">' + list.map(function (x) { return '<button type="button" data-chip="' + k + '" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '">' + x[1] + (x[2] == null ? "" : ' <b class="num2">' + x[2] + "</b>") + "</button>"; }).join("") + "</div>"; }
  function hero(say, acts, due) { return '<section class="hero sm"><p class="say">' + say + '</p><div class="acts">' + acts + "</div>" + (due ? '<p class="fine due">' + due + "</p>" : "") + "</section>"; }
  function command(c) { return '<div class="cmd"><code>' + c + "</code>" + btn("s sm", "复制", "", 'data-copy="' + c + '"') + "</div>"; }
  function shown(n, h) { if (n) n.dataset.how = h || A.how(); }
  /* 列头，讲义和实验台用 */
  function thead(k, list) { return '<div class="thead ' + k + '" aria-hidden="true">' + list.map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div>"; }
  function press(x) { var g = x.parentNode; $$("[aria-pressed]", g).forEach(function (b) { b.setAttribute("aria-pressed", b === x); }); A.play(g); }

  /* ---------- 练习 ---------- */
  var P = { form: false, cond: { range: "都行", level: "中", kind: "计算", n: "3" }, busy: 0, err: false };
  function form() {
    var f = [["range", "范围", ["都行", "有误解的", "重点", "没测过的"]], ["level", "难度", ["易", "中", "难"]], ["kind", "题型", ["都行", "计算", "选择", "判断", "证明"]], ["n", "几道", ["1", "3", "5"]]];
    return '<section class="form"><h2>指定条件</h2>' + f.map(function (x) { return '<div class="frow"><span class="flab">' + x[1] + "</span>" + chips("c-" + x[0], x[2].map(function (v) { return [v, v]; }), P.cond[x[0]]) + "</div>"; }).join("") + '<div class="acts2">' + btn("p", "按这个出题", P.cond.n + " 道", 'data-do="make"') + "</div></section>";
  }
  function item(q, i, date) {
    return '<div class="item"><button class="srow" type="button" data-q aria-expanded="false"' + (q.st === "没做" ? " data-first" : "") + ' style="--i:' + i + '"><span class="k">第 ' + (i + 1) + ' 题</span><span class="x">' + rich(q.name) + '</span><i class="lead"></i><span class="r lv">' + q.level + '</span><span class="r kd">' + q.kind + '</span><span class="r ids">' + q.ids + '</span><span class="r st2" data-done="' + (q.st === "做过") + '">' + q.st + "</span>" + icon("right", "arr") + '</button><div class="open"><section class="qopen"><h3><small>第 ' + (i + 1) + " 题</small>" + rich(q.name) + '</h3><div class="q">' + rich(q.stem) + '</div><div class="acts2">' + btn("p", "复制开局命令", "", 'data-copy="/arc-socratic-drill ' + date + " 第 " + (i + 1) + ' 题" data-done="已复制，去 Claude 粘贴"') + (q.open ? btn("t", "看参考答案", "", 'data-do="answer"') : '<span class="fine key">' + icon("lock") + "对局通关或认输后能看答案</span>") + '</div><div class="ans"></div></section></div></div>';
  }
  function batch(b) { return '<section class="batch"' + (b.gap ? ' data-for-gap="' + b.gap + '"' : "") + "><h2>" + b.date + "，" + b.items.length + " 道，" + b.from + '</h2><div class="items">' + b.items.map(function (q, i) { return item(q, i, b.date); }).join("") + "</div></section>"; }
  function total() { var n = 0, d = 0; D.batches.forEach(function (b) { b.items.forEach(function (q) { n++; if (q.st === "做过") d++; }); }); return n ? "练习题 " + n + " 道，做过 " + d + " 道" : "还没有练习题"; }
  function practice() {
    var all = D.batches.length, on = P.form || !all;
    page.innerHTML = hero(total(), btn(on ? "s" : "p big", "随便出 3 道", "", 'data-do="make" data-any') + btn("s", on ? "收起条件" : "指定条件", "", 'data-do="cond" aria-expanded="' + on + '"'), all ? "在 Claude 对话里做，可以拍照发过去。想练某个漏洞，去漏洞页点「针对它出题」。" : "选好条件就能出，材料里有往年试卷时会照着它的样子出。") +
      '<div class="under">' + (P.err ? '<section class="errbox">' + icon("misconceived") + "<p>没出成：<code>激光原理/materials.md</code> 第 41 行的表格少一列，读不出来。你选的条件还在。</p>" + btn("s sm", "再试一次", "", 'data-do="retry"') + "</section>" : "") + '<div class="formbox">' + (on ? form() : "") + '</div><div class="making"></div><div class="batches">' + D.batches.map(batch).join("") + "</div></div>";
    if (P.busy) making(); var go = P.want && $('[data-for-gap="' + P.want + '"]'); P.want = "";
    if (go) { $$("[data-first]").forEach(function (x) { x.removeAttribute("data-first"); }); var q = $$(".srow", go).find(function (x) { return $(".st2", x).dataset.done === "false"; }); if (q) q.dataset.first = ""; }
    A.sync(true); if (go) requestAnimationFrame(function () { A.reveal(go); });
  }
  function making() { $(".making").innerHTML = '<p class="mark wait">' + icon("pending") + '<span>正在出第 <b class="nth">1</b> 道，共 3 道，</span>' + '<span class="tick" data-since="' + P.busy + '">已等 1 秒</span></p>'; A.tick(); }
  function fresh3(from, gap) { return { date: "12-26", from: from, gap: gap, items: [
        { name: "动量空间里的谐振子基态", level: "中", kind: "计算", ids: "D-025，D-036", st: "没做", stem: "把谐振子基态波函数变到动量空间，再算 $\\overline{p^2}$，和坐标空间里的结果对一下。" },
        { name: "负号从哪来", level: "易", kind: "判断", ids: "D-025", st: "没做", stem: "判断：$\\overline{p^2}=\\hbar^2\\displaystyle\\int\\left|\\frac{\\mathrm d\\psi}{\\mathrm dx}\\right|^2\\mathrm dx$ 成立，要求波函数在无穷远处趋于零。" },
        { name: "能级宽度估算", level: "中", kind: "计算", ids: "D-055", st: "没做", stem: "某激发态的平均寿命是 $10^{-8}$ 秒，估算它的能级宽度，换算成谱线的频率宽度。" }] }; }
  function make(from) {
    if (P.busy) return; P.busy = Date.now(); P.form = false; P.err = false; if (S.page === "practice") practice(); A.conn("busy", 3);
    [2, 3].forEach(function (n) { A.later(function () { var x = $(".nth"); if (x) x.textContent = n; }, (n - 1) * 1700); });
    A.later(function () {
      P.busy = 0; A.conn("on"); var b = fresh3(from || "随便出");
      D.batches.unshift(b);
      if (S.page !== "practice") return A.note("practice", "新题出好了");
      /* 已经往下看旧题时补偿滚动，旧题不动 */
      var list = $(".batches"), sc = list.scrollHeight > list.clientHeight + 1 ? list : page, top = sc.scrollTop, h = sc.scrollHeight; $(".making").innerHTML = ""; list.insertAdjacentHTML("afterbegin", batch(b));
      if (top > 120) sc.scrollTop = top + sc.scrollHeight - h; else $$(".srow", $(".batch")).forEach(function (r) { A.mark(r, "remote"); });
      $(".hero .say").textContent = total();
    }, 5200);
  }
  function shutForm() { P.form = false; $(".formbox").innerHTML = ""; var c = $('[data-do="cond"]'); $(".act", c).textContent = "指定条件"; c.setAttribute("aria-expanded", "false"); $("[data-any]").className = "btn p big"; }
  function openQ(b, h) { if (P.form && h !== "none" && A.one() === "fixed") { shutForm(); if (!A.toggle(b)) return A.play($(".qopen", b.closest(".item")), h); } else if (!A.toggle(b)) return; var o = $(".qopen", b.closest(".item")); A.play(o, h); if (h !== "none") A.ensure(o); }

  /* ---------- 漏洞 ---------- */
  var V = { f: "open" };
  /* 这条漏洞出的题里还剩几道没做 */
  function rest(g) { var b = D.batches.find(function (x) { return x.gap === g.id; }), n = b ? b.items.filter(function (q) { return q.st === "没做"; }).length : 0; return { all: b ? b.items.length : 0, left: n }; }
  function openGaps() { return D.gapsAll.map(function (g, i) { return [g, i]; }).filter(function (x) { return x[0].st !== "done"; }).sort(byMade); }
  function byMade(a, b) { return (b[0].st === "made") - (a[0].st === "made") || a[1] - b[1]; }
  function gapRow(g, i) {
    var brief = S.page === "today", w = rest(g);
    var act = g.busy ? '<span class="mark wait gapwait">' + icon("pending") + '<span class="tick" data-since="' + g.busy + '">正在出题，已等 1 秒</span></span>' : g.st === "none" ? btn(brief ? "l sm" : "s sm", "针对它出题", "", 'data-gap="' + i + '"') : g.st === "made" ? btn(brief ? "l sm hot" : "p sm", w.left < w.all ? "继续做，剩 " + w.left + " 道" : "去做这 " + w.left + " 道", "", 'data-do="toprac" data-for="' + g.id + '"') : '<span class="r done2">' + icon("check") + "做过</span>";
    return '<li data-g="' + i + '" data-st="' + g.st + '"><span class="k">' + g.id + '</span><span class="x">' + rich(g.desc) + "</span>" + (brief ? '<i class="lead"></i>' : "") + '<span class="r meta2">' + g.from + "，" + g.date + '</span><span class="act2">' + act + "</span>" + (brief ? "</li>" : '<span class="morebox"><button type="button" class="dots" data-gmore="' + i + '" aria-label="改写或删除" aria-expanded="false">' + icon("more") + "</button></span></li>");
  }
  function gaps() {
    page.innerHTML = hero("", "", "问答和对局里答错的会自动记到这里。交过关联练习题的回答，才算做过。") +
      '<div class="under"><section class="paste addgap"><input name="gap" aria-label="加一条漏洞" placeholder="自己加一条，比如「总把简并度漏掉」">' + btn("s sm", "加进来", "", 'data-do="addgap"') + "</section>" +
      (D.gapsAll.length ? '<section class="gapbox wide">' + chips("gap", [["open", "没补的", 0], ["none", "没出过题", 0], ["made", "出过没做", 0], ["done", "做过", 0]], V.f) + '<div class="gtab">' + thead("tg", ["编号", "错在哪", "从哪来", "怎么补"]) + '<ul class="rows"></ul></div></section>' : "") + "</div>"; gapList();
  }
  /* 题已经出好、只差去做的排在前面 */
  function gapList(h) {
    var all = D.gapsAll, n = { none: 0, made: 0, done: 0 }, box = $(".gapbox .rows"); all.forEach(function (g) { n[g.st]++; }); n.open = n.none + n.made;
    $(".hero .say").textContent = all.length ? (n.open ? "还有 " + n.open + " 条没补" : "漏洞都补上了") : "还没有漏洞"; if (!box) return;
    $$('[data-chip="gap"]').forEach(function (c) { $(".num2", c).textContent = n[c.dataset.v]; });
    var show = all.map(function (g, i) { return [g, i]; }).filter(function (x) { return V.f === "open" ? x[0].st !== "done" : x[0].st === V.f; }).sort(byMade);
    box.innerHTML = show.length ? show.map(function (x) { return gapRow(x[0], x[1]); }).join("") : '<li class="nil">这一档是空的。</li>'; if (h) A.play(box, h);
  }
  function addGap() { var i = $(".addgap input"), v = i.value.trim(); if (!v) return; D.gapsAll.unshift({ id: "手动", desc: v, from: "手动", date: "12-26", st: "none" }); V.f = "open"; if (!$(".gapbox")) gaps(); else { i.value = ""; press($('[data-chip="gap"][data-v="open"]')); gapList(); } A.mark($('.gapbox [data-g="0"]'), "remote"); $(".addgap input").focus(); }
  function gapMake(i) { var g = D.gapsAll[i]; if (g.busy) return; g.busy = Date.now(); $('[data-g="' + i + '"]').outerHTML = gapRow(g, i); A.tick(); A.conn("busy", 3); A.later(function () { delete g.busy; g.st = "made"; D.batches.unshift(fresh3("针对漏洞 " + g.id, g.id)); A.conn("on"); var r = $('[data-g="' + D.gapsAll.indexOf(g) + '"]'); if (r) { r.outerHTML = gapRow(g, D.gapsAll.indexOf(g)); A.mark($('[data-g="' + D.gapsAll.indexOf(g) + '"]'), "remote"); } else A.note("practice", "3 道新题出好了"); }, 4200); }

  /* ---------- 概念 ---------- */
  var K = { q: "", kind: "", st: "all", star: false, pg: 0, open: "" }, LIST = D.list.map(function (s) { var x = s.split("|"); return { id: x[0], name: x[1], kind: x[2], st: ST[x[3]], pg: x[5] }; });
  D.list.forEach(function (s) { var x = s.split("|"); if (x[4] && S.star[x[0]] == null) S.star[x[0]] = true; });
  function locked(id) { return S.started && !S.settled && (id === "D-036" || id === "D-041"); }
  function found() { return LIST.filter(function (c) { var q = K.q.trim().toLowerCase(); return (K.st === "all" || c.st === K.st) && (!K.kind || c.kind === K.kind) && (!K.star || S.star[c.id]) && (!q || (c.id + c.kind).toLowerCase().indexOf(q) >= 0 || (!locked(c.id) && c.name.toLowerCase().indexOf(q) >= 0) || q === c.pg); }); }
  function cRow(c, i) {
    if (locked(c.id)) return '<div class="crow lock"><span class="sbox">' + icon("lock") + '</span><span class="k">' + c.id + '</span><span class="x">作答中，做完再看</span></div>';
    return '<div class="item"><div class="crow" style="--i:' + i + '">' + '<button class="star only" type="button" aria-pressed="' + !!S.star[c.id] + '" data-cstar="' + c.id + '" aria-label="重点">' + icon("star", S.star[c.id] ? "solid" : "") + '</button><button class="srow cbtn" type="button" data-c="' + c.id + '" aria-expanded="false"><span class="k">' + c.id + '</span><span class="x">' + rich(c.name) + '</span><i class="lead"></i><span class="r kind2">' + c.kind + '</span><span class="r pg">第 ' + c.pg + ' 页</span><span class="r c-' + c.st + '">' + icon(c.st) + NAME[c.st] + "</span>" + icon("right", "arr") + '</button></div><div class="open"></div></div>';
  }
  function courseBars() { return '<section class="courses"><h2>四门课</h2>' + D.courses.map(function (c) { var t = c[1] + c[2] + c[3] + c[4]; return '<div class="course"><span class="nm">' + c[0] + '</span><div class="sbar">' + ["mastered", "pending", "misconceived", "untested"].map(function (s, i) { return c[i + 1] ? '<i class="f-' + s + '" style="flex-grow:' + c[i + 1] + ";--i:" + i + '" title="' + NAME[s] + " " + c[i + 1] + '"></i>' : ""; }).join("") + '</div><b class="num2">' + t + "</b></div>"; }).join("") + '<p class="fine">有 ' + D.blocked.length + " 个被前置概念卡住：" + D.blocked.join("、") + "。</p></section>"; }
  var KINDS = ["概念", "公式", "定理", "定律", "方法", "实验"];
  function concepts(noFocus) {
    page.innerHTML = hero("48 个概念，掌握了 22 个", btn("s sm", icon("out") + "导出只读页", "", 'data-do="export"')) +
      '<div class="board"><section class="prog"><h2>量子力学</h2>' + A.sbar() + '<ul class="stats">' + D.status.map(function (s) { return '<li><button type="button" class="stat" data-stat="' + s[0] + '"><span class="c-' + s[0] + '">' + icon(s[0]) + '</span><span class="nm">' + s[1] + '</span><i class="lead"></i><b class="num">' + s[2] + "</b></button></li>"; }).join("") + "</ul></section>" + courseBars() + "</div>" +
      '<div class="under"><section class="clist"><div class="finder"><label class="search">' + icon("search") + '<input name="find" aria-label="找概念" placeholder="编号、名称、公式、页码" value="' + K.q + '"><kbd>/</kbd></label><div class="fchips">' + chips("cst", [["all", "全部"]].concat(D.status.map(function (s) { return [s[0], s[1]]; })), K.st) + '<label class="kindsel"><span>类型</span><select name="ckind"><option value="">都看</option>' + KINDS.map(function (x) { return "<option" + (K.kind === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select></label><button type="button" class="onlystar" aria-pressed="' + K.star + '" data-do="onlystar">' + icon("star", K.star ? "solid" : "") + "只看重点</button></div></div>" + thead("tc", ["", "编号", "名称", "类型", "页码", "状态"]) + '<div class="crows"></div><div class="pager"></div></section></div>';
    list(); if (noFocus !== true && !K.jump) $(".search input").focus({ preventScroll: true }); if (K.jump) { K.jump = false; A.reveal($(".finder")); }
  }
  function list(h) {
    var f = found(), n = Math.min(40, f.length - K.pg * 40);
    $(".crows").innerHTML = f.length ? f.slice(K.pg * 40, K.pg * 40 + 40).map(cRow).join("") : '<div class="none"><p>没有符合的概念。</p>' + btn("s sm", "清掉条件", "", 'data-do="clearfind"') + "</div>";
    $(".pager").innerHTML = f.length ? "<span class=\"fine\">第 " + (K.pg * 40 + 1) + " 到 " + (K.pg * 40 + n) + " 条，共 " + f.length + " 条</span>" + (f.length > 40 ? btn("s sm", "上一页", "", 'data-do="prev"' + (K.pg ? "" : " disabled")) + btn("s sm", "下一页", "", 'data-do="nextp"' + (K.pg ? " disabled" : "")) : "") : "";
    $(".crows").scrollTop = 0; if (h) A.play($(".crows"), h); A.sync(true);
  }
  function openC(b, h) {
    if (!A.toggle(b)) return; var id = b.dataset.c, c = LIST.find(function (x) { return x.id === id; }), stuck = D.blocked.some(function (x) { return c.name.indexOf(x) >= 0; }), it = b.closest(".item");
    $(".open", it).innerHTML = '<section class="cdef"><h3><small>' + c.kind + "</small>" + rich(c.name) + '</h3><div class="def">' + rich(D.defs[id] || "") + '</div><div class="side"><p class="fine">量子力学，第 ' + c.pg + " 页。" + (S.star[id] ? "往年试卷考过 2 次，所以是重点。" : "") + (stuck ? "先学会「电子自旋」和「自旋轨道耦合」。" : "") + '</p><div class="acts2">' + btn("p", "考我这个", "", 'data-do="begin1"') + "</div></div></section>"; shown($(".cdef", it), h); if (h !== "none") A.ensure($(".cdef", it));
  }
  A.openItem = function (b, h) { return b.dataset.c ? openC(b, h) : openQ(b, h); };

  /* ---------- 全部对局：开场在对话里，这里给命令、列出旧的 ---------- */
  var OVER = [
    { say: "通关了", title: "势阱中抛物线初态的能量分布", due: "用了 1 次提示，新记 1 条漏洞。", bones: ["把初态归一化，得 $A=\\sqrt{30/a^5}$", "按阱里的本征态展开，$c_n=\\displaystyle\\int_0^a\\psi_n\\,\\psi(x,0)\\,\\mathrm dx$", "看对称性，$n$ 是偶数的项全为零", "算奇数项，$|c_n|^2=\\dfrac{960}{n^6\\pi^6}$，加起来等于 1，检查通过"], gap: ["D-046", "展开系数忘了取模平方"] },
    { date: "12-22", tail: "通关", title: "不确定度估算谐振子基态能量", due: "12-22 通关，没用提示。", bones: ["写出平均能量 $\\dfrac{\\overline{p^2}}{2m}+\\dfrac12m\\omega^2\\overline{x^2}$", "基态里 $\\bar x=\\bar p=0$，所以 $\\overline{p^2}=(\\Delta p)^2$，$\\overline{x^2}=(\\Delta x)^2$", "代入 $\\Delta p=\\dfrac{\\hbar}{2\\Delta x}$，能量只剩一个变量 $\\Delta x$", "对 $\\Delta x$ 求极小，得 $E=\\dfrac12\\hbar\\omega$"] },
    { date: "12-17", tail: "看了解答", title: "方势垒的透射系数", due: "12-17 认输，看了解答，新记 1 条漏洞。", bones: ["分三个区写出波函数，垒里是指数函数", "在两个边界上让 $\\psi$ 和 $\\psi'$ 都连续", "消去中间系数，得到透射振幅", "$\\kappa a\\gg1$ 时，$T\\approx\\dfrac{16E(V_0-E)}{V_0^2}\\,e^{-2\\kappa a}$"], gap: ["D-049", "垒内波函数写成了正弦函数"] }
  ];
  function newDrill() {
    var old = function (d, x, r, a) { return '<button class="srow" type="button" ' + a + '><span class="k">' + d + '</span><span class="x">' + x + '</span><i class="lead"></i><span class="r">' + r + "</span>" + icon("right", "arr") + "</button>"; };
    page.className = "page p-newdrill"; page.innerHTML = hero(A.idle ? "现在没有在做的对局" : "正在做 1 场对局", "", "对局在 Claude 对话里做，这里同步显示题目、每一步和结论。") + '<div class="under"><section class="steps3 startbox"><h2>在对话里开一场</h2><ol><li><b>复制命令，粘贴到 Claude 对话里</b>' + command("/arc-socratic-drill") + "</li><li><b>把题目发过去</b><p>贴文字、拍照都行。练习题在练习页复制命令，题目会一起带上。</p></li><li><b>在对话里一步步答</b><p>这一页会自动打开那场对局。</p></li></ol></section>" +
      '<section class="recent2">' + (A.idle ? "" : "<h2>正在做的</h2>" + old("12-24", OVER[0].title, "第 2 步", 'data-do="resume"')) + "<h2>做完的</h2>" + OVER.slice(1).map(function (o, i) { return old(o.date, o.title, o.tail, 'data-over="' + (i + 1) + '"'); }).join("") + "</section></div>";
  }
  /* 一场的结果。刚通关时放完整动作，翻旧的只看内容 */
  function ended(o, now, h) {
    page.className = "page p-pass"; page.innerHTML = '<section class="hero" data-how="' + h + '">' + (now ? '<svg class="bigcheck" viewBox="0 0 64 64" aria-hidden="true"><circle pathLength="1" cx="32" cy="32" r="28"/><path pathLength="1" d="M19 33.5l9 9 18-20"/></svg><i class="lamps">' + "<i></i>".repeat(4) + "</i>" : "") + '<p class="say">' + (now ? o.say : o.title) + '</p><div class="acts">' + btn(now ? "p big" : "s", "回今天", "", 'data-go="today"') + btn("s", "全部对局", "", 'data-do="alldrills"') + '</div><p class="fine due">' + o.due + '</p></section><div class="under"><section class="bones"><h2>这道题的骨架</h2><ol>' + o.bones.map(function (x, i) { return '<li style="--i:' + i + '">' + rich(x) + "</li>"; }).join("") + "</ol></section>" +
      (o.gap ? '<section class="gapbox"><h2>新记的漏洞</h2><ul class="rows"><li><span class="k">' + o.gap[0] + '</span><span class="x">' + rich(o.gap[1]) + '</span><i class="lead"></i>' + btn("s sm", "去漏洞页", "", 'data-go="gaps"') + "</li></ul></section>" : "") + "</div>";
  }
  A.pass = function () { A.resetDrill(); A.idle = true; A.counts(); ended(OVER[0], true, "remote"); A.mood(true, $(".bigcheck")); };

  /* ---------- 点击和按键 ---------- */
  A.clicks.push(function (t) {
    var x;
    if ((x = t.closest("[data-chip]"))) {
      var k = x.dataset.chip, v = x.dataset.v; press(x); if (k === "gap") { V.f = v; gapList(A.how()); } else if (k === "cst") { K.st = v; K.pg = 0; list(A.how()); } else { P.cond[k.slice(2)] = v; if (k === "c-n") $(".form .btn.p .info").textContent = v + " 道"; } return true;
    }
    if ((x = t.closest("[data-q]"))) return openQ(x), true; if ((x = t.closest("[data-c]"))) return openC(x), true; if ((x = t.closest("[data-gap]"))) return gapMake(+x.dataset.gap), true;
    if ((x = t.closest("[data-stat]"))) { K.st = x.dataset.stat; K.pg = 0; press($('[data-chip="cst"][data-v="' + K.st + '"]')); list(A.how()); if (!A.one()) A.reveal($(".finder")); return true; }
    if ((x = t.closest(".stat")) && S.page === "today") { K.st = x.dataset.to || "all"; K.jump = true; return false; }
    if ((x = t.closest("[data-cstar]"))) { var id = x.dataset.cstar; S.star[id] = !S.star[id]; x.setAttribute("aria-pressed", S.star[id]); x.innerHTML = icon("star", S.star[id] ? "solid" : ""); x.dataset.pop = "1"; return true; }
    if ((x = t.closest("[data-gmore]"))) { var i = +x.dataset.gmore; A.pop(x.parentNode, '<button type="button" class="mi" data-gedit="' + i + '"><span>改写</span></button><button type="button" class="mi del" data-gdel="' + i + '"><span>删除</span></button>'); return true; }
    if ((x = t.closest("[data-gdel]"))) { var g = +x.dataset.gdel; $$(".menu").forEach(function (m) { m.remove(); }); A.ask("删除这条漏洞？", "删了就不会再针对它出题。已经出过的练习题还在。", "删除", function () { D.gapsAll.splice(g, 1); if (D.gapsAll.length) gapList(); else gaps(); A.counts(); }); return true; }
    if ((x = t.closest("[data-gedit]"))) { var e = +x.dataset.gedit, li = $('[data-g="' + e + '"] .x'); $$(".menu").forEach(function (m) { m.remove(); }); li.innerHTML = '<input class="edit" name="edit" data-e="' + e + '" aria-label="改写">'; $("input", li).value = D.gapsAll[e].desc; $("input", li).focus(); return true; }
    if ((x = t.closest("[data-over]"))) { var ov = OVER[+x.dataset.over]; A.swap(function () { page.textContent = ""; page.dataset.how = A.how(); ended(ov, false, A.how()); page.scrollTop = 0; }, "page"); return true; }
    if ((x = t.closest(".fold"))) { var nx = x.nextElementSibling; if (nx && nx.classList.contains("unfolded")) { nx.remove(); x.setAttribute("aria-expanded", "false"); } else { x.setAttribute("aria-expanded", "true"); x.insertAdjacentHTML("afterend", '<div class="unfolded"></div>'); nx = x.nextElementSibling; nx.append(A.turn({ by: "me", who: "我答", text: "由 $\\displaystyle\\int_0^a A^2x^2(a-x)^2\\,\\mathrm dx=1$ 得 $A^2a^5/30=1$" }), A.turn({ by: "claude", who: "Claude", lead: "对。", text: "积分和系数都对，$A=\\sqrt{30/a^5}$。" })); shown(nx); } return true; }
    if (t.closest(".demo")) return demo(t), true;
    if (!(x = t.closest("[data-do]"))) return false;
    switch (x.dataset.do) {
      case "make": case "retry": make(); return true;
      case "cond": P.form = !P.form; $(".formbox").innerHTML = P.form ? form() : ""; $(".act", x).textContent = P.form ? "收起条件" : "指定条件"; x.setAttribute("aria-expanded", P.form); $("[data-any]").className = "btn " + (P.form ? "s" : "p big"); shown($(".form")); return true;
      case "answer": $(".ans", x.closest(".qopen")).innerHTML = '<div class="def" data-how="' + A.how() + '">' + rich("$\\overline{x^2}=\\left(n+\\dfrac12\\right)\\dfrac{\\hbar}{m\\omega}$") + "</div>"; x.remove(); return true;
      case "resume": to("drill"); return true;
      case "alldrills": delete A.keep.drill; A.swap(function () { page.textContent = ""; page.dataset.how = A.how(); A.mood(null); newDrill(); }, "page"); return true;
      case "toprac": P.want = x.dataset.for || ""; to("practice"); return true;
      case "addgap": addGap(); return true; case "onlystar": K.star = !K.star; K.pg = 0; x.setAttribute("aria-pressed", K.star); x.firstElementChild.classList.toggle("solid", K.star); A.play(x); list(A.how()); return true;
      case "prev": K.pg--; list(A.how()); A.reveal($(".finder")); return true; case "nextp": K.pg++; list(A.how()); A.reveal($(".finder")); return true;
      case "clearfind": K.q = K.kind = ""; K.st = "all"; K.star = false; concepts(); return true;
      case "export": $(".act", x).innerHTML = icon("check") + "已导出 dashboard.html"; A.play(x); return true;
      case "begin1": location.hash = "quiz"; return true;
    }
    return false;
  });
  A.keys.push(function (e) {
    var ta = e.target.matches("textarea,input");
    if (e.key === "/" && !ta && S.page === "concepts") { e.preventDefault(); $(".search input").focus(); return true; }
    if (e.key === "Enter" && !e.repeat) {
      if (e.target.closest(".addgap")) { e.preventDefault(); addGap(); return true; }
      if (e.target.matches(".edit")) { D.gapsAll[+e.target.dataset.e].desc = e.target.value.trim() || D.gapsAll[+e.target.dataset.e].desc; gapList(); return true; }
    }
    return false;
  });
  document.addEventListener("change", function (e) { if (e.target.name === "ckind") { K.kind = e.target.value; K.pg = 0; list(A.how()); } });
  document.addEventListener("input", function (e) { if (e.target.name === "find") { K.q = e.target.value; K.pg = 0; list(); } });

  /* ---------- 今天页的其他情况 ---------- */
  var base = null, TV = "normal";
  A.pages.today0 = null;
  function today() {
    base(); $$(".stat").forEach(function (s, i) { s.dataset.to = D.status[i][0]; }); $(".gapbox .rows").innerHTML = openGaps().slice(0, 3).map(function (x) { return gapRow(x[0], x[1]); }).join("");
    $(".under").insertAdjacentHTML("beforeend", '<section class="undone"><h2>还没提炼的材料</h2><p>第 3 章讲义、2024 年期末卷，共 2 份。回 Claude 运行：</p>' + command("/arc-distill") + "</section>");
    if (S.settled) TV = TV === "normal" ? (S.essay && !S.essay.done ? "grading" : S.ans["D-0360"] && !S.ans["D-0360"].ok && !S.fixed ? "fix" : "none") : TV; else if (!S.started && TV === "normal") TV = "none";
    var h = $(".hero"), u = $(".under"), say = function (s) { $(".say").textContent = s; }, acts = function (a) { $(".acts").innerHTML = a; }, due = function (s) { $(".due").textContent = s; };
    var pick = A.pickHtml();
    if (TV === "fix") { say("有 1 题批好了，要订正"); acts(btn("p big", "订正 1 题", "", 'data-go="quiz"') + btn("s", "看对局，第 2 步", "", 'data-go="drill"')); due("订正过了，这个概念就记成待复验。"); }
    if (TV === "grading") { say("本组正在批改"); acts(btn("p big", "查看进度", "", 'data-go="quiz"') + btn("s", "看对局，第 2 步", "", 'data-go="drill"') + btn("s", "看概念", "", 'data-go="concepts"')); due("批完会在页签上提醒，可以先去做别的。"); }
    if (TV === "none") { say("今天先做 " + (S.pick || 3) + " 个概念"); acts(btn("p big", "开始今天的概念问答", "", 'data-go="quiz"') + pick); due("到期复验 3 个，有误解 3 个，没测过 15 个。"); }
    if (TV === "first") { say("48 个概念都没测过，先做 3 个"); acts(btn("p big", "开始今天的概念问答", "", 'data-go="quiz"') + pick); due("先挑不依赖别的概念的。"); $(".prog").remove(); $$(".gapbox,.recent,.undone", u).forEach(function (n) { n.remove(); }); }
    if (TV === "rest") { say("今天的做完了"); acts(btn("s", "再来一组", "", 'data-go="quiz"') + btn("s", "看对局，第 2 步", "", 'data-go="drill"')); due("下次复验是明天，4 个概念。"); }
    if (TV === "empty") { say("这门课还没有概念"); acts(""); due(""); u.innerHTML = '<section class="steps3"><h2>三步就能开始</h2><ol><li><b>把材料放进来</b><p>讲义、作业、往年试卷都行，放在课题文件夹里。</p></li><li><b>转成文字</b>' + command("/arc-materials") + "</li><li><b>提炼概念</b>" + command("/arc-distill") + "</li></ol></section>"; }
    if (TV === "load") { say("正在读学习记录"); acts('<span class="hold"></span>'); due(""); u.innerHTML = ""; }
    if (TV === "bad") u.insertAdjacentHTML("afterbegin", '<section class="errbox">' + icon("misconceived") + "<p>`gaps.md` 第 12 行读不出来，日期写成了「12-2x」。这一条先跳过了，其余照常。</p></section>");
    $$(".errbox p").forEach(function (p) { p.innerHTML = p.textContent.replace(/`([^`]+)`/g, "<code>$1</code>"); });
  }

  /* ---------- 只在样式稿里有：演示状态 ---------- */
  var DEMO = [
    ["今天页", [["t:normal", "有没做完的"], ["t:fix", "有要订正的"], ["t:grading", "只剩等批改的"], ["t:none", "没有没做完的"], ["t:first", "第一次打开"], ["t:rest", "今天做完了"], ["t:empty", "还没有概念"], ["t:load", "加载中"], ["t:bad", "有一行读不了"]]],
    ["Claude 和服务", [["c:on", "在线"], ["c:busy", "正在批"], ["c:slow", "45 秒没进展"], ["c:wait", "等待连接"], ["c:off", "会话关了"], ["c:down", "服务停了"], ["c:lost", "交的时候断了"], ["c:moved", "服务重开过"], ["c:dup", "另一页交过了"]]],
    ["问答", [["q:start", "开场卡"], ["q:ask", "重新做这一组"], ["q:eight", "8 个概念的进度"], ["q:wrong", "公式写错"], ["q:essay", "简答题"], ["q:said", "简答在对话里答了"]]],
    ["对局", [["d:turn", "轮到你答"], ["d:wait", "Claude 在看"], ["d:list", "全部对局"], ["d:none", "没有在做的"], ["d:pass", "刚通关"]]],
    ["练习、漏洞、概念", [["p:empty", "没有练习题"], ["p:err", "出题失败"], ["g:empty", "没有漏洞"], ["k:none", "搜不到"]]]
  ];
  var box = document.createElement("div"); box.className = "demo"; box.innerHTML = '<button type="button" class="demo-t">演示状态</button><button type="button" class="demo-s">模拟：在对话里答</button>'; A.app.append(box);
  function demo(t) {
    if (t.closest(".demo-s")) return S.page === "quiz" ? A.said() : A.round(); var x = t.closest("[data-demo]"), p = $(".demo-p"); if (!x) { if (p) return p.remove(); box.insertAdjacentHTML("beforeend", '<div class="demo-p"><p>只在样式稿里有，用来看不容易点出来的情况</p>' + DEMO.map(function (g) { return "<h3>" + g[0] + "</h3><div>" + g[1].map(function (d) { return '<button type="button" data-demo="' + d[0] + '">' + d[1] + "</button>"; }).join("") + "</div>"; }).join("") + "</div>"); return; }
    if (p) p.remove(); A.how("key"); scene(x.dataset.demo);
  }
  function to(p) { if (location.hash === "#" + p) A.go(p); else location.hash = p; }
  function scene(k) {
    var a = k[0], v = k.slice(2), wait = function (f) { setTimeout(f, 80); };
    if (a === "t") { TV = v; to("today"); }
    if (a === "c") {
      A.strip(null); A.conn({ on: "on", busy: "busy", slow: "slow", wait: "wait", off: "off", down: "down" }[v] || "on", 2);
      if (v === "off") A.strip("wait", "unlink", "Claude 会话关了，答案已存好。回 Claude 运行 <code>/arc-dashboard</code> 后接着批。", "复制命令", 'data-copy="/arc-dashboard"');
      if (v === "down") A.strip("bad", "unlink", "服务停了，还没交出去。字存在这个浏览器里，回 Claude 运行 <code>/arc-dashboard</code> 重开。", "复制命令", 'data-copy="/arc-dashboard"');
      if (v === "lost") A.strip("bad", "pending", "不确定有没有交上，正在核对。先别重交，你写的字还在。");
      if (v === "moved") A.strip("wait", "link", "已在新页面打开，草稿会带过去，这一页可以关了。", "去新页面", 'data-go="today"');
      if (v === "dup") A.strip("wait", "lock", "这题在另一个标签页交过了。你这边写的字还在，可以复制。", "复制我写的", 'data-copy="草稿"');
    }
    if (a === "q") { Object.assign(S, A.fresh(), { started: v !== "start" }); if (v === "wrong") S.at = 1; if (v === "essay" || v === "said") S.at = 4; delete A.keep.quiz; if (S.page === "quiz") page.textContent = ""; A.mood(null); S.page = "today"; to("quiz"); A.go("quiz");
      if (v === "said") wait(function () { $("#ans").value = "因为动量不能是零"; A.said(); });
      if (v === "eight") wait(function () { $(".segs").innerHTML = ["D-012", "D-018", "D-021", "D-036", "D-041", "D-046", "D-055", "D-063"].map(function (c, i) { return '<i class="' + (i === 3 ? "on" : "") + '" style="--p:' + (i < 3 ? 1 : i === 3 ? .5 : 0) + '"><em>' + c + "</em></i>"; }).join("") + '<u class="needle" style="--at:.4375"></u>'; $(".left2").textContent = "第 4 个概念，共 8 个"; });
      if (v === "wrong") wait(function () { var i = $("#ans"); i.value = "(n+1/2 hbar/(m omega)"; A.preview(i); }); }
    if (a === "d") {
      A.resetDrill(); A.over = false; A.idle = v === "none"; if (S.page === "drill") page.textContent = ""; S.page = "today"; D.drill.steps = [["摸底", "1 轮", "done"], ["第 1 步", "2 轮，通过", "done"], ["第 2 步", "进行中", "now"], ["第 3 步", "", ""], ["写骨架", "", ""]]; to("drill"); A.go("drill");
      wait(function () { if (v === "wait") A.round(); if (v === "list") newDrill(); if (v === "pass") A.pass(); });
    }
    if (a === "p") { var keep = D.batches; if (v === "empty") { D.batches = []; to("practice"); wait(function () { D.batches = keep; }); } else { P.err = true; P.form = true; to("practice"); wait(function () { P.err = false; }); } }
    if (a === "g") { var g = D.gapsAll; D.gapsAll = []; to("gaps"); wait(function () { D.gapsAll = g; }); }
    if (a === "k") { K.q = "拉格朗日"; to("concepts"); }
  }

  base = A.pages.today; A.pages.today = today; A.pages.practice = practice; A.pages.gaps = gaps; A.pages.concepts = concepts; A.pages.newdrill = newDrill;
  A.start();
})();
