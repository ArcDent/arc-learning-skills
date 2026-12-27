/* 学习工作台核心：安全渲染、骨架、外观、连接状态、今天、问答、结算、对局。 */
(function () {
  "use strict";
  var NET = window.ARCNET, ARC = window.ARC = { pages: {}, clicks: [], keys: [], refresh: {} };
  var root = document.documentElement, app = document.getElementById("app");
  var $ = function (s, n) { return (n || document).querySelector(s); }, $$ = function (s, n) { return [].slice.call((n || document).querySelectorAll(s)); };

  /* 转义、安全 Markdown、公式、图标 */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function tex(s, block, raw) {
    try { return katex.renderToString(s, { displayMode: !!block, throwOnError: true, strict: false }); }
    catch (e) { return esc(raw != null ? raw : s); }
  }
  /* 只认段落、换行、- 列表、1. 列表、**粗体**、行内代码、$…$、$$…$$；图片和链接按文字显示 */
  function mdInline(s) {
    var toks = [];
    var out = String(s == null ? "" : s).replace(/\0/g, "").replace(/(\$\$[\s\S]+?\$\$|\$(?!\$)(?:\\\$|[^$\n])+\$|`[^`\n]+`)/g, function (m) {
      var i = toks.length;
      if (m.slice(0, 2) === "$$") toks.push('<span class="eq">' + tex(m.slice(2, -2), true, m) + "</span>");
      else if (m.charAt(0) === "$") toks.push(tex(m.slice(1, -1), false, m));
      else toks.push("<code>" + esc(m.slice(1, -1)) + "</code>");
      return "\0T" + i + "\0";
    });
    out = esc(out).replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
    return out.replace(/\0T(\d+)\0/g, function (_, i) { return toks[+i]; });
  }
  function md(s, forceBlocks) {
    var src = String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/\0/g, "").trim();
    if (!src) return "";
    var eqs = [], safe = src.replace(/\$\$[\s\S]+?\$\$/g, function (m) { var i = eqs.length; eqs.push(m); return "\0B" + i + "\0"; });
    var restore = function (t) { return t.replace(/\0B(\d+)\0/g, function (_, i) { return eqs[+i]; }); };
    var lines = safe.split("\n"), blocks = [], cur = null, flush = function () { if (cur) { blocks.push(cur); cur = null; } };
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i], m;
      if (!ln.trim()) { flush(); continue; }
      if ((m = ln.match(/^\s*-\s+(.*)$/))) { if (!cur || cur.t !== "ul") { flush(); cur = { t: "ul", v: [] }; } cur.v.push(restore(m[1])); }
      else if ((m = ln.match(/^\s*\d+\.\s+(.*)$/))) { if (!cur || cur.t !== "ol") { flush(); cur = { t: "ol", v: [] }; } cur.v.push(restore(m[1])); }
      else { if (!cur || cur.t !== "p") { flush(); cur = { t: "p", v: [] }; } cur.v.push(restore(ln)); }
    }
    flush();
    if (!forceBlocks && blocks.length === 1 && blocks[0].t === "p") return mdInline(blocks[0].v.join("\n"));
    return blocks.map(function (b) {
      if (b.t === "p") return '<div class="mdp">' + mdInline(b.v.join("\n")) + "</div>";
      return "<" + b.t + ' class="' + (b.t === "ul" ? "mdl" : "mdo") + '">' + b.v.map(function (x) { return "<li>" + mdInline(x) + "</li>"; }).join("") + "</" + b.t + ">";
    }).join("");
  }
  /* 学生直接写 (n+1/2)hbar/(m omega) 这种，排成公式给他核对 */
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
    if (/\$/.test(t)) return mdInline(t); if (t.length > 200 || /[\u4e00-\u9fff]/.test(t)) return esc(t);
    return tex(/\\/.test(t) ? t : toTex(t).replace(/\(/g, "\\left(").replace(/\)/g, "\\right)"), false, t);
  }
  /* 没有公式可排，或者排不出来，就不把原文再显示一遍 */
  function texPreview(s) {
    var t = String(s == null ? "" : s).trim(), h = plainTex(t);
    return h === esc(t) || (!/[$\\^_]/.test(t) && toTex(t) === t) ? "" : h;
  }
  function wrongAt(s) { var st = []; for (var i = 0; i < s.length; i++) { if (s[i] === "(") st.push(i); if (s[i] === ")" && st.pop() == null) return i + 1; } return st.length ? st.pop() + 1 : 0; }
  function shortDate(d) { var st = NET.state(), yr = st && st.now ? String(st.now).slice(0, 4) : ""; return d && yr && d.slice(0, 5) === yr + "-" ? d.slice(5) : (d || ""); }
  function dayDiff(dStr) { var st = NET.state(); if (!dStr || !st || !st.now) return 99; return Math.round((new Date(dStr + "T00:00:00Z") - new Date(String(st.now).slice(0, 10) + "T00:00:00Z")) / 86400000); }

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
  var PEN = '<svg class="pen" viewBox="0 0 44 40" aria-hidden="true"><path pathLength="1" d="M31 5C20 1 6 6 4 18c-2 12 10 19 21 17 11-1 17-10 15-19C38 6 27 2 16 6"/></svg>';
  var STATUS_LIST = [["mastered", "已掌握"], ["pending", "待复验"], ["misconceived", "有误解"], ["untested", "未测"]];
  var TYPE_NAME = { choice: "选择", fill: "填空", essay: "简答" };
  function markHtml(st, text, h) {
    var icn = st === "ok" ? "check" : st === "bad" ? "cross" : "pending";
    return '<p class="mark ' + st + '"' + (h ? ' data-how="' + h + '"' : "") + ">" + icon(icn) + text + "</p>";
  }
  function clientInfo() {
    if (NET.isExport) return { id: "export", label: "助手", prefix: "/", mode: "auto" };
    var st = NET.state();
    return (st && st.client) || { id: "claude", label: "Claude", prefix: "/", mode: "auto" };
  }
  function clientLabel() { return clientInfo().label || "助手"; }
  function clientFullLabel() { return clientInfo().id === "agy" ? "AGY（Antigravity）" : clientLabel(); }
  function isManual() { return !NET.isExport && (C.mode === "manual" || clientInfo().mode === "manual"); }
  function isQueued(flag) { return isManual() && !!flag; }
  function sayContinue() { return "回 " + clientLabel() + " 说一声「继续」"; }
  function skillCmd(name, arg) { return (clientInfo().prefix || "/") + name + (arg ? " " + arg : ""); }

  /* 全局界面状态与骨架 */
  var S = { page: "today", pick: 3, shown: 0 }, T = null;
  var Q = { quizId: "", key: "", phase: "ask", sel: -1, keptDraft: "", wantStart: false, busy: false, midDone: 0 };
  var SO = { quizId: "", fixIds: [] };
  var how = "pointer", composing = false, pointerDown = false, pendingChip = false, customStrip = null, lastCopyText = "";

  addEventListener("pointerdown", function () { how = "pointer"; pointerDown = true; }, true);
  addEventListener("pointerup", function () { pointerDown = false; if (pendingChip) { pendingChip = false; chip(); } }, true);
  addEventListener("pointercancel", function () { pointerDown = false; if (pendingChip) { pendingChip = false; chip(); } }, true);
  addEventListener("keydown", function () { how = "key"; }, true);
  addEventListener("compositionstart", function () { composing = true; });
  addEventListener("compositionend", function () { composing = false; });

  var TABS = NET.isExport
    ? [["today", "今天"], ["drill", "对局"], ["gaps", "漏洞"], ["concepts", "概念"]]
    : [["today", "今天"], ["quiz", "问答"], ["drill", "对局"], ["practice", "练习"], ["gaps", "漏洞"], ["concepts", "概念"]];
  function btn(cls, act, info, attr) { return '<button type="button" class="btn ' + cls + '" ' + (attr || "") + '><span class="act">' + act + "</span>" + (info ? '<span class="info">' + info + "</span>" : "") + "</button>"; }
  app.innerHTML = '<header class="top"><div class="topicbox"><button class="topic" type="button" aria-expanded="false"><span></span>' + icon("down") + '</button></div><nav class="tabs" aria-label="页面"><i class="ink"></i>' +
    TABS.map(function (t) { return '<a class="tab" href="#' + t[0] + '" data-tab="' + t[0] + '"><span>' + t[1] + '</span><b class="n" hidden></b></a>'; }).join("") +
    '</nav><div class="connbox">' + (NET.isExport ? '<span class="ro">只读，导出于 ' + esc(NET.generated) + "</span>" : '<button class="conn" type="button" aria-expanded="false"></button>') +
    '</div><div class="lookbox"><button class="look" type="button" aria-label="外观" aria-expanded="false">' + icon("mode") + "</button></div></header>" +
    '<div class="strip" hidden></div><div class="page" id="page"></div><i class="sweep"></i>';
  var page = $("#page");

  function counts() {
    var st = NET.state(), tb = (!NET.isExport && st && st.tabs) || {};
    $$(".tab").forEach(function (t) { var b = $(".n", t), v = tb[t.dataset.tab] || 0; b.textContent = v || ""; b.hidden = !v; });
    moveInk();
  }
  function updateTopicLabel() { var st = NET.state(), sp = $(".topic span"); if (sp) sp.textContent = (st && st.topic) || NET.topic() || "学习工作台"; }
  function moveInk() {
    var t = $(".tab[aria-current]"); if (!t) return;
    var k = $(".ink"); k.style.setProperty("--x", t.offsetLeft + "px"); k.style.setProperty("--y", t.offsetTop + "px"); k.style.setProperty("--w", t.offsetWidth + "px"); k.style.setProperty("--h", t.offsetHeight + "px");
  }

  /* 过场、打断、展开与切页 */
  var calm = matchMedia("(prefers-reduced-motion: reduce)"), run = null, changing = false, cut = false;
  function swap(f, kind, h) {
    if (changing) return;
    if ((h || how) !== "pointer" || !document.startViewTransition || calm.matches || document.hidden || !root.classList.contains("ready")) return f();
    if (look.style === "book" && (kind === "q" || kind === "sum")) return f();
    changing = true; root.dataset.vt = kind;
    var v = run = document.startViewTransition(function () { changing = false; f(); }), no = function () {};
    v.ready.catch(no); v.updateCallbackDone.catch(no); v.finished.catch(no).then(function () { if (run === v) delete root.dataset.vt; });
  }
  /* 过场期间按下就立刻结束过场，把这次点击交给真正点到的控件 */
  addEventListener("pointerdown", function () { cut = !!(run && root.dataset.vt); if (cut) run.skipTransition(); }, true);
  document.addEventListener("click", function (e) {
    if (!cut) return; cut = false; if (e.target !== app && e.target !== root && e.target !== page) return;
    var n = document.elementFromPoint(e.clientX, e.clientY), f = n && n.closest("input, textarea, select");
    if (!n || n === app || n === page || !app.contains(n)) return;
    e.stopImmediatePropagation();
    if (f) f.focus(); else n.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: e.clientX, clientY: e.clientY }));
  }, true);

  function one() { return getComputedStyle(page).getPropertyValue("--one").trim(); }
  function shut(it) { it.removeAttribute("data-open"); var r = $(".srow", it); if (r) r.setAttribute("aria-expanded", "false"); }
  function toggle(b, keep) {
    var it = b.closest(".item"), m = one();
    if (it.hasAttribute("data-open")) { if (!keep && m !== "fixed") shut(it); return false; }
    if (m) $$(".item[data-open]", page).forEach(shut);
    it.setAttribute("data-open", ""); b.setAttribute("aria-expanded", "true"); return true;
  }
  function openAny(b, h) { if (b.dataset.row) openRow(b.dataset.row, false, h); else ARC.openItem(b, h); }
  function sync(first) {
    var m = one(), on = $$(".item[data-open]", page); if (!m) return;
    if (m === "fixed") on.slice(1).forEach(shut);
    if (!on.length && (first || m === "fixed")) { var b = $(".srow[data-first]", page) || $(".item > .srow, .item .cbtn", page); if (b) openAny(b, "none"); }
  }
  function play(n, h) { if (!n) return; n.dataset.how = ""; void n.offsetWidth; n.dataset.how = h || how; }
  function roll() {
    if (look.style !== "lab" || page.dataset.how !== "pointer" || calm.matches) return;
    $$(".stat .num", page).forEach(function (b) {
      var v = +b.textContent; if (isNaN(v)) return;
      var n = 0, k = setInterval(function () { b.textContent = ++n >= 6 ? v : Math.round(v * n / 6); if (n >= 6) clearInterval(k); }, 45);
      b.textContent = 0;
    });
  }

  var KEEP = {};
  function validPage(p) { return TABS.some(function (t) { return t[0] === p; }) ? p : "today"; }
  function go(p, h) {
    h = h || how; p = validPage(p);
    var at = function (x) { return TABS.findIndex(function (t) { return t[0] === x; }); };
    root.dataset.dir = at(p) < at(S.page) ? "back" : "fwd";
    if (page.firstChild) swap(function () { show(p, h); }, "page", h); else show(p, h);
  }
  function show(p, h) {
    if (S.page !== p && S.page === "drill" && T && T.root && T.root.isConnected && page.firstChild) {
      KEEP.drill = { id: T.id, nodes: [].slice.call(page.childNodes), top: ($(".flow") || page).scrollTop };
    }
    var k = p === "drill" ? KEEP.drill : null, st = NET.state();
    if (k && (!st || !st.drill || st.drill.id !== k.id || st.drill.st === "passed" || st.drill.st === "surrendered")) k = null;
    if (p === "drill") delete KEEP.drill;
    S.page = p; app.dataset.page = p; app.dataset.how = h; app.dataset.mood = "";
    $$(".tab").forEach(function (t) { if (t.dataset.tab === p) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
    page.className = "page p-" + p; page.dataset.how = h;
    if (k) {
      page.replaceChildren.apply(page, k.nodes); page.dataset.phase = page.dataset.kind = ""; page.dataset.how = "none";
      var fl = $(".flow"); if (fl) fl.scrollTop = k.top; seen(); live();
    } else { page.dataset.phase = page.dataset.kind = ""; (ARC.pages[p] || ARC.pages.today)(); page.scrollTop = 0; }
    var nt = $('[data-tab="' + p + '"]'); if (nt) delete nt.dataset.new;
    document.title = "学习工作台"; syncStrip(); counts(); moveInk(); play($(".ink"), h); sync(true); roll();
  }

  /* 今天 */
  function statusRows(st) { var d = (st && st.status) || {}; return STATUS_LIST.map(function (s) { return [s[0], s[1], d[s[0]] || 0]; }); }
  function sbar(st) {
    var rows = statusRows(st || NET.state());
    return '<div class="sbar" role="img" aria-label="' + rows.map(function (s) { return s[1] + s[2]; }).join("，") + '">' +
      rows.map(function (s, i) { return s[2] ? '<i class="f-' + s[0] + '" style="flex-grow:' + s[2] + ";--i:" + i + '" title="' + s[1] + " " + s[2] + '"></i>' : ""; }).join("") + "</div>";
  }
  function pickHtml() {
    return '<div class="pick num3" role="group" aria-label="做几个">' + [3, 5, 8].map(function (k) {
      return '<button type="button" data-pick="' + k + '" aria-pressed="' + (k === S.pick) + '"><b class="num2">' + k + "</b> 个</button>";
    }).join("") + "</div>";
  }
  function drillBtn(st) {
    if (!st || !st.drill || NET.isExport) return "";
    var d = st.drill, cur = (d.steps || []).find(function (x) { return x.st === "now"; });
    var txt = d.st === "passed" ? "看对局，已通关" : d.st === "surrendered" ? "看对局，已结束" : cur && cur.name ? "看对局，" + cur.name : "看对局";
    return btn("s", esc(txt), "", 'data-go="drill"');
  }
  function errBoxes(st) {
    return ((st && st.errors) || []).map(function (e) {
      var w = "<code>" + esc(e.file || "") + "</code>" + (e.line ? " 第 " + esc(e.line) + " 行" : "");
      return '<section class="errbox">' + icon("misconceived") + "<p>" + w + (w ? "：" : "") + mdInline(e.text || "") + "</p></section>";
    }).join("");
  }
  function emptySteps() {
    return NET.isExport ? "" : '<section class="steps3"><h2>三步就能开始</h2><ol><li><b>把材料放进来</b><p>讲义、作业、往年试卷都行，放在课题文件夹里。</p></li><li><b>转成文字</b>' +
      ARC.command(skillCmd("arc-materials")) + "</li><li><b>提炼概念</b>" + ARC.command(skillCmd("arc-distill")) + "</li></ol></section>";
  }
  function dueSummary(t) {
    var p = []; if (t.due) p.push("到期复验 " + t.due + " 个"); if (t.bad) p.push("有误解 " + t.bad + " 个"); if (t.fresh) p.push("没测过 " + t.fresh + " 个");
    return p.length ? p.join("，") + "。" : "";
  }
  function today() {
    var st = NET.state();
    if (!st) { page.innerHTML = '<section class="hero"><p class="say">正在读学习记录</p><div class="acts"><span class="hold"></span></div><p class="fine due"></p></section><div class="under"></div>'; return; }
    var rows = statusRows(st), total = rows.reduce(function (a, b) { return a + b[2]; }, 0);
    var t = st.today || { main: total ? "start" : "empty", n: 0, at: 1, due: 0, bad: 0, fresh: 0 }, m = t.main, dBtn = drillBtn(st);
    var say = "", acts = "", due = "";

    if (NET.isExport) { say = total ? total + " 个概念，掌握了 " + (st.status ? st.status.mastered : 0) + " 个" : "这门课还没有概念"; due = dueSummary(t); }
    else if (m === "fix") { say = "有 " + t.n + " 题批好了，要订正"; acts = btn("p big", "订正 " + t.n + " 题", "", 'data-go="quiz"') + dBtn; due = "订正过了，这个概念就记成待复验。"; }
    else if (m === "resume") { say = "上次停在第 " + (t.at || 1) + " 个概念"; acts = btn("p big", "继续问答", "剩 " + t.n + " 题", 'data-go="quiz"') + dBtn + btn("t", "放弃本组", "", 'data-do="quit"'); due = t.due ? "另有 " + t.due + " 个到期复验，放进下一组。" : ""; }
    else if (m === "grading") {
      var gq = isQueued(st.quiz && st.quiz.grading && st.quiz.grading.queued);
      say = gq ? "这组交了，等 " + esc(clientLabel()) + " 批改" : "本组正在批改";
      acts = btn("p big", "查看进度", "", 'data-go="quiz"') + dBtn + btn("s", "看概念", "", 'data-go="concepts"');
      due = gq ? esc(sayContinue()) + "就开始批改，批完会在页签上提醒。" : "批完会在页签上提醒，可以先去做别的。";
    } else if (m === "making") {
      var mq = isQueued(st.quiz && st.quiz.queued);
      say = mq ? "已提交，等 " + esc(clientLabel()) + " 出题" : "正在出题";
      acts = btn("p big", "查看进度", "", 'data-go="quiz"') + dBtn + btn("s", "看概念", "", 'data-go="concepts"');
      due = mq ? esc(sayContinue()) + "就开始出题，出好了会在页签上提醒。" : st.quiz && st.quiz.since ? '<span class="tick" data-since="' + esc(st.quiz.since) + '">整组检查过再开始，已等 1 秒</span>' : "出好了会在页签上提醒，可以先去做别的。";
    } else if (m === "first") { say = total + " 个概念都没测过，先做 " + S.pick + " 个"; acts = btn("p big", "开始今天的概念问答", "", 'data-do="startquiz"') + pickHtml() + dBtn; due = "先挑不依赖别的概念的。"; }
    else if (m === "rest") {
      say = "今天的做完了"; acts = btn("s", "再来一组", "", 'data-go="quiz"') + dBtn;
      due = t.next && t.next.n ? "下次复验是" + (dayDiff(t.next.date) === 1 ? "明天" : esc(shortDate(t.next.date))) + "，" + t.next.n + " 个概念。" : "概念都掌握了，可以去练习或开对局。";
    } else if (m === "empty") { say = "这门课还没有概念"; }
    else { say = "今天先做 " + S.pick + " 个概念"; acts = btn("p big", "开始今天的概念问答", "", 'data-do="startquiz"') + pickHtml() + dBtn; due = dueSummary(t); }

    var under = errBoxes(st);
    if (m === "empty") under += emptySteps();
    else if (m !== "first" || NET.isExport) {
      under += '<section class="prog"><h2>进度</h2>' + sbar(st) + '<ul class="stats">' + rows.map(function (s) {
        return '<li><a href="#concepts" class="stat" data-to="' + s[0] + '"><span class="c-' + s[0] + '">' + icon(s[0]) + '</span><span class="nm">' + s[1] + '</span><i class="lead"></i><b class="num">' + s[2] + "</b></a></li>";
      }).join("") + "</ul></section>";
      var og = ARC.openGaps ? ARC.openGaps(st).slice(0, 3) : [];
      if (og.length) under += '<section class="gapbox"><h2>还没补的漏洞</h2><ul class="rows">' + og.map(function (g) { return ARC.gapRow(g, true); }).join("") + "</ul></section>";
      var actsList = (st.activity || []).slice(0, 5);
      if (actsList.length) under += '<section class="recent"><h2>最近活动</h2><ul class="rows">' + actsList.map(function (a, i) {
        return '<li data-act-i="' + i + '"><span class="k">' + esc(shortDate(a.date)) + '</span><span class="kind">' + esc(a.kind) + '</span><span class="x">' + mdInline(a.text) + '</span><i class="lead"></i><span class="r">' + esc(a.tail) + "</span></li>";
      }).join("") + "</ul></section>";
      var und = st.undistilled || [];
      if (und.length) under += '<section class="undone"><h2>还没提炼的材料</h2><p>' + und.map(esc).join("、") + "，共 " + und.length + " 份。" + (NET.isExport ? "" : "回 " + esc(clientLabel()) + " 运行：") + "</p>" + (NET.isExport ? "" : ARC.command(skillCmd("arc-distill"))) + "</section>";
    }
    page.innerHTML = '<section class="hero"><p class="say">' + say + '</p><div class="acts">' + acts + '</div>' + (due ? '<p class="fine due">' + due + "</p>" : "") + '</section><div class="under">' + under + "</div>";
    tick();
  }
  ARC.refresh.today = function () { var top = page.scrollTop; page.dataset.how = "none"; today(); page.scrollTop = top; };

  /* 问答 */
  function findItem(qz, key) {
    if (!qz || !key) return null;
    for (var i = 0; i < (qz.concepts || []).length; i++) {
      var c = qz.concepts[i];
      for (var j = 0; j < (c.items || []).length; j++) if (c.items[j].key === key) return { c: c, ci: i, q: c.items[j], qi: j };
    }
    return null;
  }
  function findConcept(qz, cid) {
    if (!qz || !cid) return null;
    for (var i = 0; i < (qz.concepts || []).length; i++) if (qz.concepts[i].id === cid) return { c: qz.concepts[i], ci: i };
    return null;
  }
  function cPart(c) {
    if (c.taught || c.result || !(c.items && c.items.length)) return 1;
    return c.items.filter(function (x) { return x.st !== "todo"; }).length / c.items.length;
  }
  function qNeedle(qz) { var cs = qz.concepts || []; return cs.length ? cs.reduce(function (a, c) { return a + cPart(c); }, 0) / cs.length : 0; }
  function segs(qz, curCi) {
    var cs = qz.concepts || [], many = cs.length > 5;
    return '<div class="segs" role="img" aria-label="第 ' + (curCi + 1) + " 个概念，共 " + cs.length + ' 个">' + cs.map(function (c, i) {
      var skip = (c.items || []).some(function (x) { return x.later && x.st === "todo"; });
      return '<i class="' + (i === curCi ? "on" : "") + (skip ? " skip" : "") + '" style="--p:' + cPart(c) + '">' + (many ? "" : "<em>" + esc(c.id) + "</em>") + "</i>";
    }).join("") + '<u class="needle" style="--at:' + qNeedle(qz) + '"></u></div>';
  }
  function row(by, who, html) { return '<div class="row" data-by="' + by + '"><div class="who">' + who + '</div><div class="txt">' + html + "</div></div>"; }
  function savedHtml(tp, qid, key) {
    var un = NET.hasUnsynced(tp, qid, key);
    return '<span class="saved' + (un ? " un" : "") + '" data-dk="' + esc(key) + '">' + (un ? icon("pending") + "未同步，字在这个浏览器里" : "已存") + "</span>";
  }
  function updateSaved() {
    var st = NET.state(), tp = NET.topic(), qid = st && st.quiz ? st.quiz.id : "";
    $$(".saved[data-dk]").forEach(function (x) {
      var un = NET.hasUnsynced(tp, qid, x.dataset.dk);
      x.classList.toggle("un", un); x.innerHTML = un ? icon("pending") + "未同步，字在这个浏览器里" : "已存";
    });
  }
  function pad(id, rows, draft, ph, tip, dk) {
    var st = NET.state(), tp = NET.topic(), qid = st && st.quiz ? st.quiz.id : "";
    return '<div class="field"><textarea id="' + esc(id) + '" name="' + esc(id) + '" data-dk="' + esc(dk || id) + '" rows="' + rows + '" aria-label="回答" placeholder="' + esc(ph || "") + '">' + esc(draft || "") +
      '</textarea><div class="prow">' + (tip != null ? '<p class="fine tip">' + tip + "</p>" : '<div class="pre" aria-live="off">' + texPreview(draft || "") + "</div>") + savedHtml(tp, qid, dk || id) + "</div></div>";
  }
  function waitBox(qz) {
    if (qz.grading) {
      if (isQueued(qz.grading.queued)) return '<span class="fine wait mark">' + icon("pending") + "<span>待批 " + (qz.grading.n || 1) + " 题，" + esc(sayContinue()) + "</span></span>";
      return '<span class="fine wait mark">' + icon("pending") + '<span class="tick" data-since="' + esc(qz.grading.since) + '">正在批 ' + (qz.grading.n || 1) + " 题，已等 1 秒</span></span>";
    }
    if (qz.waiting > 0) return '<span class="fine wait">待批 ' + qz.waiting + " 题</span>" + btn("t sm now", "现在就批", "", 'data-do="now"');
    return '<span class="fine wait">' + (Q.midDone > 0 ? "批好 " + Q.midDone + " 题，做完一起看" : "") + "</span>";
  }
  function patchMeta(qz, curCi) {
    var m = $(".p-quiz .meta"); if (!m) return;
    var s = $(".segs", m), l2 = $(".left2", m), w = $(".wait", m), nb = $(".now", m);
    if (s) s.outerHTML = segs(qz, curCi);
    if (l2) l2.textContent = "第 " + (curCi + 1) + " 个概念，共 " + (qz.concepts || []).length + " 个";
    if (nb) nb.remove(); if (w) w.outerHTML = waitBox(qz); tick();
  }
  function mood(ok, from) {
    if (from) { var r = from.getBoundingClientRect(); app.style.setProperty("--rx", r.left + r.width / 2 + "px"); app.style.setProperty("--ry", r.top + r.height / 2 + "px"); }
    app.dataset.mood = ok === true ? "ok" : ok === false ? "bad" : "";
  }
  function starBtn(c) { return '<button class="star" type="button" aria-pressed="' + (!!c.star) + '" data-star="' + esc(c.id) + '">' + icon("star", c.star ? "solid" : "") + "<span>" + (c.star ? "重点" : "标为重点") + "</span></button>"; }
  function sumRows(c) {
    var h = "", sm = c.sum || {};
    (c.items || []).forEach(function (q) {
      if (q.st !== "ok" && q.st !== "bad") return;
      var ok = q.st === "ok", stem = '<div class="cmp"><div class="cq">' + md(q.stem) + "</div>";
      if (q.type === "choice" && q.options && q.right != null) {
        h += row("cmp", "选择题", stem + (ok ? "" : '<span class="mark bad">' + icon("cross") + "你选的</span><span>" + mdInline(q.options[q.answer]) + "</span>") + '<span class="mark ok">' + icon("check") + (ok ? "答对了" : "正确的") + "</span><span>" + mdInline(q.options[q.right]) + "</span></div>");
      } else if (q.type === "fill" && q.answer != null) {
        h += row("cmp", "填空题", stem + '<span class="mark ' + (ok ? "ok" : "bad") + '">' + icon(ok ? "check" : "cross") + (ok ? "答对了" : "你答的") + "</span><span>" + plainTex(q.answer) + "</span>" + (!ok && q.show ? '<span class="mark ok">' + icon("check") + "参考</span><span>" + mdInline(q.show) + "</span>" : "") + "</div>");
      } else if (q.type === "essay" && q.answer != null) {
        h += row("cmp", "简答题", stem + '<span class="mark ' + (ok ? "ok" : "bad") + '">' + icon(ok ? "check" : "cross") + (ok ? "答对了" : "有漏点") + "</span><span>" + md(q.answer) + "</span></div>");
      }
    });
    if (sm.lead || sm.why) h += row("claude", esc(clientLabel()), (sm.lead ? '<p class="verdict">' + mdInline(sm.lead) + "</p>" : "") + (sm.why ? '<div class="why">' + md(sm.why) + "</div>" : ""));
    if (sm.def || (sm.points && sm.points.length) || sm.src) {
      h += row("src", "原文", (sm.def ? '<div class="def">' + md(sm.def) + "</div>" : "") + (sm.points && sm.points.length ? '<ul class="pts">' + sm.points.map(function (p) { return "<li>" + mdInline(p) + "</li>"; }).join("") + "</ul>" : "") + (sm.src ? '<p class="fine">' + esc(sm.src) + "</p>" : ""));
    }
    return h;
  }
  function conceptDone(c) { return !!(c && c.name != null && c.sum && (c.taught || (c.items || []).every(function (x) { return x.st === "ok" || x.st === "bad"; }))); }
  function startCard() {
    var st = NET.state(), t = (st && st.today) || { due: 0, bad: 0, fresh: 0 };
    if (st && st.today && st.today.main === "empty") { page.className = "page p-today"; page.innerHTML = '<section class="hero"><p class="say">这门课还没有概念</p><div class="acts"></div></section><div class="under">' + emptySteps() + "</div>"; return; }
    page.className = "page p-start"; var n = S.pick || 3;
    page.innerHTML = '<section class="hero"><p class="say">今天先做 <b class="bign">' + n + '</b> 个概念</p><ul class="mix">' +
      [["pending", "到期复验", t.due || 0], ["misconceived", "有误解", t.bad || 0], ["untested", "没测过", t.fresh || 0]].map(function (m) {
        return '<li><span class="c-' + m[0] + '">' + icon(m[0]) + '</span><span class="nm">' + m[1] + '</span><i class="lead"></i><b class="num">' + m[2] + "</b></li>";
      }).join("") + '</ul></section><div class="under"><p class="fine due">先做到期的，再做有误解的。</p>' + pickHtml() + '<div class="acts">' + btn("p big", "开始", "约 " + n * 2 + " 分钟", 'data-do="begin"') + "</div></div>";
  }
  function makingQuiz(qz) {
    page.className = "page p-start";
    var qd = isQueued(qz.queued);
    page.innerHTML = '<section class="hero"><p class="say">' + (qd ? "已提交，等 " + esc(clientLabel()) + " 出题" : "正在出题") + '</p><p class="mark wait">' + icon("pending") +
      (qd ? "<span>" + esc(sayContinue()) + "就开始出题</span>" : '<span class="tick" data-since="' + esc(qz.since || "") + '">整组检查过再开始，已等 1 秒</span>') +
      '</p><p class="fine due">可以先去做别的，出好了会在页签上提醒。</p></section>';
    tick();
  }
  function nextLabel(qz, curCi) {
    var ord = qz.order || []; if (qz.st !== "ask" || !ord.length) return "看结果";
    var nxt = findItem(qz, ord[0]); return nxt && nxt.ci === curCi ? "下一题" : "下一个概念";
  }
  function mainBtn() {
    var m = $("#main"), st = NET.state(), qz = st && st.quiz; if (!m || !qz) return;
    var a = $(".act", m);
    if (NET.uncertain() && NET.uncertain().kind === "answer") { a.textContent = "正在核对有没有交上"; m.disabled = true; $(".info", m).textContent = ""; return; }
    if (Q.busy) { a.textContent = "正在提交"; m.disabled = true; return; }
    if (Q.phase === "ask") {
      var hit = findItem(qz, Q.key); if (!hit) return;
      a.textContent = hit.q.type === "choice" ? "确认答案" : hit.q.type === "fill" ? "提交" : "提交并继续";
      var ta = $("#ans"); m.disabled = hit.q.type === "choice" ? Q.sel < 0 : !(ta && ta.value.trim());
    } else {
      var curCi = Q.key.indexOf("teach:") === 0 ? (findConcept(qz, Q.key.slice(6)) || { ci: 0 }).ci : (findItem(qz, Q.key) || { ci: 0 }).ci;
      a.textContent = nextLabel(qz, curCi); m.disabled = false;
    }
    $(".info", m).textContent = "回车";
  }
  function renderChoiceJudged(q, h) {
    var ok = q.st === "ok", sel = q.answer, right = q.right;
    $$(".opt").forEach(function (o, i) {
      o.disabled = true; o.setAttribute("aria-checked", i === sel);
      var r = $(".ring", o), t = $(".tag", o), k = $(".kv", o);
      if (i === sel) { o.dataset.v = ok ? "ok" : "bad"; r.innerHTML = k.innerHTML = icon(ok ? "check" : "cross"); t.textContent = ok ? "答对" : "答错"; }
      else if (i === right) { o.dataset.v = "right"; t.textContent = "正确答案"; } else o.dataset.v = "rest";
    });
    page.dataset.act = h || how; mood(ok, $('.opt[data-i="' + sel + '"]'));
  }
  function renderAnswerWork(q, h, kept) {
    var work = $(".work"); if (!work) return;
    var remote = q.via === "photo" || q.via === "chat", ms = q.st === "ok" ? "ok" : q.st === "bad" ? "bad" : "wait";
    var mText = q.st === "ok" ? "对" : q.st === "bad" ? "不对" : (remote || q.type === "essay") ? "已收下，做完这组一起批" : "已收下，等 " + esc(clientLabel()) + " 看是不是等价写法";
    var head = q.via === "photo" ? '<p class="fine ph">' + icon("image") + "在对话里发了照片，认出来是</p>" : q.via === "chat" ? '<p class="fine ph">' + icon("chat") + "在对话里回答了</p>" : "";
    var valHtml = !remote && q.type === "fill" ? plainTex(q.answer) : md(q.answer);
    work.innerHTML = row("me", "我答", head + '<div class="a">' + valHtml + "</div>" + markHtml(ms, mText, remote ? "" : (h || how))) +
      (remote && kept ? '<p class="fine kept">你在这里写的没有交，留着：' + esc(kept) + "</p>" : "");
    if (remote) mark($(".work .row"), "remote"); else if (q.st === "ok") mood(true, $(".work .mark"));
  }
  function renderSummary(c, h) {
    var af = $(".after"); if (!af) return;
    page.dataset.phase = "sum"; Q.phase = "sum";
    af.innerHTML = '<section class="sum" data-how="' + (h || how) + '"><h2 class="cname"><span>' + mdInline(c.name) + "</span>" + starBtn(c) + "</h2>" + sumRows(c) + "</section>";
    var b = $(".cname"); if (b && $(".foot") && b.getBoundingClientRect().bottom > $(".foot").getBoundingClientRect().top - 60) reveal(b, .4);
  }
  function quizShell(qz, ci, c, qtype, stem, workHtml, footLeft) {
    page.innerHTML = '<div class="meta">' + segs(qz, ci) + '<span class="fine left2">第 ' + (ci + 1) + " 个概念，共 " + qz.concepts.length + " 个</span>" + waitBox(qz) + btn("s sm", "停止并交卷", "", 'data-do="stop"') + "</div>" +
      '<div class="body"><section class="stage"><i class="fx"></i><p class="qhead"><span class="qid">' + esc(c.id) + '</span><span class="qtype">' + qtype + "</span></p>" + row("q", "题目", '<div class="q">' + md(stem) + "</div>") + "</section>" +
      '<section class="desk"><i class="fx"></i><div class="work">' + workHtml + '</div><div class="after"></div></section></div>' +
      '<footer class="foot"><div class="l">' + footLeft + '</div><button type="button" class="btn p" id="main"><span class="act"></span><span class="info">回车</span></button></footer>';
  }
  function quiz() {
    var st = NET.state(); if (!st) return today();
    var qz = st.quiz;
    if (!qz || (Q.wantStart && qz.st === "done")) return startCard();
    if (qz.st === "making") return makingQuiz(qz);
    if (qz.id !== Q.quizId) Q = { quizId: qz.id, key: "", phase: "ask", sel: -1, keptDraft: "", wantStart: false, busy: false, midDone: 0 };
    if ((qz.st === "settle" || qz.st === "done") && Q.phase === "ask") return settle();
    if (!Q.key) { if (qz.order && qz.order.length) { Q.key = qz.order[0]; Q.phase = "ask"; } else return settle(); }

    if (Q.key.indexOf("teach:") === 0) {
      var tc = findConcept(qz, Q.key.slice(6)); if (!tc) return settle();
      var fq = (tc.c.items && tc.c.items[0]) || { type: "choice", stem: "" };
      page.className = "page p-quiz"; page.dataset.kind = "teach"; page.dataset.phase = "sum";
      quizShell(qz, tc.ci, tc.c, esc(TYPE_NAME[fq.type] || "") + "题", fq.stem, '<p class="fine note">这个概念这次不算通过，记了一条漏洞，下次重新出。</p>', '<span class="fine">下次重新出</span>');
      if (tc.c.name != null && tc.c.sum) renderSummary(tc.c, "pointer");
      mainBtn(); tick(); return;
    }
    var hit = findItem(qz, Q.key);
    if (!hit) { if (qz.order && qz.order.length) { Q.key = qz.order[0]; Q.phase = "ask"; hit = findItem(qz, Q.key); } else return settle(); }
    var c = hit.c, q = hit.q, tp = NET.topic(), modeTag = c.mode && c.mode !== "新题" ? " · " + esc(c.mode) : "";
    var draft = NET.getDraft(tp, qz.id, q.key, qz.drafts && qz.drafts[q.key]);
    var workHtml = q.type === "choice"
      ? '<div class="opts" role="radiogroup" aria-label="选项">' + (q.options || []).map(function (o, i) {
          return '<button class="opt" type="button" role="radio" aria-checked="false" data-i="' + i + '" style="--i:' + i + '"><span class="k"><span class="kn">' + (i + 1) + '</span><span class="kv"></span>' + PEN + '</span><span class="o">' + mdInline(o) + '</span><span class="tag"></span><span class="ring"></span></button>';
        }).join("") + "</div>"
      : q.type === "fill" ? pad("ans", 1, draft, q.hint || "", null, q.key)
      : pad("ans", 3, draft, "用一两句话说清楚，不用写公式", "想拍照的话，在 " + esc(clientLabel()) + " 对话里发照片，写上 " + esc(c.id) + "。", q.key);

    page.className = "page p-quiz"; app.dataset.mood = ""; page.dataset.kind = q.type; page.dataset.phase = Q.phase;
    quizShell(qz, hit.ci, c, esc(TYPE_NAME[q.type] || "") + (modeTag || "题"), q.stem, workHtml, (q.later ? btn("t", "下次再做", "", 'data-do="drop"') : btn("t", "跳过", "", 'data-do="skip"')) + btn("t", "直接讲给我听", "", 'data-do="teach"'));
    Q.sel = -1; S.shown = Date.now();
    if (q.st !== "todo") {
      Q.phase = "judged"; page.dataset.phase = "judged";
      if (q.type === "choice") renderChoiceJudged(q, "none"); else renderAnswerWork(q, "none", Q.keptDraft);
      $(".foot .l").innerHTML = '<span class="fine">' + (q.via === "photo" || q.via === "chat" ? "这题在对话里答过了" : q.st === "ok" ? "这题过了" : q.st === "bad" ? "不对，做完这组一起订正" : "先接着做，批好了会告诉你") + "</span>";
      if (conceptDone(c)) renderSummary(c, "none");
    } else { var a = $("#ans"); if (a) { grow(a); a.focus({ preventScroll: true }); } }
    mainBtn(); tick();
  }
  function pick(i) {
    if (Q.phase !== "ask" || Q.busy) return;
    var st = NET.state(), hit = st && findItem(st.quiz, Q.key);
    if (!hit || hit.q.type !== "choice" || i < 0 || i >= (hit.q.options || []).length) return;
    Q.sel = i; page.dataset.act = how; $$(".opt").forEach(function (o, k) { o.setAttribute("aria-checked", k === i); }); mainBtn();
  }
  function submitQuizAnswer() {
    var st = NET.state(), qz = st && st.quiz, hit = findItem(qz, Q.key); if (!hit || Q.busy || Q.phase !== "ask") return;
    var q = hit.q, val = q.type === "choice" ? Q.sel : ($("#ans") ? $("#ans").value.trim() : "");
    if ((q.type === "choice" && val < 0) || (q.type !== "choice" && !val)) return;
    var draftText = q.type === "choice" ? "" : ($("#ans") ? $("#ans").value : "");
    var wasDown = NET.isDown(), tp = NET.topic(), qid = qz.id, key = q.key, qtype = q.type, h = how;
    Q.busy = true; mainBtn();
    NET.post("/api/quiz/answer", { quiz: qid, key: key, answer: val }).then(function (r) {
      Q.busy = false;
      if (r.ok) {
        NET.clearDraft(tp, qid, key); clearCustomStrip();
        var nqz = (r.state && r.state.quiz) || (NET.state() && NET.state().quiz);
        if (qtype === "essay") advanceAfterAnswer(nqz, h); else showJudgedCurrent(nqz, key, h, qtype === "fill");
        return;
      }
      if (r.code === "moved") return;
      if (r.code === "already") {
        lastCopyText = draftText;
        setCustomStrip("wait", "lock", "这题在另一个标签页交过了。你这边写的字还在，可以复制。", draftText ? "复制我写的" : "", draftText ? 'data-copy-last="1"' : "");
        mainBtn(); NET.poll(true); return;
      }
      if (r.network) {
        if (!wasDown) NET.uncertain({ kind: "answer", quizId: qid, key: key, qtype: qtype, draftText: draftText });
        syncStrip(); mainBtn(); return;
      }
      if (r.msg) setCustomStrip("bad", "misconceived", esc(r.msg));
      mainBtn(); if (r.code === "stale") NET.poll(true);
    });
  }
  function showJudgedCurrent(qz, key, h, useSwap) {
    var hit = findItem(qz, key); if (!hit) return;
    var apply = function () {
      Q.phase = "judged"; page.dataset.phase = "judged";
      if (hit.q.type === "choice") renderChoiceJudged(hit.q, h); else renderAnswerWork(hit.q, h, Q.keptDraft);
      $(".foot .l").innerHTML = '<span class="fine">' + (hit.q.st === "ok" ? "这题过了" : hit.q.st === "bad" ? "不对，做完这组一起订正" : "先接着做，批好了会告诉你") + "</span>";
      patchMeta(qz, hit.ci); mainBtn(); if (conceptDone(hit.c)) renderSummary(hit.c, h);
    };
    if (useSwap) swap(apply, "sum", h); else apply();
  }
  function advanceAfterAnswer(qz, h) {
    Q.keptDraft = "";
    if (!qz || qz.st !== "ask" || !(qz.order && qz.order.length)) {
      Q.key = ""; Q.phase = "ask"; root.dataset.dir = "fwd";
      swap(function () { page.dataset.how = h || how; mood(null); settle(); counts(); }, "page", h); return;
    }
    var curCi = Q.key.indexOf("teach:") === 0 ? (findConcept(qz, Q.key.slice(6)) || { ci: -1 }).ci : (findItem(qz, Q.key) || { ci: -1 }).ci;
    var nxt = findItem(qz, qz.order[0]); root.dataset.dir = "fwd";
    swap(function () { Q.key = qz.order[0]; Q.phase = "ask"; page.dataset.how = h || how; quiz(); counts(); var b = $(".body"); if (b) b.scrollTop = 0; }, nxt && nxt.ci === curCi ? "q" : "concept", h);
  }
  function main() {
    var m = $("#main"); if (!m || m.disabled) return;
    if (Q.phase !== "ask") return advanceAfterAnswer(NET.state() && NET.state().quiz, how);
    if (how === "pointer" && Date.now() - S.shown < 350) return;
    submitQuizAnswer();
  }

  /* 结算 */
  function cWaiting(c, qz) {
    if ((c.items || []).some(function (x) { return x.st === "wait"; })) return true;
    return !!((c.items || []).some(function (x) { return x.st === "bad"; }) && !c.result && !(c.fixes && c.fixes.length) && qz && qz.st === "settle");
  }
  function cNeedsFix(c) { return (c.fixes || []).some(function (f) { return f.st === "todo" || f.st === "wait"; }); }
  function gradeQueued(qz) { return isQueued(qz && qz.grading && qz.grading.queued); }
  function settleRowHtml(c, qz, idx, isFirstFix) {
    var wait = cWaiting(c, qz), fixes = c.fixes || [], since = (qz.grading && qz.grading.since) || qz.since || "", gq = gradeQueued(qz);
    var todoF = fixes.filter(function (f) { return f.st === "todo"; }).length, waitF = fixes.filter(function (f) { return f.st === "wait"; }).length;
    var st = "pending", icn = "pending", tail = "";
    if (wait) {
      var dn = (c.items || []).filter(function (x) { return x.st === "ok" || x.st === "bad"; }).length, wn = (c.items || []).filter(function (x) { return x.st === "wait"; }).length;
      if (stuck(qz)) tail = "还没批";
      else if (gq) tail = esc(sayContinue()) + "开始批改";
      else tail = '<span class="tick" data-since="' + esc(since) + '">' + (dn && wn ? "已判 " + dn + " 题，还有 " + wn + " 题在批，已等 1 秒" : "正在批，已等 1 秒") + "</span>";
    } else if (todoF > 0) { st = icn = "misconceived"; tail = "要订正 " + (todoF + waitF) + " 题"; }
    else if (waitF > 0) { tail = gq ? esc(sayContinue()) + "批改订正" : '<span class="tick" data-since="' + esc(since) + '">订正正在批，已等 1 秒</span>'; }
    else if (c.result) { st = c.result.status || "pending"; icn = (fixes.length && fixes.every(function (f) { return f.st === "ok"; })) ? "check" : st; tail = esc(c.result.text || ""); }
    else { st = icn = "untested"; tail = "没答完，留到下次"; }
    return '<button class="srow" type="button" data-row="' + esc(c.id) + '" data-st="' + (wait ? "wait" : st) + '" aria-expanded="false"' + (isFirstFix ? " data-first" : "") + ' style="--i:' + idx + '"><span class="k">' + esc(c.id) + '</span><span class="x">' + (c.name ? mdInline(c.name) : "") + '</span><i class="lead"></i><span class="r c-' + st + '">' + icon(icn) + tail + "</span>" + icon("right", "arr") + '</button><div class="open"></div>';
  }
  function settleCounts(qz) {
    var todoFix = 0, waitAny = 0;
    (qz.concepts || []).forEach(function (c) {
      if (cWaiting(c, qz)) waitAny++;
      (c.fixes || []).forEach(function (f) { if (f.st === "todo") todoFix++; if (f.st === "wait") waitAny++; });
    });
    return { todoFix: todoFix, waitAny: waitAny || (qz.grading ? 1 : 0) };
  }
  /* 批改没做成时没有任务在跑，不能还写着正在批 */
  function stuck(qz) { var st = NET.state(); return !!(st && st.failed && st.failed.quiz && !qz.grading && qz.waiting > 0); }
  function settleHead(qz, h) {
    var ct = settleCounts(qz), hero = $(".p-settle .hero"), gq = gradeQueued(qz); if (!hero) return;
    $(".say", hero).textContent = stuck(qz) ? "这组交了，还没批成" : ct.waitAny && !ct.todoFix ? (gq ? "这组交了，等 " + clientLabel() + " 批改" : "这组交了，正在批") : ct.todoFix ? "还有 " + ct.todoFix + " 题要订正" : qz.st === "done" ? "这组做完了" : (gq ? "这组交了，等 " + clientLabel() + " 批改" : "这组交了，正在批");
    $(".acts", hero).innerHTML = (ct.todoFix ? btn("p big", "订正 " + ct.todoFix + " 题", "", 'data-do="fix"') : btn("p big", "再来一组", S.pick + " 个概念", 'data-do="again"')) + btn("s", "回今天", "", 'data-go="today"');
    var due = $(".due", hero); if (due) due.textContent = ct.waitAny ? (gq ? sayContinue() + "就开始批改，批完一题更新一题。" : "批完一题更新一题，可以先去做别的。") : ct.todoFix ? "每道订正单独提交，订正过了就记成待复验。" : "结果已经记进学习记录。";
    hero.dataset.how = h || how; if (!ct.waitAny && !ct.todoFix && qz.st === "done") mood(true, hero);
  }
  function settle() {
    var st = NET.state(), qz = st && st.quiz; if (!qz) return startCard();
    page.className = "page p-settle"; page.dataset.phase = page.dataset.kind = "";
    var cs = qz.concepts || []; SO.quizId = qz.id;
    SO.fixIds = cs.filter(function (c) { return !cWaiting(c, qz) && cNeedsFix(c); }).map(function (c) { return c.id; });
    var fixList = SO.fixIds.map(function (id) { return cs.find(function (c) { return c.id === id; }); }).filter(Boolean);
    var restList = cs.filter(function (c) { return SO.fixIds.indexOf(c.id) < 0; });
    var block = function (k, name, list) {
      return list.length ? '<section class="srows ' + k + '"><h2>' + name + "</h2>" + list.map(function (c, i) { return '<div class="item" data-item="' + esc(c.id) + '">' + settleRowHtml(c, qz, i, k === "s-fix" && i === 0) + "</div>"; }).join("") + "</section>" : "";
    };
    page.innerHTML = '<section class="hero"><p class="say"></p><div class="acts"></div><p class="fine due"></p></section><div class="under">' + block("s-fix", "要订正", fixList) + block("s-rest", fixList.length ? "其余" : "这一组", restList) + "</div>";
    settleHead(qz); tick(); sync(true);
  }
  function fixOneHtml(c, f, idx, lastTodo, qz, h) {
    if (f.st === "given") return "";
    var tp = NET.topic(), since = (qz.grading && qz.grading.since) || qz.since || "";
    if (f.st === "todo") {
      var dk = f.key + ".fix", isE = f.type === "essay", draft = NET.getDraft(tp, qz.id, dk, qz.drafts && qz.drafts[dk]);
      return '<section class="fix" data-fkey="' + esc(f.key) + '" data-how="' + (h || how) + '">' + row("q", "换个问法", '<div class="q">' + md(f.stem) + "</div>") +
        pad("fix-" + f.key, isE ? 3 : 1, draft, f.hint || (isE ? "用一两句话说清楚" : ""), isE ? "" : null, dk) + '<div class="acts2">' +
        btn("p", "提交订正", "回车", 'data-do="sendfix" data-fkey="' + esc(f.key) + '"') + (idx === lastTodo ? btn("t", "先不订正", "", 'data-do="nofix" data-cid="' + esc(c.id) + '"') : "") + "</div></section>";
    }
    var mk = f.st === "wait" ? markHtml("wait", gradeQueued(qz) ? esc(sayContinue()) + "开始批改" : '<span class="tick" data-since="' + esc(since) + '">正在批，已等 1 秒</span>') : f.st === "ok" ? markHtml("ok", "订正通过") : markHtml("bad", "还是不对" + (f.show ? "，参考：" + mdInline(f.show) : ""));
    return '<section class="fix" data-fkey="' + esc(f.key) + '" data-how="' + (h || how) + '">' + row("q", "换个问法", '<div class="q">' + md(f.stem) + "</div>") + row("me", "我答", '<div class="a">' + (f.type === "essay" ? md(f.answer || "") : plainTex(f.answer || "")) + "</div>" + mk) + "</section>";
  }
  function fixBlockHtml(c, qz, h) {
    var fixes = c.fixes || [], lastTodo = -1;
    fixes.forEach(function (f, i) { if (f.st === "todo") lastTodo = i; });
    return fixes.map(function (f, idx) { return fixOneHtml(c, f, idx, lastTodo, qz, h); }).join("");
  }
  function settleOpenHtml(c, qz, h) {
    if (c.name == null && !c.sum) {
      return '<p class="fine alone">' + (cWaiting(c, qz) ? (gradeQueued(qz) ? esc(sayContinue()) + "就开始批改，批好后会显示讲解。" : "正在批改，批好后会显示讲解。") : "没答完，留到下次。") + "</p>";
    }
    return fixBlockHtml(c, qz, h) + (c.sum ? '<section class="sum" data-how="' + h + '">' + sumRows(c) + "</section>" : '<p class="fine alone">都答对了，原文和要点在概念页看。</p>');
  }
  function openRow(cid, focusFix, h) {
    var st = NET.state(), qz = st && st.quiz, hit = findConcept(qz, cid); if (!hit) return;
    var c = hit.c, b = $('[data-row="' + CSS.escape(cid) + '"]'); if (!b) return;
    var o = b.nextElementSibling; h = h || how;
    if (toggle(b, focusFix)) {
      o.innerHTML = settleOpenHtml(c, qz, h);
      $$(".fix textarea", o).forEach(grow); tick();
    }
    if (focusFix) { var ta = $(".fix textarea", o); if (ta) ta.focus({ preventScroll: true }); reveal(b, 0); }
  }
  function sendFix(fkey) {
    var sec = $('.fix[data-fkey="' + CSS.escape(fkey) + '"]'); if (!sec) return;
    var ta = $("textarea", sec), b = $('[data-do="sendfix"]', sec), qz = NET.state() && NET.state().quiz;
    if (!ta || !b || b.disabled || !qz) return;
    var val = ta.value.trim(); if (!val) return;
    var tp = NET.topic(), qid = qz.id, dk = fkey + ".fix", draftText = ta.value, wasDown = NET.isDown();
    b.disabled = true; $(".act", b).textContent = "正在提交"; ta.readOnly = true;
    NET.post("/api/quiz/fix", { quiz: qid, key: fkey, answer: val }).then(function (r) {
      if (r.ok) { NET.clearDraft(tp, qid, dk); clearCustomStrip(); return; }
      if (r.code === "moved") return;
      if (r.code === "already") { lastCopyText = draftText; setCustomStrip("wait", "lock", "这道订正在另一个标签页交过了。你这边写的字还在，可以复制。", "复制我写的", 'data-copy-last="1"'); NET.poll(true); return; }
      if (r.network && !wasDown) { NET.uncertain({ kind: "fix", quizId: qid, key: fkey, draftText: draftText }); $(".act", b).textContent = "正在核对有没有交上"; syncStrip(); return; }
      b.disabled = false; $(".act", b).textContent = "提交订正"; ta.readOnly = false;
      if (r.msg) setCustomStrip("bad", "misconceived", esc(r.msg)); else syncStrip();
    });
  }
  function syncSettle(qz, prevQz, forceAll) {
    if (!qz || SO.quizId !== qz.id) return settle();
    var act = document.activeElement, editKey = act && act.closest(".fix") ? act.closest(".fix").dataset.fkey : "", openRest = !!$(".s-rest .item[data-open]");
    var queuedChanged = forceAll || Boolean(prevQz && prevQz.grading && prevQz.grading.queued) !== Boolean(qz.grading && qz.grading.queued);
    (qz.concepts || []).forEach(function (c, i) {
      var prevC = prevQz && (prevQz.concepts || []).find(function (x) { return x.id === c.id; });
      if (!queuedChanged && prevC && JSON.stringify(prevC) === JSON.stringify(c)) return;
      var itemEl = $('[data-item="' + CSS.escape(c.id) + '"]');
      if (!cWaiting(c, qz) && cNeedsFix(c) && SO.fixIds.indexOf(c.id) < 0 && !openRest && !pointerDown) {
        SO.fixIds.push(c.id);
        var sfix = $(".s-fix");
        if (!sfix) { $(".p-settle .under").insertAdjacentHTML("afterbegin", '<section class="srows s-fix"><h2>要订正</h2></section>'); sfix = $(".s-fix"); var rh = $(".s-rest h2"); if (rh) rh.textContent = "其余"; }
        if (itemEl) itemEl.remove();
        sfix.insertAdjacentHTML("beforeend", '<div class="item" data-item="' + esc(c.id) + '">' + settleRowHtml(c, qz, i, false) + "</div>");
        mark($('[data-item="' + CSS.escape(c.id) + '"] > .srow'), "remote"); return;
      }
      if (!itemEl) return;
      var wasOpen = itemEl.hasAttribute("data-open"), tmp = document.createElement("div");
      tmp.innerHTML = settleRowHtml(c, qz, i, false);
      var newRow = $(".srow", tmp); if (wasOpen) newRow.setAttribute("aria-expanded", "true");
      $(".srow", itemEl).replaceWith(newRow); mark(newRow, "remote");
      if (wasOpen) {
        var openBox = $(".open", itemEl);
        /* 按回车交订正后光标还在框里，已经交掉的不算正在写 */
        var editing = (c.fixes || []).some(function (f) { return f.key === editKey && f.st === "todo"; });
        if (!(editing && openBox.querySelector('.fix[data-fkey="' + CSS.escape(editKey) + '"]'))) {
          openBox.innerHTML = settleOpenHtml(c, qz, "remote");
          $$(".fix textarea", openBox).forEach(grow);
        } else {
          /* 保留正在输入的订正框，原地同步其他订正状态和小结署名 */
          $$('.sum .row[data-by="claude"] .who', openBox).forEach(function (w) { w.textContent = clientLabel(); });
          var fixes = c.fixes || [], lastTodo = -1;
          fixes.forEach(function (f, fi) { if (f.st === "todo") lastTodo = fi; });
          fixes.forEach(function (f, fi) {
            if (f.key === editKey) return;
            var el = openBox.querySelector('.fix[data-fkey="' + CSS.escape(f.key) + '"]');
            var html = fixOneHtml(c, f, fi, lastTodo, qz, "none");
            if (!el) {
              if (html) {
                var sum = $(".sum", openBox);
                if (sum) sum.insertAdjacentHTML("beforebegin", html); else openBox.insertAdjacentHTML("beforeend", html);
                $$(".fix textarea", openBox).forEach(grow);
              }
              return;
            }
            if (!html) el.remove();
            else {
              var box = document.createElement("div"); box.innerHTML = html;
              if (box.firstElementChild) { el.replaceWith(box.firstElementChild); $$(".fix textarea", openBox).forEach(grow); }
            }
          });
        }
      }
    });
    settleHead(qz, "remote"); tick();
  }
  ARC.refresh.quiz = function (next, prev) {
    if (Q.busy) return;
    var qz = next && next.quiz, pqz = prev && prev.quiz;
    var clientChanged = !!(prev && prev.client && next && next.client && (prev.client.id !== next.client.id || prev.client.mode !== next.client.mode));
    if (!qz) { if (!page.classList.contains("p-start") || $(".p-start .mark.wait") || clientChanged) startCard(); return; }
    if (qz.st === "making") { if (!page.classList.contains("p-start") || !$(".p-start .mark.wait") || Boolean(pqz && pqz.queued) !== Boolean(qz.queued) || clientChanged) makingQuiz(qz); return; }
    if (pqz && pqz.st === "making" && qz.st === "ask") {
      Q = { quizId: qz.id, key: qz.order[0] || "", phase: "ask", sel: -1, keptDraft: "", wantStart: false, busy: false, midDone: 0 };
      page.className = "page p-quiz"; page.dataset.how = "remote"; quiz(); counts(); return;
    }
    /* 停在上一组的结果页时，别的页面开了新的一组 */
    if (page.classList.contains("p-settle") && qz.st === "ask" && qz.id !== SO.quizId) { mood(null); page.dataset.how = "remote"; quiz(); counts(); return; }
    if (page.classList.contains("p-settle")) return syncSettle(qz, pqz, clientChanged);
    if (Q.wantStart && qz.st === "done") return;
    if (qz.id !== Q.quizId) return quiz();
    if (pqz && pqz.grading && !qz.grading && qz.st === "ask") Q.midDone = pqz.grading.n || 1;
    var hit = Q.key && Q.key.indexOf("teach:") !== 0 ? findItem(qz, Q.key) : null;
    if (clientChanged && hit) {
      var tip = $(".work .tip"); if (tip && hit.q.type === "essay") tip.textContent = "想拍照的话，在 " + clientLabel() + " 对话里发照片，写上 " + hit.c.id + "。";
      $$('.sum .row[data-by="claude"] .who').forEach(function (w) { w.textContent = clientLabel(); });
      if (Q.phase === "judged" && hit.q.type === "fill" && hit.q.st === "wait" && hit.q.via !== "photo" && hit.q.via !== "chat") renderAnswerWork(hit.q, "none", Q.keptDraft);
    }
    if (Q.phase === "ask" && hit) {
      if (hit.q.st !== "todo") {
        var ta = $("#ans"); Q.keptDraft = ta ? ta.value.trim() : ""; Q.phase = "judged"; page.dataset.phase = "judged";
        if (hit.q.type === "choice") renderChoiceJudged(hit.q, "remote"); else renderAnswerWork(hit.q, "remote", Q.keptDraft);
        $(".foot .l").innerHTML = '<span class="fine">' + (hit.q.via === "photo" || hit.q.via === "chat" ? "这题在对话里答过了" : "这题已经交过了") + "</span>";
        if (conceptDone(hit.c)) renderSummary(hit.c, "remote");
        patchMeta(qz, hit.ci); mainBtn();
      } else patchMeta(qz, hit.ci);
      return;
    }
    if (Q.phase !== "ask" && hit) { patchMeta(qz, hit.ci); if (Q.phase === "judged" && conceptDone(hit.c)) renderSummary(hit.c, "remote"); mainBtn(); return; }
    if (qz.st === "settle" || qz.st === "done") settle(); else quiz();
  };

  /* 对局：只在对话里答，网页增量同步 */
  function G(s) { return T && T.root ? $(s, T.root) : null; }
  function turnEl(t, h) {
    var n = document.createElement("div"), side = t.kind === "question" || t.kind === "reply", who = t.by === "me" ? (t.kind === "question" ? "我问" : "我答") : esc(clientLabel());
    n.className = "turn" + (side ? " side" : ""); n.dataset.by = t.by || "claude"; if (h) n.dataset.how = h;
    n.innerHTML = '<div class="who">' + who + '</div><div class="txt">' + (t.photo ? '<p class="fine ph">' + icon("image") + "发了照片，认出来是</p>" : "") + (t.lead ? '<p class="verdict">' + mdInline(t.lead) + "</p>" : "") + '<div class="' + (t.by === "me" ? "a" : "why") + '">' + md(t.text || "") + "</div></div>";
    return n;
  }
  function foldRow(f, idx) { return '<button class="fold" type="button" data-fold="' + idx + '" aria-expanded="false"><b>' + esc(f.name || "") + "</b><span>" + mdInline(f.sum || "") + "</span>" + icon("right", "arr") + "</button>"; }
  function drawSteps(d) {
    var s = G(".steps"); if (!s) return;
    s.innerHTML = (d.steps || []).map(function (x) {
      return '<li class="' + (x.st === "todo" ? "" : esc(x.st)) + '"><i class="dot">' + (x.st === "done" ? icon("check") : "") + '</i><span class="nm">' + esc(x.name || "") + '</span><span class="st">' + esc(x.note || "") + "</span></li>";
    }).join("");
  }
  function drawAsk(d, h) {
    var a = G(".ask"); if (!a) return;
    a.hidden = d.st === "wait" || !d.q; a.dataset.how = h || "";
    a.innerHTML = '<div class="who">现在</div><div class="txt"><div class="q">' + md(d.q || "") + '</div><div class="hints">' +
      (d.hints || []).map(function (x, i) { return '<p class="hint"><b>提示 ' + (i + 1) + "</b><span>" + mdInline(x) + "</span></p>"; }).join("") + "</div></div>";
    if (h) play(a, h);
  }
  function live(animate) {
    if (!T || !T.root || NET.isExport) return;
    var n = G(".live"), d = NET.state() && NET.state().drill; if (!n || !d) return;
    /* 对局的记录不靠等待命令，自动模式刚有动静就说明会话还开着；手动模式不报会话已关 */
    var gone = C.st === "off" && NET.serverNow() - NET.toMs(d.since) > 6e5;
    var k = C.st === "down" ? "down" : gone ? "off" : (d.st === "wait" ? "wait" : "turn");
    var cl = esc(clientLabel()), drillCmd = skillCmd("arc-socratic-drill"), dashCmd = skillCmd("arc-dashboard");
    var x = {
      turn: ["chat", "轮到你答", "回 " + cl + " 对话里写，也可以拍照发过去。要提示、要讲解、想认输，都在那边说。"],
      wait: ["pending", '<span class="tick" data-since="' + esc(d.since || "") + '">' + cl + " 正在看你的回答，已等 1 秒</span>", "可以先去看别的，有结果会在这里更新。"],
      off: ["unlink", cl + " 会话关了", "做到哪都记着。回 " + cl + " 运行这条命令接着做。", drillCmd],
      down: ["unlink", "服务停了，这里不再更新", "对话里照常能答。要重开网页，回 " + cl + " 运行这条命令。", dashCmd]
    }[k];
    var changed = n.dataset.st !== k; n.dataset.st = k;
    n.innerHTML = '<span class="lamp">' + icon(x[0]) + '</span><div class="lt"><p class="lh">' + x[1] + '</p><p class="fine">' + x[2] + "</p></div>" + (x[3] ? '<div class="cmd"><code>' + esc(x[3]) + "</code>" + btn("s sm", "复制", "", 'data-copy="' + esc(x[3]) + '"') + "</div>" : "");
    tick(); if (animate && changed) play(n, "remote");
  }
  function near() { var f = G(".flow"); return f && (f.scrollHeight - f.scrollTop - f.clientHeight <= 64); }
  function chip() {
    var c = G(".chip"); if (!c) return;
    if (!T || !T.unread.length) { c.hidden = true; return; }
    if (pointerDown) { pendingChip = true; return; }
    c.hidden = false; c.innerHTML = "<span>" + (T.unread.length > 1 ? "有 " + T.unread.length + " 条新内容" : T.unread[0].dataset.unread) + "</span>" + icon("down");
  }
  function seen() {
    var fl = G(".flow"); if (!T || !fl) return;
    var f = fl.getBoundingClientRect();
    T.unread = T.unread.filter(function (n) {
      if (!n.isConnected) return false;
      var r = n.getBoundingClientRect(), v = r.top >= f.top - 4 && r.top < f.bottom - 60;
      if (v) mark(n, "remote"); return !v;
    });
    chip();
  }
  function arrive(nodes, label, put) {
    if (!nodes.length) return put();
    var follow = S.page === "drill" && near() && !String(getSelection()).length, f = G(".flow"); put();
    if (follow) { f.scrollTop = Math.max(0, nodes[0].offsetTop - 14); nodes.forEach(function (n) { mark(n, "remote"); }); }
    else { nodes[0].dataset.unread = label; T.unread.push(nodes[0]); chip(); }
  }
  function nowStep(d) { return ((d.steps || []).find(function (x) { return x.st === "now"; }) || {}).name || ""; }
  function drill() {
    var st = NET.state(), d = st && st.drill;
    if (!d) return ARC.pages.newdrill();
    if (d.st === "passed" || d.st === "surrendered") return ARC.ended(d, !NET.isExport, "remote");
    T = { id: d.id, now: nowStep(d), root: document.createElement("div"), logLen: (d.log || []).length, turnLen: (d.turns || []).length, q: d.q || "", hintsKey: JSON.stringify(d.hints || []), st: d.st, stepsKey: JSON.stringify(d.steps || []), pendingFold: null, pendingFoldIdx: -1, unread: [] };
    T.root.className = "drill"; page.className = "page p-drill"; page.replaceChildren(T.root);
    T.root.innerHTML = '<aside class="prob"><div class="pnav">' + btn("t sm", "全部对局", "", 'data-do="alldrills"') + btn("t sm unfold", "展开原题", "", 'data-do="unfold" aria-expanded="false"') + "</div><h1>" + esc(d.title || "") + '</h1><div class="ptext">' + md(d.problem || "", true) + '</div></aside><ol class="steps"></ol>' +
      '<section class="talk"><div class="flow" tabindex="-1">' + (d.log || []).map(foldRow).join("") + '<div class="turns"></div><div class="ask"></div></div><button class="chip" type="button" hidden></button></section>' + (NET.isExport ? "" : '<section class="live" aria-live="polite"></section>');
    (d.turns || []).forEach(function (t) { G(".turns").append(turnEl(t)); });
    drawSteps(d); drawAsk(d); live(false);
    var f = G(".flow"); f.scrollTop = f.scrollHeight; f.addEventListener("scroll", seen);
  }
  function turnLabel(list) {
    if (list.some(function (t) { return t.kind === "verdict" || t.kind === "teach"; })) return "批好了，看结论";
    if (list.some(function (t) { return t.kind === "reply"; })) return "有新回复";
    return list.some(function (t) { return t.kind === "answer"; }) ? "你的回答到了" : "有新内容";
  }
  ARC.refresh.drill = function (next, prev) {
    var d = next && next.drill, fresh = d && d.st !== "passed" && d.st !== "surrendered" && !(prev && prev.drill && prev.drill.id === d.id);
    if (page.classList.contains("p-newdrill")) return fresh ? drill() : ARC.pages.newdrill();
    if (page.classList.contains("p-pass")) return;
    if (!d) return ARC.pages.newdrill();
    if (d.st === "passed" || d.st === "surrendered") return ARC.ended(d, !NET.isExport, "remote");
    if (!T || !T.root || !T.root.isConnected || T.id !== d.id) return drill();

    var log = d.log || [], turns = d.turns || [], now = nowStep(d);
    /* 退回某一步时，走完的步骤会变少，接着往下补会乱，整页重画 */
    if (now !== T.now && !(log.length && log[log.length - 1].name === T.now)) { drill(); return drawAsk(d, "remote"); }
    T.now = now;
    var pushReset = function (fromIdx, toIdx, list) {
      var nodes = list.map(function (t) { return turnEl(t, "remote"); });
      arrive(nodes, turnLabel(list), function () {
        for (var j = fromIdx; j < toIdx; j++) G(".turns").insertAdjacentHTML("beforebegin", foldRow(log[j], j));
        G(".turns").innerHTML = ""; T.unread = []; T.pendingFold = null;
        nodes.forEach(function (n) { G(".turns").append(n); });
      });
    };
    if (log.length > T.logLen && !turns.length) {
      /* 刚走通的那一步先留着给学生看结论，等下一问的回答到了再折叠 */
      for (var k = T.logLen; k < log.length - 1; k++) G(".turns").insertAdjacentHTML("beforebegin", foldRow(log[k], k));
      var lastStep = log[log.length - 1], diff = (lastStep.turns || []).slice(T.turnLen);
      var added = diff.map(function (t) { return turnEl(t, "remote"); });
      arrive(added, turnLabel(diff), function () { added.forEach(function (n) { G(".turns").append(n); }); });
      T.pendingFold = lastStep; T.pendingFoldIdx = log.length - 1; T.logLen = log.length; T.turnLen = (lastStep.turns || []).length;
      if (S.page === "drill" && d.st === "turn") { mood(true, G(".steps .now")); setTimeout(function () { if (S.page === "drill") mood(null); }, 1600); }
    } else if (log.length > T.logLen) {
      pushReset(T.pendingFold ? T.pendingFoldIdx : T.logLen, log.length, turns); T.logLen = log.length; T.turnLen = turns.length;
    } else if (T.pendingFold && turns.length) {
      pushReset(T.pendingFoldIdx, T.pendingFoldIdx + 1, turns); T.turnLen = turns.length;
    } else if (!T.pendingFold && turns.length > T.turnLen) {
      var tail = turns.slice(T.turnLen), tn = tail.map(function (t) { return turnEl(t, "remote"); });
      arrive(tn, turnLabel(tail), function () { tn.forEach(function (n) { G(".turns").append(n); }); }); T.turnLen = turns.length;
    }
    var hk = JSON.stringify(d.hints || []), sk = JSON.stringify(d.steps || []);
    if (sk !== T.stepsKey) { T.stepsKey = sk; drawSteps(d); }
    if (d.q !== T.q || hk !== T.hintsKey || d.st !== T.st) {
      var askChanged = d.q !== T.q || hk !== T.hintsKey; T.q = d.q || ""; T.hintsKey = hk; T.st = d.st;
      drawAsk(d, askChanged && d.st === "turn" ? "remote" : "");
    }
    live(true);
  };

  /* 共用小件、计时与连接状态 */
  function reveal(n, at) { var b = n.parentElement; while (b && !(b.scrollHeight > b.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(b).overflowY))) b = b.parentElement; if (b) b.scrollTop += n.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight * (at || 0); }
  function ensure(n) { var b = $(".crows", page); if (!b || b.scrollHeight <= b.clientHeight + 1) b = page; if (one() === "fixed" || !n) return; var r = n.getBoundingClientRect(), v = b.getBoundingClientRect(), d = Math.min(r.bottom - v.bottom + 24, r.top - v.top - 170); if (d > 0) b.scrollBy({ top: d, behavior: "auto" }); }
  function mark(n, h) { if (!n) return; delete n.dataset.how; n.classList.remove("fresh"); void n.offsetWidth; n.dataset.how = h; n.classList.add("fresh"); setTimeout(function () { n.classList.remove("fresh"); }, 2200); }
  function grow(t) { if (!t || t.rows < 2) return; t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }
  function preview(t) {
    var fld = t.closest(".field"), p = fld && $(".pre", fld); grow(t);
    if (p) { var bad = wrongAt(t.value); p.innerHTML = bad ? '<span class="wrong">' + esc(t.value.slice(0, bad - 1)) + "<mark>" + esc(t.value[bad - 1]) + "</mark>" + esc(t.value.slice(bad)) + '</span><span class="fine">第 ' + bad + " 个字符的括号没配上</span>" : texPreview(t.value); }
    if (t.id === "ans") mainBtn();
  }

  var C = { st: "on", rawSt: "on", mode: "auto", pending: 0, stale: 0, n: 0, since: "" };
  function effectiveConn(rawSt, lk) {
    if (rawSt === "busy") {
      var ms = NET.toMs(lk && lk.since);
      return ms && Math.floor((NET.serverNow() - ms) / 1000) >= 45 ? "slow" : "busy";
    }
    if (rawSt === "manual") {
      if (lk && lk.pending > 0) return "todo";
      if (lk && lk.stale > 0) return "stale";
      return "manual";
    }
    return rawSt;
  }
  function renderConnBtn() {
    if (NET.isExport) return;
    var b = $(".conn"); if (!b) return;
    var st = C.st, sa = esc(C.since || ""), cl = esc(clientLabel());
    b.dataset.st = st === "moved" ? "down" : (st === "todo" || st === "stale") ? "slow" : st === "manual" ? "on" : st;
    var text = {
      on: cl + " 在线", manual: cl + " 手动", todo: "待说继续", stale: "待恢复",
      busy: '<b class="tick" data-since="' + sa + '">' + (C.n ? C.n + " 题，" : "已等 ") + "1 秒</b>",
      slow: '<b class="tick" data-since="' + sa + '">看一眼 ' + cl + " 窗口，45 秒</b>",
      wait: "等待连接", off: cl + " 会话关了", down: "服务停了", moved: "服务重开过"
    }[st] || (cl + " 在线");
    var icn = (st === "wait" || st === "busy" || st === "slow" || st === "todo" || st === "stale") ? "pending" : (st === "on" || st === "manual") ? "link" : "unlink";
    b.innerHTML = icon(icn) + "<span>" + text + "</span>";
    tick(); moveInk();
  }
  function strip(kind, icn, text, act, attr) {
    var s = $(".strip"); if (!s) return; s.hidden = !kind;
    if (kind) { s.dataset.kind = kind; s.innerHTML = icon(icn) + "<p>" + text + "</p>" + (act ? btn("s sm", act, "", attr) : ""); }
    moveInk();
  }
  function setCustomStrip(kind, icn, text, act, attr) { customStrip = { kind: kind, icn: icn, text: text, act: act, attr: attr }; syncStrip(); }
  function clearCustomStrip() { customStrip = null; syncStrip(); }
  function syncStrip() {
    if (NET.isExport) return strip(null);
    if (NET.isMoved()) return strip("wait", "link", "已在新页面打开，草稿会带过去，这一页可以关了。");
    if (NET.uncertain()) return strip("bad", "pending", "不确定有没有交上，正在核对。先别重交，你写的字还在。");
    var cl = esc(clientLabel()), dashCmd = skillCmd("arc-dashboard");
    if (C.st === "down") return strip("bad", "unlink", "服务停了，还没交出去。字存在这个浏览器里，回 " + cl + " 运行 <code>" + esc(dashCmd) + "</code> 重开。", "复制命令", 'data-copy="' + esc(dashCmd) + '"');
    var st = NET.state(), f = S.page === "quiz" && st && st.failed && st.failed.quiz;
    if (f) { var again = st.quiz && st.quiz.waiting > 0; return strip("bad", "misconceived", (again ? "没批成：" : "题没出成：") + mdInline(f), again ? "再批一次" : "", 'data-do="now"'); }
    if (C.st === "off") return strip("wait", "unlink", cl + " 会话关了，答案已存好。回 " + cl + " 运行 <code>" + esc(dashCmd) + "</code> 后接着批。", "复制命令", 'data-copy="' + esc(dashCmd) + '"');
    if (customStrip) return strip(customStrip.kind, customStrip.icn, customStrip.text, customStrip.act, customStrip.attr);
    if (C.st === "todo") return strip("wait", "pending", "已交好，回 " + cl + " 说一声「继续」就开始处理" + (C.pending > 1 ? "（共 " + C.pending + " 项待处理）" : "") + "。");
    if (C.st === "stale") return strip("wait", "pending", "超过 10 分钟没有进展，回 " + cl + " 说一声「继续」恢复处理。");
    strip(null);
  }
  function conn(rawSt, lk) {
    C.rawSt = rawSt; C.n = (lk && lk.n) || 0; C.since = (lk && lk.since) || "";
    C.mode = (lk && lk.mode) || clientInfo().mode || "auto";
    C.pending = (lk && lk.pending) || 0; C.stale = (lk && lk.stale) || 0;
    C.st = effectiveConn(rawSt, lk);
    renderConnBtn();
    var cm = $(".connbox .menu"); if (cm) cm.innerHTML = connMenuHtml();
    syncStrip(); updateSaved(); live(false); tick();
  }
  function tick() {
    var now = NET.serverNow();
    $$(".tick[data-since]").forEach(function (t) {
      var ms = NET.toMs(t.dataset.since); if (!ms) return;
      var s = Math.max(1, Math.floor((now - ms) / 1000));
      if (t.dataset.sec !== String(s)) { t.dataset.sec = String(s); t.textContent = t.textContent.replace(/\d+ 秒/, s + " 秒"); }
    });
    if (!NET.isExport && C.rawSt === "busy" && C.st !== "slow" && C.since && Math.floor((now - NET.toMs(C.since)) / 1000) >= 45) {
      C.st = "slow"; renderConnBtn();
      var cm = $(".connbox .menu"); if (cm) cm.innerHTML = connMenuHtml();
    }
  }
  setInterval(tick, 500);

  function note(tab, text) { if (S.page === tab && !document.hidden) return; var t = $('[data-tab="' + tab + '"]'); if (t) t.dataset.new = "1"; document.title = "（新）" + text; }
  function ask(title, text, act, yes) {
    var d = document.createElement("dialog"); d.className = "dlg";
    d.innerHTML = "<h2>" + esc(title) + "</h2><p>" + esc(text) + '</p><div class="acts2">' + btn("s", "取消", "", 'value="no" autofocus') + btn("p", esc(act), "", 'value="yes"') + "</div>";
    app.append(d); d.addEventListener("click", function (e) { var b = e.target.closest("button"); if (e.target === d || b) { d.close(); if (b && b.value === "yes") yes(); } });
    d.addEventListener("close", function () { d.remove(); }); d.showModal();
  }
  function pop(box, html) {
    var m = $(".menu", box), had = m; $$(".menu").forEach(function (x) { x.remove(); }); $$('.top [aria-expanded="true"]').forEach(function (x) { x.setAttribute("aria-expanded", "false"); });
    if (had) return null;
    m = document.createElement("div"); m.className = "menu"; m.dataset.how = how; m.innerHTML = html; box.append(m); $("button", box).setAttribute("aria-expanded", "true"); return m;
  }
  function connMenuHtml() {
    var cl = esc(clientLabel()), clFull = esc(clientFullLabel()), dashCmd = skillCmd("arc-dashboard");
    var cmd = '<div class="cmd"><code>' + esc(dashCmd) + "</code>" + btn("s sm", "复制", "", 'data-copy="' + esc(dashCmd) + '"') + "</div>";
    var extraPending = C.pending > 0 && isManual() ? '<p class="fine">另有 ' + C.pending + " 项待领取，这批处理完后回 " + cl + " 说「继续」。</p>" : '<p class="fine">可以先去做别的，批完会在页签上提醒。</p>';
    return {
      on: "<p>" + clFull + " 在线，没有在批的题。</p>",
      manual: "<p>" + clFull + " 当前为手动接单，没有待处理的任务。</p><p class=\"fine\">在网页点出题或交卷后，回 " + cl + " 说一声「继续」就会开始处理。</p>",
      todo: "<p>有 " + C.pending + " 项任务已交好，正在等你。</p><p class=\"fine\">回 " + cl + " 说一声「继续」就开始处理。</p>",
      stale: "<p>有任务超过 10 分钟没有进展。</p><p class=\"fine\">回 " + cl + " 说一声「继续」恢复，或看一眼 " + cl + " 窗口。</p>",
      busy: '<p class="tick" data-since="' + esc(C.since) + '">正在处理 ' + (C.n || 1) + " 题，已等 1 秒</p>" + extraPending,
      slow: "<p>45 秒没有进展。看一眼 " + cl + " 窗口，它可能在等你确认权限。</p>",
      wait: "<p>" + cl + " 还没连上，一般几秒就好。</p><p class=\"fine\">一直没连上，就回 " + cl + " 运行这条命令。</p>" + cmd,
      off: "<p>答案都存好了。回 " + cl + " 运行这条命令，会接着批。</p>" + cmd,
      down: "<p>本机服务停了。字存在这个浏览器里，回 " + cl + " 运行这条命令重开。</p>" + cmd,
      moved: "<p>服务重开过，已在新页面打开。本地草稿会带过去，这一页可以关了。</p>"
    }[C.st] || ("<p>" + clFull + " 在线。</p>");
  }
  function connMenu() {
    pop($(".connbox"), connMenuHtml());
    tick();
  }
  function topicMenu() {
    var st = NET.state(), cur = NET.topic(), map = {};
    ((st && st.topics) || []).forEach(function (t) { map[t.name] = t; });
    var list = NET.isExport ? NET.exportTopics.map(function (n) { return { name: n, concepts: map[n] ? map[n].concepts : 0, open: false }; }) : ((st && st.topics) || []);
    if (!list.length) return;
    pop($(".topicbox"), list.map(function (t) {
      return '<button type="button" class="mi" data-topic="' + esc(t.name) + '" aria-pressed="' + (t.name === cur) + '"><span>' + esc(t.name) + "</span>" +
        (t.open && !NET.isExport ? '<i class="spot" title="有没做完的"></i>' : "") + '<i class="lead"></i><small><b class="num2">' + (t.concepts || 0) + "</b> 个概念</small></button>";
    }).join(""));
  }

  /* 外观菜单 */
  var STYLES = [["oral", "口试"], ["book", "讲义"], ["lab", "实验台"]], MODES = [["auto", "跟随系统", "mode"], ["light", "浅色", "sun"], ["dark", "深色", "moon"]];
  var qParam = new URLSearchParams(location.search), dark = matchMedia("(prefers-color-scheme: dark)");
  function loadLook(k, d) { try { return qParam.get(k) || localStorage.getItem("arc-" + k) || d; } catch (e) { return qParam.get(k) || d; } }
  var look = { style: loadLook("style", "oral"), mode: loadLook("mode", "auto") };
  if (["oral", "book", "lab"].indexOf(look.style) < 0) look.style = "oral";
  if (["auto", "light", "dark"].indexOf(look.mode) < 0) look.mode = "auto";
  function applyLook() {
    root.classList.add("still"); root.dataset.style = look.style; root.dataset.mode = look.mode === "auto" ? (dark.matches ? "dark" : "light") : look.mode;
    try { localStorage.setItem("arc-style", look.style); localStorage.setItem("arc-mode", look.mode); } catch (e) {}
    moveInk(); requestAnimationFrame(function () { moveInk(); requestAnimationFrame(function () { root.classList.remove("still"); }); }); sync();
  }
  dark.addEventListener("change", applyLook);
  function anchor() { var box = $(".flow") || $(".body") || page, r = box.getBoundingClientRect(), n = $$(".turn,.fold,.ask,.row,.rows li,.srow,.opt", box).find(function (e) { return e.getBoundingClientRect().bottom > r.top + 8; }); return n && box.scrollTop > 0 ? [box, n, n.getBoundingClientRect().top] : null; }
  function setLook(k, v, x) {
    var m = $(".lookbox .menu"), was = m && m.getBoundingClientRect(), c = x.getBoundingClientRect(); if (look[k] === v) return;
    root.style.setProperty("--lx", c.left + c.width / 2 + "px"); root.style.setProperty("--ly", c.top + c.height / 2 + "px"); root.dataset.dir = "fwd";
    swap(function () {
      var a = anchor(); look[k] = v; applyLook(); if (a) a[0].scrollTop += a[1].getBoundingClientRect().top - a[2];
      menu(true); play($(k === "style" ? ".looks" : ".modes"));
      if (m && was) { m.style.cssText += ";position:fixed;right:auto;bottom:auto;left:0;top:0"; var r = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, was.right - r.width)) + "px"; m.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, was.top)) + "px"; }
    }, "look");
  }
  function menu(on) {
    var b = $(".lookbox"), m = $(".menu", b); $(".look").setAttribute("aria-expanded", on); if (!on) { if (m) m.remove(); return; }
    if (!m) { m = document.createElement("div"); m.className = "menu"; m.dataset.how = how; b.append(m); }
    if (!$(".looks", m)) {
      m.classList.add("lookm"); m.innerHTML = '<p class="fine">风格</p><div class="pick looks" role="group" aria-label="风格">' + STYLES.map(function (s) {
        return '<button type="button" data-look="style" data-v="' + s[0] + '"><i class="mini mini-' + s[0] + '"></i><span class="nm">' + s[1] + PEN.replace("<svg ", '<svg preserveAspectRatio="none" ') + "</span></button>";
      }).join("") + '</div><p class="fine">明暗</p><div class="pick modes" role="group" aria-label="明暗"><i class="knob"></i>' + MODES.map(function (s) { return '<button type="button" data-look="mode" data-v="' + s[0] + '">' + icon(s[2]) + "<span>" + s[1] + "</span></button>"; }).join("") + "</div>";
    }
    $$("[data-look]", m).forEach(function (x) { x.setAttribute("aria-pressed", look[x.dataset.look] === x.dataset.v); });
    $(".modes", m).style.setProperty("--i", MODES.findIndex(function (s) { return s[0] === look.mode; }));
  }

  /* 状态变化协调、断网核对与后台提醒 */
  function resolveUncertain(next) {
    var u = NET.uncertain(); if (!u) return;
    var qz = next && next.quiz; NET.uncertain(null); syncStrip();
    if (!qz || qz.id !== u.quizId) return;
    if (u.kind === "answer") {
      var hit = findItem(qz, u.key);
      if (hit && hit.q.st !== "todo") { NET.clearDraft(NET.topic(), u.quizId, u.key); if (S.page === "quiz") { if (u.qtype === "essay") advanceAfterAnswer(qz, "remote"); else showJudgedCurrent(qz, u.key, "remote", false); } }
      else if (S.page === "quiz") mainBtn();
    } else if (u.kind === "fix") {
      var fHit = null; (qz.concepts || []).forEach(function (c) { (c.fixes || []).forEach(function (f) { if (f.key === u.key) fHit = f; }); });
      if (fHit && fHit.st !== "todo") NET.clearDraft(NET.topic(), u.quizId, u.key + ".fix");
      else { var sec = $('.fix[data-fkey="' + CSS.escape(u.key) + '"]'), b = sec && $('[data-do="sendfix"]', sec), ta = sec && $("textarea", sec); if (b) { b.disabled = false; $(".act", b).textContent = "提交订正"; } if (ta) ta.readOnly = false; }
    }
  }
  function checkNotes(next, prev) {
    if (!prev || !next || prev.topic !== next.topic) return;
    var pq = prev.quiz, nq = next.quiz, pd = prev.drill, nd = next.drill;
    if (pq && nq && pq.id === nq.id) { if (pq.st === "making" && nq.st === "ask") note("quiz", "题出好了"); else if ((pq.grading && !nq.grading) || (pq.st === "settle" && nq.st === "done")) note("quiz", "批好了"); }
    if (nd && (!pd || pd.id === nd.id)) { if (nd.st === "passed" && (!pd || pd.st !== "passed")) note("drill", "对局通关了"); else if (nd.st === "turn" && pd && (nd.q !== pd.q || pd.st === "wait")) note("drill", "对局有新一问"); }
    if ((prev.making && !next.making && (next.batches || []).length > (prev.batches || []).length) || (prev.gaps || []).some(function (pg) { var ng = pg.since && (next.gaps || []).find(function (x) { return x.id === pg.id; }); return ng && !ng.since && ng.st === "made"; })) note("practice", "新题出好了");
  }
  function onState(next, prev, reason) {
    updateTopicLabel(); counts();
    if (reason === "topic") {
      KEEP = {}; T = null; Q.quizId = Q.key = SO.quizId = ""; Q.phase = "ask"; Q.wantStart = false;
      if (ARC.onTopic) ARC.onTopic(); page.dataset.how = "none"; (ARC.pages[S.page] || ARC.pages.today)(); page.scrollTop = 0; sync(true); return;
    }
    if (!prev) { page.dataset.how = "key"; (ARC.pages[S.page] || ARC.pages.today)(); sync(true); return; }
    var clientChanged = !!(prev.client && next && next.client && (prev.client.id !== next.client.id || prev.client.prefix !== next.client.prefix || prev.client.mode !== next.client.mode));
    if (clientChanged) {
      delete KEEP.drill;
      var cm = $(".connbox .menu"); if (cm) { cm.innerHTML = connMenuHtml(); tick(); }
      if (T && T.root && T.root.isConnected) $$('.turn[data-by="claude"] .who', T.root).forEach(function (w) { w.textContent = clientLabel(); });
    }
    resolveUncertain(next); checkNotes(next, prev);
    if (ARC.refresh[S.page]) ARC.refresh[S.page](next, prev, reason);
  }

  /* 统一事件 */
  function startQuiz(focusCid) {
    var body = { topic: NET.topic(), size: S.pick || 3 }; if (focusCid) body.focus = focusCid;
    Q.wantStart = false;
    NET.post("/api/quiz/start", body).then(function (r) {
      if (r.ok) { clearCustomStrip(); if (location.hash === "#quiz") go("quiz"); else location.hash = "quiz"; }
      else if (r.msg && r.code !== "moved") setCustomStrip("wait", "misconceived", esc(r.msg));
    });
  }
  function quizAct(path, body, after) {
    Q.busy = true;
    return NET.post(path, body).then(function (r) {
      Q.busy = false;
      if (r.ok) after(r); else if (r.msg && r.code !== "moved") setCustomStrip("bad", "misconceived", esc(r.msg));
    });
  }
  function copyText(txt, b) {
    var ac = $(".act", b), was = b.dataset.was = b.dataset.was || ac.textContent, okMsg = b.dataset.done || "已复制";
    var done = function (msg) { ac.textContent = msg; setTimeout(function () { ac.textContent = was; }, 4000); play(b); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { done(okMsg); }, function () { done("复制失败，请手选"); });
    } else done("请手动复制");
  }

  document.addEventListener("click", function (e) {
    if (e.detail === 0) how = "key";
    var t = e.target, x;
    if ((x = t.closest("[data-look]"))) return setLook(x.dataset.look, x.dataset.v, x);
    if (t.closest(".look")) { var was = $(".lookbox .menu"); pop($(".lookbox"), ""); menu(!was); return; }
    if (t.closest(".conn")) return connMenu(); if (t.closest(".topic")) return topicMenu();
    if ((x = t.closest("[data-topic]"))) { $$(".menu").forEach(function (m) { m.remove(); }); return NET.switchTopic(x.dataset.topic); }
    if ((x = t.closest("[data-copy-last]"))) return copyText(lastCopyText, x);
    if ((x = t.closest("[data-copy]"))) return copyText(x.dataset.copy, x);
    if (!t.closest(".menu") || t.closest(".mi")) $$(".menu").forEach(function (m) { m.remove(); });
    for (var pi = 0; pi < ARC.clicks.length; pi++) if (ARC.clicks[pi](t, how)) return;
    if ((x = t.closest("[data-go]"))) { var d = x.dataset.go; if (location.hash === "#" + d) go(d); else location.hash = d; return; }
    if ((x = t.closest("[data-pick]"))) {
      S.pick = +x.dataset.pick; $$("[data-pick]").forEach(function (b) { b.setAttribute("aria-pressed", b === x); }); play(x.parentNode);
      var bn = $(".bign");
      if (bn) { bn.textContent = S.pick; play(bn); var inf = $(".under .btn.big .info"); if (inf) inf.textContent = "约 " + S.pick * 2 + " 分钟"; }
      else { var st = NET.state(), se = $(".hero .say"); if (se) se.textContent = st && st.today && st.today.main === "first" ? statusRows(st).reduce(function (a, b) { return a + b[2]; }, 0) + " 个概念都没测过，先做 " + S.pick + " 个" : "今天先做 " + S.pick + " 个概念"; }
      return;
    }
    if ((x = t.closest(".opt"))) return pick(+x.dataset.i);
    if (t.closest("#main")) return main();
    if ((x = t.closest("[data-star]"))) {
      var cid = x.dataset.star, on = x.getAttribute("aria-pressed") !== "true";
      x.setAttribute("aria-pressed", on); x.innerHTML = icon("star", on ? "solid" : "") + "<span>" + (on ? "重点" : "标为重点") + "</span>"; x.dataset.pop = "1";
      return NET.post("/api/star", { topic: NET.topic(), cid: cid, on: on });
    }
    if ((x = t.closest(".srow[data-row]"))) return openRow(x.dataset.row);
    if (t.closest(".chip")) { var n = T && T.unread[0]; if (n && G(".flow")) G(".flow").scrollTop = Math.max(0, n.offsetTop - 14); return seen(); }
    if ((x = t.closest("[data-do]"))) {
      var k = x.dataset.do, qz = NET.state() && NET.state().quiz;
      if (k === "startquiz" || k === "begin") return startQuiz(null);
      if (k === "stop" && qz) return quizAct("/api/quiz/stop", { quiz: qz.id }, function () { Q.key = ""; Q.phase = "ask"; root.dataset.dir = "fwd"; swap(function () { mood(null); settle(); counts(); }, "page"); });
      if ((k === "skip" || k === "drop") && qz && Q.key) return quizAct("/api/quiz/" + k, { quiz: qz.id, key: Q.key }, function (r) { Q.key = (r.state && r.state.quiz && r.state.quiz.order && r.state.quiz.order[0]) || ""; Q.phase = "ask"; page.dataset.how = how; quiz(); });
      if (k === "teach" && qz && Q.key) { var hit = findItem(qz, Q.key); if (hit) ask("直接讲这个概念？", "这个概念这次不算通过，会记一条漏洞，剩下的题也不用做了，下次重新出。", "讲给我听", function () { quizAct("/api/quiz/teach", { quiz: qz.id, cid: hit.c.id }, function () { Q.key = "teach:" + hit.c.id; Q.phase = "sum"; quiz(); }); }); return; }
      if (k === "now" && qz) { x.disabled = true; return NET.post("/api/quiz/grade", { quiz: qz.id }).then(function (r) { if (!r.ok && r.code !== "moved") { x.disabled = false; if (r.msg) setCustomStrip("bad", "misconceived", esc(r.msg)); } }); }
      if (k === "quit" && qz) return ask("放弃本组？", "已经交的题照样算数，没答的不记。", "放弃本组", function () { quizAct("/api/quiz/quit", { quiz: qz.id }, function () { Q.key = ""; Q.phase = "ask"; if (S.page === "today") today(); else go("today"); }); });
      if (k === "fix" && qz) { var fst = (qz.concepts || []).find(cNeedsFix); if (fst) openRow(fst.id, true); return; }
      if (k === "sendfix") return sendFix(x.dataset.fkey);
      if (k === "nofix" && qz) return NET.post("/api/quiz/nofix", { quiz: qz.id, cid: x.dataset.cid });
      if (k === "again") { Q.wantStart = true; Q.key = ""; Q.phase = "ask"; page.textContent = ""; mood(null); return startCard(); }
      if (k === "unfold" && T && T.root) { var on2 = T.root.classList.toggle("full"); x.setAttribute("aria-expanded", on2); $(".act", x).textContent = on2 ? "收起原题" : "展开原题"; return; }
    }
  });

  document.addEventListener("input", function (e) {
    if (!e.target.matches("textarea")) return;
    preview(e.target);
    var dk = e.target.dataset.dk, qz = NET.state() && NET.state().quiz;
    if (dk && qz) NET.setDraft(NET.topic(), qz.id, dk, e.target.value, true);
  });

  document.addEventListener("keydown", function (e) {
    if (e.isComposing || composing || e.keyCode === 229) return;
    if (e.key === "Escape") $$(".menu").forEach(function (m) { m.remove(); });
    for (var pi = 0; pi < ARC.keys.length; pi++) if (ARC.keys[pi](e)) return;
    var ta = e.target.matches("textarea,input"), cmd = e.metaKey || e.ctrlKey;
    if (e.key === "Enter") {
      if (e.repeat) { if (S.page === "quiz" || e.target.closest(".fix")) e.preventDefault(); return; }
      var fx = e.target.closest(".fix");
      if (fx && e.target.matches("textarea")) { if (e.shiftKey && e.target.rows > 1) return; e.preventDefault(); return sendFix(fx.dataset.fkey); }
      if (S.page === "quiz" && page.classList.contains("p-quiz")) {
        if (e.shiftKey && e.target.matches("textarea") && e.target.rows > 1) return;
        if (!ta && e.target.closest("button,a") && !e.target.closest("#main,.opt")) return;
        e.preventDefault(); return main();
      }
    }
    if (!ta && !cmd && S.page === "quiz" && Q.phase === "ask" && /^[1-4]$/.test(e.key)) pick(+e.key - 1);
  });

  addEventListener("hashchange", function () { go(location.hash.slice(1) || "today"); });
  addEventListener("resize", function () { moveInk(); sync(); });

  Object.assign(ARC, {
    NET: NET, S: S, $: $, $$: $$, esc: esc, md: md, mdInline: mdInline, rich: mdInline, plainTex: plainTex, shortDate: shortDate,
    icon: icon, btn: btn, row: row, mark: mark, reveal: reveal, go: go, page: page, app: app, strip: strip,
    setCustomStrip: setCustomStrip, clearCustomStrip: clearCustomStrip, note: note, ask: ask, pop: pop, tick: tick, mood: mood,
    sbar: sbar, counts: counts, keep: KEEP, turnEl: turnEl, statusRows: statusRows, startQuiz: startQuiz,
    how: function (h) { if (h) how = h; return how; }, swap: swap, toggle: toggle, sync: sync, ensure: ensure, play: play, roll: roll, one: one,
    clientLabel: clientLabel, isManual: isManual, isQueued: isQueued, sayContinue: sayContinue, skillCmd: skillCmd,
    resetDrill: function () { T = null; delete KEEP.drill; }
  });
  Object.assign(ARC.pages, { today: today, quiz: quiz, drill: drill });
  ARC.start = function () {
    applyLook(); go(location.hash.slice(1) || "today", "key"); root.classList.add("ready");
    NET.start({ onState: onState, onConn: conn, onDraft: updateSaved, onTick: tick, isDrill: function () { return S.page === "drill" && page.classList.contains("p-drill"); } });
  };
  if (document.fonts) document.fonts.ready.then(moveInk);
})();
