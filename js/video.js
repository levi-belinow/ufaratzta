/* Videos the kids watch before a question.
   A question's video is { yt: 'VIDEO_ID', start, end } (a YouTube link) or { file: 'vID', name, size, type } (an uploaded file).
   Uploaded files are kept on this device (IndexedDB) and, for a school in the cloud, cut into ~900 KB pieces in the
   school's database (videos/{id} + videobits/{id}_{i}) so the projector computer can fetch them. */
(function () {
  'use strict';
  var A = window.App, DBN = 'gishmacard-video', ST = 'videos', CHUNK = 900 * 1024, MAX = 60 * 1024 * 1024;
  var dbP = null, urls = {}, dls = {};

  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('This browser can’t keep videos.'));
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(ST, { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(ST, mode), s = t.objectStore(ST), out = fn(s);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; t.onerror = function () { rej(t.error); };
      });
    });
  }
  function local(id) { return tx('readonly', function (s) { return s.get(id); }).then(function (v) { return v && v.blob; }).catch(function () { return null; }); }
  function keep(id, blob, meta) { return tx('readwrite', function (s) { s.put(Object.assign({ id: id, blob: blob }, meta || {})); }).catch(function () { }); }
  function cloudOK() { return !!(A.cloud && window.Cloud && Cloud.M && Cloud.M.fs && Cloud.M.fs.Bytes && A.db); }

  /* ---------- YouTube links ---------- */
  function parseYT(raw) {
    var L = window.Stream && Stream.parse(raw);
    if (!L || !/^yt:/.test(L.id)) return null;
    return { yt: L.id.slice(3), start: L.start || 0 };
  }

  /* ---------- uploaded files ---------- */
  // save a video file; onProgress(0..1) while it uploads to the school
  async function save(file, onProgress) {
    if (!file || !/^video\//.test(file.type || '') && !/\.(mp4|m4v|webm|mov|ogv)$/i.test(file.name || '')) throw new Error('That isn’t a video file (use MP4, WebM or MOV).');
    if (file.size > MAX) throw new Error('That video is ' + Math.round(file.size / 1048576) + ' MB — the most is ' + (MAX / 1048576) + ' MB. For longer videos, put them on YouTube and paste the link.');
    var id = 'v' + A.newId(), meta = { name: file.name || 'Video', type: file.type || 'video/mp4', size: file.size, added: Date.now() };
    await keep(id, file, meta);
    if (cloudOK()) {
      var B = Cloud.M.fs.Bytes, u8 = new Uint8Array(await file.arrayBuffer()), n = Math.max(1, Math.ceil(u8.length / CHUNK));
      for (var i = 0; i < n; i++) {
        await A.db.doc('videobits/' + id + '_' + i).set({ v: id, i: i, b: B.fromUint8Array(u8.slice(i * CHUNK, (i + 1) * CHUNK)) });
        if (onProgress) onProgress((i + 1) / n);
      }
      await A.db.doc('videos/' + id).set(Object.assign({ parts: n }, meta));   // last, so other devices only see complete videos
    } else if (onProgress) onProgress(1);
    return Object.assign({ file: id }, { name: meta.name, size: meta.size, type: meta.type });
  }
  // the video as a Blob: from this device, or fetched from the school once and kept
  function blob(id) {
    if (dls[id]) return dls[id];
    dls[id] = local(id).then(async function (b) {
      if (b) return b;
      if (!cloudOK()) throw new Error('This video is on another device.');
      var m = await A.db.doc('videos/' + id).get(); if (!m.exists) throw new Error('This video isn’t saved yet.');
      var meta = m.data(), gets = [];
      for (var i = 0; i < (meta.parts || 1); i++) gets.push(A.db.doc('videobits/' + id + '_' + i).get());
      var parts = (await Promise.all(gets)).map(function (s) { var d = s.exists ? s.data() : null; if (!d || !d.b) throw new Error('A piece of the video is missing'); return d.b.toUint8Array(); });
      var out = new Blob(parts, { type: meta.type || 'video/mp4' });
      await keep(id, out, { name: meta.name, type: meta.type, size: meta.size, added: meta.added });
      return out;
    });
    dls[id].catch(function () { delete dls[id]; });
    return dls[id];
  }
  function url(id) { if (urls[id]) return Promise.resolve(urls[id]); return blob(id).then(function (b) { urls[id] = URL.createObjectURL(b); return urls[id]; }); }
  // for the quiz file: the video inside the file, and back
  function dataURL(id) { return blob(id).then(function (b) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(b); }); }); }
  async function fromDataURL(d, name) {
    var m = String(d || '').match(/^data:([^;,]+)?(;base64)?,/); if (!m) throw new Error('Not a video');
    var bin = atob(d.slice(d.indexOf(',') + 1)), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return save(new File([u8], name || 'video.mp4', { type: m[1] || 'video/mp4' }));
  }
  function label(v) {
    if (!v) return '';
    if (v.yt) return 'YouTube video' + (v.start ? ' · from ' + mmss(v.start) : '') + (v.end ? ' to ' + mmss(v.end) : '');
    return (v.name || 'Video') + (v.size ? ' · ' + (v.size / 1048576).toFixed(1) + ' MB' : '');
  }
  function mmss(s) { s = Math.round(+s || 0); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function has(q) { return !!(q && q.video && (q.video.yt || q.video.file)); }

  A.Video = { MAXMB: MAX / 1048576, parseYT: parseYT, save: save, blob: blob, url: url, dataURL: dataURL, fromDataURL: fromDataURL, label: label, has: has, mmss: mmss };
})();
