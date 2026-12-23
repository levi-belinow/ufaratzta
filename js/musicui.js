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
    if (t.where === 'bank') return '<span class="ok">🎶 From the music bank</span>';
    var st = Music.status(t.id);
    if (t.where === 'school') return '<span class="ok">✓ Saved for all your devices</span>';
    if (st && st.err) return '<span class="warn">Couldn’t save it to the school (check the internet) — it’s on this device only for now</span>';
    if (t.where === 'big' || (st && st.big)) return '<span class="warn">On this device only — songs bigger than ' + Music.MAXMB + ' MB can’t be shared</span>';
    if (t.where === 'saving') return 'Saving for all your devices… ' + Math.round(((st && st.p) || 0) * 100) + '%';
    return 'On this device';
  }

  A.musicDialog = function () {
    var shared = Music.shared();
    var draft = clone(Music.cfg()); delete draft.links; delete draft.bank;   // song links and music-bank picks are saved right away, apart from Save
    var saved = JSON.stringify(draft), cleanups = [], box = null, closeNow = null, lastSig = '';
    function dirty() { return JSON.stringify(draft) !== saved; }
    function finish() {
      cleanups.forEach(function (f) { f(); }); cleanups = [];
      removeEventListener('gc-music-list', onList); removeEventListener('gc-music-progress', onProg); removeEventListener('gc-bank', drawBank);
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
      '<h3 style="margin-top:18px">🎨 Music style for the whole game</h3><p class="small muted" style="margin:-4px 0 10px">Each style has its own tune for every part of the game. Tap ▶ to listen.</p><div class="dstyles" id="mstyles"></div>' +
      '<h3 style="margin-top:18px">Your own songs</h3>' +
      '<div id="mdrop"></div><p class="small muted" id="mmsg" style="margin:6px 0 0"></p>' +
      (window.Stream ? '<div class="mlink"><b>▶ Or a song from YouTube, Spotify or SoundCloud</b><span class="small muted">Find the song, press Share → Copy link, and paste it here. It plays through that service’s own player.</span>' +
        '<div class="mlrow"><input id="mlurl" type="url" inputmode="url" autocomplete="off" placeholder="Paste a YouTube, YouTube Music, Spotify or SoundCloud link"><button type="button" class="btn" id="mladd">Add</button></div>' +
        '<div class="mlopen"><span class="small muted">Find a song:</span><a class="chip yt" href="https://music.youtube.com" target="_blank" rel="noopener">YouTube Music ↗</a><a class="chip yt" href="https://www.youtube.com" target="_blank" rel="noopener">YouTube ↗</a><a class="chip sp" href="https://open.spotify.com" target="_blank" rel="noopener">Spotify ↗</a><a class="chip sc" href="https://soundcloud.com" target="_blank" rel="noopener">SoundCloud ↗</a></div>' +
        '<p class="small muted" id="mlmsg" style="margin:0"></p></div>' : '') +
      '<div class="list" id="mlist" style="margin-top:8px"></div>' +
      (window.MusicBank && MusicBank.available() ? '<h3 style="margin-top:18px">🎶 Music bank <span class="small muted" style="font-weight:600">— songs every school can use</span></h3><div id="mbank" class="mbank"><p class="small muted">Loading…</p></div>' : '') +
      '<h3 style="margin-top:18px">What plays when <span class="small muted" style="font-weight:600">— mix and match</span></h3><div class="stack" id="mslots"></div>' +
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
      if ($('#mladd', box)) {
        var addLink = function () {
          var inp = $('#mlurl', box), m = $('#mlmsg', box), v = inp.value.trim(); if (!v) { inp.focus(); return; }
          if (!Stream.parse(v)) { m.textContent = 'That isn’t a song link from YouTube, Spotify or SoundCloud. Copy it from the song’s Share button.'; return; }
          m.textContent = 'Adding…';
          Music.addLink(v).then(function (t) { inp.value = ''; m.textContent = t.dup ? 'That song is already in your list.' : 'Added “' + t.name + '”. Now choose where it plays below, and press Save.'; draw(true, true); }, function (e) { m.textContent = (e && e.message) || 'Couldn’t add that link.'; });
        };
        $('#mladd', box).onclick = addLink; $('#mlurl', box).onkeydown = function (ev) { if (ev.key === 'Enter') addLink(); };
      }
      addEventListener('gc-music-list', onList); addEventListener('gc-music-progress', onProg);
      if ($('#mbank', box)) { addEventListener('gc-bank', drawBank); drawBank(); }
      footer(); draw();
    }, guard);

    /* the music bank: every school can pick from it; the site admin fills it */
    var bankMsg = '';
    function drawBank() {
      var el = box && $('#mbank', box); if (!el) return;
      var L = MusicBank.list(), adm = MusicBank.canEdit();
      if (!L) { el.innerHTML = '<p class="small muted">Loading…</p>'; return; }
      el.innerHTML = (L.length ? '<div class="list">' + L.map(function (it) {
        var lk = it.kind === 'link', src = lk && window.Stream ? Stream.kindOf(it.link) : '', have = Music.hasBank(it);
        return '<div class="item"><span class="mic' + (lk ? ' lk ' + src : '') + '" aria-hidden="true">' + (lk ? (src === 'yt' ? '▶' : src === 'sp' ? '●' : '☁') : '🎶') + '</span><div class="grow"><b dir="auto">' + esc(it.name) + '</b><div class="small muted">' + (lk ? 'From ' + Stream.name(it.link) : it.duration ? mmss(it.duration) : 'Song') + '</div></div>' +
          '<button class="btn sm ghost" data-bpl="' + esc(it.id) + '" aria-label="Listen">▶</button>' +
          (have ? '<span class="pill" style="background:rgba(16,185,129,.15);color:#047857">✓ In your songs</span>' : '<button class="btn sm" data-buse="' + esc(it.id) + '">＋ Use</button>') +
          (adm ? '<button class="x" data-bdel="' + esc(it.id) + '" aria-label="Take out of the music bank">✕</button>' : '') + '</div>';
      }).join('') + '</div>' : '<p class="small muted" style="margin:0">' + (adm ? 'The music bank is empty. Add the first songs below.' : 'No songs in the music bank yet.') + '</p>') +
        (adm ? '<div class="mbadmin"><b>Site admin: add to the music bank</b><span class="small muted">Every school will see these songs. Only add music the site may share — your own recordings, free-to-use music, or links to songs on YouTube, Spotify or SoundCloud.</span>' +
          '<div class="mlrow"><input id="mburl" type="url" placeholder="Paste a YouTube, Spotify or SoundCloud link"><button type="button" class="btn" id="mbadd">Add link</button></div>' +
          '<div class="rowx"><button type="button" class="btn ghost" id="mbfile">Upload song files</button><input type="file" id="mbfiles" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac" multiple hidden></div><p class="small muted" id="mbmsg" style="margin:0">' + esc(bankMsg) + '</p></div>' : '');
      $$('[data-bpl]', el).forEach(function (bt) {
        bt.onclick = function () {
          if (bt.dataset.on) { Music.stop(); bt.dataset.on = ''; bt.textContent = '▶'; return; }
          var it = L.find(function (x) { return x.id === bt.dataset.bpl; }); bt.textContent = '…';
          $$('[data-bpl]', el).forEach(function (x) { if (x !== bt) { x.dataset.on = ''; x.textContent = '▶'; } });
          Music.preview(it.kind === 'link' ? it.link : 'mb:' + it.id, 0, 0, it.name).then(function () { bt.dataset.on = '1'; bt.textContent = '■'; }, function () { bt.textContent = '▶'; A.note('Couldn’t play that song'); });
        };
      });
      $$('[data-buse]', el).forEach(function (bt) {
        bt.onclick = function () {
          var it = L.find(function (x) { return x.id === bt.dataset.buse; }); bt.disabled = true;
          Music.useBank(it).then(function () { A.note('“' + it.name + '” added to your songs — choose where it plays below, then press Save'); drawBank(); draw(true, true); }, function (e) { bt.disabled = false; A.note((e && e.message) || 'Couldn’t add that song'); });
        };
      });
      $$('[data-bdel]', el).forEach(function (bt) {
        bt.onclick = function () { var it = L.find(function (x) { return x.id === bt.dataset.bdel; }); A.confirm('Take “' + it.name + '” out of the music bank? Schools that picked it won’t hear it anymore.', 'Take out', function () { MusicBank.remove(it.id).catch(function (e) { A.note((e && e.message) || 'Couldn’t remove it'); }); }); };
      });
      if (adm) {
        var msg = { set textContent(t) { bankMsg = t; var m = $('#mbmsg', box); if (m) m.textContent = t; } };
        $('#mbadd', el).onclick = function () { var v = $('#mburl', el).value.trim(); if (!v) return; msg.textContent = 'Adding…'; MusicBank.addLink(v).then(function () { msg.textContent = 'Added to the music bank.'; }, function (e) { msg.textContent = (e && e.message) || 'Couldn’t add that link'; }); };
        $('#mbfile', el).onclick = function () { $('#mbfiles', el).click(); };
        $('#mbfiles', el).onchange = async function (e) {
          var fs = Array.prototype.slice.call(e.target.files || []), n = 0;
          for (var i = 0; i < fs.length; i++) { try { await MusicBank.addFile(fs[i], function (p) { msg.textContent = 'Uploading ' + fs[i].name + '… ' + Math.round(p * 100) + '%'; }); n++; } catch (er) { A.note(er.message || 'Couldn’t add that file'); } }
          msg.textContent = n ? n + ' song' + (n > 1 ? 's' : '') + ' added to the music bank.' : '';
        };
      }
    }
    function draw(fromEvent, force) {
      Music.list().then(function (ls) {
        if (!box || !box.isConnected) return;
        var sig = ls.map(function (t) { return t.id + t.where + (t.notHere ? 'r' : ''); }).join();
        if (fromEvent && !force && sig === lastSig) return;   // nothing new: don't disturb what you're editing
        lastSig = sig;
        cleanups.forEach(function (f) { f(); }); cleanups = [];
        var mine = ls.filter(function (t) { return !t.builtin; }), built = ls.filter(function (t) { return t.builtin; });
        // the style cards
        var cur = Tunes.styleOf(draft.slots || {});
        $('#mstyles', box).innerHTML = Tunes.styles.map(function (st) {
          return '<div class="dstyle' + (st.id === cur ? ' on' : '') + '"><button type="button" class="dpick" data-ds="' + st.id + '"><span class="mi" aria-hidden="true">' + st.icon + '</span><b>' + esc(st.name) + '</b><span class="small">' + esc(st.desc) + '</span>' + (st.id === cur ? '<span class="dck" aria-hidden="true">✓</span>' : '') + '</button><button type="button" class="dplay" data-dp="' + st.id + '" aria-label="Listen to ' + esc(st.name) + '">▶</button></div>';
        }).join('') + (cur ? '' : '<p class="small muted" style="grid-column:1/-1;margin:2px 0 0">🎛️ Right now it’s your own mix — pick a style to use one for everything.</p>');
        $$('[data-ds]', box).forEach(function (b) { b.onclick = function () { draft.slots = b.dataset.ds === 'classic' ? {} : Tunes.styleSlots(b.dataset.ds); touch(); draw(true, true); }; });
        $$('[data-dp]', box).forEach(function (b) { b.onclick = function () {
          if (b.dataset.on) { Music.stop(); b.dataset.on = ''; b.textContent = '▶'; return; }
          $$('[data-dp]', box).forEach(function (x) { x.dataset.on = ''; x.textContent = '▶'; });
          var st = Tunes.styles.find(function (x) { return x.id === b.dataset.dp; }), id = 'bi:' + st.ids[0], t = built.find(function (x) { return x.id === id; });
          b.textContent = '…'; Music.preview(id, 0, 0, t ? t.name : st.name).then(function () { b.dataset.on = '1'; b.textContent = '■'; });
        }; });
        $('#mlist', box).innerHTML = mine.map(function (t) {
          if (t.link) return '<div class="item"><span class="mic lk ' + t.src + '" aria-hidden="true">' + (t.src === 'yt' ? '▶' : t.src === 'sp' ? '●' : '☁') + '</span><div class="grow"><b dir="auto">' + esc(t.name) + '</b><div class="small muted">From ' + Stream.name(t.id) + ' · <a href="' + esc(Stream.link(t.id)) + '" target="_blank" rel="noopener">open ↗</a></div></div><button class="btn sm ghost" data-pl="' + t.id + '" aria-label="Listen">▶</button><button class="x" data-del="' + t.id + '" aria-label="Remove song">✕</button></div>';
          return '<div class="item"><span class="mic' + (t.builtin ? ' bi' : '') + '" aria-hidden="true">' + (t.builtin ? '★' : '♫') + '</span><div class="grow"><b dir="auto">' + esc(t.name) + '</b>' + (t.builtin ? ' <span class="pill" style="font-size:11px">built-in</span>' : '<div class="small muted mwhere" data-st="' + t.id + '">' + whereText(t) + '</div>') + '</div><span class="small muted">' + mmss(t.duration) + '</span><button class="btn sm ghost" data-pl="' + t.id + '" aria-label="Listen">▶</button>' + (t.builtin ? '<span style="width:32px"></span>' : '<button class="x" data-del="' + t.id + '" aria-label="Delete song">✕</button>') + '</div>';
        }).join('') + (mine.length ? '' : '<p class="small muted" style="margin:6px 0 0">No songs of your own yet — the styles above are built in.</p>');
        $$('[data-pl]', box).forEach(function (bt) { bt.onclick = function () { if (bt.dataset.on) { Music.stop(); bt.dataset.on = ''; bt.textContent = '▶'; return; } var t = ls.find(function (x) { return x.id === bt.dataset.pl; }); bt.textContent = '…'; Music.preview(t.id, 0, 0, t.name).then(function () { bt.dataset.on = '1'; bt.textContent = '■'; }); }; });
        $$('[data-del]', box).forEach(function (bt) { bt.onclick = function () { var t = ls.find(function (x) { return x.id === bt.dataset.del; }); A.confirm(t.link || t.bank ? 'Remove “' + t.name + '” from your songs?' + (t.bank ? ' It stays in the music bank.' : '') : 'Delete “' + t.name + '”' + (shared && t.where === 'school' ? ' from all your devices?' : ' from this device?'), t.link || t.bank ? 'Remove' : 'Delete', function () { Object.keys(draft.slots).forEach(function (k) { if (draft.slots[k] && draft.slots[k].id === t.id) delete draft.slots[k]; }); Music.remove(t.id).then(function () { saved = JSON.stringify(Object.assign(JSON.parse(saved), { slots: Music.cfg().slots })); draw(); touch(); }); }); }; });
        var sb = $('#mslots', box); sb.innerHTML = '';
        function withRot(o, rot) { if (rot && rot.length) o.rot = rot.map(function (r) { return { id: r.id }; }); return o; }
        function trackOptions(sel) {
          return Tunes.styles.map(function (st) { return '<optgroup label="' + st.icon + ' ' + esc(st.name) + '">' + built.filter(function (t) { return t.style === st.id; }).map(function (t) { return '<option value="' + t.id + '"' + (sel === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</optgroup>'; }).join('') +
            (mine.length ? '<optgroup label="♫ Your songs">' + mine.map(function (t) { return '<option value="' + t.id + '"' + (sel === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</optgroup>' : '');
        }
        // "Answer shown" can take turns between up to 5 tracks: answer 1 → track 1, answer 2 → track 2 … then back to track 1
        function revealTunes() { return Tunes.styles.map(function (st) { return st.id === 'classic' ? Tunes.defaults.reveal.id : Tunes.styleSlots(st.id).reveal.id; }); }
        function turnsBox(sl) {
          var rot = (sl.rot || []).map(function (r) { return { id: r.id }; }), max = Music.MAXTURNS || 5, rb = document.createElement('div'); rb.className = 'mrot';
          function setRot(r) { draft.slots.reveal = withRot({ id: sl.id, start: sl.start || 0, end: sl.end || 0, once: !!sl.once }, r); touch(); draw(); }
          rb.innerHTML = '<div class="mrothead"><b>🔁 Take turns between tracks</b><span class="small muted">' + (rot.length ? (rot.length + 1) + ' tracks — answer 1 plays track 1, answer 2 plays track 2 … after track ' + (rot.length + 1) + ' it starts again from track 1.' : 'Add more tracks and each answer plays the next one, then it starts again from the first.') + '</span></div>' +
            (rot.length ? '<div class="mrotrow"><span class="mrn">1</span><span class="small muted">the track chosen above</span></div>' : '') +
            rot.map(function (r, k) { return '<div class="mrotrow"><span class="mrn">' + (k + 2) + '</span><select data-rot="' + k + '">' + trackOptions(r.id) + '</select><button type="button" class="btn ghost mrx" data-rotdel="' + k + '" aria-label="Remove track ' + (k + 2) + '" title="Remove">✕</button></div>'; }).join('') +
            '<div class="rowx" style="gap:8px;flex-wrap:wrap;margin-top:8px">' + (rot.length < max - 1 ? '<button type="button" class="btn" data-rotadd="1">＋ Add another track</button>' : '') +
            '<button type="button" class="btn ghost" data-rot5="1">Use the 5 built-in answer tunes</button></div>';
          $$('[data-rot]', rb).forEach(function (se) { se.onchange = function () { rot[+se.dataset.rot] = { id: se.value }; setRot(rot); }; });
          $$('[data-rotdel]', rb).forEach(function (b) { b.onclick = function () { rot.splice(+b.dataset.rotdel, 1); setRot(rot); }; });
          var add = $('[data-rotadd]', rb); if (add) add.onclick = function () { var used = [sl.id].concat(rot.map(function (r) { return r.id; })), nx = revealTunes().find(function (id) { return used.indexOf(id) < 0; }) || revealTunes()[0]; rot.push({ id: nx }); setRot(rot); };
          $('[data-rot5]', rb).onclick = function () { var ids = revealTunes(); draft.slots.reveal = { id: ids[0], start: 0, end: 0, once: false, rot: ids.slice(1).map(function (id) { return { id: id }; }) }; touch(); draw(); };
          return rb;
        }
        Music.SLOTS.forEach(function (S) {
          var sl = Music.slotIn(draft, S[0]) || {}, row = document.createElement('div'); row.className = 'mslot';
          row.innerHTML = '<div class="spread" style="gap:10px;flex-wrap:wrap"><div><b>' + S[1] + '</b><div class="small muted">' + S[2] + '</div></div><select style="width:auto;min-width:220px;max-width:100%">' +
            '<option value="">— Silence —</option>' + (S[0] !== 'welcome' ? '<option value="keep"' + (sl.id === 'keep' ? ' selected' : '') + '>Keep the music that’s playing</option>' : '') +
            Tunes.styles.map(function (st) { return '<optgroup label="' + st.icon + ' ' + esc(st.name) + '">' + built.filter(function (t) { return t.style === st.id; }).map(function (t) { return '<option value="' + t.id + '"' + (sl.id === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</optgroup>'; }).join('') +
            (mine.length ? '<optgroup label="♫ Your songs">' + mine.map(function (t) { return '<option value="' + t.id + '"' + (sl.id === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</optgroup>' : '') + '</select></div><div class="seg-ed"></div>';
          row.querySelector('select').onchange = function (e) { var v = e.target.value, tt = ls.find(function (x) { return x.id === v; }); draft.slots[S[0]] = v ? withRot({ id: v, start: 0, end: 0, once: !!(tt && tt.loop === false) }, v === 'keep' ? null : sl.rot) : null; touch(); draw(); };
          sb.appendChild(row);
          if (S[0] === 'reveal' && sl.id && sl.id !== 'keep') row.appendChild(turnsBox(sl));
          var tr = ls.find(function (t) { return t.id === sl.id; });
          if (!tr) return;
          if (tr.link) {
            var le = row.querySelector('.seg-ed');
            le.innerHTML = '<div class="mlstart"><span class="small muted">Plays from ' + Stream.name(tr.id) + ' — ' + (S[0] === 'welcome' ? 'once when the site opens' : sl.once ? 'once' : 'over and over') + '</span><label class="small">Start at <input type="number" min="0" step="1" data-lss value="' + (+sl.start || 0) + '"> seconds</label><button type="button" class="btn sm ghost" data-lpl>▶ Listen</button></div>';
            $('[data-lss]', le).onchange = function (e) { draft.slots[S[0]] = withRot({ id: tr.id, start: Math.max(0, Math.round(+e.target.value || 0)), end: 0, once: !!sl.once }, sl.rot); sl = draft.slots[S[0]]; touch(); };
            $('[data-lpl]', le).onclick = function () { var b = this; if (b.dataset.on) { Music.stop(); b.dataset.on = ''; b.textContent = '▶ Listen'; return; } b.textContent = '…'; Music.preview(tr.id, +$('[data-lss]', le).value || 0, 0, tr.name).then(function () { b.dataset.on = '1'; b.textContent = '■ Stop'; }); };
            return;
          }
          var ed = row.querySelector('.seg-ed'), note = S[0] === 'welcome' ? 'plays once when the site opens' : sl.once ? 'plays once' : 'plays this part, over and over';
          function mount(t) { cleanups.push(segEditor(ed, t, sl, note, function (s1, e1) { draft.slots[S[0]] = withRot({ id: t.id, start: Math.round(s1 * 10) / 10, end: Math.round(e1 * 10) / 10, once: !!sl.once }, sl.rot); sl = draft.slots[S[0]]; touch(); })); }
          if (tr.peaks) mount(tr);
          else { ed.innerHTML = '<p class="small muted">Loading…</p>'; Music.peaks(tr.id).then(function (pk) { tr.peaks = pk; if (ed.isConnected) mount(tr); }); }
        });
        touch();
      });
    }
  };

  /* the five styles as a row of buttons — tap one and the whole game uses it (saved right away) */
  A.musicStyles = function (compact) {
    if (!window.Tunes || !Tunes.styles) return '';
    var cur = Music.style();
    return '<div class="mstyles' + (compact ? ' compact' : '') + '" role="group" aria-label="Music style">' + Tunes.styles.map(function (st) {
      return '<button type="button" class="mstyle' + (st.id === cur ? ' on' : '') + '" data-mstyle="' + st.id + '" aria-pressed="' + (st.id === cur) + '"><span class="mi" aria-hidden="true">' + st.icon + '</span><b>' + esc(st.name) + '</b>' + (compact ? '' : '<span class="small">' + esc(st.desc) + '</span>') + '</button>';
    }).join('') + (cur ? '' : '<span class="mstyle mix on"><span class="mi" aria-hidden="true">🎛️</span><b>Your mix</b></span>') + '</div>';
  };
  A.bindMusicStyles = function (root) {
    $$('[data-mstyle]', root).forEach(function (b) {
      b.onclick = function () {
        var st = Tunes.styles.find(function (x) { return x.id === b.dataset.mstyle; });
        $$('[data-mstyle]', root).forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
        var mix = root.querySelector('.mstyle.mix'); if (mix) mix.remove();
        Music.setStyle(st.id).then(function () { A.note(st.icon + ' ' + st.name + ' music for the whole game'); }, function () { A.note('Couldn’t save — check the internet'); });
      };
    });
  };
  A.styleName = function () { var id = window.Tunes && Music.style(), st = id && Tunes.styles.find(function (x) { return x.id === id; }); return st ? st.icon + ' ' + st.name : '🎛️ Your mix'; };

  A.musicPanel = function () {
    var n = Music.SLOTS.filter(function (S) { var sl = Music.slot(S[0]); return sl && sl.id && sl.id !== 'keep'; }).length;
    return '<div class="panel"><div class="eyebrow">Fun</div><h3>🎵 Music</h3><p class="small muted">Five styles, each with a tune for every part of the game — or drop in your own songs and choose exactly what plays when.' + (Music.shared() ? ' Saved for all your devices.' : '') + '</p>' +
      A.musicStyles(true) + '<div class="rowx" style="margin-top:10px"><button class="btn" id="musicBtn">All music settings</button><span class="small muted">' + (n ? n + ' parts of the game have music' : 'Music is off for every part') + '</span></div></div>';
  };
})();
