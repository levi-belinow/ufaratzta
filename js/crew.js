/* The game crew. The principal sends a link for each job; whoever opens it gets that job on their phone,
   with no account. Jobs he doesn't send are his own.
     🖥️ Director   — the projector and the whole game (questions, videos, music, timers)
     🎤 MC          — Next, Back, Leaderboard, Pause
     ⚖️ Mashgiach   — bonus and behaviour points, taking points off, disqualifying
     📷 Scanners    — the scanner link (A.invite), scan only
   A job's link carries a secret key kept in crew/keys (only the principal can read it). Opening the link writes
   crewgrants/{uid} with that key; the database rules check the key on every change, so “Stop link” (a new key)
   takes the job away from every phone that had it. */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, H = A.Host, ROLES = ['director', 'mc', 'ref'];
  var st = { keys: null, grants: [], at: 0 };

  function token() { var a = new Uint8Array(24), s = ''; crypto.getRandomValues(a); for (var i = 0; i < a.length; i++) s += (a[i] % 36).toString(36); return s; }
  function crewLink(role, k) { return location.origin + location.pathname + '?s=' + encodeURIComponent(A.school.id) + '&role=' + role + '&k=' + k + '#' + (role === 'director' ? 'play' : 'crew'); }
  async function load(force) {
    if (!A.cloud || !A.owner) return st;
    if (!force && st.keys && Date.now() - st.at < 4000) return st;
    var ks = await A.db.doc('crew/keys').get().catch(function () { return null; });
    st.keys = ks && ks.exists ? (ks.data() || {}) : {};
    var gs = await A.db.collection('crewgrants').get().catch(function () { return null; });
    st.grants = gs ? gs.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }) : [];
    st.at = Date.now();
    return st;
  }
  function joined(role) { var k = (st.keys || {})[role]; return k ? st.grants.filter(function (g) { return g.role === role && g.k === k; }) : []; }
  async function ensureKey(role) {
    var k = (st.keys || {})[role]; if (k) return k;
    k = token(); var p = {}; p[role] = k;
    await A.db.doc('crew/keys').update(p); st.keys = Object.assign({}, st.keys, p); return k;
  }
  async function stopKey(role) {
    var p = {}; p[role] = ''; await A.db.doc('crew/keys').update(p); st.keys[role] = '';
    await Promise.all(st.grants.filter(function (g) { return g.role === role; }).map(function (g) { return A.db.doc('crewgrants/' + g.uid).delete().catch(function () { }); }));
    st.grants = st.grants.filter(function (g) { return g.role !== role; });
  }
  function status(role) {
    var k = (st.keys || {})[role], n = joined(role).length;
    if (!k) return '<span class="cst">You</span>';
    return '<span class="cst on">' + (n ? '✓ ' + n + ' joined' : 'Link sent') + '</span>';
  }

  /* ---------- the principal's window: one tile per job ---------- */
  A.crewDialog = function (openRole) {
    if (!A.cloud) { A.invite(); return; }
    A.modal('<div class="spread"><h2 style="margin:0">👥 Game crew</h2><button class="x" data-close aria-label="Close">✕</button></div><div id="crewbody"><p class="muted">Loading…</p></div>', function (box, close) {
      box.classList.add('crewmodal');
      var body = $('#crewbody', box);
      function list() {
        body.innerHTML = '<p class="small muted crewlead">Tap a job to send its link. Jobs you don’t send stay yours.</p>' +
          '<div class="ctiles">' + ROLES.map(function (r) {
            var R = A.CREW[r];
            return '<button type="button" class="ctile" data-job="' + r + '"><span class="cti">' + R.icon + '</span><b>' + R.name + '</b><span class="cth" dir="rtl">' + R.he + '</span>' + status(r) + '</button>';
          }).join('') +
          '<button type="button" class="ctile" data-scan><span class="cti">📷</span><b>Scanners</b><span class="cth" dir="rtl">סורקים</span><span class="cst on">One link for all</span></button></div>';
        $$('[data-job]', body).forEach(function (b) { b.onclick = function () { job(b.dataset.job); }; });
        $('[data-scan]', body).onclick = function () { close(); A.invite(); };
      }
      // one job: what it does, its link, and send / see / stop
      function job(role) {
        var R = A.CREW[role], k = (st.keys || {})[role], n = joined(role).length;
        body.innerHTML = '<button class="btn sm ghost" data-back>← All jobs</button>' +
          '<div class="cjob"><span class="cti big">' + R.icon + '</span><div><h3>' + R.name + ' <span class="muted" dir="rtl">' + R.he + '</span></h3><p class="small muted">' + R.does + '</p></div></div>' +
          (k ? '<div class="cshare" id="cshare"></div>' :
            '<div class="cnote">You’re doing this job now. Send a link and the person who opens it does it instead — on their phone, no account needed.</div><button class="btn big gold cfull" id="cmake">Make the ' + R.name + ' link</button>') +
          '<div class="ctiles three">' +
          '<button type="button" class="ctile sm" data-peek><span class="cti">👁</span><b>See their screen</b></button>' +
          (k ? '<button type="button" class="ctile sm red" data-stop><span class="cti">⛔</span><b>Stop link</b><span class="cth">' + (n ? n + ' joined' : 'nobody yet') + '</span></button>' : '') + '</div>';
        $('[data-back]', body).onclick = function () { load(true).then(list); };
        $('[data-peek]', body).onclick = function () { A.crewPreview = role; close(); A.go('crew'); };
        if ($('#cmake', body)) $('#cmake', body).onclick = function () { A.run(this, function () { return ensureKey(role).then(function () { job(role); }); }); };
        if ($('[data-stop]', body)) $('[data-stop]', body).onclick = function () {
          A.confirm('Stop the ' + R.name + ' link? Whoever has it can’t do this job anymore, and it goes back to you. You can make a new link any time.', 'Stop link', function () { A.run(null, function () { return stopKey(role); }).then(function () { job(role); }); });
        };
        if (k) shareBox($('#cshare', body), role, k);
      }
      function shareBox(el, role, k) {
        var R = A.CREW[role], link = crewLink(role, k), s = A.settings();
        var msg = 'You’re the ' + R.name + ' for our ' + (s.school ? s.school + ' ' : '') + 'GishmaCard game. Open this on your phone: ' + link;
        el.innerHTML = '<div class="qrbox" id="cqr" aria-label="QR code for the link"></div>' +
          '<div class="cbtns">' + (navigator.share ? '<button class="btn gold" id="cnshare">📤 Send…</button>' : '') +
          '<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">WhatsApp</a>' +
          '<button class="btn ghost" id="ccopy">Copy link</button></div>' +
          '<input readonly id="clink" class="clink" value="' + esc(link) + '" aria-label="The link">' +
          '<p class="small muted" style="margin:0">Or they point their phone camera at the code.</p>';
        A.qr(link, $('#cqr', el));
        $('#ccopy', el).onclick = function () { navigator.clipboard.writeText(link).then(function () { A.note('Link copied'); }, function () { $('#clink', el).select(); A.note('Press and hold the link to copy it'); }); };
        if ($('#cnshare', el)) $('#cnshare', el).onclick = function () { navigator.share({ title: 'GishmaCard — ' + R.name, text: msg, url: link }).catch(function () { }); };
      }
      load(true).then(function () { if (openRole && A.CREW[openRole]) job(openRole); else list(); });
    });
  };
  // the big “Set up the Game Crew” tile (Home, phone Home, Start a new game)
  A.crewTile = function (extra) {
    if (!A.cloud || !A.owner) return '';
    return '<button type="button" class="crewcta ' + (extra || '') + '" data-crewcta><span class="ccicons" aria-hidden="true"><i>🖥️</i><i>🎤</i><i>⚖️</i><i>📷</i></span>' +
      '<span class="cctext"><b>Set up the Game Crew</b><span>Director · MC · Mashgiach · Scanners — send each one a link</span><span class="ccstat" data-crewstat></span></span><span class="ccgo" aria-hidden="true">›</span></button>';
  };
  A.bindCrewTile = function (el) {
    $$('[data-crewcta]', el).forEach(function (b) { b.onclick = function (e) { e.preventDefault(); A.crewDialog(); }; });
    var st0 = $$('[data-crewstat]', el); if (!st0.length) return;
    load().then(function () {
      var on = ROLES.filter(function (r) { return (st.keys || {})[r]; });
      var txt = on.length ? on.map(function (r) { var n = joined(r).length; return A.CREW[r].icon + ' ' + A.CREW[r].name + (n ? ' ✓' : ' · link sent'); }).join('   ') : 'Right now you do every job yourself';
      st0.forEach(function (x) { x.textContent = txt; });
    });
  };
  // a short line in “Start a new game”: who does each job
  A.crewLine = function () { return A.cloud && A.owner ? '<div class="crewline" id="crewline"><span class="small muted">👥 Game crew:</span> <span id="crewchips" class="small muted">…</span> <button type="button" class="btn sm ghost" id="crewpick">Choose helpers</button></div>' : ''; };
  A.bindCrewLine = function (el) {
    var c = $('#crewchips', el); if (!c) return;
    $('#crewpick', el).onclick = function () { A.crewDialog(); };
    load().then(function () {
      c.innerHTML = ROLES.map(function (r) { var R = A.CREW[r], k = (st.keys || {})[r], n = joined(r).length; return '<span class="cchip' + (k ? ' on' : '') + '">' + R.icon + ' ' + R.name + ': <b>' + (k ? (n ? n + ' joined' : 'link sent') : 'you') + '</b></span>'; }).join('');
    });
  };

  /* ---------- the helper's page (#crew) ---------- */
  var subs = [];
  function g() { return A.G.game; }
  A.views.crew = {
    render: function (el) {
      var view = null;
      function role() { return A.crew || (A.owner ? A.crewPreview || 'mc' : null); }
      function draw() {
        if (document.querySelector('.modal')) { el.dataset.stale = '1'; return; }
        var r = role(), R = A.CREW[r], G0 = g();
        if (A.crewLost && !A.crew && !A.owner) { el.innerHTML = '<div class="empty"><h3>This link was turned off</h3><p>The principal stopped this link or made a new one. Ask him for the new link.</p><a class="btn" href="#scan">Open the scanner</a></div>'; return; }
        if (!R) { el.innerHTML = '<div class="empty"><h3>No job here</h3><a class="btn" href="#scan">Open the scanner</a></div>'; return; }
        var top = (A.owner ? '<div class="crewprev"><span class="small">👁 <b>Preview</b> — what each helper sees</span><div class="seg" id="cpv">' + ROLES.map(function (x) { return '<button type="button" data-r="' + x + '"' + (x === r ? ' class="on"' : '') + '>' + A.CREW[x].icon + ' ' + A.CREW[x].name + '</button>'; }).join('') + '</div><button class="btn sm ghost" id="cpshare">Send this job</button></div>' : '') +
          '<div class="crewhead"><span class="cti big">' + R.icon + '</span><div><h1>' + (A.owner ? 'The ' + R.name : 'You’re the ' + R.name) + '</h1><span class="cth" dir="rtl">' + R.he + '</span></div></div>';
        if (!G0 || G0.status !== 'live') {
          el.innerHTML = top + '<div class="crewwait"><div class="cwdot" aria-hidden="true"></div><b>Waiting for the game</b><span class="small muted">It shows here by itself — keep this page open.</span><span class="small muted" style="margin-top:6px">' + R.does + '</span></div>';
          bindTop(); return;
        }
        el.innerHTML = top + stateCard(G0) + (r === 'ref' ? refPanel(G0) : flowPanel(G0, r));
        bindTop(); if (r === 'ref') bindRef(G0); else bindFlow(G0);
      }
      function bindTop() {
        $$('#cpv [data-r]', el).forEach(function (b) { b.onclick = function () { A.crewPreview = b.dataset.r; draw(); }; });
        if ($('#cpshare', el)) $('#cpshare', el).onclick = function () { A.crewDialog(role()); };
      }
      function stateCard(G0) {
        var Q = G0.questions[G0.q] || {}, roster = G0.roster || {}, m = A.merged(), total = Object.keys(roster).length, ans = Object.keys(m).filter(function (c) { return roster[c]; }).length;
        var nq = G0.questions.filter(function (q) { return !q.tb; }).length;
        var qn = G0.phase === 'lobby' ? 'Getting ready' : G0.phase === 'end' ? 'Game over' : Q.tb ? '⚖ Tiebreak' : 'Question ' + (G0.q + 1) + ' <span class="muted">of ' + nq + '</span>';
        var pct = total ? Math.round(ans * 100 / total) : 0;
        return '<div class="cstate"><div class="spread"><b class="cqn">' + qn + '</b><span class="pill ' + (G0.phase === 'open' ? 'open' : 'wait') + '">' + A.phaseName(G0.phase) + (G0.paused ? ' · ⏸' : '') + '</span></div>' +
          (G0.phase !== 'lobby' && G0.phase !== 'end' && Q.text ? '<p class="cqt ' + (Q.lang !== 'en' ? 'heb' : '') + '" dir="' + (Q.lang !== 'en' ? 'rtl' : 'ltr') + '">' + esc(Q.text) + '</p>' : '') +
          (G0.phase === 'open' || G0.phase === 'closed' ? '<div class="cbar"><i style="width:' + pct + '%"></i></div><div class="small muted">' + ans + ' of ' + total + ' answered</div>' : '') + '</div>';
      }
      /* MC (and the Director on a phone): one big next tile, then Back / Leaderboard / Pause tiles */
      function flowPanel(G0, r) {
        var act = A.nextAction(G0), au = G0.cfg && G0.cfg.auto && G0.cfg.auto.on && G0.phase !== 'lobby' && G0.phase !== 'end';
        var std = A.rankedClasses ? A.rankedClasses(G0) : [];
        var t = function (id, ic, label, sub, cls, off) { return '<button type="button" class="ctile ' + (cls || '') + '" id="' + id + '"' + (off ? ' disabled' : '') + '><span class="cti">' + ic + '</span><b>' + label + '</b>' + (sub ? '<span class="cth">' + sub + '</span>' : '') + '</button>'; };
        return (act ? '<button type="button" class="cnext ' + (act[2] === 'red' ? 'red' : '') + '" id="cgo"><span>' + esc(act[0]) + '</span><i aria-hidden="true">›</i></button>' : '') +
          '<div class="ctiles">' +
          t('cback', '◀', 'Back', 'One step back', '', !A.canBack(G0)) +
          t('cboard', '🏆', 'Leaderboard', G0.phase === 'board' ? 'Showing now' : 'Show the standings', '', G0.phase !== 'reveal') +
          (au ? t('cpause', G0.paused ? '▶' : '⏸', G0.paused ? 'Continue' : 'Pause', G0.paused ? 'Paused — nothing moves' : 'Stay on this screen', G0.paused ? 'gold' : '') : '') +
          (G0.phase === 'video' ? t('cvplay', '⏯', 'Video', 'Play / pause') + t('cvre', '↺', 'Replay', 'From the start') : '') +
          (r === 'director' ? '<a class="ctile" href="#play"><span class="cti">🎛</span><b>Full controls</b><span class="cth">Everything</span></a><a class="ctile" href="#screen"><span class="cti">🖥️</span><b>Projector</b><span class="cth">The big screen</span></a>' : '') +
          '</div>' +
          (std.length ? '<div class="ccard"><b>Standings</b>' + std.map(function (c, i) { return '<div class="crank"><span class="rk">' + (i + 1) + '</span><span class="dot" style="background:' + esc(c.color) + '"></span><span class="grow" dir="auto">' + esc(c.name) + '</span><b>' + (Math.round(((G0.totals || {})[c.id] || 0) * 10) / 10) + '</b></div>'; }).join('') + '</div>' : '');
      }
      function bindFlow(G0) {
        var a = $('#cgo', el); if (a) a.onclick = function () { var x = A.nextAction(g()); if (x) A.run(a, x[1]); };
        var on = function (id, fn) { var b = $('#' + id, el); if (b) b.onclick = function () { A.run(b, fn); }; };
        on('cback', H.back); on('cboard', H.board);
        on('cpause', function () { return g().paused ? H.resume() : H.pause(); });
        on('cvplay', function () { return H.videoCmd('play'); }); on('cvre', function () { return H.videoCmd('replay'); });
      }
      /* Mashgiach: a tile per class (points, ⛔), Disqualify a student, Clear bonuses */
      function refPanel(G0) {
        var log = (G0.log || []).slice().reverse().slice(0, 8), std = A.rankedClasses ? A.rankedClasses(G0) : G0.classes;
        var nOut = Object.keys(G0.roster || {}).filter(function (k) { return A.dqMode(G0, k, G0.q); }).length;
        return '<div class="ctiles">' + std.map(function (c) {
            var out = A.outClass(G0, c.id, G0.q);
            return '<button type="button" class="ctile ccls' + (out ? ' out' : '') + '" data-c="' + esc(c.id) + '" style="--cc:' + esc(c.color) + '"><span class="ccpts">' + (Math.round(((G0.totals || {})[c.id] || 0) * 10) / 10) + '</span><b dir="auto">' + esc(c.name) + '</b><span class="cth">' + (out ? '⛔ Disqualified' : '＋ / − points') + '</span></button>';
          }).join('') + '</div>' +
          '<div class="ctiles">' +
          '<button type="button" class="ctile" id="cdq"><span class="cti">⛔</span><b>Disqualify a student</b><span class="cth">' + (nOut ? nOut + ' out now' : 'Pick by class') + '</span></button>' +
          '<button type="button" class="ctile" id="cclr"' + ((G0.log || []).length ? '' : ' disabled') + '><span class="cti">🧹</span><b>Clear bonuses</b><span class="cth">' + ((G0.log || []).length ? (G0.log || []).length + ' given' : 'None yet') + '</span></button></div>' +
          (log.length ? '<div class="ccard"><b>Latest points</b>' + log.map(function (e) { var c = G0.classes.find(function (x) { return x.id === e.c; }) || { name: '?' }; return '<div class="crank"><b style="color:' + (e.pts >= 0 ? 'var(--ok)' : 'var(--bad)') + '">' + (e.pts > 0 ? '+' : '') + e.pts + '</b><span class="grow"><span dir="auto">' + esc(c.name) + '</span> <span class="small muted" dir="auto">' + esc(e.why) + '</span></span><button class="x" data-undo="' + esc(e.id) + '" aria-label="Undo">↺</button></div>'; }).join('') + '</div>' : '');
      }
      // pick a class, then tap a student
      function dqPicker() {
        var G0 = g(), roster = G0.roster || {}, byC = {}, cur = null;
        Object.keys(roster).forEach(function (card) { var r = roster[card]; (byC[r[1]] = byC[r[1]] || []).push(card); });
        A.modal('<div class="spread"><h3 style="margin:0">⛔ Disqualify a student</h3><button class="x" data-close aria-label="Close">✕</button></div><div id="dqp"></div>', function (box, close) {
          var p = $('#dqp', box);
          function classes() {
            p.innerHTML = '<p class="small muted">Which class?</p><div class="ctiles">' + G0.classes.map(function (c) { var n = (byC[c.id] || []).filter(function (k) { return A.dqMode(g(), k, g().q); }).length; return '<button type="button" class="ctile ccls" data-pc="' + esc(c.id) + '" style="--cc:' + esc(c.color) + '"><b dir="auto">' + esc(c.name) + '</b><span class="cth">' + (byC[c.id] || []).length + ' students' + (n ? ' · ⛔ ' + n : '') + '</span></button>'; }).join('') + '</div>';
            $$('[data-pc]', p).forEach(function (b) { b.onclick = function () { cur = b.dataset.pc; students(); }; });
          }
          function students() {
            var c = G0.classes.find(function (x) { return x.id === cur; }), cards = (byC[cur] || []).sort(function (x, y) { return x - y; });
            p.innerHTML = '<button class="btn sm ghost" data-pb>← Classes</button><p class="small muted" style="margin:10px 0 6px"><b dir="auto">' + esc(c.name) + '</b> — tap a name</p><div class="crewnames">' +
              cards.map(function (k) { var dq = A.dqMode(g(), k, g().q); return '<button type="button" class="w' + (dq ? ' dq' : '') + '" data-dqs="' + esc(k) + '" dir="auto">' + (dq ? '⛔ ' : '') + esc(roster[k][0]) + '</button>'; }).join('') + '</div>';
            $('[data-pb]', p).onclick = classes;
            $$('[data-dqs]', p).forEach(function (b) { b.onclick = function () { close(); A.dqStudent(b.dataset.dqs); }; });
          }
          classes();
        });
      }
      function bindRef(G0) {
        $$('[data-c]', el).forEach(function (b) { b.onclick = function () { A.pointsDialog(b.dataset.c); }; });
        $$('[data-undo]', el).forEach(function (b) { b.onclick = function () { A.run(b, function () { return H.undo(b.dataset.undo); }); }; });
        $('#cdq', el).onclick = dqPicker;
        var c = $('#cclr', el); if (c) c.onclick = function () {
          var n = (g().log || []).length;
          A.confirm('Clear all ' + n + ' bonus' + (n === 1 ? '' : 'es') + ' in this game? Their points come off again.', 'Clear all', function () { A.run(null, H.clearLog).then(function () { A.note('Bonuses cleared'); }); });
        };
      }
      draw();
      ['game', 'scans', 'results', 'live', 'classes'].forEach(function (k) { subs.push(A.on(k, function () { if (A.cur === 'crew') draw(); })); });
      // a dialog that closes should show the latest
      view = setInterval(function () { if (A.cur === 'crew' && !document.querySelector('.modal') && el.dataset.stale) { delete el.dataset.stale; draw(); } }, 800);
      subs.push(function () { clearInterval(view); });
    },
    leave: function () { subs.forEach(function (u) { u(); }); subs.length = 0; }
  };
})();
