/* Music for the game.
   Songs you add are kept on this device AND saved to the school's database, so every computer and phone
   you sign in on gets them. Your choices (which song plays when, and which part of it) are saved to the
   school too. Volume and Music on/off belong to each device, because each one has its own speakers.
   Each part of the game ("slot") plays its own song, and only the part you choose (start → end).
   Slots: opening (when the site opens / waiting screen), lobby, question, reveal, board (leaderboard), end (winners). */
(function () {
  'use strict';
  var KEY = 'gc-music', DBN = 'gishmacard-music', ST = 'tracks';
  var CHUNK = 900000, MAXUP = 15 * 1024 * 1024;   // songs are stored in pieces under Firestore's 1 MB limit
  var SLOTS = [
    ['welcome', 'Opening', 'When the site opens, and on the waiting screen'],
    ['lobby', 'Before the game', 'While classes get their cards ready'],
    ['question', 'During questions', 'While students answer'],
    ['reveal', 'Answer shown', 'When the right answer and points appear'],
    ['board', 'Leaderboard', 'While the standings show'],
    ['end', 'Winners', 'The final podium']
  ];
  // iPhones: play even when the ring/silent switch is on silent
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }

  /* ---------- settings: this device + the school ---------- */
  var sdb = null, canWrite = false, songsOK = false, shared = null, sharedReady = true;
  function slotOf(c, name) { if (c.slots && Object.prototype.hasOwnProperty.call(c.slots, name)) return c.slots[name]; return window.Tunes ? Tunes.defaults[name] || null : null; }
  // a part can take turns between up to 5 tracks: the 1st time track 1, the 2nd time track 2 … then back to track 1
  function turnsOf(sl) { if (!sl || !sl.id || sl.id === 'keep') return sl ? [sl] : []; return [sl].concat((sl.rot || []).filter(function (r) { return r && r.id && r.id !== 'keep'; }).map(function (r) { return { id: r.id, start: r.start || 0, end: r.end || 0 }; })); }
  function pickTurn(sl, n) { var all = turnsOf(sl); if (all.length < 2) return sl; return all[((n || 0) % all.length + all.length) % all.length]; }
  function slotIds(sl) { return turnsOf(sl).map(function (x) { return x.id; }).filter(function (id) { return id && id !== 'keep'; }); }
  function local() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function cfg() {
    var c = Object.assign({ on: true, vol: 0.7, autoplay: true, slots: {} }, local());
    if (shared) { c.slots = shared.slots || {}; if (shared.autoplay != null) c.autoplay = shared.autoplay; c.links = shared.links || []; c.bank = shared.bank || []; }
    c.slots = c.slots || {}; c.links = c.links || []; c.bank = c.bank || [];
    return c;
  }
  function saveLocal(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { } }
  function saveCfg(c) {
    if (!c.links) c.links = cfg().links;   // songs from YouTube, Spotify and SoundCloud stay unless they're removed
    if (!c.bank) c.bank = cfg().bank;      // and so do songs picked from the music bank
    saveLocal(c); applyVol();
    if (sdb && canWrite) {
      shared = { slots: c.slots || {}, autoplay: c.autoplay !== false, links: c.links || [], bank: c.bank || [] };
      return sdb.doc('config/music').set({ slots: shared.slots, autoplay: shared.autoplay, links: shared.links, bank: shared.bank, updated: Date.now() });
    }
    return Promise.resolve();
  }

  /* ---------- songs kept on this device ---------- */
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
  var localCache = null;   // [{id, name, duration, peaks, added, size, cloud}]
  function locals() {
    if (localCache) return Promise.resolve(localCache);
    return tx('readonly', function (s) { return s.getAll(); }).catch(function () { return []; }).then(function (all) {
      localCache = (all || []).map(function (t) { return { id: t.id, name: t.name, duration: t.duration, peaks: t.peaks, added: t.added, size: t.size || (t.blob && t.blob.size) || 0, type: t.type, cloud: !!t.cloud }; });
      return localCache;
    });
  }
  function getLocalBlob(id) { return tx('readonly', function (s) { return s.get(id); }).then(function (t) { return t && t.blob; }); }
  function markCloud(id) { return tx('readwrite', function (s) { var r = s.get(id); r.onsuccess = function () { if (r.result) { r.result.cloud = true; s.put(r.result); } }; }).then(function () { localCache = null; }); }

  /* ---------- songs saved to the school ---------- */
  var remote = {}, remoteReady = false, up = {}, dls = {};
  function changed() { try { dispatchEvent(new CustomEvent('gc-music-list')); } catch (e) { } }
  function progress(id) { try { dispatchEvent(new CustomEvent('gc-music-progress', { detail: { id: id } })); } catch (e) { } }

  function upload(t, blob) {
    if (!sdb || !songsOK || !canWrite || !window.Cloud || !Cloud.M) return Promise.resolve(false);
    if (blob.size > MAXUP) { up[t.id] = { big: true }; progress(t.id); return Promise.resolve(false); }
    if (up[t.id] && up[t.id].p != null) return up[t.id].promise;
    var B = Cloud.M.fs.Bytes, st = up[t.id] = { p: 0 };
    st.promise = blob.arrayBuffer().then(async function (ab) {
      var u8 = new Uint8Array(ab), n = Math.max(1, Math.ceil(u8.length / CHUNK));
      for (var i = 0; i < n; i++) {
        await sdb.doc('musicbits/' + t.id + '_' + i).set({ t: t.id, i: i, b: B.fromUint8Array(u8.slice(i * CHUNK, (i + 1) * CHUNK)) });
        st.p = (i + 1) / n; progress(t.id);
      }
      // the song's card last, so other devices only ever see complete songs
      await sdb.doc('music/' + t.id).set({ name: t.name, type: t.type || blob.type || '', size: blob.size, duration: t.duration, peaks: t.peaks || [], added: t.added || Date.now(), parts: n });
      await markCloud(t.id);
      delete up[t.id]; changed(); return true;
    }).catch(function (e) { console.warn('music upload', e); up[t.id] = { err: true }; progress(t.id); return false; });
    return st.promise;
  }
  function download(id) {
    if (dls[id]) return dls[id];
    var m = remote[id]; if (!m || !sdb) return Promise.reject(new Error('missing'));
    var gets = []; for (var i = 0; i < (m.parts || 1); i++) gets.push(sdb.doc('musicbits/' + id + '_' + i).get());
    dls[id] = Promise.all(gets).then(function (snaps) {
      var parts = snaps.map(function (s) { var d = s.exists ? s.data() : null; if (!d || !d.b) throw new Error('A piece of “' + m.name + '” is missing'); return d.b.toUint8Array(); });
      var blob = new Blob(parts, { type: m.type || 'audio/mpeg' });
      var t = { id: id, name: m.name, type: m.type, size: m.size, duration: m.duration, peaks: m.peaks, blob: blob, added: m.added, cloud: true };
      return tx('readwrite', function (s) { s.put(t); }).catch(function () { }).then(function () { localCache = null; changed(); return blob; });
    });
    dls[id].catch(function () { delete dls[id]; });
    return dls[id];
  }
  function isBank(id) { return /^mb:/.test(id || ''); }
  var bankBlobs = {};
  function getBlob(id) {
    if (isBank(id)) {   // a song from the shared music bank: fetched once per visit
      if (!bankBlobs[id]) { bankBlobs[id] = window.MusicBank ? MusicBank.blob(id.slice(3)) : Promise.reject(new Error('missing')); bankBlobs[id].catch(function () { delete bankBlobs[id]; }); }
      return bankBlobs[id];
    }
    return getLocalBlob(id).catch(function () { return null; }).then(function (b) { if (b) return b; if (remote[id]) return download(id); return null; });
  }

  /* all the songs: GishmaCard's built-in tunes, then yours */
  var peakCache = {};
  function builtins() { return window.Tunes ? Tunes.list.map(function (t) { return Object.assign({ peaks: peakCache[t.id] || null }, t); }) : []; }
  function list() {
    return locals().then(function (ls) {
      var seen = {}, out = ls.map(function (t) {
        seen[t.id] = 1;
        var where = t.cloud || remote[t.id] ? 'school' : (up[t.id] && up[t.id].big) || t.size > MAXUP ? 'big' : sdb && songsOK && canWrite ? 'saving' : 'device';
        return Object.assign({}, t, { where: where });
      });
      Object.keys(remote).forEach(function (id) { if (!seen[id]) { var m = remote[id]; out.push({ id: id, name: m.name, duration: m.duration, peaks: m.peaks, added: m.added, size: m.size, where: 'school', notHere: true }); } });
      cfg().links.forEach(function (l) { out.push({ id: l.id, name: l.name, added: l.added, link: true, src: window.Stream ? Stream.kindOf(l.id) : '', where: 'link' }); });
      cfg().bank.forEach(function (t) { out.push({ id: t.id, name: t.name, added: t.added, duration: t.duration, where: 'bank', bank: true }); });
      out.sort(function (a, b) { return (a.added || 0) - (b.added || 0); });
      return builtins().concat(out);
    });
  }

  /* ---------- audio engine ---------- */
  var AC = null, master = null, cur = null, bufs = {}, unlocked = false, wanted = null, wantedN = 0, prev = null, chan = null, TAB = Math.random().toString(36).slice(2), prio = 1, onceFor = null;
  function ctx() {
    if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); master = AC.createGain(); master.connect(AC.destination); applyVol(); }
    return AC;
  }
  function applyVol(c) { c = c || cfg(); if (master) master.gain.setTargetAtTime(c.on ? c.vol : 0, AC.currentTime, 0.08); if (window.Stream) Stream.setVol(c.on ? c.vol : 0); }
  function buffer(id) {
    if (bufs[id]) return bufs[id];
    if (/^bi:/.test(id)) { bufs[id] = Tunes.render(id, ctx().sampleRate); bufs[id].catch(function () { delete bufs[id]; }); return bufs[id]; }
    bufs[id] = getBlob(id).then(function (b) { if (!b) throw new Error('missing'); return b.arrayBuffer(); }).then(function (ab) { return new Promise(function (res, rej) { ctx().decodeAudioData(ab, res, rej); }); });
    bufs[id].catch(function () { delete bufs[id]; });
    return bufs[id];
  }
  function fadeOut(node, sec) {
    if (!node) return;
    if (node.stream) { if (window.Stream) Stream.stop(sec); return; }
    try { var t = AC.currentTime; node.g.gain.cancelScheduledValues(t); node.g.gain.setValueAtTime(node.g.gain.value, t); node.g.gain.linearRampToValueAtTime(0, t + sec); node.src.stop(t + sec + 0.05); } catch (e) { }
  }
  function isLink(id) { return !!(window.Stream && Stream.isStream(id)); }
  function play(sl, loop) {
    if (isLink(sl.id)) {   // a song from YouTube, Spotify or SoundCloud: its own player plays it
      var lk = sl.id + '|' + (sl.start || 0);
      if (cur && cur.key === lk && cur.stream && loop && cur.loop) return Promise.resolve();
      var me = { key: lk, stream: true, loop: loop, name: sl.name || '' }, was = cur; cur = me;
      if (was && !was.stream) fadeOut(was, 0.9);
      if (chan) try { chan.postMessage({ tab: TAB, prio: prio }); } catch (er) { }
      ui();
      return Stream.play(sl.id, { start: +sl.start || 0, loop: loop, name: sl.name || '', onEnd: function () { if (cur === me) { cur = null; ui(); } } }).catch(function () { if (cur === me) { cur = null; ui(); } });
    }
    var c = ctx(); if (!c) return Promise.resolve();
    var key = sl.id + '|' + (sl.start || 0) + '|' + (sl.end || 0);
    if (cur && cur.key === key && loop && cur.loop) return Promise.resolve();
    var my = { key: key }; var old = cur; cur = my;
    return buffer(sl.id).then(function (b) {
      if (cur !== my) return;
      fadeOut(old, 0.9);
      var s = Math.max(0, Math.min(b.duration - 0.5, +sl.start || 0)), e = +sl.end > s + 0.5 ? Math.min(b.duration, +sl.end) : b.duration;
      var src = c.createBufferSource(), g = c.createGain(); src.buffer = b; src.connect(g); g.connect(master);
      if (loop) { src.loop = true; src.loopStart = s; src.loopEnd = e; }
      g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + 0.6);
      if (!loop) { g.gain.setValueAtTime(1, c.currentTime + Math.max(0.7, e - s - 1.2)); g.gain.linearRampToValueAtTime(0, c.currentTime + e - s); }
      src.start(0, s, loop ? undefined : e - s);
      my.src = src; my.g = g; my.t0 = c.currentTime; my.s = s; my.e = e; my.loop = loop; my.name = sl.name || '';
      if (chan) try { chan.postMessage({ tab: TAB, prio: prio }); } catch (er) { }
      src.onended = function () { if (cur === my) { cur = null; ui(); } };
      ui();
    }).catch(function (e) { console.warn('music', e); if (cur === my) cur = null; ui(); });
  }
  function stop(sec) { var o = cur; cur = null; fadeOut(o, sec == null ? 0.9 : sec); ui(); }
  function position() { if (cur && cur.stream) { var sp = window.Stream && Stream.position(); return sp ? { key: cur.key, at: sp.at } : null; } if (!cur || !cur.src || !AC) return null; var t = AC.currentTime - cur.t0, len = cur.e - cur.s; return { key: cur.key, at: cur.s + (cur.loop ? t % len : Math.min(t, len)) }; }

  function scene(name, p, n) {
    prio = p || 1;
    wanted = name; if (arguments.length > 2) wantedN = n;
    var c = cfg();
    if (!name) { prev = null; tapHint(false); return stop(); }
    var sl = pickTurn(slotOf(c, name), wantedN);
    if (!unlocked) { tapHint(!!(c.on && sl && sl.id && sl.id !== 'keep')); tryAuto(); return; }   // browsers need one tap or click first
    if (!sharedReady) return;   // wait for the school's choices
    if (sl && sl.once && name === prev) return;   // a play-once tune doesn't start again while we stay on the same part
    if (!sl || !sl.id) { prev = name; return stop(); }
    if (sl.id === 'keep') { prev = name; return; }
    prev = name;
    var once = onceFor === name; onceFor = null;
    list().then(function (ls) { var t = ls.find(function (x) { return x.id === sl.id; }); if (!t) return stop(); if (wanted === name) play(Object.assign({ name: t.name }, sl), !(once || sl.once || t.loop === false)); });
  }
  function becameUnlocked() { if (unlocked) return; unlocked = true; tapHint(false); if (wanted) scene(wanted, prio, wantedN); setTimeout(warm, 1500); }
  // get the chosen tunes ready ahead of time (they're composed on this device), one after another
  var warming = null;
  function warm() {
    if (!unlocked || warming) return;
    var c = cfg(), ids = [].concat.apply([], SLOTS.map(function (S) { return slotIds(slotOf(c, S[0])); })).filter(function (id, i, a) { return /^bi:/.test(id) && a.indexOf(id) === i; });
    warming = ids.reduce(function (p, id) { return p.then(function () { return buffer(id).catch(function () { }); }).then(function () { return new Promise(function (r) { setTimeout(r, 120); }); }); }, Promise.resolve()).then(function () { warming = null; });
  }
  // this device, another tab: Music settings changed there (when not connected to the school's database)
  addEventListener('storage', function (e) {
    if (e.key !== KEY || sdb) return;
    if (wanted) { prev = null; if (unlocked) scene(wanted, prio, wantedN); }
    warm(); emitStyle();
  });
  function tryAuto() {   // some browsers let a site play sound right away (for example, a site you use a lot); try it
    var c = ctx(); if (!c) return;
    if (c.state === 'running') return becameUnlocked();
    try { c.resume().then(function () { if (c.state === 'running') becameUnlocked(); }); } catch (e) { }
  }
  function unlock() {
    if (unlocked) return; var c = ctx(); if (!c) return;
    c.resume().then(becameUnlocked);
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { addEventListener(ev, unlock, { capture: true, passive: true }); });
  // only one tab plays: a tab that starts music quiets the others (the projector tab wins)
  try { chan = new BroadcastChannel('gc-music'); chan.onmessage = function (e) { if (e.data && e.data.tab !== TAB && cur && e.data.prio >= prio) stop(0.6); }; } catch (e) { }

  /* "Tap for music": shown while the browser is holding the sound back */
  function tapHint(show) {
    var el = document.getElementById('mtap');
    if (!show) { if (el) { el.classList.add('out'); setTimeout(function () { el.remove(); }, 300); } return; }
    if (el || !document.body || document.body.dataset.view === 'screen') return;   // the projector has its own "click anywhere" hint
    el = document.createElement('button'); el.type = 'button'; el.id = 'mtap'; el.className = 'mtap';
    el.innerHTML = '<span aria-hidden="true">🔊</span> Tap to turn on the music';
    el.onclick = function () { unlock(); };
    document.body.appendChild(el);
  }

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
  function emitStyle() { try { dispatchEvent(new CustomEvent('gc-music-style')); } catch (e) { } }

  /* ---------- adding and removing songs ---------- */
  function peaksOf(b, n) {
    var d = b.getChannelData(0), step = Math.floor(d.length / n) || 1, out = [];
    for (var i = 0; i < n; i++) { var m = 0; for (var j = i * step, e = Math.min(d.length, j + step); j < e; j += 16) { var v = Math.abs(d[j]); if (v > m) m = v; } out.push(Math.round(m * 1000) / 1000); }
    var mx = Math.max.apply(null, out) || 1; return out.map(function (v) { return Math.round(v / mx * 1000) / 1000; });
  }
  function addFile(f) {
    var c = ctx(); if (!c) return Promise.reject(new Error('This browser can’t play music.'));
    return f.arrayBuffer().then(function (ab) { return new Promise(function (res, rej) { c.decodeAudioData(ab.slice(0), res, function () { rej(new Error('Couldn’t read ' + f.name + ' — try an MP3 file.')); }); }); })
      .then(function (b) {
        var t = { id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: f.name.replace(/\.[^.]+$/, ''), type: f.type, size: f.size, duration: b.duration, peaks: peaksOf(b, 360), blob: f, added: Date.now(), cloud: false };
        bufs[t.id] = Promise.resolve(b);
        return tx('readwrite', function (s) { s.put(t); }).then(function () { localCache = null; upload(t, f); changed(); return t; });
      });
  }
  // a song from YouTube, Spotify or SoundCloud, by its link
  function addLink(url, name) {
    var L = window.Stream && Stream.parse(url); if (!L) return Promise.reject(new Error('That isn’t a YouTube, Spotify or SoundCloud song link.'));
    var c = cfg(); if (c.links.some(function (l) { return l.id === L.id; })) return Promise.resolve({ id: L.id, dup: true });
    return (name ? Promise.resolve(name) : Stream.title(L.id)).then(function (t) {
      var item = { id: L.id, name: (t || (Stream.name(L.id) + ' song')).slice(0, 120), added: Date.now() };
      var c2 = cfg(); c2.links = c2.links.concat([item]);
      return saveCfg(c2).then(function () { changed(); return item; });
    });
  }
  function remove(id) {
    var c = cfg(), touched = false;
    if (isLink(id) || isBank(id)) {
      c.links = c.links.filter(function (l) { return l.id !== id; }); c.bank = c.bank.filter(function (l) { return l.id !== id; });
      Object.keys(c.slots).forEach(function (k) { var sl = c.slots[k]; if (!sl) return; if (sl.rot) sl.rot = sl.rot.filter(function (r) { return r && r.id !== id; }); if (sl.id === id) { var nx = (sl.rot || [])[0]; if (nx) c.slots[k] = Object.assign({}, nx, { rot: sl.rot.slice(1) }); else delete c.slots[k]; } });
      if (cur && cur.key.indexOf(id + '|') === 0) stop(0.3);
      return saveCfg(c).then(changed);
    }
    Object.keys(c.slots).forEach(function (k) {
      var sl = c.slots[k]; if (!sl) return;
      if (sl.rot && sl.rot.some(function (r) { return r && r.id === id; })) { sl.rot = sl.rot.filter(function (r) { return r && r.id !== id; }); touched = true; }
      if (sl.id === id) { var nx = (sl.rot || [])[0]; if (nx) c.slots[k] = Object.assign({}, nx, { rot: sl.rot.slice(1) }); else delete c.slots[k]; touched = true; }
    });
    if (touched) saveCfg(c);
    if (cur && cur.key.indexOf(id + '|') === 0) stop(0.3);
    delete bufs[id]; localCache = null;
    var m = remote[id], jobs = [tx('readwrite', function (s) { s.delete(id); }).catch(function () { })];
    if (sdb && canWrite && (m || songsOK)) {
      delete remote[id];
      jobs.push(sdb.doc('music/' + id).delete().catch(function () { }).then(function () {
        var n = (m && m.parts) || 20, ds = []; for (var i = 0; i < n; i++) ds.push(sdb.doc('musicbits/' + id + '_' + i).delete().catch(function () { }));
        return Promise.all(ds);
      }));
    }
    return Promise.all(jobs).then(changed);
  }

  /* ---------- connecting to the school's database ---------- */
  function attach(dbx, owner, songs) {
    if (sdb || !dbx) return;
    sdb = dbx; canWrite = !!owner; songsOK = !!songs; sharedReady = false;
    sdb.doc('config/music').onSnapshot(function (s) {
      var first = !sharedReady, before = wanted ? JSON.stringify(slotOf(cfg(), wanted)) : '';
      shared = s.exists ? (s.data() || {}) : null;
      if (wanted && before !== JSON.stringify(slotOf(cfg(), wanted))) prev = null;
      warm();
      sharedReady = true;
      // first time on the school: bring up the choices made on this device before
      if (!shared && canWrite && first) { var l = local(); if (l.slots && Object.keys(l.slots).length) saveCfg(Object.assign(cfg(), { slots: l.slots, autoplay: l.autoplay !== false })); }
      if (unlocked && wanted) scene(wanted, prio, wantedN);
      prefetch(); changed(); emitStyle();
    }, function (e) { console.warn('music settings', e); sharedReady = true; if (unlocked && wanted) scene(wanted, prio, wantedN); });
    if (!songsOK) return;
    sdb.collection('music').onSnapshot(function (snap) {
      var next = {}; snap.docs.forEach(function (d) { next[d.id] = d.data(); });
      var gone = Object.keys(remote).filter(function (id) { return !next[id]; });
      remote = next; remoteReady = true;
      locals().then(function (ls) {
        var jobs = [];
        ls.forEach(function (t) {
          // deleted on another device
          if (t.cloud && !remote[t.id] && !(snap.metadata && snap.metadata.fromCache)) { delete bufs[t.id]; jobs.push(tx('readwrite', function (s) { s.delete(t.id); }).catch(function () { })); }
          // songs added on this device before songs were shared: save them to the school now
          else if (!t.cloud && !remote[t.id] && canWrite && t.size <= MAXUP && !up[t.id]) getLocalBlob(t.id).then(function (b) { if (b) upload(t, b); });
          else if (!t.cloud && remote[t.id]) markCloud(t.id);
        });
        if (gone.length || jobs.length) localCache = null;
        return Promise.all(jobs);
      }).then(function () { localCache = null; prefetch(); changed(); });
    }, function (e) { console.warn('music songs', e); });
  }
  // get the songs the game uses onto this device ahead of time, so they start without a wait
  function prefetch() {
    if (!remoteReady || !sharedReady) return;
    var c = cfg();
    locals().then(function (ls) {
      var have = {}; ls.forEach(function (t) { have[t.id] = 1; });
      Object.keys(c.slots).forEach(function (k) { slotIds(c.slots[k]).forEach(function (id) { if (remote[id] && !have[id]) download(id).catch(function () { }); }); });
    });
  }

  var openedThisLoad = false;
  window.Music = {
    SLOTS: SLOTS, MAXMB: MAXUP / 1048576, cfg: cfg, saveCfg: saveCfg, list: list, addFile: addFile, addLink: addLink, isLink: isLink, remove: remove, scene: scene, attach: attach,
    // a song from the music bank joins this school's list (links become ordinary song links)
    useBank: function (it) {
      if (it.kind === 'link') return addLink(Stream.link(it.link), it.name);
      var id = 'mb:' + it.id, c = cfg(); if (c.bank.some(function (t) { return t.id === id; })) return Promise.resolve({ id: id, dup: true });
      var item = { id: id, name: it.name, added: Date.now(), duration: it.duration || 0 }; c.bank = c.bank.concat([item]);
      return saveCfg(c).then(function () { changed(); return item; });
    },
    hasBank: function (it) { var c = cfg(); return it.kind === 'link' ? c.links.some(function (l) { return l.id === it.link; }) : c.bank.some(function (t) { return t.id === 'mb:' + it.id; }); },
    preview: function (id, start, end, name) { unlocked = true; tapHint(false); ctx() && AC.resume(); wanted = null; return play({ id: id, start: start, end: end, name: name }, false); },
    stop: function () { wanted = null; stop(0.3); }, position: position, playing: function () { return !!cur; },
    toggle: function () { var c = cfg(); c.on = !c.on; saveLocal(c); applyVol(); if (!c.on) tapHint(false); return c.on; },
    has: function () { var c = cfg(); return SLOTS.some(function (S) { var sl = slotOf(c, S[0]); return sl && sl.id && sl.id !== 'keep'; }); },
    slot: function (name) { return slotOf(cfg(), name); }, turns: turnsOf, MAXTURNS: 5,
    slotIn: slotOf,
    // the style the whole game is in (Classic, Chassidish, Arcade, Royal orchestra, Calm), or null for your own mix
    style: function () { return window.Tunes ? Tunes.styleOf(cfg().slots) : 'classic'; },
    setStyle: function (id) {
      var c = cfg(); c.slots = id === 'classic' ? {} : ((window.Tunes && Tunes.styleSlots(id)) || {});
      var p = saveCfg(c); emitStyle();
      if (unlocked && wanted) { prev = null; scene(wanted, prio, wantedN); }   // whatever is playing now switches to the new style
      setTimeout(warm, 400);
      return p;
    },
    // try a volume or on/off without saving it (the music window's Save makes it stick)
    tryVol: function (c) { applyVol(c); }, resetVol: function () { applyVol(); },
    status: function (id) { return up[id] || null; },
    shared: function () { return !!(sdb && songsOK); }, canSave: function () { return !sdb || canWrite; },
    peaks: function (id) { if (isLink(id)) return Promise.reject(new Error('link')); if (peakCache[id]) return Promise.resolve(peakCache[id]); return buffer(id).then(function (b) { peakCache[id] = peaksOf(b, 360); return peakCache[id]; }); },
    // the opening music: every time the site is opened on the home page, for the person running the game (not on teachers' scanners)
    opening: function (ok) {
      if (!ok || openedThisLoad) return;
      var c = cfg(); if (c.autoplay === false || document.body.dataset.view === 'screen') return;
      if (!/^#?(home|welcome)?$/.test(location.hash)) return;
      openedThisLoad = true; onceFor = 'welcome'; scene('welcome', 1);
    },
    unlocked: function () { return unlocked; }, refresh: ui
  };

})();
