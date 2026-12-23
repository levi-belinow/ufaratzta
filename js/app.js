/* Core: start-up, data subscriptions, shared helpers, routing. */
(function () {
  'use strict';
  var HEB = /[\u0590-\u05FF]/;
  var LET = ['א', 'ב', 'ג', 'ד'];
  var COLORS = ['#2b57d9', '#e5395a', '#f0a00a', '#0d9e9b', '#7a3fd1', '#ff7a1a', '#c2185b', '#1c8fd6', '#8d5a2b', '#5b6b00'];
  var DEFAULTS = {
    title: 'GishmaCard', school: '', palette: 'royal', fontHe: 'Frank Ruhl Libre', fontEn: 'Nunito', showTop: true,
    defPoints: 10, defMode: 'percent',
    streakN: 3, streakPts: 5, achdusPts: 20, allAnsweredPts: 5, roundWinPts: 10,
    lockFirst: false, showNames: true,
    behaviors: [
      { label: 'Great behavior · התנהגות טובה', pts: 5 },
      { label: 'Derech eretz · דרך ארץ', pts: 5 },
      { label: 'Helping a friend · אהבת ישראל', pts: 5 },
      { label: 'Sitting nicely · ישיבה יפה', pts: 3 },
      { label: 'Quiet & ready · מוכנים', pts: 3 },
      { label: 'Too much standing · עמידה', pts: -3 },
      { label: 'Calling out · צעקות', pts: -3 },
      { label: 'Not listening · לא מקשיבים', pts: -2 }
    ]
  };

  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function bdi(s) { return '<bdi>' + esc(s) + '</bdi>'; }
  function dirOf(s) { return HEB.test(s || '') ? 'rtl' : 'ltr'; }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function deviceId() {
    var k = 'ufz-device', v = null;
    try { v = localStorage.getItem(k); } catch (e) { }
    if (!v) { v = Math.random().toString(36).slice(2, 8); try { localStorage.setItem(k, v); } catch (e) { } }
    return v;
  }
  function safeSeg(s) { return String(s).replace(/[^A-Za-z0-9_\-.~:@+]/g, '-').slice(0, 60) || 'x'; }

  var App = window.App = {
    LET: LET, COLORS: COLORS, DEFAULTS: DEFAULTS,
    $: $, $$: $$, esc: esc, bdi: bdi, dirOf: dirOf, clone: clone, HEB: HEB,
    db: null, local: false, owner: false, uid: 'local', dev: deviceId(), user: null, downloads: null,
    S: { settings: clone(DEFAULTS), classes: [], quizzes: [], games: [], live: null, ready: {} },
    G: { gid: null, game: null, results: null, scans: [], gr: null },
    views: {}, cur: null, ev: {}
  };

  /* the GishmaCard wordmark: the ק / C is shared by both words and sits on a little card */
  App.wm = function (lang, style) {
    var st = style ? ' style="' + style + '"' : '';
    return lang === 'en'
      ? '<span class="wm eng" dir="ltr"' + st + '><span>Gishma</span><span class="k"><b>C</b></span><span class="c2">ard</span></span>'
      : '<span class="wm heb" dir="rtl"' + st + '><span>געשמא</span><span class="k"><b>ק</b></span><span class="c2">ארד</span></span>';
  };
  /* an answer badge in its colour and shape: א square, ב circle, ג triangle, ד star */
  App.Lb = function (j, attrs) { return '<span class="L Lb L' + j + '"' + (attrs || '') + '><i>' + LET[j] + '</i></span>'; };
  // answer letters look like the printed cards: letters only (coloured, no shapes) unless the cards were printed with shapes
  App.letterLook = function () { document.documentElement.classList.toggle('lonly', App.settings().cardStyle !== 'shapes'); };
  App.fan = function (cls) { return '<span class="fan ' + (cls || '') + '" aria-hidden="true"><i>ד</i><i>ג</i><i>ב</i><i>א</i></span>'; };
  /* the logo mark: a fan of answer-coloured cards with a scan card in front */
  App.mark = function (cls) {
    var cards = [['#34D399', '#10B981', -40], ['#FFC24D', '#F59E0B', -14], ['#FF6B86', '#F43F5E', 14], ['#5B8CFF', '#2F6BFF', 40]];
    return '<svg class="mark ' + (cls || '') + '" viewBox="0 0 56 50" aria-hidden="true"><defs>' + cards.map(function (c, i) { return '<linearGradient id="gm' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient>'; }).join('') + '</defs>' +
      '<g transform="translate(28 47)">' + cards.map(function (c, i) { return '<rect transform="rotate(' + c[2] + ')" x="-10" y="-36" width="20" height="28" rx="4" fill="url(#gm' + i + ')" stroke="#fff" stroke-width="2"/>'; }).join('') +
      '<rect x="-10.5" y="-40" width="21" height="29" rx="4.5" fill="#fff"/><rect x="-6" y="-34" width="12" height="12" rx="1.3" fill="#141832"/>' +
      '<g fill="#fff"><rect x="-3.6" y="-31.6" width="2.4" height="2.4"/><rect x="1.2" y="-31.6" width="2.4" height="2.4"/><rect x="-1.2" y="-29.2" width="2.4" height="2.4"/><rect x="-3.6" y="-26.8" width="2.4" height="2.4"/><rect x="1.2" y="-26.8" width="2.4" height="2.4"/></g>' +
      '<text x="0" y="-14" text-anchor="middle" font-family="Secular One,Rubik,sans-serif" font-size="8" fill="#4338CA">א</text></g>' +
      '<path d="M47 3l1.4 3.4 3.4 1.4-3.4 1.4L47 12.6l-1.4-3.4-3.4-1.4 3.4-1.4z" fill="#FFC233" stroke="#fff" stroke-width=".9"/></svg>';
  };

  /* question pictures: shrunk in the browser and kept as their own small documents */
  var imgCache = {};
  App.saveImage = function (file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var max = 1100, sc = Math.min(1, max / Math.max(im.width, im.height)), w = Math.round(im.width * sc), h = Math.round(im.height * sc);
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
        var q = 0.82, data = cv.toDataURL('image/jpeg', q);
        while (data.length > 700000 && q > 0.4) { q -= 0.1; data = cv.toDataURL('image/jpeg', q); }
        URL.revokeObjectURL(u);
        var id = App.newId(); imgCache[id] = data;
        App.save('images/' + id, { data: data, w: w, h: h, created: Date.now() }).then(function () { res(id); }, rej);
      };
      im.onerror = function () { rej(new Error('Not a picture')); };
      im.src = u;
    });
  };
  App.image = function (id) {
    if (!id) return Promise.resolve(null);
    if (imgCache[id]) return Promise.resolve(imgCache[id]);
    return App.db.doc('images/' + id).get().then(function (s) { var d = s.exists ? (s.data() || {}).data : null; if (d && /^data:image\/(jpeg|png|webp);base64,/.test(d)) imgCache[id] = d; else d = null; return d; }).catch(function () { return null; });
  };

  /* students' photos: a small square picture for each student, kept in its own "photos" collection
     (the database rules can keep that collection for the principal's account only) */
  var photoCache = {};
  function squareJpeg(src, size) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () {
        var s = Math.min(im.width, im.height), sx = (im.width - s) / 2, sy = Math.max(0, (im.height - s) * 0.3);   // faces sit a little above the middle
        var cv = document.createElement('canvas'); cv.width = cv.height = size;
        var c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, size, size); c.drawImage(im, sx, sy, s, s, 0, 0, size, size);
        res(cv.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = function () { rej(new Error('That isn’t a picture this browser can open — try a JPG or PNG')); };
      im.src = src;
    });
  }
  App.savePhoto = function (sid, src) {
    var url = typeof src === 'string' ? src : URL.createObjectURL(src);
    return squareJpeg(url, 280).then(function (data) {
      if (typeof src !== 'string') URL.revokeObjectURL(url);
      photoCache[sid] = data;
      return App.save('photos/' + sid, { data: data, at: Date.now() }).then(function () { return data; });
    });
  };
  App.photo = function (sid) {
    if (!sid) return Promise.resolve(null);
    if (sid in photoCache) return Promise.resolve(photoCache[sid]);
    return App.db.doc('photos/' + sid).get().then(function (s) {
      var d = s.exists ? (s.data() || {}).data : null; d = d && /^data:image\/jpeg;base64,/.test(d) ? d : null; photoCache[sid] = d; return d;
    }).catch(function () { return null; });
  };
  App.removePhoto = function (sid) { photoCache[sid] = null; return App.save('photos/' + sid, null, 'delete'); };
  App.studentByCard = function (card) {
    for (var i = 0; i < App.S.classes.length; i++) { var c = App.S.classes[i], st = (c.students || []).find(function (s) { return +s.card === +card; }); if (st) return Object.assign({ cid: c.id }, st); }
    return null;
  };
  // a round picture: the photo if there is one, otherwise the student's initials
  App.avatar = function (st, cls) {
    if (!st || !st.photo) return '';
    return '<span class="av wait ' + (cls || '') + '" data-av="' + esc(st.id || '') + '" data-ph="1" aria-hidden="true"></span>';
  };
  App.fillAvatars = function (root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('[data-av][data-ph="1"]'), function (el) {
      App.photo(el.dataset.av).then(function (d) { if (d) { el.style.backgroundImage = 'url(' + d + ')'; el.classList.add('ph'); el.classList.remove('wait'); } else el.remove(); });
    });
  };

  App.on = function (k, f) { (App.ev[k] = App.ev[k] || []).push(f); return function () { App.ev[k] = App.ev[k].filter(function (x) { return x !== f; }); }; };
  App.emit = function (k) { (App.ev[k] || []).slice().forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); };

  App.note = function (msg, ms) {
    var n = document.createElement('div'); n.className = 'note'; n.textContent = msg; document.body.appendChild(n);
    setTimeout(function () { n.remove(); }, ms || 2600);
  };

  // guard (optional): called before the window closes by ✕, Escape or a click outside; return false to keep it open
  App.modal = function (html, onMount, guard) {
    var m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="box" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(m);
    function close() { m.remove(); document.removeEventListener('keydown', key); }
    function ask() { if (!guard || guard() !== false) close(); }
    function key(e) { if (e.key !== 'Escape') return; var ms = document.querySelectorAll('.modal'); if (ms[ms.length - 1] === m) ask(); }
    document.addEventListener('keydown', key);
    m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-close]')) ask(); });
    if (onMount) onMount(m.firstChild, close);
    var f = m.querySelector('input,select,textarea,button'); if (f) f.focus();
    return close;
  };
  App.confirm = function (msg, yes, cb) {
    App.modal('<h3>' + esc(msg) + '</h3><div class="rowx end" style="margin-top:16px"><button class="btn ghost" data-close>Cancel</button><button class="btn red" data-yes>' + esc(yes || 'Delete') + '</button></div>', function (box, close) {
      box.querySelector('[data-yes]').onclick = function () { close(); cb(); };
    });
  };

  /* writes: one at a time per document, in order */
  var chains = {};
  App.save = function (path, data, how) {
    how = how || 'set';
    var prev = chains[path] || Promise.resolve();
    var p = prev.catch(function () { }).then(function () {
      var ref = App.db.doc(path);
      var go = function () { return how === 'delete' ? ref.delete() : how === 'update' ? ref.update(data) : ref.set(data); };
      return go().catch(function (e) {
        if (e && e.code === 'unavailable') return new Promise(function (r) { setTimeout(r, 400 + Math.random() * 600); }).then(go);
        throw e;
      });
    });
    chains[path] = p;
    p.catch(function (e) {
      console.error('save failed', path, e);
      var c = e && e.code;
      App.note(c === 'permission-denied' && App.crew ? 'Your ' + App.CREW[App.crew].name + ' link was turned off. Ask the principal for a new one.' : c === 'invalid_argument' || c === 'permission-denied' ? 'Not saved: this account can’t change that.' : c === 'quota_exceeded' ? 'Not saved: storage is full. Delete old games in Reports.' : 'Not saved — check the connection and try again.', 4000);
    });
    return p;
  };
  App.newId = function () { return Store.uid(); };

  App.settings = function () { var s = App.S.settings || {}; var o = clone(DEFAULTS); Object.keys(s).forEach(function (k) { if (s[k] !== undefined) o[k] = s[k]; }); return o; };

  /* students across all classes */
  App.allStudents = function () {
    var out = [];
    App.S.classes.forEach(function (c) { (c.students || []).forEach(function (s) { out.push({ id: s.id, name: s.name, card: s.card, cid: c.id, cname: c.name, color: c.color }); }); });
    return out;
  };
  App.freeCards = function (n, taken) {
    var used = new Set(taken || App.allStudents().map(function (s) { return s.card; })), out = [];
    for (var i = 1; i <= 1000 && out.length < n; i++) if (!used.has(i)) { out.push(i); used.add(i); }
    return out;
  };

  /* ---------- subscriptions ---------- */
  function watchCol(name, key, after) {
    var t = setTimeout(function () { if (!App.S.ready[key]) App.emit('slow'); }, 10000);
    App.db.collection(name).onSnapshot(function (snap) {
      App.S[key] = snap.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; return o; });
      if (after) after();
      if (!snap.metadata || !snap.metadata.fromCache) { App.S.ready[key] = true; clearTimeout(t); }
      App.emit(key);
    }, function (e) { clearTimeout(t); console.error(name, e); App.S.ready[key] = true; App.emit(key); });
  }
  function sortClasses() { App.S.classes.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)); }); }

  App.watchGame = function (gid) {
    if (App.G.gid === gid) return;
    if (App.G.unsub) App.G.unsub.forEach(function (u) { u(); });
    App.G = { gid: gid, game: null, results: null, scans: [], gr: null, unsub: [] };
    App.emit('game');
    if (!gid) return;
    App.G.unsub.push(App.db.doc('games/' + gid).onSnapshot(function (s) {
      App.G.game = s.exists ? Object.assign(s.data(), { id: gid }) : null;
      watchScans();
      App.emit('game');
    }, function (e) { console.error(e); }));
    App.G.unsub.push(App.db.doc('results/' + gid).onSnapshot(function (s) {
      App.G.results = s.exists ? s.data() : null; App.emit('results');
    }, function (e) { console.error(e); }));
  };
  function watchScans() {
    var g = App.G.game, gr = g && g.status === 'live' ? App.G.gid + ':' + g.q : null;
    if (gr === App.G.gr) return;
    if (App.G.unsubScans) App.G.unsubScans();
    App.G.gr = gr; App.G.scans = []; App.G.unsubScans = null;
    if (!gr) { App.emit('scans'); return; }
    App.G.unsubScans = App.db.collection('scans').where('gr', '==', gr).onSnapshot(function (snap) {
      App.G.scans = snap.docs.map(function (d) { var o = d.data() || {}; o._id = d.id; return o; });
      App.emit('scans');
    }, function (e) { console.error(e); });
  }

  /* merged answers for the current round: {card: [answer, time]} */
  App.merged = function () {
    var g = App.G.game, out = {}, lockFirst = g && g.cfg && g.cfg.lockFirst;
    App.G.scans.forEach(function (sd) {
      var a = sd.a || {};
      Object.keys(a).forEach(function (card) {
        var v = a[card]; if (!v) return;
        var cur = out[card];
        if (!cur || (lockFirst ? v[1] < cur[1] : v[1] > cur[1])) out[card] = v;
      });
    });
    return out;
  };

  App.scanDocId = function (gr) { return 'scans/' + safeSeg(gr.replace(':', '_') + '_' + App.uid + '_' + App.dev); };

  /* ---------- routing ---------- */
  var OWNER_VIEWS = ['home', 'classes', 'quizzes', 'play', 'screen', 'scan', 'reports', 'settings', 'say'];
  var GUEST_VIEWS = ['scan', 'screen', 'home', 'say'];
  var CREW_VIEWS = { director: ['play', 'screen', 'crew', 'scan', 'say'], mc: ['crew', 'screen', 'scan', 'say'], ref: ['crew', 'screen', 'scan', 'say'] };
  App.go = function (v) { if (location.hash !== '#' + v) location.hash = v; else route(); };
  function route() {
    var allowed = App.owner ? OWNER_VIEWS.concat(['crew']) : App.crew ? CREW_VIEWS[App.crew] : GUEST_VIEWS;
    var v = (location.hash || '').replace('#', '') || (App.owner ? 'home' : App.crew ? allowed[0] : 'scan');
    if (allowed.indexOf(v) < 0) v = allowed[0];
    if (App.cur && App.views[App.cur] && App.views[App.cur].leave) App.views[App.cur].leave();
    App.cur = v;
    markNav(v);
    document.body.dataset.view = v;
    var pt = $('#ptitle'); if (pt) pt.textContent = v === 'home' ? '' : (NAMES[v] || '');
    var main = $('main'); main.innerHTML = '';
    main.classList.add('fresh'); clearTimeout(route.t); route.t = setTimeout(function () { main.classList.remove('fresh'); }, 1100);
    route.armed = false; setTimeout(function () { route.armed = true; }, 0);
    window.scrollTo(0, 0);
    if (App.views[v]) App.views[v].render(main);
    if (window.Music) Music.refresh();
  }
  App.route = route;
  // when new data redraws a page that just opened, don't play the opening animation again (that looked like a flash)
  try { new MutationObserver(function () { var m = $('main'); if (route.armed && m && m.classList.contains('fresh')) { m.classList.remove('fresh'); route.armed = false; } }).observe(document.querySelector('main'), { childList: true }); } catch (e) { }

  /* ---------- navigation: top tabs on wide screens, a bottom bar on phones ---------- */
  var IC = {
    home: '<path d="M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    crew: '<circle cx="12" cy="7.5" r="3.2"/><path d="M5.5 20c.7-3.8 3.3-5.8 6.5-5.8s5.8 2 6.5 5.8"/><path d="M17.5 4.5l1.2-1.2M19.8 7.6h1.6"/>',
    scan: '<path d="M4 8.5V5a1 1 0 0 1 1-1h3.5M15.5 4H19a1 1 0 0 1 1 1v3.5M20 15.5V19a1 1 0 0 1-1 1h-3.5M8.5 20H5a1 1 0 0 1-1-1v-3.5M4 12h16"/>',
    quizzes: '<rect x="4.5" y="3" width="15" height="18" rx="3"/><path d="M9.6 9.2a2.4 2.4 0 1 1 3.4 2.2c-.6.3-1 .8-1 1.5v.6M12 17v.01"/>',
    classes: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 20c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2"/><circle cx="17" cy="9" r="2.5"/><path d="M16.6 14.4c2.3.2 3.8 1.7 4.4 4.6"/>',
    reports: '<path d="M5 20v-7M10.5 20V5M16 20v-10M3 20.5h18"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16v4"/>',
    say: '<path d="M7 3.5h10a2 2 0 0 1 2 2V20l-3.5-2-3.5 2-3.5-2L5 20V5.5a2 2 0 0 1 2-2z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
    more: '<circle cx="5.5" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.8" fill="currentColor" stroke="none"/>'
  };
  App.icon = function (k) { return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[k] || '') + '</svg>'; };
  var NAMES = { crew: 'My job', home: 'Home', play: 'Play', classes: 'Classes & cards', quizzes: 'Quizzes', reports: 'Reports', settings: 'Settings', screen: 'Screen', scan: 'Scanner', say: 'Pesukim & Brachos' };
  var SHORT = { crew: 'My job', home: 'Home', play: 'Play', classes: 'Classes', quizzes: 'Quizzes', reports: 'Reports', settings: 'Settings', screen: 'Screen', scan: 'Scan', say: 'Pesukim' };
  var MORE = [['classes', 'Students, classes and printing the cards'], ['reports', 'Results of past games'], ['settings', 'Colours, fonts, bonuses, sound'], ['screen', 'The projector view of the game'], ['say', '12 Pesukim and brachos to say together']];
  function dockItem(v) { return '<a href="#' + v + '" data-v="' + v + '"><span class="ic">' + App.icon(v) + '</span><span class="lb">' + (v === 'crew' && App.crew ? App.CREW[App.crew].name : SHORT[v]) + '</span></a>'; }
  function renderDock() {
    var d = $('.dock');
    if (!d) { d = document.createElement('nav'); d.className = 'dock'; d.setAttribute('aria-label', 'Sections'); document.body.appendChild(d); }
    d.innerHTML = App.owner
      ? ['home', 'play', 'scan', 'quizzes'].map(dockItem).join('') + '<button type="button" class="moreb" aria-haspopup="dialog"><span class="ic">' + App.icon('more') + '</span><span class="lb">More</span></button>'
      : App.crew ? CREW_VIEWS[App.crew].slice(0, 4).map(dockItem).join('')
      : ['scan', 'screen', 'say'].map(dockItem).join('');
    var mb = d.querySelector('.moreb'); if (mb) mb.onclick = openMore;
    markNav(App.cur);
  }
  function openMore() {
    var old = $('.sheet'); if (old) { old.remove(); return; }
    var sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', 'More sections');
    var s = App.settings();
    sh.innerHTML = '<div class="sheetbox"><span class="grab" aria-hidden="true"></span>' + (s.school ? '<p class="small muted" dir="auto" style="margin:0 0 10px;text-align:center">' + App.esc(s.school) + '</p>' : '') +
      '<div class="sgrid">' + MORE.map(function (m) { return '<a href="#' + m[0] + '" class="stile' + (App.cur === m[0] ? ' on' : '') + '"><span class="ic">' + App.icon(m[0]) + '</span><b>' + NAMES[m[0]] + '</b><span class="small muted">' + m[1] + '</span></a>'; }).join('') + '</div></div>';
    function close() { sh.classList.add('out'); setTimeout(function () { sh.remove(); }, 180); removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    sh.addEventListener('click', function (e) { if (e.target === sh || e.target.closest('a')) close(); });
    addEventListener('keydown', esc);
    document.body.appendChild(sh);
    var first = sh.querySelector('a'); if (first) first.focus({ preventScroll: true });
  }
  function markNav(v) {
    $$('.tabs a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + v); });
    $$('.dock a').forEach(function (a) { var on = a.dataset.v === v; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    var mb = $('.dock .moreb');
    if (mb) { var inMore = MORE.some(function (m) { return m[0] === v; }); mb.classList.toggle('on', inMore); mb.querySelector('.lb').textContent = inMore ? SHORT[v] : 'More'; mb.querySelector('.ic').innerHTML = App.icon(inMore ? v : 'more'); }
  }
  // hide the bottom bar while typing on a phone, so it doesn't sit on the keyboard
  document.addEventListener('focusin', function (e) { if (e.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=color]),textarea,select,[contenteditable]')) document.body.classList.add('typing'); });
  document.addEventListener('focusout', function () { setTimeout(function () { var a = document.activeElement; if (!a || !a.matches('input,textarea,select,[contenteditable]')) document.body.classList.remove('typing'); }, 60); });

  function renderHeader() {
    var s = App.settings(); App.letterLook();
    var pill = $('#schoolPill'); pill.textContent = s.school || ''; pill.hidden = !s.school;
    if (window.Theme) Theme.apply(s);
    var tabs = App.owner
      ? [['home', 'Home'], ['play', 'Play'], ['classes', 'Classes & cards'], ['quizzes', 'Quizzes'], ['reports', 'Reports'], ['say', 'Pesukim'], ['settings', 'Settings'], ['screen', 'Screen'], ['scan', 'Scanner']]
      : App.crew ? CREW_VIEWS[App.crew].map(function (v) { return [v, v === 'crew' ? App.CREW[App.crew].icon + ' ' + App.CREW[App.crew].name : NAMES[v]]; })
      : [['scan', 'Scanner'], ['screen', 'Screen'], ['say', 'Pesukim']];
    var hm = $('#hmusic'); if (hm) { hm.hidden = !App.owner; hm.onclick = function () { if (App.musicDialog) App.musicDialog(); }; }
    $('.tabs').innerHTML = tabs.map(function (t) { return '<a href="#' + t[0] + '"' + (App.cur === t[0] ? ' class="on"' : '') + '>' + t[1] + '</a>'; }).join('');
    renderDock();
    document.title = 'GishmaCard' + (s.school ? ' · ' + s.school : '');
    $('#modeLine').textContent = App.local ? (App.inClaude() ? 'Saved on this device only. Open it from your Claude account to share it between phones and the projector.' : 'Saved on this device only — this site isn’t connected to its database yet.') : (App.owner ? '' : App.crew ? '' : 'You can scan cards. The principal runs the game and finishes each round.');
    if (App.cloud && !App.owner && !App.crew && !App.siteAdmin) {
      var ml = $('#modeLine'), sb = document.createElement('button'); sb.type = 'button'; sb.className = 'mlsign'; sb.textContent = 'Principal? Sign in';
      sb.onclick = function () { sb.disabled = true; Cloud.signInGoogle().then(function (u) { if (u) { ssSet('gc-guest', ''); location.href = location.pathname; } else sb.disabled = false; }, function (e) { console.error(e); sb.disabled = false; App.note('Sign-in didn’t work — try again.'); }); };
      ml.appendChild(document.createTextNode(' ')); ml.appendChild(sb);
    }
    $('#modeLine').hidden = !$('#modeLine').textContent;
  }
  App.renderHeader = renderHeader;

  /* ---------- start ---------- */
  function withTimeout(p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r('timeout'); }, ms); })]); }

  function useLocal() {
    App.local = true; App.db = Store.LocalDB('ufz-data'); App.owner = true; App.uid = 'local';
  }

  async function start() {
    var main = $('main');
    main.innerHTML = '<div class="loading">' + App.fan('big float') + '<p class="muted" id="bootMsg">Connecting…</p><button class="btn ghost" id="bootLocal" hidden>Use this device only</button></div>';
    var c = window.claude, db = null;
    if (c && c.use) {
      var lateBtn = setTimeout(function () { var b = $('#bootLocal'); if (b) { b.hidden = false; $('#bootMsg').textContent = 'Still connecting to shared storage…'; } }, 6000);
      var pick = new Promise(function (res) { var b = $('#bootLocal'); if (b) b.onclick = function () { res('local'); }; });
      db = await Promise.race([c.use('db').catch(function () { return null; }), pick]);
      clearTimeout(lateBtn);
      if (db === 'local') db = null;
    }
    if (db) {
      App.db = db;
      try {
        var user = await withTimeout(c.use('user').catch(function () { return null; }), 8000);
        if (user && user !== 'timeout') {
          App.user = user;
          App.owner = !!(await user.isOwner().catch(function () { return false; }));
          var id = await user.id().catch(function () { return null; });
          if (id) App.uid = safeSeg(id);
        }
      } catch (e) { console.error(e); }
      c.use('downloads').then(function (d) { App.downloads = d; }).catch(function () { });
    } else if (window.Cloud && Cloud.available()) {
      try { await Cloud.init(); }
      catch (e) { console.error(e); bootError(main, 'Can’t reach the database. Check the internet connection and try again.'); return; }
      var school = await cloudBoot(main);
      if (!school) return;
    } else useLocal();

    // subscriptions
    App.db.doc('config/settings').onSnapshot(function (s) { App.S.settings = s.exists ? s.data() : {}; App.S.ready.settings = true; renderHeader(); App.emit('settings'); }, function (e) { console.error(e); });
    watchCol('classes', 'classes', sortClasses);
    if (App.owner) {
      watchCol('quizzes', 'quizzes', function () { App.S.quizzes.sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }); });
      watchCol('games', 'games', function () { App.S.games.sort(function (a, b) { return (b.created || 0) - (a.created || 0); }); });
    }
    App.db.doc('config/live').onSnapshot(function (s) {
      var d = s.exists ? (s.data() || {}) : {}, gid = d.gid || null, say = d.say || null;
      App.S.live = gid; App.watchGame(gid);
      if (JSON.stringify(say) !== JSON.stringify(App.S.say || null)) { App.S.say = say; App.emit('say'); }
      App.emit('live');
    }, function (e) { console.error(e); });

    renderHeader(); App.on('settings', App.letterLook);
    addEventListener('hashchange', route);
    if (window.Music) { if (!App.local) Music.attach(App.db, App.owner, !!App.cloud); Music.opening(App.owner); }
    route();
  }

  App.start = start;

  /* ---------- website mode (Firebase): sign-in and school ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch (e) { } }
  function bootError(main, msg) {
    main.innerHTML = '<div class="empty"><h3>' + esc(msg) + '</h3><button class="btn" id="reload">Try again</button></div>';
    $('#reload').onclick = function () { location.reload(); };
  }
  function shell(main, inner) {
    main.innerHTML = '<section class="hero"><div>' + App.wm('he') + '<div style="margin:6px 0 18px">' + App.wm('en', 'font-size:clamp(20px,2.4vw,30px)') + '</div>' + inner + '</div><div aria-hidden="true" style="display:grid;place-items:center">' + App.fan('big float') + '</div></section>';
  }
  function welcome(main, msg, scanFor) {
    return new Promise(function (resolve) {
      if (window.Music) Music.opening(true);
      main.innerHTML = '<section class="hero welcome"><span class="hshapes" aria-hidden="true"><i class="s0"></i><i class="s1"></i><i class="s2"></i><i class="s3"></i></span><div>' +
        '<div class="bh" dir="rtl" lang="he">' + App.bruchim() + '</div><div class="bh-en">Welcome to ' + App.wm('en', 'font-size:1.15em;vertical-align:-.12em') + '</div>' +
        '<p class="lead">A quiz game for the whole school. Every student holds up a card, teachers scan the room with a phone, and the classes compete on the big screen.</p>' + (msg ? '<p><b>' + esc(msg) + '</b></p>' : '') +
        '<div class="rowx"><button class="btn gold big" id="gsign">' + (scanFor ? 'Principal — sign in with Google' : 'Start — sign in with Google') + '</button>' +
        (scanFor ? '<button class="btn big" id="gscan" style="background:rgba(255,255,255,.16);color:#fff;box-shadow:none">📷 Scan cards' + (scanFor.name ? ' — <bdi>' + esc(scanFor.name) + '</bdi>' : '') + '</button>' : '') + '</div>' +
        '<p class="small" style="margin-top:12px;opacity:.88">For the person running the game. Teachers who only scan don’t need an account — they open the link you send them.</p><p class="small" id="gmsg" style="opacity:.9"></p><button type="button" class="linkbtn" id="gadmin">🛡️ Site admin</button></div>' +
        '<div aria-hidden="true" style="display:grid;place-items:center">' + App.fan('big float') + '</div>' + App.moshiach('m-hero') + '</section>' +
        '<div class="howsteps">' + [
          ['🃏', 'Print the cards', 'Each student gets a card with their name. Each side is a different answer: א ב ג ד.'],
          ['✋', 'Hold up your answer', 'Turn the card so your answer is on top — and hold it up high.'],
          ['📱', 'Scan the room', 'A teacher sweeps the room with a phone. Every card is read in a second.'],
          ['🏆', 'Classes win points', 'Points go to each class on the big screen. Achdus counts!']
        ].map(function (x, i) { return '<div class="hstep"><span class="hn">' + (i + 1) + '</span><span class="he">' + x[0] + '</span><b>' + x[1] + '</b><span class="small muted">' + x[2] + '</span></div>'; }).join('') + '</div>';
      $('#gadmin').onclick = function () { adminForm(main).then(resolve); };
      if ($('#gscan')) $('#gscan').onclick = function () { ssSet('gc-guest', '1'); resolve('scan'); };
      $('#gsign').onclick = async function () {
        var b = this; b.disabled = true; $('#gmsg').textContent = '';
        try { var u = await Cloud.signInGoogle(); if (u) resolve(); }
        catch (e) { console.error(e); $('#gmsg').textContent = e && e.code === 'auth/unauthorized-domain' ? 'Google sign-in isn’t allowed on this address yet. In Firebase → Authentication → Settings → Authorized domains, add ' + location.hostname + '.' : e && e.code === 'auth/operation-not-allowed' ? 'Google sign-in isn’t turned on yet. In Firebase → Authentication → Sign-in method, turn on Google.' : 'Sign-in didn’t work. Try again.'; }
        b.disabled = false;
      };
    });
  }
  App._welcomeTest = function () { welcome(document.querySelector('main')); };
  /* ברוכים הבאים, letter by letter */
  App.bruchim = function () { return 'ברוכים הבאים'.split('').map(function (ch, i) { return ch === ' ' ? '<span class="sp"> </span>' : '<span style="animation-delay:' + (0.15 + i * 0.07).toFixed(2) + 's">' + ch + '</span>'; }).join(''); };
  App.moshiach = function (where) { return '<div class="moshiach ' + (where || '') + '"><span class="crown" aria-hidden="true">👑</span><span dir="rtl" lang="he">לקבלת פני משיח צדקנו</span><span class="dotsep">·</span><span>The world is ready for Moshiach</span></div>'; };
  // a short "ברוכים הבאים" the first time the site opens in a visit
  (function splash() {   // the greeting is already in the page (index.html); this only lets it go
    var d = document.getElementById('splash'), root = document.documentElement;
    if (!d) return;
    if (!root.classList.contains('splashing')) { d.remove(); return; }
    try { sessionStorage.setItem('gc-welcomed', '1'); } catch (e) { }
    function go() { if (!d.parentNode) return; d.classList.add('out'); setTimeout(function () { d.remove(); root.classList.remove('splashing'); }, 600); }
    d.onclick = go; setTimeout(go, 2600);
  })();
  /* ---------- the site admin: their email + the admin password opens any school ---------- */
  var DARK = 'background:rgba(255,255,255,.15);color:#fff;box-shadow:none';
  function adminErr(e) {
    var c = e && e.code;
    if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/user-not-found' || c === 'auth/invalid-login-credentials') return 'That admin password isn’t right.';
    if (c === 'auth/operation-not-allowed') return 'Password sign-in isn’t turned on in Firebase yet.';
    if (c === 'auth/too-many-requests') return 'Too many tries — wait a few minutes and try again.';
    if (c === 'auth/email-already-in-use') return 'The admin password is already set up — use it to sign in.';
    if (c === 'auth/weak-password') return 'Choose a longer password (at least 8 characters).';
    if (c === 'permission-denied') return 'The database rules don’t allow the site admin yet.';
    return 'That didn’t work (' + (c || 'error') + '). Check the internet and try again.';
  }
  async function openByEmail(em) {
    var sc = await Cloud.schoolByEmail(em);
    if (!sc) throw { code: 'none', message: 'No school uses ' + em + ' — check the spelling, or pick it from the list.' };
    ssSet('gc-admin-sid', sc.id); return sc;
  }
  function adminForm(main) {
    return new Promise(function (resolve) {
      function signIn() {
        shell(main, '<h1>🛡️ Site admin</h1><p style="max-width:520px">Open any school: type the email of its principal (or of someone with full access) and your admin password.</p>' +
          '<div class="aform"><label for="aem">Their email</label><input id="aem" type="email" autocomplete="off" placeholder="principal@gmail.com">' +
          '<label for="apw">Admin password</label><input id="apw" type="password" autocomplete="current-password"></div>' +
          '<div class="rowx" style="margin-top:14px"><button class="btn gold big" id="ago">Open their school</button><button class="btn ghost" id="aback" style="' + DARK + '">Back</button></div>' +
          '<p class="small" id="amsg" style="opacity:.95;min-height:1.2em"></p><p class="small" style="opacity:.8;margin:0">First time here? <button type="button" class="linkbtn" id="asetup">Set up the admin password</button></p>');
        $('#aback').onclick = function () { location.reload(); };
        $('#asetup').onclick = setup;
        $('#apw').onkeydown = $('#aem').onkeydown = function (e) { if (e.key === 'Enter') $('#ago').click(); };
        $('#ago').onclick = async function () {
          var b = this, em = $('#aem').value.trim(), pw = $('#apw').value, msg = $('#amsg');
          if (!pw && !Cloud.isSiteAdmin()) { msg.textContent = 'Type the admin password.'; $('#apw').focus(); return; }
          b.disabled = true; msg.textContent = 'Opening…';
          try {
            if (!Cloud.isSiteAdmin()) await Cloud.adminSignIn(pw);
            $('#apw').value = '';
            if (em) await openByEmail(em);
            resolve();
          } catch (e) { console.warn(e); msg.textContent = e && e.code === 'none' ? e.message : adminErr(e); b.disabled = false; }
        };
      }
      function setup() {
        shell(main, '<h1>🛡️ Set up the admin password</h1><p style="max-width:520px">Only once. Choose a password only you know — it opens every school on this site. Write it down somewhere safe.</p>' +
          '<div class="aform"><label for="ap1">New admin password</label><input id="ap1" type="password" autocomplete="new-password" minlength="8">' +
          '<label for="ap2">Type it again</label><input id="ap2" type="password" autocomplete="new-password" minlength="8"></div>' +
          '<div class="rowx" style="margin-top:14px"><button class="btn gold big" id="asave">Save the admin password</button><button class="btn ghost" id="aback2" style="' + DARK + '">Back</button></div><p class="small" id="amsg" style="opacity:.95"></p>');
        $('#aback2').onclick = signIn;
        $('#asave').onclick = async function () {
          var b = this, a = $('#ap1').value, c = $('#ap2').value, msg = $('#amsg');
          if (a.length < 8) { msg.textContent = 'Use at least 8 characters.'; return; }
          if (a !== c) { msg.textContent = 'The two passwords aren’t the same.'; return; }
          b.disabled = true; msg.textContent = 'Saving…';
          try { await Cloud.adminCreate(a); $('#ap1').value = $('#ap2').value = ''; resolve(); }
          catch (e) { console.warn(e); msg.textContent = adminErr(e); b.disabled = false; }
        };
      }
      signIn();
    });
  }
  // signed in as the site admin, no school picked yet: find one by email, or pick from every school
  function adminPicker(main) {
    return new Promise(function (resolve) {
      shell(main, '<h1>🛡️ Site admin</h1><p>Signed in as the site admin. Open a school by the email of its principal (or someone with full access), or pick it below.</p>' +
        '<div class="rowx"><input id="aem" type="email" autocomplete="off" placeholder="principal@gmail.com" style="max-width:340px"><button class="btn gold" id="ago">Open</button><button class="btn ghost" id="aout" style="' + DARK + '">Sign out</button></div>' +
        '<p class="small" id="amsg" style="opacity:.95;min-height:1.2em"></p><div class="alist" id="alist"><p class="small" style="opacity:.8">Loading the schools…</p></div>');
      $('#aout').onclick = function () { ssSet('gc-admin-sid', ''); Cloud.signOut().then(function () { location.href = location.pathname; }); };
      $('#aem').onkeydown = function (e) { if (e.key === 'Enter') $('#ago').click(); };
      $('#ago').onclick = async function () {
        var em = $('#aem').value.trim(); if (!em) { $('#aem').focus(); return; }
        try { resolve(await openByEmail(em)); } catch (e) { $('#amsg').textContent = e && e.code === 'none' ? e.message : adminErr(e); }
      };
      Cloud.allSchools().then(function (all) {
        $('#alist').innerHTML = all.length ? '<p class="small" style="opacity:.85;margin:0 0 6px">' + all.length + ' school' + (all.length === 1 ? '' : 's') + ' on this site</p>' + all.map(function (sc) {
          return '<button type="button" class="aschool" data-sid="' + esc(sc.id) + '"><b dir="auto">' + esc(sc.name || 'School') + '</b><span>' + esc(sc.ownerEmail || 'principal’s email not known yet') + ((sc.admins || []).length ? ' · +' + sc.admins.length + ' with full access' : '') + (sc.created ? ' · since ' + new Date(sc.created).toLocaleDateString() : '') + '</span></button>';
        }).join('') : '<p class="small">No schools yet.</p>';
        $$('#alist [data-sid]').forEach(function (b) { b.onclick = function () { var sc = all.find(function (x) { return x.id === b.dataset.sid; }); ssSet('gc-admin-sid', sc.id); resolve(sc); }; });
      }, function (e) { $('#alist').innerHTML = '<p class="small">' + esc(adminErr(e)) + '</p>'; });
    });
  }
  function adminBar(school) {
    var d = document.createElement('div'); d.className = 'adminbar';
    d.innerHTML = '<span>🛡️ <b>Site admin</b> — <bdi>' + esc(school.name || 'School') + '</bdi>' + (school.ownerEmail ? ' · ' + esc(school.ownerEmail) : '') + '</span><button type="button" id="abSwitch">Switch school</button><button type="button" id="abOut">Sign out</button>';
    document.body.insertBefore(d, document.body.firstChild);
    $('#abSwitch', d).onclick = function () { ssSet('gc-admin-sid', ''); location.href = location.pathname; };
    $('#abOut', d).onclick = function () { ssSet('gc-admin-sid', ''); Cloud.signOut().then(function () { location.href = location.pathname; }); };
  }
  function createSchoolForm(main) {
    return new Promise(function (resolve) {
      shell(main, '<h1>Set up your school</h1><p>This makes your school’s own space. You’ll be its principal account: the only one that can run games (you can give others full access later).</p><p class="small" style="opacity:.85;max-width:520px">GishmaCard’s site admin can open your school to help with problems and support.</p>' +
        '<label for="sname" style="color:#fff">School name</label><input id="sname" dir="auto" placeholder="Cheder Menachem" style="max-width:420px">' +
        '<div class="rowx" style="margin-top:14px"><button class="btn gold big" id="screate">Create my school</button><button class="btn ghost" id="sout" style="background:rgba(255,255,255,.15);color:#fff;box-shadow:none">Use another account</button></div><p class="small" id="smsg"></p>');
      $('#screate').onclick = async function () {
        var name = $('#sname').value.trim(); if (!name) { $('#sname').focus(); return; }
        var b = this; b.disabled = true;
        try {
          var s = await Cloud.createSchool(name);
          await Cloud.db(s.id).doc('config/settings').set({ school: name }).catch(function () { });
          resolve(s);
        } catch (e) { console.error(e); $('#smsg').textContent = rulesMsg(e); b.disabled = false; }
      };
      $('#sout').onclick = function () { Cloud.signOut().then(function () { location.reload(); }); };
    });
  }
  function rulesMsg(e) {
    return e && e.code === 'permission-denied' ? 'The database isn’t set up to allow this yet. In Firebase → Firestore → Rules, paste the rules from the setup guide and press Publish.' : 'That didn’t work (' + ((e && e.code) || 'error') + '). Try again.';
  }
  async function cloudBoot(main) {
    var params = new URLSearchParams(location.search), linkSid = params.get('s'), saved = lsGet('ufz-school'), school = null;
    try {
      if (Cloud.isSiteAdmin()) {
        var asid = linkSid || ssGet('gc-admin-sid');
        if (asid) school = await Cloud.getSchool(asid);
        if (!school) school = await adminPicker(main);
      } else if (Cloud.isGoogle()) {
        if (linkSid) school = await Cloud.getSchool(linkSid);
        if (!school) school = await Cloud.mySchool();
        if (!school) school = await Cloud.adminSchool();   // the principal gave this email full access
        if (!school && saved) school = await Cloud.getSchool(saved);
        if (!school) school = await createSchoolForm(main);
      } else {
        var sid = linkSid || saved;
        if (!sid) { await welcome(main); return cloudBoot(main); }
        // the plain link on a device that once scanned: ask — the principal signs in, a teacher goes on scanning
        if (!linkSid && !ssGet('gc-guest') && !App.standalone()) { if (await welcome(main, null, { name: lsGet('ufz-school-name') || '' }) !== 'scan') return cloudBoot(main); }
        if (!Cloud.user) await Cloud.signInAnon();
        school = await Cloud.getSchool(sid);
        if (!school) { lsSet('ufz-school', ''); await welcome(main, 'That link doesn’t open a school. Ask your principal for the scanner link.'); return cloudBoot(main); }
      }
    } catch (e) {
      console.error(e);
      bootError(main, e && e.code === 'permission-denied' ? 'The database rules aren’t set up yet. In Firebase → Firestore → Rules, paste the rules from the setup guide and press Publish.' : e && e.code === 'auth/operation-not-allowed' ? 'Teacher sign-in isn’t turned on yet. In Firebase → Authentication → Sign-in method, turn on Anonymous.' : 'Couldn’t open the school (' + ((e && e.code) || 'error') + ').');
      return null;
    }
    App.school = school; App.cloud = true;
    // the principal, someone the principal gave full access (by their Google email), or the site admin
    App.siteAdmin = Cloud.isSiteAdmin();
    App.isOwnerUser = school.owner === Cloud.user.uid;
    App.principal = App.isOwnerUser || App.siteAdmin;
    App.owner = App.principal || (Cloud.isGoogle() && Cloud.user.emailVerified !== false && !!Cloud.email() && (school.admins || []).indexOf(Cloud.email()) >= 0);
    App.uid = safeSeg(Cloud.user.uid);
    App.email = Cloud.user.email || '';
    if (App.siteAdmin) { ssSet('gc-admin-sid', school.id); adminBar(school); }
    else { lsSet('ufz-school', school.id); lsSet('ufz-school-name', school.name || ''); if (App.isOwnerUser) Cloud.noteOwnerEmail(school); }
    if (linkSid !== school.id) history.replaceState(null, '', location.pathname + '?s=' + encodeURIComponent(school.id) + location.hash);
    App.db = Cloud.db(school.id);
    await joinCrew(params, school);
    return school;
  }
  /* ---------- the game crew: Director, MC and Mashgiach join with a link the principal shares ---------- */
  App.CREW = {
    director: { icon: '🖥️', name: 'Director', he: 'מנהל המשחק', does: 'Runs the projector and the whole game: questions, videos, music, timers.' },
    mc: { icon: '🎤', name: 'MC', he: 'מנחה', does: 'Next question, back to the last one, and pausing on the leaderboard — from the phone.' },
    ref: { icon: '⚖️', name: 'Mashgiach', he: 'משגיח', does: 'Bonus and behaviour points, taking points off, and disqualifying.' }
  };
  var CREW_CAPS = { director: ['host', 'flow'], mc: ['flow'], ref: ['ref'] };
  // what this person may do in a game: host (run everything), flow (next / back / leaderboard / pause), ref (points and disqualifying)
  App.can = function (cap) { if (App.owner) return true; var r = App.crew; return !!(r && CREW_CAPS[r] && CREW_CAPS[r].indexOf(cap) >= 0); };
  async function joinCrew(params, school) {
    var key = 'gc-crew-' + school.id, role = params.get('role'), k = params.get('k'), saved = null;
    try { saved = JSON.parse(lsGet(key) || 'null'); } catch (e) { }
    if (role && k) saved = { role: role, k: k };
    if (role || k) history.replaceState(null, '', location.pathname + '?s=' + encodeURIComponent(school.id) + location.hash);
    if (App.owner) { if (role && App.CREW[role]) App.crewPreview = role; return; }   // the principal opened a crew link: show what they'd see
    if (!saved || !App.CREW[saved.role] || !saved.k) return;
    try {
      await App.db.doc('crewgrants/' + Cloud.user.uid).set({ role: saved.role, k: saved.k, at: Date.now(), name: (lsGet('gc-myname') || '').slice(0, 40) });
      App.crew = saved.role; lsSet(key, JSON.stringify(saved));
      if (role && !location.hash.replace('#', '')) history.replaceState(null, '', location.pathname + '?s=' + encodeURIComponent(school.id) + '#' + (role === 'director' ? 'play' : 'crew'));
    } catch (e) {
      console.warn('crew', e); lsSet(key, '');
      App.crewLost = saved.role;   // the principal made a new link, or turned this one off
    }
  }
  App.link = function (view) { return location.origin + location.pathname + '?s=' + encodeURIComponent(App.school ? App.school.id : '') + '#' + view; };
  App.signOut = function () { Cloud.signOut().then(function () { lsSet('ufz-school', ''); location.href = location.pathname; }); };

  /* QR codes for the teacher link (website mode only) */
  App.qr = function (text, el) {
    function draw() { try { var q = qrcode(0, 'M'); q.addData(text); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (e) { el.textContent = ''; } }
    if (window.qrcode) return draw();
    var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = draw; document.head.appendChild(s);
  };

  /* installable app */
  App.standalone = function () { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; };
  App.inClaude = function () { return !!(window.claude && window.claude.use); };
  if (!App.inClaude() && 'serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
  }
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); App.installEvt = e; App.emit('install'); });
  App.installHtml = function () {
    if (App.inClaude() || App.standalone()) return '';
    if (App.installEvt) return '<button class="btn ghost" data-install>Install the app</button>';
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return '<p class="small" style="opacity:.85;margin:10px 0 0">To get the app: tap the Share button, then <b>Add to Home Screen</b>.</p>';
    return '';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-install]'); if (!b || !App.installEvt) return;
    App.installEvt.prompt(); App.installEvt.userChoice.finally(function () { App.installEvt = null; App.emit('install'); });
  });
  App.downloadFile = async function (filename, data) {
    if (!App.downloads) {
      if (App.local || !App.inClaude()) {  // outside Claude: ordinary browser download
        var url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
        var a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000); return true;
      }
      App.note('Downloads aren’t available in this view. Open the page in a browser on a computer.', 4500); return false;
    }
    try { await App.downloads.save({ filename: filename, data: data }); return true; }
    catch (e) {
      var c = e && e.code;
      if (c === 'declined') return false;
      App.note(c === 'host_unavailable' ? 'This app can’t save files. Open the page in a browser to download.' : c === 'rate_limited' ? 'One moment — a download is already waiting for you.' : 'Download didn’t work. Try again.', 4500);
      return false;
    }
  };

  document.addEventListener('DOMContentLoaded', function () { start().catch(function (e) { console.error(e); $('main').innerHTML = '<div class="empty">Something went wrong starting up. Reload the page.</div>'; }); });
})();
