/* Colour themes (shared by the whole school) and light/dark (per device). */
(function () {
  'use strict';
  var P = {
    royal: { name: 'Royal', b1: '#4338CA', b2: '#2563EB', acc: '#FFC233' },
    grape: { name: 'Grape', b1: '#6D28D9', b2: '#C026D3', acc: '#FDE047' },
    ocean: { name: 'Ocean', b1: '#075985', b2: '#0EA5E9', acc: '#FBBF24' },
    sunset: { name: 'Sunset', b1: '#C2410C', b2: '#E11D48', acc: '#FDE68A' },
    berry: { name: 'Berry', b1: '#9D174D', b2: '#6D28D9', acc: '#FCD34D' },
    mint: { name: 'Mint', b1: '#047857', b2: '#0891B2', acc: '#FDE047' },
    midnight: { name: 'Midnight', b1: '#111827', b2: '#4338CA', acc: '#22D3EE' },
    lubavitch: { name: 'Lubavitch blue', b1: '#1C3FAA', b2: '#2B6BE0', acc: '#FFC233' }
  };
  var root = document.documentElement;
  function pal(s) { return s && s.palette === 'custom' && s.custom ? s.custom : (P[s && s.palette] || P.royal); }
  function getMode() { try { return localStorage.getItem('ufz-mode') || 'light'; } catch (e) { return 'light'; } }
  function setMode(m) { try { localStorage.setItem('ufz-mode', m); } catch (e) { } applyMode(); }
  function applyMode() {
    var m = getMode(), dark = m === 'dark' || (m === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.mode = dark ? 'dark' : 'light';
  }
  function apply(s) {
    var t = pal(s);
    try { localStorage.setItem('ufz-pal', JSON.stringify(t)); } catch (e) { }
    root.style.setProperty('--b1', t.b1); root.style.setProperty('--b2', t.b2); root.style.setProperty('--acc', t.acc);
    var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = t.b1;
    applyMode();
  }
  if (window.matchMedia) try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyMode); } catch (e) { }
  applyMode();
  // the last colours this device used, straight away, so nothing changes colour once the school's settings arrive
  try { var c = JSON.parse(localStorage.getItem('ufz-pal') || 'null'); if (c && c.b1) { root.style.setProperty('--b1', c.b1); root.style.setProperty('--b2', c.b2); root.style.setProperty('--acc', c.acc); } } catch (e) { }
  window.Theme = { P: P, apply: apply, pal: pal, getMode: getMode, setMode: setMode };
})();

