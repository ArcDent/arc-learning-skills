/* 学习工作台样式稿。结构、文字、操作只有这一份，三种风格的差别全在 style-*.css 里。
   data-how：pointer 鼠标点出来的，key 键盘触发的，remote 后台送来的。怎么动由各风格的样式决定。 */
(function () {
  "use strict";
  var ARC = window.ARC = { pages: {}, clicks: [], keys: [] };
  var D = window.DATA, root = document.documentElement, app = document.getElementById("app");
  var $ = function (s, n) { return (n || document).querySelector(s); }, $$ = function (s, n) { return [].slice.call((n || document).querySelectorAll(s)); };

  /* ---------- 公式、图标 ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function tex(s, block, raw) { try { return katex.renderToString(s, { displayMode: !!block, throwOnError: true, strict: false }); } catch (e) { return esc(raw != null ? raw : s); } }
  function rich(s) {
    return String(s).split(/(\$\$[^$]+\$\$|\$[^$]+\$)/).map(function (p) {
      if (/^\$\$/.test(p)) return '<span class="eq">' + tex(p.slice(2, -2), true) + "</span>";
      if (/^\$/.test(p)) return tex(p.slice(1, -1));
      return esc(p);
    }).join("");
  }
  /* 学生直接写 (n+1/2)hbar/(m omega) 这种，预览里排成公式 */
  var GREEK = "alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|Gamma|Delta|Theta|Lambda|Xi|Sigma|Phi|Psi|Omega";
  function toTex(t) {
    /* 根号先换成一个占位字符，后面排分式和上标时就能当成一个字母 */
    var roots = [], A = "\\w.\\ue000-\\uf8ff", W = "[" + A + "]+(?:[\\^_]\\{[^{}]*\\}[" + A + "]*)*", M = "(?:[ " + A + "]|[\\^_]\\{[^{}]*\\})*", G = "\\(([^()]*)\\)", D = "(?:" + G + "|(" + W + ")(?![" + A + "({^]))";
    return t.replace(/sqrt\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g, function (_, x) { roots.push("\\sqrt{" + toTex(x) + "}"); return String.fromCharCode(0xdfff + roots.length); })
      .replace(/\^\(([^()]*)\)/g, "^{$1}").replace(new RegExp("([\\^_])(-?(?:\\d+(?:\\.\\d+)?|[\\ue000-\\uf8ff]|(?:hbar|omega|" + GREEK + "|[a-zA-Z])(?![a-zA-Z])))", "g"), "$1{$2}")
      .replace(new RegExp("(^|[^a-zA-Z])" + G + "\\/" + D, "g"), function (_, a, n, d, w) { return a + "\\dfrac{" + n + "}{" + (d == null ? w : d) + "}"; })
      .replace(new RegExp("(" + M + "(?:hbar|pi)" + M + "|" + W + ")\\/" + D, "g"), function (_, n, d, w) { return "\\dfrac{" + n + "}{" + (d == null ? w : d) + "}"; })
      .replace(/hbar/g, "\\hbar ").replace(/omega/g, "\\omega ").replace(new RegExp("(^|[^a-zA-Z\\\\])(" + GREEK + ")(?![a-zA-Z])", "g"), "$1\\$2 ")
      .replace(/[\ue000-\uf8ff]/g, function (c) { return roots[c.charCodeAt(0) - 0xe000] || c; });
  }
  function plainTex(s) {
    var t = String(s == null ? "" : s).trim(); if (!t) return "";
    if (/\$/.test(t)) return rich(t); if (t.length > 200 || /[\u4e00-\u9fff]/.test(t)) return esc(t);
    return tex(/\\/.test(t) ? t : toTex(t).replace(/\(/g, "\\left(").replace(/\)/g, "\\right)"), false, t);
  }
  /* 没有公式可排，或者排不出来，就不把原文再显示一遍 */
  function texPreview(s) {
    var t = String(s == null ? "" : s).trim(), h = plainTex(t);
    return h === esc(t) || (!/[$\\^_]/.test(t) && toTex(t) === t) ? "" : h;
  }
  var P = {
    untested: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/>', pending: '<circle cx="8" cy="8" r="5.8"/><path d="M8 4.6V8l2.4 1.6"/>',
    mastered: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M5 8.2l2.2 2.2L11.2 6"/>', misconceived: '<path d="M8 2.2 14.2 13H1.8z"/><path d="M8 6.4v3.2M8 11.3v.1"/>',
    check: '<path pathLength="1" d="M3 8.6l3.2 3.2L13 4.8"/>', cross: '<path pathLength="1" d="M4 4l8 8"/><path pathLength="1" d="M12 4l-8 8"/>',
    star: '<path pathLength="1" d="M8 1.9l1.9 3.9 4.2.6-3 3 .7 4.2L8 11.6l-3.8 2 .7-4.2-3-3 4.2-.6z"/>', image: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2.4 11.4l3.4-3.2 2.4 2.2 2-1.8 3.4 3"/><circle cx="10.6" cy="6" r="1"/>',
    unlink: '<path d="M9 5.2l.9-.9a2.6 2.6 0 0 1 3.7 3.7l-1.4 1.4M7 10.8l-.9.9a2.6 2.6 0 0 1-3.7-3.7l1.4-1.4M2.6 2.6l10.8 10.8"/>', search: '<circle cx="7" cy="7" r="4.4"/><path d="M10.4 10.4 14 14"/>', more: '<path d="M3.5 8h.1M8 8h.1M12.5 8h.1" stroke-width="2.4"/>', out: '<path d="M8 2.5v7M5 6.8l3 3 3-3M3 12.8h10"/>',
    link: '<path d="M6.6 9.4l2.8-2.8M7 4.8l1.3-1.3a2.9 2.9 0 0 1 4.1 4.1L11 9M9 11.2l-1.3 1.3a2.9 2.9 0 0 1-4.1-4.1L5 7"/>', down: '<path d="M4 6l4 4 4-4"/>', right: '<path d="M6 4l4 4-4 4"/>',
    sun: '<circle cx="8" cy="8" r="3"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"/>', moon: '<path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z"/>',
    chat: '<path d="M2.4 3.4h11.2v7.6H7.4l-2.9 2.6V11H2.4z"/>', lock: '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2"/>', mode: '<circle cx="8" cy="8" r="5.8"/><path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" fill="currentColor" stroke="none"/>'
  };
  function icon(n, c) { return '<svg class="i i-' + n + " " + (c || "") + '" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' + P[n] + "</svg>"; }
  /* 讲义里圈题号用的一笔，其他风格不显示 */
  var PEN = '<svg class="pen" viewBox="0 0 44 40" aria-hidden="true"><path pathLength="1" d="M31 5C20 1 6 6 4 18c-2 12 10 19 21 17 11-1 17-10 15-19C38 6 27 2 16 6"/></svg>';

  /* ---------- 状态 ---------- */
  function fresh() { return { at: 0, queue: [[1, 0], [1, 1], [2, 0], [2, 1], [2, 2]], sel: -1, phase: "ask", ans: {}, late: {}, taught: {}, wait: 1, settled: false, essay: null, fixed: false, nofix: false, started: true }; }
  var S = Object.assign({ page: "today", star: { "D-041": true } }, fresh());
  var how = "pointer", composing = false, timers = [];
  addEventListener("pointerdown", function () { how = "pointer"; }, true);
  addEventListener("keydown", function () { how = "key"; }, true);
  addEventListener("compositionstart", function () { composing = true; }); addEventListener("compositionend", function () { composing = false; });
  function later(f, ms) { timers.push(setTimeout(f, ms)); }
  function cur() { return S.queue[Math.min(S.at, S.queue.length - 1)]; }
  function concept() { return D.concepts[cur()[0]]; }
  function question() { return concept().qs[cur()[1]]; }
  function akey() { return concept().id + cur()[1]; }
  function left() { return S.settled ? 0 : S.queue.length - S.at - (S.phase === "ask" ? 0 : 1); }
  /* 这个概念走了多少：答过的占几分之几，讲过的算走完 */
  function part(i) { var c = D.concepts[i]; if (c.done || S.taught[i]) return 1; return c.qs.filter(function (q, n) { return S.ans[c.id + n]; }).length / c.qs.length; }

  /* ---------- 骨架 ---------- */
  var TABS = [["today", "今天"], ["quiz", "问答"], ["drill", "对局"], ["practice", "练习"], ["gaps", "漏洞"], ["concepts", "概念"]];
  function btn(cls, act, info, attr) { return '<button type="button" class="btn ' + cls + '" ' + (attr || "") + '><span class="act">' + act + "</span>" + (info ? '<span class="info">' + info + "</span>" : "") + "</button>"; }
  app.innerHTML = '<header class="top"><div class="topicbox"><button class="topic" type="button" aria-expanded="false"><span>' + D.topic + "</span>" + icon("down") + '</button></div><nav class="tabs" aria-label="页面"><i class="ink"></i>' +
    TABS.map(function (t) { return '<a class="tab" href="#' + t[0] + '" data-tab="' + t[0] + '"><span>' + t[1] + '</span><b class="n"></b></a>'; }).join("") +
    '</nav><div class="connbox"><button class="conn" type="button" aria-expanded="false"></button></div><div class="lookbox"><button class="look" type="button" aria-label="外观" aria-expanded="false">' + icon("mode") + "</button></div></header>" +
    '<div class="strip" hidden></div><div class="page" id="page"></div><i class="sweep"></i>';
  var page = $("#page"), topbar = $(".top");
  function counts() {
    var n = { quiz: S.settled ? (S.fixed || S.nofix || !S.ans["D-0360"] || S.ans["D-0360"].ok ? 0 : 1) : left(), drill: ARC.idle ? 0 : 1, gaps: D.gapsAll.filter(function (g) { return g.st !== "done"; }).length };
    $$(".tab").forEach(function (t) { var b = $(".n", t), v = n[t.dataset.tab]; b.textContent = v || ""; b.hidden = !v; }); moveInk();
  }
  function moveInk() { var t = $(".tab[aria-current]"); if (!t) return; var k = $(".ink"); k.style.setProperty("--x", t.offsetLeft + "px"); k.style.setProperty("--y", t.offsetTop + "px"); k.style.setProperty("--w", t.offsetWidth + "px"); k.style.setProperty("--h", t.offsetHeight + "px"); }

  /* 鼠标点出来的换页、换题走浏览器自带的过场，旧画面怎么走、新画面怎么来由各风格决定。键盘、减弱动态效果、浏览器不支持时直接换 */
  var calm = matchMedia("(prefers-reduced-motion: reduce)"), run = null, changing = false;
  function swap(f, kind, h) {
    if (changing) return;
    if ((h || how) !== "pointer" || !document.startViewTransition || calm.matches || document.hidden || !root.classList.contains("ready")) return f();
    if (look.style === "book" && (kind === "q" || kind === "sum")) return f(); /* 讲义同一概念里只换变了的那几行，不整页淡出 */
    changing = true; root.dataset.vt = kind;
    var v = run = document.startViewTransition(function () { changing = false; f(); }), no = function () {};
    v.ready.catch(no); v.updateCallbackDone.catch(no); v.finished.catch(no).then(function () { if (run === v) delete root.dataset.vt; });
  }
  /* 过场那一瞬浏览器点不到页面里的东西。一按下就结束过场，再把这一下交给真正被点的那个 */
  var cut = false;
  addEventListener("pointerdown", function () { cut = !!(run && root.dataset.vt); if (cut) run.skipTransition(); }, true);
  document.addEventListener("click", function (e) {
    if (!cut) return; cut = false; if (e.target !== app && e.target !== root && e.target !== page) return;
    var n = document.elementFromPoint(e.clientX, e.clientY), f = n && n.closest("input, textarea, select"); if (!n || n === app || n === page || !app.contains(n)) return;
    e.stopImmediatePropagation(); if (f) f.focus(); else n.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: e.clientX, clientY: e.clientY }));
  }, true);
  /* 展开一行。风格用 --one 说明这一页的展开方式：fixed 右屏一直开着一条，lead 先开好最该做的那条，空着就是各开各的 */
  function one() { return getComputedStyle(page).getPropertyValue("--one").trim(); }
  function shut(it) { it.removeAttribute("data-open"); $(".srow", it).setAttribute("aria-expanded", "false"); }
  function toggle(b, keep) {
    var it = b.closest(".item"), m = one();
    if (it.hasAttribute("data-open")) { if (!keep && m !== "fixed") shut(it); return false; }
    if (m) $$(".item[data-open]", page).forEach(shut);
    it.setAttribute("data-open", ""); b.setAttribute("aria-expanded", "true"); return true;
  }
  function openAny(b, h) { if (b.dataset.row) openRow(+b.dataset.row, false, h); else ARC.openItem(b, h); }
  function sync(first) {
    var m = one(), on = $$(".item[data-open]", page); if (!m) return; if (m === "fixed") on.slice(1).forEach(shut);
    if (!on.length && (first || m === "fixed")) { var b = $(".srow[data-first]", page) || $(".item > .srow, .item .cbtn", page); if (b) openAny(b, "none"); }
  }
  function play(n, h) { if (!n) return; n.dataset.how = ""; void n.offsetWidth; n.dataset.how = h || how; }
  /* 实验台的读数从 0 跳到位，其他风格不跳 */
  function roll() { if (look.style !== "lab" || page.dataset.how !== "pointer" || calm.matches) return; $$(".stat .num", page).forEach(function (b) { var v = +b.textContent, n = 0, k = setInterval(function () { b.textContent = ++n >= 6 ? v : Math.round(v * n / 6); if (n >= 6) clearInterval(k); }, 45); b.textContent = 0; }); }

  var KEEP = {};
  function go(p, h) {
    h = h || how; var at = function (x) { return TABS.findIndex(function (t) { return t[0] === x; }); };
    root.dataset.dir = at(p) < at(S.page) ? "back" : "fwd"; if (!TABS[at(p)]) p = "today";
    if (page.firstChild) swap(function () { show(p, h); }, "page", h); else show(p, h);
  }
  function show(p, h) {
    if (S.page !== p && ((S.page === "quiz" && !S.settled && S.started) || (S.page === "drill" && T && T.root && T.root.isConnected)) && page.firstChild) KEEP[S.page] = { nodes: [].slice.call(page.childNodes), phase: page.dataset.phase, kind: page.dataset.kind, top: ($(".body") || $(".flow") || page).scrollTop };
    var k = KEEP[p]; if (p === "quiz" && S.settled) k = null; delete KEEP[p];
    S.page = p; app.dataset.page = p; app.dataset.how = h; app.dataset.mood = "";
    $$(".tab").forEach(function (t) { if (t.dataset.tab === p) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
    page.className = "page p-" + p; page.dataset.how = h;
    if (k) { page.replaceChildren.apply(page, k.nodes); page.dataset.phase = k.phase || ""; page.dataset.kind = k.kind || ""; page.dataset.how = "none"; ($(".body") || $(".flow") || page).scrollTop = k.top; if (p === "drill") seen(); }
    else { page.dataset.phase = page.dataset.kind = ""; (ARC.pages[p] || ARC.pages.today)(); page.scrollTop = 0; }
    var nt = $('[data-tab="' + p + '"]'); if (nt) delete nt.dataset.new; document.title = "学习工作台 · 样式稿";
    counts(); moveInk(); play($(".ink"), h); sync(true); roll();
  }

  /* ---------- 今天 ---------- */
  function sbar() { return '<div class="sbar" role="img" aria-label="' + D.status.map(function (s) { return s[1] + s[2]; }).join("，") + '">' + D.status.map(function (s, i) { return '<i class="f-' + s[0] + '" style="flex-grow:' + s[2] + ";--i:" + i + '" title="' + s[1] + " " + s[2] + '"></i>'; }).join("") + "</div>"; }
  function pickHtml() { return '<div class="pick num3" role="group" aria-label="做几个">' + [3, 5, 8].map(function (k) { return '<button type="button" data-pick="' + k + '" aria-pressed="' + (k === (S.pick || 3)) + '"><b class="num2">' + k + "</b> 个</button>"; }).join("") + "</div>"; }
  function today() {
    page.innerHTML = '<section class="hero"><p class="say">上次停在第 ' + (cur()[0] + 1) + " 个概念" + '</p><div class="acts">' + btn("p big", "继续问答", "剩 " + left() + " 题", 'data-go="quiz"') + btn("s", "看对局，第 2 步", "", 'data-go="drill"') + btn("t", "放弃本组", "", 'data-do="quit"') + '</div><p class="fine due">另有 3 个到期复验，放进下一组。</p></section>' +
      '<div class="under"><section class="prog"><h2>进度</h2>' + sbar() + '<ul class="stats">' + D.status.map(function (s) { return '<li><a href="#concepts" class="stat"><span class="c-' + s[0] + '">' + icon(s[0]) + '</span><span class="nm">' + s[1] + '</span><i class="lead"></i><b class="num">' + s[2] + "</b></a></li>"; }).join("") + "</ul></section>" +
      '<section class="gapbox"><h2>还没补的漏洞</h2><ul class="rows">' + D.gaps.map(function (g) { return '<li><span class="k">' + g.id + '</span><span class="x">' + rich(g.desc) + '</span><i class="lead"></i><span class="r meta2">' + g.from + "，" + g.date + "</span>" + btn("l sm", "针对它出题") + "</li>"; }).join("") + "</ul></section>" +
      '<section class="recent"><h2>最近活动</h2><ul class="rows">' + D.acts.map(function (a) { return '<li><span class="k">' + a.date + '</span><span class="kind">' + a.kind + '</span><span class="x">' + rich(a.text) + '</span><i class="lead"></i><span class="r">' + a.tail + "</span></li>"; }).join("") + "</ul></section></div>";
  }

  /* ---------- 问答 ---------- */
  function segs() {
    var on = cur()[0];
    return '<div class="segs" role="img" aria-label="第 ' + (on + 1) + ' 个概念，共 3 个">' + D.concepts.map(function (c, i) {
      return '<i class="' + (i === on ? "on" : "") + (S.late[i] ? " skip" : "") + '" style="--p:' + part(i) + '"><em>' + c.id + "</em></i>";
    }).join("") + '<u class="needle" style="--at:' + needle() + '"></u></div>';
  }
  function needle() { return (part(0) + part(1) + part(2)) / 3; }
  function row(by, who, html) { return '<div class="row" data-by="' + by + '"><div class="who">' + who + '</div><div class="txt">' + html + "</div></div>"; }
  /* 填空一行带预览；简答只有一个框，写多了自己变高 */
  function pad(id, rows, draft, ph, tip) {
    return '<div class="field"><textarea id="' + id + '" name="' + id + '" rows="' + rows + '" aria-label="回答" placeholder="' + esc(ph || "") + '">' + esc(draft || "") + '</textarea><div class="prow">' + (tip ? '<p class="fine tip">' + tip + "</p>" : '<div class="pre" aria-live="off">' + texPreview(draft || "") + "</div>") + '<span class="saved">' + savedText() + "</span></div></div>";
  }
  function savedText() { return C.st === "down" ? icon("pending") + "未同步，字在这个浏览器里" : "已存"; }
  /* 括号没配上时说明是第几个字符，不改内容 */
  function wrongAt(s) { var st = []; for (var i = 0; i < s.length; i++) { if (s[i] === "(") st.push(i); if (s[i] === ")" && st.pop() == null) return i + 1; } return st.length ? st.pop() + 1 : 0; }
  function quiz() {
    if (S.settled) return settle(); if (!S.started) return startCard();
    var c = concept(), q = question(), late = cur()[2];
    app.dataset.mood = "";
    page.dataset.kind = q.type; page.dataset.phase = "ask";
    page.innerHTML = '<div class="meta">' + segs() + '<span class="fine left2">第 ' + (cur()[0] + 1) + " 个概念，共 3 个</span>" + waitBox() + btn("s sm", "停止并交卷", "", 'data-do="stop"') + "</div>" +
      '<div class="body"><section class="stage"><i class="fx"></i><p class="qhead"><span class="qid">' + c.id + '</span><span class="qtype">' + q.label + "题</span></p>" + row("q", "题目", '<div class="q">' + rich(q.stem) + "</div>") + "</section>" +
      '<section class="desk"><i class="fx"></i><div class="work">' + (q.type === "choice" ? '<div class="opts" role="radiogroup" aria-label="选项">' + q.opts.map(function (o, i) {
        return '<button class="opt" type="button" role="radio" aria-checked="false" data-i="' + i + '" style="--i:' + i + '"><span class="k"><span class="kn">' + (i + 1) + '</span><span class="kv"></span>' + PEN + '</span><span class="o">' + rich(o) + '</span><span class="tag"></span><span class="ring"></span></button>';
      }).join("") + "</div>" : (q.type === "fill" ? pad("ans", 1, q.draft, q.hint) : pad("ans", 3, q.draft, "用一两句话说清楚，不用写公式", "想拍照的话，在 Claude 对话里发照片，写上 " + c.id + "。"))) + '</div><div class="after"></div></section></div>' +
      '<footer class="foot"><div class="l">' + (late ? btn("t", "下次再做", "", 'data-do="drop"') : btn("t", "跳过", "", 'data-do="skip"')) + btn("t", "直接讲给我听", "", 'data-do="teach"') + '</div><button type="button" class="btn p" id="main"><span class="act"></span><span class="info">回车</span></button></footer>';
    S.sel = -1; S.phase = "ask"; S.shown = Date.now(); mainBtn();
    var a = $("#ans"); if (a) a.focus({ preventScroll: true });
  }
  function mainBtn() {
    var m = $("#main"); if (!m) return; var q = question(), a = $(".act", m), last = S.at === S.queue.length - 1, same = !last && S.queue[S.at + 1][0] === cur()[0];
    if (S.phase === "ask") { a.textContent = q.type === "choice" ? "确认答案" : q.type === "fill" ? "提交" : "提交并继续"; m.disabled = q.type === "choice" ? S.sel < 0 : !$("#ans").value.trim(); }
    else { a.textContent = last ? "看结果" : same ? "下一题" : "下一个概念"; m.disabled = false; }
    $(".info", m).textContent = "回车";
  }
  function pick(i) { if (S.phase !== "ask" || question().type !== "choice") return; S.sel = i; page.dataset.act = how; $$(".opt").forEach(function (o, k) { o.setAttribute("aria-checked", k === i); }); mainBtn(); }
  function waitBox() { return '<span class="fine wait">' + (S.wait ? "待批 " + S.wait + " 题" : "") + "</span>" + (S.wait ? btn("t sm now", "现在就批", "", 'data-do="now"') : ""); }
  function setWait() { var w = $(".wait"); if (w) { var n = $(".now"); if (n) n.remove(); w.outerHTML = waitBox(); } }
  function advance() { $$(".segs i").forEach(function (s, i) { s.style.setProperty("--p", part(i)); }); var n = $(".needle"); if (n) n.style.setProperty("--at", needle()); }
  function mood(ok, from) {
    if (from) { var r = from.getBoundingClientRect(); app.style.setProperty("--rx", r.left + r.width / 2 + "px"); app.style.setProperty("--ry", r.top + r.height / 2 + "px"); }
    app.dataset.mood = ok === true ? "ok" : ok === false ? "bad" : "";
  }
  function confirm() {
    var q = question(), c = concept(), key = akey();
    S.phase = "judged"; page.dataset.phase = "judged"; page.dataset.act = how;
    if (q.type === "choice") {
      var ok = S.sel === q.answer; S.ans[key] = { ok: ok, pick: S.sel };
      $$(".opt").forEach(function (o, i) {
        o.disabled = true; var r = $(".ring", o), t = $(".tag", o), k = $(".kv", o);
        if (i === S.sel) { o.dataset.v = ok ? "ok" : "bad"; r.innerHTML = icon(ok ? "check" : "cross"); k.innerHTML = icon(ok ? "check" : "cross"); t.textContent = ok ? "答对" : "答错"; }
        else if (i === q.answer) { o.dataset.v = "right"; t.textContent = "正确答案"; } else o.dataset.v = "rest";
      });
      if (!ok) { S.wait++; setWait(); }
      mood(ok, $('.opt[data-i="' + S.sel + '"]'));
    } else {
      var v = $("#ans").value, hit = q.type === "fill" && q.ok.indexOf(v.replace(/[\s*\\{}]/g, "").toLowerCase()) >= 0;
      S.ans[key] = { ok: hit, text: v }; if (!hit) S.wait++;
      $(".work").innerHTML = row("me", "我答", '<div class="a">' + plainTex(v) + '</div><p class="mark ' + (hit ? "ok" : "wait") + '" data-how="' + how + '">' + icon(hit ? "check" : "pending") + (hit ? "对" : "已收下，等 Claude 看是不是等价写法") + "</p>");
      if (hit) mood(true, $(".mark")); setWait();
      if (q.type === "essay") return next();
    }
    $(".foot .l").innerHTML = '<span class="fine">' + (S.ans[key].ok ? "这题过了" : q.type === "choice" ? "不对，做完这组一起订正" : "先接着做，批好了会告诉你") + "</span>";
    advance(); mainBtn();
    if (c.qs.every(function (x, i) { var a = S.ans[c.id + i]; return a && x.type !== "essay" && (a.ok || x.type === "choice"); })) summary(c);
  }
  function teach() {
    var c = concept(), i = cur()[0]; S.taught[i] = true; S.phase = "judged"; page.dataset.phase = "judged"; S.wait = Math.max(0, S.wait);
    S.queue = S.queue.filter(function (x, n) { return n <= S.at || x[0] !== i; });
    $(".work").innerHTML = '<p class="fine note">这个概念这次不算通过，记了一条漏洞，下次重新出。</p>'; $(".foot .l").innerHTML = '<span class="fine">下次重新出</span>'; advance(); mainBtn(); summary(c);
  }
  function gradeNow() {
    var n = S.wait, w = $(".wait"), b = $(".now"); if (b) b.remove(); w.innerHTML = icon("pending") + '<span class="tick" data-since="' + Date.now() + '">正在批 ' + n + " 题，已等 1 秒</span>"; w.className = "fine wait mark"; conn("busy", n);
    later(function () { S.wait = 0; conn("on"); var x = $(".wait"); if (x) { x.className = "fine wait"; x.textContent = "批好 " + n + " 题，做完一起看"; } note("quiz", n + " 题批完了"); }, 5000);
  }
  function starBtn(c) { var on = !!S.star[c.id]; return '<button class="star" type="button" aria-pressed="' + on + '" data-star="' + c.id + '">' + icon("star", on ? "solid" : "") + "<span>" + (on ? "重点" : "标为重点") + "</span></button>"; }
  function sumRows(c) {
    var a = S.ans[c.id + 0], h = "";
    if (a && a.pick == null) a = null;
    c.qs.forEach(function (q, i) {
      var x = S.ans[c.id + i], good = function (t) { return '<span class="mark ok">' + icon("check") + t + "</span>"; }; if (!x) return;
      var got = q.type === "choice" && x.pick != null ? (x.ok ? "" : '<span class="mark bad">' + icon("cross") + "你选的</span><span>" + rich(q.opts[x.pick]) + "</span>") + good(x.ok ? "答对了" : "正确的") + "<span>" + rich(q.opts[q.answer]) + "</span>"
        : q.type === "fill" && x.ok && x.text ? good("答对了") + "<span>" + plainTex(x.text) + "</span>" : "";
      if (got) h += row("cmp", q.label + "题", '<div class="cmp"><div class="cq">' + rich(q.stem) + "</div>" + got + "</div>");
    });
    return h + row("claude", "Claude", '<p class="verdict">' + rich(a && a.ok && c.id === "D-036" ? "抓住了关键，刚好取到下限。" : c.verdict) + '</p><p class="why">' + rich(c.why) + "</p>") + row("src", "原文", '<div class="def">' + rich(c.def) + '</div><p class="fine">' + c.src + "</p>");
  }
  function summary(c) {
    page.dataset.phase = "sum";
    $(".after").innerHTML = '<section class="sum" data-how="' + how + '"><h2 class="cname"><span>' + rich(c.name) + "</span>" + starBtn(c) + "</h2>" + sumRows(c) + "</section>";
    var b = $(".cname"); if (b.getBoundingClientRect().bottom > $(".foot").getBoundingClientRect().top - 60) reveal(b, .4);
  }
  function next() {
    var n = S.queue[S.at + 1], h = how; if (!n) return finish();
    root.dataset.dir = "fwd"; swap(function () { S.at++; S.phase = "ask"; page.dataset.how = h; quiz(); counts(); var b = $(".body"); if (b) b.scrollTop = 0; }, n[0] === cur()[0] ? "q" : "concept");
  }
  function finish() { root.dataset.dir = "fwd"; swap(done, "page"); }
  function done() { S.settled = true; S.essay = S.essay || { at: Date.now(), done: !S.ans["D-0412"] }; page.dataset.how = how; mood(null); settle(); counts(); var e = S.essay; if (!e.done) later(function () { if (S.essay !== e) return; /* 已经开了新的一组 */ e.done = true; S.wait = 0; if ($(".srows")) { settleRow(2, "remote"); settleHead("remote"); } else note("quiz", "批好了"); }, 6000); }
  /* 简答也能在对话里答：照片认出来的字同步到这里，当时不说对错。网页上没交的草稿留着给你看 */
  function said() {
    var q = question(), i = $("#ans"); if (S.page !== "quiz" || S.settled || q.type !== "essay" || S.phase !== "ask" || !i) return; var draft = i.value.trim();
    S.ans[akey()] = { ok: false, text: q.said }; S.wait++; S.phase = "judged"; page.dataset.phase = "judged";
    $(".work").innerHTML = row("me", "我答", '<p class="fine ph">' + icon("image") + '在对话里发了照片，认出来是</p><div class="a">' + rich(q.said) + '</div><p class="mark wait">' + icon("pending") + "已收下，做完这组一起批</p>") + (draft ? '<p class="fine kept">你在这里写的没有交，留着：' + esc(draft) + "</p>" : "");
    mark($(".work .row"), "remote"); $(".foot .l").innerHTML = '<span class="fine">这题在对话里答过了</span>'; setWait(); advance(); mainBtn();
  }

  /* ---------- 结算 ---------- */
  function rowHtml(i) {
    var c = D.concepts[i], bad = i === 1 && S.ans["D-0360"] && !S.ans["D-0360"].ok, wait = i === 2 && !S.essay.done, st, tail;
    if (i && !wait && c.qs.some(function (q, n) { return !S.ans[c.id + n]; }) && !bad) { st = "untested"; tail = "没答完，留到下次"; }
    else if (wait) { st = "pending"; tail = '<span class="tick" data-since="' + S.essay.at + '">正在批，已等 1 秒</span>'; }
    else if (bad && !S.fixed) { st = "misconceived"; tail = S.nofix ? "没订正，记有误解" : "要订正 1 题"; } else { st = "pending"; tail = bad ? "订正过了，明天复验" : "过了，明天复验"; }
    return '<button class="srow" type="button" data-row="' + i + '" data-st="' + (wait ? "wait" : st) + '" aria-expanded="false"' + (bad && !S.fixed ? " data-first" : "") + ' style="--i:' + i + '"><span class="k">' + c.id + '</span><span class="x">' + (wait ? "" : rich(c.name)) + '</span><i class="lead"></i><span class="r c-' + st + '">' + icon(bad && S.fixed ? "check" : st) + tail + "</span>" + icon("right", "arr") + '</button><div class="open"></div>';
  }
  function startCard() {
    page.className = "page p-start"; var n = S.pick || 3; if (S.making) return making();
    page.innerHTML = '<section class="hero"><p class="say">今天先做 <b class="bign">' + n + '</b> 个概念</p><ul class="mix">' + [["pending", "到期复验", 3], ["misconceived", "有误解", 3], ["untested", "没测过", 15]].map(function (m) { return '<li><span class="c-' + m[0] + '">' + icon(m[0]) + '</span><span class="nm">' + m[1] + '</span><i class="lead"></i><b class="num">' + m[2] + "</b></li>"; }).join("") + '</ul></section><div class="under"><p class="fine due">先做到期的，再做有误解的。</p>' + pickHtml() + '<div class="acts">' + btn("p big", "开始", "约 " + n * 2 + " 分钟", 'data-do="begin"') + "</div></div>";
  }
  function making() { page.innerHTML = '<section class="hero"><p class="say">正在出题</p><p class="mark wait">' + icon("pending") + '<span class="tick" data-since="' + S.making + '">整组检查过再开始，已等 1 秒</span></p><p class="fine due">可以先去做别的，出好了会在页签上提醒。</p></section>'; tick(); }
  function begin() {
    S.making = Date.now(); making(); conn("busy", S.pick || 3);
    later(function () { S.making = 0; S.started = true; conn("on"); if (S.page === "quiz") { page.className = "page p-quiz"; page.dataset.how = "remote"; quiz(); counts(); } else note("quiz", "题出好了"); }, 4000);
  }
  function settleHead(h) {
    var need = S.ans["D-0360"] && !S.ans["D-0360"].ok && !S.fixed && !S.nofix;
    $(".say").textContent = !S.essay.done ? "这组交了，正在批" : need ? "还有 1 题要订正" : "这组做完了";
    $(".acts").innerHTML = (need ? btn("p big", "订正 1 题", "", 'data-do="fix"') : btn("p big", "再来一组", "3 个概念", 'data-do="again"')) + btn("s", "回今天", "", 'data-go="today"');
    $(".hero").dataset.how = h || how; if (S.essay.done && !need) mood(true, $(".hero"));
  }
  function settle() {
    page.className = "page p-settle"; page.dataset.phase = "";
    var need = S.ans["D-0360"] && !S.ans["D-0360"].ok, block = function (k, name, list) { return list.length ? '<section class="srows ' + k + '"><h2>' + name + "</h2>" + list.map(function (i) { return '<div class="item" data-item="' + i + '">' + rowHtml(i) + "</div>"; }).join("") + "</section>" : ""; };
    page.innerHTML = '<section class="hero"><p class="say"></p><div class="acts"></div><p class="fine due">批完一题更新一题，可以先去做别的。</p></section><div class="under">' + block("s-fix", "要订正", need ? [1] : []) + block("s-rest", need ? "其余" : "这一组", need ? [0, 2] : [0, 1, 2]) + "</div>";
    settleHead(); tick(); sync(true);
  }
  function settleRow(i, h) { var n = $('[data-item="' + i + '"]'); if (!n) return; var was = n.hasAttribute("data-open"); n.removeAttribute("data-open"); n.innerHTML = rowHtml(i); mark(n.firstElementChild, h); if (was && one()) openRow(i, false, "none"); }
  function openRow(i, fix, h) {
    var c = D.concepts[i], b = $('[data-row="' + i + '"]'), o = b.nextElementSibling, need = i === 1 && S.ans["D-0360"] && !S.ans["D-0360"].ok && !S.fixed && !S.nofix; h = h || how;
    if (toggle(b, fix)) o.innerHTML = !c.qs ? '<p class="fine alone">两题都对，原文和要点在概念页看。</p>' : (need ? '<section class="fix" data-how="' + h + '">' + row("q", "换个问法", '<div class="q">' + rich(c.fix.stem) + "</div>") + pad("fix", 1, c.fix.draft) + '<div class="acts2">' + btn("p", "提交订正", "回车", 'data-do="sendfix"') + btn("t", "先不订正", "", 'data-do="nofix"') + "</div></section>" : "") + '<section class="sum" data-how="' + h + '">' + sumRows(c) + "</section>";
    if (need && fix) { $("#fix").focus({ preventScroll: true }); reveal(b, 0); }
  }
  function sendFix() {
    var b = $('[data-do="sendfix"]'); b.disabled = true; $(".act", b).textContent = "已交"; $("#fix").readOnly = true;
    var t = document.createElement("p"); t.className = "mark wait"; t.innerHTML = icon("pending") + '<span class="tick" data-since="' + Date.now() + '">正在批，已等 1 秒</span>'; var f = $(".fix .acts2"); $(".btn.t", f).replaceWith(t); tick();
    var es = S.essay; later(function () { if (S.essay !== es) return; S.fixed = true; counts(); if ($(".srows")) { settleRow(1, "remote"); settleHead("remote"); } }, 3500);
  }

  /* ---------- 对局：在 Claude 对话里做，这里只同步显示 ---------- */
  var T = null;
  function G(s) { return $(s, T.root); }
  function turn(t, h) {
    var n = document.createElement("div"); n.className = "turn" + (t.side ? " side" : ""); n.dataset.by = t.by; if (h) n.dataset.how = h;
    n.innerHTML = '<div class="who">' + t.who + '</div><div class="txt">' + (t.photo ? '<p class="fine ph">' + icon("image") + "发了照片，认出来是</p>" : "") + (t.lead ? '<p class="verdict">' + rich(t.lead) + "</p>" : "") + '<div class="' + (t.by === "me" ? "a" : "why") + '">' + rich(t.text) + "</div></div>"; return n;
  }
  function foldRow(f) { return '<button class="fold" type="button"><b>' + f[0] + "</b><span>" + rich(f[1]) + "</span>" + icon("right", "arr") + "</button>"; }
  function drill() {
    if (ARC.over) { ARC.over = false; return ARC.pass(); } if (ARC.idle) return ARC.pages.newdrill();
    var d = D.drill; T = T || { step: 0, st: "turn", unread: [] };
    T.root = document.createElement("div"); T.root.className = "drill"; page.replaceChildren(T.root);
    T.root.innerHTML = '<aside class="prob"><div class="pnav">' + btn("t sm", "全部对局", "", 'data-do="alldrills"') + btn("t sm unfold", "展开原题", "", 'data-do="unfold" aria-expanded="false"') + "</div><h1>" + d.title + '</h1><div class="ptext">' + d.problem.map(function (p) { return "<div>" + rich(p) + "</div>"; }).join("") + '</div></aside><ol class="steps"></ol>' +
      '<section class="talk"><div class="flow" tabindex="-1">' + d.folded.map(foldRow).join("") + '<div class="turns"></div><div class="ask"></div></div><button class="chip" type="button" hidden></button></section><section class="live" aria-live="polite"></section>';
    d.turns.forEach(function (t) { G(".turns").append(turn(t)); }); drawSteps(); drawAsk(d.q); live();
    var f = G(".flow"); f.scrollTop = f.scrollHeight; f.addEventListener("scroll", seen);
  }
  function drawSteps() { G(".steps").innerHTML = D.drill.steps.map(function (s) { return '<li class="' + s[2] + '"><i class="dot">' + (s[2] === "done" ? icon("check") : "") + '</i><span class="nm">' + s[0] + '</span><span class="st">' + s[1] + "</span></li>"; }).join(""); }
  function drawAsk(q, h) { var a = G(".ask"); T.q = q; a.dataset.how = h || ""; a.innerHTML = '<div class="who">现在</div><div class="txt"><div class="q">' + rich(q) + '</div><div class="hints">' + (T.step ? "" : D.drill.hints.map(function (x, i) { return '<p class="hint"><b>提示 ' + (i + 1) + "</b><span>" + rich(x) + "</span></p>"; }).join("")) + "</div></div>"; if (h) play(a, h); }
  /* 最下面一条：现在该谁动。turn 轮到你，wait Claude 在看；会话关了、服务停了跟着连接状态走 */
  function live(st) {
    if (!T || !T.root) return; if (st) { T.st = st; T.since = Date.now(); }
    var n = G(".live"), k = C.st === "off" || C.st === "down" ? C.st : T.st, x = {
      turn: ["chat", "轮到你答", "回 Claude 对话里写，也可以拍照发过去。要提示、要讲解、想认输，都在那边说。"],
      wait: ["pending", '<span class="tick" data-since="' + T.since + '">Claude 正在看你的回答，已等 1 秒</span>', "可以先去看别的，有结果会在这里更新。"],
      off: ["unlink", "Claude 会话关了", "做到哪都记着。回 Claude 运行这条命令接着做。", "/arc-socratic-drill"],
      down: ["unlink", "服务停了，这里不再更新", "对话里照常能答。要重开网页，回 Claude 运行这条命令。", "/arc-dashboard"] }[k];
    n.dataset.st = k; n.innerHTML = '<span class="lamp">' + icon(x[0]) + '</span><div class="lt"><p class="lh">' + x[1] + '</p><p class="fine">' + x[2] + "</p></div>" + (x[3] ? '<div class="cmd"><code>' + x[3] + "</code>" + btn("s sm", "复制", "", 'data-copy="' + x[3] + '"') + "</div>" : ""); tick(); if (st) play(n, "remote");
  }
  function near() { var f = G(".flow"); return f.scrollHeight - f.scrollTop - f.clientHeight <= 64; }
  /* 新内容到了：本来就在底部、没选中文字才跟过去，否则出小按钮 */
  function arrive(nodes, label, put) {
    var follow = S.page === "drill" && near() && !String(getSelection()).length, f = G(".flow"); put();
    if (follow) { f.scrollTop = Math.max(0, nodes[0].offsetTop - 14); mark(nodes[0], "remote"); }
    else { nodes[0].dataset.unread = label; T.unread.push(nodes[0]); chip(); }
  }
  function chip() { var c = G(".chip"); if (!c) return; c.hidden = !T.unread.length; c.innerHTML = "<span>" + (T.unread.length > 1 ? "有 " + T.unread.length + " 条新内容" : T.unread.length ? T.unread[0].dataset.unread : "") + "</span>" + icon("down"); }
  function seen() { var f = G(".flow").getBoundingClientRect(); T.unread = T.unread.filter(function (n) { var r = n.getBoundingClientRect(), v = r.top >= f.top - 4 && r.top < f.bottom - 60; if (v) mark(n, "remote"); return !v; }); chip(); }
  /* 样式稿里模拟「在对话里答了一轮」：问题和回答先进记录，Claude 看完再出结论和下一问 */
  function round() {
    if (!T || !T.root || T.st === "wait") return; var a = D.drill.said[T.step], q = turn({ by: "claude", who: "Claude", text: T.q }), me = turn({ by: "me", who: "我答", text: a.text, photo: a.photo });
    arrive([q], "你的回答到了", function () {
      /* 上一步这时才收成一行 */
      if (T.pass) { G(".turns").innerHTML = ""; T.unread = []; G(".turns").insertAdjacentHTML("beforebegin", foldRow(T.step === 1 ? ["第 2 步", "偶数项为零，$c_{2k}=0$，2 轮通过"] : ["第 3 步", "$|c_n|^2=960/n^6\\pi^6$，1 轮通过"])); T.pass = false; }
      G(".turns").append(q, me); G(".ask").hidden = true;
    });
    mark(me, "remote"); live("wait"); later(T.step >= 2 ? function () { if (S.page === "drill") ARC.pass(); else { ARC.over = true; note("drill", "对局通关了"); } } : conclude, 3600);
  }
  /* 结论到了：走通就出下一问，左边步骤往前走 */
  function conclude() {
    var d = D.drill, r = T.step === 0 ? d.next : d.last, n = turn({ by: "claude", who: "Claude", lead: r.lead, text: r.text });
    arrive([n], "批好了，看结论", function () {
      G(".turns").append(n); T.step++; T.pass = true; G(".ask").hidden = false;
      if (T.step === 1) { d.steps[2] = ["第 2 步", "2 轮，通过", "done"]; d.steps[3] = ["第 3 步", "进行中", "now"]; drawAsk(d.next.q, "remote"); }
      else { d.steps[3] = ["第 3 步", "1 轮，通过", "done"]; d.steps[4] = ["写骨架", "进行中", "now"]; drawAsk(d.last.q, "remote"); }
      drawSteps();
    });
    live("turn"); if (S.page === "drill") mood(true, G(".steps .now")); else note("drill", "对局有新一问"); later(function () { if (S.page === "drill") mood(null); }, 1600);
  }

  /* ---------- 共用小件 ---------- */
  /* 只滚内容自己的那一层。scrollIntoView 会把外层也带着滚，顶栏会被推出去 */
  function reveal(n, at) { var b = n.parentElement; while (b && !(b.scrollHeight > b.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(b).overflowY))) b = b.parentElement; if (b) b.scrollTop += n.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight * (at || 0); }
  /* 点开以后内容落在屏幕外的，滚到刚好看全 */
  function ensure(n) { var b = $(".crows", page); if (!b || b.scrollHeight <= b.clientHeight + 1) b = page; if (one() === "fixed" || !n) return; var r = n.getBoundingClientRect(), v = b.getBoundingClientRect(), d = Math.min(r.bottom - v.bottom + 24, r.top - v.top - 170); if (d > 0) b.scrollBy({ top: d, behavior: how === "pointer" && !calm.matches ? "smooth" : "auto" }); }
  function mark(n, h) { delete n.dataset.how; n.classList.remove("fresh"); void n.offsetWidth; n.dataset.how = h; n.classList.add("fresh"); setTimeout(function () { n.classList.remove("fresh"); }, 2200); }
  function tick() { $$(".tick").forEach(function (t) { var s = Math.max(1, Math.floor((Date.now() - t.dataset.since) / 1000)); t.textContent = t.textContent.replace(/\d+ 秒/, s + " 秒"); }); }
  setInterval(tick, 500);
  function grow(t) { if (t.rows < 2) return; t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }
  function preview(t) { var p = $(".pre", t.closest(".field")); grow(t); var bad = wrongAt(t.value); if (p) p.innerHTML = bad ? '<span class="wrong">' + esc(t.value.slice(0, bad - 1)) + "<mark>" + esc(t.value[bad - 1]) + "</mark>" + esc(t.value.slice(bad)) + '</span><span class="fine">第 ' + bad + " 个字符的括号没配上</span>" : texPreview(t.value); if (t.id === "ans") mainBtn(); }

  /* 连接状态：on 在线，busy 正在批，slow 45 秒没进展，off 会话关了，down 服务停了 */
  var C = { st: "on", n: 0, since: 0 };
  function conn(st, n) {
    if (st !== C.st) C.since = Date.now(); C.st = st; C.n = n || 0; var b = $(".conn"); b.dataset.st = st;
    var text = { on: "Claude 在线", busy: '<b class="tick" data-since="' + C.since + '">' + C.n + " 题，1 秒</b>", slow: '<b class="tick" data-since="' + (C.since - 46000) + '">看一眼 Claude 窗口，46 秒</b>', wait: "等待连接", off: "Claude 会话关了", down: "服务停了" }[st];
    b.innerHTML = icon(st === "wait" || st === "busy" || st === "slow" ? "pending" : st === "on" ? "link" : "unlink") + "<span>" + text + "</span>"; $$(".saved").forEach(function (x) { x.innerHTML = savedText(); x.classList.toggle("un", st === "down"); }); tick(); moveInk(); live();
  }
  function strip(kind, icn, text, act, attr) { var s = $(".strip"); s.hidden = !kind; if (kind) { s.dataset.kind = kind; s.innerHTML = icon(icn) + "<p>" + text + "</p>" + (act ? btn("s sm", act, "", attr) : ""); } moveInk(); }
  function note(tab, text) {
    if (S.page === tab && !document.hidden) return; var t = $('[data-tab="' + tab + '"]'); t.dataset.new = "1"; document.title = "（新）" + text;
  }
  function ask(title, text, act, yes) {
    var d = document.createElement("dialog"); d.className = "dlg"; d.innerHTML = "<h2>" + title + "</h2><p>" + text + '</p><div class="acts2">' + btn("s", "取消", "", 'value="no" autofocus') + btn("p", act, "", 'value="yes"') + "</div>";
    app.append(d); d.addEventListener("click", function (e) { var b = e.target.closest("button"); if (e.target === d || b) { d.close(); if (b && b.value === "yes") yes(); } }); d.addEventListener("close", function () { d.remove(); }); d.showModal();
  }
  /* 顶栏上弹出的小菜单共用一套 */
  function pop(box, html) {
    var m = $(".menu", box), had = m; $$(".menu").forEach(function (x) { x.remove(); }); $$('.top [aria-expanded="true"]').forEach(function (x) { x.setAttribute("aria-expanded", "false"); }); if (had) return null;
    m = document.createElement("div"); m.className = "menu"; m.dataset.how = how; m.innerHTML = html; box.append(m); $("button", box).setAttribute("aria-expanded", "true"); return m;
  }
  function connMenu() {
    var cmd = '<div class="cmd"><code>/arc-dashboard</code>' + btn("s sm", "复制", "", 'data-copy="/arc-dashboard"') + "</div>";
    pop($(".connbox"), { on: "<p>Claude 在线，没有在批的题。</p>", busy: '<p class="tick" data-since="' + C.since + '">正在批 ' + C.n + ' 题，已等 1 秒</p><p class="fine">可以先去做别的，批完会在页签上提醒。</p>', slow: '<p>45 秒没有进展。看一眼 Claude 窗口，它可能在等你确认权限。</p>', wait: '<p>Claude 还没连上，一般几秒就好。</p><p class="fine">一直没连上，就回 Claude 运行这条命令。</p>' + cmd, off: "<p>答案都存好了。回 Claude 运行这条命令，会接着批。</p>" + cmd, down: "<p>本机服务停了。字存在这个浏览器里，回 Claude 运行这条命令重开。</p>" + cmd }[C.st]);
  }
  function topicMenu() { pop($(".topicbox"), D.topics.map(function (t, i) { return '<button type="button" class="mi" aria-pressed="' + (i === 0) + '"><span>' + t[0] + "</span>" + (t[2] ? '<i class="spot" title="有没做完的"></i>' : "") + '<i class="lead"></i><small><b class="num2">' + t[1] + "</b> 个概念</small></button>"; }).join("")); }

  /* ---------- 外观菜单 ---------- */
  var STYLES = [["oral", "口试"], ["book", "讲义"], ["lab", "实验台"]], MODES = [["auto", "跟随系统", "mode"], ["light", "浅色", "sun"], ["dark", "深色", "moon"]];
  var q = new URLSearchParams(location.search), dark = matchMedia("(prefers-color-scheme: dark)");
  function load(k, d) { try { return q.get(k) || localStorage.getItem("arc-mock-" + k) || d; } catch (e) { return q.get(k) || d; } }
  var look = { style: load("style", "oral"), mode: load("mode", "auto") };
  function applyLook() {
    root.classList.add("still"); root.dataset.style = look.style; root.dataset.mode = look.mode === "auto" ? (dark.matches ? "dark" : "light") : look.mode;
    try { localStorage.setItem("arc-mock-style", look.style); localStorage.setItem("arc-mock-mode", look.mode); } catch (e) { /* 存不了就只管这一次 */ }
    moveInk(); requestAnimationFrame(function () { moveInk(); requestAnimationFrame(function () { root.classList.remove("still"); }); }); sync();
  }
  dark.addEventListener("change", applyLook);
  function anchor() { var box = $(".flow") || $(".body") || page, r = box.getBoundingClientRect(); var n = $$(".turn,.fold,.ask,.row,.rows li,.srow,.opt", box).find(function (e) { return e.getBoundingClientRect().bottom > r.top + 8; }); return n && box.scrollTop > 0 ? [box, n, n.getBoundingClientRect().top] : null; }
  /* 切换时画面怎么变由新风格决定。菜单留在原地不跟着跑，方便连着比较 */
  function setLook(k, v, x) {
    var m = $(".lookbox .menu"), was = m && m.getBoundingClientRect(), c = x.getBoundingClientRect(); if (look[k] === v) return;
    root.style.setProperty("--lx", c.left + c.width / 2 + "px"); root.style.setProperty("--ly", c.top + c.height / 2 + "px"); root.dataset.dir = "fwd";
    swap(function () {
      var a = anchor(); look[k] = v; applyLook(); if (a) a[0].scrollTop += a[1].getBoundingClientRect().top - a[2]; menu(true); play($(k === "style" ? ".looks" : ".modes"));
      if (m && was) { m.style.cssText += ";position:fixed;right:auto;bottom:auto;left:0;top:0"; var r = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, was.right - r.width)) + "px"; m.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, was.top)) + "px"; }
    }, "look");
  }
  function menu(on) {
    var b = $(".lookbox"), m = $(".menu", b); $(".look").setAttribute("aria-expanded", on); if (!on) { if (m) m.remove(); return; }
    if (!m) { m = document.createElement("div"); m.className = "menu"; m.dataset.how = how; b.append(m); }
    if (!$(".looks", m)) {
      m.classList.add("lookm"); m.innerHTML = '<p class="fine">风格</p><div class="pick looks" role="group" aria-label="风格">' + STYLES.map(function (s) { return '<button type="button" data-look="style" data-v="' + s[0] + '"><i class="mini mini-' + s[0] + '"></i><span class="nm">' + s[1] + PEN.replace("<svg ", '<svg preserveAspectRatio="none" ') + "</span></button>"; }).join("") + '</div><p class="fine">明暗</p><div class="pick modes" role="group" aria-label="明暗"><i class="knob"></i>' + MODES.map(function (s) { return '<button type="button" data-look="mode" data-v="' + s[0] + '">' + icon(s[2]) + "<span>" + s[1] + "</span></button>"; }).join("") + "</div>";
    }
    $$("[data-look]", m).forEach(function (x) { x.setAttribute("aria-pressed", look[x.dataset.look] === x.dataset.v); }); $(".modes", m).style.setProperty("--i", MODES.findIndex(function (s) { return s[0] === look.mode; }));
  }

  /* ---------- 事件 ---------- */
  document.addEventListener("click", function (e) {
    if (e.detail === 0) how = "key";
    var t = e.target, x;
    if ((x = t.closest("[data-look]"))) return setLook(x.dataset.look, x.dataset.v, x);
    if (t.closest(".look")) { var was = $(".lookbox .menu"); pop($(".lookbox"), ""); menu(!was); return; }
    if (t.closest(".conn")) return connMenu(); if (t.closest(".topic")) return topicMenu(); if ((x = t.closest("[data-copy]"))) { var ac = $(".act", x), was = x.dataset.was = x.dataset.was || ac.textContent; ac.textContent = x.dataset.done || "已复制"; later(function () { ac.textContent = was; }, 4000); play(x); if (navigator.clipboard) navigator.clipboard.writeText(x.dataset.copy).catch(function () {}); return; }
    if (!t.closest(".menu") || t.closest(".mi")) $$(".menu").forEach(function (m) { m.remove(); });
    for (var pi = 0; pi < ARC.clicks.length; pi++) if (ARC.clicks[pi](t, how)) return;
    if ((x = t.closest("[data-go]"))) { location.hash = x.dataset.go; return; }
    if ((x = t.closest("[data-pick]"))) { S.pick = +x.dataset.pick; $$("[data-pick]").forEach(function (b) { b.setAttribute("aria-pressed", b === x); }); play(x.parentNode); var bn = $(".bign"); if (bn) { bn.textContent = S.pick; play(bn); $(".under .btn.big .info").textContent = "约 " + S.pick * 2 + " 分钟"; } else $(".say").textContent = "今天先做 " + S.pick + " 个概念"; return; }
    if ((x = t.closest(".opt"))) return pick(+x.dataset.i);
    if (t.closest("#main")) return main();
    if ((x = t.closest("[data-star]"))) { S.star[x.dataset.star] = !S.star[x.dataset.star]; var c = D.concepts.find(function (k) { return k.id === x.dataset.star; }); x.outerHTML = starBtn(c); $('[data-star="' + c.id + '"]').dataset.pop = "1"; return; }
    if ((x = t.closest(".srow"))) return openRow(+x.dataset.row);
    if (t.closest(".chip")) { var n = T.unread[0]; $(".flow").scrollTop = n.offsetTop - 14; return seen(); }
    if ((x = t.closest("[data-do]"))) {
      var k = x.dataset.do;
      if (k === "stop") return finish();
      if (k === "skip") { var it = S.queue.splice(S.at, 1)[0]; S.queue.push([it[0], it[1], true]); S.late[it[0]] = true; page.dataset.how = how; return quiz(); }
      if (k === "drop") { S.queue.splice(S.at, 1); if (S.at >= S.queue.length) { S.at = Math.max(0, S.queue.length - 1); return finish(); } page.dataset.how = how; return quiz(); }
      if (k === "teach") return ask("直接讲这个概念？", "这个概念这次不算通过，会记一条漏洞，剩下的题也不用做了，下次重新出。", "讲给我听", teach);
      if (k === "now") return gradeNow(); if (k === "begin") return begin();
      if (k === "quit") return ask("放弃本组？", "已经交的题照样算数，没答的不记。", "放弃本组", function () { Object.assign(S, fresh(), { started: false }); delete KEEP.quiz; go("today"); });
      if (k === "fix") return openRow(1, true); if (k === "sendfix") return sendFix(); if (k === "nofix") { S.nofix = true; settleRow(1, "none"); sync(); settleHead(); return counts(); } 
      if (k === "again") { Object.assign(S, fresh(), { started: false }); delete KEEP.quiz; page.textContent = ""; mood(null); return go("quiz"); }
      if (k === "unfold") { var on = T.root.classList.toggle("full"); x.setAttribute("aria-expanded", on); $(".act", x).textContent = on ? "收起原题" : "展开原题"; return; }
    }
  });
  function main() { var m = $("#main"); if (!m || m.disabled) return; if (S.phase !== "ask") return next(); if (how === "pointer" && Date.now() - S.shown < 350) return; if (question().type === "fill") return swap(confirm, "sum"); confirm(); }
  document.addEventListener("input", function (e) { if (e.target.matches("textarea")) preview(e.target); });
  document.addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") return $$(".menu").forEach(function (m) { m.remove(); });
    for (var pi = 0; pi < ARC.keys.length; pi++) if (ARC.keys[pi](e)) return;
    var ta = e.target.matches("textarea,input"), cmd = e.metaKey || e.ctrlKey;
    if (e.key === "Enter" && !e.repeat) {
      if (e.target.id === "fix") { e.preventDefault(); return sendFix(); }
      if (S.page === "quiz" && !S.settled) {
        if (e.shiftKey) return;
        if (!ta && e.target.closest("button,a") && !e.target.closest("#main,.opt")) return;
        e.preventDefault(); return main();
      }
    }
    if (e.key === "Enter" && e.repeat && S.page === "quiz") e.preventDefault();
    if (!ta && !cmd && S.page === "quiz" && !S.settled && /^[1-4]$/.test(e.key)) pick(+e.key - 1);
  });
  addEventListener("hashchange", function () { go(location.hash.slice(1) || "today"); });
  addEventListener("resize", function () { moveInk(); sync(); });
  Object.assign(ARC, { S: S, $: $, $$: $$, rich: rich, plainTex: plainTex, icon: icon, btn: btn, row: row, pad: pad, mark: mark, reveal: reveal, later: later, go: go, page: page, app: app, conn: conn, strip: strip, note: note, ask: ask, pop: pop, tick: tick, mood: mood, sbar: sbar, starBtn: starBtn, counts: counts, fresh: fresh, keep: KEEP, settle: settle, turn: turn, G: G, drawAsk: drawAsk, drawSteps: drawSteps, live: live, round: round, said: said, question: question, preview: preview, C: C, how: function (h) { if (h) how = h; return how; }, swap: swap, toggle: toggle, sync: sync, ensure: ensure, play: play, roll: roll, pickHtml: pickHtml, one: one, drill: function () { return T; }, resetDrill: function () { T = null; delete KEEP.drill; } });
  Object.assign(ARC.pages, { quiz: quiz, drill: drill }); ARC.pages.today = ARC.pages.today || today;
  ARC.start = function () { applyLook(); conn("on"); go(location.hash.slice(1) || "today", "key"); root.classList.add("ready"); };
  if (document.fonts) document.fonts.ready.then(moveInk);
})();
