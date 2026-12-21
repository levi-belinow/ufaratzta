/* The music window: add songs, choose a song for each part of the game, drag to pick which part of the song plays,
   then press Save. Songs are saved as soon as you add them; your choices are saved when you press Save. */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc;
  function mmss(t) { t = Math.max(0, t || 0); var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* waveform with a draggable start and end */
  function segEditor(box, tr, sl, loopNote, onChange) {
    box.innerHTML = '<div class="wave"><canvas></canvas><span class="hd s" aria-hidden="true"></span><span class="hd e" aria-hidden="true"></span></div>' +
      '<div class="spread small"><span><b class="st"></b> → <b class="en"></b> <span class="muted">· ' + loopNote + '</span></span><span class="rowx"><button type="button" class="btn sm ghost pv">▶ Listen</button><button type="button" class="btn sm ghost full">Whole song</button></span></div>';
    var cv = box.querySelector('canvas'), wave = box.querySelector('.wave'), D = tr.duration, drag = null, raf = null;
    var s = Math.min(+sl.start || 0, D), e = +sl.end > s ? Math.min(+sl.end, D) : D;
    function draw() {
      var w = wave.clientWidth || 500, h = 64, dpr = window.devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px';
      var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      var p = tr.peaks || [], bw = w / (p.length || 1), x0 = s / D * w, x1 = e / D * w, cs = getComputedStyle(document.documentElement);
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
      pv.textContent = '… Loading';
      Music.preview(tr.id, s, e, tr.name).then(function () { pv.dataset.on = '1'; pv.textContent = '■ Stop'; (function loop() { draw(); var p = Music.position(); if (p && p.key.indexOf(tr.id + '|') === 0) raf = requestAnimationFrame(loop); else { pv.dataset.on = ''; pv.textContent = '▶ Listen'; draw(); } })(); });
    };
    draw(); var ro = new ResizeObserver(draw); ro.observe(wave);
    return function () { cancelAnimationFrame(raf); ro.disconnect(); };
  }

  function whereText(t) {
    var st = Music.status(t.id);
    if (t.where === 'school') return '<span class="ok">✓ Saved for all your devices</span>';
    if (st && st.err) return '<span class="warn">Couldn’t save it to the school (check the internet) — it’s on this device only for now</span>';
    if (t.where === 'big' || (st && st.big)) return '<span class="warn">On this device only — songs bigger than ' + Music.MAXMB + ' MB can’t be shared</span>';
    if (t.where === 'saving') return 'Saving for all your devices… ' + Math.round(((st && st.p) || 0) * 100) + '%';
    return 'On this device';
  }

  A.musicDialog = function () {
    var shared = Music.shared();
    var draft = clone(Music.cfg()), saved = JSON.stringify(draft), cleanups = [], box = null, closeNow = null, lastSig = '';
    function dirty() { return JSON.stringify(draft) !== saved; }
    function finish() {
      cleanups.forEach(function (f) { f(); }); cleanups = [];
      removeEventListener('gc-music-list', onList); removeEventListener('gc-music-progress', onProg);
      Music.stop(); Music.resetVol();
    }
    function guard() {
      if (!dirty()) { finish(); return true; }
      askSave(); return false;
    }
    function save() {
      var b = $('#msave', box); b.disabled = true; b.textContent = 'Saving…';
      Music.saveCfg(draft).then(function () {
        saved = JSON.stringify(draft); finish(); closeNow();
        A.note(shared ? 'Music saved ✓ — it will play on all your devices' : 'Music saved ✓');
      }).catch(function (e) {
        console.error(e); b.disabled = false; b.textContent = 'Save';
        A.note('Couldn’t save — check the internet and try again');
      });
    }
    function askSave() {
      var f = $('#mfoot', box);
      f.innerHTML = '<span class="grow"><b>You changed the music.</b> Save the changes?</span><button class="btn ghost" id="mdiscard">Don’t save</button><button class="btn" id="msave">Save</button>';
      f.classList.add('ask');
      $('#mdiscard', box).onclick = function () { finish(); closeNow(); };
      $('#msave', box).onclick = save;
    }
    function footer() {
      var f = $('#mfoot', box); f.classList.remove('ask');
      f.innerHTML = '<button class="btn ghost" id="mreset">Reset to built-in music</button><span class="grow small muted" id="mstate"></span><button class="btn ghost" id="mcancel">Cancel</button><button class="btn" id="msave">Save</button>';
      $('#mreset', box).onclick = function () { draft.slots = {}; touch(); draw(); A.note('Built-in music chosen — press Save to keep it'); };
      $('#mcancel', box).onclick = function () { finish(); closeNow(); };
      $('#msave', box).onclick = save;
      touch();
    }
    function touch() { var s = $('#mstate', box); if (s) s.innerHTML = dirty() ? '<span class="unsaved">● Not saved yet</span>' : ''; }
    function onList() { draw(true); }
    function onProg(e) { var el = box && box.querySelector('[data-st="' + e.detail.id + '"]'); if (!el) return; Music.list().then(function (ls) { var t = ls.find(function (x) { return x.id === e.detail.id; }); if (t) el.innerHTML = whereText(t); }); }

    A.modal('<div class="spread"><h2 style="margin:0">🎵 Music</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">' + (shared
        ? 'Songs you add are saved for your school, so every computer and phone you sign in on gets them. Pick a song for each part of the game, drag on the waveform to choose which part plays, then press <b>Save</b>. Volume and Music on/off are for this device only.'
        : 'Saved on <b>this device</b>. Pick a song for each part of the game, drag on the waveform to choose which part plays, then press <b>Save</b>.') + '</p>' +
      '<div class="spread" style="gap:12px;flex-wrap:wrap"><div class="seg" id="mon"><button data-v="1">Music on</button><button data-v="0">Music off</button></div>' +
      '<label class="rowx" style="margin:0;color:var(--ink);font-weight:700">Volume <input type="range" id="mvol" min="0" max="1" step="0.05" style="width:160px;min-height:0"></label>' +
      '<label class="chk" style="margin:0"><input type="checkbox" id="mauto"><span>Play the opening music when the site opens</span></label></div>' +
      '<div id="mdrop"></div><p class="small muted" id="mmsg" style="margin:6px 0 0"></p>' +
      '<h3 style="margin-top:16px">Songs</h3><div class="list" id="mlist"></div>' +
      '<h3 style="margin-top:18px">What plays when</h3><div class="stack" id="mslots"></div>' +
      '<div class="msavebar rowx" id="mfoot"></div>', function (b, close) {
      box = b; closeNow = close;
      box.classList.add('wide');
      $$('#mon button', box).forEach(function (bt) { bt.classList.toggle('on', (bt.dataset.v === '1') === draft.on); bt.onclick = function () { draft.on = bt.dataset.v === '1'; Music.tryVol(draft); $$('#mon button', box).forEach(function (x) { x.classList.toggle('on', x === bt); }); touch(); }; });
      $('#mvol', box).value = draft.vol; $('#mvol', box).oninput = function (e) { draft.vol = +e.target.value; Music.tryVol(draft); touch(); };
      $('#mauto', box).checked = draft.autoplay !== false; $('#mauto', box).onchange = function (e) { draft.autoplay = e.target.checked; touch(); };
      A.dropZone($('#mdrop', box), { multiple: true, accept: 'audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac', title: 'Drop songs here', hint: 'MP3, M4A, WAV or OGG — as many as you like', onFiles: async function (fs) {
        var msg = $('#mmsg', box), n = 0;
        for (var i = 0; i < fs.length; i++) { msg.textContent = 'Adding ' + fs[i].name + '…'; try { await Music.addFile(fs[i]); n++; } catch (e) { A.note(e.message || 'Couldn’t add that file'); } }
        msg.textContent = n ? n + ' song' + (n > 1 ? 's' : '') + ' added. Now choose where each one plays below, and press Save.' : ''; draw();
      } });
      addEventListener('gc-music-list', onList); addEventListener('gc-music-progress', onProg);
      footer(); draw();
    }, guard);

    function draw(fromEvent) {
      Music.list().then(function (ls) {
        if (!box || !box.isConnected) return;
        var sig = ls.map(function (t) { return t.id + t.where + (t.notHere ? 'r' : ''); }).join();
        if (fromEvent && sig === lastSig) return;   // nothing new: don't disturb what you're editing
        lastSig = sig;
        cleanups.forEach(function (f) { f(); }); cleanups = [];
        var mine = ls.filter(function (t) { return !t.builtin; });
        $('#mlist', box).innerHTML = ls.map(function (t) {
          return '<div class="item"><span class="mic' + (t.builtin ? ' bi' : '') + '" aria-hidden="true">' + (t.builtin ? '★' : '♫') + '</span><div class="grow"><b dir="auto">' + esc(t.name) + '</b>' + (t.builtin ? ' <span class="pill" style="font-size:11px">built-in</span>' : '<div class="small muted mwhere" data-st="' + t.id + '">' + whereText(t) + '</div>') + '</div><span class="small muted">' + mmss(t.duration) + '</span><button class="btn sm ghost" data-pl="' + t.id + '" aria-label="Listen">▶</button>' + (t.builtin ? '<span style="width:32px"></span>' : '<button class="x" data-del="' + t.id + '" aria-label="Delete song">✕</button>') + '</div>';
        }).join('') + (mine.length ? '' : '<p class="small muted" style="margin:6px 0 0">Drop your own songs above to use them instead.</p>');
        $$('[data-pl]', box).forEach(function (bt) { bt.onclick = function () { if (bt.dataset.on) { Music.stop(); bt.dataset.on = ''; bt.textContent = '▶'; return; } var t = ls.find(function (x) { return x.id === bt.dataset.pl; }); bt.textContent = '…'; Music.preview(t.id, 0, 0, t.name).then(function () { bt.dataset.on = '1'; bt.textContent = '■'; }); }; });
        $$('[data-del]', box).forEach(function (bt) { bt.onclick = function () { var t = ls.find(function (x) { return x.id === bt.dataset.del; }); A.confirm('Delete “' + t.name + '”' + (shared && t.where === 'school' ? ' from all your devices?' : ' from this device?'), 'Delete', function () { Object.keys(draft.slots).forEach(function (k) { if (draft.slots[k] && draft.slots[k].id === t.id) delete draft.slots[k]; }); Music.remove(t.id).then(function () { saved = JSON.stringify(Object.assign(JSON.parse(saved), { slots: Music.cfg().slots })); draw(); touch(); }); }); }; });
        var sb = $('#mslots', box); sb.innerHTML = '';
        Music.SLOTS.forEach(function (S) {
          var sl = Music.slotIn(draft, S[0]) || {}, row = document.createElement('div'); row.className = 'mslot';
          row.innerHTML = '<div class="spread" style="gap:10px;flex-wrap:wrap"><div><b>' + S[1] + '</b><div class="small muted">' + S[2] + '</div></div><select style="width:auto;min-width:220px;max-width:100%">' +
            '<option value="">— Silence —</option>' + (S[0] !== 'welcome' ? '<option value="keep"' + (sl.id === 'keep' ? ' selected' : '') + '>Keep the music that’s playing</option>' : '') +
            ls.map(function (t) { return '<option value="' + t.id + '"' + (sl.id === t.id ? ' selected' : '') + '>' + (t.builtin ? '★ ' : '♫ ') + esc(t.name) + '</option>'; }).join('') + '</select></div><div class="seg-ed"></div>';
          row.querySelector('select').onchange = function (e) { var v = e.target.value, tt = ls.find(function (x) { return x.id === v; }); draft.slots[S[0]] = v ? { id: v, start: 0, end: 0, once: !!(tt && tt.loop === false) } : null; touch(); draw(); };
          sb.appendChild(row);
          var tr = ls.find(function (t) { return t.id === sl.id; });
          if (!tr) return;
          var ed = row.querySelector('.seg-ed'), note = S[0] === 'welcome' ? 'plays once when the site opens' : sl.once ? 'plays once' : 'plays this part, over and over';
          function mount(t) { cleanups.push(segEditor(ed, t, sl, note, function (s1, e1) { draft.slots[S[0]] = { id: t.id, start: Math.round(s1 * 10) / 10, end: Math.round(e1 * 10) / 10, once: !!sl.once }; sl = draft.slots[S[0]]; touch(); })); }
          if (tr.peaks) mount(tr);
          else { ed.innerHTML = '<p class="small muted">Loading…</p>'; Music.peaks(tr.id).then(function (pk) { tr.peaks = pk; if (ed.isConnected) mount(tr); }); }
        });
        touch();
      });
    }
  };

  A.musicPanel = function () {
    var n = Music.SLOTS.filter(function (S) { var sl = Music.slot(S[0]); return sl && sl.id && sl.id !== 'keep'; }).length;
    return '<div class="panel"><div class="eyebrow">Fun</div><h3>🎵 Music</h3><p class="small muted">Drop in songs and choose what plays when the site opens, during questions, on the leaderboard and for the winners — even just the part of a song you like.' + (Music.shared() ? ' Saved for all your devices.' : '') + '</p>' +
      '<div class="rowx"><button class="btn" id="musicBtn">Choose the music</button><span class="small muted">' + (n ? n + ' parts of the game have music' : 'Music is off for every part') + '</span></div></div>';
  };
})();
