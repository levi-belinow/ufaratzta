/* The game: host logic (owner only), Play view (controls) and Screen view (projector). */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, LET = A.LET;
  function offAll(list) { list.forEach(function (u) { u(); }); list.length = 0; }
  function cls(g, id) { return (g.classes || []).find(function (c) { return c.id === id; }) || { name: '?', color: '#888' }; }
  function ranked(g, totals) { return (g.classes || []).slice().sort(function (a, b) { return ((totals || g.totals)[b.id] || 0) - ((totals || g.totals)[a.id] || 0); }); }
  A.ranked = ranked;

  /* ================= HOST LOGIC ================= */
  var H = A.Host = {};
  function gid() { return A.G.gid; }
  function g() { return A.G.game; }
  function upd(patch) { return A.save('games/' + gid(), patch, 'update'); }

  H.start = async function (quizId, classIds, title) {
    var quiz = A.S.quizzes.find(function (q) { return q.id === quizId; }), s = A.settings();
    var chosen = A.S.classes.filter(function (c) { return classIds.indexOf(c.id) >= 0; });
    var roster = {}, totals = {};
    chosen.forEach(function (c) { totals[c.id] = 0; (c.students || []).forEach(function (st) { roster[st.card] = [st.name, c.id]; }); });
    var id = A.newId();
    var game = {
      title: title || quiz.title || 'Game', quizId: quizId, quizTitle: quiz.title || '', created: Date.now(), status: 'live',
      q: 0, phase: 'lobby', closedAt: null, timerEnd: null, scored: {},
      questions: A.clone(quiz.questions || []).filter(function (q) { return q.text || A.qChoices(q).some(Boolean); }),
      classes: chosen.map(function (c) { return { id: c.id, name: c.name, color: c.color, n: (c.students || []).length }; }),
      roster: roster, totals: totals, log: [], last: null,
      cfg: { streakN: s.streakN, streakPts: s.streakPts, achdusPts: s.achdusPts, allAnsweredPts: s.allAnsweredPts, roundWinPts: s.roundWinPts, lockFirst: !!s.lockFirst, showNames: !!s.showNames }
    };
    await A.save('games/' + id, game);
    await A.save('results/' + id, { q: {}, streak: {} });
    await A.save('config/live', { gid: id });
    return id;
  };
  H.open = function (qi) {
    var Q = g().questions[qi];
    return upd({ q: qi, phase: 'open', closedAt: null, timerEnd: Q && +Q.timer ? Date.now() + Q.timer * 1000 : null });
  };
  H.finish = function () { if (g().phase !== 'open') return Promise.resolve(); return upd({ phase: 'closed', closedAt: Date.now(), timerEnd: null }); };
  H.reveal = async function () {
    var G0 = g(), qi = G0.q;
    if (G0.scored && G0.scored[qi]) return upd({ phase: 'reveal' });
    if (G0.phase === 'open') { await H.finish(); await new Promise(function (r) { setTimeout(r, 1800); }); }
    var game = g(), merged = A.merged(), res = score(game, qi, merged, A.G.results);
    var totals = A.clone(game.totals || {}), log = (game.log || []).slice(), now = Date.now();
    game.classes.forEach(function (c) { var p = res.per[c.id]; totals[c.id] = (totals[c.id] || 0) + p.pts + p.bonus; });
    res.bonuses.forEach(function (b) { log.push({ id: A.newId(), t: now, c: b.c, pts: b.pts, why: b.why, kind: 'bonus', q: qi }); });
    var before = ranked(game).map(function (c) { return c.id; }), after = ranked(game, totals).map(function (c) { return c.id; }), up = null, upBy = 0;
    after.forEach(function (id, i) { var d = before.indexOf(id) - i; if (d > upBy) { upBy = d; up = id; } });
    var scored = Object.assign({}, game.scored || {}); scored[qi] = true;
    var rq = {}; rq[qi] = { resp: res.resp, per: res.per, stud: res.stud, counts: res.counts };
    await A.save('results/' + gid(), { q: rq, streak: res.streak }, 'update');
    await upd({ phase: 'reveal', totals: totals, log: log, scored: scored, last: { q: qi, per: res.per, counts: res.counts, bonuses: res.bonuses, up: up, upBy: upBy } });
    A.G.scans.forEach(function (sd) { if (sd._id) A.save('scans/' + sd._id, null, 'delete'); });
  };
  H.board = function () { return upd({ phase: 'board' }); };
  H.next = function () { var G0 = g(); return G0.q + 1 < G0.questions.length ? H.open(G0.q + 1) : H.end(); };
  H.end = function () { return upd({ phase: 'end', status: 'ended', ended: Date.now(), timerEnd: null }); };
  H.points = function (cid, pts, why) {
    var game = g(), totals = A.clone(game.totals || {}), log = (game.log || []).slice();
    totals[cid] = (totals[cid] || 0) + pts;
    log.push({ id: A.newId(), t: Date.now(), c: cid, pts: pts, why: why, kind: 'behavior' });
    return upd({ totals: totals, log: log });
  };
  H.undo = function (id) {
    var game = g(), e = (game.log || []).find(function (x) { return x.id === id; }); if (!e) return;
    var totals = A.clone(game.totals || {}); totals[e.c] = (totals[e.c] || 0) - e.pts;
    return upd({ totals: totals, log: game.log.filter(function (x) { return x.id !== id; }) });
  };
  H.leave = function () { return A.save('config/live', { gid: null }); };

  function score(game, qi, merged, results) {
    var Q = game.questions[qi], cfg = game.cfg || {}, roster = game.roster || {};
    var right = Q.kind === 'survey' ? [] : (Q.correct || []), nCh = Q.kind === 'tf' ? 2 : (Q.n || 4);
    var P = (+Q.points || 0) * (Q.double ? 2 : 1), scored = Q.kind !== 'survey' && Q.mode !== 'none' && right.length;
    var counts = [0, 0, 0, 0], per = {}, resp = {}, stud = {}, bonuses = [];
    var streak = Object.assign({}, (results && results.streak) || {});
    game.classes.forEach(function (c) { per[c.id] = { n: c.n, ans: 0, ok: 0, pts: 0, bonus: 0 }; });
    Object.keys(merged).forEach(function (card) {
      var r = roster[card], a = merged[card][0]; if (!r || a >= nCh) return;
      resp[card] = a; counts[a]++;
      var pc = per[r[1]]; if (!pc) return;
      pc.ans++; if (right.indexOf(a) >= 0) pc.ok++;
    });
    if (scored) {
      game.classes.forEach(function (c) {
        var pc = per[c.id];
        if (Q.mode === 'each') pc.pts = P * pc.ok - (+Q.penalty || 0) * (pc.ans - pc.ok);
        else if (Q.mode === 'percent') pc.pts = pc.n ? Math.round(P * pc.ok / pc.n) : 0;
        else if (Q.mode === 'all') pc.pts = pc.n && pc.ok * 100 / pc.n >= (+Q.thr || 80) ? P : 0;
      });
      Object.keys(resp).forEach(function (card) { var ok = right.indexOf(resp[card]) >= 0; stud[card] = ok ? P : (Q.mode === 'each' ? -(+Q.penalty || 0) : 0); });
      var add = function (cid, pts, why) { if (pts) { per[cid].bonus += pts; bonuses.push({ c: cid, pts: pts, why: why }); } };
      game.classes.forEach(function (c) {
        var pc = per[c.id]; if (!pc.n) return;
        if (cfg.achdusPts && pc.ok === pc.n) add(c.id, cfg.achdusPts, 'Achdus! Whole class correct');
        if (cfg.allAnsweredPts && pc.ans === pc.n) add(c.id, cfg.allAnsweredPts, 'Everyone answered');
      });
      if (cfg.roundWinPts && game.classes.length > 1) {
        var best = 0; game.classes.forEach(function (c) { var pc = per[c.id]; if (pc.n) best = Math.max(best, pc.ok / pc.n); });
        if (best > 0) game.classes.forEach(function (c) { var pc = per[c.id]; if (pc.n && pc.ok / pc.n === best) add(c.id, cfg.roundWinPts, 'Top class this round'); });
      }
      if (cfg.streakN && cfg.streakPts) {
        var hits = {};
        Object.keys(roster).forEach(function (card) {
          if (!(card in resp)) return;
          if (right.indexOf(resp[card]) >= 0) {
            streak[card] = (streak[card] || 0) + 1;
            if (streak[card] % cfg.streakN === 0) { (hits[roster[card][1]] = hits[roster[card][1]] || []).push(roster[card][0]); stud[card] = (stud[card] || 0) + cfg.streakPts; }
          } else streak[card] = 0;
        });
        Object.keys(hits).forEach(function (cid) {
          if (!per[cid]) return;
          var h = hits[cid];
          add(cid, h.length * cfg.streakPts, (h.length === 1 ? h[0] : h.length + ' students') + ' — ' + cfg.streakN + ' in a row!');
        });
      }
    }
    return { resp: resp, per: per, stud: stud, counts: counts, bonuses: bonuses, streak: streak };
  }
  A.score = score;

  /* timer: an owner device closes the round when time is up */
  setInterval(function () {
    var G0 = g(); if (!A.owner || !G0 || G0.phase !== 'open' || !G0.timerEnd) return;
    if (Date.now() > G0.timerEnd + 300 && !H._closing) { H._closing = true; H.finish().finally(function () { H._closing = false; }); }
  }, 500);

  /* the one big button for each phase */
  A.nextAction = function (G0) {
    var last = G0.q + 1 >= G0.questions.length;
    switch (G0.phase) {
      case 'lobby': return ['Show question 1', function () { return H.open(0); }, 'gold'];
      case 'open': return ['Finish round', H.finish, 'red'];
      case 'closed': return ['Reveal answer', H.reveal, 'gold'];
      case 'reveal': return ['Leaderboard', H.board, ''];
      case 'board': return [last ? 'Final results' : 'Next question', H.next, 'gold'];
      default: return null;
    }
  };
  A.phaseName = function (p) { return { lobby: 'Getting ready', open: 'Scanning open', closed: 'Round finished', reveal: 'Answer shown', board: 'Leaderboard', end: 'Game over' }[p] || p; };
  A.run = function (btn, fn) {
    if (btn) btn.disabled = true;
    return Promise.resolve().then(fn).catch(function (e) { console.error(e); A.note('That didn’t work — try again.'); }).finally(function () { if (btn) btn.disabled = false; });
  };

  /* behaviour points chooser */
  A.pointsDialog = function (cid) {
    var G0 = g(), c = cls(G0, cid), s = A.settings();
    A.modal('<h3><span class="swatch" style="display:inline-block;vertical-align:middle;background:' + esc(c.color) + '"></span> <span dir="auto">' + esc(c.name) + '</span></h3>' +
      '<div class="rowx" style="margin:10px 0">' + s.behaviors.map(function (b, i) { return '<button class="chip ' + (b.pts >= 0 ? 'plus' : 'minus') + '" data-i="' + i + '"><b>' + (b.pts > 0 ? '+' : '') + b.pts + '</b> <span dir="auto">' + esc(b.label) + '</span></button>'; }).join('') + '</div>' +
      '<div class="f2"><div><label for="cp">Other amount</label><input id="cp" type="number" placeholder="e.g. 10 or -5"></div><div><label for="cw">Reason</label><input id="cw" dir="auto" placeholder="Why?"></div></div>' +
      '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Close</button><button class="btn" id="cgo">Give points</button></div>', function (box, close) {
      $$('[data-i]', box).forEach(function (b) { b.onclick = function () { var x = s.behaviors[+b.dataset.i]; H.points(cid, x.pts, x.label); close(); }; });
      $('#cgo', box).onclick = function () { var p = parseInt($('#cp', box).value, 10); if (!p) return; H.points(cid, p, $('#cw', box).value.trim() || (p > 0 ? 'Bonus' : 'Points off')); close(); };
    });
  };

  /* ================= PLAY (host controls) ================= */
  (function () {
    var subs = [], tick = null;
    A.views.play = {
      render: function (el) {
        function draw() {
          var G0 = g();
          if (!G0 || !A.G.gid) return drawStart();
          if (G0.status !== 'live') return drawEnded(G0);
          drawLive(G0);
        }
        function drawStart() {
          var qz = A.S.quizzes, cl = A.S.classes;
          el.innerHTML = '<h1>Start a game</h1>' +
            (!qz.length || !cl.length ? '<div class="empty"><p>' + (!cl.length ? 'First add your classes.' : 'First write a quiz.') + '</p><a class="btn" href="#' + (!cl.length ? 'classes' : 'quizzes') + '">' + (!cl.length ? 'Add classes' : 'Write a quiz') + '</a></div>' :
              '<div class="two"><div class="panel stack"><div><label for="gq">Quiz</label><select id="gq">' + qz.map(function (z) { return '<option value="' + esc(z.id) + '">' + esc(z.title || 'Untitled quiz') + ' (' + (z.questions || []).length + ')</option>'; }).join('') + '</select></div>' +
              '<div><label for="gt">Game name (shown on the screen)</label><input id="gt" dir="auto" placeholder="Yud Shevat Farbrengen Quiz"></div>' +
              '<div><label>Classes playing</label><div class="rowx">' + cl.map(function (c) { return '<label class="chip" style="margin:0"><input type="checkbox" checked value="' + esc(c.id) + '" style="width:auto;min-height:0"> <span class="dot" style="background:' + esc(c.color) + '"></span><span dir="auto">' + esc(c.name) + '</span> <span class="muted small">' + (c.students || []).length + '</span></label>'; }).join('') + '</div></div>' +
              '<button class="btn gold big" id="go">Start the game</button></div>' +
              '<div class="panel"><h3>How a round works</h3><ol class="small" style="padding-inline-start:20px;margin:0"><li>Show the question — scanning opens on every teacher’s phone.</li><li>Teachers snap their classes; the screen counts answers live.</li><li><b>Finish round</b> — only you can do this. Late scans don’t count.</li><li><b>Reveal</b> — points, bonuses and streaks are added.</li><li><b>Leaderboard</b>, then the next question.</li></ol><p class="small muted" style="margin-top:10px">Give or take behaviour points any time from the scoreboard.</p></div></div>') +
            recent();
          var go = $('#go', el);
          if (go) go.onclick = function () {
            var ids = $$('input[type=checkbox]', el).filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
            if (!ids.length) { A.note('Pick at least one class.'); return; }
            var quiz = qz.find(function (z) { return z.id === $('#gq', el).value; });
            if (!quiz || !(quiz.questions || []).length) { A.note('That quiz has no questions yet.'); return; }
            A.run(go, function () { return H.start(quiz.id, ids, $('#gt', el).value.trim()); });
          };
          bindRecent();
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
          el.innerHTML = '<div class="hero"><div><h1>Mazal tov' + (top ? ', <span dir="auto">' + esc(top.name) + '</span>' : '') + '!</h1><p>' + esc(G0.title) + ' is over. The final standings are on the screen.</p><div class="rowx"><button class="btn gold" id="newG">New game</button><a class="btn ghost" href="#reports" id="rep" style="background:rgba(255,255,255,.15);color:#fff;box-shadow:none">See the report</a></div></div></div>';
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
            '<div class="spread"><div><span class="pill live">● Live</span> <b dir="auto" style="font-size:18px">' + esc(G0.title) + '</b></div><div class="rowx"><a class="btn sm ghost" href="#screen">Open screen</a><a class="btn sm ghost" href="#scan">Open scanner</a><button class="btn sm ghost" id="endG">End game</button></div></div>' +
            '<div class="two" style="margin-top:14px"><div class="stack">' +
            '<div class="panel white"><div class="spread"><span class="pill ' + (G0.phase === 'open' ? 'open' : 'wait') + '">' + A.phaseName(G0.phase) + '</span><span class="muted">Question ' + (G0.q + 1) + ' of ' + G0.questions.length + '</span><span class="timer" id="tmr" hidden></span></div>' +
            (showQ ? '<p class="qtext ' + (Q.lang !== 'en' ? 'heb' : '') + '" dir="' + (Q.lang !== 'en' ? 'rtl' : 'ltr') + '" style="font-size:26px;color:var(--ink);margin:14px 0">' + esc(Q.text) + '</p>' +
              '<div class="list" dir="' + (Q.lang !== 'en' ? 'rtl' : 'ltr') + '">' + ch.map(function (c, j) { var ok = (Q.correct || []).indexOf(j) >= 0 && Q.kind !== 'survey'; return '<div class="item"' + (ok ? ' style="box-shadow:0 0 0 2px var(--ok)"' : '') + '><span class="L L' + j + '">' + LET[j] + '</span><span class="grow" dir="auto">' + esc(c) + '</span>' + (ok ? '<b style="color:var(--ok)">✓</b>' : '') + '</div>'; }).join('') + '</div>' +
              '<p class="small muted" style="margin-top:8px">' + markLine(Q) + '</p>'
              : '<p style="margin:14px 0">Classes are ready. When you show question 1, scanning opens on every phone.</p>') +
            '<div class="rowx" style="margin-top:14px">' + (act ? '<button class="btn big ' + act[2] + '" id="act">' + act[0] + '</button>' : '') +
            (G0.phase === 'open' ? '<button class="btn ghost" id="skipRev">Finish & reveal</button>' : '') + '</div></div>' +
            (showQ ? '<div class="panel"><div class="spread"><h3 style="margin:0">Answers in: ' + answered + ' of ' + total + '</h3>' + (done ? '' : '<span class="small muted">' + scanners + ' scanner' + (scanners === 1 ? '' : 's') + ' this round</span>') + '</div><div class="stack" style="margin-top:10px">' +
              G0.classes.map(function (c) { var pct = c.n ? Math.round(perC[c.id] * 100 / c.n) : 0; return '<div><div class="spread small"><span><span class="dot" style="background:' + esc(c.color) + '"></span> <span dir="auto">' + esc(c.name) + '</span></span><span>' + perC[c.id] + ' / ' + c.n + '</span></div><div class="bar"><i style="width:' + pct + '%;background:' + esc(c.color) + '"></i></div></div>'; }).join('') + '</div></div>' : '') +
            '</div><div class="stack">' +
            '<div class="panel"><div class="spread"><h3 style="margin:0">Scoreboard</h3><span class="small muted">Tap a class to give or take points</span></div><div class="list" style="margin-top:10px">' +
            ranked(G0).map(function (c, i) { return '<button class="team" data-c="' + esc(c.id) + '" style="border:0;cursor:pointer;text-align:start;color:inherit;font:inherit"><span class="rk muted">' + (i + 1) + '</span><span><span class="dot" style="background:' + esc(c.color) + '"></span> <b dir="auto">' + esc(c.name) + '</b></span><span class="pts">' + (G0.totals[c.id] || 0) + '</span><span class="chip plus" style="min-height:32px;padding:4px 10px">±</span></button>'; }).join('') + '</div></div>' +
            '<div class="panel"><h3>Bonuses & behaviour</h3><div class="list log">' + ((G0.log || []).slice().reverse().slice(0, 40).map(function (e) {
              var c = cls(G0, e.c); return '<div class="item"><b style="color:' + (e.pts >= 0 ? 'var(--ok)' : 'var(--bad)') + '">' + (e.pts > 0 ? '+' : '') + e.pts + '</b><span class="grow"><span dir="auto">' + esc(c.name) + '</span> · <span dir="auto">' + esc(e.why) + '</span></span><button class="x" data-undo="' + esc(e.id) + '" aria-label="Undo">↶</button></div>';
            }).join('') || '<p class="small muted">Nothing yet.</p>') + '</div></div></div></div>';
          if ($('#act', el)) $('#act', el).onclick = function () { A.run(this, act[1]); };
          if ($('#skipRev', el)) $('#skipRev', el).onclick = function () { A.run(this, H.reveal); };
          $('#endG', el).onclick = function () { A.confirm('End the game now?', 'End game', function () { H.end(); }); };
          $$('[data-c]', el).forEach(function (b) { b.onclick = function () { A.pointsDialog(b.dataset.c); }; });
          $$('[data-undo]', el).forEach(function (b) { b.onclick = function () { H.undo(b.dataset.undo); }; });
          timer();
        }
        function timer() {
          var t = $('#tmr', el), G0 = g(); if (!t || !G0) return;
          if (G0.phase === 'open' && G0.timerEnd) { var s = Math.max(0, Math.ceil((G0.timerEnd - Date.now()) / 1000)); t.hidden = false; t.textContent = s; t.classList.toggle('low', s <= 5); }
          else t.hidden = true;
        }
        draw();
        tick = setInterval(timer, 250);
        ['game', 'scans', 'quizzes', 'classes', 'games'].forEach(function (k) { subs.push(A.on(k, function () { if (A.cur === 'play' && !document.querySelector('.modal')) draw(); })); });
      },
      leave: function () { offAll(subs); clearInterval(tick); }
    };
  })();

  function markLine(Q) {
    if (Q.kind === 'survey' || Q.mode === 'none') return 'Survey — no points.';
    var p = (+Q.points || 0) * (Q.double ? 2 : 1), d = Q.double ? ' · double points' : '';
    if (Q.mode === 'percent') return p + ' points × share of the class correct' + d;
    if (Q.mode === 'each') return p + ' points per correct student' + (Q.penalty ? ', −' + Q.penalty + ' per wrong' : '') + d;
    if (Q.mode === 'all') return p + ' points if ' + (Q.thr || 80) + '% of the class is correct' + d;
    return '';
  }
  A.markLine = markLine;

  /* ================= SCREEN (projector) ================= */
  (function () {
    var subs = [], tick = null, seen = null, root = null, lastKey = '', confettiOn = '';
    A.views.screen = {
      render: function (el) {
        root = document.createElement('div'); root.className = 'screen'; root.setAttribute('aria-live', 'polite');
        document.body.appendChild(root);
        el.innerHTML = '';
        seen = null; lastKey = '';
        function draw() {
          var G0 = g(), s = A.settings();
          var head = '<div class="sbar"><div class="blocks" aria-hidden="true"><i>א</i><i>ב</i><i>ג</i></div><div class="t" dir="auto">' + esc(G0 ? G0.title : s.title) + '</div><div class="grow"></div><span id="stmr" class="timer" hidden></span>' +
            (G0 && G0.status === 'live' && G0.phase !== 'lobby' ? '<span class="t">' + (G0.q + 1) + ' / ' + G0.questions.length + '</span>' : '') + '<span class="bsd">בס״ד</span></div>';
          var body;
          if (!G0) body = '<div class="lobby"><div class="blocks" aria-hidden="true"><i>א</i><i>ב</i><i>ג</i><i style="background:var(--a3)">ד</i></div><div class="big" dir="auto">' + esc(s.title || 'Ufaratzta') + '</div><p style="font-size:22px;opacity:.85">' + (A.owner ? 'Start a game from the Play page and it shows up here.' : 'Waiting for the game to start…') + '</p></div>';
          else body = phaseBody(G0);
          root.innerHTML = head + '<div class="sbody">' + body + '</div>' + controls(G0) + '<div class="toasts" id="toasts"></div>';
          bindControls(G0);
          stimer();
          // celebrate
          if (G0 && G0.phase === 'end' && confettiOn !== G0.id + 'end') { confettiOn = G0.id + 'end'; confetti(6000); }
          else if (G0 && G0.phase === 'reveal' && G0.last && G0.last.bonuses && G0.last.bonuses.some(function (b) { return /Achdus/.test(b.why); }) && confettiOn !== G0.id + 'r' + G0.q) { confettiOn = G0.id + 'r' + G0.q; confetti(3500); }
        }
        function phaseBody(G0) {
          var Q = G0.questions[G0.q] || {}, ch = A.qChoices(Q), heb = Q.lang !== 'en', dir = heb ? 'rtl' : 'ltr';
          if (G0.phase === 'lobby') return '<div class="lobby"><div class="big" dir="auto">' + esc(G0.title) + '</div><p style="font-size:24px">Get your cards ready!</p><div class="counts" style="width:100%">' + G0.classes.map(function (c) { return '<div class="ccard"><div class="n" dir="auto">' + esc(c.name) + '</div><div style="opacity:.8">' + c.n + ' players</div></div>'; }).join('') + '</div><div class="banner">Lechatchila Ariber!</div></div>';
          if (G0.phase === 'board') return board(G0);
          if (G0.phase === 'end') return finale(G0);
          var reveal = G0.phase === 'reveal', last = reveal && G0.last && G0.last.q === G0.q ? G0.last : null;
          var counts = last ? last.counts : null, tot = counts ? counts.reduce(function (a, b) { return a + b; }, 0) : 0;
          var right = Q.kind === 'survey' ? [] : (Q.correct || []);
          var opts = '<div class="opts" dir="' + dir + '">' + ch.map(function (c, j) {
            var win = reveal && right.indexOf(j) >= 0, dim = reveal && right.length && !win, pct = counts && tot ? Math.round(counts[j] * 100 / tot) : 0;
            return '<div class="opt' + (win ? ' win' : '') + (dim ? ' dim' : '') + '">' + (counts ? '<span class="fill" style="width:' + pct + '%"></span>' : '') + '<span class="L L' + j + '">' + LET[j] + '</span><span style="position:relative" dir="auto" class="' + (heb ? 'he' : '') + '">' + esc(c) + '</span>' + (counts ? '<span class="cnt" style="position:relative">' + (win ? '<span class="tick">✓</span>' : '') + counts[j] + '</span>' : '') + '</div>';
          }).join('') + '</div>';
          var q = '<div class="qtext' + (heb ? ' heb' : '') + '" dir="' + dir + '">' + esc(Q.text) + '</div>';
          if (reveal && last) {
            return q + opts + '<div class="counts">' + ranked(G0).map(function (c) {
              var p = last.per[c.id] || { pts: 0, bonus: 0, ok: 0, n: c.n }, pct = p.n ? Math.round(p.ok * 100 / p.n) : 0;
              return '<div class="ccard"><div class="spread"><span class="n" dir="auto">' + esc(c.name) + '</span><span class="plus">+' + (p.pts + p.bonus) + '</span></div><div style="opacity:.85">' + pct + '% correct</div><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
            }).join('') + '</div>' + (last.bonuses.length ? '<div class="bonuses">' + last.bonuses.map(function (b) { return '<span><b>+' + b.pts + '</b> ' + A.bdi(cls(G0, b.c).name) + ' · ' + A.bdi(b.why) + '</span>'; }).join('') + '</div>' : '');
          }
          // open / closed: live count
          var merged = A.merged(), roster = G0.roster || {}, perC = {}, n = 0;
          G0.classes.forEach(function (c) { perC[c.id] = 0; });
          Object.keys(merged).forEach(function (card) { var r = roster[card]; if (r && perC[r[1]] != null) { perC[r[1]]++; n++; } });
          var total = Object.keys(roster).length;
          var names = G0.cfg && G0.cfg.showNames && total <= 80 ? '<div class="ngrid">' + Object.keys(roster).sort(function (a, b) { return a - b; }).map(function (card) { return '<span class="' + (merged[card] ? 'got' : '') + '" dir="auto">' + esc(roster[card][0]) + '</span>'; }).join('') + '</div>' : '';
          return q + opts +
            '<div class="spread"><div class="rowx" style="gap:18px"><span class="bigcount" style="font-size:clamp(44px,6vw,90px)">' + n + '</span><span style="font-size:22px;opacity:.9">of ' + total + ' answered' + (G0.phase === 'closed' ? ' — round closed' : '') + '</span></div>' +
            '<span style="opacity:.8">' + A.markLine(Q) + '</span></div>' +
            '<div class="counts">' + G0.classes.map(function (c) { var pct = c.n ? Math.round(perC[c.id] * 100 / c.n) : 0; return '<div class="ccard"><div class="spread"><span dir="auto">' + esc(c.name) + '</span><b>' + perC[c.id] + '/' + c.n + '</b></div><div class="bar"><i style="width:' + pct + '%"></i></div></div>'; }).join('') + '</div>' + names;
        }
        function board(G0) {
          var r = ranked(G0), max = Math.max(1, (G0.totals[r[0] && r[0].id] || 0)), up = G0.last && G0.last.up;
          return '<h1 style="color:#fff;text-align:center">Leaderboard</h1>' +
            (up ? '<div class="banner">Lechatchila Ariber! ' + A.bdi(cls(G0, up).name) + ' climbed ' + G0.last.upBy + (G0.last.upBy === 1 ? ' place' : ' places') + '</div>' : '') +
            '<div class="board">' + r.map(function (c, i) {
              var t = G0.totals[c.id] || 0;
              return '<div class="brow' + (c.id === up ? ' up' : '') + '"><span class="rk">' + (i + 1) + '</span><div><span dir="auto">' + esc(c.name) + '</span><div class="bar"><i style="width:' + Math.max(2, Math.round(Math.max(0, t) * 100 / max)) + '%"></i></div></div><span class="pts">' + t + '</span></div>';
            }).join('') + '</div>';
        }
        function finale(G0) {
          var r = ranked(G0), pod = [r[1], r[0], r[2]];
          return '<h1 style="color:#fff;text-align:center;font-size:clamp(40px,7vw,96px)">Mazal Tov!</h1>' +
            '<div class="podium">' + pod.map(function (c, i) {
              if (!c) return '<div></div>';
              var place = i === 1 ? 1 : i === 0 ? 2 : 3;
              return '<div class="pod p' + place + '"><div class="rk">' + place + '</div><div dir="auto">' + esc(c.name) + '</div><div class="pts">' + (G0.totals[c.id] || 0) + '</div></div>';
            }).join('') + '</div>' +
            (r.length > 3 ? '<div class="board" style="max-width:900px;margin:0 auto;width:100%">' + r.slice(3).map(function (c, i) { return '<div class="brow"><span class="rk">' + (i + 4) + '</span><span dir="auto">' + esc(c.name) + '</span><span class="pts">' + (G0.totals[c.id] || 0) + '</span></div>'; }).join('') + '</div>' : '');
        }
        function controls(G0) {
          if (!A.owner || !G0 || G0.status !== 'live') return '<div class="sctl"><button class="btn sm ghost" data-fs>Full screen</button>' + (A.owner ? '' : '') + '<a class="btn sm ghost" href="#' + (A.owner ? 'home' : 'scan') + '">Exit</a></div>';
          var act = A.nextAction(G0);
          return '<div class="sctl">' + (act ? '<button class="btn sm ' + act[2] + '" data-act>' + act[0] + '</button>' : '') + '<button class="btn sm ghost" data-fs>Full screen</button><a class="btn sm ghost" href="#play">Controls</a></div>';
        }
        function bindControls(G0) {
          var a = root.querySelector('[data-act]'); if (a) a.onclick = function () { A.run(a, A.nextAction(G0)[1]); };
          var f = root.querySelector('[data-fs]'); if (f) f.onclick = function () { var d = document.documentElement; try { (document.fullscreenElement ? document.exitFullscreen() : d.requestFullscreen()).catch(function () { }); } catch (e) { } };
        }
        function stimer() {
          var t = root && root.querySelector('#stmr'), G0 = g(); if (!t || !G0) return;
          if (G0.phase === 'open' && G0.timerEnd) { var s = Math.max(0, Math.ceil((G0.timerEnd - Date.now()) / 1000)); t.hidden = false; t.textContent = s; t.classList.toggle('low', s <= 5); }
          else t.hidden = true;
        }
        function toasts() {
          var G0 = g(); if (!G0) return;
          var log = G0.log || [];
          if (seen === null || seen.gid !== G0.id) { seen = { gid: G0.id, ids: new Set(log.map(function (e) { return e.id; })) }; return; }
          log.forEach(function (e) {
            if (seen.ids.has(e.id)) return; seen.ids.add(e.id);
            if (e.kind !== 'behavior') return;
            var box = root.querySelector('#toasts'); if (!box) return;
            var t = document.createElement('div'); t.className = 'toast' + (e.pts < 0 ? ' neg' : '');
            t.innerHTML = '<span class="v">' + (e.pts > 0 ? '+' : '') + e.pts + '</span><span>' + A.bdi(cls(G0, e.c).name) + '<br><span style="font-weight:500;font-size:.8em">' + A.bdi(e.why) + '</span></span>';
            box.appendChild(t); setTimeout(function () { t.remove(); }, 5000);
          });
        }
        function onChange() {
          if (A.cur !== 'screen') return;
          var G0 = g();
          var key = G0 ? [G0.id, G0.phase, G0.q, G0.status, JSON.stringify(G0.totals), (G0.log || []).length, G0.timerEnd, G0.phase === 'open' || G0.phase === 'closed' ? JSON.stringify(A.merged()) : ''].join('|') : 'none';
          if (key !== lastKey) {
            var keepToasts = root.querySelector('#toasts'); lastKey = key; draw();
            if (keepToasts && keepToasts.children.length) root.querySelector('#toasts').replaceWith(keepToasts);
          }
          toasts();
        }
        draw(); toasts();
        tick = setInterval(stimer, 250);
        ['game', 'scans', 'settings', 'live'].forEach(function (k) { subs.push(A.on(k, onChange)); });
        document.addEventListener('keydown', keys);
      },
      leave: function () { offAll(subs); clearInterval(tick); if (root) root.remove(); root = null; document.removeEventListener('keydown', keys); $$('.confetti').forEach(function (c) { c.remove(); }); }
    };
    function keys(e) {
      if (!A.owner || e.target.closest('input,textarea,select')) return;
      var G0 = g(); if (!G0 || G0.status !== 'live') return;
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
