/* Reports: past games, per question, per student, CSV export. */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, LET = A.LET;
  var subs = [];
  A.views.reports = {
    render: function (el) {
      function list() {
        A.reportGame = null;
        var gs = A.S.games;
        el.innerHTML = '<h1>Reports</h1>' + (gs.length ? '<div class="list">' + gs.map(function (g) {
          var top = A.ranked(g)[0];
          return '<div class="item"><span class="pill ' + (g.status === 'live' ? 'live' : 'wait') + '">' + (g.status === 'live' ? 'Live' : 'Ended') + '</span><div class="grow"><b dir="auto">' + esc(g.title) + '</b><div class="small muted">' + new Date(g.created).toLocaleString() + ' · ' + (g.questions || []).length + ' questions · ' + (g.classes || []).length + ' classes' + (top ? ' · leader: <span dir="auto">' + esc(top.name) + '</span>' : '') + '</div></div><button class="btn sm" data-g="' + esc(g.id) + '">Open</button></div>';
        }).join('') + '</div>' : '<div class="empty">No games yet. Results show up here after you play.</div>');
        $$('[data-g]', el).forEach(function (b) { b.onclick = function () { A.reportGame = b.dataset.g; detail(); }; });
      }
      async function detail() {
        var g = A.S.games.find(function (x) { return x.id === A.reportGame; });
        if (!g) return list();
        el.innerHTML = '<p class="muted">Loading…</p>';
        var snap = await A.db.doc('results/' + g.id).get().catch(function () { return null; });
        var R = snap && snap.exists ? snap.data() : { q: {} }, rq = R.q || {};
        var roster = g.roster || {}, cards = Object.keys(roster).sort(function (a, b) { return a - b; }), qs = g.questions || [];
        var cname = {}; (g.classes || []).forEach(function (c) { cname[c.id] = c.name; });
        var stud = cards.map(function (card) {
          var ok = 0, pts = 0, ans = qs.map(function (Q, i) {
            var r = rq[i]; if (!r) return null; var a = r.resp ? r.resp[card] : undefined;
            if (r.stud && r.stud[card]) pts += r.stud[card];
            if (a === undefined) return { t: '–', k: 'none' };
            var sv = Q.kind === 'survey' || !(Q.correct || []).length, good = !sv && Q.correct.indexOf(a) >= 0; if (good) ok++;
            return { t: LET[a], k: sv ? 'sv' : good ? 'ok' : 'no' };
          });
          return { card: card, name: roster[card][0], cls: cname[roster[card][1]] || '', ok: ok, pts: pts, ans: ans };
        }).sort(function (a, b) { return b.pts - a.pts || b.ok - a.ok; });
        var played = qs.map(function (Q, i) { return !!rq[i]; });
        el.innerHTML =
          '<div class="spread"><button class="btn sm ghost" id="back">← All games</button><div class="rowx"><button class="btn sm ghost" id="copy">Copy table</button><button class="btn sm" id="csv">Download CSV</button><button class="btn sm red" id="del">Delete game</button></div></div>' +
          (g.status !== 'live' ? '<div style="margin-top:14px">' + A.awardsPanel(g) + '</div>' : '') +
          '<h1 style="margin-top:14px" dir="auto">' + esc(g.title) + '</h1><p class="muted">' + new Date(g.created).toLocaleString() + ' · quiz: <span dir="auto">' + esc(g.quizTitle) + '</span> · ' + played.filter(Boolean).length + ' of ' + qs.length + ' questions played</p>' +
          '<div class="two"><div class="panel"><h3>Final standings</h3><div class="list">' + A.ranked(g).map(function (c, i) { return '<div class="team"><span class="muted">' + (i + 1) + '</span><span><span class="dot" style="background:' + esc(c.color) + '"></span> <b dir="auto">' + esc(c.name) + '</b></span><span class="pts">' + (g.totals[c.id] || 0) + '</span><span></span></div>'; }).join('') + '</div></div>' +
          '<div class="panel"><h3>Bonuses & behaviour</h3><div class="list log">' + ((g.log || []).slice().reverse().map(function (e) { return '<div class="item"><b style="color:' + (e.pts >= 0 ? 'var(--ok)' : 'var(--bad)') + '">' + (e.pts > 0 ? '+' : '') + e.pts + '</b><span class="grow"><span dir="auto">' + esc(cname[e.c] || '') + '</span> · <span dir="auto">' + esc(e.why) + '</span></span></div>'; }).join('') || '<p class="small muted">None.</p>') + '</div></div></div>' +
          '<h2 style="margin-top:24px">Questions</h2><div class="tablewrap"><table class="stack"><thead><tr><th>#</th><th>Question</th><th>Answer</th>' + (g.classes || []).map(function (c) { return '<th dir="auto">' + esc(c.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          qs.map(function (Q, i) {
            var r = rq[i], sv = Q.kind === 'survey' || !(Q.correct || []).length;
            return '<tr><td>' + (i + 1) + '</td><td>' + A.bdi(Q.text) + '</td><td>' + (sv ? 'survey' : (Q.correct || []).map(function (j) { return '<span class="ans ok">' + LET[j] + '</span>'; }).join(' ')) + '</td>' +
              (g.classes || []).map(function (c) { var p = r && r.per && r.per[c.id]; return '<td>' + (!r ? '<span class="muted">not played</span>' : sv ? p.ans + ' answered' : Math.round(p.n ? p.ok * 100 / p.n : 0) + '% · +' + (p.pts + p.bonus)) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>' +
          '<h2 style="margin-top:24px">Students</h2><div class="tablewrap"><table><thead><tr><th>Card</th><th>Name</th><th>Class</th><th>Right</th><th>Points</th>' + qs.map(function (Q, i) { return '<th>' + (i + 1) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          stud.map(function (s) { return '<tr><td>#' + s.card + '</td><td><b>' + A.bdi(s.name) + '</b></td><td>' + A.bdi(s.cls) + '</td><td>' + s.ok + '</td><td>' + s.pts + '</td>' + s.ans.map(function (a) { return '<td>' + (a ? '<span class="ans ' + a.k + '">' + a.t + '</span>' : '') + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table></div>';
        function csv() {
          var rows = [['Card', 'Name', 'Class', 'Right', 'Points'].concat(qs.map(function (Q, i) { return 'Q' + (i + 1); }))];
          stud.forEach(function (s) { rows.push([s.card, s.name, s.cls, s.ok, s.pts].concat(s.ans.map(function (a) { return a ? a.t : ''; }))); });
          return '\ufeff' + rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
        }
        $('#back', el).onclick = list;
        A.bindAwards(el, g);
        $('#csv', el).onclick = function () { A.downloadFile((g.title || 'game').replace(/[^\w\u0590-\u05FF -]/g, '') + ' results.csv', csv()); };
        $('#copy', el).onclick = function () { navigator.clipboard.writeText(csv().replace(/^\ufeff/, '').replace(/,/g, '\t')).then(function () { A.note('Copied — paste into a spreadsheet'); }, function () { A.note('Couldn’t copy here'); }); };
        $('#del', el).onclick = function () {
          A.confirm('Delete “' + g.title + '” and its results?', 'Delete game', function () {
            A.save('games/' + g.id, null, 'delete'); A.save('results/' + g.id, null, 'delete');
            if (A.S.live === g.id) A.save('config/live', { gid: null });
            list();
          });
        };
        addEventListener('claude:export', function onx(e) {
          if (A.cur !== 'reports') { removeEventListener('claude:export', onx); return; }
          if (e.detail && e.detail.setRows) e.detail.setRows('table', stud.map(function (s) { var o = { Card: s.card, Name: s.name, Class: s.cls, Right: s.ok, Points: s.pts }; s.ans.forEach(function (a, i) { o['Q' + (i + 1)] = a ? a.t : ''; }); return o; }));
        });
      }
      if (A.reportGame) detail(); else list();
      subs.push(A.on('games', function () { if (A.cur === 'reports' && !A.reportGame) list(); }));
    },
    leave: function () { subs.forEach(function (u) { u(); }); subs = []; }
  };
})();
