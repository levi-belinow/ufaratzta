/* The music bank: songs every school can pick from, besides its own uploads.
   The site admin decides what's in it (song files the site may share, or YouTube / Spotify / SoundCloud links).
   Kept at the top level of the database: musicbank/{id} and, for files, musicbankbits/{id}_{i} (~900 KB pieces). */
(function () {
  'use strict';
  var A = window.App, CHUNK = 900000, MAX = 15 * 1024 * 1024;
  var items = null, unsub = null, rdbx = null;

  function rdb() { if (!rdbx && A.cloud && window.Cloud && Cloud.db) rdbx = Cloud.db(null); return rdbx; }
  function emit() { try { dispatchEvent(new CustomEvent('gc-bank')); } catch (e) { } }
  function watch() {
    if (unsub || !rdb()) return;
    unsub = rdb().collection('musicbank').onSnapshot(function (s) {
      items = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return (a.added || 0) - (b.added || 0); });
      emit();
    }, function (e) { console.warn('music bank', e); items = items || []; emit(); });
  }
  function duration(file) {
    return new Promise(function (res) {
      var u = URL.createObjectURL(file), a = new Audio(); a.preload = 'metadata';
      a.onloadedmetadata = function () { var d = a.duration; URL.revokeObjectURL(u); res(isFinite(d) ? Math.round(d * 10) / 10 : 0); };
      a.onerror = function () { URL.revokeObjectURL(u); res(0); };
      a.src = u;
    });
  }
  var cache = {};
  window.MusicBank = {
    available: function () { return !!rdb(); },
    list: function () { watch(); return items; },            // null while it loads
    canEdit: function () { return !!A.siteAdmin; },
    addFile: async function (file, onP) {
      if (!/^audio\//.test(file.type || '') && !/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(file.name || '')) throw new Error('“' + file.name + '” isn’t a song file.');
      if (file.size > MAX) throw new Error('“' + file.name + '” is bigger than ' + (MAX / 1048576) + ' MB.');
      var B = Cloud.M.fs.Bytes, id = 'b' + A.newId(), u8 = new Uint8Array(await file.arrayBuffer()), n = Math.max(1, Math.ceil(u8.length / CHUNK));
      for (var i = 0; i < n; i++) { await rdb().doc('musicbankbits/' + id + '_' + i).set({ t: id, i: i, b: B.fromUint8Array(u8.slice(i * CHUNK, (i + 1) * CHUNK)) }); if (onP) onP((i + 1) / n); }
      var name = String(file.name || 'Song').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 120);
      await rdb().doc('musicbank/' + id).set({ kind: 'file', name: name, type: file.type || 'audio/mpeg', size: file.size, duration: await duration(file), parts: n, added: Date.now() });
      return id;
    },
    addLink: async function (url) {
      var L = window.Stream && Stream.parse(url); if (!L) throw new Error('That isn’t a YouTube, Spotify or SoundCloud song link.');
      if ((items || []).some(function (t) { return t.link === L.id; })) throw new Error('That song is already in the music bank.');
      var t = await Stream.title(L.id).catch(function () { return ''; }), id = 'b' + A.newId();
      await rdb().doc('musicbank/' + id).set({ kind: 'link', link: L.id, name: (t || Stream.name(L.id) + ' song').slice(0, 120), added: Date.now() });
      return id;
    },
    rename: function (id, name) { return rdb().doc('musicbank/' + id).update({ name: String(name || '').slice(0, 120) }); },
    remove: async function (id) {
      var it = (items || []).find(function (t) { return t.id === id; });
      await rdb().doc('musicbank/' + id).delete();
      var n = (it && it.parts) || 0, ds = []; for (var i = 0; i < n; i++) ds.push(rdb().doc('musicbankbits/' + id + '_' + i).delete().catch(function () { }));
      await Promise.all(ds);
    },
    // a bank song as a Blob (for playing it)
    blob: function (id) {
      if (cache[id]) return cache[id];
      cache[id] = (async function () {
        if (!rdb()) throw new Error('missing');
        var m = await rdb().doc('musicbank/' + id).get(); if (!m.exists) throw new Error('That song was taken out of the music bank.');
        var meta = m.data(), gets = [];
        for (var i = 0; i < (meta.parts || 1); i++) gets.push(rdb().doc('musicbankbits/' + id + '_' + i).get());
        var parts = (await Promise.all(gets)).map(function (s) { var d = s.exists ? s.data() : null; if (!d || !d.b) throw new Error('A piece of “' + meta.name + '” is missing'); return d.b.toUint8Array(); });
        return new Blob(parts, { type: meta.type || 'audio/mpeg' });
      })();
      cache[id].catch(function () { delete cache[id]; });
      return cache[id];
    }
  };
})();
