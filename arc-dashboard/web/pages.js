/* 练习、漏洞、概念、全部对局与结算查看。 */
(function () {
  "use strict";
  var A = window.ARC, NET = A.NET, $ = A.$, $$ = A.$$, esc = A.esc, md = A.md, mdInline = A.mdInline;
  var icon = A.icon, btn = A.btn, page = A.page, S = A.S, shortDate = A.shortDate;
  var NAME = { mastered: "已掌握", pending: "待复验", misconceived: "有误解", untested: "未测" };
  var CN = ["零", "一", "两", "三", "四", "五", "六", "七", "八", "九", "十"], CANON_KINDS = ["概念", "公式", "定理", "定律", "方法", "实验"];

  function err(r) { if (r && r.msg && r.code !== "moved") A.setCustomStrip("bad", "misconceived", esc(r.msg)); }
  function chips(k, list, cur) { return '<div class="chips" role="group">' + list.map(function (x) { return '<button type="button" data-chip="' + k + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (x[0] === cur) + '">' + esc(x[1]) + (x[2] == null ? "" : ' <b class="num2">' + x[2] + "</b>") + "</button>"; }).join("") + "</div>"; }
  function hero(say, acts, due) { return '<section class="hero sm"><p class="say">' + say + '</p><div class="acts">' + (acts || "") + "</div>" + (due ? '<p class="fine due">' + due + "</p>" : "") + "</section>"; }
  function command(c) { return '<div class="cmd"><code>' + esc(c) + "</code>" + btn("s sm", "复制", "", 'data-copy="' + esc(c) + '"') + "</div>"; }
  function shown(n, h) { if (n) n.dataset.how = h || A.how(); }
  function thead(k, list) { return '<div class="thead ' + k + '" aria-hidden="true">' + list.map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div>"; }
  function press(x) { if (!x) return; var g = x.parentNode; $$("[aria-pressed]", g).forEach(function (b) { b.setAttribute("aria-pressed", b === x); }); A.play(g); }
  function to(p) { if (location.hash === "#" + p) A.go(p); else location.hash = p; }
  function pagerHtml(pg, size, total, unit, pre) {
    if (!total) return "";
    var from = pg * size + 1, end = Math.min(total, (pg + 1) * size);
    return '<span class="fine">第 ' + from + " 到 " + end + " " + unit + "，共 " + total + " " + unit + "</span>" +
      (total > size ? btn("s sm", "上一页", "", 'data-do="' + pre + 'prev"' + (pg ? "" : " disabled")) + btn("s sm", "下一页", "", 'data-do="' + pre + 'next"' + (end >= total ? " disabled" : "")) : "");
  }

  /* 练习 */
  var P = { form: false, cond: { range: "都行", level: "中", kind: "计算", n: "3" }, lastReq: null, want: "", pg: 0, openId: "", ansCache: {} };
  function formHtml() {
    var f = [["range", "范围", ["都行", "有误解的", "重点", "没测过的"]], ["level", "难度", ["易", "中", "难"]], ["kind", "题型", ["都行", "计算", "选择", "判断", "证明"]], ["n", "几道", ["1", "3", "5"]]];
    return '<section class="form"><h2>指定条件</h2>' + f.map(function (x) { return '<div class="frow"><span class="flab">' + x[1] + "</span>" + chips("c-" + x[0], x[2].map(function (v) { return [v, v]; }), P.cond[x[0]]) + "</div>"; }).join("") + '<div class="acts2">' + btn("p", "按这个出题", P.cond.n + " 道", 'data-do="make"') + "</div></section>";
  }
  function pItemHtml(q, i) {
    var cached = P.ansCache[NET.topic() + ":" + q.id], idsText = (q.cids || []).join("，");
    var keyAct = cached ? "" : q.key ? btn("t", "看参考答案", "", 'data-do="answer" data-pid="' + esc(q.id) + '"') : '<span class="fine key">' + icon("lock") + "对局通关或认输后能看答案</span>";
    return '<div class="item" data-pid="' + esc(q.id) + '"><button class="srow" type="button" data-q="' + esc(q.id) + '" aria-expanded="false"' + (!q.done ? " data-first" : "") + ' style="--i:' + i + '"><span class="k">第 ' + (i + 1) + ' 题</span><span class="x">' + mdInline(q.name) +
      '</span><i class="lead"></i><span class="r lv">' + esc(q.level || "") + '</span><span class="r kd">' + esc(q.kind || "") + '</span><span class="r ids">' + esc(idsText) + '</span><span class="r st2" data-done="' + (!!q.done) + '">' + (q.done ? "做过" : "没做") + "</span>" + icon("right", "arr") +
      '</button><div class="open"><section class="qopen"><h3><small>第 ' + (i + 1) + " 题</small>" + mdInline(q.name) + '</h3><div class="q">' + md(q.stem || "") + '</div><div class="acts2">' +
      btn("p", "复制开局命令", "", 'data-copy="' + esc(q.cmd || "") + '" data-done="已复制，去 ' + esc(A.clientLabel()) + ' 粘贴"') + keyAct + '</div><div class="ans">' + (cached ? '<div class="def">' + md(cached) + "</div>" : "") + "</div></section></div></div>";
  }
  function flattenBatches(batches) { var flat = []; (batches || []).forEach(function (b) { (b.items || []).forEach(function (q, i) { flat.push({ b: b, q: q, idx: i }); }); }); return flat; }
  function batchesPageHtml(batches) {
    var flat = flattenBatches(batches), maxPg = Math.max(0, Math.ceil(flat.length / 30) - 1);
    if (P.pg > maxPg) P.pg = maxPg;
    var groups = [], lastB = null;
    flat.slice(P.pg * 30, P.pg * 30 + 30).forEach(function (x) { if (!lastB || lastB.b !== x.b) { lastB = { b: x.b, rows: [] }; groups.push(lastB); } lastB.rows.push(x); });
    return groups.map(function (g) {
      var b = g.b;
      return '<section class="batch" data-bid="' + esc(b.id || "") + '"' + (b.gap ? ' data-for-gap="' + esc(b.gap) + '"' : "") + "><h2>" + esc(shortDate(b.date)) + "，" + (b.items || []).length + " 道，" + esc(b.reason || "") +
        '</h2><div class="items">' + g.rows.map(function (r) { return pItemHtml(r.q, r.idx); }).join("") + "</div></section>";
    }).join("") + (flat.length > 30 ? '<div class="pager">' + pagerHtml(P.pg, 30, flat.length, "道", "p-") + "</div>" : "");
  }
  function pTotalText(batches) { var n = 0, d = 0; (batches || []).forEach(function (b) { (b.items || []).forEach(function (q) { n++; if (q.done) d++; }); }); return n ? "练习题 " + n + " 道，做过 " + d + " 道" : "还没有练习题"; }
  function makingBarHtml(mk) {
    if (!mk) return "";
    if (A.isQueued(mk.queued)) return '<p class="mark wait">' + icon("pending") + "<span>已提交出题（共 " + (mk.total || 3) + " 道），" + esc(A.sayContinue()) + "就开始出题</span></p>";
    return '<p class="mark wait">' + icon("pending") + '<span>正在出第 <b class="nth">' + (mk.n || 1) + "</b> 道，共 " + (mk.total || 3) + ' 道，</span><span class="tick" data-since="' + esc(mk.since || "") + '">已等 1 秒</span></p>';
  }
  function makeErrHtml(e) { return e ? '<section class="errbox">' + icon("misconceived") + "<p>没出成：" + mdInline(String(e).replace(/。$/, "")) + "。你选的条件还在。</p>" + btn("s sm", "再试一次", "", 'data-do="retry"') + "</section>" : ""; }
  function practice() {
    var st = NET.state(); if (!st) return A.pages.today();
    var batches = st.batches || [], hasAll = batches.length > 0, wantBid = "";
    if (P.want) {
      var flat = flattenBatches(batches), hi = flat.findIndex(function (x) { return (x.b.id === P.want || x.b.gap === P.want) && !x.q.done; });
      if (hi < 0) hi = flat.findIndex(function (x) { return x.b.id === P.want || x.b.gap === P.want; });
      if (hi >= 0) { P.pg = Math.floor(hi / 30); P.openId = flat[hi].q.id; wantBid = flat[hi].b.id || ""; }
      P.want = "";
    }
    var on = P.form || !hasAll;
    page.innerHTML = hero(pTotalText(batches), btn(on ? "s" : "p big", "随便出 3 道", "", 'data-do="make" data-any' + (st.making ? " disabled" : "")) + btn("s", on ? "收起条件" : "指定条件", "", 'data-do="cond" aria-expanded="' + on + '"'), hasAll ? "在 " + esc(A.clientLabel()) + " 对话里做，可以拍照发过去。想练某个漏洞，去漏洞页点「针对它出题」。" : "选好条件就能出，材料里有往年试卷时会照着它的样子出。") +
      '<div class="under"><div class="perr">' + makeErrHtml(st.failed && st.failed.practice) + '</div><div class="formbox">' + (on ? formHtml() : "") + '</div><div class="making">' + makingBarHtml(st.making) + '</div><div class="batches">' + batchesPageHtml(batches) + "</div></div>";
    A.tick();
    if (P.openId) { var ob = $('[data-q="' + CSS.escape(P.openId) + '"]'); if (ob) openQ(ob, "none"); else P.openId = ""; }
    if (wantBid) { var goEl = $('[data-bid="' + CSS.escape(wantBid) + '"]'); if (goEl) requestAnimationFrame(function () { A.reveal(goEl); }); }
    A.sync(true);
  }
  A.refresh.practice = function (next, prev) {
    if (!next) return;
    var mkBox = $(".making"), erBox = $(".perr"), ab = $("[data-any]");
    if (mkBox) mkBox.innerHTML = makingBarHtml(next.making); if (erBox) erBox.innerHTML = makeErrHtml(next.failed && next.failed.practice); if (ab) ab.disabled = !!next.making;
    $(".hero .say").textContent = pTotalText(next.batches || []);
    var nextB = next.batches || [], prevB = (prev && prev.batches) || [];
    var clientChanged = !!(prev && prev.client && next.client && (prev.client.id !== next.client.id || prev.client.prefix !== next.client.prefix));
    if (clientChanged) {
      var due = $(".hero .due"); if (due && nextB.length) due.textContent = "在 " + A.clientLabel() + " 对话里做，可以拍照发过去。想练某个漏洞，去漏洞页点「针对它出题」。";
    }
    if (clientChanged || JSON.stringify(nextB) !== JSON.stringify(prevB)) {
      var list = $(".batches"), sc = list && list.scrollHeight > list.clientHeight + 1 ? list : page, top = sc ? sc.scrollTop : 0, h0 = sc ? sc.scrollHeight : 0;
      if (list) list.innerHTML = batchesPageHtml(nextB);
      if (P.openId) { var ob = $('[data-q="' + CSS.escape(P.openId) + '"]'); if (ob) openQ(ob, "none"); }
      var added = nextB.length && prevB.every(function (b) { return b.id !== nextB[0].id; });
      if (added && sc && top > 120) sc.scrollTop = top + sc.scrollHeight - h0;
      else if (added && $(".batch")) $$(".srow", $(".batch")).forEach(function (r) { A.mark(r, "remote"); });
      A.sync(true);
    }
    A.tick();
  };
  function makeProblems(any) {
    var st = NET.state(); if (!st || st.making) return;
    var body = any ? { topic: NET.topic(), range: "都行", level: "中", kind: "都行", n: 3 } : { topic: NET.topic(), range: P.cond.range, level: P.cond.level, kind: P.cond.kind, n: +P.cond.n };
    P.lastReq = body; P.form = false;
    NET.post("/api/problems/make", body).then(function (r) { if (r.ok) { A.clearCustomStrip(); practice(); } else err(r); });
  }
  function shutForm() { P.form = false; var fb = $(".formbox"), c = $('[data-do="cond"]'), a = $("[data-any]"); if (fb) fb.innerHTML = ""; if (c) { $(".act", c).textContent = "指定条件"; c.setAttribute("aria-expanded", "false"); } if (a) a.className = "btn p big"; }
  function openQ(b, h) {
    if (P.form && h !== "none" && A.one() === "fixed") { shutForm(); if (!A.toggle(b)) { P.openId = b.dataset.q; return A.play($(".qopen", b.closest(".item")), h); } }
    else if (!A.toggle(b)) { if (!b.closest(".item").hasAttribute("data-open")) P.openId = ""; return; }
    P.openId = b.dataset.q; var o = $(".qopen", b.closest(".item")); A.play(o, h); if (h !== "none") A.ensure(o);
  }

  /* 漏洞 */
  var V = { f: "open", pg: 0, editingId: "" };
  function sortGaps(list) {
    return (list || []).map(function (g, i) { return { g: g, i: i }; }).sort(function (a, b) {
      return ((b.g.st === "made") - (a.g.st === "made")) || String(b.g.date || "").localeCompare(String(a.g.date || "")) || (b.i - a.i);
    }).map(function (x) { return x.g; });
  }
  function openGaps(st) { return sortGaps((st && st.gaps) || []).filter(function (g) { return g.st !== "done"; }); }
  function gapActHtml(g, brief) {
    return NET.isExport
      ? (g.st === "done" ? '<span class="r done2">' + icon("check") + "做过</span>" : g.st === "made" ? '<span class="r">出过没做' + (g.left ? "，剩 " + g.left + " 道" : "") + "</span>" : '<span class="r">没出过题</span>')
      : g.since ? (A.isQueued(g.queued) ? '<span class="mark wait gapwait">' + icon("pending") + "<span>" + esc(A.sayContinue()) + "出题</span></span>" : '<span class="mark wait gapwait">' + icon("pending") + '<span class="tick" data-since="' + esc(g.since) + '">正在出题，已等 1 秒</span></span>')
      : g.st === "none" ? btn(brief ? "l sm" : "s sm", "针对它出题", "", 'data-gap-id="' + esc(g.id) + '"')
      : g.st === "made" ? btn(brief ? "l sm hot" : "p sm", g.left && g.total && g.left < g.total ? "继续做，剩 " + g.left + " 道" : "去做这 " + (g.left || g.total || 1) + " 道", "", 'data-do="toprac" data-for="' + esc(g.batch || g.id) + '"')
      : '<span class="r done2">' + icon("check") + "做过</span>";
  }
  function gapRow(g, brief) {
    var act = gapActHtml(g, brief);
    var more = (brief || NET.isExport) ? "" : '<span class="morebox"><button type="button" class="dots" data-gmore="' + esc(g.id) + '" aria-label="改写或删除" aria-expanded="false">' + icon("more") + "</button></span>";
    return '<li data-gid="' + esc(g.id) + '" data-st="' + esc(g.st) + '"><span class="k">' + esc(g.cid || "手动") + '</span><span class="x">' + mdInline(g.desc) + "</span>" + (brief ? '<i class="lead"></i>' : "") + '<span class="r meta2">' + esc(g.from || "") + "，" + esc(shortDate(g.date)) + '</span><span class="act2">' + act + "</span>" + more + "</li>";
  }
  function gaps() {
    var st = NET.state(); if (!st) return A.pages.today();
    var all = st.gaps || [], addBar = NET.isExport ? "" : '<section class="paste addgap"><input name="gap" aria-label="加一条漏洞" placeholder="自己加一条，比如「总把简并度漏掉」" value="' + esc(NET.getDraft(NET.topic(), "", "newgap", "")) + '">' + btn("s sm", "加进来", "", 'data-do="addgap"') + "</section>";
    var body = all.length ? '<section class="gapbox wide">' + chips("gap", [["open", "没补的", 0], ["none", "没出过题", 0], ["made", "出过没做", 0], ["done", "做过", 0]], V.f) + '<div class="gtab">' + thead("tg", ["编号", "错在哪", "从哪来", "怎么补"]) + '<ul class="rows"></ul><div class="pager"></div></div></section>' : "";
    page.innerHTML = hero("", "", "问答和对局里答错的会自动记到这里。交过关联练习题的回答，才算做过。") + '<div class="under">' + addBar + body + "</div>";
    gapList();
  }
  function gapList(h) {
    var all = (NET.state() && NET.state().gaps) || [], n = { none: 0, made: 0, done: 0 };
    all.forEach(function (g) { if (n[g.st] != null) n[g.st]++; }); n.open = n.none + n.made;
    var say = $(".hero .say"); if (say) say.textContent = all.length ? (n.open ? "还有 " + n.open + " 条没补" : "漏洞都补上了") : "还没有漏洞";
    var box = $(".gapbox .rows"); if (!box) return;
    $$('[data-chip="gap"]').forEach(function (c) { $(".num2", c).textContent = n[c.dataset.v] || 0; });
    var filtered = sortGaps(all).filter(function (g) { return V.f === "open" ? g.st !== "done" : g.st === V.f; });
    var maxPg = Math.max(0, Math.ceil(filtered.length / 40) - 1); if (V.pg > maxPg) V.pg = maxPg;
    var slice = filtered.slice(V.pg * 40, V.pg * 40 + 40);
    box.innerHTML = slice.length ? slice.map(function (g) { return gapRow(g, false); }).join("") : '<li class="nil">这一档是空的。</li>';
    var pgEl = $(".gtab .pager"); if (pgEl) pgEl.innerHTML = filtered.length > 40 ? pagerHtml(V.pg, 40, filtered.length, "条", "g-") : "";
    if (h) A.play(box, h); A.tick();
  }
  A.refresh.gaps = function (next) {
    if (!next) return;
    if (!(next.gaps || []).length !== !$(".gapbox")) {
      var inp = $(".addgap input"), val = inp ? inp.value : "", foc = inp && document.activeElement === inp;
      gaps(); var i2 = $(".addgap input"); if (i2) { i2.value = val; if (foc) i2.focus(); } return;
    }
    if (V.editingId && $('.edit[data-eid="' + CSS.escape(V.editingId) + '"]')) {
      /* 保留正在编辑的漏洞输入框，原地刷新其余行的操作提示与计数 */
      var byId = {}; (next.gaps || []).forEach(function (g) { byId[g.id] = g; });
      $$(".gapbox .rows li[data-gid]").forEach(function (li) {
        var gid = li.dataset.gid, g = byId[gid];
        if (!g) return;
        li.dataset.st = g.st;
        var a2 = $(".act2", li); if (a2) a2.innerHTML = gapActHtml(g, false);
      });
      A.tick();
      return;
    }
    var sc = $(".gtab") || page, top = sc.scrollTop; gapList(); sc.scrollTop = top;
  };
  function addGap() {
    var i = $(".addgap input"), v = i ? i.value.trim() : ""; if (!v) return;
    var tp = NET.topic(), b = $('[data-do="addgap"]'), oldIds = {};
    ((NET.state() && NET.state().gaps) || []).forEach(function (g) { oldIds[g.id] = true; });
    if (b) b.disabled = true;
    NET.post("/api/gaps/add", { topic: tp, desc: v, cid: null }).then(function (r) {
      if (b) b.disabled = false;
      if (r.ok) {
        NET.clearDraft(tp, "", "newgap"); i.value = ""; V.f = "open"; V.pg = 0;
        if (!$(".gapbox")) gaps(); else { press($('[data-chip="gap"][data-v="open"]')); gapList(); }
        var added = ((r.state && r.state.gaps) || []).find(function (g) { return !oldIds[g.id]; });
        var rowEl = added ? $('[data-gid="' + CSS.escape(added.id) + '"]') : $(".gapbox .rows li");
        if (rowEl) A.mark(rowEl, "remote");
        var i2 = $(".addgap input"); if (i2) i2.focus();
      } else err(r);
    });
  }
  function gapMake(gid) { NET.post("/api/problems/make", { topic: NET.topic(), gap: gid }).then(function (r) { if (r.ok) { A.clearCustomStrip(); if (S.page === "today") A.refresh.today(); else gapList(); } else err(r); }); }

  /* 概念 */
  var K = { q: "", kind: "", st: "all", star: false, pg: 0, open: "", jump: false, rev: "", idx: [] };
  function conceptIndex(st) {
    if (!st) return [];
    var r = (st.rev || "") + "|" + (st.topic || "") + "|" + (st.concepts || []).length;
    if (K.rev === r) return K.idx;
    K.rev = r;
    K.idx = (st.concepts || []).map(function (c) {
      var m = String(c.src || "").match(/第\s*\d+\s*页/);
      return { c: c, pg: m ? m[0] : "", s: (String(c.id || "") + " " + String(c.type || "") + " " + (c.locked ? "" : String(c.name || "") + " " + String(c.src || ""))).toLowerCase() };
    });
    return K.idx;
  }
  function kindsList(st) {
    var set = {}, out = []; ((st && st.concepts) || []).forEach(function (c) { if (c.type) set[c.type] = true; });
    CANON_KINDS.forEach(function (k) { if (set[k]) { out.push(k); delete set[k]; } });
    return out.concat(Object.keys(set));
  }
  function found(st) {
    var q = K.q.trim().toLowerCase();
    return conceptIndex(st).filter(function (x) { return (K.st === "all" || x.c.status === K.st) && (!K.kind || x.c.type === K.kind) && (!K.star || x.c.star) && (!q || x.s.indexOf(q) >= 0); });
  }
  function cRow(x, i) {
    var c = x.c;
    if (c.locked) return '<div class="crow lock"><span class="sbox">' + icon("lock") + '</span><span class="k">' + esc(c.id) + '</span><span class="x">作答中，做完再看</span></div>';
    var starCell = NET.isExport ? '<span class="star only" aria-hidden="true">' + (c.star ? icon("star", "solid") : "") + "</span>"
      : '<button class="star only" type="button" aria-pressed="' + (!!c.star) + '" data-cstar="' + esc(c.id) + '" aria-label="重点">' + icon("star", c.star ? "solid" : "") + "</button>";
    return '<div class="item" data-cid="' + esc(c.id) + '"><div class="crow" style="--i:' + i + '">' + starCell + '<button class="srow cbtn" type="button" data-c="' + esc(c.id) + '" aria-expanded="false"><span class="k">' + esc(c.id) + '</span><span class="x">' + mdInline(c.name) + '</span><i class="lead"></i><span class="r kind2">' + esc(c.type || "") + '</span><span class="r pg">' + esc(x.pg) + '</span><span class="r c-' + esc(c.status) + '">' + icon(c.status) + esc(NAME[c.status] || "") + "</span>" + icon("right", "arr") + '</button></div><div class="open"></div></div>';
  }
  function courseBars(st) {
    var cs = (st && st.courses) || [], bl = (st && st.blocked) || [], label = cs.length <= 10 ? (CN[cs.length] || cs.length) + "门课" : cs.length + " 门课";
    var blHtml = bl.length ? '<p class="fine">有 ' + bl.length + " 个被前置概念卡住：" + bl.slice(0, 5).map(function (b) { return esc(b.name || b.id); }).join("、") + (bl.length > 5 ? " 等" : "") + "。</p>" : "";
    return '<section class="courses"><h2>' + label + "</h2>" + cs.map(function (c) {
      var t = (c.mastered || 0) + (c.pending || 0) + (c.misconceived || 0) + (c.untested || 0);
      return '<div class="course"><span class="nm">' + esc(c.name) + '</span><div class="sbar">' + ["mastered", "pending", "misconceived", "untested"].map(function (s, i) { return c[s] ? '<i class="f-' + s + '" style="flex-grow:' + c[s] + ";--i:" + i + '" title="' + NAME[s] + " " + c[s] + '"></i>' : ""; }).join("") + '</div><b class="num2">' + t + "</b></div>";
    }).join("") + blHtml + "</section>";
  }
  function boardHtml(st) {
    return '<section class="prog"><h2>' + esc(st.topic || "") + "</h2>" + A.sbar(st) + '<ul class="stats">' + A.statusRows(st).map(function (s) {
      return '<li><button type="button" class="stat" data-stat="' + s[0] + '"><span class="c-' + s[0] + '">' + icon(s[0]) + '</span><span class="nm">' + s[1] + '</span><i class="lead"></i><b class="num">' + s[2] + "</b></button></li>";
    }).join("") + "</ul></section>" + courseBars(st);
  }
  function concepts(noFocus) {
    var st = NET.state(); if (!st) return A.pages.today();
    var rows = A.statusRows(st), total = rows.reduce(function (a, b) { return a + b[2]; }, 0);
    var headSay = total ? total + " 个概念，掌握了 " + (st.status ? st.status.mastered : 0) + " 个" : "这门课还没有概念";
    if (!total) { page.innerHTML = hero(headSay, "") + '<div class="under">' + (NET.isExport ? "" : '<section class="steps3"><h2>提炼概念</h2><ol><li><b>把材料放进来</b><p>讲义、作业、往年试卷都行，放在课题文件夹里。</p></li><li><b>转成文字</b>' + command(A.skillCmd("arc-materials")) + "</li><li><b>提炼概念</b>" + command(A.skillCmd("arc-distill")) + "</li></ol></section>") + "</div>"; return; }
    page.innerHTML = hero(headSay, NET.isExport ? "" : btn("s sm", icon("out") + "导出只读页", "", 'data-do="export"')) + '<div class="board">' + boardHtml(st) + "</div>" +
      '<div class="under"><section class="clist"><div class="finder"><label class="search">' + icon("search") + '<input name="find" aria-label="找概念" placeholder="编号、名称、公式、出处" value="' + esc(K.q) + '"><kbd>/</kbd></label><div class="fchips">' +
      chips("cst", [["all", "全部"]].concat(rows.map(function (s) { return [s[0], s[1]]; })), K.st) + '<label class="kindsel"><span>类型</span><select name="ckind"><option value="">都看</option>' +
      kindsList(st).map(function (x) { return '<option value="' + esc(x) + '"' + (K.kind === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") +
      '</select></label><button type="button" class="onlystar" aria-pressed="' + K.star + '" data-do="onlystar">' + icon("star", K.star ? "solid" : "") + "只看重点</button></div></div>" +
      thead("tc", ["", "编号", "名称", "类型", "页码", "状态"]) + '<div class="crows"></div><div class="pager"></div></section></div>';
    cList();
    if (noFocus !== true && !K.jump) { var inp = $(".search input"); if (inp) inp.focus({ preventScroll: true }); }
    if (K.jump) { K.jump = false; var fn = $(".finder"); if (fn) A.reveal(fn); }
  }
  function cList(h, keepScroll) {
    var f = found(NET.state()), rowsEl = $(".crows"), pgEl = $(".clist .pager"); if (!rowsEl) return;
    var maxPg = Math.max(0, Math.ceil(f.length / 40) - 1); if (K.pg > maxPg) K.pg = maxPg;
    var prevTop = rowsEl.scrollTop;
    rowsEl.innerHTML = f.length ? f.slice(K.pg * 40, K.pg * 40 + 40).map(cRow).join("") : '<div class="none"><p>没有符合的概念。</p>' + btn("s sm", "清掉条件", "", 'data-do="clearfind"') + "</div>";
    if (pgEl) pgEl.innerHTML = pagerHtml(K.pg, 40, f.length, "条", "c-");
    rowsEl.scrollTop = keepScroll ? prevTop : 0; if (h) A.play(rowsEl, h);
    if (K.open) { var b = $('[data-c="' + CSS.escape(K.open) + '"]'); if (b) openC(b, "none"); else K.open = ""; }
    A.sync(true);
  }
  function openC(b, h) {
    if (!A.toggle(b)) { if (!b.closest(".item").hasAttribute("data-open")) K.open = ""; return; }
    var id = b.dataset.c, hit = conceptIndex(NET.state()).find(function (x) { return x.c.id === id; }); if (!hit) return;
    K.open = id; var c = hit.c, it = b.closest(".item"), bits = [];
    if (c.src) bits.push(esc(c.src) + "。"); if (c.star && c.why) bits.push(esc(c.why) + "。");
    if (c.status === "pending" && c.date) bits.push("待复验（" + esc(shortDate(c.date)) + "）。");
    if (c.missing && c.missing.length) bits.push("先学会" + c.missing.map(function (m) { return "「" + esc(m) + "」"; }).join("和") + "。");
    var pts = c.points && c.points.length ? '<ul class="pts">' + c.points.map(function (p) { return "<li>" + mdInline(p) + "</li>"; }).join("") + "</ul>" : "";
    $(".open", it).innerHTML = '<section class="cdef"><h3><small>' + esc(c.type || "") + "</small>" + mdInline(c.name) + '</h3><div class="def">' + md(c.def || "") + pts + '</div><div class="side"><p class="fine">' + bits.join("") + "</p>" + (NET.isExport ? "" : '<div class="acts2">' + btn("p", "考我这个", "", 'data-do="begin1" data-cid="' + esc(c.id) + '"') + "</div>") + "</div></section>";
    shown($(".cdef", it), h); if (h !== "none") A.ensure($(".cdef", it));
  }
  A.refresh.concepts = function (next) {
    if (!next) return;
    var total = A.statusRows(next).reduce(function (a, b) { return a + b[2]; }, 0);
    if (!total || !$(".clist")) return concepts(true);
    $(".hero .say").textContent = total + " 个概念，掌握了 " + (next.status ? next.status.mastered : 0) + " 个";
    var bd = $(".board"); if (bd) bd.innerHTML = boardHtml(next); cList(null, true);
  };
  A.openItem = function (b, h) { return b.dataset.c ? openC(b, h) : openQ(b, h); };

  /* 全部对局与结算查看 */
  function newDrill() {
    var st = NET.state(), d = st && st.drill, list = (st && st.drills) || [];
    if (d && (d.st === "passed" || d.st === "surrendered")) d = null;
    var rowBtn = function (dt, title, tail, attr, clk) {
      return clk ? '<button class="srow" type="button" ' + attr + '><span class="k">' + esc(shortDate(dt)) + '</span><span class="x">' + esc(title) + '</span><i class="lead"></i><span class="r">' + esc(tail) + "</span>" + icon("right", "arr") + "</button>"
        : '<div class="srow"><span class="k">' + esc(shortDate(dt)) + '</span><span class="x">' + esc(title) + '</span><i class="lead"></i><span class="r">' + esc(tail) + "</span></div>";
    };
    var cl = esc(A.clientLabel());
    var say = NET.isExport ? (list.length ? "对局记录 " + list.length + " 场" : "还没有对局记录") : (d ? "正在做 1 场对局" : "现在没有在做的对局");
    var startBox = NET.isExport ? "" : '<section class="steps3 startbox"><h2>在对话里开一场</h2><ol><li><b>复制命令，粘贴到 ' + cl + " 对话里</b>" + command(A.skillCmd("arc-socratic-drill")) + "</li><li><b>把题目发过去</b><p>贴文字、拍照都行。练习题在练习页复制命令，题目会一起带上。</p></li><li><b>在对话里一步步答</b><p>这一页会自动打开那场对局。</p></li></ol></section>";
    var over = function (o) { return o.tail === "通关" || o.tail === "认输"; };
    var others = list.filter(function (o) { return !over(o) && !(d && o.title === d.title && o.date === d.date); });
    var curTail = d ? (((d.steps || []).find(function (x) { return x.st === "now"; }) || {}).name || "进行中") : "";
    var rowOf = function (o) { return rowBtn(o.date, o.title, o.tail, 'data-over-id="' + esc(o.id) + '"', !NET.isExport || !!o.end); }, done = list.filter(over);
    var activePart = d || others.length ? "<h2>正在做的</h2>" + (d ? rowBtn(d.date, d.title, curTail, 'data-do="resume"', true) : "") + others.map(rowOf).join("") : "";
    var donePart = done.length ? "<h2>做完的</h2>" + done.map(rowOf).join("") : "";
    page.className = "page p-newdrill";
    page.innerHTML = hero(say, "", NET.isExport ? "历史对局记录，只读查看。" : "对局在 " + cl + " 对话里做，这里同步显示题目、每一步和结论。") + '<div class="under">' + startBox + (activePart || donePart ? '<section class="recent2">' + activePart + donePart + "</section>" : "") + "</div>";
  }
  function ended(d, isNow, h) {
    var passed = d.st === "passed" || (!d.st && d.tail === "通关"), end = d.end || {}, bones = end.bones || [], gapsArr = end.gaps || [];
    var seenAttr = isNow && !NET.isExport && d.id ? 'data-do="drillseen" data-did="' + esc(d.id) + '" ' : "";
    var acts = btn(isNow ? "p big" : "s", "回今天", "", seenAttr ? seenAttr + 'data-after="today"' : 'data-go="today"') + btn("s", "全部对局", "", seenAttr ? seenAttr + 'data-after="list"' : 'data-do="alldrills"');
    var bonesHtml = bones.length ? '<section class="bones"><h2>这道题的骨架</h2><ol>' + bones.map(function (x, i) { return '<li style="--i:' + i + '">' + mdInline(x) + "</li>"; }).join("") + "</ol></section>"
      : d.problem ? '<section class="bones"><h2>原题</h2><div class="ptext">' + md(d.problem, true) + "</div></section>" : '<section class="bones"><h2>这道题的骨架</h2><p class="fine">这条旧记录没有提取出骨架。</p></section>';
    var gapsHtml = gapsArr.length ? '<section class="gapbox"><h2>新记的漏洞</h2><ul class="rows">' + gapsArr.map(function (g) { return '<li><span class="k">' + esc(g.cid || "手动") + '</span><span class="x">' + mdInline(g.desc) + '</span><i class="lead"></i>' + (NET.isExport ? "" : btn("s sm", "去漏洞页", "", 'data-go="gaps"')) + "</li>"; }).join("") + "</ul></section>" : "";
    page.className = "page p-pass";
    page.innerHTML = '<section class="hero" data-how="' + (h || "none") + '">' + (isNow && passed ? '<svg class="bigcheck" viewBox="0 0 64 64" aria-hidden="true"><circle pathLength="1" cx="32" cy="32" r="28"/><path pathLength="1" d="M19 33.5l9 9 18-20"/></svg><i class="lamps">' + "<i></i>".repeat(4) + "</i>" : "") +
      '<p class="say">' + (isNow ? (passed ? "通关了" : "看了解答") : esc(d.title || "对局记录")) + '</p><div class="acts">' + acts + '</div><p class="fine due">' + esc(end.text || (d.date ? shortDate(d.date) + " " + (passed ? "通关" : "看了解答") : "")) + '</p></section><div class="under">' + bonesHtml + gapsHtml + "</div>";
    if (isNow && passed) A.mood(true, $(".bigcheck")); else A.mood(null);
  }
  function openPastDrill(id, h) {
    if (NET.isExport) {
      var local = ((NET.state() && NET.state().drills) || []).find(function (x) { return x.id === id; });
      if (local && local.end) A.swap(function () { page.textContent = ""; page.dataset.how = h; ended(local, false, h); page.scrollTop = 0; }, "page", h);
      return;
    }
    NET.get("/api/drill?topic=" + encodeURIComponent(NET.topic()) + "&id=" + encodeURIComponent(id)).then(function (r) {
      if (r.ok && r.drill) A.swap(function () { page.textContent = ""; page.dataset.how = h; ended(r.drill, false, h); page.scrollTop = 0; }, "page", h); else err(r);
    });
  }

  /* 点击、输入与按键 */
  A.clicks.push(function (t) {
    var x;
    if ((x = t.closest("[data-chip]"))) {
      var k = x.dataset.chip, v = x.dataset.v; press(x);
      if (k === "gap") { V.f = v; V.pg = 0; gapList(A.how()); }
      else if (k === "cst") { K.st = v; K.pg = 0; cList(A.how()); }
      else { P.cond[k.slice(2)] = v; if (k === "c-n") { var inf = $(".form .btn.p .info"); if (inf) inf.textContent = v + " 道"; } }
      return true;
    }
    if ((x = t.closest("[data-q]"))) return openQ(x), true;
    if ((x = t.closest("[data-c]"))) return openC(x), true;
    if ((x = t.closest("[data-gap-id]"))) return gapMake(x.dataset.gapId), true;
    if ((x = t.closest("[data-stat]"))) { K.st = x.dataset.stat; K.pg = 0; press($('[data-chip="cst"][data-v="' + K.st + '"]')); cList(A.how()); if (!A.one()) A.reveal($(".finder")); return true; }
    if ((x = t.closest(".stat")) && S.page === "today") { K.st = x.dataset.to || "all"; K.pg = 0; K.jump = true; return false; }
    if ((x = t.closest("[data-act-i]")) && S.page === "today") {
      var st = NET.state(), act = st && st.activity && st.activity[+x.dataset.actI]; if (!act) return false;
      if (act.kind === "对局") {
        if (st.drill && st.drill.title === act.text) return to("drill"), true;
        var fd = (st.drills || []).find(function (d) { return d.title === act.text; });
        if (fd && (!NET.isExport || fd.end)) { to("drill"); setTimeout(function () { openPastDrill(fd.id, A.how()); }, 30); return true; }
        return to("drill"), true;
      }
      if (act.kind === "问答" && !NET.isExport) return to("quiz"), true;
      if (act.kind === "练习" && !NET.isExport) return to("practice"), true;
      return false;
    }
    if ((x = t.closest("[data-cstar]"))) {
      var id = x.dataset.cstar, on = x.getAttribute("aria-pressed") !== "true";
      x.setAttribute("aria-pressed", on); x.innerHTML = icon("star", on ? "solid" : ""); x.dataset.pop = "1";
      NET.post("/api/star", { topic: NET.topic(), cid: id, on: on }); return true;
    }
    if ((x = t.closest("[data-gmore]"))) { A.pop(x.parentNode, '<button type="button" class="mi" data-gedit="' + esc(x.dataset.gmore) + '"><span>改写</span></button><button type="button" class="mi del" data-gdel="' + esc(x.dataset.gmore) + '"><span>删除</span></button>'); return true; }
    if ((x = t.closest("[data-gdel]"))) {
      var delId = x.dataset.gdel; $$(".menu").forEach(function (m) { m.remove(); });
      A.ask("删除这条漏洞？", "删了就不会再针对它出题。已经出过的练习题还在。", "删除", function () { NET.post("/api/gaps/delete", { topic: NET.topic(), id: delId }).then(function (r) { if (r.ok) { if (r.state && r.state.gaps && r.state.gaps.length) gapList(); else gaps(); } else err(r); }); });
      return true;
    }
    if ((x = t.closest("[data-gedit]"))) {
      var eid = x.dataset.gedit, g = ((NET.state() && NET.state().gaps) || []).find(function (y) { return y.id === eid; }); if (!g) return true;
      $$(".menu").forEach(function (m) { m.remove(); });
      var li = $('[data-gid="' + CSS.escape(eid) + '"] .x'); if (!li) return true;
      V.editingId = eid; li.innerHTML = '<input class="edit" name="edit" data-eid="' + esc(eid) + '" aria-label="改写">';
      var inp = $("input", li); inp.value = NET.getDraft(NET.topic(), "", "gap:" + eid, g.desc); inp.focus(); return true;
    }
    if ((x = t.closest("[data-over-id]"))) return openPastDrill(x.dataset.overId, A.how()), true;
    if ((x = t.closest(".fold"))) {
      var nx = x.nextElementSibling;
      if (nx && nx.classList.contains("unfolded")) { nx.remove(); x.setAttribute("aria-expanded", "false"); return true; }
      var st = NET.state(), step = st && st.drill && st.drill.log && st.drill.log[+x.dataset.fold], ts = (step && step.turns) || [];
      x.setAttribute("aria-expanded", "true"); x.insertAdjacentHTML("afterend", '<div class="unfolded"></div>'); nx = x.nextElementSibling;
      if (ts.length) ts.forEach(function (tr) { nx.append(A.turnEl(tr)); }); else nx.innerHTML = '<p class="fine">这一步的来回没有详细记录。</p>';
      shown(nx); return true;
    }
    if (!(x = t.closest("[data-do]"))) return false;
    switch (x.dataset.do) {
      case "make": makeProblems(x.hasAttribute("data-any")); return true;
      case "retry": if (P.lastReq) NET.post("/api/problems/make", P.lastReq).then(function (r) { if (r.ok) practice(); else err(r); }); else makeProblems(false); return true;
      case "cond": P.form = !P.form; $(".formbox").innerHTML = P.form ? formHtml() : ""; $(".act", x).textContent = P.form ? "收起条件" : "指定条件"; x.setAttribute("aria-expanded", P.form); var ab = $("[data-any]"); if (ab) ab.className = "btn " + (P.form ? "s" : "p big"); shown($(".form")); return true;
      case "answer": {
        var pid = x.dataset.pid, tp = NET.topic(); x.disabled = true; $(".act", x).textContent = "正在读答案";
        NET.get("/api/answer?topic=" + encodeURIComponent(tp) + "&id=" + encodeURIComponent(pid)).then(function (r) {
          var box = x.closest(".qopen");
          if (r.ok && box) { P.ansCache[tp + ":" + pid] = r.text || ""; $(".ans", box).innerHTML = '<div class="def" data-how="' + A.how() + '">' + md(r.text || "") + "</div>"; x.remove(); }
          else { x.disabled = false; $(".act", x).textContent = "看参考答案"; if (r.code === "locked" && box) x.outerHTML = '<span class="fine key">' + icon("lock") + esc(r.msg || "对局通关或认输后能看答案") + "</span>"; else err(r); }
        });
        return true;
      }
      case "resume": A.pages.drill(); return true;
      case "alldrills": delete A.keep.drill; A.swap(function () { page.textContent = ""; page.dataset.how = A.how(); A.mood(null); newDrill(); }, "page"); return true;
      case "drillseen": {
        var did = x.dataset.did, after = x.dataset.after;
        NET.post("/api/drill/seen", { topic: NET.topic(), id: did }).then(function () { A.resetDrill(); if (after === "list") A.swap(function () { page.textContent = ""; page.dataset.how = A.how(); A.mood(null); newDrill(); }, "page"); else to("today"); });
        return true;
      }
      case "toprac": P.want = x.dataset.for || ""; to("practice"); return true;
      case "addgap": addGap(); return true;
      case "onlystar": K.star = !K.star; K.pg = 0; x.setAttribute("aria-pressed", K.star); x.firstElementChild.classList.toggle("solid", K.star); A.play(x); cList(A.how()); return true;
      case "c-prev": K.pg--; cList(A.how()); A.reveal($(".finder")); return true;
      case "c-next": K.pg++; cList(A.how()); A.reveal($(".finder")); return true;
      case "p-prev": P.pg--; practice(); page.scrollTop = 0; return true;
      case "p-next": P.pg++; practice(); page.scrollTop = 0; return true;
      case "g-prev": V.pg--; gapList(A.how()); return true;
      case "g-next": V.pg++; gapList(A.how()); return true;
      case "clearfind": K.q = K.kind = ""; K.st = "all"; K.star = false; K.pg = 0; concepts(); return true;
      case "export": x.disabled = true; NET.post("/api/export", {}).then(function (r) { x.disabled = false; if (r.ok) { $(".act", x).innerHTML = icon("check") + "已导出 " + esc(r.file || "dashboard.html"); A.play(x); } else err(r); }); return true;
      case "begin1": A.startQuiz(x.dataset.cid); return true;
    }
    return false;
  });

  A.keys.push(function (e) {
    var ta = e.target.matches("textarea,input");
    if (e.key === "/" && !ta && S.page === "concepts") { e.preventDefault(); var si = $(".search input"); if (si) si.focus(); return true; }
    if (e.key === "Escape" && e.target.matches(".edit")) { NET.clearDraft(NET.topic(), "", "gap:" + e.target.dataset.eid); V.editingId = ""; gapList(); return true; }
    if (e.key === "Enter" && !e.repeat) {
      if (e.target.closest(".addgap")) { e.preventDefault(); addGap(); return true; }
      if (e.target.matches(".edit")) {
        e.preventDefault(); var eid = e.target.dataset.eid, val = e.target.value.trim();
        if (!val) { V.editingId = ""; gapList(); return true; }
        NET.post("/api/gaps/edit", { topic: NET.topic(), id: eid, desc: val }).then(function (r) { V.editingId = ""; if (r.ok) { NET.clearDraft(NET.topic(), "", "gap:" + eid); gapList(); } else { err(r); gapList(); } });
        return true;
      }
    }
    return false;
  });

  document.addEventListener("change", function (e) { if (e.target.name === "ckind") { K.kind = e.target.value; K.pg = 0; cList(A.how()); } });
  document.addEventListener("input", function (e) {
    if (e.target.name === "find") { K.q = e.target.value; K.pg = 0; cList(); }
    if (e.target.name === "gap") NET.setDraft(NET.topic(), "", "newgap", e.target.value, false);
    if (e.target.matches(".edit") && e.target.dataset.eid) NET.setDraft(NET.topic(), "", "gap:" + e.target.dataset.eid, e.target.value, false);
  });

  A.onTopic = function () { P.pg = V.pg = K.pg = 0; P.openId = V.editingId = K.open = K.rev = ""; P.form = false; };
  Object.assign(A, { command: command, openGaps: openGaps, gapRow: gapRow, ended: ended });
  Object.assign(A.pages, { practice: practice, gaps: gaps, concepts: concepts, newdrill: newDrill });
  A.start();
})();