/* Sound effects made in the browser (no files). Browsers only allow sound after a click on the page. */
(function () {
  'use strict';
  var S = window.Snd = { ctx: null, on: true };
  try { S.on = localStorage.getItem('ufz-sound') !== 'off'; } catch (e) { }
  S.set = function (v) { S.on = v; try { localStorage.setItem('ufz-sound', v ? 'on' : 'off'); } catch (e) { } if (v) S.wake(); };
  S.wake = function () {
    try {
      if (!S.ctx) S.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (S.ctx.state === 'suspended') S.ctx.resume();
    } catch (e) { }
  };
  S.ready = function () { return !!(S.ctx && S.ctx.state === 'running'); };
  addEventListener('pointerdown', function () { if (S.on) S.wake(); }, true);
  addEventListener('keydown', function () { if (S.on) S.wake(); }, true);
  function tone(f, t, d, type, vol, f2, a) {
    var c = S.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.18, t + (a || 0.012)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(S.out()); o.start(t); o.stop(t + d + 0.05); return o;
  }
  var nbuf = null;
  function noise(t, d, vol, type, f0, f1, q) {
    var c = S.ctx; if (!nbuf) { nbuf = c.createBuffer(1, c.sampleRate, c.sampleRate); var x = nbuf.getChannelData(0); for (var i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
    var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = nbuf; f.type = type || 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, d / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(f); f.connect(g); g.connect(S.out()); src.start(t, Math.random() * 0.5); src.stop(t + d + 0.05);
  }
  // a soft limiter so sounds never get harsh
  S.out = function () { if (!S._out) { var c = S.ctx, k = c.createDynamicsCompressor(); k.threshold.value = -10; k.ratio.value = 4; k.connect(c.destination); S._out = k; } return S._out; };
  function bell(f, t, v) { tone(f, t, 0.9, 'sine', v); tone(f * 2.76, t, 0.35, 'sine', v * 0.3); }
  function xylo(f, t, v) { tone(f, t, 0.28, 'sine', v, null, 0.003); tone(f * 4, t, 0.06, 'sine', v * 0.25, null, 0.002); }
  var N = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880, B5: 987.8, C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568 };
  S.play = function (name) {
    if (!S.on || !S.ready()) return;
    var t = S.ctx.currentTime + 0.01;
    switch (name) {
      case 'open':    // a new question: whoosh up, then a bubbly pop and a chime
        noise(t, 0.32, 0.12, 'bandpass', 500, 4000, 0.8);
        tone(500, t + 0.24, 0.12, 'sine', 0.18, 1100); bell(N.G5, t + 0.32, 0.12); bell(N.C6, t + 0.4, 0.12); break;
      case 'tick': tone(1600, t, 0.04, 'square', 0.045); noise(t, 0.03, 0.06, 'highpass', 5000); break;
      case 'close':   // time's up: a cartoon "boing" and a ding-dong
        var o = tone(420, t, 0.45, 'sine', 0.16, 160); var l = S.ctx.createOscillator(), lg = S.ctx.createGain(); l.frequency.value = 14; lg.gain.value = 35; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.5);
        bell(N.E5, t + 0.42, 0.16); bell(N.C5, t + 0.72, 0.16); break;
      case 'reveal':  // a short drumroll, then "ta-da!"
        for (var i = 0; i < 12; i++) noise(t + i * 0.045, 0.05, 0.05 + i * 0.006, 'bandpass', 1800, null, 0.8);
        [N.C5, N.E5, N.G5, N.C6].forEach(function (f) { tone(f, t + 0.58, 0.7, 'sawtooth', 0.035); tone(f, t + 0.58, 0.8, 'triangle', 0.07); });
        tone(N.G4, t + 0.48, 0.1, 'triangle', 0.08); bell(N.E6, t + 0.62, 0.08); bell(N.G6, t + 0.72, 0.06); break;
      case 'coin': tone(N.B5, t, 0.08, 'square', 0.07); tone(N.E6, t + 0.08, 0.32, 'square', 0.07); break;
      case 'minus':   // a playful "wah-wah"
        [[N.G4, 0], [N.F4 * 0.97, 0.28], [N.E4 * 0.95, 0.56]].forEach(function (n, k) { var w = tone(n[0], t + n[1], k === 2 ? 0.6 : 0.26, 'sawtooth', 0.06, k === 2 ? n[0] * 0.85 : null); });
        break;
      case 'scan': tone(N.E6, t, 0.06, 'sine', 0.1); tone(N.G6, t + 0.05, 0.08, 'sine', 0.07); break;
      case 'board':   // swoosh and a happy xylophone run
        noise(t, 0.35, 0.1, 'bandpass', 3000, 400, 0.7);
        [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6].forEach(function (f, k) { xylo(f, t + 0.18 + k * 0.06, 0.16); }); bell(N.E6, t + 0.6, 0.08); break;
      case 'fire':    // someone's on a streak: a fiery whoosh up, a crackle, and a bright three-note "yeah!"
        noise(t, 0.55, 0.14, 'bandpass', 300, 5000, 0.9); noise(t + 0.1, 0.5, 0.05, 'highpass', 4000);
        for (var j = 0; j < 7; j++) noise(t + 0.15 + j * 0.06 + Math.random() * 0.03, 0.025, 0.06, 'highpass', 3000);
        tone(220, t, 0.5, 'sawtooth', 0.04, 880);
        [N.E5, N.G5, N.C6].forEach(function (f, k) { tone(f, t + 0.5 + k * 0.1, 0.22, 'square', 0.05); tone(f, t + 0.5 + k * 0.1, 0.3, 'triangle', 0.1); });
        bell(N.G6, t + 0.82, 0.07); break;
      case 'spin': tone(900 + Math.random() * 300, t, 0.04, 'square', 0.04); break;
      case 'ding': bell(N.C6, t, 0.2); bell(N.G6, t + 0.08, 0.1); break;
      case 'fanfare': // the winners: trumpet-ish fanfare with sparkles
        [[N.G4, 0, 0.16], [N.C5, 0.16, 0.16], [N.E5, 0.32, 0.16], [N.G5, 0.48, 0.4], [N.E5, 0.92, 0.16], [N.G5, 1.08, 0.9]].forEach(function (n) {
          tone(n[0], t + n[1], n[2] + 0.06, 'sawtooth', 0.05); tone(n[0], t + n[1], n[2] + 0.08, 'triangle', 0.1); tone(n[0] / 2, t + n[1], n[2] + 0.08, 'sine', 0.06);
        });
        [N.C6, N.E6, N.G6].forEach(function (f, k) { bell(f, t + 1.1 + k * 0.1, 0.07); }); noise(t + 1.08, 1.2, 0.05, 'highpass', 6000); break;
    }
  };
})();
