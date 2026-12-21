/* 📜 Pesukim & Brachos: the 12 Pesukim and the brachos, in big letters with nekudos, to say together.
   Read them on a phone, put them up full screen on any device, or show them on the projector and move along from your phone. */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc;
  var SETS = window.SayTexts || [];
  function setOf(id) { return SETS.find(function (s) { return s.id === id; }) || SETS[0]; }
  // one slide per item, or one per part (Al HaMichya has three)
  function slides(set) {
    var out = [];
    set.items.forEach(function (it) {
      var parts = it.parts || [it.he];
      parts.forEach(function (p, k) { out.push({ it: it, he: p, part: parts.length > 1 ? k + 1 : 0, parts: parts.length, adds: it.adds && it.adds[k] }); });
    });
    return out;
  }
  // how the reader likes it on this device: the font and the size
  function prefs() { try { return Object.assign({ font: 'round', size: 1 }, JSON.parse(localStorage.getItem('gc-say') || '{}')); } catch (e) { return { font: 'round', size: 1 }; } }
  function savePrefs(p) { try { localStorage.setItem('gc-say', JSON.stringify(p)); } catch (e) { } }
  var FONTS = { round: "'Fredoka','Varela Round','Rubik',system-ui,sans-serif", classic: "'Frank Ruhl Libre','David Libre',serif" };

  function slideHtml(set, sl, i, n) {
    var it = sl.it;
    return '<div class="say-slide">' +
      '<div class="say-top"><span class="say-set" dir="rtl">' + esc(set.he) + '</span><span class="say-name"><b class="say-n" dir="rtl">' + esc(it.n) + '</b> ' + esc(it.en) + (sl.part ? ' <span class="say-part">' + sl.part + ' / ' + sl.parts + '</span>' : '') + '</span><span class="say-count">' + (i + 1) + ' / ' + n + '</span></div>' +
      '<div class="say-he" dir="rtl" lang="he">' + esc(sl.he) + '</div>' +
      (sl.adds ? '<div class="say-adds" dir="rtl" lang="he">' + sl.adds.map(function (a) { return '<div><b>' + esc(a[0]) + ':</b> ' + esc(a[1]) + '</div>'; }).join('') + '</div>' : '') +
      '<div class="say-src">' + (it.src ? '<span dir="rtl">' + esc(it.src) + '</span>' : it.when ? esc(it.when) : '') + '</div></div>';
  }
  // the biggest font that fits the box
  function fit(box) {
    var he = box.querySelector('.say-he'); if (!he) return;
    var hi = Math.min(170, box.clientWidth / 5.2), lo = 16;
    he.style.fontSize = hi + 'px';
    if (he.scrollHeight <= he.clientHeight + 2 && he.scrollWidth <= he.clientWidth + 2) return;
    for (var k = 0; k < 16; k++) { var mid = (lo + hi) / 2; he.style.fontSize = mid + 'px'; if (he.scrollHeight <= he.clientHeight + 2 && he.scrollWidth <= he.clientWidth + 2) lo = mid; else hi = mid; }
    he.style.fontSize = Math.floor(lo) + 'px';
  }

  /* ---------- full screen: on this device, or as the remote for the projector ---------- */
  function sayFull(setId, start, remote) {
    var set = setOf(setId), S = slides(set), i = Math.max(0, Math.min(S.length - 1, start || 0)), p = prefs();
    var old = $('.sayfull'); if (old) old.remove();
    var el = document.createElement('div'); el.className = 'sayfull' + (remote ? ' remote' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', set.en);
    el.style.setProperty('--sayfont', FONTS[p.font] || FONTS.round);
    el.innerHTML = '<div class="say-stage"></div><div class="say-bar">' +
      (remote ? '<span class="say-live" title="Showing on the projector">📽 Live</span>' : '<button type="button" class="say-btn" data-a="fs" aria-label="Full screen">⛶</button>') +
      '<button type="button" class="say-btn big" data-a="prev" aria-label="Back">→</button><span class="say-dots"></span><button type="button" class="say-btn big go" data-a="next" aria-label="Next">←</button>' +
      '<button type="button" class="say-btn" data-a="close" aria-label="Close">✕</button></div>';
    document.body.appendChild(el); document.body.classList.add('saying');
    var stage = el.querySelector('.say-stage');
    function show() {
      stage.innerHTML = slideHtml(set, S[i], i, S.length);
      fit(stage.firstChild);
      el.querySelector('.say-dots').textContent = (i + 1) + ' / ' + S.length;
      el.querySelector('[data-a=prev]').disabled = i === 0;
      var nb = el.querySelector('[data-a=next]'); nb.textContent = i === S.length - 1 ? '✓' : '←'; nb.setAttribute('aria-label', i === S.length - 1 ? 'Done' : 'Next');
      if (remote) push();
    }
    function push() { return A.save('config/live', { gid: A.S.live || null, say: { set: set.id, i: i, at: Date.now() } }).catch(function () { A.note('Couldn’t reach the projector — check the internet'); }); }
    function go(d) { var j = i + d; if (j >= S.length) return close(); if (j < 0) return; i = j; show(); }
    function close() {
      el.remove(); document.body.classList.remove('saying'); removeEventListener('keydown', key); removeEventListener('resize', rs);
      try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { }
      if (remote) A.save('config/live', { gid: A.S.live || null, say: null }).catch(function () { });
    }
    function key(e) {
      if (e.key === 'ArrowLeft' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
      else if (e.key === 'Escape') close();
    }
    function rs() { fit(stage.firstChild); }
    el.onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'next') go(1); else if (b.dataset.a === 'prev') go(-1); else if (b.dataset.a === 'close') close();
      else if (b.dataset.a === 'fs') { try { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen(); } catch (er) { } }
    };
    // swipe: in Hebrew the next one comes from the left
    var x0 = null; stage.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) go(dx > 0 ? 1 : -1); });
    addEventListener('keydown', key); addEventListener('resize', rs);
    show();
  }
  A.sayFull = sayFull;

  /* ---------- the projector: shows whatever the principal put up ---------- */
  A.sayProjector = function (off) {
    var st = !off && A.S.say, el = document.getElementById('sayov');
    if (!st || !st.set) { if (el) { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); } return; }
    var set = setOf(st.set), S = slides(set), i = Math.max(0, Math.min(S.length - 1, st.i || 0));
    if (!el) { el = document.createElement('div'); el.id = 'sayov'; el.className = 'sayov'; el.innerHTML = '<div class="say-stage"></div><div class="say-brand">' + A.mark() + A.wm('he') + '</div>'; document.body.appendChild(el); }
    el.classList.remove('out');
    el.style.setProperty('--sayfont', FONTS.round);
    var stage = el.querySelector('.say-stage'), key = st.set + ':' + i;
    if (stage.dataset.k === key) return;
    stage.dataset.k = key;
    stage.innerHTML = slideHtml(set, S[i], i, S.length);
    requestAnimationFrame(function () { fit(stage.firstChild); });
  };
  addEventListener('resize', function () { var s = document.querySelector('#sayov .say-stage'); if (s && s.firstChild) fit(s.firstChild); });

  /* ---------- the page ---------- */
  A.views.say = {
    render: function (el) {
      var cur = A.saySetOpen || 'p12', p = prefs();
      function draw() {
        var set = setOf(cur), canProject = A.owner;
        el.innerHTML = '<div class="spread"><div><h1 style="margin-bottom:4px">📜 Pesukim &amp; Brachos</h1><p class="muted" style="margin:0">Big, clear letters with nekudos to say together — Nusach Chabad.</p></div>' +
          '<div class="rowx"><div class="seg" id="sfont"><button data-f="round"' + (p.font === 'round' ? ' class="on"' : '') + '>אבג Round</button><button data-f="classic"' + (p.font === 'classic' ? ' class="on"' : '') + '>אבג Classic</button></div>' +
          '<button class="btn sm ghost" id="sminus" aria-label="Smaller">A−</button><button class="btn sm ghost" id="splus" aria-label="Bigger">A+</button></div></div>' +
          '<div class="saysets">' + SETS.map(function (s) {
            var n = slides(s).length;
            return '<button class="sayset' + (s.id === cur ? ' on' : '') + '" data-set="' + s.id + '"><span class="ic" aria-hidden="true">' + s.icon + '</span><span class="t" dir="rtl" lang="he">' + esc(s.he) + '</span><span class="e">' + esc(s.en) + '</span><span class="small muted">' + s.items.length + (s.items.length === 1 ? ' item' : ' items') + '</span></button>';
          }).join('') + '</div>' +
          '<div class="panel sayreader"><div class="spread" style="gap:10px;flex-wrap:wrap"><div><h2 style="margin:0" dir="rtl" lang="he">' + esc(set.he) + '</h2><div class="small muted">' + esc(set.en) + ' · ' + esc(set.sub || '') + '</div></div>' +
          '<div class="rowx"><button class="btn gold" id="sayGo">▶ Say together</button>' + (canProject ? '<button class="btn" id="sayProj">📽 Show on the projector</button>' : '') + '</div></div>' +
          '<ol class="saylist" style="--sayfont:' + (FONTS[p.font] || FONTS.round) + ';--saysize:' + p.size + '">' + set.items.map(function (it, k) {
            var body = it.parts ? it.parts.map(function (pt, j) { return '<p dir="rtl" lang="he">' + esc(pt) + '</p>' + (it.adds && it.adds[j] ? it.adds[j].map(function (a) { return '<p class="add" dir="rtl" lang="he"><b>' + esc(a[0]) + ':</b> ' + esc(a[1]) + '</p>'; }).join('') : ''); }).join('') : '<p dir="rtl" lang="he">' + esc(it.he) + '</p>';
            return '<li><div class="sayhd"><b class="say-n" dir="rtl">' + esc(it.n) + '</b><span>' + esc(it.en) + '</span><span class="small muted grow" style="text-align:end">' + (it.src ? '<span dir="rtl">' + esc(it.src) + '</span>' : esc(it.when || '')) + '</span><button class="btn sm ghost" data-from="' + k + '" aria-label="Say from here">▶</button></div>' + body + '</li>';
          }).join('') + '</ol>' +
          (cur !== 'p12' ? '<p class="small muted" style="margin:12px 0 0">Nusach Chabad, from the Alter Rebbe’s siddur. Shehakol with <span dir="rtl">נִהְיָה</span> (Hayom Yom, 12 Sivan).</p>' : '') + '</div>';
        $$('[data-set]', el).forEach(function (b) { b.onclick = function () { cur = A.saySetOpen = b.dataset.set; draw(); }; });
        $$('#sfont [data-f]', el).forEach(function (b) { b.onclick = function () { p.font = b.dataset.f; savePrefs(p); draw(); }; });
        $('#sminus', el).onclick = function () { p.size = Math.max(0.7, Math.round((p.size - 0.15) * 100) / 100); savePrefs(p); draw(); };
        $('#splus', el).onclick = function () { p.size = Math.min(2, Math.round((p.size + 0.15) * 100) / 100); savePrefs(p); draw(); };
        // ▶ from an item: start the slides there
        var firstSlide = function (k) { var S = slides(set), it = set.items[k]; return Math.max(0, S.findIndex(function (s) { return s.it === it; })); };
        $$('[data-from]', el).forEach(function (b) { b.onclick = function () { sayFull(cur, firstSlide(+b.dataset.from), false); }; });
        $('#sayGo', el).onclick = function () { sayFull(cur, 0, false); };
        if ($('#sayProj', el)) $('#sayProj', el).onclick = function () { sayFull(cur, 0, true); A.note('On the projector screen now — move along from here'); };
      }
      draw();
    }
  };
})();
