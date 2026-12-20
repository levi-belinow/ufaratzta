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
    root.style.setProperty('--b1', t.b1); root.style.setProperty('--b2', t.b2); root.style.setProperty('--acc', t.acc);
    var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = t.b1;
    applyMode();
  }
  if (window.matchMedia) try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyMode); } catch (e) { }
  applyMode();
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
  function tone(f, t, d, type, vol, f2) {
    var c = S.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.05);
  }
  var N = { C4: 261.6, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, A5: 880, C6: 1046.5, E6: 1318.5 };
  S.play = function (name) {
    if (!S.on || !S.ready()) return;
    var t = S.ctx.currentTime;
    switch (name) {
      case 'open': tone(N.C5, t, 0.12, 'triangle', 0.14); tone(N.E5, t + 0.08, 0.12, 'triangle', 0.14); tone(N.G5, t + 0.16, 0.25, 'triangle', 0.16); break;
      case 'tick': tone(1400, t, 0.05, 'square', 0.05); break;
      case 'close': tone(N.G4, t, 0.15, 'sawtooth', 0.06, 300); tone(200, t + 0.12, 0.25, 'triangle', 0.12); break;
      case 'reveal': [N.C5, N.E5, N.G5, N.C6].forEach(function (f, i) { tone(f, t + i * 0.09, 0.35, 'triangle', 0.16); }); tone(N.E6, t + 0.4, 0.6, 'sine', 0.1); break;
      case 'coin': tone(N.A5, t, 0.08, 'square', 0.08); tone(N.E6, t + 0.08, 0.3, 'square', 0.08); break;
      case 'minus': tone(220, t, 0.25, 'sawtooth', 0.08, 140); break;
      case 'scan': tone(N.E6, t, 0.06, 'sine', 0.1); break;
      case 'board': tone(N.G4, t, 0.1, 'triangle', 0.12); tone(N.C5, t + 0.1, 0.1, 'triangle', 0.12); tone(N.E5, t + 0.2, 0.3, 'triangle', 0.14); break;
      case 'spin': tone(900 + Math.random() * 300, t, 0.04, 'square', 0.04); break;
      case 'ding': tone(N.C6, t, 0.5, 'sine', 0.18); tone(N.G5, t, 0.5, 'triangle', 0.08); break;
      case 'fanfare':
        [[N.C5, 0, 0.18], [N.C5, 0.18, 0.12], [N.C5, 0.3, 0.12], [N.E5, 0.42, 0.3], [N.C5, 0.72, 0.18], [N.E5, 0.9, 0.18], [N.G5, 1.08, 0.7]].forEach(function (n) { tone(n[0], t + n[1], n[2] + 0.05, 'triangle', 0.17); tone(n[0] / 2, t + n[1], n[2] + 0.05, 'sine', 0.08); });
        break;
    }
  };
})();
