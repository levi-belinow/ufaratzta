/* Scanner: photo (works everywhere) or live camera (where the browser allows it). */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, LET = A.LET;
  var COLORS = ['#2F6BFF', '#F43F5E', '#F59E0B', '#10B981'];
  var worker = null, wReady = null, reqId = 0, pending = {};

  function getWorker() {
    if (wReady) return wReady;
    wReady = new Promise(function (res) {
      try {
        worker = new Worker('js/worker.js');
        worker.onmessage = function (e) { var p = pending[e.data.id]; if (p) { delete pending[e.data.id]; e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.cards); } };
        worker.onerror = function () { worker = null; res(null); };
        // make sure it actually starts
        var id = ++reqId; pending[id] = { res: function () { res(worker); }, rej: function () { res(null); } };
        worker.postMessage({ id: id, gray: new Uint8Array(64 * 64), w: 64, h: 64 });
        setTimeout(function () { if (pending[id]) { delete pending[id]; worker = null; res(null); } }, 4000);
      } catch (e) { res(null); }
    });
    return wReady;
  }
  var mainInit = false;
  async function detect(rgba, w, h) {
    var wk = await getWorker();
    if (wk) return new Promise(function (res, rej) { var id = ++reqId; pending[id] = { res: res, rej: rej }; wk.postMessage({ id: id, rgba: rgba, w: w, h: h }, [rgba]); });
    if (!mainInit) { CardReader.init(self.CARD_CODES); mainInit = true; }
    var px = new Uint8Array(rgba), n = w * h, gray = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) gray[i] = (px[j] * 77 + px[j + 1] * 151 + px[j + 2] * 28) >> 8;
    return CardReader.detect(gray, w, h);
  }
  A.detectImage = detect;

  function loadImg(file) {
    return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = u; });
  }

  var subs = [], my = { gr: null, a: {} }, stream = null, live = false, lastShot = null;
  function myClass() { try { return localStorage.getItem('ufz-myclass') || ''; } catch (e) { return ''; } }
  function setMyClass(v) { try { localStorage.setItem('ufz-myclass', v); } catch (e) { } }

  function rosterLookup() {
    var G0 = A.G.game;
    if (G0 && G0.status === 'live') return function (card) { var r = (G0.roster || {})[card]; if (!r) return null; var c = (G0.classes || []).find(function (k) { return k.id === r[1]; }) || {}; return { name: r[0], cid: r[1], cname: c.name, color: c.color }; };
    var all = {}; A.allStudents().forEach(function (s) { all[s.card] = s; });
    return function (card) { var s = all[card]; return s ? { name: s.name, cid: s.cid, cname: s.cname, color: s.color } : null; };
  }
  function roundOpen() { var G0 = A.G.game; return G0 && G0.status === 'live' && G0.phase === 'open'; }

  /* record answers from one scan and send them */
  var sendT = null, sending = false, again = false, dirty = false;
  function record(cards) {
    var G0 = A.G.game; if (!roundOpen()) return { fresh: 0, changed: 0 };
    var gr = A.G.gid + ':' + G0.q, look = rosterLookup(), fresh = 0, changed = 0, now = Date.now(), lockFirst = G0.cfg && G0.cfg.lockFirst;
    if (my.gr !== gr) my = { gr: gr, a: {} };
    var merged = A.merged();
    cards.forEach(function (c) {
      if (!look(c.card)) return;
      if (A.outStud && A.outStud(G0, c.card, G0.q)) return;   // disqualified: the scan doesn't count
      var prev = my.a[c.card];
      if (!prev && !merged[c.card]) fresh++;
      if (prev && lockFirst) return;
      if (prev && prev[0] !== c.answer) changed++;
      if (!prev || prev[0] !== c.answer) { my.a[c.card] = [c.answer, now]; dirty = true; }
    });
    if (dirty && !sendT) sendT = setTimeout(function () { sendT = null; send(); }, live ? 700 : 0);
    return { fresh: fresh, changed: changed };
  }
  function send() {
    if (!dirty || !my.gr || !Object.keys(my.a).length) return;
    if (sending) { again = true; return; }
    if (!roundOpen() || A.G.gid + ':' + A.G.game.q !== my.gr) return;
    sending = true; dirty = false;
    A.save(A.scanDocId(my.gr), { gr: my.gr, by: A.uid, dev: A.dev, at: Date.now(), a: A.clone(my.a) })
      .catch(function () { dirty = true; })
      .finally(function () { sending = false; if (again) { again = false; send(); } });
  }

  function drawOverlay(ctx, cards, sx, sy, look, lw) {
    var G0 = A.G.game, Q = G0 && G0.status === 'live' ? G0.questions[G0.q] : null;
    cards.forEach(function (c) {
      var who = look(c.card), dq = who && Q && A.outStud && A.outStud(G0, c.card, G0.q), col = dq ? '#e11d48' : who ? COLORS[c.answer] : '#9aa0b8';
      ctx.lineWidth = lw * 1.6; ctx.strokeStyle = col; ctx.fillStyle = col + '33';
      ctx.beginPath(); c.corners.forEach(function (p, i) { var x = p[0] * sx, y = p[1] * sy; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill(); ctx.stroke();
      var minY = Math.min.apply(null, c.corners.map(function (p) { return p[1] * sy; })), cx = c.corners.reduce(function (s, p) { return s + p[0] * sx; }, 0) / 4;
      var label = (who ? who.name : '#' + c.card) + (dq ? ' — disqualified' : ''), fs = Math.max(13, Math.min(30, lw * 9));
      ctx.font = '700 ' + fs + 'px Rubik, sans-serif'; ctx.direction = A.HEB.test(label) ? 'rtl' : 'ltr';
      var tw = ctx.measureText(label).width, bw = tw + fs * 2.2, bx = cx - bw / 2, by = Math.max(2, minY - fs * 1.7);
      ctx.fillStyle = 'rgba(10,14,40,.82)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, fs * 1.5, fs * .4); else ctx.rect(bx, by, bw, fs * 1.5); ctx.fill();
      ctx.fillStyle = col; ctx.fillRect(bx + fs * 0.25, by + fs * 0.2, fs * 1.1, fs * 1.1);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 ' + fs + 'px "Frank Ruhl Libre", serif'; ctx.direction = 'rtl'; ctx.fillText(dq ? '⛔' : LET[c.answer], bx + fs * 0.8, by + fs * 0.78);
      ctx.font = '700 ' + fs + 'px Rubik, sans-serif'; ctx.direction = A.HEB.test(label) ? 'rtl' : 'ltr';
      ctx.fillText(label, bx + fs * 1.5 + tw / 2, by + fs * 0.78);
      ctx.direction = 'ltr';
    });
  }

  A.views.scan = {
    render: function (el) {
      var busy = false, liveFirst = !A.inClaude() && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext !== false;
      el.innerHTML =
        '<div class="scanbar"><div class="spread"><div id="sstate"></div><div class="rowx" id="sctl"></div></div></div>' +
        (liveFirst
          ? '<div class="rowx" style="margin:4px 0 14px"><button class="btn gold big" id="liveBtn" style="flex:1">Start live scan</button><button class="btn ghost" id="snap">Take a photo</button></div>'
          : '<div class="rowx" style="margin:4px 0 14px"><button class="btn gold big" id="snap" style="flex:1">Scan the room</button><button class="btn ghost" id="liveBtn">Live camera</button></div>') +
        '<input type="file" id="file" accept="image/*" capture="environment" hidden>' +
        '<div class="shot" id="shot"><div class="camtip"><b style="font-size:20px">' + (liveFirst ? 'Point at the class' : 'Snap the class') + '</b><span>' + (liveFirst ? 'Start the live scan and sweep slowly across the room. Each card turns into a name and a letter as soon as it’s read.' : 'Stand where you can see every card. Hold the phone steady. You can snap as many times as you like.') + '</span></div></div>' +
        '<p id="sres" class="muted" style="margin:10px 0" aria-live="polite"></p>' +
        '<div class="panel" style="margin-top:6px"><div class="spread"><h3 style="margin:0" id="whoTitle">Who has answered</h3><select id="mine" style="width:auto;min-width:160px" aria-label="My class"></select></div><div id="who" style="margin-top:10px"></div></div>';
      var fileIn = $('#file', el);
      $('#snap', el).onclick = function () { if (live) stopLive(); fileIn.value = ''; fileIn.click(); };
      fileIn.onchange = function () { var f = fileIn.files && fileIn.files[0]; if (f) processFile(f); };
      $('#liveBtn', el).onclick = function () { live ? stopLive() : startLive(); };
      $('#mine', el).onchange = function (e) { setMyClass(e.target.value); drawWho(); };

      async function processFile(file) {
        if (busy) return; busy = true;
        var res = $('#sres', el); res.textContent = 'Reading cards…';
        try {
          var bmp; try { bmp = await createImageBitmap(file); } catch (e) { bmp = await loadImg(file); }
          var W0 = bmp.width, H0 = bmp.height, sc = Math.min(1, 4096 / Math.max(W0, H0)), W = Math.round(W0 * sc), H = Math.round(H0 * sc);
          var work = document.createElement('canvas'); work.width = W; work.height = H;
          var wctx = work.getContext('2d', { willReadFrequently: true }); wctx.drawImage(bmp, 0, 0, W, H);
          var data = wctx.getImageData(0, 0, W, H); work.width = work.height = 1;
          var t0 = performance.now(), cards = await detect(data.data.buffer, W, H);
          lastShot = { bmp: bmp, W: W, H: H, cards: cards };
          showShot();
          var r = record(cards), look = rosterLookup(), known = cards.filter(function (c) { return look(c.card); }).length;
          res.innerHTML = '<b>' + cards.length + ' card' + (cards.length === 1 ? '' : 's') + ' found</b>' + (known < cards.length ? ' · ' + (cards.length - known) + ' not in this game' : '') +
            (roundOpen() ? (r.fresh ? ' · <b style="color:var(--ok)">' + r.fresh + ' new</b>' : '') + (r.changed ? ' · ' + r.changed + ' changed' : '') : ' · practice only, no round is open') +
            ' <span class="small">(' + Math.round(performance.now() - t0) + ' ms)</span>';
          if (!cards.length) res.innerHTML += '<br><span class="small">No cards found. Move closer, hold steady, and make sure the cards face you.</span>';
        } catch (e) { console.error(e); res.textContent = 'Couldn’t read that photo. Try again.'; }
        busy = false;
      }
      function showShot() {
        if (!lastShot) return;
        var box = $('#shot', el); box.innerHTML = '';
        var cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), cw = box.clientWidth || 360;
        var dw = Math.round(Math.min(lastShot.W, cw * dpr)), dh = Math.round(dw * lastShot.H / lastShot.W);
        cv.width = dw; cv.height = dh; box.appendChild(cv);
        var ctx = cv.getContext('2d'); ctx.drawImage(lastShot.bmp, 0, 0, dw, dh);
        drawOverlay(ctx, lastShot.cards, dw / lastShot.W, dh / lastShot.H, rosterLookup(), Math.max(2, dw / 400));
      }

      async function startLive() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { A.note('Live camera isn’t available here — use Scan the room.', 4000); return; }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        } catch (e) { A.note('This page isn’t allowed to use the live camera here. Use Scan the room — it takes a photo instead.', 5000); return; }
        live = true; $('#liveBtn', el).textContent = 'Stop live scan';
        var box = $('#shot', el); box.innerHTML = '<video playsinline muted autoplay></video><canvas class="ov"></canvas><div class="livebadge" id="lbadge"></div>';
        var v = box.querySelector('video'), ov = box.querySelector('canvas'); v.srcObject = stream;
        var work = document.createElement('canvas'), wctx = work.getContext('2d', { willReadFrequently: true }), seenCards = {};
        var running = false;
        (function loop() {
          if (!live) return;
          if (!running && v.videoWidth) {
            running = true;
            var W = v.videoWidth, H = v.videoHeight; work.width = W; work.height = H; wctx.drawImage(v, 0, 0, W, H);
            var d = wctx.getImageData(0, 0, W, H);
            detect(d.data.buffer, W, H).then(function (cards) {
              ov.width = ov.clientWidth * (window.devicePixelRatio || 1); ov.height = ov.clientHeight * (window.devicePixelRatio || 1);
              var octx = ov.getContext('2d'); octx.clearRect(0, 0, ov.width, ov.height);
              drawOverlay(octx, cards, ov.width / W, ov.height / H, rosterLookup(), Math.max(2, ov.width / 400));
              cards.forEach(function (c) { seenCards[c.card] = 1; });
              var r = record(cards);
              if (r.fresh && navigator.vibrate) { try { navigator.vibrate(25); } catch (e) { } }
              $('#sres', el).textContent = Object.keys(seenCards).length + ' cards seen' + (roundOpen() ? '' : ' · practice only, no round is open');
              badge();
            }).catch(function () { }).finally(function () { running = false; });
          }
          requestAnimationFrame(loop);
        })();
      }
      function badge() {
        var b = $('#lbadge', el); if (!b) return;
        var G0 = A.G.game;
        if (!G0 || G0.status !== 'live' || G0.phase !== 'open') { b.textContent = G0 && G0.status === 'live' ? A.phaseName(G0.phase) : 'Practice'; return; }
        var merged = A.merged(), roster = G0.roster || {}, mine = myClass(), got = 0, tot = 0;
        Object.keys(roster).forEach(function (card) { if (mine && roster[card][1] !== mine) return; tot++; if (merged[card]) got++; });
        b.textContent = got + ' / ' + tot + ' answered';
      }
      function stopLive() {
        live = false; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null;
        var b = $('#liveBtn', el); if (b) b.textContent = liveFirst ? 'Start live scan' : 'Live camera';
        var box = $('#shot', el); if (box) { if (lastShot) showShot(); else box.innerHTML = '<div class="camtip"><b>Live camera stopped</b></div>'; }
      }
      A.views.scan._stop = stopLive;

      function drawState() {
        var G0 = A.G.game, st = $('#sstate', el), ctl = $('#sctl', el); if (!st) return;
        if (!G0 || G0.status !== 'live') { st.innerHTML = '<span class="pill wait">No game running</span> <span class="small muted">Scans are for testing cards</span>'; ctl.innerHTML = A.owner ? '<a class="btn sm" href="#play">Start a game</a>' : ''; }
        else {
          var Q = G0.questions[G0.q] || {};
          st.innerHTML = '<span class="pill ' + (G0.phase === 'open' ? 'open' : 'wait') + '">' + (G0.phase === 'open' ? 'Scanning open' : A.phaseName(G0.phase)) + '</span> <b>' + (G0.phase === 'lobby' ? 'Get ready' : 'Q' + (G0.q + 1) + '/' + G0.questions.length) + '</b>' +
            (G0.phase !== 'lobby' ? ' <span class="small muted" dir="auto">' + esc((Q.text || '').slice(0, 60)) + '</span>' : '');
          if (A.can('host')) {
            var act = A.nextAction(G0);
            ctl.innerHTML = (act ? '<button class="btn sm ' + act[2] + '" id="sact">' + act[0] + '</button>' : '') + (G0.phase === 'open' ? '<button class="btn sm ghost" id="srev">Finish & reveal</button>' : '');
            if ($('#sact', el)) $('#sact', el).onclick = function () { A.run(this, act[1]); };
            if ($('#srev', el)) $('#srev', el).onclick = function () { A.run(this, A.Host.reveal); };
          } else ctl.innerHTML = '';
        }
        if (!liveFirst) $('#snap', el).textContent = roundOpen() ? 'Scan the room' : 'Test scan';
      }
      function drawWho() {
        var G0 = A.G.game, sel = $('#mine', el), box = $('#who', el); if (!sel) return;
        var classes = G0 && G0.status === 'live' ? G0.classes : A.S.classes.map(function (c) { return { id: c.id, name: c.name, n: (c.students || []).length }; });
        var mine = myClass();
        sel.innerHTML = '<option value="">All classes</option>' + classes.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === mine ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
        if (!G0 || G0.status !== 'live' || G0.phase === 'lobby') { box.innerHTML = '<p class="small muted">When a question is open, you’ll see here who still needs to hold up a card.</p>'; $('#whoTitle', el).textContent = 'Who has answered'; return; }
        var merged = A.merged(), roster = G0.roster || {}, got = [], miss = [], out = [];
        Object.keys(roster).sort(function (a, b) { return a - b; }).forEach(function (card) { var r = roster[card]; if (mine && r[1] !== mine) return; if (A.outStud && A.outStud(G0, card, G0.q)) { out.push(r[0]); return; } (merged[card] ? got : miss).push(r[0]); });
        $('#whoTitle', el).textContent = got.length + ' of ' + (got.length + miss.length) + ' answered';
        box.innerHTML = (miss.length ? '<p class="small muted" style="margin:0 0 6px">Still missing</p><div class="names">' + miss.map(function (n) { return '<span class="miss" dir="auto">' + esc(n) + '</span>'; }).join('') + '</div>' : '<p><b>Everyone' + (mine ? ' in this class' : '') + ' answered. Yasher koach!</b></p>') +
          (got.length ? '<p class="small muted" style="margin:12px 0 6px">Answered</p><div class="names">' + got.map(function (n) { return '<span class="got" dir="auto">' + esc(n) + '</span>'; }).join('') + '</div>' : '') +
          (out.length ? '<p class="small muted" style="margin:12px 0 6px">⛔ Disqualified — scanning them won’t count</p><div class="names">' + out.map(function (n) { return '<span class="dqn" dir="auto">' + esc(n) + '</span>'; }).join('') + '</div>' : '');
      }
      drawState(); drawWho(); if (lastShot) showShot();
      subs.push(A.on('game', function () { if (A.cur === 'scan') { drawState(); drawWho(); } }));
      subs.push(A.on('scans', function () { if (A.cur === 'scan') { drawWho(); badge(); } }));
      subs.push(A.on('classes', function () { if (A.cur === 'scan') drawWho(); }));
      getWorker();
    },
    leave: function () { subs.forEach(function (u) { u(); }); subs = []; if (A.views.scan._stop) A.views.scan._stop(); }
  };
})();
