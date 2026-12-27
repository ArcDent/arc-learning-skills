/* 样式稿的其余页面：练习、漏洞、概念、全部对局、通关与历史查看，以及仅样式稿专用的「演示状态」。 */
(function () {
  "use strict";
  var A = window.ARC, D = window.DATA, $ = A.$, $$ = A.$$, esc = A.esc, md = A.md, mdInline = A.mdInline, icon = A.icon, btn = A.btn, S = A.S;
  var ST = { m: "mastered", p: "pending", x: "misconceived", u: "untested" };
  var NAME = { mastered: "已掌握", pending: "待复验", misconceived: "有误解", untested: "未测" };

  function pageEl() { return A.page; }
  function chips(k, list, cur) {
    return '<div class="chips" role="group">' + list.map(function (x) {
      return '<button type="button" data-chip="' + k + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (x[0] === cur) + '">' + esc(x[1]) + (x[2] == null ? "" : ' <b class="num2">' + x[2] + "</b>") + "</button>";
    }).join("") + "</div>";
  }
  function hero(say, acts, due) {
    return '<section class="hero sm"><p class="say">' + say + '</p><div class="acts">' + (acts || "") + "</div>" + (due ? '<p class="fine due">' + due + "</p>" : "") + "</section>";
  }
  function command(c) { return '<div class="cmd"><code>' + esc(c) + "</code>" + btn("s sm", "复制", "", 'data-copy="' + esc(c) + '"') + "</div>"; }
  function press(x) { if (!x) return; var g = x.parentNode; $$("[aria-pressed]", g).forEach(function (b) { b.setAttribute("aria-pressed", b === x); }); A.play(g); }
  function to(p) { if (location.hash === "#" + p) A.go(p); else location.hash = p; }
  function pagerHtml(pg, size, total, unit, pre) {
    if (!total) return "";
    var from = pg * size + 1, end = Math.min(total, (pg + 1) * size);
    return '<span class="fine">第 ' + from + " 到 " + end + " " + unit + "，共 " + total + " " + unit + "</span>" +
      (total > size ? btn("s sm", "上一页", "", 'data-do="' + pre + 'prev"' + (pg ? "" : " disabled")) + btn("s sm", "下一页", "", 'data-do="' + pre + 'next"' + (end < total ? "" : " disabled")) : "");
  }

  /* ---------- 练习（懒渲染公式、点题自动收起条件保滚动、双段无缝参考答案、局部分页） ---------- */
  var P = { form: false, cond: { range: "都行", level: "中", kind: "计算", n: "3" }, busy: 0, err: false, pg: 0, want: "", ansCache: {} };
  function allPracticeItems() {
    var out = [];
    D.batches.forEach(function (b, bi) {
      b.items.forEach(function (q, qi) { out.push({ b: b, bi: bi, q: q, qi: qi }); });
    });
    return out;
  }
  function formHtml() {
    var f = [["range", "范围", ["都行", "有误解的", "重点", "没测过的"]], ["level", "难度", ["易", "中", "难"]], ["kind", "题型", ["都行", "计算", "选择", "判断", "证明"]], ["n", "几道", ["1", "3", "5"]]];
    return '<section class="form"><h2>指定条件</h2>' + f.map(function (x) {
      return '<div class="frow"><span class="flab">' + x[1] + "</span>" + chips("c-" + x[0], x[2].map(function (v) { return [v, v]; }), P.cond[x[0]]) + "</div>";
    }).join("") + '<div class="acts2">' + btn("p", "按这个出题", P.cond.n + " 道", 'data-do="make"') + "</div></section>";
  }
  /* 折叠态不预跑题干 KaTeX，点开再懒渲染 */
  function pItemHtml(entry, idx) {
    var q = entry.q, pid = q.id || (entry.bi + "-" + entry.qi);
    return '<div class="item" data-pid="' + esc(pid) + '"><button class="srow" type="button" data-q="' + esc(pid) + '" aria-expanded="false"' + (q.st === "没做" ? " data-first" : "") + ' style="--i:' + idx + '"><span class="k">第 ' + (entry.qi + 1) + ' 题</span><span class="x">' + mdInline(q.name) + '</span><span class="r lv">' + esc(q.level) + '</span><span class="r kd">' + esc(q.kind) + '</span><span class="r ids">' + esc(q.ids) + '</span><span class="r st2" data-done="' + (q.st === "做过") + '">' + esc(q.st) + "</span>" + icon("right", "arr") + '</button><div class="open"></div></div>';
  }
  function findEntry(pid) { return allPracticeItems().find(function (e) { return (e.q.id || (e.bi + "-" + e.qi)) === pid; }); }
  function renderBatches(h) {
    var pgEl = pageEl(), box = $(".batches", pgEl), pager = $(".pager", pgEl); if (!box) return;
    var flat = allPracticeItems(), slice = flat.slice(P.pg * 30, P.pg * 30 + 30), groups = [];
    slice.forEach(function (e) {
      var last = groups[groups.length - 1];
      if (!last || last.b !== e.b) groups.push({ b: e.b, list: [e] }); else last.list.push(e);
    });
    var idx = 0;
    box.innerHTML = groups.map(function (g) {
      return '<section class="batch"' + (g.b.gap ? ' data-for-gap="' + esc(g.b.gap) + '"' : "") + "><h2>" + esc(g.b.date) + "，" + g.b.items.length + " 道，" + mdInline(g.b.from) + '</h2><div class="items">' +
        g.list.map(function (e) { return pItemHtml(e, idx++); }).join("") + "</div></section>";
    }).join("");
    if (pager) pager.innerHTML = pagerHtml(P.pg, 30, flat.length, "道", "p");
    if (h) A.play(box, h);
  }
  function totalPractice() {
    var n = 0, d = 0;
    D.batches.forEach(function (b) { b.items.forEach(function (q) { n++; if (q.st === "做过") d++; }); });
    return n ? "练习题 " + n + " 道，做过 " + d + " 道" : "还没有练习题";
  }
  function practice() {
    var pgEl = pageEl(), all = D.batches.length, on = P.form || !all;
    pgEl.innerHTML = hero(totalPractice(), btn(on ? "s" : "p big", "随便出 3 道", "", 'data-do="make" data-any') + btn("s", on ? "收起条件" : "指定条件", "", 'data-do="cond" aria-expanded="' + on + '"'),
      all ? "在 " + A.clientLabel() + " 对话里做，可以拍照发过去。想练某个漏洞，去漏洞页点「针对它出题」。" : "选好条件就能出，材料里有往年试卷时会照着它的样子出。") +
      '<div class="under">' + (P.err ? '<section class="errbox">' + icon("misconceived") + "<p>没出成：<code>激光原理/materials.md</code> 第 41 行的表格少一列，读不出来。你选的条件还在。</p>" + btn("s sm", "再试一次", "", 'data-do="retry"') + "</section>" : "") +
      '<div class="formbox">' + (on ? formHtml() : "") + '</div><div class="making"></div><div class="batches"></div><div class="pager"></div></div>';
    renderBatches();
    if (P.busy) showMaking();
    var goGap = P.want && $('[data-for-gap="' + P.want + '"]', pgEl); P.want = "";
    if (goGap) {
      $$("[data-first]", pgEl).forEach(function (x) { x.removeAttribute("data-first"); });
      var q = $$(".srow", goGap).find(function (x) { return $(".st2", x).dataset.done === "false"; });
      if (q) q.dataset.first = "";
    }
    A.sync(true);
    if (goGap) requestAnimationFrame(function () { A.reveal(goGap); });
  }
  function showMaking() {
    var m = $(".making", pageEl()); if (!m) return;
    m.innerHTML = '<p class="mark wait">' + icon("pending") + (S.manual ? esc(A.sayContinue()) + "就开始出题" : '<span>正在出第 <b class="nth">1</b> 道，共 3 道，</span><span class="tick" data-since="' + P.busy + '">已等 1 秒</span>') + "</p>";
    A.tick();
  }
  function fresh3(from, gap) {
    var ts = Date.now().toString(36);
    return { date: "12-27", from: from, gap: gap, items: [
      { id: "P-" + ts + "-1", name: "动量空间里的谐振子基态", level: "中", kind: "计算", ids: "D-025，D-036", st: "没做", stem: "把谐振子基态波函数变到动量空间，再算 $\\overline{p^2}$，和坐标空间里的结果对一下。" },
      { id: "P-" + ts + "-2", name: "负号从哪来", level: "易", kind: "判断", ids: "D-025", st: "没做", stem: "判断：$\\overline{p^2}=\\hbar^2\\displaystyle\\int\\left|\\frac{\\mathrm d\\psi}{\\mathrm dx}\\right|^2\\mathrm dx$ 成立，要求波函数在无穷远处趋于零。" },
      { id: "P-" + ts + "-3", name: "能级宽度估算", level: "中", kind: "计算", ids: "D-055", st: "没做", stem: "某激发态的平均寿命是 $10^{-8}$ 秒，估算它的能级宽度，换算成谱线的频率宽度。" }
    ]};
  }
  function make(from) {
    if (P.busy) return; P.busy = Date.now(); P.form = false; P.err = false;
    if (S.page === "practice") practice();
    A.conn(S.manual ? "manual-wait" : "busy", 3);
    if (S.manual) return;
    [2, 3].forEach(function (n) { A.later(function () { var x = $(".nth"); if (x) x.textContent = n; }, (n - 1) * 1400); });
    A.later(function () {
      P.busy = 0; A.conn("on"); var b = fresh3(from || "随便出");
      D.batches.unshift(b); P.pg = 0;
      if (S.page !== "practice") return A.note("practice", "新题出好了");
      var pgEl = pageEl(), top = pgEl.scrollTop, h = pgEl.scrollHeight;
      $(".making", pgEl).innerHTML = "";
      renderBatches();
      if (top > 120) pgEl.scrollTop = top + pgEl.scrollHeight - h;
      else $$(".srow", $(".batch", pgEl)).forEach(function (r) { A.mark(r, "remote"); });
      $(".hero .say", pgEl).textContent = totalPractice();
    }, 4200);
  }
  function shutForm() {
    P.form = false;
    var fb = $(".formbox", pageEl()); if (fb) fb.innerHTML = "";
    var c = $('[data-do="cond"]', pageEl());
    if (c) { $(".act", c).textContent = "指定条件"; c.setAttribute("aria-expanded", "false"); }
    var any = $("[data-any]", pageEl()); if (any) any.className = "btn p big";
  }
  function openQ(b, h) {
    var pgEl = pageEl();
    /* 点任意题卡自动收起「指定条件」表单（保留已选条件），并用零帧滚动补偿钉住当前题卡 */
    if (P.form && h !== "none") {
      var beforeTop = b.getBoundingClientRect().top;
      shutForm();
      var delta = b.getBoundingClientRect().top - beforeTop;
      if (delta) pgEl.scrollTop += delta;
    }
    if (!A.toggle(b)) return;
    var pid = b.dataset.q, entry = findEntry(pid); if (!entry) return;
    var q = entry.q, it = b.closest(".item"), openBox = $(".open", it);
    var cmd = A.skillCmd("arc-socratic-drill", entry.b.date + " 第 " + (entry.qi + 1) + " 题");
    var ansBtn = S.isExport ? "" : (q.open ? btn("btn-ans sm", "看参考答案", "", 'data-do="answer" data-pid="' + esc(pid) + '" aria-expanded="false"') : '<span class="fine key">' + icon("lock") + "对局通关或认输后能看答案</span>");
    openBox.innerHTML = '<section class="qopen"><div class="qopen-top"><h3><small>第 ' + (entry.qi + 1) + " 题</small>" + mdInline(q.name) + '</h3><div class="q">' + md(q.stem) + '</div><div class="acts2">' +
      btn("p", "复制开局命令", "", 'data-copy="' + esc(cmd) + '" data-done="已复制，去 ' + esc(A.clientLabel()) + ' 粘贴"') + ansBtn + '</div></div><div class="ans"></div></section>';
    var qo = $(".qopen", openBox);
    A.revealPrep(qo, h);
    if (h !== "none") A.ensure(qo);
  }
  function toggleAnswer(x) {
    var pid = x.dataset.pid, qo = x.closest(".qopen"), ans = $(".ans", qo);
    if (!ans) return;
    if (x.getAttribute("aria-expanded") === "true") {
      ans.innerHTML = "";
      x.setAttribute("aria-expanded", "false");
      $(".act", x).textContent = "看参考答案";
      return;
    }
    var entry = findEntry(pid), raw = entry && entry.q.answer;
    if (!raw) return;
    /* 缓存命中：本地即时，走 prep -> rAF -> pointer 轻展开；首次读取：模拟服务拉取，播 .fresh */
    if (P.ansCache[pid]) {
      ans.innerHTML = P.ansCache[pid];
      x.setAttribute("aria-expanded", "true");
      $(".act", x).textContent = "收起参考答案";
      A.revealPrep(ans, A.how());
      A.ensure(ans);
      return;
    }
    x.disabled = true; $(".act", x).textContent = "正在读答案";
    A.later(function () {
      if (!ans.isConnected) return;
      var html = md(A.stripAnswerMeta(raw), true);
      P.ansCache[pid] = html;
      ans.innerHTML = html;
      x.disabled = false; x.setAttribute("aria-expanded", "true");
      $(".act", x).textContent = "收起参考答案";
      A.mark(ans, "remote");
      A.ensure(ans);
    }, 220);
  }

  /* ---------- 漏洞（--i 补全、单列退化、自动折行单行语义改写框） ---------- */
  var V = { f: "open", editing: -1 };
  function rest(g) {
    var b = D.batches.find(function (x) { return x.gap === g.id; });
    var n = b ? b.items.filter(function (q) { return q.st === "没做"; }).length : 0;
    return { all: b ? b.items.length : 0, left: n };
  }
  function openGaps() { return D.gapsAll.map(function (g, i) { return [g, i]; }).filter(function (x) { return x[0].st !== "done"; }).sort(byMade); }
  function byMade(a, b) { return (b[0].st === "made") - (a[0].st === "made") || a[1] - b[1]; }
  function gapRow(g, i, orderIdx) {
    var brief = S.page === "today", w = rest(g), editing = !brief && V.editing === i;
    var act = S.isExport ? "" : g.busy ? '<span class="mark wait gapwait">' + icon("pending") + (S.manual ? esc(A.sayContinue()) : '<span class="tick" data-since="' + g.busy + '">正在出题，已等 1 秒</span>') + "</span>"
      : g.st === "none" ? btn(brief ? "l sm" : "s sm", "针对它出题", "", 'data-gap="' + i + '"')
      : g.st === "made" ? btn(brief ? "l sm hot" : "p sm", w.left < w.all ? "继续做，剩 " + w.left + " 道" : "去做这 " + w.left + " 道", "", 'data-do="toprac" data-for="' + esc(g.id) + '"')
      : '<span class="r done2">' + icon("check") + "做过</span>";
    var body = editing ? '<div class="gap-edit"><textarea rows="1" data-e="' + i + '" aria-label="改写漏洞">' + esc(g.desc) + '</textarea><div class="gap-edit-acts">' + btn("p sm", "保存", "", 'data-do="savegap" data-e="' + i + '"') + btn("t sm", "取消", "", 'data-do="cancelgap"') + "</div></div>" : mdInline(g.desc);
    return '<li data-g="' + i + '" data-st="' + g.st + '"' + (editing ? " data-editing" : "") + ' style="--i:' + (orderIdx != null ? orderIdx : 0) + '"><span class="k">' + esc(g.id) + '</span><span class="x">' + body + '</span><span class="r meta2">' + esc(g.from) + "，" + esc(g.date) + '</span><span class="act2">' + act + "</span>" +
      (brief || S.isExport ? "</li>" : '<span class="morebox"><button type="button" class="dots" data-gmore="' + i + '" aria-label="改写或删除" aria-expanded="false">' + icon("more") + "</button></span></li>");
  }
  function gaps() {
    var pgEl = pageEl();
    pgEl.innerHTML = hero("", "", "问答和对局里答错的会自动记到这里。交过关联练习题的回答，才算做过。") +
      '<div class="under">' + (S.isExport ? "" : '<section class="paste addgap"><input name="gap" aria-label="加一条漏洞" placeholder="自己加一条，比如「总把简并度漏掉」">' + btn("s sm", "加进来", "", 'data-do="addgap"') + "</section>") +
      (D.gapsAll.length ? '<section class="gapbox wide">' + chips("gap", [["open", "没补的", 0], ["none", "没出过题", 0], ["made", "出过没做", 0], ["done", "做过", 0]], V.f) + '<div class="gtab"><ul class="rows"></ul></div></section>' : "") + "</div>";
    gapList();
  }
  function gapList(h) {
    var pgEl = pageEl(), all = D.gapsAll, n = { none: 0, made: 0, done: 0 }, box = $(".gapbox .rows", pgEl);
    all.forEach(function (g) { n[g.st]++; }); n.open = n.none + n.made;
    var say = $(".hero .say", pgEl); if (say) say.textContent = all.length ? (n.open ? "还有 " + n.open + " 条没补" : "漏洞都补上了") : "还没有漏洞";
    if (!box) return;
    $$('[data-chip="gap"]', pgEl).forEach(function (c) { $(".num2", c).textContent = n[c.dataset.v]; });
    var show = all.map(function (g, i) { return [g, i]; }).filter(function (x) { return V.f === "open" ? x[0].st !== "done" : x[0].st === V.f; }).sort(byMade);
    box.innerHTML = show.length ? show.map(function (x, idx) { return gapRow(x[0], x[1], idx); }).join("") : '<li class="nil">这一档是空的。</li>';
    if (V.editing >= 0) {
      var ta = $('.gap-edit textarea[data-e="' + V.editing + '"]', box);
      if (ta) { A.grow(ta); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    }
    if (h) A.play(box, h);
  }
  function addGap() {
    var i = $(".addgap input", pageEl()), v = i && i.value.trim(); if (!v) return;
    D.gapsAll.unshift({ id: "手动", desc: v, from: "手动", date: "12-27", st: "none" });
    V.f = "open"; V.editing = -1;
    if (!$(".gapbox", pageEl())) gaps(); else { i.value = ""; press($('[data-chip="gap"][data-v="open"]')); gapList(); }
    A.mark($('.gapbox [data-g="0"]', pageEl()), "remote");
    A.counts();
    var ni = $(".addgap input", pageEl()); if (ni) ni.focus();
  }
  function saveGap(idx) {
    var ta = $('.gap-edit textarea[data-e="' + idx + '"]', pageEl()); if (!ta) return;
    var val = ta.value.replace(/\r?\n/g, " ").trim();
    V.editing = -1;
    if (val) D.gapsAll[idx].desc = val;
    gapList();
    var li = $('[data-g="' + idx + '"]', pageEl());
    if (li && val) A.mark(li, "remote");
  }
  function cancelGapEdit() {
    if (V.editing < 0) return false;
    var idx = V.editing; V.editing = -1; gapList();
    var b = $('[data-gmore="' + idx + '"]', pageEl()); if (b) b.focus();
    return true;
  }
  function gapMake(i) {
    var g = D.gapsAll[i]; if (!g || g.busy) return;
    g.busy = Date.now();
    var li = $('[data-g="' + i + '"]', pageEl()); if (li) li.outerHTML = gapRow(g, i, 0);
    A.tick(); A.conn(S.manual ? "manual-wait" : "busy", 3);
    if (S.manual) return;
    A.later(function () {
      delete g.busy; g.st = "made"; D.batches.unshift(fresh3("针对漏洞 " + g.id, g.id)); A.conn("on");
      var curIdx = D.gapsAll.indexOf(g), r = $('[data-g="' + curIdx + '"]', pageEl());
      if (r) { r.outerHTML = gapRow(g, curIdx, 0); A.mark($('[data-g="' + curIdx + '"]', pageEl()), "remote"); }
      else A.note("practice", "3 道新题出好了");
    }, 3600);
  }

  /* ---------- 概念（.searchbar 与 .fchips 平级仅搜索框吸顶、/ 下一帧全选、100ms 搜索防抖） ---------- */
  var K = { q: "", kind: "", st: "all", star: false, pg: 0, jump: false }, searchTimer = 0;
  var LIST = D.list.map(function (s) { var x = s.split("|"); return { id: x[0], name: x[1], kind: x[2], st: ST[x[3]], pg: x[5] }; });
  D.list.forEach(function (s) { var x = s.split("|"); if (x[4] && S.star[x[0]] == null) S.star[x[0]] = true; });
  function locked(id) { return !S.isExport && S.started && !S.settled && (id === "D-036" || id === "D-041"); }
  function found() {
    var q = K.q.trim().toLowerCase();
    return LIST.filter(function (c) {
      if (K.st !== "all" && c.st !== K.st) return false;
      if (K.kind && c.kind !== K.kind) return false;
      if (K.star && !S.star[c.id]) return false;
      if (!q) return true;
      var hay = (c.id + " " + c.kind + " " + c.pg + (locked(c.id) ? "" : " " + c.name + " " + (D.defs[c.id] || ""))).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function cRow(c, i) {
    if (locked(c.id)) return '<div class="crow lock"><span class="sbox">' + icon("lock") + '</span><span class="k">' + c.id + '</span><span class="x">作答中，做完再看</span></div>';
    return '<div class="item" data-cid="' + c.id + '"><div class="crow" style="--i:' + i + '">' +
      (S.isExport ? '<span class="sbox">' + (S.star[c.id] ? icon("star", "solid c-pending") : "") + "</span>"
        : '<button class="star only" type="button" aria-pressed="' + !!S.star[c.id] + '" data-cstar="' + c.id + '" aria-label="重点">' + icon("star", S.star[c.id] ? "solid" : "") + "</button>") +
      '<button class="srow cbtn" type="button" data-c="' + c.id + '" aria-expanded="false"><span class="k">' + c.id + '</span><span class="x">' + mdInline(c.name) + '</span><span class="r kind2">' + c.kind + '</span><span class="r pg">第 ' + c.pg + ' 页</span><span class="r c-' + c.st + '">' + icon(c.st) + NAME[c.st] + "</span>" + icon("right", "arr") + '</button></div><div class="open"></div></div>';
  }
  function courseBars() {
    return '<section class="courses"><h2>四门课</h2>' + D.courses.map(function (c) {
      var t = c[1] + c[2] + c[3] + c[4];
      return '<div class="course"><span class="nm">' + esc(c[0]) + '</span><div class="sbar">' +
        ["mastered", "pending", "misconceived", "untested"].map(function (s, i) {
          return c[i + 1] ? '<i class="f-' + s + '" style="flex-grow:' + c[i + 1] + ";--i:" + i + '" title="' + NAME[s] + " " + c[i + 1] + '"></i>' : "";
        }).join("") + '</div><b class="num2">' + t + "</b></div>";
    }).join("") + '<p class="fine">有 ' + D.blocked.length + " 个被前置概念卡住：" + D.blocked.map(mdInline).join("、") + "。</p></section>";
  }
  var KINDS = ["概念", "公式", "定理", "定律", "方法", "实验"];
  function concepts(h) {
    var pgEl = pageEl();
    pgEl.innerHTML = hero("48 个概念，掌握了 22 个", S.isExport ? "" : btn("s sm", icon("out") + "导出只读页", "", 'data-do="export"')) +
      '<div class="board"><section class="prog"><h2>' + esc(D.topic) + "</h2>" + A.sbar() + '<ul class="stats">' +
      D.status.map(function (s) { return '<li><button type="button" class="stat" data-stat="' + s[0] + '"><span class="c-' + s[0] + '">' + icon(s[0]) + '</span><span class="nm">' + s[1] + '</span><b class="num">' + s[2] + "</b></button></li>"; }).join("") +
      "</ul></section>" + courseBars() + "</div>" +
      '<div class="under"><section class="clist">' +
      '<div class="searchbar"><label class="search">' + icon("search") + '<input name="find" aria-label="找概念" placeholder="编号、名称、定义、页码" value="' + esc(K.q) + '"><kbd>/</kbd></label></div>' +
      '<div class="fchips">' + chips("cst", [["all", "全部"]].concat(D.status.map(function (s) { return [s[0], s[1]]; })), K.st) +
      '<label class="kindsel"><span>类型</span><select name="ckind"><option value="">都看</option>' + KINDS.map(function (x) { return "<option" + (K.kind === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select></label>' +
      '<button type="button" class="onlystar" aria-pressed="' + K.star + '" data-do="onlystar">' + icon("star", K.star ? "solid" : "") + "只看重点</button></div>" +
      '<div class="crows"></div><div class="pager"></div></section></div>';
    cList();
    if (K.jump) { K.jump = false; A.reveal($(".searchbar", pgEl)); }
    else if (h === "pointer" && A.finePointer.matches) {
      var si = $('.search input', pgEl); if (si) si.focus({ preventScroll: true });
    }
  }
  function cList(h) {
    var pgEl = pageEl(), rows = $(".crows", pgEl), pager = $(".pager", pgEl); if (!rows) return;
    var f = found();
    rows.innerHTML = f.length ? f.slice(K.pg * 40, K.pg * 40 + 40).map(cRow).join("") : '<div class="none"><p>没有符合的概念。</p>' + btn("s sm", "清掉条件", "", 'data-do="clearfind"') + "</div>";
    if (pager) pager.innerHTML = pagerHtml(K.pg, 40, f.length, "条", "k");
    rows.scrollTop = 0;
    if (h) A.play(rows, h);
    A.sync(true);
  }
  function openC(b, h) {
    if (!A.toggle(b)) return;
    var id = b.dataset.c, c = LIST.find(function (x) { return x.id === id; }), it = b.closest(".item");
    var miss = D.missing[id] || [];
    var metaParts = [esc(D.topic) + "，第 " + esc(c.pg) + " 页"];
    if (S.star[id]) metaParts.push("往年试卷考过 2 次，所以是重点");
    if (miss.length) metaParts.push("先学会 " + miss.map(function (m) { return "「" + mdInline(m) + "」"; }).join("和"));
    $(".open", it).innerHTML = '<section class="cdef"><h3><small>' + esc(c.kind) + "</small>" + mdInline(c.name) + '</h3><div class="def">' + md(D.defs[id] || "") + '</div><div class="side"><p class="fine">' + metaParts.join("。") + '。</p><div class="acts2">' +
      (S.isExport ? "" : btn("p", "考我这个", "", 'data-do="begin1"')) + "</div></div></section>";
    var cd = $(".cdef", it);
    A.revealPrep(cd, h);
    if (h !== "none") A.ensure(cd);
  }
  A.openItem = function (b, h) { return b.dataset.c ? openC(b, h) : openQ(b, h); };

  /* ---------- 全部对局与通关 / 历史查看（公式渲染、自适应骨架列数、回到当前对局、新对局横幅） ---------- */
  var OVER = [
    {
      say: "通关了", title: "势阱中 $\\psi(x,0)=Ax(a-x)$ 的能量分布",
      due: "摸底时「把总磁矩写成 $\\vec J=\\vec L+\\vec S$ 且 $g_J \\neq 1$」验证为错；本场用了 1 次提示，按步骤走通全部 3 个大步后进入终局，新记 1 条漏洞。",
      bones: [
        "把初态归一化，得 $A=\\sqrt{30/a^5}$",
        "按阱里的本征态展开，$c_n=\\displaystyle\\int_0^a\\psi_n\\,\\psi(x,0)\\,\\mathrm dx$，由对称性消去 $n$ 为偶数的项",
        "算奇数项得 $|c_n|^2=\\dfrac{960}{n^6\\pi^6}$，求和为 $1$，验证通过"
      ],
      gap: ["D-046", "展开系数 $c_n \\neq |c_n|^2$，忘了取模平方"]
    },
    {
      date: "12-22", tail: "通关", title: "不确定度估算谐振子基态能量",
      due: "12-22 通关，没用提示，骨架 4 步一次过。",
      bones: [
        "写出平均能量 $\\dfrac{\\overline{p^2}}{2m}+\\dfrac12m\\omega^2\\overline{x^2}$",
        "基态里 $\\bar x=\\bar p=0$，所以 $\\overline{p^2}=(\\Delta p)^2$，$\\overline{x^2}=(\\Delta x)^2$",
        "代入 $\\Delta p=\\dfrac{\\hbar}{2\\Delta x}$，能量只剩一个变量 $\\Delta x$",
        "对 $\\Delta x$ 求极小，得 $E=\\dfrac12\\hbar\\omega$"
      ]
    },
    {
      date: "12-17", tail: "看了解答", title: "方势垒的透射系数（5 步骨架示例）",
      due: "12-17 认输，看了解答，新记 1 条漏洞。",
      bones: [
        "把空间分为入射区、势垒区与透射区写出波函数",
        "垒内能量 $E < V_0$，解是指数衰减与增长而非正弦波",
        "在 $x=0$ 与 $x=a$ 两个边界列出 $\\psi$ 和 $\\psi'$ 连续条件",
        "消去中间系数求得透射振幅比",
        "$\\kappa a\\gg1$ 时近似得 $T\\approx\\dfrac{16E(V_0-E)}{V_0^2}\\,e^{-2\\kappa a}$"
      ],
      gap: ["D-049", "垒内波函数写成了正弦函数"]
    }
  ];
  function newDrill() {
    var pgEl = pageEl();
    var old = function (d, x, r, a, idx) {
      return '<button class="srow" type="button" ' + a + ' style="--i:' + idx + '"><span class="k">' + esc(d) + '</span><span class="x">' + mdInline(x) + '</span><span class="r">' + esc(r) + "</span>" + icon("right", "arr") + "</button>";
    };
    var acts = A.idle ? "" : btn("p big", "回到当前对局", "第 2 步", 'data-do="resume"');
    pgEl.className = "page p-newdrill";
    pgEl.innerHTML = hero(A.idle ? "现在没有在做的对局" : "正在做 1 场对局", acts, "对局在 " + A.clientLabel() + " 对话里做，这里同步显示题目、每一步和结论。") +
      '<div class="under">' + (S.isExport ? "" : '<section class="steps3 startbox"><h2>在对话里开一场</h2><ol><li><b>复制命令，粘贴到 ' + A.clientLabel() + " 对话里</b>" + command(A.skillCmd("arc-socratic-drill")) + "</li><li><b>把题目发过去</b><p>贴文字、拍照都行。练习题在练习页复制命令，题目会一起带上。</p></li><li><b>在对话里一步步答</b><p>这一页会自动打开那场对局。</p></li></ol></section>") +
      '<section class="recent2">' + (A.idle ? "" : "<h2>正在做的</h2>" + old("12-24", D.drill.title, "第 2 步", 'data-do="resume"', 0)) +
      "<h2>做完的</h2>" + OVER.slice(1).map(function (o, i) { return old(o.date, o.title, o.tail, 'data-over="' + (i + 1) + '"', i + 1); }).join("") + "</section></div>";
  }
  function ended(o, isNow, h) {
    var pgEl = pageEl(), n = (o.bones || []).length, dataN = n >= 5 ? 5 : n;
    var acts = isNow ? btn("p big", "回今天", "", 'data-go="today"') + btn("s", "全部对局", "", 'data-do="alldrills"')
      : (!A.idle ? btn("p", "回到当前对局", "第 2 步", 'data-do="resume"') + btn("s", "全部对局", "", 'data-do="alldrills"') : btn("s", "全部对局", "", 'data-do="alldrills"') + btn("s", "回今天", "", 'data-go="today"'));
    var banner = isNow && S.newDrillBanner ? '<div class="new-drill-banner fresh"><i class="dot"></i><span>对话里已开始一场新对局，读完总结再切过去。</span>' + btn("p sm", "进入新对局", "", 'data-do="enternew"') + "</div>" : "";
    pgEl.className = "page p-pass";
    pgEl.innerHTML = '<section class="hero" data-how="' + (h || "none") + '">' +
      (isNow ? '<svg class="bigcheck" viewBox="0 0 64 64" aria-hidden="true"><circle pathLength="1" cx="32" cy="32" r="28"/><path pathLength="1" d="M19 33.5l9 9 18-20"/></svg>' : "") +
      '<p class="say">' + (isNow ? esc(o.say) : mdInline(o.title)) + '</p><div class="acts">' + acts + '</div><p class="fine due">' + mdInline(o.due) + "</p>" + banner + "</section>" +
      '<div class="under"><section class="bones"><h2>这道题的骨架</h2><ol data-n="' + dataN + '">' +
      o.bones.map(function (x, i) { return '<li style="--i:' + i + '">' + mdInline(x) + "</li>"; }).join("") + "</ol></section>" +
      (o.gap ? '<section class="gapbox"><h2>新记的漏洞</h2><ul class="rows"><li><span class="k">' + esc(o.gap[0]) + '</span><span class="x">' + mdInline(o.gap[1]) + "</span>" + (S.isExport ? "" : btn("s sm", "去漏洞页", "", 'data-go="gaps"')) + "</li></ul></section>" : "") + "</div>";
  }
  A.openOver = function (idx) {
    var ov = OVER[idx] || OVER[1], h = A.how();
    delete A.keep.drill;
    if (location.hash !== "#drill") history.replaceState(null, "", "#drill");
    A.swap(function () {
      S.page = "drill"; A.app.dataset.page = "drill";
      $$(".tab").forEach(function (t) { if (t.dataset.tab === "drill") t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
      A.mood(null); pageEl().textContent = ""; pageEl().dataset.how = h;
      ended(ov, false, h); pageEl().scrollTop = 0; A.counts();
    }, "page", h);
  };
  A.pass = function () {
    A.resetDrill(); A.idle = true; A.counts();
    ended(OVER[0], true, "remote");
    A.mood(true, $(".bigcheck", pageEl()));
  };

  /* ---------- 点击、按键与跨课题重置 ---------- */
  A.clicks.push(function (t) {
    var x;
    if ((x = t.closest("[data-chip]"))) {
      var k = x.dataset.chip, v = x.dataset.v; press(x);
      if (k === "gap") { V.f = v; V.editing = -1; gapList(A.how()); }
      else if (k === "cst") { K.st = v; K.pg = 0; cList(A.how()); }
      else { P.cond[k.slice(2)] = v; if (k === "c-n") $(".form .btn.p .info").textContent = v + " 道"; }
      return true;
    }
    if ((x = t.closest("[data-q]"))) return openQ(x), true;
    if ((x = t.closest("[data-c]"))) return openC(x), true;
    if ((x = t.closest("[data-gap]"))) return gapMake(+x.dataset.gap), true;
    if ((x = t.closest("[data-stat]"))) {
      K.st = x.dataset.stat; K.pg = 0;
      press($('[data-chip="cst"][data-v="' + K.st + '"]'));
      cList(A.how()); A.reveal($(".searchbar", pageEl()));
      return true;
    }
    if ((x = t.closest(".stat")) && S.page === "today") { K.st = x.dataset.to || "all"; K.jump = true; return false; }
    if ((x = t.closest("[data-cstar]"))) {
      var id = x.dataset.cstar; S.star[id] = !S.star[id];
      x.setAttribute("aria-pressed", S.star[id]);
      x.innerHTML = icon("star", S.star[id] ? "solid" : "");
      delete x.dataset.pop; void x.offsetWidth; x.dataset.pop = "1";
      /* 若正处于「只看重点」筛选且取消标星，只局部移除该行，绝不重建 .crows 掐断星标弹动 */
      if (K.star && !S.star[id]) {
        var it = x.closest(".item");
        if (it) A.later(function () { if (it.isConnected) it.remove(); }, 280);
      }
      return true;
    }
    if ((x = t.closest("[data-gmore]"))) {
      var gi = +x.dataset.gmore;
      A.pop(x.parentNode, '<button type="button" class="mi" data-gedit="' + gi + '" style="--i:0"><span>改写</span></button><button type="button" class="mi del" data-gdel="' + gi + '" style="--i:1"><span>删除</span></button>');
      return true;
    }
    if ((x = t.closest("[data-gdel]"))) {
      var gIdx = +x.dataset.gdel; A.closeMenus(false);
      A.ask("删除这条漏洞？", "删了就不会再针对它出题。已经出过的练习题还在。", "删除", function () {
        D.gapsAll.splice(gIdx, 1); V.editing = -1;
        if (D.gapsAll.length) gapList(); else gaps();
        A.counts();
      }, x);
      return true;
    }
    if ((x = t.closest("[data-gedit]"))) {
      V.editing = +x.dataset.gedit; A.closeMenus(false); gapList();
      return true;
    }
    if ((x = t.closest("[data-over]"))) { A.openOver(+x.dataset.over); return true; }
    if ((x = t.closest(".fold"))) {
      var nx = x.nextElementSibling;
      if (nx && nx.classList.contains("unfolded")) { nx.remove(); x.setAttribute("aria-expanded", "false"); }
      else {
        x.setAttribute("aria-expanded", "true");
        x.insertAdjacentHTML("afterend", '<div class="unfolded"></div>');
        nx = x.nextElementSibling;
        nx.append(
          A.turn({ by: "me", who: "我答", text: "由 $\\displaystyle\\int_0^a A^2x^2(a-x)^2\\,\\mathrm dx=1$ 得 $A^2a^5/30=1$" }),
          A.turn({ by: "claude", who: A.clientLabel(), lead: "对。", text: "积分和系数都对，$A=\\sqrt{30/a^5}$。" })
        );
        A.revealPrep(nx, A.how());
      }
      return true;
    }
    if (t.closest(".demo")) return demo(t), true;
    if (!(x = t.closest("[data-do]"))) return false;
    switch (x.dataset.do) {
      case "make": case "retry": make(); return true;
      case "cond":
        P.form = !P.form;
        $(".formbox", pageEl()).innerHTML = P.form ? formHtml() : "";
        $(".act", x).textContent = P.form ? "收起条件" : "指定条件";
        x.setAttribute("aria-expanded", P.form);
        var anyBtn = $("[data-any]", pageEl()); if (anyBtn) anyBtn.className = "btn " + (P.form ? "s" : "p big");
        if (P.form) A.revealPrep($(".form", pageEl()), A.how());
        return true;
      case "answer": toggleAnswer(x); return true;
      case "savegap": saveGap(+x.dataset.e); return true;
      case "cancelgap": cancelGapEdit(); return true;
      case "resume":
        delete A.keep.drill;
        if (location.hash === "#drill") A.go("drill", A.how()); else location.hash = "drill";
        return true;
      case "enternew":
        S.newDrillBanner = false; A.idle = false; A.resetDrill();
        A.swap(function () { pageEl().textContent = ""; A.mood(null); A.show("drill", A.how()); }, "page", A.how());
        return true;
      case "alldrills":
        delete A.keep.drill;
        A.swap(function () { pageEl().textContent = ""; pageEl().dataset.how = A.how(); A.mood(null); newDrill(); }, "page", A.how());
        return true;
      case "toprac": P.want = x.dataset.for || ""; to("practice"); return true;
      case "addgap": addGap(); return true;
      case "onlystar":
        K.star = !K.star; K.pg = 0;
        x.setAttribute("aria-pressed", K.star);
        x.firstElementChild.classList.toggle("solid", K.star);
        A.play(x); cList(A.how());
        return true;
      case "kprev": K.pg--; cList(A.how()); A.reveal($(".searchbar", pageEl())); return true;
      case "knext": K.pg++; cList(A.how()); A.reveal($(".searchbar", pageEl())); return true;
      case "pprev": P.pg--; renderBatches(A.how()); A.reveal($(".batches", pageEl())); return true;
      case "pnext": P.pg++; renderBatches(A.how()); A.reveal($(".batches", pageEl())); return true;
      case "clearfind": K.q = K.kind = ""; K.st = "all"; K.star = false; K.pg = 0; concepts("key"); return true;
      case "export":
        if (x.disabled) return true;
        x.disabled = true; $(".act", x).innerHTML = icon("pending") + "正在导出…";
        A.later(function () {
          if (!x.isConnected) return;
          x.disabled = false; $(".act", x).innerHTML = icon("check") + "已导出 dashboard.html"; A.play(x);
        }, 420);
        return true;
      case "begin1": location.hash = "quiz"; return true;
    }
    return false;
  });

  var swallowSlash = false, slashPrev = null, slashTimer = 0;
  function clearSlashGuard() { swallowSlash = false; slashPrev = null; clearTimeout(slashTimer); }

  A.keys.push(function (e) {
    if (e.target && e.target.name === "find") clearSlashGuard();
    var ta = e.target.matches("textarea,input");
    /* 概念页按 / 阻止默认漏字，下一帧聚焦并全选方便覆写 */
    if (e.key === "/" && !ta && !e.metaKey && !e.ctrlKey && !e.altKey && S.page === "concepts") {
      e.preventDefault();
      var si = $('.search input', pageEl());
      if (si) {
        swallowSlash = true;
        slashPrev = { el: si, val: si.value };
        clearTimeout(slashTimer);
        slashTimer = setTimeout(clearSlashGuard, 150);
        requestAnimationFrame(function () { si.focus(); si.select(); });
      }
      return true;
    }
    if (e.key === "Enter" && !e.repeat) {
      if (e.target.closest(".addgap")) { e.preventDefault(); addGap(); return true; }
      if (e.target.closest(".gap-edit")) { e.preventDefault(); saveGap(+e.target.dataset.e); return true; }
    }
    return false;
  });

  document.addEventListener("keypress", function (e) {
    if (swallowSlash && e.key === "/") e.preventDefault();
  });
  document.addEventListener("beforeinput", function (e) {
    if (swallowSlash && e.target && e.target.name === "find" && e.data === "/") {
      e.preventDefault();
      clearSlashGuard();
    }
  });
  document.addEventListener("compositionstart", function (e) {
    if (e.target && e.target.name === "find") clearSlashGuard();
  });
  document.addEventListener("change", function (e) {
    if (e.target.name === "ckind") { K.kind = e.target.value; K.pg = 0; cList(A.how()); }
  });
  document.addEventListener("input", function (e) {
    if (e.target.name === "find") {
      if (swallowSlash && slashPrev && slashPrev.el === e.target && (e.data === "/" || (e.data == null && e.target.value === "/"))) {
        e.target.value = slashPrev.val;
        e.target.select();
        clearSlashGuard();
        return;
      }
      clearSlashGuard();
      K.q = e.target.value; K.pg = 0;
      clearTimeout(searchTimer);
      if (A.composing()) return;
      if (!K.q) cList();
      else searchTimer = setTimeout(function () { cList(); }, 100);
    }
  });
  document.addEventListener("compositionend", function (e) {
    if (e.target && e.target.name === "find") { K.q = e.target.value; K.pg = 0; clearTimeout(searchTimer); cList(); }
  });

  A.cancelGapEdit = cancelGapEdit;
  A.onSearchClear = function () { clearSlashGuard(); K.q = ""; K.pg = 0; clearTimeout(searchTimer); cList(); };
  A.collapseOpen = function () {
    if (S.page === "practice" && P.form) { shutForm(); var c = $('[data-do="cond"]', pageEl()); if (c) c.focus(); return true; }
    var unf = $(".unfolded", pageEl());
    if (unf) { var fb = unf.previousElementSibling; unf.remove(); if (fb) { fb.setAttribute("aria-expanded", "false"); fb.focus(); } return true; }
    return false;
  };
  A.onTopic = function () {
    K.q = K.kind = ""; K.st = "all"; K.star = false; K.pg = 0;
    V.f = "open"; V.editing = -1;
    P.pg = 0; P.form = false; P.err = false; P.want = "";
  };

  /* ---------- 今天页的多状态覆盖 ---------- */
  var baseToday = null, TV = "normal";
  function today() {
    baseToday();
    var pgEl = pageEl();
    $(".gapbox .rows", pgEl).innerHTML = openGaps().slice(0, 3).map(function (x, i) { return gapRow(x[0], x[1], i); }).join("");
    if (!S.isExport) {
      $(".under", pgEl).insertAdjacentHTML("beforeend", '<section class="undone"><h2>还没提炼的材料</h2><p>第 3 章讲义、2024 年期末卷，共 2 份。回 ' + A.clientLabel() + " 运行：</p>" + command(A.skillCmd("arc-distill")) + "</section>");
    }
    if (S.settled && TV === "normal") {
      TV = S.essay && !S.essay.done ? "grading" : (S.ans["D-0360"] && !S.ans["D-0360"].ok && !S.nofix && (D.concepts[1].fixes || []).some(function (_, i) { return !S.fixesDone[i]; }) ? "fix" : "none");
    } else if (!S.started && TV === "normal") TV = "none";

    var u = $(".under", pgEl), say = function (s) { $(".say", pgEl).textContent = s; }, acts = function (a) { $(".acts", pgEl).innerHTML = a; }, due = function (s) { $(".due", pgEl).textContent = s; };
    var pick = A.pickHtml(), drillBtn = A.idle ? "" : btn("s", "看对局，第 2 步", "", 'data-go="drill"');
    if (TV === "fix") {
      say("有 2 题批好了，要订正");
      acts(btn("p big", "订正 2 题", "", 'data-go="quiz" data-autofix="1"') + drillBtn);
      due("点进来直接展开第一道订正题，全部订正过了就记成待复验。");
    }
    if (TV === "grading") {
      say(S.manual ? "这组交了，等 " + A.clientLabel() + " 批改" : "本组正在批改");
      acts(btn("p big", "查看进度", "", 'data-go="quiz"') + drillBtn + btn("s", "看概念", "", 'data-go="concepts"'));
      due(S.manual ? A.sayContinue() + "就开始批改。" : "批完会在页签上提醒，可以先去做别的。");
    }
    if (TV === "none") {
      say("今天先做 " + (S.pick || 3) + " 个概念");
      acts(btn("p big", "开始今天的概念问答", "", 'data-go="quiz"') + pick);
      due("到期复验 3 个，有误解 3 个，没测过 15 个。");
    }
    if (TV === "first") {
      say("48 个概念都没测过，先做 3 个");
      acts(btn("p big", "开始今天的概念问答", "", 'data-go="quiz"') + pick);
      due("先挑不依赖别的概念的。");
      $(".prog", u).remove(); $$(".gapbox,.recent,.undone", u).forEach(function (n) { n.remove(); });
    }
    /* 全掌握/今日无可出概念：绝不给必报错的「再来一组」，改为概念点名与做练习 */
    if (TV === "rest") {
      say("今天的都做完了");
      acts(btn("p big", "去概念页点名", "", 'data-go="concepts"') + btn("s", "去做练习", "", 'data-go="practice"') + drillBtn);
      due("今天没有到期或未测概念，下次复验是明天，共 4 个概念。");
    }
    if (TV === "empty") {
      say("这门课还没有概念"); acts(""); due("");
      u.innerHTML = '<section class="steps3"><h2>三步就能开始</h2><ol><li><b>把材料放进来</b><p>讲义、作业、往年试卷都行，放在课题文件夹里。</p></li><li><b>转成文字</b>' + command(A.skillCmd("arc-materials")) + "</li><li><b>提炼概念</b>" + command(A.skillCmd("arc-distill")) + "</li></ol></section>";
    }
    if (TV === "load") { say("正在读学习记录"); acts('<span class="hold"></span>'); due(""); u.innerHTML = ""; }
    if (TV === "bad") u.insertAdjacentHTML("afterbegin", '<section class="errbox">' + icon("misconceived") + "<p><code>gaps.md</code> 第 12 行读不出来，日期写成了「12-2x」。这一条先跳过了，其余照常。</p></section>");
  }

  /* ---------- 仅样式稿专用：演示状态抽屉 ---------- */
  var DEMO = [
    ["今天页", [["t:normal", "有没做完的"], ["t:fix", "有要订正的（直达展开）"], ["t:grading", "只剩等批改的"], ["t:none", "没有没做完的"], ["t:first", "第一次打开"], ["t:rest", "今天做完了"], ["t:empty", "还没有概念"], ["t:load", "加载中"], ["t:bad", "有一行读不了"]]],
    ["客户端与连接", [["c:on", "Claude 在线"], ["c:busy", "正在批"], ["c:slow", "45 秒没进展"], ["c:wait", "等待连接"], ["c:off", "会话关了"], ["c:down", "服务停了"], ["c:manual", "Codex 手动模式"], ["c:manual-wait", "Codex 待说继续"], ["c:export", "只读导出页"], ["c:lost", "交的时候断了"], ["c:dup", "另一页交过了"]]],
    ["问答与结算", [["q:start", "开场卡"], ["q:ask", "重新做这一组"], ["q:settle", "结算多题订正"], ["q:eight", "8 个概念进度"], ["q:wrong", "公式写错"], ["q:essay", "简答题"], ["q:said", "简答对话里答了"]]],
    ["对局与通关", [["d:turn", "轮到你答"], ["d:wait", "助手正在看"], ["d:list", "全部对局"], ["d:none", "没有在做的"], ["d:pass", "刚通关（3 步含公式）"], ["d:newbanner", "通关+新对局到达"]]],
    ["练习、漏洞、概念", [["p:many", "32 道题（测翻页）"], ["p:empty", "没有练习题"], ["p:err", "出题失败"], ["g:empty", "没有漏洞"], ["k:none", "搜不到"]]]
  ];
  var demoBox = document.createElement("div");
  demoBox.className = "demo";
  demoBox.innerHTML = '<button type="button" class="demo-t">演示状态</button><button type="button" class="demo-s">模拟：在对话里答</button>';
  document.body.append(demoBox);

  var origBatches = null;
  function demo(t) {
    if (t.closest(".demo-s")) return S.page === "quiz" ? A.said() : A.round();
    var x = t.closest("[data-demo]"), p = $(".demo-p", demoBox);
    if (!x) {
      if (p) return p.remove();
      demoBox.insertAdjacentHTML("beforeend", '<div class="demo-p"><p>只在样式稿里有，用来快速检查每种状态与边界</p>' +
        DEMO.map(function (g) { return "<h3>" + g[0] + "</h3><div>" + g[1].map(function (d) { return '<button type="button" data-demo="' + d[0] + '">' + d[1] + "</button>"; }).join("") + "</div>"; }).join("") + "</div>");
      return;
    }
    if (p) p.remove();
    A.how("key");
    scene(x.dataset.demo);
  }
  function scene(k) {
    var a = k[0], v = k.slice(2), wait = function (f) { setTimeout(f, 80); };
    if (a === "t") {
      if (v === "fix") { Object.assign(S, A.fresh(), { settled: true, essay: { at: Date.now(), done: true }, ans: { "D-0360": { ok: false, pick: 3 }, "D-0361": { ok: true, text: "(n+1/2)hbar/(m omega)" }, "D-0410": { ok: true, pick: 2 }, "D-0411": { ok: true, text: "n^2pi^2hbar^2/(2ma^2)" }, "D-0412": { ok: true, text: "已答" } } }); }
      TV = v; to("today");
    }
    if (a === "c") {
      S.isExport = v === "export";
      S.client = (v === "manual" || v === "manual-wait") ? "codex" : "claude";
      S.manual = (v === "manual" || v === "manual-wait");
      A.rebuildChrome();
      A.strip(null);
      if (!S.isExport) A.conn({ on: "on", busy: "busy", slow: "slow", wait: "wait", off: "off", down: "down", manual: "manual", "manual-wait": "manual-wait" }[v] || "on", 2);
      if (v === "off") A.strip("wait", "unlink", "Claude 会话关了，答案已存好。回 Claude 运行 <code>/arc-dashboard</code> 后接着批。", "复制命令", 'data-copy="/arc-dashboard"');
      if (v === "down") A.strip("bad", "unlink", "服务停了，还没交出去。字存在这个浏览器里，回 Claude 运行 <code>/arc-dashboard</code> 重开。", "复制命令", 'data-copy="/arc-dashboard"');
      if (v === "manual-wait") A.strip("wait", "pending", "有 2 项任务等待处理。回 Codex 对话里说一声「继续」。");
      if (v === "lost") A.strip("bad", "pending", "不确定有没有交上，正在核对。先别重交，你写的字还在。");
      if (v === "dup") A.strip("wait", "lock", "这题在另一个标签页交过了。你这边写的字还在，可以复制。", "复制我写的", 'data-copy="草稿"');
    }
    if (a === "q") {
      if (v === "settle") {
        Object.assign(S, A.fresh(), { settled: true, essay: { at: Date.now(), done: true }, ans: { "D-0360": { ok: false, pick: 3 }, "D-0361": { ok: true, text: "(n+1/2)hbar/(m omega)" }, "D-0410": { ok: true, pick: 2 }, "D-0411": { ok: true, text: "n^2pi^2hbar^2/(2ma^2)" }, "D-0412": { ok: true, text: "已答" } } });
        delete A.keep.quiz; to("quiz"); A.go("quiz", "key"); return;
      }
      Object.assign(S, A.fresh(), { started: v !== "start" });
      if (v === "wrong") S.at = 1;
      if (v === "essay" || v === "said") S.at = 4;
      delete A.keep.quiz; A.mood(null); to("quiz"); A.go("quiz", "key");
      if (v === "said") wait(function () { var i = $("#ans"); if (i) { i.value = "因为动量不能是零"; A.said(); } });
      if (v === "eight") wait(function () {
        var sg = $(".segs"); if (sg) { sg.classList.add("compact"); sg.innerHTML = Array.from({ length: 8 }, function (_, i) { return '<i class="' + (i === 3 ? "on" : "") + '" style="--p:' + (i < 3 ? 1 : i === 3 ? .5 : 0) + '"></i>'; }).join(""); }
        var lf = $(".left2"); if (lf) lf.textContent = "第 4 个概念，共 8 个";
      });
      if (v === "wrong") wait(function () { var i = $("#ans"); if (i) { i.value = "(n+1/2 hbar/(m omega)"; A.preview(i); } });
    }
    if (a === "d") {
      A.resetDrill(); A.over = false; A.idle = v === "none"; S.newDrillBanner = v === "newbanner";
      D.drill.steps = [["摸底", "1 轮", "done"], ["第 1 步", "2 轮，通过", "done"], ["第 2 步", "进行中", "now"], ["第 3 步", "", ""], ["写骨架", "", ""]];
      to("drill"); A.go("drill", "key");
      wait(function () {
        if (v === "wait") A.round();
        if (v === "list") newDrill();
        if (v === "pass" || v === "newbanner") A.pass();
      });
    }
    if (a === "p") {
      if (v === "many") {
        origBatches = origBatches || D.batches.slice();
        var big = { date: "12-15", from: "期末模拟（30 道批量演示）", items: [] };
        for (var m = 1; m <= 27; m++) {
          big.items.push({ id: "P-M-" + m, name: "微扰论与角动量第 " + m + " 题（$g_J \\neq 1$）", level: ["易", "中", "难"][m % 3], kind: ["计算", "选择", "判断"][m % 3], ids: "D-089", st: m % 4 === 0 ? "做过" : "没做", stem: "计算第 " + m + " 项二阶微扰修正 $E_n^{(2)}=\\sum_{k\\neq n}\\dfrac{|H'_{kn}|^2}{E_n^{(0)}-E_k^{(0)}}$。" });
        }
        D.batches = origBatches.concat([big]); P.pg = 0; to("practice"); A.go("practice", "key"); return;
      }
      var keep = D.batches;
      if (v === "empty") { D.batches = []; to("practice"); wait(function () { D.batches = keep; }); }
      else { P.err = true; P.form = true; to("practice"); wait(function () { P.err = false; }); }
    }
    if (a === "g") { var g = D.gapsAll; D.gapsAll = []; to("gaps"); wait(function () { D.gapsAll = g; }); }
    if (a === "k") { K.q = "拉格朗日"; to("concepts"); A.go("concepts", "key"); }
  }

  baseToday = A.pages.today;
  A.pages.today = today;
  A.pages.practice = practice;
  A.pages.gaps = gaps;
  A.pages.concepts = concepts;
  A.pages.newdrill = newDrill;
  A.start();
})();
