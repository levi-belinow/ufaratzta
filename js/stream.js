/* Songs from YouTube (and YouTube Music), Spotify and SoundCloud, played through each service's own player.
   A song is kept as an id: yt:VIDEO, ytl:PLAYLIST, sp:track:ID (or sp:playlist: / sp:album: / sp:episode:), sc:URL.
   The player has to stay visible while it plays (the services' rules), so it sits small in a corner. */
(function () {
  'use strict';
  var NAMES = { yt: 'YouTube', ytl: 'YouTube', sp: 'Spotify', sc: 'SoundCloud' };
  var box = null, kind = null, cur = null, vol = 0.7, loaders = {}, yt = null, ytReadyP = null, sp = null, spPos = null, scw = null, fadeT = null;

  /* ---------- links ---------- */
  function parse(raw) {
    var s = String(raw || '').trim(); if (!s) return null;
    var m = s.match(/^spotify:(track|playlist|album|episode):([A-Za-z0-9]+)/);
    if (m) return { id: 'sp:' + m[1] + ':' + m[2], kind: 'sp', url: 'https://open.spotify.com/' + m[1] + '/' + m[2] };
    var u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
    var h = u.hostname.replace(/^(www|m)\./, ''), p = u.pathname;
    if (h === 'youtu.be') { var v1 = p.split('/')[1]; if (/^[\w-]{6,}$/.test(v1)) return { id: 'yt:' + v1, kind: 'yt', url: s, start: tsec(u.searchParams.get('t')) }; }
    if (/(^|\.)youtube\.com$/.test(h) || h === 'youtube-nocookie.com') {
      var v = u.searchParams.get('v') || (p.match(/^\/(?:shorts|embed|live|v)\/([\w-]{6,})/) || [])[1], list = u.searchParams.get('list');
      if (v) return { id: 'yt:' + v, kind: 'yt', url: s, start: tsec(u.searchParams.get('t') || u.searchParams.get('start')) };
      if (list) return { id: 'ytl:' + list, kind: 'yt', url: s };
    }
    if (h === 'open.spotify.com' || h === 'play.spotify.com') {
      var sm = p.match(/\/(track|playlist|album|episode)\/([A-Za-z0-9]+)/);
      if (sm) return { id: 'sp:' + sm[1] + ':' + sm[2], kind: 'sp', url: 'https://open.spotify.com/' + sm[1] + '/' + sm[2] };
    }
    if (h === 'soundcloud.com' || h === 'on.soundcloud.com' || h === 'snd.sc') {
      if (p.split('/').filter(Boolean).length >= (h === 'soundcloud.com' ? 2 : 1)) return { id: 'sc:' + u.origin.replace('://m.', '://') + p.replace(/\/$/, ''), kind: 'sc', url: s };
    }
    return null;
  }
  function tsec(t) { if (!t) return 0; if (/^\d+$/.test(t)) return +t; var m = String(t).match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; }
  function kindOf(id) { var k = String(id || '').split(':')[0]; return NAMES[k] ? (k === 'ytl' ? 'yt' : k) : null; }
  function isStream(id) { return !!kindOf(id); }
  function linkOf(id) {
    var k = String(id).split(':')[0], rest = String(id).slice(k.length + 1);
    if (k === 'yt') return 'https://www.youtube.com/watch?v=' + rest;
    if (k === 'ytl') return 'https://www.youtube.com/playlist?list=' + rest;
    if (k === 'sp') { var a = rest.split(':'); return 'https://open.spotify.com/' + a[0] + '/' + a[1]; }
    if (k === 'sc') return rest;
    return '';
  }
  // the song's title, from the service (when it allows it)
  function title(id) {
    var url = linkOf(id), k = kindOf(id), api = k === 'sp' ? 'https://open.spotify.com/oembed?url=' : k === 'sc' ? 'https://soundcloud.com/oembed?format=json&url=' : 'https://www.youtube.com/oembed?format=json&url=';
    return fetch(api + encodeURIComponent(url)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { return String(j.title || '').slice(0, 120); }).catch(function () { return ''; });
  }

  /* ---------- the little visible player ---------- */
  function ui() {
    if (!box) {
      box = document.createElement('div'); box.className = 'streambox'; box.hidden = true;
      box.innerHTML = '<div class="sbhead"><span class="sbk"></span><span class="sbt" dir="auto"></span><button type="button" class="sbx" aria-label="Stop the music">✕</button></div><div class="sbp" data-k="yt"></div><div class="sbp" data-k="sp"></div><div class="sbp" data-k="sc"></div>';
      document.body.appendChild(box);
      box.querySelector('.sbx').onclick = function () { if (window.Music) Music.stop(); else stop(0); };
    }
    return box;
  }
  function show(k, name) {
    var b = ui(); b.hidden = false; b.dataset.k = k;
    b.querySelector('.sbk').textContent = (k === 'yt' ? '▶ ' : k === 'sp' ? '● ' : '☁ ') + NAMES[k];
    b.querySelector('.sbt').textContent = name || '';
    Array.prototype.forEach.call(b.querySelectorAll('.sbp'), function (d) { d.hidden = d.dataset.k !== k; });
    return b.querySelector('.sbp[data-k="' + k + '"]');
  }
  function script(key, src, ready) {
    if (loaders[key]) return loaders[key];
    loaders[key] = new Promise(function (res, rej) {
      ready(res);
      var s = document.createElement('script'); s.src = src; s.async = true; s.onerror = function () { delete loaders[key]; rej(new Error(NAMES[key] + ' didn’t load')); }; document.head.appendChild(s);
      setTimeout(function () { rej(new Error(NAMES[key] + ' is taking too long')); }, 20000);
    });
    return loaders[key];
  }

  /* ---------- YouTube ---------- */
  function ytApi() { return script('yt', 'https://www.youtube.com/iframe_api', function (res) { if (window.YT && YT.Player) return res(); var pv = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = function () { if (pv) try { pv(); } catch (e) { } res(); }; }); }
  function playYT(id, o) {
    var holder = show('yt', o.name), list = /^ytl:/.test(id), ref = id.replace(/^ytl?:/, '');
    return ytApi().then(function () {
      if (yt && ytReadyP) return ytReadyP.then(function () {
        if (list) yt.loadPlaylist({ list: ref, listType: 'playlist' }); else yt.loadVideoById({ videoId: ref, startSeconds: o.start || 0 });
        yt.setVolume(Math.round(vol * 100)); yt.playVideo();
      });
      var d = document.createElement('div'); holder.appendChild(d);
      ytReadyP = new Promise(function (res) {
        yt = new YT.Player(d, {
          width: 200, height: 200, videoId: list ? undefined : ref,
          playerVars: Object.assign({ autoplay: 1, controls: 0, playsinline: 1, rel: 0, start: Math.floor(o.start || 0) }, list ? { listType: 'playlist', list: ref } : {}),
          events: {
            onReady: function (e) { e.target.setVolume(Math.round(vol * 100)); e.target.playVideo(); res(); },
            onStateChange: function (e) {
              if (e.data !== 0 || !cur || cur.kind !== 'yt') return;   // ended
              if (cur.loop) { if (/^ytl:/.test(cur.id)) yt.playVideoAt(0); else { yt.seekTo(cur.start || 0, true); yt.playVideo(); } }
              else ended();
            },
            onError: function () { if (cur && cur.kind === 'yt') { failed('This YouTube video can’t be played on other sites.'); } }
          }
        });
      });
      return ytReadyP;
    });
  }

  /* ---------- Spotify ---------- */
  function spApi() { return script('sp', 'https://open.spotify.com/embed/iframe-api/v1', function (res) { if (window.__spApi) return res(window.__spApi); var pv = window.onSpotifyIframeApiReady; window.onSpotifyIframeApiReady = function (api) { window.__spApi = api; if (pv) try { pv(api); } catch (e) { } res(api); }; }); }
  function playSP(id, o) {
    var holder = show('sp', o.name), a = id.split(':'), uri = 'spotify:' + a[1] + ':' + a[2];
    return spApi().then(function (api) {
      if (sp) { sp.loadUri(uri); setTimeout(function () { try { sp.play(); if (o.start) sp.seek(o.start); } catch (e) { } }, 600); return; }
      var d = document.createElement('div'); holder.appendChild(d);
      return new Promise(function (res) {
        api.createController(d, { uri: uri, width: 300, height: 80 }, function (c) {
          sp = c;
          c.addListener('ready', function () { try { c.play(); if (o.start) c.seek(o.start); } catch (e) { } res(); });
          c.addListener('playback_update', function (e) {
            spPos = e && e.data; if (!spPos || !cur || cur.kind !== 'sp' || !spPos.duration) return;
            if (!spPos.isPaused && spPos.position >= spPos.duration - 400) { if (cur.loop) { c.seek(cur.start || 0); c.resume(); } else ended(); }
          });
        });
        setTimeout(res, 8000);
      });
    });
  }

  /* ---------- SoundCloud ---------- */
  function scApi() { return script('sc', 'https://w.soundcloud.com/player/api.js', function (res) { var t = setInterval(function () { if (window.SC && SC.Widget) { clearInterval(t); res(); } }, 100); }); }
  function playSC(id, o) {
    var holder = show('sc', o.name), url = id.slice(3);
    return scApi().then(function () {
      return new Promise(function (res) {
        function go() { scw.setVolume(Math.round(vol * 100)); if (o.start) scw.seekTo(o.start * 1000); scw.play(); res(); }
        if (scw) { scw.load(url, { auto_play: true, visual: false, callback: go }); return; }
        var f = document.createElement('iframe'); f.width = '300'; f.height = '166'; f.allow = 'autoplay'; f.title = 'SoundCloud player'; f.style.border = '0';
        f.src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(url) + '&auto_play=true&visual=false&show_comments=false&show_reposts=false&hide_related=true';
        holder.appendChild(f); scw = SC.Widget(f);
        scw.bind(SC.Widget.Events.READY, go);
        scw.bind(SC.Widget.Events.FINISH, function () { if (!cur || cur.kind !== 'sc') return; if (cur.loop) { scw.seekTo((cur.start || 0) * 1000); scw.play(); } else ended(); });
        scw.bind(SC.Widget.Events.ERROR, function () { if (cur && cur.kind === 'sc') failed('That SoundCloud track can’t be played here.'); });
        setTimeout(res, 8000);
      });
    });
  }

  /* ---------- playing and stopping ---------- */
  function pauseAll(except) {
    try { if (yt && except !== 'yt' && yt.pauseVideo) yt.pauseVideo(); } catch (e) { }
    try { if (sp && except !== 'sp') sp.pause(); } catch (e) { }
    try { if (scw && except !== 'sc') scw.pause(); } catch (e) { }
  }
  function play(id, o) {
    o = o || {}; var k = kindOf(id); if (!k) return Promise.reject(new Error('not a link'));
    clearInterval(fadeT); pauseAll(k);
    cur = { id: id, kind: k, loop: !!o.loop, start: +o.start || 0, name: o.name || '', onEnd: o.onEnd, t0: Date.now() };
    var p = k === 'yt' ? playYT(id, o) : k === 'sp' ? playSP(id, o) : playSC(id, o);
    return p.catch(function (e) { failed(e && e.message); throw e; });
  }
  function ended() { var c = cur; cur = null; if (box) box.hidden = true; if (c && c.onEnd) c.onEnd(); }
  function failed(msg) { if (window.App && App.note) App.note(msg || 'That song couldn’t be played'); ended(); }
  function stop(sec) {
    if (!cur) { pauseAll(); if (box) box.hidden = true; return; }
    var c = cur; cur = null; clearInterval(fadeT);
    var steps = Math.max(1, Math.round((sec == null ? 0.8 : sec) * 10)), n = 0;
    if (c.kind === 'sp' || steps === 1) { pauseAll(); if (box) box.hidden = true; return; }
    fadeT = setInterval(function () {   // fade out, then pause
      n++; var v = Math.round(vol * 100 * (1 - n / steps));
      try { if (c.kind === 'yt' && yt) yt.setVolume(v); if (c.kind === 'sc' && scw) scw.setVolume(v); } catch (e) { }
      if (n >= steps) { clearInterval(fadeT); if (!cur) { pauseAll(); if (box) box.hidden = true; } setVol(vol); }
    }, 100);
  }
  function setVol(v) {
    vol = Math.max(0, Math.min(1, +v || 0));
    try { if (yt && yt.setVolume) yt.setVolume(Math.round(vol * 100)); } catch (e) { }
    try { if (scw) scw.setVolume(Math.round(vol * 100)); } catch (e) { }
    try { if (sp && cur && cur.kind === 'sp') { if (vol === 0) sp.pause(); } } catch (e) { }
  }
  function position() {
    if (!cur) return null;
    try { if (cur.kind === 'yt' && yt && yt.getCurrentTime) return { key: cur.id, at: yt.getCurrentTime() }; } catch (e) { }
    if (cur.kind === 'sp' && spPos) return { key: cur.id, at: spPos.position / 1000 };
    return { key: cur.id, at: (Date.now() - cur.t0) / 1000 };
  }

  window.Stream = { ytApi: ytApi, parse: parse, isStream: isStream, kindOf: kindOf, name: function (id) { return NAMES[String(id).split(':')[0]] || ''; }, link: linkOf, title: title, play: play, stop: stop, setVol: setVol, position: position, playing: function () { return !!cur; } };
})();
