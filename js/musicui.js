/* The music setup window: add songs, choose a song for each part of the game, and drag to pick which part of the song plays. */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc;
  function mmss(t) { t = Math.max(0, t || 0); var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }

  /* waveform with a draggable start and end */
  function segEditor(box, tr, sl, onChange) {
    box.innerHTML = '<div class="wave"><canvas></canvas><span class="hd s" aria-hidden="true"></span><span class="hd e" aria-hidden="true"></span></div>' +
      '<div class="spread small"><span><b class="st"></b> → <b class="en"></b> <span class="muted">· plays this part, over and over</span></span><span class="rowx"><button type="button" class="btn sm ghost pv">▶ Listen</button><button type="button" class="btn sm ghost full">Whole song</button></span></div>';
    var cv = box.querySelector('canvas'), wave = box.querySelector('.wave'), D = tr.duration, drag = null, raf = null;
    var s = Math.min(+sl.start || 0, D), e = +sl.end > s ? Math.min(+sl.end, D) : D;
    function draw() {
      var w = wave.clientWidth || 500, h = 64, dpr = window.devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px';
      var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      var p = tr.peaks || [], bw = w / p.length, x0 = s / D * w, x1 = e / D * w, cs = getComputedStyle(document.documentElement);
      c.fillStyle = (cs.getPropertyValue('--b2') || '#2563EB').trim(); c.globalAlpha = 0.12; c.fillRect(x0, 0, x1 - x0, h); c.globalAlpha = 1;
      p.forEach(function (v, i) { var x = i * bw, on = x >= x0 && x <= x1, bh = Math.max(2, v * (h - 8)); c.fillStyle = on ? (cs.getPropertyValue('--b1') || '#4338CA').trim() : '#c5c9d8'; c.fillRect(x, (h - bh) / 2, Math.max(1, bw - 0.6), bh); });
      var pos = Music.position(); if (pos && pos.key.indexOf(tr.id + '|') === 0) { c.fillStyle = '#E11D48'; c.fillRect(pos.at / D * w - 1, 0, 2, h); }
      box.querySelector('.hd.s').style.insetInlineStart = (x0 / w * 100) + '%'; box.querySelector('.hd.e').style.insetInlineStart = (x1 / w * 100) + '%';
      box.querySelector('.st').textContent = mmss(s); box.querySelector('.en').textContent = mmss(e);
    }
    function tAt(ev) { var r = wave.getBoundingClientRect(); return Math.max(0, Math.min(D, (ev.clientX - r.left) / r.width * D)); }
    wave.addEventListener('pointerdown', function (ev) {
      var t = tAt(ev), r = wave.getBoundingClientRect(), px = function (x) { return x / D * r.width; };
      drag = Math.abs(px(t) - px(s)) < Math.abs(px(t) - px(e)) ? 's' : 'e'; wave.setPointerCapture(ev.pointerId); move(ev);
    });
    function move(ev) { if (!drag) return; var t = tAt(ev); if (drag === 's') s = Math.min(t, e - 1); else e = Math.max(t, s + 1); draw(); }
    wave.addEventListener('pointermove', move);
    wave.addEventListener('pointerup', function () { if (!drag) return; drag = null; onChange(s, e >= D - 0.05 ? 0 : e); });
    box.querySelector('.full').onclick = function () { s = 0; e = D; draw(); onChange(0, 0); };
    var pv = box.querySelector('.pv');
    pv.onclick = function () {
      if (pv.dataset.on) { Music.stop(); return; }
      Music.preview(tr.id, s, e, tr.name).then(function () { pv.dataset.on = '1'; pv.textContent = '■ Stop'; (function loop() { draw(); var p = Music.position(); if (p && p.key.indexOf(tr.id + '|') === 0) raf = requestAnimationFrame(loop); else { pv.dataset.on = ''; pv.textContent = '▶ Listen'; draw(); } })(); });
    };
    draw(); new ResizeObserver(draw).observe(wave);
    return function () { cancelAnimationFrame(raf); };
  }

  A.musicDialog = function () {
    A.modal('<div class="spread"><h2 style="margin:0">🎵 Music</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">Music is saved on <b>this computer</b> — set it up on the computer connected to the projector. Pick a song for each part of the game, and drag on the waveform to choose which part of the song plays.</p>' +
      '<div class="spread" style="gap:12px;flex-wrap:wrap"><div class="seg" id="mon"><button data-v="1">Music on</button><button data-v="0">Music off</button></div>' +
      '<label class="rowx" style="margin:0;color:var(--ink);font-weight:700">Volume <input type="range" id="mvol" min="0" max="1" step="0.05" style="width:160px;min-height:0"></label>' +
      '<label class="chk" style="margin:0"><input type="checkbox" id="mauto"><span>Start the opening music when the site opens</span></label></div>' +
      '<div id="mdrop"></div><p class="small muted" id="mmsg" style="margin:6px 0 0"></p>' +
      '<h3 style="margin-top:16px">Songs</h3><div class="list" id="mlist"></div>' +
      '<h3 style="margin-top:18px">What plays when</h3><div class="stack" id="mslots"></div>' +
      '<div class="rowx end" style="margin-top:14px"><button class="btn ghost" id="mreset">Reset to built-in music</button><button class="btn" data-close>Done</button></div>', function (box) {
      box.classList.add('wide');
      var c = Music.cfg(), cleanups = [];
      $$('#mon button', box).forEach(function (b) { b.classList.toggle('on', (b.dataset.v === '1') === c.on); b.onclick = function () { c = Music.cfg(); c.on = b.dataset.v === '1'; Music.saveCfg(c); $$('#mon button', box).forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
      $('#mvol', box).value = c.vol; $('#mvol', box).oninput = function (e) { c = Music.cfg(); c.vol = +e.target.value; Music.saveCfg(c); };
      $('#mauto', box).checked = c.autoplay !== false; $('#mauto', box).onchange = function (e) { c = Music.cfg(); c.autoplay = e.target.checked; Music.saveCfg(c); };
      A.dropZone($('#mdrop', box), { multiple: true, accept: 'audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac', title: 'Drop songs here', hint: 'MP3, M4A, WAV or OGG — as many as you like', onFiles: async function (fs) {
        var msg = $('#mmsg', box), n = 0;
        for (var i = 0; i < fs.length; i++) { msg.textContent = 'Adding ' + fs[i].name + '…'; try { await Music.addFile(fs[i]); n++; } catch (e) { A.note(e.message || 'Couldn’t add that file'); } }
        msg.textContent = n ? n + ' song' + (n > 1 ? 's' : '') + ' added. Now choose where each one plays below.' : ''; draw();
      } });
      function draw() {
        cleanups.forEach(function (f) { f(); }); cleanups = [];
        Music.list().then(function (ls) {
          c = Music.cfg();
          $('#mlist', box).innerHTML = ls.map(function (t) { return '<div class="item"><span class="mic' + (t.builtin ? ' bi' : '') + '" aria-hidden="true">' + (t.builtin ? '★' : '♫') + '</span><b class="grow" dir="auto">' + esc(t.name) + (t.builtin ? ' <span class="pill" style="font-size:11px">built-in</span>' : '') + '</b><span class="small muted">' + mmss(t.duration) + '</span><button class="btn sm ghost" data-pl="' + t.id + '">▶</button>' + (t.builtin ? '<span style="width:32px"></span>' : '<button class="x" data-del="' + t.id + '" aria-label="Delete song">✕</button>') + '</div>'; }).join('') + (ls.some(function (t) { return !t.builtin; }) ? '' : '<p class="small muted" style="margin:6px 0 0">Drop your own songs above to use them instead.</p>');
          $$('[data-pl]', box).forEach(function (b) { b.onclick = function () { if (Music.playing()) { Music.stop(); b.textContent = '▶'; return; } var t = ls.find(function (x) { return x.id === b.dataset.pl; }); Music.preview(t.id, 0, 0, t.name); b.textContent = '■'; }; });
          $$('[data-del]', box).forEach(function (b) { b.onclick = function () { var t = ls.find(function (x) { return x.id === b.dataset.del; }); A.confirm('Delete “' + t.name + '” from this computer?', 'Delete', function () { Music.remove(t.id).then(draw); }); }; });
          var sb = $('#mslots', box); sb.innerHTML = '';
          Music.SLOTS.forEach(function (S) {
            var sl = Music.slot(S[0]) || {}, row = document.createElement('div'); row.className = 'mslot';
            row.innerHTML = '<div class="spread" style="gap:10px;flex-wrap:wrap"><div><b>' + S[1] + '</b><div class="small muted">' + S[2] + '</div></div><select style="width:auto;min-width:220px;max-width:100%">' +
              '<option value="">— Silence —</option>' + (S[0] !== 'welcome' ? '<option value="keep"' + (sl.id === 'keep' ? ' selected' : '') + '>Keep the music that’s playing</option>' : '') +
              ls.map(function (t) { return '<option value="' + t.id + '"' + (sl.id === t.id ? ' selected' : '') + '>' + (t.builtin ? '★ ' : '♫ ') + esc(t.name) + '</option>'; }).join('') + '</select></div><div class="seg-ed"></div>';
            row.querySelector('select').onchange = function (e) { c = Music.cfg(); var v = e.target.value, tt = ls.find(function (x) { return x.id === v; }); c.slots[S[0]] = v ? { id: v, start: 0, end: 0, once: !!(tt && tt.loop === false) } : null; Music.saveCfg(c); draw(); };
            sb.appendChild(row);
            var tr = ls.find(function (t) { return t.id === sl.id; });
            if (tr && !tr.peaks) { var ed = row.querySelector('.seg-ed'); ed.innerHTML = '<p class="small muted">Loading…</p>'; Music.peaks(tr.id).then(function (pk) { tr.peaks = pk; cleanups.push(segEditor(ed, tr, sl, function (s1, e1) { c = Music.cfg(); c.slots[S[0]] = { id: tr.id, start: Math.round(s1 * 10) / 10, end: Math.round(e1 * 10) / 10, once: !!sl.once }; Music.saveCfg(c); })); }); }
            else if (tr) cleanups.push(segEditor(row.querySelector('.seg-ed'), tr, sl, function (s, e) { c = Music.cfg(); c.slots[S[0]] = { id: tr.id, start: Math.round(s * 10) / 10, end: Math.round(e * 10) / 10 }; Music.saveCfg(c); }));
          });
        });
      }
      $('#mreset', box).onclick = function () { c = Music.cfg(); c.slots = {}; Music.saveCfg(c); A.note('Back to GishmaCard’s built-in music'); draw(); };
      draw();
    });
  };
  A.musicPanel = function () {
    var n = Music.SLOTS.filter(function (S) { var sl = Music.slot(S[0]); return sl && sl.id && sl.id !== 'keep'; }).length;
    return '<div class="panel"><div class="eyebrow">Fun</div><h3>🎵 Music</h3><p class="small muted">Drop in songs and choose what plays before the game, during questions, on the leaderboard and for the winners — even just the part of a song you like. Saved on this computer.</p>' +
      '<div class="rowx"><button class="btn" id="musicBtn">Choose the music</button><span class="small muted">' + (n ? n + ' parts of the game have music — GishmaCard’s own tunes unless you pick yours' : 'Music is off for every part') + '</span></div></div>';
  };
})();
