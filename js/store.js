/* Storage: the artifact's shared database when available, otherwise a
   small look-alike kept on this device (localStorage), so the app works
   either way. Both expose doc(path) / collection(path) with get, set,
   update, delete, onSnapshot and where('field','==',value). */
(function () {
  'use strict';

  function LocalDB(key) {
    var data = {}, subs = [];
    try { data = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { data = {}; }
    function persist() { try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) { /* storage full or blocked */ } }
    function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
    function snap(path) {
      var id = path.split('/').pop(), v = data[path];
      return { id: id, exists: v !== undefined, data: function () { return clone(v); }, metadata: { fromCache: false, hasPendingWrites: false } };
    }
    function inCol(col, path) { return path.indexOf(col + '/') === 0 && path.slice(col.length + 1).indexOf('/') < 0; }
    function qsnap(col, filters) {
      var docs = Object.keys(data).filter(function (p) { return inCol(col, p); }).sort().map(snap).filter(function (s) {
        var d = s.data(); return filters.every(function (f) { return d && d[f[0]] === f[2]; });
      });
      return { docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false }, docChanges: function () { return []; } };
    }
    function notify() { subs.slice().forEach(function (s) { try { s(); } catch (e) { console.error(e); } }); }
    function merge(a, b) {
      Object.keys(b).forEach(function (k) {
        var v = b[k];
        if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], v);
        else a[k] = clone(v);
      });
      return a;
    }
    function docRef(path) {
      return {
        id: path.split('/').pop(), path: path,
        get: function () { return Promise.resolve(snap(path)); },
        set: function (v) { data[path] = clone(v); persist(); notify(); return Promise.resolve(); },
        update: function (v) {
          if (data[path] === undefined) return Promise.reject({ code: 'invalid_argument', message: 'missing' });
          merge(data[path], v); persist(); notify(); return Promise.resolve();
        },
        delete: function () { delete data[path]; persist(); notify(); return Promise.resolve(); },
        onSnapshot: function (next) {
          var last = null;
          function fire() { var s = JSON.stringify(data[path]); if (s !== last) { last = s; next(snap(path)); } }
          subs.push(fire); setTimeout(fire, 0);
          return function () { subs = subs.filter(function (x) { return x !== fire; }); };
        }
      };
    }
    function query(col, filters) {
      return {
        where: function (f, op, v) { return query(col, filters.concat([[f, op, v]])); },
        get: function () { return Promise.resolve(qsnap(col, filters)); },
        onSnapshot: function (next) {
          var last = null;
          function fire() { var q = qsnap(col, filters), s = JSON.stringify(q.docs.map(function (d) { return [d.id, d.data()]; })); if (s !== last) { last = s; next(q); } }
          subs.push(fire); setTimeout(fire, 0);
          return function () { subs = subs.filter(function (x) { return x !== fire; }); };
        },
        doc: function (id) { return docRef(col + '/' + (id || uid())); },
        add: function (v) { var r = docRef(col + '/' + uid()); return r.set(v).then(function () { return r; }); }
      };
    }
    // other tabs on this device
    try { addEventListener('storage', function (e) { if (e.key === key) { try { data = JSON.parse(e.newValue || '{}') || {}; } catch (x) { } notify(); } }); } catch (e) { }
    return { doc: docRef, collection: function (c) { return query(c, []); }, local: true };
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  window.Store = { LocalDB: LocalDB, uid: uid };
})();
