/* 取数、提交、草稿、断线和导出模式引导。所有 /api/ 请求都带 X-Arc: 1。 */
(function () {
  "use strict";
  var el = document.getElementById("arc-data"), raw = el ? el.textContent.trim() : "", boot = { mode: "live" };
  if (raw && raw.charAt(0) === "{") { try { boot = JSON.parse(raw); } catch (e) {} }
  var isExport = boot.mode === "export", exportStates = isExport && boot.states ? boot.states : {}, exportNames = Object.keys(exportStates);

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  var clockOffset = 0;
  function syncClock(iso) { var ms = iso ? Date.parse(iso) : NaN; if (!isNaN(ms)) clockOffset = ms - Date.now(); }
  function serverNow() { return Date.now() + clockOffset; }
  function toMs(v) { if (v == null) return 0; if (typeof v === "number") return v; var ms = Date.parse(v); return isNaN(ms) ? 0 : ms; }

  var state = null, rev = "", topic = lsGet("arc-topic") || "", link = { st: "on", n: 0, since: null, mode: "auto", pending: 0, stale: 0 };
  var down = false, moved = false, polling = false, pollTimer = 0, topicGen = 0, uncertain = null, pendingTopic = null;
  var hooks = { onState: function () {}, onConn: function () {}, onDraft: function () {}, onTick: function () {}, isDrill: function () { return false; }, isEssay: function () { return false; } };

  /* 草稿：输入立刻落 localStorage，停笔 1 秒同步到 /api/draft；切走或关页前立即补发一次 */
  var draftTimers = {}, draftPending = {}, draftVer = {}, unsynced = {};
  function dKey(tp, qid, key) { return "arc-draft:" + tp + ":" + (qid ? qid + ":" : "") + key; }
  function getDraft(tp, qid, key, fb) { var v = lsGet(dKey(tp, qid, key)); return v !== null ? v : (fb || ""); }
  function setDraft(tp, qid, key, text, remote) {
    var dk = dKey(tp, qid, key); lsSet(dk, text);
    if (!remote || isExport || !qid) return;
    var ver = (draftVer[dk] || 0) + 1; draftVer[dk] = ver; clearTimeout(draftTimers[dk]);
    var job = { dk: dk, quiz: qid, key: key, text: text, ver: ver };
    if (down) { unsynced[dk] = job; delete draftPending[dk]; hooks.onDraft(); return; }
    draftPending[dk] = job;
    draftTimers[dk] = setTimeout(function () { delete draftPending[dk]; sendDraft(job, false); }, 1000);
  }
  function sendDraft(job, keepalive) {
    if (moved || isExport || draftVer[job.dk] !== job.ver) return;
    req("/api/draft", { method: "POST", body: { quiz: job.quiz, key: job.key, text: job.text }, keepalive: !!keepalive }).then(function (r) {
      if (draftVer[job.dk] !== job.ver) return;
      if (r.ok) delete unsynced[job.dk]; else unsynced[job.dk] = job;
      hooks.onDraft();
    });
  }
  function clearDraft(tp, qid, key) {
    var dk = dKey(tp, qid, key); clearTimeout(draftTimers[dk]);
    draftVer[dk] = (draftVer[dk] || 0) + 1; delete draftPending[dk]; delete unsynced[dk]; lsDel(dk); hooks.onDraft();
  }
  function flushDrafts(keepalive) {
    if (isExport || down || moved) return;
    var curQid = state && state.quiz ? state.quiz.id : "";
    Object.keys(draftPending).forEach(function (dk) {
      var j = draftPending[dk]; clearTimeout(draftTimers[dk]); delete draftPending[dk];
      if (j && (!curQid || j.quiz === curQid)) sendDraft(j, keepalive);
    });
    Object.keys(unsynced).forEach(function (dk) {
      var j = unsynced[dk];
      if (j && curQid && j.quiz === curQid) sendDraft(j, keepalive);
    });
  }
  function hasUnsynced(tp, qid, key) { return down || !!unsynced[dKey(tp, qid, key)]; }

  /* 基础请求：统一带 X-Arc: 1、超时中断、401/moved 立刻停轮询 */
  function req(url, opt) {
    if (isExport) return Promise.resolve({ ok: false, code: "export" });
    opt = opt || {};
    var ctrl = !opt.keepalive && typeof AbortController === "function" ? new AbortController() : null;
    var tid = ctrl ? setTimeout(function () { ctrl.abort(); }, opt.timeout || 12000) : 0;
    var init = { method: opt.method || "GET", credentials: "same-origin", headers: { "X-Arc": "1" }, signal: ctrl ? ctrl.signal : undefined, keepalive: !!opt.keepalive };
    if (opt.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opt.body); }
    return fetch(url, init).then(function (res) {
      if (tid) clearTimeout(tid);
      return res.text().then(function (txt) {
        var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (res.status === 401 || (data && data.code === "moved")) {
          moved = true; clearTimeout(pollTimer); hooks.onConn("moved", link);
          return { ok: false, code: "moved", msg: (data && data.msg) || "令牌失效，服务重开过" };
        }
        if (data && typeof data === "object") return data;
        if (!res.ok) return { ok: false, network: res.status >= 500, code: "bad", msg: "请求失败（" + res.status + "）" };
        return { ok: true };
      });
    }, function () { if (tid) clearTimeout(tid); return { ok: false, network: true }; });
  }

  /* 轮询：有等待、停在对局页或未答简答/简答订正时 1.5s，否则 4s；上一次没回来不发下一次 */
  function hasWaitQuiz(q) {
    return !!(q && (q.st === "making" || q.grading || (q.concepts || []).some(function (c) {
      return (c.items || []).some(function (x) { return x.st === "wait"; }) || (c.fixes || []).some(function (f) { return f.st === "wait"; });
    })));
  }
  function isFast() {
    if (uncertain || link.st === "busy" || link.pending > 0 || hooks.isDrill() || (hooks.isEssay && hooks.isEssay())) return true;
    if (!state) return false;
    return !!(state.making || hasWaitQuiz(state.quiz) || (state.drill && state.drill.st === "wait") || (state.gaps || []).some(function (g) { return !!g.since; }));
  }
  function schedule() {
    if (isExport || moved) return;
    clearTimeout(pollTimer);
    pollTimer = setTimeout(function () { poll(false); }, isFast() ? 1500 : 4000);
  }
  function applyState(next, reason, meta) {
    var prev = state; state = next; rev = next.rev || "";
    if (next.topic) { topic = next.topic; lsSet("arc-topic", topic); }
    syncClock(next.now); link = next.link || { st: "on", n: 0, since: null, mode: "auto", pending: 0, stale: 0 }; down = false;
    hooks.onConn(link.st || "on", link); hooks.onState(next, prev, reason, meta || null); flushDrafts(false);
  }
  function poll(force) {
    if (isExport || moved || polling) return Promise.resolve();
    polling = true;
    var gen = topicGen, qs = [];
    if (topic) qs.push("topic=" + encodeURIComponent(topic));
    if (rev && !force && !uncertain) qs.push("rev=" + encodeURIComponent(rev));
    return req("/api/state" + (qs.length ? "?" + qs.join("&") : "")).then(function (r) {
      if (gen !== topicGen || r.code === "moved") return;
      if (r.network) { if (!down) { down = true; hooks.onConn("down", link); hooks.onDraft(); } return; }
      if (!r.ok && r.code === "bad" && topic) {
        /* 记住的课题可能被删或改名，清空后让服务挑默认课题 */
        topic = ""; rev = ""; lsDel("arc-topic"); polling = false; return poll(true);
      }
      if (!r.ok) return;
      if (r.same) {
        if (pendingTopic && pendingTopic.gen === gen) pendingTopic = null;
        var wasDown = down; down = false; syncClock(r.now);
        if (r.link) link = r.link;
        hooks.onConn(link.st || "on", link);
        if (wasDown) { hooks.onDraft(); flushDrafts(false); }
        return;
      }
      if (r.state) {
        var reason = "poll", meta = null;
        if (pendingTopic && pendingTopic.gen === gen) {
          reason = "topic"; meta = { elapsed: Date.now() - pendingTopic.startAt }; pendingTopic = null;
        }
        applyState(r.state, reason, meta);
      }
    }).finally(function () { if (gen === topicGen) { polling = false; schedule(); } });
  }
  function wake(force) { if (!isExport && !moved) { clearTimeout(pollTimer); if (!polling) poll(!!force); } }
  function post(path, body, opt) {
    return req(path, { method: "POST", body: body }).then(function (r) {
      if (r.ok && r.state) {
        if (opt && opt.silent) {
          /* 静默同步（例如标星）：只更新本地快照与版本号，不重建列表容器掐断微动效 */
          state = r.state; rev = r.state.rev || rev;
          if (r.state.now) syncClock(r.state.now);
        } else applyState(r.state, "action");
      } else if (r.network && !down) { down = true; hooks.onConn("down", link); hooks.onDraft(); }
      return r;
    });
  }
  function switchTopic(name) {
    if (!name || name === topic) return;
    if (isExport) {
      if (!exportStates[name]) return;
      var prev = state; topic = name; lsSet("arc-topic", topic); state = exportStates[name];
      syncClock(state.now); hooks.onState(state, prev, "topic", { elapsed: 0 }); return;
    }
    topicGen++; topic = name; rev = ""; lsSet("arc-topic", topic);
    pendingTopic = { gen: topicGen, startAt: Date.now() };
    polling = false; clearTimeout(pollTimer); poll(true);
  }
  function start(h) {
    Object.assign(hooks, h || {});
    if (isExport) {
      topic = (topic && exportStates[topic]) ? topic : (exportNames[0] || "");
      state = exportStates[topic] || null;
      if (state) { syncClock(state.now); hooks.onState(state, null, "boot", null); }
      return;
    }
    var asked = new URLSearchParams(location.search).get("topic");
    if (asked) { topic = asked; lsSet("arc-topic", asked); history.replaceState(null, "", location.pathname + location.hash); }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) flushDrafts(true);
      else { hooks.onTick(); wake(false); }
    });
    addEventListener("pagehide", function () { flushDrafts(true); });
    poll(true);
  }

  window.ARCNET = {
    isExport: isExport, generated: boot.generated || "", exportTopics: exportNames,
    state: function () { return state; }, topic: function () { return topic || (state && state.topic) || ""; },
    link: function () { return link; }, isDown: function () { return down; }, isMoved: function () { return moved; },
    uncertain: function (v) { if (arguments.length) { uncertain = v; if (v) schedule(); } return uncertain; },
    serverNow: serverNow, toMs: toMs, get: req, post: post, poll: wake, switchTopic: switchTopic,
    getDraft: getDraft, setDraft: setDraft, clearDraft: clearDraft, hasUnsynced: hasUnsynced, start: start
  };
})();
