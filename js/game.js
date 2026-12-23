/* The game: host logic (owner only), Play view (controls) and Screen view (projector). */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, LET = A.LET;
  function offAll(list) { list.forEach(function (u) { u(); }); list.length = 0; }
  function cls(g, id) { return (g.classes || []).find(function (c) { return c.id === id; }) || { name: '?', color: '#888' }; }
  // disqualified: dq.g = for the whole game, dq.q[question] = for one question; keys 's' + card number (a student) or 'c' + class id
  function outClass(g, cid, qi) { var d = (g && g.dq) || {}; return !!((d.g && d.g['c' + cid]) || (qi != null && d.q && d.q[qi] && d.q[qi]['c' + cid])); }
  function outStud(g, card, qi) { return !!dqMode(g, card, qi); }
  // why a student can't answer: 'class' (his class is out), 'wrong' (counts against his team as a wrong answer), 'out' (taken out of his class's count)
  function dqMode(g, card, qi) {
    var d = (g && g.dq) || {}, r = ((g && g.roster) || {})[card];
    if (r && outClass(g, r[1], qi)) return 'class';
    var v = (d.g && d.g['s' + card]) || (qi != null && d.q && d.q[qi] && d.q[qi]['s' + card]);
    return v ? (v === 'w' ? 'wrong' : 'out') : null;
  }
  A.outClass = outClass; A.outStud = outStud; A.dqMode = dqMode;
  A.rankedClasses = function (G0) { return ranked(G0); };
  // class % scoring: the class gets its share of the question's points — a 10-point question: 25% correct → 2.5, 100% → 10 (one decimal)
  function r1(x) { return Math.round((+x || 0) * 10) / 10; }
  function pctPts(ok, n, P) { return n ? r1(P * ok / n) : 0; }
  function fixT(T) { Object.keys(T).forEach(function (k) { T[k] = r1(T[k]); }); return T; }
  A.pctPts = pctPts; A.r1 = r1;
  function ranked(g, totals, tbw) {
    var T = totals || g.totals || {}, W = tbw || g.tbw || {};
    // a class disqualified for the whole game drops to the bottom
    return (g.classes || []).slice().sort(function (a, b) { return (outClass(g, a.id) - outClass(g, b.id)) || ((T[b.id] || 0) - (T[a.id] || 0)) || ((W[b.id] || 0) - (W[a.id] || 0)); });
  }
  // the highest tie among the places that matter (top 3, or every place with a prize)
  function tieGroup(G0) {
    var r = ranked(G0).filter(function (c) { return !outClass(G0, c.id); }), W = G0.tbw || {}, N = Math.min(r.length, Math.max(3, (G0.prizes || []).filter(Boolean).length));
    var key = function (c) { return (G0.totals[c.id] || 0) + ':' + (W[c.id] || 0); };
    for (var i = 0; i < N; i++) { var grp = r.filter(function (c) { return key(c) === key(r[i]); }); if (grp.length > 1) return { place: i + 1, ids: grp.map(function (c) { return c.id; }) }; }
    return null;
  }
  function needTb(G0) { return (G0.tiebreak || []).length > (G0.tbUsed || 0) && !!tieGroup(G0); }
  A.tieGroup = tieGroup;
  function nMain(G0) { return G0.questions.filter(function (q) { return !q.tb; }).length; }
  function tbClassNames(G0, Q) { return (Q.tbClasses || []).map(function (id) { return cls(G0, id).name; }); }
  var PLACE = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
  function inTb(Q) { return function (c) { return !Q.tb || (Q.tbClasses || []).indexOf(c.id) >= 0; }; }
  A.qCount = function (G0) { var Q = G0.questions[G0.q] || {}; return Q.tb ? '⚖ Tiebreak' : (G0.q + 1) + ' / ' + nMain(G0); };
  A.ranked = ranked;

  /* ================= HOST LOGIC ================= */
  var H = A.Host = {};
  function gid() { return A.G.gid; }
  function g() { return A.G.game; }
  function upd(patch) { return A.save('games/' + gid(), patch, 'update'); }

  H.start = async function (quizId, classIds, title, opts) {
    opts = opts || {};
    var quiz = A.S.quizzes.find(function (q) { return q.id === quizId; }), s = A.settings();
    var chosen = A.S.classes.filter(function (c) { return classIds.indexOf(c.id) >= 0; });
    var roster = {}, totals = {};
    chosen.forEach(function (c) { totals[c.id] = 0; (c.students || []).forEach(function (st) { roster[st.card] = [st.name, c.id]; }); });
    var id = A.newId();
    var game = {
      title: title || quiz.title || 'Game', quizId: quizId, quizTitle: quiz.title || '', created: Date.now(), status: 'live',
      q: 0, phase: 'lobby', closedAt: null, timerEnd: null, scored: {},
      questions: A.clone(quiz.questions || []).filter(function (q) { return q.text || A.qChoices(q).some(Boolean); }),
      classes: chosen.map(function (c) { return { id: c.id, name: c.name, color: c.color, n: (c.students || []).length, rebbe: c.rebbe || '' }; }),
      prizes: (opts.prizes || []).slice(),
      tiebreak: A.clone(quiz.tiebreak || []).filter(function (q) { return q.text && (q.correct || []).length && q.kind !== 'survey'; }), tbUsed: 0, tbw: {},
      roster: roster, totals: totals, log: [], last: null, paused: false, autoDev: A.dev, autoAt: null,
      fonts: { he: quiz.fontHe || s.fontHe, en: quiz.fontEn || s.fontEn },
      cfg: { streakN: s.streakN, streakPts: s.streakPts, achdusPts: s.achdusPts, allAnsweredPts: s.allAnsweredPts, roundWinPts: s.roundWinPts, lockFirst: !!s.lockFirst, auto: opts.auto || { on: !!s.autoOn, ans: s.autoAns || 30, rev: s.autoRev || 8, board: s.autoBoard || 8 }, anon: opts.anon != null ? !!opts.anon : s.anon2 === true, showNames: opts.anon != null ? !opts.anon : s.anon2 !== true, showTop: s.showTop !== false, boardEvery: opts.boardEvery != null ? +opts.boardEvery : (s.boardEvery != null ? +s.boardEvery : 1) }
    };
    await A.save('games/' + id, game);
    await A.save('results/' + id, { q: {}, streak: {} });
    await A.save('config/live', { gid: id });
    return id;
  };
  /* ---- automatic play: how long each step lasts ---- */
  function auto(G0) { var a = G0 && G0.cfg && G0.cfg.auto; return a && a.on ? a : null; }
  function ansMs(G0, Q) { var a = auto(G0); return ((+Q.timer) || (a ? +a.ans || 30 : 0)) * 1000; }
  function stepMs(G0, phase) { var a = auto(G0); if (!a) return 0; return phase === 'closed' ? 2500 : phase === 'reveal' ? (+a.rev || 8) * 1000 : phase === 'board' ? (+a.board || 8) * 1000 : 0; }
  // the timing fields for a new phase (paused: nothing runs until Continue)
  function timing(G0, phase, Q) {
    var now = Date.now(), t = { timerEnd: null, timerDur: null, autoAt: null, pauseLeft: null };
    if (phase === 'open') { var d = ansMs(G0, Q || {}); if (d) { t.timerDur = d; if (!G0.paused) t.timerEnd = now + d; } }
    else { var m = stepMs(G0, phase); if (m && !G0.paused) t.autoAt = now + m; }
    return t;
  }
  A.autoOf = auto;
  H.open = function (qi) {
    var G0 = g(), Q = G0.questions[qi];
    // a question with a video: the kids watch it first, then the question opens
    if (A.Video && A.Video.has(Q) && !(G0.phase === 'video' && G0.q === qi)) return upd({ q: qi, phase: 'video', closedAt: null, timerEnd: null, timerDur: null, autoAt: null, pauseLeft: null, videoCmd: null });
    return upd(Object.assign({ q: qi, phase: 'open', closedAt: null }, timing(G0, 'open', Q)));
  };
  H.openNow = function () { var G0 = g(); if (G0.phase !== 'video') return Promise.resolve(); return upd(Object.assign({ phase: 'open', closedAt: null }, timing(G0, 'open', G0.questions[G0.q]))); };
  // play / pause / replay the video on the projector, from any device that runs the game
  H.videoCmd = function (c) { return upd({ videoCmd: { c: c, at: Date.now() } }); };
  // one step back: leaderboard → answer; closed round → open again; a new question → the last answer
  H.back = function () {
    var G0 = g(), qi = G0.q;
    if (G0.phase === 'board') return upd(Object.assign({ phase: 'reveal' }, timing(G0, 'reveal')));
    if (G0.phase === 'closed') return upd(Object.assign({ phase: 'open', closedAt: null }, timing(G0, 'open', G0.questions[qi])));
    if ((G0.phase === 'open' || G0.phase === 'video' || G0.phase === 'reveal') && qi > 0 && (G0.scored || {})[qi - 1]) return revealOf(G0, qi - 1);
    if ((G0.phase === 'open' || G0.phase === 'video') && qi === 0) return upd({ phase: 'lobby', timerEnd: null, timerDur: null, autoAt: null });
    return Promise.resolve();
  };
  // show a question that was already answered: its answer and its results, without scoring it again
  function revealOf(G0, qi) {
    var rq = (A.G.results && A.G.results.q && A.G.results.q[qi]) || {};
    return upd(Object.assign({ q: qi, phase: 'reveal', closedAt: null, timerEnd: null, timerDur: null, pauseLeft: null, last: { q: qi, per: rq.per || {}, counts: rq.counts || [], bonuses: [], up: null, upBy: 0, again: true } }, timing(G0, 'reveal')));
  }
  A.canBack = function (G0) { return !!G0 && G0.status === 'live' && (G0.phase === 'board' || G0.phase === 'closed' || ((G0.phase === 'open' || G0.phase === 'video') && (G0.q === 0 || (G0.scored || {})[G0.q - 1])) || (G0.phase === 'reveal' && G0.q > 0 && (G0.scored || {})[G0.q - 1])); };
  H.finish = function () { var G0 = g(); if (G0.phase !== 'open') return Promise.resolve(); return upd(Object.assign({ phase: 'closed', closedAt: Date.now() }, timing(G0, 'closed'))); };
  H.pause = function () {
    var G0 = g(), now = Date.now(), left = G0.phase === 'open' ? (G0.timerEnd ? G0.timerEnd - now : null) : (G0.autoAt ? G0.autoAt - now : null);
    return upd({ paused: true, pauseLeft: left == null ? null : Math.max(1500, left), timerEnd: null, autoAt: null });
  };
  H.resume = function () {
    var G0 = g(), now = Date.now(), p = { paused: false, pauseLeft: null, autoDev: A.dev }, Q = G0.questions[G0.q] || {};
    if (G0.phase === 'open') { var d = G0.pauseLeft || ansMs(G0, Q); if (d) { p.timerEnd = now + d; p.timerDur = G0.timerDur || ansMs(G0, Q); } }
    else { var m = G0.pauseLeft || stepMs(G0, G0.phase); if (m) p.autoAt = now + m; }
    return upd(p);
  };
  H.setAuto = function (on) {
    var G0 = g(), cfg = A.clone(G0.cfg || {}); cfg.auto = Object.assign({ ans: 30, rev: 8, board: 8 }, cfg.auto || {}, { on: !!on });
    var G1 = Object.assign({}, G0, { cfg: cfg, paused: false }), Q = G0.questions[G0.q] || {}, p = { cfg: cfg, paused: false, pauseLeft: null, autoDev: A.dev };
    if (G0.phase === 'open') { if (!G0.timerEnd) Object.assign(p, timing(G1, 'open', Q)); }
    else if (G0.phase !== 'lobby' && G0.phase !== 'end') p.autoAt = on ? Date.now() + stepMs(G1, G0.phase) : null;
    return upd(p);
  };
  H.reveal = async function () {
    var G0 = g(), qi = G0.q;
    if (G0.scored && G0.scored[qi]) return upd({ phase: 'reveal' });
    if (G0.phase === 'open') { await H.finish(); await new Promise(function (r) { setTimeout(r, 1800); }); }
    var game = g(), merged = A.merged(), res = score(game, qi, merged, A.G.results);
    var totals = A.clone(game.totals || {}), log = (game.log || []).slice(), now = Date.now();
    game.classes.forEach(function (c) { var p = res.per[c.id]; totals[c.id] = (totals[c.id] || 0) + p.pts + p.bonus; }); fixT(totals);
    res.bonuses.forEach(function (b) { log.push({ id: A.newId(), t: now, c: b.c, pts: b.pts, why: b.why, kind: 'bonus', q: qi, src: b.src || 'auto' }); });
    var tbw = A.clone(game.tbw || {}); (res.tbWin || []).forEach(function (id) { tbw[id] = (tbw[id] || 0) + 1; });
    var before = ranked(game).map(function (c) { return c.id; }), after = ranked(game, totals, tbw).map(function (c) { return c.id; }), up = null, upBy = 0;
    after.forEach(function (id, i) { var d = before.indexOf(id) - i; if (d > upBy) { upBy = d; up = id; } });
    var scored = Object.assign({}, game.scored || {}); scored[qi] = true;
    var rq = {}; rq[qi] = { resp: res.resp, per: res.per, stud: res.stud, counts: res.counts };
    await A.save('results/' + gid(), { q: rq, streak: res.streak }, 'update');
    await upd({ phase: 'reveal', autoAt: timing(game, 'reveal').autoAt, totals: totals, tbw: tbw, log: log, scored: scored, last: { q: qi, per: res.per, counts: res.counts, bonuses: res.bonuses, up: up, upBy: upBy, tbWin: res.tbWin, hot: res.hot || null } });
    A.G.scans.forEach(function (sd) { if (sd._id) A.save('scans/' + sd._id, null, 'delete'); });
  };
  H.board = function () { var G0 = g(); return upd(Object.assign({ phase: 'board' }, timing(G0, 'board'))); };
  H.tiebreak = function () {
    var G0 = g(), grp = tieGroup(G0); if (!grp || !needTb(G0)) return H.end();
    var Q = A.clone(G0.tiebreak[G0.tbUsed || 0]); Q.tb = true; Q.tbClasses = grp.ids; Q.tbPlace = grp.place; Q.mode = 'percent';
    var qs = G0.questions.concat([Q]);
    return upd(Object.assign({ questions: qs, tbUsed: (G0.tbUsed || 0) + 1, q: qs.length - 1, phase: 'open', closedAt: null }, timing(G0, 'open', Q)));
  };
  H.next = function () { var G0 = g(); if (G0.q + 1 < G0.questions.length && (G0.scored || {})[G0.q + 1]) return revealOf(G0, G0.q + 1); return G0.q + 1 < G0.questions.length ? H.open(G0.q + 1) : H.end(); };
  H.end = function () { return upd({ phase: 'end', status: 'ended', ended: Date.now(), timerEnd: null, autoAt: null }); };
  H.points = function (cid, pts, why) {
    var game = g(), totals = A.clone(game.totals || {}), log = (game.log || []).slice();
    totals[cid] = r1((totals[cid] || 0) + pts);
    log.push({ id: A.newId(), t: Date.now(), c: cid, pts: pts, why: why, kind: 'behavior' });
    return upd({ totals: totals, log: log });
  };
  H.undo = function (id) {
    var game = g(), e = (game.log || []).find(function (x) { return x.id === id; }); if (!e) return;
    var totals = A.clone(game.totals || {}); totals[e.c] = r1((totals[e.c] || 0) - e.pts);
    return upd({ totals: totals, log: game.log.filter(function (x) { return x.id !== id; }) });
  };
  // disqualify a student ('s' + card) or a class ('c' + id) for this question (scope 'q') or the whole game ('g'); on = false brings them back
  H.dq = async function (key, scope, on, mode) {
    var game = g(), qi = game.q, dq = A.clone(game.dq || {}), v = mode === 'wrong' && key.charAt(0) === 's' ? 'w' : true; dq.g = dq.g || {}; dq.q = dq.q || {};
    if (on) { if (scope === 'g') dq.g[key] = v; else { dq.q[qi] = dq.q[qi] || {}; dq.q[qi][key] = v; } }
    else { if (dq.g[key]) dq.g[key] = false; if (dq.q[qi] && dq.q[qi][key]) dq.q[qi][key] = false; }
    await upd({ dq: dq });
    if ((g().scored || {})[qi]) await H.rescore(qi);   // already revealed: work this question's points out again
  };
  H.rescore = async function (qi) {
    var game = g(), rq = A.G.results && A.G.results.q && A.G.results.q[qi]; if (!rq || !rq.resp) return;
    var merged = {}; Object.keys(rq.resp).forEach(function (c) { merged[c] = [rq.resp[c]]; });
    var res = score(Object.assign({}, game, { cfg: Object.assign({}, game.cfg || {}, { streakN: 0 }) }), qi, merged, null);   // streaks were counted at the reveal
    var totals = A.clone(game.totals || {}), now = Date.now(), cleared = game.bonusCleared && game.bonusCleared[qi];
    var isSk = function (e) { return e.src === 'streak' || / in a row!$/.test(e.why || ''); };
    var log = (game.log || []).filter(function (e) {
      if (e.kind === 'bonus' && e.q === qi && (!isSk(e) || outClass(game, e.c, qi))) { totals[e.c] = (totals[e.c] || 0) - e.pts; return false; }
      return true;
    });
    game.classes.forEach(function (c) { var o = (rq.per || {})[c.id] || {}; totals[c.id] = (totals[c.id] || 0) - (o.pts || 0) + res.per[c.id].pts; });
    var shown = [];
    if (!cleared) res.bonuses.forEach(function (b) { totals[b.c] = (totals[b.c] || 0) + b.pts; log.push({ id: A.newId(), t: now, c: b.c, pts: b.pts, why: b.why, kind: 'bonus', q: qi, src: 'auto' }); shown.push(b); });
    game.classes.forEach(function (c) { res.per[c.id].bonus = 0; });
    log.forEach(function (e) { if (e.kind === 'bonus' && e.q === qi && res.per[e.c]) { res.per[e.c].bonus += e.pts; if (isSk(e)) shown.push({ c: e.c, pts: e.pts, why: e.why, src: 'streak' }); } });
    var stud = {}; Object.keys(rq.resp).forEach(function (c) { stud[c] = outStud(game, c, qi) ? 0 : ((rq.stud || {})[c] || (res.stud[c] || 0)); });
    var rq2 = {}; rq2[qi] = { resp: rq.resp, per: res.per, stud: stud, counts: res.counts };
    await A.save('results/' + gid(), { q: rq2 }, 'update');
    var p = { totals: fixT(totals), log: log };
    if (game.last && game.last.q === qi) p.last = Object.assign({}, game.last, { per: res.per, counts: res.counts, bonuses: shown });
    await upd(p);
  };
  // take away every bonus and behaviour point given in this game
  H.clearLog = function () {
    var game = g(), totals = A.clone(game.totals || {}), bc = Object.assign({}, game.bonusCleared || {});
    (game.log || []).forEach(function (e) { totals[e.c] = (totals[e.c] || 0) - e.pts; });
    Object.keys(game.scored || {}).forEach(function (k) { bc[k] = true; });
    var p = { totals: fixT(totals), log: [], bonusCleared: bc };
    if (game.last && game.last.per) { var per = A.clone(game.last.per); Object.keys(per).forEach(function (k) { per[k].bonus = 0; }); p.last = Object.assign({}, game.last, { per: per, bonuses: [] }); }
    return upd(p);
  };
  H.pick = function (cid) {
    var G0 = g(), r = G0.roster || {}, pool = Object.keys(r).filter(function (c) { return !cid || r[c][1] === cid; });
    if (!pool.length) { A.note('No students to pick from.'); return Promise.resolve(); }
    var card = pool[Math.floor(Math.random() * pool.length)];
    return upd({ pick: { card: card, cid: cid || null, t: Date.now() } });
  };
  H.leave = function () { return A.save('config/live', { gid: null }); };

  function score(game, qi, merged, results) {
    var Q = game.questions[qi], cfg = game.cfg || {}, roster = game.roster || {};
    var right = Q.kind === 'survey' ? [] : (Q.correct || []), nCh = Q.kind === 'tf' ? 2 : (Q.n || 4);
    var P = (+Q.points || 0) * (Q.double ? 2 : 1), scored = Q.kind !== 'survey' && Q.mode !== 'none' && right.length;
    var counts = [0, 0, 0, 0], per = {}, resp = {}, stud = {}, bonuses = [], isTb = !!Q.tb, tbSet = Q.tbClasses || [], tbWin = null, hot = null;
    var streak = Object.assign({}, (results && results.streak) || {});
    var out = function (card) { return outStud(game, card, qi); }, nOut = {};
    // only students taken out of the count shrink their class; 'counts against the team' stays in it as a wrong answer
    Object.keys(roster).forEach(function (card) { if (dqMode(game, card, qi) === 'out') nOut[roster[card][1]] = (nOut[roster[card][1]] || 0) + 1; });
    // a disqualified student doesn't count at all (not for the class's % either); a disqualified class gets nothing this question
    game.classes.forEach(function (c) { var dq = outClass(game, c.id, qi); per[c.id] = { n: dq ? c.n : Math.max(0, c.n - (nOut[c.id] || 0)), ans: 0, ok: 0, pts: 0, bonus: 0, dq: dq, out: dq ? 0 : (nOut[c.id] || 0) }; });
    Object.keys(merged).forEach(function (card) {
      var r = roster[card], a = merged[card][0]; if (!r || a >= nCh) return;
      resp[card] = a; if (out(card)) return;
      counts[a]++;
      var pc = per[r[1]]; if (!pc || (isTb && tbSet.indexOf(r[1]) < 0)) return;
      pc.ans++; if (right.indexOf(a) >= 0) pc.ok++;
    });
    if (isTb) {
      var best = -1; tbSet.forEach(function (id) { var pc = per[id]; if (pc && pc.n && !pc.dq) best = Math.max(best, pc.ok / pc.n); });
      var win = tbSet.filter(function (id) { var pc = per[id]; return pc && pc.n && !pc.dq && pc.ok / pc.n === best; });
      tbWin = win.length && win.length < tbSet.length ? win : [];
      Object.keys(resp).forEach(function (card) { stud[card] = 0; });
    } else if (scored) {
      game.classes.forEach(function (c) {
        var pc = per[c.id];
        if (pc.dq) pc.pts = 0;
        else if (Q.mode === 'each') pc.pts = P * pc.ok - (+Q.penalty || 0) * (pc.ans - pc.ok);
        else if (Q.mode === 'percent') pc.pts = pctPts(pc.ok, pc.n, P);
        else if (Q.mode === 'all') pc.pts = pc.n && pc.ok * 100 / pc.n >= (+Q.thr || 80) ? P : 0;
      });
      Object.keys(resp).forEach(function (card) { if (out(card)) { stud[card] = 0; return; } var ok = right.indexOf(resp[card]) >= 0; stud[card] = ok ? P : (Q.mode === 'each' ? -(+Q.penalty || 0) : 0); });
      var add = function (cid, pts, why, src) { if (pts && !per[cid].dq) { per[cid].bonus += pts; bonuses.push({ c: cid, pts: pts, why: why, src: src || 'auto' }); } };
      game.classes.forEach(function (c) {
        var pc = per[c.id]; if (!pc.n || pc.dq) return;
        if (cfg.achdusPts && pc.ok === pc.n) add(c.id, cfg.achdusPts, 'Achdus! Whole class correct');
        if (cfg.allAnsweredPts && pc.ans === pc.n) add(c.id, cfg.allAnsweredPts, 'Everyone answered');
      });
      if (cfg.roundWinPts && game.classes.length > 1) {
        var best = 0; game.classes.forEach(function (c) { var pc = per[c.id]; if (pc.n && !pc.dq) best = Math.max(best, pc.ok / pc.n); });
        if (best > 0) game.classes.forEach(function (c) { var pc = per[c.id]; if (pc.n && !pc.dq && pc.ok / pc.n === best) add(c.id, cfg.roundWinPts, 'Top class this round'); });
      }
      // streaks: N right in a row (and 2N, 3N…) — a shout-out on the projector, and bonus points if they're turned on
      if (cfg.streakN) {
        var hits = {}, hotL = [];
        Object.keys(roster).forEach(function (card) {
          if (!(card in resp) || out(card)) return;
          if (right.indexOf(resp[card]) >= 0) {
            streak[card] = (streak[card] || 0) + 1;
            if (streak[card] % cfg.streakN === 0) {
              (hits[roster[card][1]] = hits[roster[card][1]] || []).push(roster[card][0]);
              hotL.push([roster[card][0], roster[card][1], streak[card], +card]);
              if (cfg.streakPts) stud[card] = (stud[card] || 0) + cfg.streakPts;
            }
          } else streak[card] = 0;
        });
        if (cfg.streakPts) Object.keys(hits).forEach(function (cid) {
          if (!per[cid]) return;
          var h = hits[cid];
          add(cid, h.length * cfg.streakPts, (h.length === 1 && !cfg.anon ? h[0] : h.length + (h.length === 1 ? ' student' : ' students')) + ' — ' + cfg.streakN + ' in a row!', 'streak');
        });
        if (hotL.length) {
          hotL.sort(function (a, b) { return b[2] - a[2]; });
          var by = {}; hotL.forEach(function (h) { by[h[1]] = (by[h[1]] || 0) + 1; });
          hot = { max: hotL[0][2], total: hotL.length, by: by, names: hotL.slice(0, 12) };
        }
      }
    }
    return { resp: resp, per: per, stud: stud, counts: counts, bonuses: bonuses, streak: streak, tbWin: tbWin, hot: hot };
  }
  A.score = score;

  /* the clock: closes the round when time is up and, in automatic play, takes the next step.
     One device runs it (the one that started or continued the game); another takes over if it's gone for a few seconds. */
  var acted = '', allSince = 0;
  setInterval(function () {
    var G0 = g(); if (!A.can('host') || !G0 || G0.status !== 'live' || G0.paused || H._busy) return;
    var now = Date.now(), mine = !G0.autoDev || G0.autoDev === A.dev, key = G0.id + ':' + G0.q + ':' + G0.phase;
    function act(fn, at) {
      if (!mine && now < at + 4000) return;                       // the main device will do it
      if (acted === key) return; acted = key; H._busy = true;
      Promise.resolve(mine ? null : upd({ autoDev: A.dev })).then(fn).catch(function (e) { console.error(e); acted = ''; }).finally(function () { H._busy = false; });
    }
    if (G0.phase === 'open') {
      if (G0.timerEnd && now > G0.timerEnd + 300) return act(H.finish, G0.timerEnd);
      // automatic play: everyone has answered -> 3 more seconds, then close
      var Q = G0.questions[G0.q] || {}, r = G0.roster || {}, need = Object.keys(r).filter(function (c) { return !Q.tb || (Q.tbClasses || []).indexOf(r[c][1]) >= 0; }), m = A.merged();
      if (auto(G0) && need.length && need.every(function (c) { return m[c]; })) {
        if (!allSince) allSince = now;
        if (mine && now - allSince > 600 && (!G0.timerEnd || G0.timerEnd - now > 3500) && acted !== key + ':all') { acted = key + ':all'; upd({ timerEnd: now + 3000, timerDur: G0.timerDur || 3000 }); }
      } else allSince = 0;
      return;
    }
    allSince = 0;
    if (!auto(G0) || !G0.autoAt || now < G0.autoAt) return;
    if (G0.phase === 'closed') return act(H.reveal, G0.autoAt);
    if (G0.phase === 'reveal' || G0.phase === 'board') { var a = A.nextAction(G0); if (a) act(a[1], G0.autoAt); }
  }, 400);

  /* the one big button for each phase */
  function boardDue(G0) {
    var n = G0.cfg && G0.cfg.boardEvery != null ? +G0.cfg.boardEvery : 1, qn = G0.q + 1;
    if (!n) return false;
    if (qn >= G0.questions.length) return n === 1;
    return qn % n === 0;
  }
  A.boardDue = boardDue;
  // a second, smaller button: show the leaderboard even when it isn't due
  A.altAction = function (G0) { return G0.phase === 'reveal' && !boardDue(G0) ? ['Show leaderboard now', H.board] : null; };
  A.nextAction = function (G0) {
    var last = G0.q + 1 >= G0.questions.length;
    switch (G0.phase) {
      case 'lobby': return ['Show question 1', function () { return H.open(0); }, 'gold'];
      case 'video': return ['▶ Start the question', H.openNow, 'gold'];
      case 'open': return ['Finish round', H.finish, 'red'];
      case 'closed': return ['Reveal answer', H.reveal, 'gold'];
      case 'reveal': return !last ? (boardDue(G0) ? ['Leaderboard', H.board, ''] : ['Next question', H.next, 'gold']) : (boardDue(G0) || needTb(G0) ? ['Leaderboard', H.board, ''] : ['Final results', H.next, 'gold']);
      case 'board': return !last ? ['Next question', H.next, 'gold'] : needTb(G0) ? ['⚖ Tiebreak question', H.tiebreak, 'gold'] : ['Final results', H.next, 'gold'];
      default: return null;
    }
  };
  /* quizzes from anywhere: write a new one, edit one, or import one */
  A.newQuiz = function () { A.pendingEdit = 'new'; if (A.cur === 'quizzes') A.route(); else A.go('quizzes'); };
  A.editQuiz = function (id) { A.pendingEdit = id; if (A.cur === 'quizzes') A.route(); else A.go('quizzes'); };
  // a new quiz from imported questions (a downloaded GishmaCard quiz brings its language and fonts too)
  A.quizFromImport = function (title, qs, tb, meta) {
    meta = meta || {};
    var z = { title: title, lang: meta.lang || (qs.some(function (q) { return q.lang === 'en'; }) && !qs.some(function (q) { return q.lang === 'he'; }) ? 'en' : 'he'), updated: Date.now(), questions: qs, tiebreak: tb || [] };
    if (meta.fontEn) z.fontEn = meta.fontEn; if (meta.fontHe) z.fontHe = meta.fontHe;
    return z;
  };
  A.importQuiz = function (done) {
    A.importQuestions(function (qs0, title, meta) {
      var sp = A.splitTb(qs0), qs = sp.main;
      var id = A.newId(), z = A.quizFromImport(title, qs, sp.tb, meta);
      A.save('quizzes/' + id, z).then(function () { A.note('“' + title + '” is ready — ' + qs.length + ' questions'); A.confetti(1400); if (done) done(id); });
    });
  };
  /* invite other people to scan: the scanner link, to share, copy or show as a QR code */
  A.invite = function () {
    if (!A.cloud) { A.modal('<h2 style="margin-top:0">👥 Invite people to scan</h2><p>Inviting works on the online site, where your school is saved. Open GishmaCard from its web address and sign in to share a scanner link.</p><div class="rowx end"><button class="btn" data-close>OK</button></div>'); return; }
    var link = A.link('scan'), s = A.settings(), msg = 'Please help scan the cards for our ' + (s.school ? s.school + ' ' : '') + 'GishmaCard game. Open this on your phone: ' + link;
    A.modal('<div class="spread"><h2 style="margin:0">👥 Invite people to scan</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">Send this link to the teachers or helpers who will scan the classes. It opens the scanner on their phone — no account or password. They can only scan; you run the game.</p>' +
      '<div class="invite"><div class="qrbox" id="iqr" aria-label="QR code for the scanner link"></div><div class="stack" style="min-width:0">' +
      '<input readonly id="ilink" value="' + esc(link) + '">' +
      '<div class="rowx">' + (navigator.share ? '<button class="btn gold" id="ishare">Share…</button>' : '') + '<button class="btn" id="icopy">Copy link</button>' +
      '<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">WhatsApp</a>' +
      '<a class="btn ghost" href="mailto:?subject=' + encodeURIComponent('GishmaCard — help scan the cards') + '&body=' + encodeURIComponent(msg) + '">Email</a></div>' +
      '<p class="small muted" style="margin:0">Helpers in the room can also point their phone camera at the QR code.</p></div></div>' +
      (A.principal ? '<p class="small" style="margin:14px 0 0">Someone else running the game with you? <a href="#settings" data-close>Give them full access in Settings →</a></p>' : ''), function (box) {
      A.qr(link, $('#iqr', box));
      $('#icopy', box).onclick = function () { navigator.clipboard.writeText(link).then(function () { A.note('Link copied'); }, function () { $('#ilink', box).select(); A.note('Press and hold the link to copy it'); }); };
      if ($('#ishare', box)) $('#ishare', box).onclick = function () { navigator.share({ title: 'GishmaCard scanner', text: msg, url: link }).catch(function () { }); };
    });
  };
  /* start a new game while one is running: end it, or keep it to resume later */
  /* ⚡ Quick game: every class, the school's usual settings, one tap on a quiz and it's on */
  A.quickGame = function () {
    var cl = A.S.classes.filter(function (c) { return (c.students || []).length; });
    if (!cl.length) { A.note('Add your classes first — then Quick game is one tap'); return A.go('classes'); }
    var qz = A.S.quizzes.filter(function (z) { return (z.questions || []).some(function (q) { return q.text || A.qChoices(q).some(Boolean); }); })
      .sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); });
    var s = A.settings(), autoOn = !!s.autoOn;
    function begin(quiz) {
      return H.start(quiz.id, cl.map(function (c) { return c.id; }), '', { prizes: (s.prizes || []).filter(Boolean) })
        .then(function () { A.go('play'); A.note('⚡ “' + (quiz.title || 'Quiz') + '” is on — put the projector screen up'); });
    }
    function start(quiz) {
      var G0 = g();
      if (!G0 || G0.status !== 'live') return A.run(null, function () { return begin(quiz); });
      A.modal('<h2 style="margin-top:0">End the game that’s running?</h2><p><b dir="auto">' + esc(G0.title) + '</b> is on question ' + (G0.q + 1) + ' of ' + G0.questions.length + '. Its results stay in Reports.</p>' +
        '<div class="rowx end" style="margin-top:14px"><button class="btn ghost" data-close>Cancel</button><button class="btn gold" data-qg>End it and start</button></div>', function (box, close) {
        $('[data-qg]', box).onclick = function () { close(); A.run(null, function () { return H.end().then(function () { return begin(quiz); }); }); };
      });
    }
    var how = 'All ' + cl.length + ' class' + (cl.length === 1 ? '' : 'es') + ' play · ' + (autoOn ? 'it runs by itself — you can pause any time' : 'you press Next to move along') + ' · change these on the Play page';
    if (!qz.length) {
      return A.modal('<h2 style="margin-top:0">⚡ Quick game</h2><p>You don’t have a quiz yet. Try the sample quiz now, or bring in your own.</p>' +
        '<div class="stack" style="margin-top:12px"><button class="btn gold big" data-qs="sample">▶ Play the sample quiz</button><button class="btn ghost" data-qs="imp">⇪ Import a quiz</button><button class="btn ghost" data-qs="write">✎ Write a quiz</button>' +
        '<div class="rowx end"><button class="btn ghost" data-close>Cancel</button></div></div>', function (box, close) {
        $$('[data-qs]', box).forEach(function (b) {
          b.onclick = function () {
            close();
            if (b.dataset.qs === 'imp') return A.importQuiz(function () { A.quickGame(); });
            if (b.dataset.qs === 'write') return A.newQuiz();
            var z = A.sampleQuiz(), id = A.newId(); z.updated = Date.now();
            A.run(null, function () { return A.save('quizzes/' + id, z).then(function () { z.id = id; return begin(z); }); });
          };
        });
      });
    }
    if (qz.length === 1) return start(qz[0]);
    A.modal('<div class="spread"><h2 style="margin:0">⚡ Quick game</h2><button class="x" data-close aria-label="Close">✕</button></div><p class="small muted" style="margin:6px 0 14px">' + esc(how) + '</p>' +
      '<div class="stack quickq">' + qz.slice(0, 12).map(function (z, i) {
        var n = (z.questions || []).length;
        return '<button class="btn ' + (i ? 'ghost' : 'gold') + ' big" data-qz="' + esc(z.id) + '"><span class="grow" dir="auto" style="text-align:start">' + esc(z.title || 'Untitled quiz') + '</span><span class="small" style="opacity:.8">' + n + ' question' + (n === 1 ? '' : 's') + '</span></button>';
      }).join('') + '</div>', function (box, close) {
      $$('[data-qz]', box).forEach(function (b) { b.onclick = function () { close(); start(qz.find(function (z) { return z.id === b.dataset.qz; })); }; });
    });
  };
  A.newGame = function () {
    var G0 = g();
    if (!G0 || G0.status !== 'live') { return H.leave().then(function () { A.go('play'); }); }
    A.modal('<h2 style="margin-top:0">Start a new game?</h2><p><b dir="auto">' + esc(G0.title) + '</b> is still running — question ' + (G0.q + 1) + ' of ' + G0.questions.length + '.</p>' +
      '<div class="stack" style="margin-top:14px"><button class="btn gold big" data-ng="end">End it and start a new game</button>' +
      '<button class="btn ghost" data-ng="keep">Keep it for later, start a new game</button>' +
      '<p class="small muted" style="margin:0">Ended games keep their results in Reports. A game you keep for later stays under “Recent games” on the Play page with a Resume button.</p>' +
      '<div class="rowx end"><button class="btn ghost" data-close>Cancel</button></div></div>', function (box, close) {
      $$('[data-ng]', box).forEach(function (b) {
        b.onclick = function () {
          close();
          A.run(null, function () { return (b.dataset.ng === 'end' ? H.end() : Promise.resolve()).then(function () { return H.leave(); }).then(function () { A.go('play'); A.note('Choose a quiz and classes for the new game'); }); });
        };
      });
    });
  };
  A.phaseName = function (p) { return { lobby: 'Getting ready', video: '🎬 Video', open: 'Scanning open', closed: 'Round finished', reveal: 'Answer shown', board: 'Leaderboard', end: 'Game over' }[p] || p; };
  A.run = function (btn, fn) {
    if (btn) btn.disabled = true;
    return Promise.resolve().then(fn).catch(function (e) { console.error(e); A.note(e && e.code === 'permission-denied' && A.crew ? 'Your ' + A.CREW[A.crew].name + ' link was turned off. Ask the principal for a new one.' : 'That didn’t work — try again.', 4500); }).finally(function () { if (btn) btn.disabled = false; });
  };

  /* disqualify: the buttons for a class or a student */
  function dqButtons(G0, key, isOut, outG) {
    var inQ = G0.phase !== 'lobby' && G0.phase !== 'end', qn = (G0.questions[G0.q] || {}).tb ? 'the tiebreak' : 'question ' + (G0.q + 1);
    if (isOut) return '<button class="btn" data-dq="back">↩ Bring back' + (outG ? '' : ' for ' + qn) + '</button>';
    return (inQ ? '<button class="btn ghost red" data-dq="q">⛔ For ' + qn + '</button>' : '') + '<button class="btn ghost red" data-dq="g">⛔ For the whole game</button>';
  }
  function bindDq(box, key, close) {
    $$('[data-dq]', box).forEach(function (b) { b.onclick = function () { var v = b.dataset.dq, m = $('input[name=dqm]:checked', box); A.run(b, function () { return H.dq(key, v, v !== 'back', m ? m.value : 'out'); }).then(close); }; });
  }
  A.dqStudent = function (card) {
    var G0 = g(), r = (G0.roster || {})[card]; if (!r) return;
    var c = cls(G0, r[1]), clsOut = outClass(G0, r[1], G0.q), d = G0.dq || {}, outG = !!(d.g && d.g['s' + card]), isOut = outG || !!(d.q && d.q[G0.q] && d.q[G0.q]['s' + card]);
    var scored = (G0.scored || {})[G0.q];
    A.modal('<h3>⛔ <bdi>' + esc(r[0]) + '</bdi></h3><p class="small muted" style="margin-top:-4px"><bdi>' + esc(c.name) + '</bdi> · card #' + esc(card) + '</p>' +
      (clsOut ? '<p>The whole class is disqualified' + (outClass(G0, r[1]) ? ' for the game' : ' for this question') + '. Bring the class back from the scoreboard.</p>' :
        (isOut ? '<p class="small">Disqualified ' + (outG ? 'for the whole game' : 'for this question') + ' — ' + (dqMode(G0, card, G0.q) === 'wrong' ? 'counts against the team as a wrong answer.' : 'taken out of the team’s count.') + ' Scanning his card won’t count.' + (scored ? ' This question’s points will be worked out again.' : '') + '</p>'
          : '<p class="small">His answer won’t count, and scanning his card shows “disqualified”. Out for the whole game also means he can’t be in the top 3.' + (scored ? ' This question’s points will be worked out again.' : '') + '</p>' +
            '<div class="dqmode"><b class="small">His team:</b><label class="pstyle"><input type="radio" name="dqm" value="out" checked><span><b>Team not affected</b><small>He’s taken out of his class’s count</small></span></label><label class="pstyle"><input type="radio" name="dqm" value="wrong"><span><b>Counts against the team</b><small>He counts as a wrong answer for his class</small></span></label></div>') +
        '<div class="rowx" style="margin-top:10px">' + dqButtons(G0, 's' + card, isOut, outG) + '</div>') +
      '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Close</button></div>', function (box, close) { bindDq(box, 's' + card, close); });
  };

  /* behaviour points chooser (and disqualify the class) */
  A.pointsDialog = function (cid) {
    var G0 = g(), c = cls(G0, cid), s = A.settings();
    var d = G0.dq || {}, outG = !!(d.g && d.g['c' + cid]), isOut = outG || !!(d.q && d.q[G0.q] && d.q[G0.q]['c' + cid]), scored = (G0.scored || {})[G0.q];
    A.modal('<h3><span class="swatch" style="display:inline-block;vertical-align:middle;background:' + esc(c.color) + '"></span> <span dir="auto">' + esc(c.name) + '</span></h3>' +
      '<div class="rowx" style="margin:10px 0">' + s.behaviors.map(function (b, i) { return '<button class="chip ' + (b.pts >= 0 ? 'plus' : 'minus') + '" data-i="' + i + '"><b>' + (b.pts > 0 ? '+' : '') + b.pts + '</b> <span dir="auto">' + esc(b.label) + '</span></button>'; }).join('') + '</div>' +
      '<div class="f2"><div><label for="cp">Other amount</label><input id="cp" type="number" placeholder="e.g. 10 or -5"></div><div><label for="cw">Reason</label><input id="cw" dir="auto" placeholder="Why?"></div></div>' +
      '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Close</button><button class="btn" id="cgo">Give points</button></div>' +
      '<div class="dqbox"><b>⛔ Disqualify the class</b><p class="small muted">' + (isOut ? 'Out ' + (outG ? 'of the whole game — it can’t win and stays at the bottom of the standings.' : 'for this question — no points or bonuses for it.') : 'For one question: no points or bonuses for it. For the whole game: it drops out of the standings and can’t win.') + (scored && !isOut ? ' This question’s points will be worked out again.' : '') + '</p><div class="rowx">' + dqButtons(G0, 'c' + cid, isOut, outG) + '</div></div>', function (box, close) {
      bindDq(box, 'c' + cid, close);
      $$('[data-i]', box).forEach(function (b) { b.onclick = function () { var x = s.behaviors[+b.dataset.i]; H.points(cid, x.pts, x.label); close(); }; });
      $('#cgo', box).onclick = function () { var p = parseInt($('#cp', box).value, 10); if (!p) return; H.points(cid, p, $('#cw', box).value.trim() || (p > 0 ? 'Bonus' : 'Points off')); close(); };
    });
  };

  /* ================= PLAY (host controls) ================= */
  (function () {
    var subs = [], tick = null;
    A.views.play = {
      render: function (el) {
        var whoOpen = false;
        function draw() {
          var G0 = g();
          if (!G0 || !A.G.gid) return drawStart();
          if (G0.status !== 'live') return drawEnded(G0);
          drawLive(G0);
        }
        var PLACES = ['1st place · מקום ראשון', '2nd place · מקום שני', '3rd place · מקום שלישי', '4th place', '5th place', '6th place', '7th place', '8th place', '9th place', '10th place'];
        function optionsHtml(keep) {
          var s = A.settings(), be = keep ? keep.boardEvery : s.boardEvery != null ? +s.boardEvery : 1, anon = keep ? keep.anon : s.anon2 === true, pz0 = keep ? keep.prizes : s.prizes, pz = (pz0 && pz0.length ? pz0.concat(pz0.length < 3 ? ['', '', ''].slice(pz0.length) : []) : ['', '', '']).slice(0, 10);
          var au = keep && keep.auto ? keep.auto : { on: !!s.autoOn, ans: s.autoAns || 30, rev: s.autoRev || 8, board: s.autoBoard || 8 };
          return '<div class="gopts"><div><label>How the game runs</label><div class="seg" id="gauto"><button type="button" data-v="1"' + (au.on ? ' class="on"' : '') + '>▶ Automatic</button><button type="button" data-v="0"' + (!au.on ? ' class="on"' : '') + '>I press Next</button></div>' +
            '<div class="autotimes" id="gautot"' + (au.on ? '' : ' hidden') + '><label>Time to answer <input type="number" id="gaA" min="5" max="600" value="' + au.ans + '"> sec</label><label>Show the answer <input type="number" id="gaR" min="2" max="120" value="' + au.rev + '"> sec</label><label>Leaderboard <input type="number" id="gaB" min="2" max="120" value="' + au.board + '"> sec</label></div>' +
            '<div class="small muted" id="gautoh">' + autoHelp(au.on) + '</div></div>' +
            '<div class="f2"><div><label for="gbe">Leaderboard on the screen</label><select id="gbe">' +
            [[1, 'After every question'], [3, 'Every 3 questions'], [5, 'Every 5 questions'], [10, 'Every 10 questions'], [20, 'Every 20 questions'], [0, 'Only at the end']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === be ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
            '<div><label>Student names on the projector</label><div class="seg" id="ganon"><button type="button" data-v="1"' + (anon ? ' class="on"' : '') + '>Anonymous</button><button type="button" data-v="0"' + (!anon ? ' class="on"' : '') + '>Show who’s scanned</button></div><div class="small muted" id="ganonh">' + anonHelp(anon) + '</div></div></div>' +
            (A.musicStyles ? '<div class="gmusic"><div class="spread"><label style="margin:0">🎵 Music</label><button type="button" class="btn sm ghost" id="gmusicmore">More music settings</button></div>' + A.musicStyles(true) + '</div>' : '') +
            '<details class="prizes"' + (pz.some(Boolean) ? ' open' : '') + '><summary><span class="pz-ic" aria-hidden="true">🏆</span><span><b>Prizes</b> <span class="muted">(optional)</span><span class="small muted" style="display:block">What the winning classes get — shown on the screen and printed on the certificates.</span></span></summary>' +
            '<div class="stack" id="gpz" style="margin-top:10px">' + pz.map(prizeRow).join('') + '</div><button type="button" class="btn sm ghost" id="gpzadd" style="margin-top:8px">Add a place</button></details></div>';
        }
        function autoHelp(on) { return on ? 'The game moves on by itself — you start it, and can pause, continue or skip ahead any time. A question’s own timer wins over “Time to answer”; if everyone has answered, it moves on after 3 seconds.' : 'You press the button for every step: show the question, finish the round, reveal, leaderboard, next.'; }
        function anonHelp(anon) { return anon ? 'The screen shows only how many answered. You still see every student’s answer on this page.' : 'Each class’s names light up on the screen as their cards are scanned, so you can see who still needs a scan. Never what they answered.'; }
        function prizeRow(v, i) { return '<div class="pzrow"><span class="medal m' + Math.min(i, 3) + '">' + (i + 1) + '</span><input dir="auto" data-pz placeholder="' + PLACES[i] + (i === 0 ? ' — e.g. Pizza party · פיצה' : '') + '" value="' + esc(v || '') + '"></div>'; }
        function bindOptions() {
          var sa = $('#gauto', el);
          if (sa) sa.onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; $$('button', sa).forEach(function (x) { x.classList.toggle('on', x === b); }); var on = b.dataset.v === '1'; $('#gautot', el).hidden = !on; $('#gautoh', el).textContent = autoHelp(on); };
          var seg = $('#ganon', el); if (!seg) return;
          seg.onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; $$('button', seg).forEach(function (x) { x.classList.toggle('on', x === b); }); $('#ganonh', el).textContent = anonHelp(b.dataset.v === '1'); };
          $('#gpzadd', el).onclick = function () { var box = $('#gpz', el), n = box.children.length; if (n >= 10) return; box.insertAdjacentHTML('beforeend', prizeRow('', n)); box.lastElementChild.querySelector('input').focus(); };
        }
        function readOptions() {
          var prizes = $$('[data-pz]', el).map(function (i) { return i.value.trim(); });
          while (prizes.length && !prizes[prizes.length - 1]) prizes.pop();
          var on = $('#ganon .on', el);
          var ao = $('#gauto .on', el), num = function (id, d, lo, hi) { var v = parseInt(($('#' + id, el) || {}).value, 10); return isNaN(v) ? d : Math.max(lo, Math.min(hi, v)); };
          return { boardEvery: +$('#gbe', el).value, anon: on ? on.dataset.v === '1' : true, prizes: prizes, auto: { on: ao ? ao.dataset.v === '1' : false, ans: num('gaA', 30, 5, 600), rev: num('gaR', 8, 2, 120), board: num('gaB', 8, 2, 120) } };
        }
        /* the start screen: 1 choose a quiz (import / write / pick), 2 choose classes, 3 options and start */
        var selQ = null, form = null;
        function saveForm() {
          if (!$('#go', el) && !$('#qpick', el)) return;
          form = { title: $('#gt', el) ? $('#gt', el).value : '', off: $$('.chip input[type=checkbox]', el).filter(function (i) { return !i.checked; }).map(function (i) { return i.value; }), opts: $('#gbe', el) ? readOptions() : null };
        }
        function quizCard(z) {
          var n = (z.questions || []).length, on = z.id === selQ;
          return '<div class="qcard' + (on ? ' on' : '') + '"><label class="qsel"><input type="radio" name="qsel" value="' + esc(z.id) + '"' + (on ? ' checked' : '') + '><span class="Llang' + (z.lang === 'en' ? '' : ' he') + '">' + (z.lang === 'en' ? 'E' : 'ע') + '</span>' +
            '<span class="grow"><b dir="auto">' + esc(z.title || 'Untitled quiz') + '</b><span class="small muted" style="display:block">' + n + ' question' + (n === 1 ? '' : 's') + ' · ⚖ ' + (z.tiebreak || []).length + ' tiebreak' + (z.updated ? ' · ' + new Date(z.updated).toLocaleDateString() : '') + '</span></span>' +
            '</label><button type="button" class="btn sm ghost" data-edit="' + esc(z.id) + '">Edit</button></div>';
        }
        function drawStart() {
          if (!A.owner) {   // the Director: the principal starts the game, then its controls show here
            el.innerHTML = '<div class="hero"><div><h1>🖥️ You’re the Director</h1><p>When the principal starts a game, its controls show up here by themselves. Open the projector screen on the computer that’s connected to the projector.</p><div class="rowx"><a class="btn gold" href="#screen">Open the projector screen</a></div></div></div>';
            return;
          }
          saveForm();
          var qz = A.S.quizzes.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }), cl = A.S.classes;
          if (A.pendingQuiz) { selQ = A.pendingQuiz; A.pendingQuiz = null; }
          if (!qz.some(function (z) { return z.id === selQ; })) selQ = qz.length ? qz[0].id : null;
          var off = form ? form.off : [];
          el.innerHTML = '<div class="spread"><h1>Start a new game</h1><button type="button" class="btn ghost" id="invite">👥 Game crew & scanners</button></div>' + (A.crewLine ? A.crewLine() : '') +
            (cl.some(function (c) { return (c.students || []).length; }) ? '<div class="quickbar"><span><b>In a hurry?</b> Every class plays with your usual settings — just pick the quiz.</span><button type="button" class="btn gold" id="quickPlay">⚡ Quick game</button></div>' : '') +
            '<div class="startgrid"><div class="stack">' +
            // step 1 — the quiz
            '<div class="panel"><div class="stephd"><span class="stepn">1</span><h3>Choose a quiz</h3></div>' +
            '<div class="qacts"><button type="button" class="qact main" id="qImp"><span class="qi">⇪</span><b>Import a quiz from a file</b><span class="small">Excel, Word, CSV or a ZIP with pictures</span></button>' +
            '<button type="button" class="qact" id="qNew"><span class="qi">✎</span><b>Write a new quiz</b><span class="small">Type your own questions</span></button>' +
            (qz.length ? '' : '<button type="button" class="qact" id="qSample"><span class="qi">★</span><b>Try the sample quiz</b><span class="small">6 questions to see how it works</span></button>') + '</div>' +
            (qz.length ? '<p class="small muted" style="margin:14px 0 8px">…or use one of your quizzes:</p><div class="qpick" id="qpick">' + qz.map(quizCard).join('') + '</div>' : '') + '</div>' +
            // step 2 — the classes
            '<div class="panel"><div class="stephd"><span class="stepn">2</span><h3>Classes playing</h3></div>' +
            (cl.length ? '<div class="rowx">' + cl.map(function (c) { return '<label class="chip" style="margin:0"><input type="checkbox"' + (off.indexOf(c.id) < 0 ? ' checked' : '') + ' value="' + esc(c.id) + '" style="width:auto;min-height:0"> <span class="dot" style="background:' + esc(c.color) + '"></span><span dir="auto">' + esc(c.name) + '</span> <span class="muted small">' + (c.students || []).length + '</span></label>'; }).join('') + '</div>'
              : '<p class="muted" style="margin:0 0 10px">No classes yet — add your students first.</p><div class="rowx"><button type="button" class="btn" id="cImp">Import a student list</button><a class="btn ghost" href="#classes">Add classes by hand</a></div>') + '</div>' +
            // step 3 — options and start
            '<div class="panel stack"><div class="stephd"><span class="stepn">3</span><h3>Name it and start</h3></div>' +
            '<div><label for="gt">Game name (shown on the screen)</label><input id="gt" dir="auto" placeholder="Yud Shevat Farbrengen Quiz" value="' + esc(form ? form.title : '') + '"></div>' +
            optionsHtml(form && form.opts) +
            '<button class="btn gold big" id="go"' + (selQ && cl.length ? '' : ' disabled') + '>Start the game</button>' + (selQ && cl.length ? '' : '<p class="small muted" style="margin:0">' + (!selQ ? 'Choose or import a quiz first.' : 'Add your classes first.') + '</p>') + '</div>' +
            '</div><div class="panel howpanel"><h3>How a round works</h3><ol class="small" style="padding-inline-start:20px;margin:0"><li>Show the question — scanning opens on every teacher’s phone.</li><li>Teachers snap their classes; the screen counts answers live.</li><li><b>Finish round</b> — only you can do this. Late scans don’t count.</li><li><b>Reveal</b> — points, bonuses and streaks are added.</li><li><b>Leaderboard</b>, then the next question.</li></ol><p class="small muted" style="margin-top:10px">Give or take behaviour points any time from the scoreboard.</p></div></div>' +
            recent();
          // quiz actions
          $('#qImp', el).onclick = function () {
            A.importQuestions(function (qs0, title) {
              var sp = A.splitTb(qs0), qs = sp.main;
              var id = A.newId(), z = { title: title, lang: qs.some(function (q) { return q.lang === 'en'; }) && !qs.some(function (q) { return q.lang === 'he'; }) ? 'en' : 'he', updated: Date.now(), questions: qs, tiebreak: sp.tb };
              saveForm(); selQ = id;
              A.save('quizzes/' + id, z).then(function () { A.note('“' + title + '” is ready — ' + qs.length + ' questions'); A.confetti(1400); drawStart(); });
            });
          };
          $('#qNew', el).onclick = function () { A.newQuiz(); };
          $('#invite', el).onclick = function () { if (A.crewDialog) A.crewDialog(); else A.invite(); };
          if (A.bindCrewLine) A.bindCrewLine(el);
          if ($('#quickPlay', el)) $('#quickPlay', el).onclick = A.quickGame;
          if ($('#qSample', el)) $('#qSample', el).onclick = function () { var id = A.newId(); saveForm(); selQ = id; A.save('quizzes/' + id, A.sampleQuiz()).then(drawStart); };
          if ($('#cImp', el)) $('#cImp', el).onclick = A.importStudents;
          $$('[name=qsel]', el).forEach(function (r) { r.onchange = function () { selQ = r.value; $$('.qcard', el).forEach(function (c) { c.classList.toggle('on', c.querySelector('input').checked); }); var g0 = $('#go', el); if (g0 && cl.length) g0.disabled = false; }; });
          $$('[data-edit]', el).forEach(function (b) { b.onclick = function (e) { e.preventDefault(); A.editQuiz(b.dataset.edit); }; });
          var go = $('#go', el);
          go.onclick = function () {
            var ids = $$('.chip input[type=checkbox]', el).filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
            if (!ids.length) { A.note('Pick at least one class.'); return; }
            var quiz = qz.find(function (z) { return z.id === selQ; });
            if (!quiz) { A.note('Choose a quiz first.'); return; }
            if (!(quiz.questions || []).length) { A.note('That quiz has no questions yet.'); return; }
            var o = readOptions(), st = A.settings(), gname = $('#gt', el).value.trim();
            if (st.boardEvery !== o.boardEvery || st.anon2 !== o.anon || JSON.stringify(st.prizes || []) !== JSON.stringify(o.prizes) || !!st.autoOn !== o.auto.on || st.autoAns !== o.auto.ans || st.autoRev !== o.auto.rev || st.autoBoard !== o.auto.board)
              A.save('config/settings', Object.assign(A.clone(A.S.settings || {}), { boardEvery: o.boardEvery, anon2: o.anon, prizes: o.prizes, autoOn: o.auto.on, autoAns: o.auto.ans, autoRev: o.auto.rev, autoBoard: o.auto.board }));
            var startIt = function () { form = null; return A.run(go, function () { return H.start(quiz.id, ids, gname, o); }); };
            var tbN = (quiz.tiebreak || []).filter(function (q) { return q.text && (q.correct || []).length; }).length;
            if (tbN < 3 && ids.length > 1) tbAsk(quiz, tbN, startIt); else startIt();
          };
          bindOptions();
          bindRecent();
          if (A.bindMusicStyles) A.bindMusicStyles(el); if ($('#gmusicmore', el)) $('#gmusicmore', el).onclick = function () { A.musicDialog(); };
        }
        /* fewer than 3 tiebreak questions: offer to add some before starting */
        function tbAsk(quiz, n, startIt) {
          A.modal('<h2 style="margin-top:0">⚖ Tiebreak questions</h2><p>If classes finish <b>tied</b> for a top place, a tiebreak question decides the winner. <b dir="auto">' + esc(quiz.title || 'This quiz') + '</b> has <b>' + n + '</b> — we recommend <b>3 to 5</b>.</p>' +
            '<div class="stack" style="margin-top:12px"><button class="btn gold" data-tb="imp">⇪ Import tiebreak questions from a file</button><button class="btn ghost" data-tb="write">✎ Write them now</button><button class="btn ghost" data-tb="go">Start without ' + (n ? 'more' : 'them') + '</button>' +
            '<div class="rowx end"><button class="btn ghost" data-close>Cancel</button></div></div>', function (box, close) {
            $$('[data-tb]', box).forEach(function (b) {
              b.onclick = function () {
                close();
                if (b.dataset.tb === 'go') return startIt();
                if (b.dataset.tb === 'write') { A.pendingTab = 'tiebreak'; return A.editQuiz(quiz.id); }
                A.importQuestions(function (qs) {
                  var sp = A.splitTb(qs), add = sp.main.concat(sp.tb), z = A.clone(quiz); delete z.id;
                  z.tiebreak = (z.tiebreak || []).concat(add); z.updated = Date.now();
                  A.save('quizzes/' + quiz.id, z).then(function () { quiz.tiebreak = z.tiebreak; A.note(add.length + ' tiebreak questions added'); startIt(); });
                }, 'tb');
              };
            });
          });
        }
        function recent() {
          var gs = A.S.games.slice(0, 6); if (!gs.length) return '';
          return '<h3 style="margin-top:26px">Recent games</h3><div class="list">' + gs.map(function (x) {
            return '<div class="item"><span class="pill ' + (x.status === 'live' ? 'live' : 'wait') + '">' + (x.status === 'live' ? 'Live' : 'Ended') + '</span><div class="grow"><b dir="auto">' + esc(x.title) + '</b><div class="small muted">' + new Date(x.created).toLocaleString() + '</div></div>' +
              (x.status === 'live' ? '<button class="btn sm" data-resume="' + esc(x.id) + '">Resume</button>' : '<a class="btn sm ghost" href="#reports" data-rep="' + esc(x.id) + '">Report</a>') + '</div>';
          }).join('') + '</div>';
        }
        function bindRecent() {
          $$('[data-resume]', el).forEach(function (b) { b.onclick = function () { A.save('config/live', { gid: b.dataset.resume }); }; });
          $$('[data-rep]', el).forEach(function (b) { b.onclick = function () { A.reportGame = b.dataset.rep; }; });
        }
        function drawEnded(G0) {
          var top = ranked(G0)[0];
          el.innerHTML = '<div class="hero"><div><h1>Mazal tov' + (top ? ', <span dir="auto">' + esc(top.name) + '</span>' : '') + '!</h1><p>' + esc(G0.title) + ' is over. The final standings are on the screen.</p><div class="rowx"><button class="btn gold" id="newG">New game</button><a class="btn ghost" href="#reports" id="rep" style="background:rgba(255,255,255,.15);color:#fff;box-shadow:none">See the report</a></div></div></div>' +
            A.awardsPanel(G0);
          A.bindAwards(el, G0);
          if (!A.owner) { $('#newG', el).remove(); $('#rep', el).remove(); return; }
          $('#newG', el).onclick = function () { A.run(this, H.leave); };
          $('#rep', el).onclick = function () { A.reportGame = G0.id; };
        }
        function drawLive(G0) {
          var Q = G0.questions[G0.q] || {}, ch = A.qChoices(Q), act = A.nextAction(G0), merged = A.merged(), roster = G0.roster || {};
          var perC = {}; G0.classes.forEach(function (c) { perC[c.id] = 0; });
          var answered = 0, done = G0.last && G0.last.q === G0.q && (G0.phase === 'reveal' || G0.phase === 'board');
          if (done) G0.classes.forEach(function (c) { var p = G0.last.per[c.id]; perC[c.id] = p ? p.ans : 0; answered += perC[c.id]; });
          else Object.keys(merged).forEach(function (card) { var r = roster[card]; if (r && perC[r[1]] != null) { perC[r[1]]++; answered++; } });
          var total = Object.keys(roster).length, scanners = new Set(A.G.scans.map(function (s) { return s.by + s.dev; })).size;
          var showQ = G0.phase !== 'lobby';
          el.innerHTML =
            '<div class="spread lhead"><div><span class="pill live">Live</span> <b dir="auto" style="font-size:18px">' + esc(G0.title) + '</b></div><button class="btn sm ghost lmore" id="lmore" aria-label="More game options">⋯</button><div class="rowx lhacts"><a class="btn sm ghost" href="#screen">Open screen</a><a class="btn sm ghost" href="#scan">Open scanner</a><button class="btn sm ghost" id="endG">End game</button><button class="btn sm ghost" id="inv2">👥 Crew & scanners</button>' + (A.owner ? '<button class="btn sm gold" id="newG2">＋ New game</button>' : '') + '</div></div>' +
            '<div class="two" style="margin-top:14px"><div class="stack">' +
            '<div class="panel white"><div class="spread"><span class="pill ' + (G0.phase === 'open' ? 'open' : 'wait') + '">' + A.phaseName(G0.phase) + '</span><span class="muted">' + (Q.tb ? '⚖ Tiebreak for ' + PLACE[(Q.tbPlace || 1) - 1] + ' place — only ' + tbClassNames(G0, Q).map(A.bdi).join(' & ') + ' count' : 'Question ' + (G0.q + 1) + ' of ' + nMain(G0)) + '</span><span class="timer" id="tmr" hidden></span></div>' +
            (showQ ? '<p class="qtext ' + (Q.lang !== 'en' ? 'heb' : '') + '" dir="' + (Q.lang !== 'en' ? 'rtl' : 'ltr') + '" style="font-size:26px;color:var(--ink);margin:14px 0">' + esc(Q.text) + '</p>' +
              '<div class="list" dir="' + (Q.lang !== 'en' ? 'rtl' : 'ltr') + '">' + ch.map(function (c, j) { var ok = (Q.correct || []).indexOf(j) >= 0 && Q.kind !== 'survey'; return '<div class="item"' + (ok ? ' style="box-shadow:0 0 0 2px var(--ok)"' : '') + '>' + A.Lb(j) + '<span class="grow" dir="auto">' + esc(c) + '</span>' + (ok ? '<b style="color:var(--ok)">✓</b>' : '') + '</div>'; }).join('') + '</div>' +
              '<p class="small muted" style="margin-top:8px">' + markLine(Q) + '</p>'
              : '<p style="margin:14px 0">Classes are ready. When you show question 1, scanning opens on every phone.</p>') +
            '<div class="rowx actrow" style="margin-top:14px">' + (act ? '<button class="btn big ' + act[2] + '" id="act">' + act[0] + '</button>' : '') +
            (G0.phase === 'open' ? '<button class="btn ghost" id="skipRev">Finish & reveal</button>' : '') + (A.altAction(G0) ? '<button class="btn ghost" id="alt">' + A.altAction(G0)[0] + '</button>' : '') + (A.canBack(G0) ? '<button class="btn ghost" id="goBack">◀ Back</button>' : '') + '</div>' +
            (G0.phase === 'video' ? '<div class="rowx" style="margin-top:8px"><span class="small muted">🎬 On the projector:</span><button class="btn sm ghost" data-vc="play">⏯ Play / pause</button><button class="btn sm ghost" data-vc="replay">↺ Replay</button></div>' : '') +
            (G0.phase === 'reveal' || G0.phase === 'board' ? '<p class="small muted" style="margin:8px 0 0">' + boardNote(G0) + '</p>' : '') + autoBar(G0) + '</div>' +
            (showQ ? '<div class="panel"><div class="spread"><h3 style="margin:0">Answers in: ' + answered + ' of ' + total + '</h3>' + (done ? '' : '<span class="small muted">' + scanners + ' scanner' + (scanners === 1 ? '' : 's') + ' this round</span>') + '</div><div class="stack" style="margin-top:10px">' +
              G0.classes.map(function (c) { var pct = c.n ? Math.round(perC[c.id] * 100 / c.n) : 0; return '<div><div class="spread small"><span><span class="dot" style="background:' + esc(c.color) + '"></span> <span dir="auto">' + esc(c.name) + '</span></span><span>' + perC[c.id] + ' / ' + c.n + '</span></div><div class="bar"><i style="width:' + pct + '%;background:' + esc(c.color) + '"></i></div></div>'; }).join('') + '</div></div>' + whoPanel(G0, done) : '') +
            '</div><div class="stack">' +
            '<div class="panel"><div class="spread"><h3 style="margin:0">Scoreboard</h3><span class="small muted">' + (A.can('ref') ? 'Tap a class to give or take points, or to disqualify it' : 'The Mashgiach gives and takes points') + '</span></div><div class="list" style="margin-top:10px">' +
            ranked(G0).map(function (c, i) { return '<button class="team" data-c="' + esc(c.id) + '" style="border:0;cursor:pointer;text-align:start;color:inherit;font:inherit"><span class="rk muted">' + (i + 1) + '</span><span><span class="dot" style="background:' + esc(c.color) + '"></span> <b dir="auto">' + esc(c.name) + '</b>' + (outClass(G0, c.id, G0.q) ? ' <span class="dqtag">⛔ ' + (outClass(G0, c.id) ? 'Out of the game' : 'Out this question') + '</span>' : '') + '</span><span class="pts">' + (G0.totals[c.id] || 0) + '</span><span class="chip plus" style="min-height:32px;padding:4px 10px">±</span></button>'; }).join('') + '</div></div>' +
            (A.musicStyles ? '<div class="panel"><div class="spread"><h3 style="margin:0">🎵 Music</h3><button class="btn sm ghost" id="lmusic">More</button></div><div style="margin-top:10px">' + A.musicStyles(true) + '</div></div>' : '') +
            '<div class="panel"><div class="spread"><h3 style="margin:0">Bonuses & behaviour</h3>' + ((G0.log || []).length ? '<button class="btn sm ghost red" id="clrB">🧹 Clear all</button>' : '') + '</div><div class="list log" style="margin-top:10px">' + ((G0.log || []).slice().reverse().slice(0, 40).map(function (e) {
              var c = cls(G0, e.c); return '<div class="item"><b style="color:' + (e.pts >= 0 ? 'var(--ok)' : 'var(--bad)') + '">' + (e.pts > 0 ? '+' : '') + e.pts + '</b><span class="grow"><span dir="auto">' + esc(c.name) + '</span> · <span dir="auto">' + esc(e.why) + '</span></span><button class="x" data-undo="' + esc(e.id) + '" aria-label="Undo">↶</button></div>';
            }).join('') || '<p class="small muted">Nothing yet.</p>') + '</div></div></div></div>';
          if ($('#act', el)) $('#act', el).onclick = function () { A.run(this, act[1]); };
          if ($('#skipRev', el)) $('#skipRev', el).onclick = function () { A.run(this, H.reveal); };
          if ($('#goBack', el)) $('#goBack', el).onclick = function () { A.run(this, H.back); };
          $$('[data-vc]', el).forEach(function (b) { b.onclick = function () { A.run(b, function () { return H.videoCmd(b.dataset.vc); }); }; });
          if ($('#alt', el)) $('#alt', el).onclick = function () { A.run(this, A.altAction(G0)[1]); };
          if ($('#abPause', el)) $('#abPause', el).onclick = function () { A.run(this, G0.paused ? H.resume : H.pause); };
          if ($('#abMode', el)) $('#abMode', el).onclick = function () { A.run(this, function () { return H.setAuto(!auto(G0)); }); };
          var wd = $('#who', el); if (wd) wd.addEventListener('toggle', function () { whoOpen = wd.open; });
          if (A.bindMusicStyles) A.bindMusicStyles(el); if ($('#lmusic', el)) $('#lmusic', el).onclick = function () { A.musicDialog(); };
          if ($('#newG2', el)) $('#newG2', el).onclick = A.newGame; $('#inv2', el).onclick = function () { A.owner && A.crewDialog ? A.crewDialog() : A.invite(); };
          $('#lmore', el).onclick = function () {   // phones: the same buttons, in a sheet from the bottom
            var sh = document.createElement('div'); sh.className = 'sheet';
            sh.innerHTML = '<div class="sheetbox"><span class="grab" aria-hidden="true"></span><div class="lsheet">' +
              '<a href="#screen">🖥️ <b>Open the projector screen</b></a><a href="#scan">📷 <b>Open the scanner</b></a><button data-l="inv">👥 <b>' + (A.owner ? 'Game crew & scanners' : 'Invite people to scan') + '</b></button>' + ((G0.log || []).length && A.can('ref') ? '<button data-l="clr">🧹 <b>Clear all bonuses</b></button>' : '') + '<button data-l="new">＋ <b>Start a new game</b></button><button data-l="end" class="red">■ <b>End this game</b></button></div></div>';
            function close() { sh.classList.add('out'); setTimeout(function () { sh.remove(); }, 180); }
            sh.onclick = function (e) {
              var b = e.target.closest('[data-l]'); if (e.target === sh || e.target.closest('a')) return close(); if (!b) return; close();
              if (b.dataset.l === 'inv') { if (A.owner && A.crewDialog) A.crewDialog(); else A.invite(); } else if (b.dataset.l === 'clr') clearBonuses(); else if (b.dataset.l === 'new') A.newGame(); else A.confirm('End the game now?', 'End game', function () { H.end(); });
            };
            document.body.appendChild(sh);
          };
          $('#endG', el).onclick = function () { A.confirm('End the game now?', 'End game', function () { H.end(); }); };
          var ref = A.can('ref');
          $$('[data-c]', el).forEach(function (b) { b.onclick = function () { if (ref) A.pointsDialog(b.dataset.c); else A.note('Points and disqualifying are the Mashgiach’s job.'); }; });
          $$('[data-undo]', el).forEach(function (b) { if (!ref) b.remove(); else b.onclick = function () { H.undo(b.dataset.undo); }; });
          if ($('#clrB', el)) { if (!ref) $('#clrB', el).remove(); else $('#clrB', el).onclick = clearBonuses; }
          $$('[data-dqs]', el).forEach(function (b) { b.onclick = function () { if (ref) A.dqStudent(b.dataset.dqs); }; });
          timer();
        }
        function clearBonuses() {
          var G0 = g(), n = (G0.log || []).length, sum = {};
          (G0.log || []).forEach(function (e) { sum[e.c] = (sum[e.c] || 0) + e.pts; });
          var lines = G0.classes.filter(function (c) { return sum[c.id]; }).map(function (c) { return '\u2068' + c.name + '\u2069 ' + (sum[c.id] > 0 ? '−' : '+') + Math.abs(sum[c.id]); }).join(' · ');
          A.confirm('Clear all ' + n + ' bonus' + (n === 1 ? '' : 'es') + ' in this game? The points go back: ' + lines + '.', 'Clear all', function () { A.run(null, H.clearLog).then(function () { A.note('Bonuses cleared'); }); });
        }
        function autoBar(G0) {
          var a = auto(G0);
          if (!a) return '<div class="autobar manual"><span class="abs">✋ <b>Manual</b> — you press each step</span><button class="btn sm ghost" id="abMode">▶ Switch to automatic</button></div>';
          if (G0.phase === 'lobby') return '<div class="autobar"><span class="abs">▶ <b>Automatic</b> — press <b>Show question 1</b> and the game runs by itself</span><button class="btn sm ghost" id="abMode">Switch to manual</button></div>';
          return '<div class="autobar' + (G0.paused ? ' paused' : '') + '"><span class="abs">' + (G0.paused ? '⏸ <b>Paused</b> — nothing moves until you continue' : '▶ <b>Automatic</b> — <span id="abNext">next step soon</span>') + '</span>' +
            '<button class="btn sm ' + (G0.paused ? 'gold' : '') + '" id="abPause">' + (G0.paused ? '▶ Continue' : '⏸ Pause') + '</button><button class="btn sm ghost" id="abMode">Switch to manual</button></div>';
        }
        function boardNote(G0) {
          var n = G0.cfg && G0.cfg.boardEvery != null ? +G0.cfg.boardEvery : 1;
          return n === 1 ? 'The leaderboard shows after every question.' : n ? 'The leaderboard shows every ' + n + ' questions — you can still show it any time.' : 'The leaderboard shows only at the end — you can still show it any time.';
        }
        /* only the host sees this: every student's answer for this question */
        function whoPanel(G0, done) {
          var Q = G0.questions[G0.q] || {}, roster = G0.roster || {}, ans = {}, rq = A.G.results && A.G.results.q && A.G.results.q[G0.q];
          if (done && rq) ans = rq.resp || {};
          else { var m = A.merged(); Object.keys(m).forEach(function (c) { ans[c] = m[c][0]; }); }
          var right = Q.kind === 'survey' ? [] : (Q.correct || []), marks = done && right.length, anon = G0.cfg && G0.cfg.anon;
          var body = G0.classes.map(function (c) {
            var cards = Object.keys(roster).filter(function (k) { return roster[k][1] === c.id; }).sort(function (a, b) { return a - b; });
            var got = cards.filter(function (k) { return ans[k] != null; }).length;
            return '<div class="whocls"><div class="spread small"><b><span class="dot" style="background:' + esc(c.color) + '"></span> <bdi>' + esc(c.name) + '</bdi>' + (outClass(G0, c.id, G0.q) ? ' <span class="dqtag">⛔ Disqualified</span>' : '') + '</b><span class="muted">' + got + ' / ' + cards.length + '</span></div><div class="whogrid">' +
              cards.map(function (k) {
                var a = ans[k], dq = outStud(G0, k, G0.q), st = dq ? 'dq' : a == null ? 'none' : marks ? (right.indexOf(a) >= 0 ? 'ok' : 'no') : '';
                return '<button type="button" class="w ' + st + '" data-dqs="' + esc(k) + '" title="Tap to disqualify or bring back">' + (dq ? '<span class="L Lx"><i>⛔</i></span>' : a == null ? '<span class="L Lx"><i>–</i></span>' : A.Lb(a)) + '<bdi>' + esc(roster[k][0]) + '</bdi>' + (st === 'ok' ? '<b class="tk">✓</b>' : st === 'no' ? '<b class="tx">✗</b>' : '') + '</button>';
              }).join('') + '</div></div>';
          }).join('');
          return '<details class="panel who" id="who"' + (whoOpen ? ' open' : '') + '><summary><span><b>Who answered what</b><span class="small muted" style="display:block">Only you see this' + (anon ? ' — the projector stays anonymous' : '') + '. Tap a name to disqualify.</span></span><span class="btn sm ghost">' + (whoOpen ? 'Hide' : 'Show') + '</span></summary>' + body + '</details>';
        }
        function timer() {
          var G0 = g(), an = $('#abNext', el);
          if (an && G0) { var at = G0.phase === 'open' ? G0.timerEnd : G0.autoAt, sec = at ? Math.max(0, Math.ceil((at - Date.now()) / 1000)) : null, nx = A.nextAction(G0);
            an.innerHTML = G0.phase === 'video' ? 'the question starts when the video ends' : sec == null ? 'waiting' : G0.phase === 'open' ? 'round closes in <b>' + sec + 's</b>' : G0.phase === 'closed' ? 'revealing in <b>' + sec + 's</b>' : (nx ? A.esc(nx[0].replace(/^⚖ /, '')).toLowerCase() : 'next') + ' in <b>' + sec + 's</b>'; }
          var t = $('#tmr', el); if (!t || !G0) return;
          if (G0.phase === 'open' && G0.timerEnd) { var s = Math.max(0, Math.ceil((G0.timerEnd - Date.now()) / 1000)); t.hidden = false; t.textContent = s; t.classList.toggle('low', s <= 5); }
          else t.hidden = true;
        }
        draw();
        tick = setInterval(timer, 250);
        ['game', 'scans', 'quizzes', 'classes', 'games', 'results'].forEach(function (k) { subs.push(A.on(k, function () { if (A.cur === 'play' && !document.querySelector('.modal')) draw(); })); });
      },
      leave: function () { offAll(subs); clearInterval(tick); }
    };
  })();

  function markLine(Q) {
    if (Q.tb) return 'Tiebreak — no points; the class with more right answers wins the tie.';
    if (Q.kind === 'survey' || Q.mode === 'none') return 'Survey — no points.';
    var p = (+Q.points || 0) * (Q.double ? 2 : 1), d = Q.double ? ' · double points' : '';
    if (Q.mode === 'percent') return p + ' points — the class gets its share: ' + r1(p / 4) + ' if 25% are right, all ' + p + ' if everyone is' + d;
    if (Q.mode === 'each') return p + ' points per correct student' + (Q.penalty ? ', −' + Q.penalty + ' per wrong' : '') + d;
    if (Q.mode === 'all') return p + ' points if ' + (Q.thr || 80) + '% of the class is correct' + d;
    return '';
  }
  A.markLine = markLine;

  /* ================= SCREEN (projector) ================= */
  (function () {
    var subs = [], tick = null, seen = null, root = null, lastKey = '', confettiOn = '', hotT = null, phaseKey = null, lastPick = null, lastCount = null, boardAnim = '', ticked = -1;
    function fontsOf(G0) { var st = A.settings(); return (G0 && G0.fonts) || { he: st.fontHe, en: st.fontEn }; }
    function countUp(scope) {
      $$('[data-to]', scope).forEach(function (n) {
        var from = +n.dataset.from || 0, to = +n.dataset.to || 0, t0 = performance.now(), dur = 1200;
        if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { n.textContent = (n.dataset.plus && to > 0 ? '+' : '') + to; return; }
        var dec = (from % 1 || to % 1) ? 10 : 1;
        (function f(t) { var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = Math.round((from + (to - from) * e) * dec) / dec; n.textContent = (n.dataset.plus && v > 0 ? '+' : '') + v; if (k < 1) requestAnimationFrame(f); })(t0);
      });
    }
    A.views.screen = {
      render: function (el) {
        root = document.createElement('div'); root.className = 'screen'; root.setAttribute('aria-live', 'polite');
        document.body.appendChild(root);
        el.innerHTML = '';
        seen = null; lastKey = ''; phaseKey = null; lastPick = null; lastCount = null; boardAnim = '';
        function draw() {
          var G0 = g();
          var head = '<div class="stars"></div><div class="sbar">' + A.mark() + A.wm('he') + (G0 ? '<span class="t" dir="auto">' + esc(G0.title) + '</span>' : '') + '<div class="grow"></div>' +
            '<div class="ring" id="sring" hidden><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="44"/><circle class="fg" cx="50" cy="50" r="44" stroke-dasharray="276.5" stroke-dashoffset="0"/></svg><b></b></div>' +
            (G0 && G0.status === 'live' && G0.phase !== 'lobby' && G0.phase !== 'board' ? '<span class="count">' + A.qCount(G0) + '</span>' : '') + '<span class="bsd">בס״ד</span></div>';
          var body;
          if (!G0) body = '<div class="lobby">' + A.fan('big float') + A.wm('he') + A.wm('en', 'font-size:clamp(26px,3.4vw,52px)') + '<p style="font-size:22px;opacity:.85;margin:0">' + (A.owner ? 'Start a game from the Play page and it shows up here.' : 'Waiting for the game to start…') + '</p>' + A.moshiach('m-screen') + '</div>';
          else body = phaseBody(G0);
          root.innerHTML = head + '<div class="sbody">' + body + '</div>' + controls(G0) + '<div class="toasts" id="toasts"></div>' + '<div class="astrip" id="astrip" hidden><i></i></div>' + (G0 && G0.paused && G0.status === 'live' ? '<div class="pausedtag">⏸ Paused</div>' : '') + (Snd.on && !Snd.ready() ? '<div class="soundhint" id="shint">Click anywhere to turn on sound</div>' : '');
          bindControls(G0); stimer(); afterDraw(G0); fitLive(); if (G0 && G0.phase === 'end') setTimeout(fitEnd, 60);
        }
        function afterDraw(G0) {
          if (!G0) return;
          var Q = G0.questions[G0.q] || {};
          // pictures
          var im = root.querySelector('[data-qimg]'); if (im) A.image(Q.img).then(function (u) { if (u) { im.onload = function () { im.closest('.qpic').classList.add('in'); }; im.src = u; } else { var f = im.closest('.qwrap'); im.closest('.qpic').remove(); if (f) f.classList.remove('img'); } });
          // reveal bars grow
          setTimeout(function () { $$('[data-w]', root).forEach(function (f) { f.style.width = f.dataset.w + '%'; }); }, 80);
          countUp(root);
          // leaderboard slides from the old order
          var rows = $$('.brow[data-prev]', root);
          if (rows.length) {
            var h = rows[0].getBoundingClientRect().height + 12;
            rows.forEach(function (r, i) { var d = (+r.dataset.prev - i) * h; if (d) { r.style.transition = 'none'; r.style.transform = 'translateY(' + d + 'px)'; } });
            requestAnimationFrame(function () { requestAnimationFrame(function () { rows.forEach(function (r) { r.style.transition = ''; r.style.transform = ''; }); }); });
          }
          // celebrate
          if (G0.phase === 'end' && confettiOn !== G0.id + 'end') { confettiOn = G0.id + 'end'; confetti(7000); }
          else if (G0.phase === 'reveal' && G0.last && (G0.last.bonuses || []).some(function (b) { return /Achdus/.test(b.why); }) && confettiOn !== G0.id + 'r' + G0.q) { confettiOn = G0.id + 'r' + G0.q; confetti(3500); }
        }
        // the question, with its picture beside it (on the left for Hebrew, on the right for English)
        function qBlock(G0, Q, rev) {
          var heb = Q.lang !== 'en', dir = heb ? 'rtl' : 'ltr', ff = esc(Fonts.forText(heb ? 'he' : 'en', fontsOf(G0)));
          var tbTag = Q.tb ? '<div class="tbtag">⚖ Tiebreak for ' + PLACE[(Q.tbPlace || 1) - 1] + ' place · ' + tbClassNames(G0, Q).map(A.bdi).join(' <span style="opacity:.6">vs</span> ') + '</div>' : '';
          return tbTag + '<div class="qwrap' + (Q.img ? ' img' : '') + (rev ? ' rev' : '') + '" dir="' + dir + '"><div class="qtext" style="font-family:' + ff + '">' + esc(Q.text) + '</div>' +
            (Q.img ? '<figure class="qpic"><img data-qimg alt=""></figure>' : '') + '</div>';
        }
        function tiles(G0, Q, last) {
          var ch = A.qChoices(Q), heb = Q.lang !== 'en', ff = esc(Fonts.forText(heb ? 'he' : 'en', fontsOf(G0)));
          var reveal = !!last, counts = last ? last.counts : null, tot = counts ? counts.reduce(function (a, b) { return a + b; }, 0) : 0, right = Q.kind === 'survey' ? [] : (Q.correct || []);
          // always א ב ג ד from the right: א top right, ב top left, ג bottom right, ד bottom left — in Hebrew and English quizzes alike
          return '<div class="opts" dir="rtl" style="font-family:' + ff + '">' + ch.map(function (c, j) {
            var win = reveal && right.indexOf(j) >= 0, dim = reveal && right.length && !win, pct = counts && tot ? Math.round(counts[j] * 100 / tot) : 0;
            return '<div class="opt c' + j + (win ? ' win' : '') + (dim ? ' dim' : '') + '" dir="' + (heb ? 'rtl' : 'ltr') + '">' + (counts ? '<span class="fill" data-w="' + pct + '"></span>' : '') + '<span class="lt s' + j + '"><i>' + LET[j] + '</i></span><span class="tx">' + esc(c) + '</span>' +
              (counts ? '<span class="cnt">' + (win ? '<span class="tick">✓</span>' : '') + counts[j] + '</span>' : '') + '</div>';
          }).join('') + '</div>';
        }
        function phaseBody(G0) {
          var Q = G0.questions[G0.q] || {};
          if (G0.phase === 'lobby') return '<div class="lobby">' + A.fan('big float') + '<div class="title" dir="auto">' + esc(G0.title) + '</div><p style="font-size:clamp(20px,2.4vw,32px);margin:0;opacity:.9">Get your cards ready!</p><div class="classes">' + G0.classes.map(function (c, i) { return '<span style="animation-delay:' + (i * 0.08) + 's"><i class="dot" style="background:' + esc(c.color) + '"></i><bdi>' + esc(c.name) + '</bdi> · ' + c.n + '</span>'; }).join('') + '</div>' + prizeLine(G0) + '<div class="banner">Lechatchila Ariber!</div>' + A.moshiach('m-screen') + '</div>';
          if (G0.phase === 'board') return board(G0);
          if (G0.phase === 'end') return finale(G0);
          if (G0.phase === 'video') return '<div class="lobby"><div class="title">🎬</div><p style="font-size:clamp(22px,2.6vw,36px);margin:0">Watch carefully — question ' + (G0.q + 1) + ' is next</p></div>';
          var last = G0.phase === 'reveal' && G0.last && G0.last.q === G0.q ? G0.last : null;
          if (last) {
            var tbBan = Q.tb ? '<div class="banner tbban">' + ((last.tbWin || []).length ? '⚖ ' + last.tbWin.map(function (id) { return A.bdi(cls(G0, id).name); }).join(' & ') + (last.tbWin.length > 1 ? ' win' : ' wins') + ' the tiebreak!' : 'Still tied!') + '</div>' : '';
            return qBlock(G0, Q, true) + tiles(G0, Q, last) + tbBan + '<div class="counts">' + ranked(G0).filter(inTb(Q)).map(function (c, i) {
              var p = last.per[c.id] || { pts: 0, bonus: 0, ok: 0, n: c.n }, pct = p.n ? Math.round(p.ok * 100 / p.n) : 0;
              if (p.dq) return '<div class="ccard dqc" style="animation-delay:' + (0.3 + i * 0.06) + 's"><div class="spread"><bdi class="n">' + esc(c.name) + '</bdi><span class="dqtag">⛔ Disqualified</span></div><div style="opacity:.7">No points this question</div></div>';
              return '<div class="ccard" style="animation-delay:' + (0.3 + i * 0.06) + 's"><div class="spread"><bdi class="n">' + esc(c.name) + '</bdi><span class="plus" data-plus="1" data-from="0" data-to="' + (p.pts + p.bonus) + '">+0</span></div><div style="opacity:.85">' + pct + '% correct' + (p.pts ? ' · ' + p.pts + ' points' : '') + '</div><div class="bar"><i data-w="' + pct + '" style="width:0"></i></div></div>';
            }).join('') + '</div>' + ((last.bonuses || []).length ? '<div class="bonuses">' + last.bonuses.map(function (b, i) { return '<span style="animation-delay:' + (0.6 + i * 0.1) + 's"><b>+' + b.pts + '</b> ' + A.bdi(cls(G0, b.c).name) + ' · ' + A.bdi(b.why) + '</span>'; }).join('') + '</div>' : '');
          }
          var merged = A.merged(), roster = G0.roster || {}, perC = {}, n = 0;
          G0.classes.forEach(function (c) { perC[c.id] = 0; });
          Object.keys(merged).forEach(function (card) { var r = roster[card]; if (r && perC[r[1]] != null) { perC[r[1]]++; n++; } });
          var total = Object.keys(roster).length;
          var names = G0.cfg && G0.cfg.showNames && !G0.cfg.anon && total <= 80 ? '<div class="ngrid">' + Object.keys(roster).sort(function (a, b) { return a - b; }).map(function (card) { return '<span class="' + (merged[card] ? 'got' : '') + '" dir="auto">' + esc(roster[card][0]) + '</span>'; }).join('') + '</div>' : '';
          return qBlock(G0, Q) + tiles(G0, Q, null) + '<div id="live" style="display:grid;gap:clamp(14px,2.2vw,28px)">' + liveParts(G0) + '</div>';
        }
        function liveParts(G0) {
          var Q = G0.questions[G0.q] || {}, merged = A.merged(), roster = G0.roster || {}, perC = {}, n = 0;
          G0.classes.forEach(function (c) { perC[c.id] = 0; });
          var outS = function (card) { return outStud(G0, card, G0.q); };
          Object.keys(merged).forEach(function (card) { var r = roster[card]; if (r && perC[r[1]] != null && !outS(card)) { perC[r[1]]++; n++; } });
          var total = Object.keys(roster).filter(function (k) { return !outS(k); }).length, cl = G0.classes.filter(inTb(Q));
          var head = '<div class="spread"><div class="livecount"><span class="bigcount" id="bigc">' + n + '</span><span style="font-size:clamp(18px,2vw,26px);opacity:.9">of ' + total + ' scanned</span>' + (G0.phase === 'closed' ? '<span class="closedtag">Round closed</span>' : '') + '</div>' +
            '<span style="opacity:.75;font-weight:700">' + A.markLine(Q) + '</span></div>';
          var nIn = {}; Object.keys(roster).forEach(function (k) { if (!outS(k)) nIn[roster[k][1]] = (nIn[roster[k][1]] || 0) + 1; });
          var bar = function (c) {
            if (outClass(G0, c.id, G0.q)) return '<div class="spread"><bdi class="cn">' + esc(c.name) + '</bdi><span class="dqtag">⛔ Disqualified</span></div>';
            var N = nIn[c.id] || 0, pct = N ? Math.round(perC[c.id] * 100 / N) : 0; return '<div class="spread"><bdi class="cn">' + esc(c.name) + '</bdi><b>' + perC[c.id] + '/' + N + '</b></div><div class="bar"><i style="width:' + pct + '%"></i></div>';
          };
          var still = litPrev.key === G0.id + ':' + G0.q ? ' still' : '';
          if (!(G0.cfg && G0.cfg.showNames && !G0.cfg.anon)) return head + '<div class="counts">' + cl.map(function (c) { return '<div class="ccard' + still + '">' + bar(c) + '</div>'; }).join('') + '</div>';
          // names light up as cards are scanned (never what they answered); a big school shows only who is still missing
          var by = {}, inQ = {}, lit = {}, prev = litPrev.key === G0.id + ':' + G0.q ? litPrev.lit : null;
          cl.forEach(function (c) { by[c.id] = []; inQ[c.id] = 1; });
          Object.keys(roster).forEach(function (card) { var r = roster[card]; if (inQ[r[1]] && !outS(card)) by[r[1]].push([card, r[0] || ('#' + card)]); });
          var big = total > 130, K = Math.max(4, Math.min(15, Math.floor(120 / Math.max(1, cl.length)))), nf = total <= 40 ? 22 : total <= 80 ? 19 : big ? 17 : 16;
          var html = head + '<div class="counts cnames" data-nf="' + nf + '" style="--nf:' + nf + 'px">' + cl.map(function (c) {
            if (outClass(G0, c.id, G0.q)) return '<div class="ccard dqc' + still + '">' + bar(c) + '</div>';
            var list = by[c.id].sort(function (a, b) { return a[1].localeCompare(b[1], 'he'); }), miss = list.filter(function (x) { return !merged[x[0]]; });
            list.forEach(function (x) { if (merged[x[0]]) lit[x[0]] = 1; });
            var chips;
            if (!list.length) chips = '';
            else if (!miss.length) chips = '<span class="alld">✓ Everyone scanned</span>';
            else if (big) chips = miss.length > K ? '<span class="lbl">' + miss.length + ' still to scan</span>' : '<span class="lbl">Still to scan:</span>' + miss.map(function (x) { return '<span dir="auto">' + esc(x[1]) + '</span>'; }).join('');
            else chips = list.map(function (x) { var g = merged[x[0]]; return '<span class="' + (g ? 'got' + (prev && !prev[x[0]] ? ' pop' : '') : '') + '" dir="auto">' + esc(x[1]) + '</span>'; }).join('');
            return '<div class="ccard' + still + (list.length && !miss.length ? ' full' : '') + '">' + bar(c) + '<div class="nlist">' + chips + '</div></div>';
          }).join('') + '</div>';
          litPrev = { key: G0.id + ':' + G0.q, lit: lit };
          return html;
        }
        // shrink the names until the projector page fits without scrolling
        function fitLive() {
          var lv = root.querySelector('#live .cnames'); if (!lv) return;
          var nf = +lv.dataset.nf, scr = root, guard = 0;
          lv.style.setProperty('--nf', nf + 'px');
          while (scr.scrollHeight > scr.clientHeight + 2 && nf > 10 && guard++ < 14) { nf -= 0.75; lv.style.setProperty('--nf', nf + 'px'); }
        }
        var litPrev = {};
        function prizeLine(G0) {
          var pz = (G0.prizes || []).map(function (p, i) { return [p, i]; }).filter(function (x) { return x[0]; });
          if (!pz.length) return '';
          return '<div class="prizeline"><span style="background:none;border:0;padding:0 4px">🏆 Playing for</span>' + pz.map(function (x) { return '<span><i class="medal m' + Math.min(x[1], 3) + '">' + (x[1] + 1) + '</i><bdi>' + esc(x[0]) + '</bdi></span>'; }).join('') + '</div>';
        }
        function board(G0) {
          var r = ranked(G0), last = G0.last && G0.last.q === G0.q ? G0.last : null, prevT = {};
          r.forEach(function (c) { var p = last && last.per[c.id]; prevT[c.id] = (G0.totals[c.id] || 0) - (p ? p.pts + p.bonus : 0); });
          var animate = boardAnim !== G0.id + ':' + G0.q; boardAnim = G0.id + ':' + G0.q;
          var prevOrder = r.slice().sort(function (a, b) { return prevT[b.id] - prevT[a.id]; }).map(function (c) { return c.id; });
          var max = Math.max(1, G0.totals[r[0] && r[0].id] || 0), up = G0.last && G0.last.up;
          var lastQ = G0.q + 1 >= G0.questions.length, tg = lastQ ? tieGroup(G0) : null;
          var tieBan = tg ? '<div class="banner tbban">⚖ ' + tg.ids.map(function (id) { return A.bdi(cls(G0, id).name); }).join(' & ') + ' are tied for ' + PLACE[tg.place - 1] + ' place' + (needTb(G0) ? ' — tiebreak question next!' : '') + '</div>' : '';
          return '<h1 style="color:#fff;text-align:center;font-size:clamp(34px,5vw,70px);margin:0">Leaderboard</h1>' + tieBan +
            (up && last ? '<div class="banner">Lechatchila Ariber! ' + A.bdi(cls(G0, up).name) + ' climbed ' + G0.last.upBy + (G0.last.upBy === 1 ? ' place' : ' places') + '</div>' : '') +
            '<div class="board">' + r.map(function (c, i) {
              var t = G0.totals[c.id] || 0;
              var dq = outClass(G0, c.id);
              return '<div class="brow' + (c.id === up && last ? ' up' : '') + (dq ? ' dqrow' : '') + '"' + (animate ? ' data-prev="' + prevOrder.indexOf(c.id) + '"' : '') + '><span class="rk">' + (dq ? '⛔' : i + 1) + '</span><div><bdi>' + esc(c.name) + '</bdi>' + (dq ? ' <span class="dqtag">Disqualified</span>' : '') + '<div class="bar"><i data-w="' + Math.max(2, Math.round(Math.max(0, t) * 100 / max)) + '" style="width:' + (animate ? Math.max(2, Math.round(Math.max(0, prevT[c.id]) * 100 / max)) : Math.max(2, Math.round(Math.max(0, t) * 100 / max))) + '%"></i></div></div><span class="pts" data-from="' + (animate ? prevT[c.id] : t) + '" data-to="' + t + '">' + t + '</span></div>';
            }).join('') + '</div>';
        }
        // each student's points over the whole game (students and classes disqualified for the game are left out)
        function studTotals(G0) {
          var pts = {}, R = A.G.results && A.G.results.q;
          if (R) Object.keys(R).forEach(function (k) { var st = R[k].stud || {}; Object.keys(st).forEach(function (card) { pts[card] = (pts[card] || 0) + (+st[card] || 0); }); });
          Object.keys(pts).forEach(function (card) { if (!G0.roster[card] || outStud(G0, card) || pts[card] <= 0) delete pts[card]; });
          return pts;
        }
        // 1st, 2nd and 3rd place by points — students with the same points share a place
        function places(cards, pts) {
          var sc = cards.map(function (c) { return pts[c]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return b - a; }).slice(0, 3);
          return sc.map(function (v, i) { return [i + 1, v, cards.filter(function (c) { return pts[c] === v; }).sort(function (a, b) { return a - b; })]; });
        }
        function placeRow(G0, pl, withClass, max) {
          var shown = pl[2].slice(0, max), more = pl[2].length - shown.length;
          return '<div class="trow"><i class="medal m' + (pl[0] - 1) + '">' + pl[0] + '</i><span class="tn">' + shown.map(function (k) { return '<span class="tw"><bdi>' + esc(G0.roster[k][0]) + '</bdi>' + (withClass ? ' <bdi class="tc">' + esc(cls(G0, G0.roster[k][1]).name) + '</bdi>' : '') + '</span>'; }).join('') + (more > 0 ? '<span class="tmore">+' + more + ' more</span>' : '') + '</span><b class="tp">' + pl[1] + '</b></div>';
        }
        function finale(G0) {
          var all = ranked(G0), r = all.filter(function (c) { return !outClass(G0, c.id); }), dqd = all.filter(function (c) { return outClass(G0, c.id); });
          var pod = [r[1], r[0], r[2]], tops = '';
          if (G0.cfg && G0.cfg.showTop !== false) {
            var pts = studTotals(G0), cards = Object.keys(pts);
            if (cards.length) {
              var perCls = r.map(function (c) { return [c, places(cards.filter(function (k) { return G0.roster[k][1] === c.id; }), pts)]; }).filter(function (x) { return x[1].length; });
              tops = '<div class="tops"><div class="topall"><h3>🏅 Top 3 of the whole game</h3>' + places(cards, pts).map(function (pl) { return placeRow(G0, pl, true, 4); }).join('') + '</div>' +
                (perCls.length > 1 ? '<div class="topcls"><h3>Top 3 in each class</h3><div class="tgrid">' + perCls.map(function (x) {
                  return '<div class="tcard"><div class="tch"><span class="dot" style="background:' + esc(x[0].color) + '"></span><bdi>' + esc(x[0].name) + '</bdi></div>' + x[1].map(function (pl) { return placeRow(G0, pl, false, 2); }).join('') + '</div>';
                }).join('') + '</div></div>' : '') + '</div>';
            }
          }
          var rest = r.slice(3).map(function (c, i) { return '<div class="brow"><span class="rk">' + (i + 4) + '</span><bdi>' + esc(c.name) + '</bdi><span class="pts">' + (G0.totals[c.id] || 0) + '</span></div>'; })
            .concat(dqd.map(function (c) { return '<div class="brow dqrow"><span class="rk">⛔</span><div><bdi>' + esc(c.name) + '</bdi> <span class="dqtag">Disqualified</span></div><span class="pts">' + (G0.totals[c.id] || 0) + '</span></div>'; }));
          return '<div class="fin' + (tops ? ' two' : '') + '"><h1 style="color:#fff;text-align:center;font-size:clamp(44px,7vw,110px);margin:0" class="banner-t fh">Mazal Tov!</h1><div class="fcol">' +
            '<div class="podium">' + pod.map(function (c, i) {
              if (!c) return '<div></div>';
              var place = i === 1 ? 1 : i === 0 ? 2 : 3;
              var pz = (G0.prizes || [])[place - 1];
              return '<div class="pod p' + place + '"><div class="rk">' + place + '</div><bdi>' + esc(c.name) + '</bdi><div class="pts" data-from="0" data-to="' + (G0.totals[c.id] || 0) + '">0</div>' + (pz ? '<div class="prize">🏆 <bdi>' + esc(pz) + '</bdi></div>' : '') + '</div>';
            }).join('') + '</div>' +
            (rest.length ? '<div class="board">' + rest.join('') + '</div>' : '') + '</div>' + (tops ? '<div class="fcol">' + tops + '</div>' : '') + '</div>';
        }
        // the final screen: shrink it until it fits without scrolling
        function fitEnd() {
          var f = root && root.querySelector('.fin'); if (!f) return;
          var z = 1; f.style.zoom = 1;
          while (root.scrollHeight > root.clientHeight + 2 && z > 0.45) { z -= 0.05; f.style.zoom = z; }
        }
        function controls(G0) {
          var snd = '<button class="btn sm ghost" data-snd>' + (Snd.on ? 'Sound on' : 'Sound off') + '</button>' + (window.Music && Music.has() ? '<button class="btn sm ghost" data-mus>' + (Music.cfg().on ? 'Music on' : 'Music off') + '</button>' : '');
          if (!A.can('host') || !G0 || G0.status !== 'live') return '<div class="sctl">' + snd + '<button class="btn sm ghost" data-fs>Full screen</button><a class="btn sm ghost" href="#' + (A.owner ? 'home' : 'scan') + '">Exit</a></div>';
          var act = A.nextAction(G0);
          var alt = A.altAction(G0), au = auto(G0) && G0.phase !== 'lobby';
          return '<div class="sctl">' + (act ? '<button class="btn sm ' + act[2] + '" data-act>' + act[0] + '</button>' : '') + (alt ? '<button class="btn sm ghost" data-alt>' + alt[0] + '</button>' : '') + (au ? '<button class="btn sm ' + (G0.paused ? 'gold' : 'ghost') + '" data-pause>' + (G0.paused ? '▶ Continue' : '⏸ Pause') + '</button>' : '') + snd + '<button class="btn sm ghost" data-fs>Full screen</button><a class="btn sm ghost" href="#play">Controls</a></div>';
        }
        function bindControls(G0) {
          var a = root.querySelector('[data-act]'); if (a) a.onclick = function () { A.run(a, A.nextAction(G0)[1]); };
          var pz = root.querySelector('[data-pause]'); if (pz) pz.onclick = function () { A.run(pz, g().paused ? H.resume : H.pause); };
          var al = root.querySelector('[data-alt]'); if (al) al.onclick = function () { var x = A.altAction(G0); if (x) A.run(al, x[1]); };
          var mu = root.querySelector('[data-mus]'); if (mu) mu.onclick = function () { mu.textContent = Music.toggle() ? 'Music on' : 'Music off'; };
          var sn = root.querySelector('[data-snd]'); if (sn) sn.onclick = function () { Snd.set(!Snd.on); sn.textContent = Snd.on ? 'Sound on' : 'Sound off'; };
          var f = root.querySelector('[data-fs]'); if (f) f.onclick = function () { var d = document.documentElement; try { (document.fullscreenElement ? document.exitFullscreen() : d.requestFullscreen()).catch(function () { }); } catch (e) { } };
          var hint = root.querySelector('#shint'); if (hint) root.addEventListener('pointerdown', function () { setTimeout(function () { if (Snd.ready()) hint.remove(); }, 100); }, { once: true });
        }
        function stimer() {
          var ring = root && root.querySelector('#sring'), G0 = g(); if (!ring || !G0) return;
          var Q = G0.questions[G0.q] || {};
          var strip = root.querySelector('#astrip');
          if (strip) { var on = auto(G0) && !G0.paused && G0.autoAt && (G0.phase === 'reveal' || G0.phase === 'board'), dur = stepMs(G0, G0.phase) || 1; strip.hidden = !on; if (on) strip.firstChild.style.width = (100 * Math.max(0, Math.min(1, 1 - (G0.autoAt - Date.now()) / dur))) + '%'; }
          if (G0.phase === 'open' && G0.timerEnd) {
            var left = Math.max(0, G0.timerEnd - Date.now()), sec = Math.ceil(left / 1000), frac = left / (G0.timerDur || (+Q.timer * 1000) || left || 1);
            ring.hidden = false; ring.querySelector('b').textContent = sec;
            ring.querySelector('.fg').setAttribute('stroke-dashoffset', String(276.5 * (1 - Math.max(0, Math.min(1, frac)))));
            ring.classList.toggle('low', sec <= 5);
            if (sec <= 5 && sec > 0 && sec !== ticked) { ticked = sec; Snd.play('tick'); }
          } else ring.hidden = true;
        }
        // 🔥 "3 in a row!" — pops up a moment after the answer is revealed, then gets out of the way
        function showHot(G0) {
          var h = G0.last && G0.last.hot; if (!h || !root) return;
          var old = document.getElementById('hot'); if (old) old.remove();
          var anon = !G0.cfg || G0.cfg.anon !== false;
          var chips = anon
            ? ranked(G0).filter(function (c) { return h.by[c.id]; }).slice(0, 8).map(function (c) { return '<span><i class="dot" style="background:' + esc(c.color) + '"></i>' + A.bdi(c.name) + ' <b>×' + h.by[c.id] + '</b></span>'; }).join('')
            : h.names.slice(0, 10).map(function (x) { var c = cls(G0, x[1]), st = x[3] ? A.studentByCard(x[3]) : null; return '<span>' + (st && st.photo ? A.avatar(st, 'sm') : '') + '<bdi>' + esc(x[0]) + '</bdi>' + (x[2] > G0.cfg.streakN ? ' <b>' + x[2] + '</b>' : '') + '</span>'; }).join('') + (h.total > 10 ? '<span class="more">+' + (h.total - 10) + ' more</span>' : '');
          var el = document.createElement('div'); el.id = 'hot'; el.className = 'hot'; el.setAttribute('role', 'status');
          el.innerHTML = '<div class="hot-in"><div class="flames" aria-hidden="true"><i>🔥</i><i>🔥</i><i>🔥</i></div>' +
            '<div class="ht">' + h.max + ' in a row!</div>' +
            '<div class="hsub">' + (h.total === 1 ? (anon ? 'Someone is on fire!' : '<bdi>' + esc(h.names[0][0]) + '</bdi> is on fire!') : h.total + ' students are on fire!') + '</div>' +
            '<div class="hchips">' + chips + '</div></div>';
          el.onclick = function () { el.remove(); };
          document.body.appendChild(el); A.fillAvatars(el);
          Snd.play('fire');
          setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 500); }, 4600);
        }
        function sounds(G0) {
          var k = G0 ? G0.id + ':' + G0.q + ':' + G0.phase : 'none';
          if (phaseKey !== null && k !== phaseKey) { var oh = document.getElementById('hot'); if (oh) oh.remove(); clearTimeout(hotT); }
          if (phaseKey !== null && k !== phaseKey && G0 && G0.phase === 'reveal' && G0.last && G0.last.q === G0.q && G0.last.hot) hotT = setTimeout(function () { showHot(g()); }, 1700);
          if (window.Music) Music.scene(A.S.say ? null : !G0 ? 'welcome' : (G0.phase === 'video' ? null : { lobby: 'lobby', open: 'question', closed: 'question', reveal: 'reveal', board: 'board', end: 'end' }[G0.phase] || 'welcome'), 2, G0 ? G0.q || 0 : 0);
          if (phaseKey !== null && k !== phaseKey && G0) {
            Snd.play({ open: 'open', closed: 'close', reveal: 'reveal', board: 'board', end: 'fanfare', lobby: 'open' }[G0.phase]);
          }
          phaseKey = k;
        }
        function toasts() {
          var G0 = g(); if (!G0) return;
          var log = G0.log || [];
          if (seen === null || seen.gid !== G0.id) { seen = { gid: G0.id, ids: new Set(log.map(function (e) { return e.id; })) }; return; }
          log.forEach(function (e) {
            if (seen.ids.has(e.id)) return; seen.ids.add(e.id);
            if (e.kind !== 'behavior') return;
            var box = root.querySelector('#toasts'); if (!box) return;
            Snd.play(e.pts >= 0 ? 'coin' : 'minus');
            var t = document.createElement('div'); t.className = 'toast' + (e.pts < 0 ? ' neg' : '');
            t.innerHTML = '<span class="v">' + (e.pts > 0 ? '+' : '') + e.pts + '</span><span>' + A.bdi(cls(G0, e.c).name) + '<br><span style="font-weight:600;font-size:.8em">' + A.bdi(e.why) + '</span></span>';
            box.appendChild(t); setTimeout(function () { t.remove(); }, 5200);
          });
        }
        function pickShow() {
          var G0 = g(); if (!G0) return;
          if (!G0.pick) { if (lastPick === null) lastPick = 0; return; }   // no pick yet: the next one is new and should play
          var p = G0.pick;
          if (lastPick === null || p.t <= lastPick) { if (lastPick === null) lastPick = p.t; return; }
          lastPick = p.t;
          var r = G0.roster || {}, pool = Object.keys(r).filter(function (c) { return !p.cid || r[c][1] === p.cid; });
          var win = r[p.card]; if (!win) return;
          var ov = document.createElement('div'); ov.className = 'pick';
          ov.innerHTML = '<div class="card"><div class="lbl">' + (p.cid ? A.bdi(cls(G0, p.cid).name) + ' · ' : '') + 'Picking a student…</div><div class="pkph"></div><div class="who" dir="auto"></div><div class="cl"></div></div>';
          // the winner's photo, if there is one, loads while the names spin
          var st = A.studentByCard(p.card), phP = st && st.photo ? A.photo(st.id) : Promise.resolve(null);
          document.body.appendChild(ov);
          var who = ov.querySelector('.who'), steps = 26, i = 0;
          (function spin() {
            if (i < steps) {
              var c = pool[Math.floor(Math.random() * pool.length)]; who.textContent = r[c][0]; Snd.play('spin');
              i++; setTimeout(spin, 50 + i * i * 0.6);
            } else {
              who.textContent = win[0]; ov.querySelector('.cl').textContent = cls(G0, win[1]).name; ov.querySelector('.lbl').textContent = 'It’s your turn!';
              ov.classList.add('done'); Snd.play('ding'); confetti(1800);
              phP.then(function (d) { if (d) { var ph = ov.querySelector('.pkph'); ph.style.backgroundImage = 'url(' + d + ')'; ph.classList.add('in'); } });
              setTimeout(function () { ov.remove(); }, 7000);
            }
          })();
          ov.onclick = function () { ov.remove(); };
        }
        /* ---- the video before a question: its own layer, so redraws never restart it ---- */
        var vidKey = null, vidBox = null, vidYT = null, vidEl = null, vidCmdAt = 0;
        function syncVideo(G0) {
          var on = !!(G0 && G0.status === 'live' && G0.phase === 'video' && A.cur === 'screen'), Q = on ? G0.questions[G0.q] : null, k = on && A.Video && A.Video.has(Q) ? G0.id + ':' + G0.q : null;
          if (k !== vidKey) { closeVideo(); vidKey = k; if (k) openVideo(G0, Q); }
          if (k && G0.videoCmd && G0.videoCmd.at > vidCmdAt) { vidCmdAt = G0.videoCmd.at; videoDo(G0.videoCmd.c); }
        }
        function openVideo(G0, Q) {
          var V = Q.video, can = A.can('host');
          vidCmdAt = (G0.videoCmd && G0.videoCmd.at) || Date.now();
          vidBox = document.createElement('div'); vidBox.className = 'vidlayer';
          vidBox.innerHTML = '<div class="vidtop"><span>🎬 Watch carefully</span><b>Question ' + (G0.q + 1) + ' is next</b></div><div class="vidframe"><div class="vidp"><p class="vmsg">Loading the video…</p></div></div>' +
            (can ? '<div class="vidctl"><button type="button" data-vp>⏯ Play / pause</button><button type="button" data-vr>↺ Replay</button><button type="button" class="go" data-vg>Start the question ▶</button></div>' : '');
          document.body.appendChild(vidBox);
          var holder = vidBox.querySelector('.vidp');
          if (can) {
            vidBox.querySelector('[data-vp]').onclick = function () { videoDo('play'); };
            vidBox.querySelector('[data-vr]').onclick = function () { videoDo('replay'); };
            vidBox.querySelector('[data-vg]').onclick = function () { A.run(this, H.openNow); };
          }
          if (V.yt) {
            Stream.ytApi().then(function () {
              if (!vidBox) return; var d = document.createElement('div'); holder.innerHTML = ''; holder.appendChild(d);
              vidYT = new YT.Player(d, { width: '100%', height: '100%', videoId: V.yt,
                playerVars: Object.assign({ autoplay: 1, playsinline: 1, rel: 0, controls: 1, start: Math.floor(+V.start || 0) }, V.end ? { end: Math.floor(+V.end) } : {}),
                events: { onReady: function (e) { try { e.target.setVolume(100); e.target.playVideo(); } catch (er) { } }, onStateChange: function (e) { if (e.data === 0) videoEnded(); } } });
            }, function () { holder.innerHTML = '<p class="vmsg">YouTube didn’t load. Check the internet, or press “Start the question”.</p>'; });
          } else {
            A.Video.url(V.file).then(function (u) {
              if (!vidBox) return;
              vidEl = document.createElement('video'); vidEl.src = u; vidEl.playsInline = true; vidEl.controls = true; vidEl.autoplay = true; vidEl.onended = videoEnded;
              holder.innerHTML = ''; holder.appendChild(vidEl); vidEl.play().catch(function () { });
            }, function (e) { holder.innerHTML = '<p class="vmsg">' + esc(e.message || 'The video didn’t load.') + '</p>'; });
          }
        }
        function videoDo(c) {
          try {
            if (vidYT && vidYT.getPlayerState) {
              var st = vidYT.getPlayerState(), V = (g().questions[g().q] || {}).video || {};
              if (c === 'replay') { vidYT.seekTo(+V.start || 0, true); vidYT.playVideo(); } else if (c === 'pause' || (c === 'play' && st === 1)) vidYT.pauseVideo(); else vidYT.playVideo();
            } else if (vidEl) {
              if (c === 'replay') { vidEl.currentTime = 0; vidEl.play(); } else if (c === 'pause' || (c === 'play' && !vidEl.paused)) vidEl.pause(); else vidEl.play();
            }
          } catch (e) { }
          if (vidBox) vidBox.classList.remove('ended');
        }
        function videoEnded() {
          var G0 = g(); if (!vidBox || !G0 || G0.phase !== 'video') return;
          vidBox.classList.add('ended');
          if (auto(G0) && !G0.paused && A.can('host')) setTimeout(function () { var G1 = g(); if (G1 && G1.phase === 'video' && G1.q === G0.q) H.openNow(); }, 1500);
        }
        function closeVideo() {
          try { if (vidYT && vidYT.destroy) vidYT.destroy(); } catch (e) { }
          vidYT = null; if (vidEl) { try { vidEl.pause(); } catch (e) { } vidEl = null; }
          if (vidBox) vidBox.remove(); vidBox = null;
        }
        A.closeVideoLayer = function () { closeVideo(); vidKey = null; };
        function onChange() {
          if (A.cur !== 'screen') return;
          var G0 = g(); syncVideo(G0);
          var mergedN = G0 && (G0.phase === 'open' || G0.phase === 'closed') ? Object.keys(A.merged()).filter(function (c) { return G0.roster && G0.roster[c]; }).length : null;
          var key = G0 ? [G0.id, G0.phase, G0.q, G0.status, JSON.stringify(G0.totals), (G0.log || []).length, G0.timerEnd + '/' + (G0.paused ? 'p' : '') + (A.autoOf(G0) ? 'a' : ''), G0.phase === 'open' || G0.phase === 'closed' ? JSON.stringify(A.merged()) : ''].join('|') : 'none';
          sounds(G0);
          var onlyCount = lastKey && G0 && key.split('|').slice(0, 7).join('|') === lastKey.split('|').slice(0, 7).join('|') && (G0.phase === 'open' || G0.phase === 'closed');
          if (key !== lastKey) {
            if (onlyCount && root.querySelector('#live')) {
              // a new scan: update only the counts so nothing jumps
              lastKey = key; root.querySelector('#live').innerHTML = liveParts(G0); fitLive();
            } else {
              var keepT = root.querySelector('#toasts'); lastKey = key; draw();
              if (keepT && keepT.children.length) root.querySelector('#toasts').replaceWith(keepT);
            }
            if (mergedN !== null && lastCount !== null && mergedN > lastCount) { Snd.play('scan'); var bc = root.querySelector('#bigc'); if (bc) { bc.classList.remove('bump'); void bc.offsetWidth; bc.classList.add('bump'); } }
            lastCount = mergedN;
          }
          toasts(); pickShow();
        }
        var G2 = g(); lastPick = G2 && G2.pick ? G2.pick.t : 0;
        draw(); toasts(); pickShow(); sounds(g()); syncVideo(g());
        var G1 = g(); lastCount = G1 && (G1.phase === 'open' || G1.phase === 'closed') ? Object.keys(A.merged()).length : null;
        tick = setInterval(stimer, 250);
        ['game', 'scans', 'settings', 'live', 'results'].forEach(function (k) { subs.push(A.on(k, onChange)); });
        // 📜 pesukim or brachos put up from the principal's phone
        subs.push(A.on('say', function () { if (A.sayProjector) A.sayProjector(); onChange(); })); if (A.sayProjector) A.sayProjector();
        document.addEventListener('keydown', keys);
      },
      leave: function () { if (window.Music) Music.scene(null); if (A.closeVideoLayer) A.closeVideoLayer(); offAll(subs); clearInterval(tick); if (root) root.remove(); root = null; document.removeEventListener('keydown', keys); $$('.confetti,.pick,.hot').forEach(function (c) { c.remove(); }); clearTimeout(hotT); if (A.sayProjector) A.sayProjector(true); }
    };
    function keys(e) {
      if (e.target.closest('input,textarea,select')) return;
      if ((e.key === 'm' || e.key === 'M') && window.Music && Music.has()) { var on = Music.toggle(); var mb = document.querySelector('[data-mus]'); if (mb) mb.textContent = on ? 'Music on' : 'Music off'; A.note(on ? 'Music on' : 'Music off'); return; }
      if (!A.can('host')) return;
      var G0 = g(); if (!G0 || G0.status !== 'live') return;
      if (e.key === ' ' && auto(G0) && G0.phase !== 'lobby') { e.preventDefault(); A.run(null, G0.paused ? H.resume : H.pause); return; }   // automatic play: Space pauses / continues
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { var act = A.nextAction(G0); if (act) { e.preventDefault(); A.run(null, act[1]); } }
    }
  })();

  /* confetti in the app's colours */
  function confetti(ms) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = document.createElement('canvas'); cv.className = 'confetti'; document.body.appendChild(cv);
    var ctx = cv.getContext('2d'), W = cv.width = innerWidth, Hh = cv.height = innerHeight, cols = ['#ffc233', '#e5395a', '#2b57d9', '#0d9e9b', '#ffffff'];
    var bits = Array.from({ length: 160 }, function () { return { x: Math.random() * W, y: -Math.random() * Hh, s: 6 + Math.random() * 8, v: 2 + Math.random() * 4, r: Math.random() * 6, w: (Math.random() - .5) * .2, c: cols[(Math.random() * cols.length) | 0] }; });
    var t0 = performance.now();
    (function f(t) {
      ctx.clearRect(0, 0, W, Hh);
      bits.forEach(function (b) { b.y += b.v; b.x += Math.sin((t + b.r * 100) / 400) * 1.5; b.r += b.w; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore(); if (b.y > Hh + 20 && t - t0 < ms - 1500) b.y = -20; });
      if (t - t0 < ms) requestAnimationFrame(f); else cv.remove();
    })(t0);
  }
  A.confetti = confetti;
})();
