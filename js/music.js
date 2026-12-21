/* Music for the game. Tracks are saved on this computer (IndexedDB) — set them up on the computer that runs the projector.
   Each part of the game ("slot") can play its own track, and only the part of the song you choose (start → end), looping.
   Slots: opening (when the site opens / waiting screen), lobby, question, reveal, board (leaderboard), end (winners). */
(function () {
  'use strict';
  var KEY = 'gc-music', DBN = 'gishmacard-music', ST = 'tracks';
  var SLOTS = [
    ['welcome', 'Opening', 'When the site opens, and on the waiting screen'],
    ['lobby', 'Before the game', 'While classes get their cards ready'],
    ['question', 'During questions', 'While students answer'],
    ['reveal', 'Answer shown', 'When the right answer and points appear'],
    ['board', 'Leaderboard', 'While the standings show'],
    ['end', 'Winners', 'The final podium']
  ];
  // the song for a part of the game: what you chose, or GishmaCard's built-in music
  function slotOf(c, name) { if (c.slots && Object.prototype.hasOwnProperty.call(c.slots, name)) return c.slots[name]; return window.Tunes ? Tunes.defaults[name] || null : null; }
  function cfg() { try { return Object.assign({ on: true, vol: 0.7, autoplay: true, slots: {} }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { on: true, vol: 0.7, autoplay: true, slots: {} }; } }
  function saveCfg(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { } }

  /* ---------- storage ---------- */
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('This browser can’t save music.'));
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(ST, { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return dbP;
  }
  function tx(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(ST, mode), s = t.objectStore(ST), out = fn(s); t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; t.onerror = function () { rej(t.error); }; }); }); }
  var listCache = null;
  function builtins() { return window.Tunes ? Tunes.list.map(function (t) { return Object.assign({ peaks: peakCache[t.id] || null }, t); }) : []; }
  var peakCache = {};
  function list() {
    if (listCache) return Promise.resolve(builtins().concat(listCache));
    return tx('readonly', function (s) { return s.getAll(); }).catch(function () { return []; }).then(function (all) { listCache = (all || []).map(function (t) { return { id: t.id, name: t.name, duration: t.duration, peaks: t.peaks, added: t.added }; }).sort(function (a, b) { return a.added - b.added; }); return builtins().concat(listCache); });
  }
  function getBlob(id) { return tx('readonly', function (s) { return s.get(id); }).then(function (t) { return t && t.blob; }); }

  /* ---------- audio engine ---------- */
  var AC = null, master = null, cur = null, bufs = {}, unlocked = false, wanted = null, prev = null, chan = null, TAB = Math.random().toString(36).slice(2), prio = 1;
  function ctx() {
    if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); master = AC.createGain(); master.connect(AC.destination); applyVol(); }
    return AC;
  }
  function applyVol() { if (master) { var c = cfg(); master.gain.setTargetAtTime(c.on ? c.vol : 0, AC.currentTime, 0.08); } }
  function buffer(id) {
    if (bufs[id]) return bufs[id];
    if (/^bi:/.test(id)) { bufs[id] = Tunes.render(id, ctx().sampleRate); bufs[id].catch(function () { delete bufs[id]; }); return bufs[id]; }
    bufs[id] = getBlob(id).then(function (b) { if (!b) throw new Error('missing'); return b.arrayBuffer(); }).then(function (ab) { return new Promise(function (res, rej) { ctx().decodeAudioData(ab, res, rej); }); });
    bufs[id].catch(function () { delete bufs[id]; });
    return bufs[id];
  }
  function fadeOut(node, sec) {
    if (!node) return;
    try { var t = AC.currentTime; node.g.gain.cancelScheduledValues(t); node.g.gain.setValueAtTime(node.g.gain.value, t); node.g.gain.linearRampToValueAtTime(0, t + sec); node.src.stop(t + sec + 0.05); } catch (e) { }
  }
  function play(sl, loop) {
    var c = ctx(); if (!c) return Promise.resolve();
    var key = sl.id + '|' + (sl.start || 0) + '|' + (sl.end || 0);
    if (cur && cur.key === key && loop) return Promise.resolve();
    var my = { key: key }; var old = cur; cur = my;
    return buffer(sl.id).then(function (b) {
      if (cur !== my) return;
      fadeOut(old, 0.9);
      var s = Math.max(0, Math.min(b.duration - 0.5, +sl.start || 0)), e = +sl.end > s + 0.5 ? Math.min(b.duration, +sl.end) : b.duration;
      var src = c.createBufferSource(), g = c.createGain(); src.buffer = b; src.connect(g); g.connect(master);
      if (loop) { src.loop = true; src.loopStart = s; src.loopEnd = e; }
      g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + 1.0);
      src.start(0, s, loop ? undefined : e - s);
      my.src = src; my.g = g; my.t0 = c.currentTime; my.s = s; my.e = e; my.loop = loop; my.name = sl.name || '';
      if (chan) try { chan.postMessage({ tab: TAB, prio: prio }); } catch (er) { }
      src.onended = function () { if (cur === my) { cur = null; ui(); } };
      ui();
    }).catch(function (e) { console.warn('music', e); if (cur === my) cur = null; });
  }
  function stop(sec) { var o = cur; cur = null; fadeOut(o, sec == null ? 0.9 : sec); ui(); }
  // where the current track is, for the editor's playhead
  function position() { if (!cur || !cur.src || !AC) return null; var t = AC.currentTime - cur.t0, len = cur.e - cur.s; return { key: cur.key, at: cur.s + (cur.loop ? t % len : Math.min(t, len)) }; }

  function scene(name, p) {
    prio = p || 1;
    wanted = name;
    if (!unlocked) return;   // starts on the first click or key press (browsers ask for that)
    var c = cfg();
    if (!name) { prev = null; return stop(); }
    var sl = slotOf(c, name);
    if (sl && sl.once && name === prev) return;   // a play-once tune doesn't start again while we stay on the same part
    if (!sl || !sl.id) { prev = name; return stop(); }
    if (sl.id === 'keep') { prev = name; return; }
    prev = name;
    list().then(function (ls) { var t = ls.find(function (x) { return x.id === sl.id; }); if (!t) return stop(); if (wanted === name) play(Object.assign({ name: t.name }, sl), !(sl.once || t.loop === false)); });
  }
  function unlock() {
    if (unlocked) return; var c = ctx(); if (!c) return;
    c.resume().then(function () { unlocked = true; if (wanted) scene(wanted, prio); });
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { addEventListener(ev, unlock, { capture: true, passive: true }); });
  // only one tab plays: a tab that starts music quiets the others (the projector tab wins)
  try { chan = new BroadcastChannel('gc-music'); chan.onmessage = function (e) { if (e.data && e.data.tab !== TAB && cur && e.data.prio >= prio) stop(0.6); }; } catch (e) { }

  /* ---------- the little player that shows outside the projector screen ---------- */
  function ui() {
    var el = document.getElementById('mplayer'), onScreen = document.body.dataset.view === 'screen';
    if (!cur || onScreen) { if (el) el.remove(); emit(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'mplayer'; el.className = 'mplayer'; document.body.appendChild(el); }
    el.innerHTML = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><span class="nm" dir="auto"></span><button type="button" data-m="mute" aria-label="Mute">' + (cfg().on ? '🔊' : '🔇') + '</button><button type="button" data-m="stop" aria-label="Stop music">✕</button>';
    el.querySelector('.nm').textContent = cur.name || 'Music';
    el.onclick = function (e) { var b = e.target.closest('[data-m]'); if (!b) return; if (b.dataset.m === 'stop') { wanted = null; stop(); } else { Music.toggle(); ui(); } };
    emit();
  }
  function emit() { try { dispatchEvent(new CustomEvent('gc-music')); } catch (e) { } }

  /* ---------- adding tracks ---------- */
  function peaksOf(b, n) {
    var d = b.getChannelData(0), step = Math.floor(d.length / n) || 1, out = [];
    for (var i = 0; i < n; i++) { var m = 0; for (var j = i * step, e = Math.min(d.length, j + step); j < e; j += 16) { var v = Math.abs(d[j]); if (v > m) m = v; } out.push(Math.round(m * 1000) / 1000); }
    var mx = Math.max.apply(null, out) || 1; return out.map(function (v) { return Math.round(v / mx * 1000) / 1000; });
  }
  function addFile(f) {
    var c = ctx(); if (!c) return Promise.reject(new Error('This browser can’t play music.'));
    return f.arrayBuffer().then(function (ab) { return new Promise(function (res, rej) { c.decodeAudioData(ab.slice(0), res, function () { rej(new Error('Couldn’t read ' + f.name + ' — try an MP3 file.')); }); }); })
      .then(function (b) {
        var t = { id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: f.name.replace(/\.[^.]+$/, ''), type: f.type, size: f.size, duration: b.duration, peaks: peaksOf(b, 360), blob: f, added: Date.now() };
        bufs[t.id] = Promise.resolve(b);
        return tx('readwrite', function (s) { s.put(t); }).then(function () { listCache = null; return t; });
      });
  }
  function remove(id) {
    var c = cfg(); Object.keys(c.slots).forEach(function (k) { if (c.slots[k] && c.slots[k].id === id) delete c.slots[k]; }); saveCfg(c);
    if (cur && cur.key.indexOf(id + '|') === 0) stop(0.3);
    delete bufs[id]; listCache = null;
    return tx('readwrite', function (s) { s.delete(id); });
  }

  window.Music = {
    SLOTS: SLOTS, cfg: cfg, saveCfg: function (c) { saveCfg(c); applyVol(); }, list: list, addFile: addFile, remove: remove, scene: scene,
    preview: function (id, start, end, name) { unlocked = true; ctx() && AC.resume(); wanted = null; return play({ id: id, start: start, end: end, name: name }, false); },
    stop: function () { wanted = null; stop(0.3); }, position: position, playing: function () { return !!cur; },
    toggle: function () { var c = cfg(); c.on = !c.on; saveCfg(c); applyVol(); return c.on; },
    has: function () { var c = cfg(); return SLOTS.some(function (S) { var sl = slotOf(c, S[0]); return sl && sl.id && sl.id !== 'keep'; }); },
    slot: function (name) { return slotOf(cfg(), name); },
    // the waveform of a built-in tune, for the editor
    peaks: function (id) { if (peakCache[id]) return Promise.resolve(peakCache[id]); return buffer(id).then(function (b) { peakCache[id] = peaksOf(b, 360); return peakCache[id]; }); },
    // the welcome jingle: once per visit, only for the person running the game (not on teachers' scanners)
    opening: function (ok) { if (!ok) return; try { if (sessionStorage.getItem('gc-opened')) return; sessionStorage.setItem('gc-opened', '1'); } catch (e) { return; } var c = cfg(); if (c.autoplay === false || document.body.dataset.view === 'screen') return; scene('welcome', 1); },
    unlocked: function () { return unlocked; }, refresh: ui
  };

})();
