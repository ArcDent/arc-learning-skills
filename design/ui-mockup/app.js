/* 学习工作台样式稿核心：单风格口试、安全 Markdown 与 KaTeX 渲染、明暗模式、五态 View Transition、今天、问答、结算与对局。 */
(function () {
  "use strict";
  var ARC = window.ARC = { pages: {}, clicks: [], keys: [] };
  var D = window.DATA, root = document.documentElement, app = document.getElementById("app");
  var $ = function (s, n) { return (n || document).querySelector(s); }, $$ = function (s, n) { return [].slice.call((n || document).querySelectorAll(s)); };

  /* ---------- 安全转义、KaTeX 与 Markdown 渲染 ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trimDot(s) { return String(s == null ? "" : s).replace(/[。\.]+$/, ""); }
  function tex(s, block, raw) {
    try { return katex.renderToString(s, { displayMode: !!block, throwOnError: true, strict: false }); }
    catch (e) { return esc(raw != null ? raw : s); }
  }
  /* 仅不可拆原子巨块包 .eq-in；常规行内公式保持原生 inline 允许在顶级运算符处折行 */
  function isAtomicWide(src) {
    if (/\\begin\{|\\displaystyle|\\underbrace|\\overbrace/.test(src)) return true;
    if (src.length > 36 && !/[+\-=,]|\\(?:le|ge|neq|ne|to|approx)\b/.test(src)) return true;
    return false;
  }
  function mdInline(s) {
    var toks = [];
    var out = String(s == null ? "" : s).replace(/\0/g, "").replace(/(\$\$[\s\S]+?\$\$|\$(?!\$)(?:\\\$|[^$\n])+\$|`[^`\n]+`)/g, function (m) {
      var i = toks.length;
      if (m.slice(0, 2) === "$$") toks.push({ html: '<span class="eq">' + tex(m.slice(2, -2), true, m) + "</span>", keep: false });
      else if (m.charAt(0) === "$") {
        var src = m.slice(1, -1), rendered = tex(src, false, m);
        var html = isAtomicWide(src) ? '<span class="eq-in">' + rendered + "</span>" : rendered;
        toks.push({ html: html, keep: src.length <= 24 && !isAtomicWide(src) });
      } else toks.push({ html: "<code>" + esc(m.slice(1, -1)) + "</code>", keep: false });
      return "\0T" + i + "\0";
    });
    out = esc(out)
      .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^\w*])\*([^*\n]+?)\*(?=[^\w*]|$)/g, "$1<em>$2</em>")
      .replace(/\n/g, "<br>");
    /* 短行内公式后紧跟单个闭标点时包 .k-keep 防行首孤立标点 */
    out = out.replace(/\0T(\d+)\0([，。、；：！？）》」』.,;:!?)])/g, function (m, idx, p) {
      var tk = toks[+idx];
      return tk && tk.keep ? '<span class="k-keep">' + tk.html + p + "</span>" : (tk ? tk.html : "") + p;
    });
    return out.replace(/\0T(\d+)\0/g, function (_, idx) { return toks[+idx] ? toks[+idx].html : ""; });
  }
  /* 表格按行拆列时跳过 $...$ / $$...$$ 公式与 `...` 代码内的竖线（如 $|n\rangle$、$\langle n|\cdot|n\rangle$） */
  function splitTableRow(ln) {
    var s = ln.trim().replace(/^\|/, "").replace(/\|$/, "");
    var out = [], cur = "", inMath = 0, inCode = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === "\\" && i + 1 < s.length) {
        if (!inMath && !inCode && s[i + 1] === "|") { cur += "|"; i++; continue; }
        cur += ch + s[i + 1]; i++; continue;
      }
      if (!inMath && ch === "`") { inCode = !inCode; cur += ch; continue; }
      if (!inCode && ch === "$") {
        if (s[i + 1] === "$") { inMath = inMath === 2 ? 0 : (inMath === 0 ? 2 : inMath); cur += "$$"; i++; continue; }
        if (inMath !== 2) inMath = inMath === 1 ? 0 : 1;
        cur += ch; continue;
      }
      if (!inMath && !inCode && ch === "|") { out.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    out.push(cur.trim());
    return out;
  }
  function parseTable(lines) {
    var head = splitTableRow(lines[0]), rows = lines.slice(2).map(splitTableRow);
    return '<div class="mdt-wrap"><table class="mdt"><thead><tr>' + head.map(function (c) { return "<th>" + mdInline(c) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.map(function (r) { return "<tr>" + head.map(function (_, i) { return "<td>" + mdInline(r[i] || "") + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  }
  function md(s, wrap) {
    var lines = String(s == null ? "" : s).replace(/\r\n?/g, "\n").split("\n"), out = [], i = 0;
    function listAt(indent) {
      var first = lines[i], ordered = /^\s*\d+\.\s+/.test(first), tag = ordered ? "ol" : "ul", html = "<" + tag + ">";
      while (i < lines.length) {
        var m = lines[i].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (!m) break;
        var sp = m[1].length, isOrd = /\d+\./.test(m[2]);
        if (sp < indent || (sp === indent && isOrd !== ordered)) break;
        if (sp > indent) { html = html.replace(/<\/li>$/, "") + listAt(sp) + "</li>"; continue; }
        html += "<li>" + mdInline(m[3]) + "</li>"; i++;
      }
      return html + "</" + tag + ">";
    }
    while (i < lines.length) {
      var ln = lines[i];
      if (!ln.trim()) { i++; continue; }
      if (/^```/.test(ln.trim())) {
        var code = []; i++;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { code.push(lines[i]); i++; }
        if (i < lines.length) i++;
        out.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>"); continue;
      }
      var hm = ln.match(/^(#{1,3})\s+(.*)$/);
      if (hm) { out.push('<div class="mdh mdh-' + hm[1].length + '">' + mdInline(hm[2]) + "</div>"); i++; continue; }
      if (/^>\s?/.test(ln)) {
        var q = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, "")); i++; }
        out.push('<blockquote class="mdq">' + mdInline(q.join("\n")) + "</blockquote>"); continue;
      }
      if (/^\s*\|/.test(ln) && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
        var tbl = [ln, lines[i + 1]]; i += 2;
        while (i < lines.length && /^\s*\|/.test(lines[i])) { tbl.push(lines[i]); i++; }
        out.push(parseTable(tbl)); continue;
      }
      if (/^\s*([-*+]|\d+\.)\s+/.test(ln)) { out.push(listAt(ln.match(/^(\s*)/)[1].length)); continue; }
      if (/^\$\$/.test(ln.trim())) {
        var blk = [ln]; i++;
        if (!/\$\$\s*$/.test(ln.trim()) || ln.trim() === "$$") {
          while (i < lines.length) { blk.push(lines[i]); if (/\$\$\s*$/.test(lines[i].trim())) { i++; break; } i++; }
        }
        out.push('<div class="mdp">' + mdInline(blk.join("\n")) + "</div>"); continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>\s?|```|\s*([-*+]|\d+\.)\s|\s*\|)/.test(lines[i])) {
        para.push(lines[i]); i++;
      }
      out.push('<div class="mdp">' + mdInline(para.join("\n")) + "</div>");
    }
    var body = out.join("");
    return wrap ? '<div class="md-body">' + body + "</div>" : body;
  }
  /* 白名单剥离练习题参考答案头部重复元信息与 ## 题目，绝不盲切首个 ## 之前 */
  function stripAnswerMeta(raw) {
    var lines = String(raw == null ? "" : raw).replace(/\r\n?/g, "\n").split("\n"), i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    var start = i;
    if (i < lines.length && /^#\s+/.test(lines[i])) i++;
    while (i < lines.length && (!lines[i].trim() || /^[-*]\s*(日期|考点|难度|题型|认知层级|来源|编号|关联概念)[：:]/.test(lines[i].trim()))) i++;
    if (i < lines.length && /^##\s*题目\s*$/.test(lines[i].trim())) {
      i++;
      while (i < lines.length && !/^##\s+/.test(lines[i].trim())) i++;
    }
    var rest = lines.slice(i).join("\n").trim();
    return rest || lines.slice(start).join("\n").trim();
  }

  /* 填空公式快捷转义（纯中文或纯英文普通词绝不误排为数学斜体） */
  var GREEK = "alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|Gamma|Delta|Theta|Lambda|Xi|Sigma|Phi|Psi|Omega";
  function toTex(t) {
    var roots = [], A = "\\w.\\ue000-\\uf8ff", W = "[" + A + "]+(?:[\\^_]\\{[^{}]*\\}[" + A + "]*)*", M = "(?:[ " + A + "]|[\\^_]\\{[^{}]*\\})*", G = "\\(([^()]*)\\)", DN = "(?:" + G + "|(" + W + ")(?![" + A + "({^]))";
    return t.replace(/sqrt\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g, function (_, x) { roots.push("\\sqrt{" + toTex(x) + "}"); return String.fromCharCode(0xdfff + roots.length); })
      .replace(/\^\(([^()]*)\)/g, "^{$1}")
      .replace(new RegExp("([\\^_])(-?(?:\\d+(?:\\.\\d+)?|[\\ue000-\\uf8ff]|(?:hbar|omega|" + GREEK + "|[a-zA-Z])(?![a-zA-Z])))", "g"), "$1{$2}")
      .replace(new RegExp("(^|[^a-zA-Z])" + G + "\\/" + DN, "g"), function (_, a, n, d, w) { return a + "\\dfrac{" + n + "}{" + (d == null ? w : d) + "}"; })
      .replace(new RegExp("(" + M + "(?:hbar|pi)" + M + "|" + W + ")\\/" + DN, "g"), function (_, n, d, w) { return "\\dfrac{" + n + "}{" + (d == null ? w : d) + "}"; })
      .replace(/hbar/g, "\\hbar ").replace(/omega/g, "\\omega ")
      .replace(new RegExp("(^|[^a-zA-Z\\\\])(" + GREEK + ")(?![a-zA-Z])", "g"), "$1\\$2 ")
      .replace(/[\ue000-\uf8ff]/g, function (c) { return roots[c.charCodeAt(0) - 0xe000] || c; });
  }
  function isPlainWord(t) { return /^[a-zA-Z]{2,}(?:\s+[a-zA-Z]+)*$/.test(t) && toTex(t) === t; }
  function plainTex(s) {
    var t = String(s == null ? "" : s).trim(); if (!t) return "";
    if (/\$/.test(t)) return mdInline(t);
    if (t.length > 200 || /[\u4e00-\u9fff]/.test(t) || isPlainWord(t)) return esc(t);
    return tex(/\\/.test(t) ? t : toTex(t).replace(/\(/g, "\\left(").replace(/\)/g, "\\right)"), false, t);
  }
  function texPreview(s) {
    var t = String(s == null ? "" : s).trim();
    if (!t || isPlainWord(t)) return "";
    var h = plainTex(t);
    return h === esc(t) || (!/[$\\^_]/.test(t) && toTex(t) === t) ? "" : h;
  }

  /* ---------- 单色线条图标 ---------- */
  var P = {
    untested: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/>',
    pending: '<circle cx="8" cy="8" r="5.8"/><path d="M8 4.6V8l2.4 1.6"/>',
    mastered: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M5 8.2l2.2 2.2L11.2 6"/>',
    misconceived: '<path d="M8 2.2 14.2 13H1.8z"/><path d="M8 6.4v3.2M8 11.3v.1"/>',
    check: '<path pathLength="1" d="M3 8.6l3.2 3.2L13 4.8"/>',
    cross: '<path pathLength="1" d="M4 4l8 8"/><path pathLength="1" d="M12 4l-8 8"/>',
    star: '<path pathLength="1" d="M8 1.9l1.9 3.9 4.2.6-3 3 .7 4.2L8 11.6l-3.8 2 .7-4.2-3-3 4.2-.6z"/>',
    image: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2.4 11.4l3.4-3.2 2.4 2.2 2-1.8 3.4 3"/><circle cx="10.6" cy="6" r="1"/>',
    unlink: '<path d="M9 5.2l.9-.9a2.6 2.6 0 0 1 3.7 3.7l-1.4 1.4M7 10.8l-.9.9a2.6 2.6 0 0 1-3.7-3.7l1.4-1.4M2.6 2.6l10.8 10.8"/>',
    search: '<circle cx="7" cy="7" r="4.4"/><path d="M10.4 10.4 14 14"/>',
    more: '<path d="M3.5 8h.1M8 8h.1M12.5 8h.1" stroke-width="2.4"/>',
    out: '<path d="M8 2.5v7M5 6.8l3 3 3-3M3 12.8h10"/>',
    link: '<path d="M6.6 9.4l2.8-2.8M7 4.8l1.3-1.3a2.9 2.9 0 0 1 4.1 4.1L11 9M9 11.2l-1.3 1.3a2.9 2.9 0 0 1-4.1-4.1L5 7"/>',
    down: '<path d="M4 6l4 4 4-4"/>',
    right: '<path d="M6 4l4 4-4 4"/>',
    sun: '<circle cx="8" cy="8" r="3"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"/>',
    moon: '<path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z"/>',
    chat: '<path d="M2.4 3.4h11.2v7.6H7.4l-2.9 2.6V11H2.4z"/>',
    lock: '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2"/>',
    mode: '<circle cx="8" cy="8" r="5.8"/><path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" fill="currentColor" stroke="none"/>'
  };
  function icon(n, c) { return '<svg class="i i-' + n + " " + (c || "") + '" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' + P[n] + "</svg>"; }

  /* ---------- 状态 ---------- */
  function fresh() {
    return {
      at: 0, queue: [[1, 0], [1, 1], [2, 0], [2, 1], [2, 2]], sel: -1, phase: "ask", ans: {}, late: {}, taught: {},
      wait: 1, settled: false, essay: null, fixesDone: {}, fixesWait: {}, nofix: false, started: true, autoFix: false, qKey: "", wasDisabled: true
    };
  }
  var S = Object.assign({ page: "today", star: { "D-041": true }, pick: 3, client: "claude", manual: false, isExport: false, newDrillBanner: false }, fresh());
  var how = "pointer", composing = false, timers = [], lastMenuBtn = null, lastDlgBtn = null;
  var calm = matchMedia("(prefers-reduced-motion: reduce)"), finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  addEventListener("pointerdown", function () { how = "pointer"; }, true);
  addEventListener("keydown", function () { how = "key"; }, true);
  addEventListener("compositionstart", function () { composing = true; });
  addEventListener("compositionend", function () { composing = false; });
  function later(f, ms) { timers.push(setTimeout(f, ms)); }
  function clientLabel() { return S.client === "codex" ? "Codex" : S.client === "agy" ? "AGY" : "Claude"; }
  function cmdPrefix() { return S.client === "codex" ? "$" : "/"; }
  function skillCmd(name, arg) { return cmdPrefix() + name + (arg ? " " + arg : ""); }
  function sayContinue() { return "回 " + clientLabel() + " 对话里说一声「继续」"; }

  function cur() { return S.queue[Math.min(S.at, S.queue.length - 1)]; }
  function concept() { return D.concepts[cur()[0]]; }
  function question() { return concept().qs[cur()[1]]; }
  function akey() { return concept().id + cur()[1]; }
  function left() { return S.settled ? 0 : S.queue.length - S.at - (S.phase === "ask" ? 0 : 1); }
  function part(i) { var c = D.concepts[i]; if (c.done || S.taught[i]) return 1; return c.qs.filter(function (q, n) { return S.ans[c.id + n]; }).length / c.qs.length; }
  function d36Fixes() { return D.concepts[1].fixes || []; }
  function d36NeedsFix() { return !!(S.ans["D-0360"] && !S.ans["D-0360"].ok); }
  function d36TodoCount() {
    if (!d36NeedsFix() || S.nofix) return 0;
    return d36Fixes().filter(function (_, idx) { return !S.fixesDone[idx] && !S.fixesWait[idx]; }).length;
  }
  function d36AllFixed() {
    return d36NeedsFix() && !S.nofix && d36Fixes().every(function (_, idx) { return !!S.fixesDone[idx]; });
  }

  /* ---------- 顶栏与骨架 ---------- */
  var ALL_TABS = [["today", "今天"], ["quiz", "问答"], ["drill", "对局"], ["practice", "练习"], ["gaps", "漏洞"], ["concepts", "概念"]];
  var EXPORT_TABS = [["today", "今天"], ["drill", "对局"], ["gaps", "漏洞"], ["concepts", "概念"]];
  function activeTabs() { return S.isExport ? EXPORT_TABS : ALL_TABS; }
  function btn(cls, act, info, attr) { return '<button type="button" class="btn ' + cls + '" ' + (attr || "") + '><span class="act">' + act + "</span>" + (info ? '<span class="info">' + info + "</span>" : "") + "</button>"; }

  function buildChrome() {
    app.toggleAttribute("data-export", !!S.isExport);
    app.innerHTML = '<header class="top"><div class="topicbox"><button class="topic" type="button" title="' + esc(D.topic) + '" aria-expanded="false"><span>' + esc(D.topic) + "</span>" + icon("down") + '</button></div>' +
      '<nav class="tabs" aria-label="页面"><i class="ink"></i>' +
      activeTabs().map(function (t) { return '<a class="tab" href="#' + t[0] + '" data-tab="' + t[0] + '"><span>' + t[1] + '</span><b class="n" hidden></b></a>'; }).join("") +
      '</nav><div class="connbox"><button class="conn" type="button" aria-expanded="false"></button></div><div class="lookbox"><button class="look" type="button" aria-label="明暗模式" aria-expanded="false">' + icon(modeIcon()) + "</button></div></header>" +
      '<div class="strip" hidden></div><div class="page" id="page"></div>';
    page = $("#page");
    ARC.page = page;
    updateLookBtn();
  }
  var page = null;

  /* 亚像素三维定位，支持瞬移（resize / 角标 / 断点 / 字体）与切页滑行 */
  function moveInk(instant) {
    var t = $(".tab[aria-current]"), tabs = $(".tabs"), k = $(".ink");
    if (!t || !tabs || !k) return;
    var tr = t.getBoundingClientRect(), br = tabs.getBoundingClientRect();
    if (!tr.width) return;
    if (instant) k.classList.add("instant");
    k.style.setProperty("--x", (tr.left - br.left) + "px");
    k.style.setProperty("--y", (tr.top - br.top) + "px");
    k.style.setProperty("--w", tr.width + "px");
    k.style.setProperty("--h", tr.height + "px");
    if (instant) { void k.offsetWidth; requestAnimationFrame(function () { k.classList.remove("instant"); }); }
  }
  function counts() {
    var n = S.isExport ? {} : {
      quiz: S.settled ? d36TodoCount() : left(),
      drill: ARC.idle ? 0 : 1,
      gaps: D.gapsAll.filter(function (g) { return g.st !== "done"; }).length
    };
    $$(".tab").forEach(function (t) { var b = $(".n", t), v = n[t.dataset.tab]; b.textContent = v || ""; b.hidden = !v; });
    moveInk(true);
  }

  /* ---------- 五态 View Transition（废除静默吞路由锁，键鼠双打断） ---------- */
  var run = null, afterQueue = [];
  function flushAfterVT() { var q = afterQueue.splice(0); q.forEach(function (fn) { fn(); }); }
  function afterVT(fn) { if (run && root.dataset.vt) afterQueue.push(fn); else fn(); }
  function swap(f, kind, h) {
    if (run) { try { run.skipTransition(); } catch (e) {} run = null; delete root.dataset.vt; }
    if ((h || how) !== "pointer" || !document.startViewTransition || calm.matches || document.hidden || !root.classList.contains("ready")) {
      f(); flushAfterVT(); return;
    }
    root.dataset.vt = kind;
    root.style.setProperty("--opt-step", kind === "q" ? "35ms" : "45ms");
    var v = run = document.startViewTransition(function () {
      try { f(); } catch (err) { console.error(err); }
    });
    var no = function () {};
    v.ready.catch(no);
    v.updateCallbackDone.catch(no);
    v.finished.catch(no).then(function () {
      if (run === v) { run = null; delete root.dataset.vt; flushAfterVT(); }
    });
  }
  var cut = false, cutTimer = 0;
  function skipActiveVT() { if (run && root.dataset.vt) { try { run.skipTransition(); } catch (e) {} return true; } return false; }
  addEventListener("pointerdown", function () {
    cut = skipActiveVT();
    if (cut) { clearTimeout(cutTimer); cutTimer = setTimeout(function () { cut = false; }, 120); }
  }, true);
  addEventListener("pointercancel", function () { cut = false; }, true);
  addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229 || /^(Shift|Control|Alt|Meta|CapsLock)$/.test(e.key)) return;
    skipActiveVT();
  }, true);
  document.addEventListener("click", function (e) {
    if (!cut) return; cut = false;
    if (e.target !== app && e.target !== root && e.target !== page) return;
    var n = document.elementFromPoint(e.clientX, e.clientY);
    if (!n || n === app || n === page || !app.contains(n)) return;
    e.stopImmediatePropagation();
    var link = n.closest('a[href^="#"]');
    if (link) { how = "pointer"; var target = link.getAttribute("href").slice(1); if (location.hash === "#" + target) go(target, "pointer"); else location.hash = target; return; }
    var f = n.closest("input, textarea, select");
    if (f) f.focus();
    else n.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: e.clientX, clientY: e.clientY }));
  }, true);

  /* 公式展开防闪帧：先以 data-how="prep" 插入排版，次帧 rAF 起播 */
  function revealPrep(n, h) {
    if (!n) return;
    var mode = h || how;
    if (mode !== "pointer" || calm.matches) { n.dataset.how = "none"; return; }
    n.dataset.how = "prep";
    requestAnimationFrame(function () { if (n.isConnected) n.dataset.how = "pointer"; });
  }
  function one() { return getComputedStyle(page).getPropertyValue("--one").trim(); }
  function shut(it) { it.removeAttribute("data-open"); var sr = $(".srow", it); if (sr) sr.setAttribute("aria-expanded", "false"); }
  function toggle(b, keep) {
    var it = b.closest(".item"), m = one();
    if (it.hasAttribute("data-open")) { if (!keep && m !== "fixed") shut(it); return false; }
    if (m) $$(".item[data-open]", page).forEach(shut);
    it.setAttribute("data-open", ""); b.setAttribute("aria-expanded", "true"); return true;
  }
  function openAny(b, h) { if (b.dataset.row != null) openRow(+b.dataset.row, false, h); else ARC.openItem(b, h); }
  function sync(first) {
    var m = one(), on = $$(".item[data-open]", page); if (!m) return;
    if (m === "fixed") on.slice(1).forEach(shut);
    if (!on.length && (first || m === "fixed")) {
      var b = $(".srow[data-first]", page) || $(".item > .srow, .item .cbtn", page);
      if (b) openAny(b, "none");
    }
  }
  function play(n, h) { if (!n) return; n.dataset.how = ""; void n.offsetWidth; n.dataset.how = h || how; }

  /* ---------- 路由与舞台青色调度 ---------- */
  var KEEP = {}, moodTimer = 0;
  function mood(ok, from) {
    clearTimeout(moodTimer);
    if (from && from.getBoundingClientRect) {
      var r = from.getBoundingClientRect();
      app.style.setProperty("--rx", (r.left + r.width / 2) + "px");
      app.style.setProperty("--ry", (r.top + r.height / 2) + "px");
    } else if (ok === true) {
      app.style.setProperty("--rx", "50%"); app.style.setProperty("--ry", "60%");
    }
    if (ok !== true) { app.dataset.mood = ok === false ? "bad" : ""; return; }
    if (calm.matches) { app.dataset.mood = "ok"; return; }
    /* 同帧清空后再设 ok 会被浏览器合并跳过扩散，借助 VT ready 或下一帧激发 */
    var trigger = function () {
      if (app.dataset.mood === "ok") return;
      requestAnimationFrame(function () { app.dataset.mood = "ok"; });
    };
    if (run && root.dataset.vt && root.dataset.vt !== "look") run.ready.then(trigger, trigger);
    else trigger();
  }

  function closeMenus(restoreFocus) {
    var had = !!$(".menu");
    $$(".menu").forEach(function (m) { m.remove(); });
    $$('[aria-expanded="true"]').forEach(function (b) {
      if (b.closest(".topicbox, .connbox, .lookbox, .morebox")) b.setAttribute("aria-expanded", "false");
    });
    if (had && restoreFocus && lastMenuBtn && lastMenuBtn.isConnected) { lastMenuBtn.focus(); lastMenuBtn = null; }
    return had;
  }

  function go(p, h) {
    closeMenus(false);
    h = h || how;
    var tabs = activeTabs();
    if (!tabs.some(function (t) { return t[0] === p; })) p = "today";
    var at = function (x) { return tabs.findIndex(function (t) { return t[0] === x; }); };
    root.dataset.dir = at(p) < at(S.page) ? "back" : "fwd";
    if (page.firstChild) swap(function () { show(p, h); }, "page", h);
    else show(p, h);
  }
  function show(p, h) {
    if (S.page !== p && ((S.page === "quiz" && !S.settled && S.started) || (S.page === "drill" && T && T.root && T.root.isConnected)) && page.firstChild) {
      KEEP[S.page] = { nodes: [].slice.call(page.childNodes), phase: page.dataset.phase, kind: page.dataset.kind, top: ($(".body") || $(".flow") || page).scrollTop };
    }
    var k = KEEP[p]; if (p === "quiz" && S.settled) k = null; delete KEEP[p];
    S.page = p; app.dataset.page = p; app.dataset.how = h; mood(null);
    $$(".tab").forEach(function (t) { if (t.dataset.tab === p) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
    page.className = "page p-" + p; page.dataset.how = h;
    if (k) {
      page.replaceChildren.apply(page, k.nodes);
      page.dataset.phase = k.phase || ""; page.dataset.kind = k.kind || ""; page.dataset.how = "none";
      ($(".body") || $(".flow") || page).scrollTop = k.top;
      if (p === "drill") seen();
    } else {
      page.dataset.phase = page.dataset.kind = "";
      (ARC.pages[p] || ARC.pages.today)(h);
      page.scrollTop = 0;
    }
    var nt = $('[data-tab="' + p + '"]'); if (nt) delete nt.dataset.new;
    document.title = "学习工作台 · 样式稿";
    counts(); moveInk(false); sync(true);
  }

  /* ---------- 今天页基础骨架（pages.js 扩展多态） ---------- */
  function sbar() {
    return '<div class="sbar" role="img" aria-label="' + D.status.map(function (s) { return s[1] + s[2]; }).join("，") + '">' +
      D.status.map(function (s, i) { return '<i class="f-' + s[0] + '" style="flex-grow:' + s[2] + ";--i:" + i + '" title="' + s[1] + " " + s[2] + '"></i>'; }).join("") + "</div>";
  }
  function pickHtml() {
    return '<div class="pick num3" role="group" aria-label="做几个">' + [3, 5, 8].map(function (k) {
      return '<button type="button" data-pick="' + k + '" aria-pressed="' + (k === (S.pick || 3)) + '"><b class="num2">' + k + "</b> 个</button>";
    }).join("") + "</div>";
  }
  function today() {
    page.innerHTML = '<section class="hero"><p class="say">上次停在第 ' + (cur()[0] + 1) + ' 个概念</p><div class="acts">' +
      (S.isExport ? btn("p big", "看概念列表", "", 'data-go="concepts"') : btn("p big", "继续问答", "剩 " + left() + " 题", 'data-go="quiz"')) +
      (ARC.idle ? "" : btn("s", "看对局，第 2 步", "", 'data-go="drill"')) +
      (S.isExport ? "" : btn("t", "放弃本组", "", 'data-do="quit"')) +
      '</div><p class="fine due">另有 3 个到期复验，放进下一组。</p></section>' +
      '<div class="under"><section class="prog"><h2>进度</h2>' + sbar() + '<ul class="stats">' +
      D.status.map(function (s) { return '<li><a href="#concepts" class="stat" data-to="' + s[0] + '"><span class="c-' + s[0] + '">' + icon(s[0]) + '</span><span class="nm">' + s[1] + '</span><b class="num">' + s[2] + "</b></a></li>"; }).join("") +
      '</ul></section><section class="gapbox"><h2>还没补的漏洞</h2><ul class="rows"></ul></section>' +
      '<section class="recent"><h2>最近活动</h2><ul class="rows">' + D.acts.map(function (a, i) {
        var clickable = !S.isExport || a.to === "drill" || a.to === "concepts" || /^over:/.test(a.to || "");
        var tag = clickable ? "button" : "div";
        return '<li style="--i:' + i + '"><' + tag + (clickable ? ' type="button" data-act-to="' + esc(a.to || "") + '"' : " data-static") + ' class="actrow"><span class="k">' + esc(a.date) + '</span><span class="akind">' + esc(a.kind) + '</span><span class="x">' + mdInline(a.text) + '</span><span class="r">' + esc(a.tail) + "</span>" + icon("right", "arr") + "</" + tag + "></li>";
      }).join("") + "</ul></section></div>";
  }

  /* ---------- 问答 ---------- */
  function segs() {
    var on = cur()[0];
    return '<div class="segs" role="img" aria-label="第 ' + (on + 1) + ' 个概念，共 3 个">' + D.concepts.map(function (c, i) {
      return '<i class="' + (i === on ? "on" : "") + (S.late[i] ? " skip" : "") + '" style="--p:' + part(i) + '"></i>';
    }).join("") + "</div>";
  }
  function row(by, who, html) { return '<div class="row" data-by="' + by + '"><div class="who">' + who + '</div><div class="txt">' + html + "</div></div>"; }
  function pad(id, rows, draft, ph, tip) {
    return '<div class="field"><textarea id="' + id + '" name="' + id + '" rows="' + rows + '" aria-label="回答" placeholder="' + esc(ph || "") + '">' + esc(draft || "") + '</textarea><div class="prow">' +
      (tip ? '<p class="fine tip">' + tip + "</p>" : '<div class="pre" aria-live="off">' + texPreview(draft || "") + "</div>") +
      '<span class="saved' + (C.st === "down" ? " un" : "") + '">' + savedText() + "</span></div></div>";
  }
  function savedText() { return C.st === "down" ? icon("pending") + "未同步，字在这个浏览器里" : "已存"; }
  function wrongAt(s) { var st = []; for (var i = 0; i < s.length; i++) { if (s[i] === "(") st.push(i); if (s[i] === ")" && st.pop() == null) return i + 1; } return st.length ? st.pop() + 1 : 0; }

  function quiz() {
    if (S.settled) return settle();
    if (!S.started) return startCard();
    var c = concept(), q = question(), late = cur()[2];
    mood(null);
    page.dataset.kind = q.type; page.dataset.phase = "ask";
    page.innerHTML = '<div class="meta">' + segs() + '<span class="fine left2">第 ' + (cur()[0] + 1) + " 个概念，共 3 个</span>" + waitBox() + btn("s sm", "停止并交卷", "", 'data-do="stop"') + "</div>" +
      '<div class="body"><section class="stage"><p class="qhead"><span class="qid">' + c.id + '</span><span class="qtype">' + q.label + "题</span></p>" + row("q", "题目", '<div class="q">' + md(q.stem) + "</div>") + "</section>" +
      '<section class="desk"><div class="work">' + (q.type === "choice" ? '<div class="opts" role="radiogroup" aria-label="选项">' + q.opts.map(function (o, i) {
        return '<button class="opt" type="button" role="radio" aria-checked="false" data-i="' + i + '" style="--i:' + i + '"><span class="k"><span class="kn">' + (i + 1) + '</span></span><span class="o">' + mdInline(o) + '</span><span class="vtag"></span><span class="ring"></span></button>';
      }).join("") + "</div>" : (q.type === "fill" ? pad("ans", 1, q.draft, q.hint) : pad("ans", 3, q.draft, "用一两句话说清楚，不用写公式", "想拍照的话，在 " + clientLabel() + " 对话里发照片，写上 " + c.id + "。"))) + '</div><div class="after"></div></section></div>' +
      '<footer class="foot"><div class="l">' + (late ? btn("t", "下次再做", "", 'data-do="drop"') : btn("t", "跳过", "", 'data-do="skip"')) + btn("t", "直接讲给我听", "", 'data-do="teach"') + '</div><button type="button" class="btn p" id="main"><span class="act"></span><span class="info">回车</span></button></footer>';
    S.sel = -1; S.phase = "ask"; S.shown = Date.now(); S.qKey = akey() + "@" + S.at; S.wasDisabled = true;
    mainBtn(true);
    var a = $("#ans"); if (a) { grow(a); a.focus({ preventScroll: true }); }
  }
  function mainBtn(initial) {
    var m = $("#main"); if (!m) return;
    var q = question(), a = $(".act", m), last = S.at === S.queue.length - 1, same = !last && S.queue[S.at + 1][0] === cur()[0];
    var prevDis = m.disabled;
    if (S.phase === "ask") {
      a.textContent = q.type === "choice" ? "确认答案" : q.type === "fill" ? "提交" : "提交并继续";
      m.disabled = q.type === "choice" ? S.sel < 0 : !($("#ans") && $("#ans").value.trim());
    } else {
      a.textContent = last ? "看结果" : same ? "下一题" : "下一个概念";
      m.disabled = false;
    }
    $(".info", m).textContent = "回车";
    /* 仅同一题由禁用首次转可用时播一次 o-wake，杜绝轮询或换题乱跳 */
    if (!initial && prevDis && !m.disabled && S.phase === "ask") {
      delete m.dataset.wake; void m.offsetWidth; m.dataset.wake = "1";
    }
  }
  function pick(i) { if (S.phase !== "ask" || question().type !== "choice") return; S.sel = i; page.dataset.act = how; $$(".opt").forEach(function (o, k) { o.setAttribute("aria-checked", k === i); }); mainBtn(); }
  function waitBox() { return '<span class="fine wait">' + (S.wait ? "待批 " + S.wait + " 题" : "") + "</span>" + (S.wait ? btn("t sm now", "现在就批", "", 'data-do="now"') : ""); }
  function setWait() { var w = $(".wait"); if (w) { var n = $(".now"); if (n) n.remove(); w.outerHTML = waitBox(); } }
  function advance() { $$(".segs i").forEach(function (s, i) { s.style.setProperty("--p", part(i)); }); }

  function conceptDoneIf(c, key, hit) {
    return c.qs.every(function (x, i) {
      var k = c.id + i, a = k === key ? { ok: hit } : S.ans[k];
      return a && x.type !== "essay" && (a.ok || x.type === "choice");
    });
  }
  function confirm() {
    var q = question(), c = concept(), key = akey();
    S.phase = "judged"; page.dataset.phase = "judged"; page.dataset.act = how;
    var ok = false;
    if (q.type === "choice") {
      ok = S.sel === q.answer; S.ans[key] = { ok: ok, pick: S.sel };
      $$(".opt").forEach(function (o, i) {
        o.disabled = true; var r = $(".ring", o), t = $(".vtag", o);
        if (i === S.sel) { o.dataset.v = ok ? "ok" : "bad"; r.innerHTML = icon(ok ? "check" : "cross"); t.textContent = ok ? "答对" : "答错"; }
        else if (i === q.answer) { o.dataset.v = "right"; t.textContent = "正确答案"; }
        else o.dataset.v = "rest";
      });
      if (!ok) { S.wait++; setWait(); }
      mood(ok, $('.opt[data-i="' + S.sel + '"]'));
    } else {
      var v = $("#ans").value;
      ok = q.type === "fill" && q.ok.indexOf(v.replace(/[\s*\\{}]/g, "").toLowerCase()) >= 0;
      S.ans[key] = { ok: ok, text: v }; if (!ok) S.wait++;
      var rowHow = ok ? how : "";
      var waitMsg = S.manual ? "已收下，" + sayContinue() + "批改" : "已收下，等 " + clientLabel() + " 看是不是等价写法";
      $(".work").innerHTML = '<div class="row" data-by="me"' + (rowHow ? ' data-how="' + rowHow + '"' : "") + '><div class="who">我答</div><div class="txt"><div class="a">' + plainTex(v) + '</div><p class="mark ' + (ok ? "ok" : "wait") + '">' + icon(ok ? "check" : "pending") + (ok ? "对" : waitMsg) + "</p></div></div>";
      if (ok) mood(true, $(".mark"));
      setWait();
      if (q.type === "essay") return next();
    }
    $(".foot .l").innerHTML = '<span class="fine">' + (S.ans[key].ok ? "这题过了" : q.type === "choice" ? "不对，做完这组一起订正" : "先接着做，批好了会告诉你") + "</span>";
    advance(); mainBtn(true);
    if (conceptDoneIf(c, key, ok)) summary(c);
  }
  function teach() {
    var c = concept(), i = cur()[0]; S.taught[i] = true; S.phase = "judged"; page.dataset.phase = "judged";
    S.queue = S.queue.filter(function (x, n) { return n <= S.at || x[0] !== i; });
    $(".work").innerHTML = '<p class="fine note">这个概念这次不算通过，记了一条漏洞，下次重新出。</p>';
    $(".foot .l").innerHTML = '<span class="fine">下次重新出</span>';
    advance(); mainBtn(true); summary(c);
  }
  function gradeNow() {
    var n = S.wait, w = $(".wait"), b = $(".now"); if (b) b.remove();
    w.innerHTML = icon("pending") + (S.manual ? esc(sayContinue()) + "开始批改" : '<span class="tick" data-since="' + Date.now() + '">正在批 ' + n + " 题，已等 1 秒</span>");
    w.className = "fine wait mark"; conn(S.manual ? "manual-wait" : "busy", n);
    if (!S.manual) later(function () { S.wait = 0; conn("on"); var x = $(".wait"); if (x) { x.className = "fine wait"; x.textContent = "批好 " + n + " 题，做完一起看"; } note("quiz", n + " 题批完了"); }, 4600);
  }
  function starBtn(c) {
    var on = !!S.star[c.id];
    return '<button class="star" type="button" aria-pressed="' + on + '" data-star="' + c.id + '">' + icon("star", on ? "solid" : "") + "<span>" + (on ? "重点" : "标为重点") + "</span></button>";
  }
  function sumRows(c) {
    var a = S.ans[c.id + 0], h = "";
    if (a && a.pick == null) a = null;
    c.qs.forEach(function (q, i) {
      var x = S.ans[c.id + i], good = function (t) { return '<span class="mark ok">' + icon("check") + t + "</span>"; }; if (!x) return;
      var got = q.type === "choice" && x.pick != null ? (x.ok ? "" : '<span class="mark bad">' + icon("cross") + "你选的</span><span>" + mdInline(q.opts[x.pick]) + "</span>") + good(x.ok ? "答对了" : "正确的") + "<span>" + mdInline(q.opts[q.answer]) + "</span>"
        : q.type === "fill" && x.ok && x.text ? good("答对了") + "<span>" + plainTex(x.text) + "</span>" : "";
      if (got) h += row("cmp", q.label + "题", '<div class="cmp"><div class="cq">' + mdInline(q.stem) + "</div>" + got + "</div>");
    });
    return h + row("claude", clientLabel(), '<p class="verdict">' + mdInline(a && a.ok && c.id === "D-036" ? "抓住了关键，刚好取到下限。" : c.verdict) + '</p><p class="why">' + mdInline(c.why) + "</p>") +
      row("src", "原文", '<div class="def">' + md(c.def) + '</div><p class="fine">' + esc(trimDot(c.src)) + "。</p>");
  }
  function summary(c) {
    page.dataset.phase = "sum";
    var after = $(".after");
    after.innerHTML = '<section class="sum"><h2 class="cname"><span>' + mdInline(c.name) + "</span>" + starBtn(c) + "</h2>" + sumRows(c) + "</section>";
    revealPrep($(".sum", after), how);
    var b = $(".cname", after);
    if (b && $(".foot") && b.getBoundingClientRect().bottom > $(".foot").getBoundingClientRect().top - 60) reveal(b, .4);
  }
  function next() {
    var n = S.queue[S.at + 1], h = how; if (!n) return finish();
    root.dataset.dir = "fwd";
    swap(function () { S.at++; S.phase = "ask"; page.dataset.how = h; quiz(); counts(); var b = $(".body"); if (b) b.scrollTop = 0; }, n[0] === cur()[0] ? "q" : "concept", h);
  }
  function finish() { root.dataset.dir = "fwd"; swap(done, "page", how); }
  function done() {
    S.settled = true; S.essay = S.essay || { at: Date.now(), done: !S.ans["D-0412"] };
    page.dataset.how = how; mood(null); settle(); counts();
    var e = S.essay;
    if (!e.done && !S.manual) later(function () {
      if (S.essay !== e) return;
      e.done = true; S.wait = 0;
      afterVT(function () {
        if ($(".srows")) { settleRow(2, "remote"); settleHead("remote"); }
        else note("quiz", "批好了");
      });
    }, 5200);
  }
  function said() {
    var q = question(), i = $("#ans"); if (S.page !== "quiz" || S.settled || q.type !== "essay" || S.phase !== "ask" || !i) return;
    var draft = i.value.trim();
    S.ans[akey()] = { ok: false, text: q.said }; S.wait++; S.phase = "judged"; page.dataset.phase = "judged";
    $(".work").innerHTML = row("me", "我答", '<p class="fine ph">' + icon("image") + '在对话里发了照片，认出来是</p><div class="a">' + mdInline(q.said) + '</div><p class="mark wait">' + icon("pending") + "已收下，做完这组一起批</p>") +
      (draft ? '<p class="fine kept">你在这里写的没有交，留着：' + esc(draft) + "</p>" : "");
    mark($(".work .row"), "remote");
    $(".foot .l").innerHTML = '<span class="fine">这题在对话里答过了</span>';
    setWait(); advance(); mainBtn(true);
  }

  /* ---------- 结算（双段无缝单卡、多题订正、概念级先不订正、小结星标） ---------- */
  var lastSettleSig = "";
  function rowHtml(i) {
    var c = D.concepts[i], bad = i === 1 && d36NeedsFix(), wait = i === 2 && S.essay && !S.essay.done, st, tail;
    var todoN = i === 1 ? d36TodoCount() : 0, waitF = i === 1 && Object.keys(S.fixesWait).some(function (k) { return S.fixesWait[k]; });
    if (i && !wait && c.qs && c.qs.some(function (q, n) { return !S.ans[c.id + n]; }) && !bad) { st = "untested"; tail = "没答完，留到下次"; }
    else if (wait) { st = "pending"; tail = S.manual ? esc(sayContinue()) + "开始批改" : '<span class="tick" data-since="' + S.essay.at + '">正在批，已等 1 秒</span>'; }
    else if (bad && todoN > 0) { st = "misconceived"; tail = "要订正 " + todoN + " 题"; }
    else if (bad && waitF) { st = "pending"; tail = S.manual ? esc(sayContinue()) + "批改订正" : '<span class="tick" data-since="' + Date.now() + '">订正正在批，已等 1 秒</span>'; }
    else if (bad && S.nofix) { st = "misconceived"; tail = "没订正，记有误解"; }
    else { st = "pending"; tail = bad && d36AllFixed() ? "订正过了，明天复验" : "过了，明天复验"; }
    return '<button class="srow" type="button" data-row="' + i + '" data-st="' + (wait ? "wait" : st) + '" aria-expanded="false"' + (bad && todoN > 0 ? " data-first" : "") + ' style="--i:' + i + '"><span class="k">' + c.id + '</span><span class="x">' + (wait ? "" : mdInline(c.name)) + '</span><span class="r c-' + st + '">' + icon(bad && d36AllFixed() ? "check" : st) + tail + "</span>" + icon("right", "arr") + '</button><div class="open"></div>';
  }
  function startCard() {
    page.className = "page p-start"; var n = S.pick || 3; if (S.making) return making();
    page.innerHTML = '<section class="hero"><p class="say">今天先做 <b class="bign">' + n + '</b> 个概念</p><ul class="mix">' +
      [["pending", "到期复验", 3], ["misconceived", "有误解", 3], ["untested", "没测过", 15]].map(function (m) {
        return '<li><span class="c-' + m[0] + '">' + icon(m[0]) + '</span><span class="nm">' + m[1] + '</span><b class="num">' + m[2] + "</b></li>";
      }).join("") + '</ul></section><div class="under"><p class="fine due">先做到期的，再做有误解的。</p>' + pickHtml() + '<div class="acts">' + btn("p big", "开始", "约 " + n * 2 + " 分钟", 'data-do="begin"') + "</div></div>";
  }
  function making() {
    page.innerHTML = '<section class="hero"><p class="say">' + (S.manual ? "等 " + clientLabel() + " 出题" : "正在出题") + '</p><p class="mark wait">' + icon("pending") + (S.manual ? esc(sayContinue()) + "就开始出题" : '<span class="tick" data-since="' + S.making + '">整组检查过再开始，已等 1 秒</span>') + '</p><p class="fine due">可以先去做别的，出好了会在页签上提醒。</p></section>';
    tick();
  }
  function begin() {
    S.making = Date.now(); making(); conn(S.manual ? "manual-wait" : "busy", S.pick || 3);
    if (!S.manual) later(function () {
      S.making = 0; S.started = true; conn("on");
      if (S.page === "quiz") {
        page.className = "page p-quiz"; page.dataset.how = "remote"; quiz(); counts();
        var qEl = $(".stage .q"); if (qEl) mark(qEl, "remote");
      } else note("quiz", "题出好了");
    }, 3600);
  }
  function settleHead(h) {
    var todoN = d36TodoCount(), waiting = S.essay && !S.essay.done;
    var sayText = waiting && !todoN ? (S.manual ? "这组交了，等 " + clientLabel() + " 批改" : "这组交了，正在批") : todoN ? "还有 " + todoN + " 题要订正" : "这组做完了";
    var sig = (todoN ? "fix:" + todoN : "again:" + S.pick);
    var hero = $(".p-settle .hero"); if (!hero) return;
    $(".say", hero).textContent = sayText;
    if (sig !== lastSettleSig) {
      lastSettleSig = sig;
      $(".acts", hero).innerHTML = (todoN ? btn("p big", "订正 " + todoN + " 题", "", 'data-do="fix"') : btn("p big", "再来一组", (S.pick || 3) + " 个概念", 'data-do="again"')) + btn("s", "回今天", "", 'data-go="today"');
    }
    var due = $(".due", hero);
    if (due) due.textContent = waiting ? (S.manual ? sayContinue() + "就开始批改，批完一题更新一题。" : "批完一题更新一题，可以先去做别的。") : todoN ? "每道订正单独提交，全部订正过了就记成待复验。" : "结果已经记进学习记录。";
    hero.dataset.how = h || how;
    if (!waiting && !todoN) mood(true, hero);
  }
  function settle() {
    page.className = "page p-settle"; page.dataset.phase = ""; lastSettleSig = "";
    var need = d36NeedsFix();
    var block = function (k, name, list) {
      return list.length ? '<section class="srows ' + k + '"><h2>' + name + "</h2>" + list.map(function (i) { return '<div class="item" data-item="' + i + '">' + rowHtml(i) + "</div>"; }).join("") + "</section>" : "";
    };
    page.innerHTML = '<section class="hero"><p class="say"></p><div class="acts"></div><p class="fine due"></p></section><div class="under">' +
      block("s-fix", "要订正", need ? [1] : []) +
      block("s-rest", need ? "其余" : "这一组", need ? [0, 2] : [0, 1, 2]) + "</div>";
    settleHead(); tick();
    if (S.autoFix && need && d36TodoCount() > 0) {
      S.autoFix = false;
      openRow(1, true, "none");
    } else {
      S.autoFix = false;
    }
  }
  function settleRow(i, h) {
    var n = $('[data-item="' + i + '"]'); if (!n) return;
    var was = n.hasAttribute("data-open");
    n.removeAttribute("data-open");
    n.innerHTML = rowHtml(i);
    mark(n.firstElementChild, h);
    if (was) openRow(i, false, "none");
  }
  function fixBlockHtml(c) {
    var fixes = c.fixes || [];
    if (!fixes.length || S.nofix || d36AllFixed()) return "";
    var multi = fixes.length > 1;
    var items = fixes.map(function (fx, idx) {
      var doneF = !!S.fixesDone[idx], waitF = !!S.fixesWait[idx];
      var badge = multi ? "换个问法（" + (idx + 1) + "/" + fixes.length + "）" : "换个问法";
      var body = doneF ? '<p class="mark ok">' + icon("check") + "这题订正过了</p>"
        : waitF ? '<p class="mark wait">' + icon("pending") + '<span class="tick" data-since="' + Date.now() + '">正在批，已等 1 秒</span></p>'
        : pad("fix-" + idx, 1, fx.draft) + '<div class="acts2">' + btn("p sm", "提交订正", "回车", 'data-do="sendfix" data-fidx="' + idx + '"') + "</div>";
      return '<section class="qfix" data-fidx="' + idx + '"><div class="qfix-head"><span class="qfix-badge">' + badge + '</span></div><div class="q">' + mdInline(fx.stem) + "</div>" + body + "</section>";
    }).join("");
    var skipLabel = multi ? "这个概念先不订正" : "先不订正";
    var skipNote = multi ? '<span class="fine">放弃该概念剩余订正题，记为有误解。</span>' : '<span class="fine">放弃这道订正，记为有误解。</span>';
    return items + '<div class="qfix-skip">' + skipNote + btn("t sm", skipLabel, "", 'data-do="nofix"') + "</div>";
  }
  function openRow(i, fixFocus, h) {
    var c = D.concepts[i], b = $('[data-row="' + i + '"]'); if (!b) return;
    var o = b.nextElementSibling, wait = i === 2 && S.essay && !S.essay.done;
    var need = i === 1 && d36NeedsFix() && !d36AllFixed() && !S.nofix;
    h = h || how;
    if (!toggle(b, fixFocus)) return;
    if (wait) {
      o.innerHTML = '<p class="fine alone">正在批改，批完后这里展开小结和讲解。</p>';
    } else if (!c.qs) {
      o.innerHTML = '<p class="fine alone">两题都对，原文和要点在概念页看。</p>';
    } else {
      var sumHtml = '<section class="sum"><div class="sum-head"><h3>小结与讲解</h3>' + starBtn(c) + "</div>" + sumRows(c) + "</section>";
      o.innerHTML = (need ? fixBlockHtml(c) : "") + sumHtml;
      revealPrep($(".sum", o), h);
      $$(".qfix", o).forEach(function (qf) { revealPrep(qf, h); });
    }
    tick();
    if (need && fixFocus) {
      var focusFix = function () {
        var inp = $('[id^="fix-"]', o);
        if (inp) inp.focus({ preventScroll: true });
        reveal(b, 0);
      };
      afterVT(focusFix);
    }
  }
  function sendFix(idx) {
    var fxEl = $('.qfix[data-fidx="' + idx + '"]'); if (!fxEl) return;
    var inp = $("#fix-" + idx), b = $('[data-do="sendfix"][data-fidx="' + idx + '"]');
    if (!inp || !inp.value.trim()) return;
    S.fixesWait[idx] = true;
    if (b) { b.disabled = true; $(".act", b).textContent = "已交"; }
    inp.readOnly = true;
    var t = document.createElement("p"); t.className = "mark wait";
    t.innerHTML = icon("pending") + (S.manual ? esc(sayContinue()) + "批改订正" : '<span class="tick" data-since="' + Date.now() + '">正在批，已等 1 秒</span>');
    $(".acts2", fxEl).append(t); tick();
    var es = S.essay;
    if (!S.manual) later(function () {
      if (S.essay !== es) return;
      delete S.fixesWait[idx]; S.fixesDone[idx] = true; counts();
      afterVT(function () {
        if ($(".srows")) { settleRow(1, "remote"); settleHead("remote"); }
      });
    }, 2600);
  }

  /* ---------- 对局（在对话里作答，网页同步） ---------- */
  var T = null;
  function G(s) { return T && T.root ? $(s, T.root) : null; }
  function turn(t, h) {
    var n = document.createElement("div"); n.className = "turn" + (t.side ? " side" : ""); n.dataset.by = t.by; if (h) n.dataset.how = h;
    n.innerHTML = '<div class="who">' + esc(t.by === "claude" ? clientLabel() : t.who) + '</div><div class="txt">' +
      (t.photo ? '<p class="fine ph">' + icon("image") + "发了照片，认出来是</p>" : "") +
      (t.lead ? '<p class="verdict">' + mdInline(t.lead) + "</p>" : "") +
      '<div class="' + (t.by === "me" ? "a" : "why") + '">' + mdInline(t.text) + "</div></div>";
    return n;
  }
  function foldRow(f) { return '<button class="fold" type="button" aria-expanded="false"><b>' + esc(f[0]) + "</b><span>" + mdInline(f[1]) + "</span>" + icon("right", "arr") + "</button>"; }
  function drill() {
    if (ARC.over) { ARC.over = false; return ARC.pass(); }
    if (ARC.idle) return ARC.pages.newdrill();
    var d = D.drill; T = T || { step: 0, st: "turn", unread: [] };
    T.root = document.createElement("div"); T.root.className = "drill"; page.replaceChildren(T.root);
    T.root.innerHTML = '<aside class="prob"><div class="prob-head"><div class="pnav">' +
      btn("t sm", "全部对局", "", 'data-do="alldrills"') + btn("t sm unfold", "展开原题", "", 'data-do="unfold" aria-expanded="false"') +
      "</div><h1>" + mdInline(d.title) + '</h1></div><div class="ptext">' + d.problem.map(function (p) { return '<div class="mdp">' + mdInline(p) + "</div>"; }).join("") +
      '</div></aside><ol class="steps"></ol><section class="talk"><div class="flow" tabindex="-1">' +
      d.folded.map(foldRow).join("") + '<div class="turns"></div><div class="ask"></div></div><button class="chip" type="button" hidden></button></section>' +
      (S.isExport ? "" : '<section class="live" aria-live="polite"></section>');
    d.turns.forEach(function (t) { G(".turns").append(turn(t)); });
    drawSteps(); drawAsk(d.q); live();
    var f = G(".flow"); f.scrollTop = f.scrollHeight; f.addEventListener("scroll", seen);
  }
  function drawSteps() {
    var el = G(".steps"); if (!el) return;
    el.innerHTML = D.drill.steps.map(function (s) {
      return '<li class="' + s[2] + '"><i class="dot">' + (s[2] === "done" ? icon("check") : "") + '</i><span class="nm">' + esc(s[0]) + '</span><span class="st">' + esc(s[1]) + "</span></li>";
    }).join("");
  }
  function drawAsk(q, h) {
    var a = G(".ask"); if (!a) return;
    T.q = q; a.dataset.how = h || "";
    a.innerHTML = '<div class="who">现在</div><div class="txt"><div class="q">' + mdInline(q) + '</div><div class="hints">' +
      (T.step ? "" : D.drill.hints.map(function (x, i) { return '<p class="hint"><b>提示 ' + (i + 1) + "</b><span>" + mdInline(x) + "</span></p>"; }).join("")) + "</div></div>";
    if (h) play(a, h);
  }
  function live(st) {
    if (!T || !T.root || S.isExport) return;
    var n = G(".live"); if (!n) return;
    if (st) { T.st = st; T.since = Date.now(); }
    var k = (C.st === "off" && !S.manual) || C.st === "down" ? C.st : T.st;
    var cl = clientLabel(), x = {
      turn: ["chat", "轮到你答", "回 " + cl + " 对话里写，也可以拍照发过去。要提示、要讲解、想认输，都在那边说。"],
      wait: ["pending", '<span class="tick" data-since="' + T.since + '">' + cl + " 正在看你的回答，已等 1 秒</span>", "可以先去看别的，有结果会在这里更新。"],
      off: ["unlink", cl + " 会话关了", "做到哪都记着。回 " + cl + " 运行这条命令接着做。", skillCmd("arc-socratic-drill")],
      down: ["unlink", "服务停了，这里不再更新", "对话里照常能答。要重开网页，回 " + cl + " 运行这条命令。", skillCmd("arc-dashboard")]
    }[k];
    n.dataset.st = k;
    n.innerHTML = '<span class="lamp">' + icon(x[0]) + '</span><div class="lt"><p class="lh">' + x[1] + '</p><p class="fine">' + x[2] + "</p></div>" +
      (x[3] ? '<div class="cmd"><code>' + esc(x[3]) + "</code>" + btn("s sm", "复制", "", 'data-copy="' + esc(x[3]) + '"') + "</div>" : "");
    tick(); if (st) play(n, "remote");
  }
  function near() { var f = G(".flow"); return f && (f.scrollHeight - f.scrollTop - f.clientHeight <= 64); }
  function arrive(nodes, label, put) {
    var follow = S.page === "drill" && near() && !String(getSelection()).length, f = G(".flow"); put();
    if (follow && f) { f.scrollTop = Math.max(0, nodes[0].offsetTop - 14); mark(nodes[0], "remote"); }
    else { nodes[0].dataset.unread = label; T.unread.push(nodes[0]); chip(); }
  }
  function chip() {
    var c = G(".chip"); if (!c) return;
    c.hidden = !T.unread.length;
    c.innerHTML = "<span>" + (T.unread.length > 1 ? "有 " + T.unread.length + " 条新内容" : T.unread.length ? T.unread[0].dataset.unread : "") + "</span>" + icon("down");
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
  function round() {
    if (!T || !T.root || T.st === "wait") return;
    var a = D.drill.said[T.step], q = turn({ by: "claude", who: clientLabel(), text: T.q }), me = turn({ by: "me", who: "我答", text: a.text, photo: a.photo });
    arrive([q], "你的回答到了", function () {
      if (T.pass) {
        G(".turns").innerHTML = ""; T.unread = [];
        G(".turns").insertAdjacentHTML("beforebegin", foldRow(T.step === 1 ? ["第 2 步", "偶数项为零，$c_{2k}=0$，2 轮通过"] : ["第 3 步", "$|c_n|^2=960/n^6\\pi^6$，1 轮通过"]));
        T.pass = false;
      }
      G(".turns").append(q, me); G(".ask").hidden = true;
    });
    mark(me, "remote"); live("wait");
    later(T.step >= 2 ? function () {
      if (S.page === "drill") ARC.pass();
      else { ARC.over = true; note("drill", "对局通关了"); }
    } : conclude, 3000);
  }
  /* 走通一步时不再触发舞台短暂变青，把青色留给答对、整组完成与最终通关独占 */
  function conclude() {
    var d = D.drill, r = T.step === 0 ? d.next : d.last, n = turn({ by: "claude", who: clientLabel(), lead: r.lead, text: r.text });
    arrive([n], "批好了，看结论", function () {
      G(".turns").append(n); T.step++; T.pass = true; G(".ask").hidden = false;
      if (T.step === 1) { d.steps[2] = ["第 2 步", "2 轮，通过", "done"]; d.steps[3] = ["第 3 步", "进行中", "now"]; drawAsk(d.next.q, "remote"); }
      else { d.steps[3] = ["第 3 步", "1 轮，通过", "done"]; d.steps[4] = ["写骨架", "进行中", "now"]; drawAsk(d.last.q, "remote"); }
      drawSteps();
    });
    live("turn");
    if (S.page !== "drill") note("drill", "对局有新一问");
  }

  /* ---------- 共用小件 ---------- */
  function reveal(n, at) {
    if (!n) return;
    var b = n.parentElement;
    while (b && !(b.scrollHeight > b.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(b).overflowY))) b = b.parentElement;
    if (b) b.scrollTop += n.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight * (at || 0);
  }
  /* 一律一步到位，不做平滑滚动 */
  function ensure(n) {
    if (!n || one() === "fixed") return;
    var b = $(".crows", page);
    if (!b || b.scrollHeight <= b.clientHeight + 1) b = page;
    var r = n.getBoundingClientRect(), v = b.getBoundingClientRect(), d = Math.min(r.bottom - v.bottom + 24, r.top - v.top - 160);
    if (d > 0) b.scrollTop += d;
  }
  function mark(n, h) {
    if (!n) return;
    delete n.dataset.how; n.classList.remove("fresh"); void n.offsetWidth;
    if (h) n.dataset.how = h;
    n.classList.add("fresh");
    setTimeout(function () { n.classList.remove("fresh"); }, calm.matches ? 2100 : 800);
  }
  function tick() {
    $$(".tick").forEach(function (t) {
      var s = Math.max(1, Math.floor((Date.now() - (+t.dataset.since || Date.now())) / 1000));
      t.textContent = t.textContent.replace(/\d+ 秒/, s + " 秒");
    });
  }
  setInterval(tick, 500);
  function grow(t) { if (!t || (t.rows < 2 && !t.closest(".gap-edit"))) return; t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }
  function preview(t) {
    grow(t);
    var fld = t.closest(".field"); if (!fld) return;
    var p = $(".pre", fld), bad = wrongAt(t.value);
    if (p) p.innerHTML = bad ? '<span class="wrong">' + esc(t.value.slice(0, bad - 1)) + "<mark>" + esc(t.value[bad - 1]) + "</mark>" + esc(t.value.slice(bad)) + '</span><span class="fine">第 ' + bad + " 个字符的括号没配上</span>" : texPreview(t.value);
    if (t.id === "ans") mainBtn();
  }

  /* 连接状态：支持自动客户端、手动接单客户端（Codex）与只读导出页 */
  var C = { st: "on", n: 0, since: 0 };
  function conn(st, n) {
    if (st !== C.st) C.since = Date.now();
    C.st = st; C.n = n || 0;
    var b = $(".conn"); if (!b) return;
    b.dataset.st = st; b.toggleAttribute("data-export", !!S.isExport);
    var cl = clientLabel();
    if (S.isExport) {
      b.innerHTML = icon("lock") + "<span>只读 · 12-27</span>";
      moveInk(true); return;
    }
    var map = {
      on: [icon("link"), cl + " 在线"],
      busy: [icon("pending"), '<b class="tick" data-since="' + C.since + '">' + C.n + " 题，1 秒</b>"],
      slow: [icon("pending"), '<b class="tick" data-since="' + (C.since - 46000) + '">看一眼 ' + cl + " 窗口，46 秒</b>"],
      wait: [icon("pending"), "等待连接"],
      off: [icon("unlink"), cl + " 会话关了"],
      down: [icon("unlink"), "服务停了"],
      manual: [icon("link"), cl + " 手动"],
      "manual-wait": [icon("pending"), "待说继续" + (C.n ? " · " + C.n : "")],
      stale: [icon("pending"), "待恢复"]
    };
    var pair = map[st] || map.on;
    b.innerHTML = pair[0] + "<span>" + pair[1] + "</span>";
    $$(".saved").forEach(function (x) { x.innerHTML = savedText(); x.classList.toggle("un", st === "down"); });
    tick(); moveInk(true); live();
  }
  function strip(kind, icn, text, act, attr) {
    var s = $(".strip"); if (!s) return;
    s.hidden = !kind;
    if (kind) { s.dataset.kind = kind; s.innerHTML = icon(icn) + "<p>" + text + "</p>" + (act ? btn("s sm", act, "", attr) : ""); }
    moveInk(true);
  }
  function note(tab, text) {
    if (S.page === tab && !document.hidden) return;
    var t = $('[data-tab="' + tab + '"]'); if (t) t.dataset.new = "1";
    document.title = "（新）" + text;
  }
  function ask(title, text, act, yes, trigger) {
    lastDlgBtn = trigger || document.activeElement;
    var d = document.createElement("dialog"); d.className = "dlg";
    d.innerHTML = "<h2>" + esc(title) + "</h2><p>" + esc(text) + '</p><div class="acts2">' + btn("s", "取消", "", 'value="no" autofocus') + btn("p", act, "", 'value="yes"') + "</div>";
    app.append(d);
    d.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (e.target === d || b) { d.close(); if (b && b.value === "yes") yes(); }
    });
    d.addEventListener("close", function () {
      d.remove();
      if (lastDlgBtn && lastDlgBtn.isConnected) lastDlgBtn.focus();
    });
    d.showModal();
  }
  function pop(box, html, cls) {
    var m = $(".menu", box), had = !!m, trigger = $("button", box);
    closeMenus(false);
    if (had) return null;
    m = document.createElement("div");
    m.className = "menu" + (cls ? " " + cls : "");
    m.dataset.how = how;
    m.innerHTML = html;
    box.append(m);
    if (trigger) { trigger.setAttribute("aria-expanded", "true"); lastMenuBtn = trigger; }
    return m;
  }
  function connMenu() {
    if (S.isExport) return pop($(".connbox"), "<p>只读导出页（2026-12-27 导出）。</p><p class=\"fine\">只能查看进度、历史对局、漏洞和概念，作答与出题请回到本机工作台。</p>");
    var cl = clientLabel(), dash = skillCmd("arc-dashboard");
    var cmd = '<div class="cmd"><code>' + esc(dash) + "</code>" + btn("s sm", "复制", "", 'data-copy="' + esc(dash) + '"') + "</div>";
    var body = {
      on: "<p>" + cl + " 在线（自动接单），没有在批的题。</p>",
      busy: '<p class="tick" data-since="' + C.since + '">正在批 ' + C.n + ' 题，已等 1 秒</p><p class="fine">可以先去做别的，批完会在页签上提醒。</p>',
      slow: "<p>45 秒没有进展。看一眼 " + cl + " 窗口，它可能在等你确认权限。</p>",
      wait: "<p>" + cl + ' 还没连上，一般几秒就好。</p><p class="fine">一直没连上，就回 ' + cl + " 运行这条命令。</p>" + cmd,
      off: "<p>答案都存好了。回 " + cl + " 运行这条命令，会接着批。</p>" + cmd,
      down: "<p>本机服务停了。字存在这个浏览器里，回 " + cl + " 运行这条命令重开。</p>" + cmd,
      manual: "<p>" + cl + ' 手动接单模式。</p><p class="fine">交卷、订正或出题后，' + esc(sayContinue()) + "即可处理。</p>",
      "manual-wait": "<p>有 " + (C.n || 1) + ' 项任务在排队。</p><p class="fine">' + esc(sayContinue()) + "，处理完网页会自动更新。</p>",
      stale: "<p>超过 10 分钟未收到处理进展。</p><p class=\"fine\">" + esc(sayContinue()) + "恢复接单。</p>"
    }[C.st] || "<p>" + cl + " 在线。</p>";
    pop($(".connbox"), body);
  }
  function topicMenu() {
    pop($(".topicbox"), D.topics.map(function (t, i) {
      return '<button type="button" class="mi" data-topic="' + esc(t[0]) + '" aria-pressed="' + (t[0] === D.topic) + '" style="--i:' + i + '"><span>' + esc(t[0]) + "</span>" +
        (!S.isExport && t[2] ? '<i class="spot" title="有没做完的"></i>' : "") + '<small><b class="num2">' + t[1] + "</b> 个概念</small></button>";
    }).join(""));
  }
  /* 切换课题：250ms 内返回走 page 过场，同时彻底清空跨课题瞬态（保留明暗与每组概念数） */
  function switchTopic(name) {
    if (!name || name === D.topic) return;
    var h = how;
    D.topic = name;
    var tb = $(".topic");
    if (tb) { $("span", tb).textContent = name; tb.title = name; }
    KEEP = {};
    S.autoFix = false;
    $$(".tab[data-new]").forEach(function (t) { delete t.dataset.new; });
    strip(null);
    if (ARC.onTopic) ARC.onTopic();
    swap(function () { show(S.page, h); }, "page", h);
  }

  /* ---------- 明暗模式（单风格口试，264px 双层三档胶囊，点选后保持展开） ---------- */
  var MODES = [["auto", "跟随系统", "mode"], ["light", "浅色", "sun"], ["dark", "深色", "moon"]];
  var qParam = new URLSearchParams(location.search), darkMQ = matchMedia("(prefers-color-scheme: dark)");
  function loadPref(k, d) { try { return qParam.get(k) || localStorage.getItem("arc-mock-" + k) || d; } catch (e) { return qParam.get(k) || d; } }
  var look = { mode: loadPref("mode", "auto") };
  if (!MODES.some(function (m) { return m[0] === look.mode; })) look.mode = "auto";
  function resolvedMode(m) { return m === "auto" ? (darkMQ.matches ? "dark" : "light") : m; }
  function modeIcon() { var f = MODES.find(function (m) { return m[0] === look.mode; }); return f ? f[2] : "mode"; }
  function modeLabel() { var f = MODES.find(function (m) { return m[0] === look.mode; }); return f ? f[1] : "跟随系统"; }
  function updateLookBtn() {
    var b = $(".look"); if (!b) return;
    b.innerHTML = icon(modeIcon());
    b.setAttribute("aria-label", "明暗模式：" + modeLabel());
  }
  function applyLook(keepAnim) {
    if (!keepAnim) root.classList.add("still");
    root.dataset.mode = resolvedMode(look.mode);
    try { localStorage.setItem("arc-mock-mode", look.mode); } catch (e) {}
    updateLookBtn();
    moveInk(true);
    if (!keepAnim) requestAnimationFrame(function () { moveInk(true); requestAnimationFrame(function () { root.classList.remove("still"); }); });
  }
  darkMQ.addEventListener("change", function () { if (look.mode === "auto") applyLook(false); });
  function syncModeMenu() {
    var m = $(".lookbox .modem"); if (!m) return;
    $$("[data-mode-pick]", m).forEach(function (x) { x.setAttribute("aria-pressed", look.mode === x.dataset.modePick); });
    $(".modes", m).style.setProperty("--i", MODES.findIndex(function (s) { return s[0] === look.mode; }));
  }
  function setMode(v, x) {
    if (look.mode === v) return;
    var prevRes = resolvedMode(look.mode), nextRes = resolvedMode(v), h = how;
    look.mode = v;
    /* 同极性互切（如浅色 ↔ 跟随系统-浅色）不放全屏灯光，直接播 320ms 滑块弹簧滑动 */
    if (prevRes === nextRes) {
      applyLook(true); syncModeMenu(); return;
    }
    var r = x.getBoundingClientRect();
    root.style.setProperty("--lx", (r.left + r.width / 2) + "px");
    root.style.setProperty("--ly", (r.top + r.height / 2) + "px");
    /* 走 420ms o-iris 时在回调内同步落位滑块，避免新画面快照截到半路滑块；面板原位保持不闪跳 */
    if (h === "pointer" && document.startViewTransition && !calm.matches && !document.hidden) {
      swap(function () { applyLook(false); syncModeMenu(); }, "look", "pointer");
    } else {
      applyLook(true); syncModeMenu();
    }
  }
  function openModeMenu() {
    var html = '<div class="pick modes" role="group" aria-label="明暗模式"><i class="knob"></i>' +
      MODES.map(function (s) { return '<button type="button" data-mode-pick="' + s[0] + '">' + icon(s[2]) + "<span>" + s[1] + "</span></button>"; }).join("") + "</div>";
    var m = pop($(".lookbox"), html, "modem");
    if (m) syncModeMenu();
  }

  /* ---------- 事件分发与全局 Esc 五层栈 ---------- */
  document.addEventListener("click", function (e) {
    if (e.detail === 0) how = "key";
    var t = e.target, x;
    if ((x = t.closest("[data-mode-pick]"))) return setMode(x.dataset.modePick, x);
    if (t.closest(".look")) return openModeMenu();
    if (t.closest(".conn")) return connMenu();
    if (t.closest(".topic")) return topicMenu();
    if ((x = t.closest("[data-topic]"))) { closeMenus(false); return switchTopic(x.dataset.topic); }
    if ((x = t.closest("[data-copy]"))) {
      var ac = $(".act", x), was = x.dataset.was = x.dataset.was || ac.textContent;
      ac.textContent = x.dataset.done || "已复制";
      later(function () { ac.textContent = was; }, 3500);
      play(x);
      if (navigator.clipboard) navigator.clipboard.writeText(x.dataset.copy).catch(function () {});
      return;
    }
    if (!t.closest(".menu") || t.closest(".mi")) closeMenus(false);
    for (var pi = 0; pi < ARC.clicks.length; pi++) if (ARC.clicks[pi](t, how)) return;
    if ((x = t.closest("[data-act-to]"))) {
      var to = x.dataset.actTo;
      if (/^over:(\d+)$/.test(to)) { ARC.openOver(+RegExp.$1); return; }
      if (to) { if (location.hash === "#" + to) go(to); else location.hash = to; }
      return;
    }
    if ((x = t.closest("[data-go]"))) {
      if (x.dataset.autofix) S.autoFix = true;
      var dest = x.dataset.go;
      if (location.hash === "#" + dest) go(dest); else location.hash = dest;
      return;
    }
    if ((x = t.closest("[data-pick]"))) {
      S.pick = +x.dataset.pick;
      $$("[data-pick]").forEach(function (b) { b.setAttribute("aria-pressed", b === x); });
      play(x.parentNode);
      var bn = $(".bign");
      if (bn) { bn.textContent = S.pick; play(bn); $(".under .btn.big .info").textContent = "约 " + S.pick * 2 + " 分钟"; }
      else $(".say").textContent = "今天先做 " + S.pick + " 个概念";
      return;
    }
    if ((x = t.closest(".opt"))) return pick(+x.dataset.i);
    if (t.closest("#main")) return main();
    if ((x = t.closest("[data-star]"))) {
      var sid = x.dataset.star; S.star[sid] = !S.star[sid];
      var on = !!S.star[sid];
      x.setAttribute("aria-pressed", on);
      x.innerHTML = icon("star", on ? "solid" : "") + "<span>" + (on ? "重点" : "标为重点") + "</span>";
      delete x.dataset.pop; void x.offsetWidth; x.dataset.pop = "1";
      return;
    }
    if ((x = t.closest(".srow[data-row]"))) return openRow(+x.dataset.row);
    if (t.closest(".chip")) { var nd = T && T.unread[0]; if (nd && G(".flow")) G(".flow").scrollTop = Math.max(0, nd.offsetTop - 14); return seen(); }
    if ((x = t.closest("[data-do]"))) {
      var k = x.dataset.do;
      if (k === "stop") {
        if (left() > 0) return ask("停止并交卷？", "已经交的题照样算数，还没答的留到下次。", "停止并交卷", finish, x);
        return finish();
      }
      if (k === "skip") {
        var hSkip = how, prevC = cur()[0];
        var it = S.queue.splice(S.at, 1)[0]; S.queue.push([it[0], it[1], true]); S.late[it[0]] = true;
        return swap(function () { page.dataset.how = hSkip; quiz(); counts(); }, cur()[0] === prevC ? "q" : "concept", hSkip);
      }
      if (k === "drop") {
        var hDrop = how, prevC2 = cur()[0];
        S.queue.splice(S.at, 1);
        if (S.at >= S.queue.length) { S.at = Math.max(0, S.queue.length - 1); return finish(); }
        return swap(function () { page.dataset.how = hDrop; quiz(); counts(); }, cur()[0] === prevC2 ? "q" : "concept", hDrop);
      }
      if (k === "teach") {
        var hTeach = how;
        return ask("直接讲这个概念？", "这个概念这次不算通过，会记一条漏洞，剩下的题也不用做了，下次重新出。", "讲给我听", function () { swap(teach, "sum", hTeach); }, x);
      }
      if (k === "now") return gradeNow();
      if (k === "begin") return begin();
      if (k === "quit") {
        var hQuit = how;
        return ask("放弃本组？", "已经交的题照样算数，没答的不记。", "放弃本组", function () {
          Object.assign(S, fresh(), { started: false }); delete KEEP.quiz; go("today", hQuit);
        }, x);
      }
      if (k === "fix") return openRow(1, true);
      if (k === "sendfix") return sendFix(+x.dataset.fidx);
      if (k === "nofix") {
        var multi = d36Fixes().length > 1;
        return ask(multi ? "这个概念先不订正？" : "先不订正？", "会放弃剩余订正题，并把这个概念记为有误解。", "先不订正", function () {
          S.nofix = true; settleRow(1, "none"); settleHead("none"); counts();
        }, x);
      }
      if (k === "again") {
        var hAgain = how;
        Object.assign(S, fresh(), { started: false }); delete KEEP.quiz;
        return swap(function () { page.textContent = ""; mood(null); show("quiz", hAgain); }, "page", hAgain);
      }
      if (k === "unfold") {
        var onU = T.root.classList.toggle("full");
        x.setAttribute("aria-expanded", onU);
        $(".act", x).textContent = onU ? "收起原题" : "展开原题";
        return;
      }
    }
  });

  function main() {
    var m = $("#main"); if (!m || m.disabled) return;
    if (S.phase !== "ask") return next();
    /* 350ms 防误交同时覆盖鼠标和键盘 */
    if (Date.now() - S.shown < 350) return;
    var q = question(), c = concept(), key = akey();
    var willHit = q.type === "choice" ? (S.sel === q.answer) : (q.type === "fill" && q.ok.indexOf($("#ans").value.replace(/[\s*\\{}]/g, "").toLowerCase()) >= 0);
    /* 仅真正展开小结时走 sum 过场，普通填空原地更新不让题干乱飞 */
    if (conceptDoneIf(c, key, willHit)) return swap(confirm, "sum", how);
    confirm();
  }

  document.addEventListener("input", function (e) { if (e.target.matches("textarea")) preview(e.target); });
  document.addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229 || composing) return;
    /* 全局 Esc 五层单层消解栈 */
    if (e.key === "Escape") {
      if ($("dialog[open]")) return; /* 第 1 层：原生 dialog 处理并恢复焦点 */
      if (closeMenus(true)) { e.preventDefault(); return; } /* 第 2 层：统一关菜单并归还焦点 */
      if (ARC.cancelGapEdit && ARC.cancelGapEdit()) { e.preventDefault(); return; } /* 第 3 层：取消漏洞行内改写 */
      if (e.target.matches('input[name="find"]')) { /* 第 4 层：概念搜索框两段式清空再失焦 */
        e.preventDefault();
        if (e.target.value) { e.target.value = ""; if (ARC.onSearchClear) ARC.onSearchClear(); }
        else e.target.blur();
        return;
      }
      if (e.target.matches("input, textarea")) { e.target.blur(); return; } /* 其他输入框仅失焦不清空 */
      /* 第 5 层：收起当前页已展开区并归还焦点 */
      var openItem = $(".item[data-open]", page);
      if (openItem) {
        e.preventDefault(); shut(openItem);
        var trig = $(".srow", openItem); if (trig) trig.focus();
        return;
      }
      if (ARC.collapseOpen && ARC.collapseOpen()) { e.preventDefault(); return; }
      return;
    }
    for (var pi = 0; pi < ARC.keys.length; pi++) if (ARC.keys[pi](e)) return;
    var ta = e.target.matches("textarea,input"), cmd = e.metaKey || e.ctrlKey;
    if (e.key === "Enter" && !e.repeat) {
      var qf = e.target.closest(".qfix");
      if (qf && e.target.matches("textarea")) { e.preventDefault(); return sendFix(+qf.dataset.fidx); }
      if (S.page === "quiz" && !S.settled && page.classList.contains("p-quiz")) {
        if (e.shiftKey && e.target.matches("textarea") && e.target.rows > 1) return;
        if (!ta && e.target.closest("button,a") && !e.target.closest("#main,.opt")) return;
        e.preventDefault(); return main();
      }
    }
    if (e.key === "Enter" && e.repeat && S.page === "quiz") e.preventDefault();
    if (!ta && !cmd && S.page === "quiz" && !S.settled && S.phase === "ask" && /^[1-4]$/.test(e.key)) pick(+e.key - 1);
  });

  addEventListener("hashchange", function () { go(location.hash.slice(1) || "today"); });
  addEventListener("resize", function () { moveInk(true); sync(); });

  Object.assign(ARC, {
    S: S, $: $, $$: $$, esc: esc, md: md, mdInline: mdInline, rich: mdInline, plainTex: plainTex, stripAnswerMeta: stripAnswerMeta, trimDot: trimDot,
    icon: icon, btn: btn, row: row, pad: pad, mark: mark, reveal: reveal, revealPrep: revealPrep, later: later,
    go: go, show: show, app: app, conn: conn, strip: strip, note: note, ask: ask, pop: pop, closeMenus: closeMenus, tick: tick, mood: mood,
    sbar: sbar, starBtn: starBtn, counts: counts, fresh: fresh, keep: KEEP, settle: settle, turn: turn, G: G, drawAsk: drawAsk, drawSteps: drawSteps,
    live: live, round: round, said: said, question: question, preview: preview, grow: grow, C: C,
    how: function (h) { if (h) how = h; return how; }, swap: swap, toggle: toggle, sync: sync, ensure: ensure, play: play, pickHtml: pickHtml, one: one,
    clientLabel: clientLabel, cmdPrefix: cmdPrefix, skillCmd: skillCmd, sayContinue: sayContinue, finePointer: finePointer, composing: function () { return composing; },
    rebuildChrome: function () { KEEP = {}; T = null; buildChrome(); conn(C.st, C.n); go(S.page, "key"); },
    drill: function () { return T; }, resetDrill: function () { T = null; delete KEEP.drill; }
  });
  Object.assign(ARC.pages, { today: today, quiz: quiz, drill: drill });

  ARC.start = function () {
    buildChrome();
    applyLook(false);
    conn("on");
    go(location.hash.slice(1) || "today", "key");
    root.classList.add("ready");
    if (document.fonts) document.fonts.ready.then(function () { moveInk(true); });
  };
})();
