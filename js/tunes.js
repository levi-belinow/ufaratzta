/* GishmaCard's own built-in music, composed here and played by the browser (no files, nothing to download).
   Each tune is rendered once into an audio buffer and handed to the music player like any uploaded song. */
(function () {
  'use strict';
  var NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(s) { if (typeof s === "number") return s; var m = /^([A-G])([#b]?)(-?\d)$/.exec(s); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
  function hz(n) { return 440 * Math.pow(2, ((typeof n === 'string' ? midi(n) : n) - 69) / 12); }

  /* a small studio: instruments that write into an OfflineAudioContext */
  function Studio(c) {
    var s = this; s.c = c;
    s.out = c.createDynamicsCompressor(); s.out.threshold.value = -14; s.out.ratio.value = 3; s.out.attack.value = 0.005; s.out.release.value = 0.2;
    var master = c.createGain(); master.gain.value = 0.9; s.out.connect(master); master.connect(c.destination);
    var len = Math.floor(c.sampleRate * 1.3), ir = c.createBuffer(2, len, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    s.rev = c.createConvolver(); s.rev.buffer = ir; var wet = c.createGain(); wet.gain.value = 0.2; s.rev.connect(wet); wet.connect(s.out);
    var nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); for (var j = 0; j < nd.length; j++) nd[j] = Math.random() * 2 - 1; s.noiseBuf = nb;
  }
  Studio.prototype.bus = function (vol, pan, reverb) {
    var c = this.c, g = c.createGain(); g.gain.value = vol;
    var p = c.createStereoPanner ? c.createStereoPanner() : null; if (p) { p.pan.value = pan || 0; g.connect(p); p.connect(this.out); } else g.connect(this.out);
    if (reverb) { var r = c.createGain(); r.gain.value = reverb; g.connect(r); r.connect(this.rev); }
    return g;
  };
  function env(g, t, a, peak, hold, rel) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  }
  Studio.prototype.osc = function (type, f, t, dur, peak, out, a, rel, detune) {
    var c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (detune) o.detune.value = detune;
    env(g, t, a || 0.008, peak, Math.max(0, dur - (a || 0.008)), rel || 0.08); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + (rel || 0.08) + 0.05); return o;
  };
  Studio.prototype.noise = function (t, dur, peak, out, type, freq, q) {
    var c = this.c, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = this.noiseBuf;
    f.type = type || 'highpass'; f.frequency.value = freq || 6000; if (q) f.Q.value = q;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); src.connect(f); f.connect(g); g.connect(out);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02); return f;
  };
  // instruments
  Studio.prototype.lead = function (t, n, d, v) { var f = hz(n), o = this.c.createBiquadFilter(); o.type = 'lowpass'; o.frequency.value = 3200; o.connect(this.L); this.osc('square', f, t, d * 0.92, v || 0.5, o, 0.006, 0.07); this.osc('triangle', f * 2, t, d * 0.9, (v || 0.5) * 0.35, o, 0.006, 0.07); };
  Studio.prototype.bell = function (t, n, v) { var f = hz(n); this.osc('sine', f, t, 0.02, v || 0.5, this.B, 0.002, 0.9); this.osc('sine', f * 2.756, t, 0.01, (v || 0.5) * 0.35, this.B, 0.002, 0.35); this.osc('sine', f * 5.4, t, 0.01, (v || 0.5) * 0.12, this.B, 0.002, 0.15); };
  Studio.prototype.pluck = function (t, n, v) { var f = hz(n); this.osc('triangle', f, t, 0.03, v || 0.5, this.P, 0.003, 0.28); this.osc('square', f, t, 0.01, (v || 0.5) * 0.18, this.P, 0.003, 0.12); };
  Studio.prototype.bass = function (t, n, d, v) { var f = hz(n), lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.connect(this.Bs); this.osc('triangle', f, t, d * 0.85, v || 0.8, lp, 0.005, 0.06); this.osc('square', f, t, d * 0.85, (v || 0.8) * 0.3, lp, 0.005, 0.06); };
  Studio.prototype.pad = function (t, notes, d, v) {
    var s = this, lp = s.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.connect(s.Pd);
    notes.forEach(function (n) { var f = hz(n); s.osc('sawtooth', f, t, d, (v || 0.35) / notes.length, lp, 0.25, 0.4, -7); s.osc('sawtooth', f, t, d, (v || 0.35) / notes.length, lp, 0.25, 0.4, 7); });
  };
  Studio.prototype.kick = function (t, v) { var c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); g.gain.setValueAtTime(v || 1, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(this.D); o.start(t); o.stop(t + 0.32); };
  Studio.prototype.snare = function (t, v) { this.noise(t, 0.16, (v || 0.6) * 0.8, this.D, 'bandpass', 1900, 0.7); this.osc('triangle', 190, t, 0.03, (v || 0.6) * 0.5, this.D, 0.002, 0.07); };
  Studio.prototype.clap = function (t, v) { for (var k = 0; k < 3; k++) this.noise(t + k * 0.011, 0.09 + k * 0.02, (v || 0.6) * (k === 2 ? 0.9 : 0.5), this.D, 'bandpass', 1500, 1.2); };
  Studio.prototype.hat = function (t, v, open) { this.noise(t, open ? 0.2 : 0.045, v || 0.25, this.H, 'highpass', 7500); };
  Studio.prototype.crash = function (t, v) { this.noise(t, 1.4, v || 0.35, this.H, 'highpass', 4500); };
  Studio.prototype.tick = function (t, hi, v) { this.noise(t, 0.025, v || 0.5, this.T, 'bandpass', hi ? 3600 : 2400, 4); this.osc('sine', hi ? 2000 : 1500, t, 0.005, (v || 0.5) * 0.35, this.T, 0.001, 0.03); };
  function mix(s) {   // channel levels
    s.L = s.bus(0.13, 0.12, 0.35); s.B = s.bus(0.12, -0.2, 0.6); s.P = s.bus(0.16, -0.12, 0.3); s.Bs = s.bus(0.32, 0, 0);
    s.Pd = s.bus(0.12, 0, 0.5); s.D = s.bus(0.55, 0, 0.05); s.H = s.bus(0.22, 0.25, 0); s.T = s.bus(0.32, 0.18, 0.1);
  }
  var CH = { C: ['C4', 'E4', 'G4'], Am: ['A3', 'C4', 'E4'], F: ['F3', 'A3', 'C4'], G: ['G3', 'B3', 'D4'], Dm: ['D4', 'F4', 'A4'], E: ['E3', 'G#3', 'B3'], Em: ['E3', 'G3', 'B3'] };
  var ROOT = { C: 'C2', Am: 'A1', F: 'F1', G: 'G1', Dm: 'D2', E: 'E2', Em: 'E2' };
  function up(n, k) { return midi(n) + 12 * (k || 1); }

  /* ---------- the tunes ---------- */
  var SONGS = {
    // a short, happy "game show" welcome — plays once
    opening: { name: 'Bruchim Habaim (welcome)', bpm: 140, bars: 3.9, loop: false, write: function (s, b) {
      var e = b / 2, x = b / 4, chords = ['C', 'Am', 'F', 'G'];
      ['C5', 'E5', 'G5', 'C6'].forEach(function (n, i) { s.lead(i * x, n, x, 0.5); });
      s.lead(4 * x, 'C6', b * 1.4, 0.55); s.crash(0, 0.3);
      var mel = [['A5', 4, 1], ['G5', 5, 1], ['E5', 6, 1], ['G5', 7, 1], ['F5', 8, 1], ['A5', 9, 1], ['C6', 10, 1], ['A5', 11, 1], ['G5', 12, 2], ['E5', 14, 1], ['G5', 15, 1]];
      mel.forEach(function (m) { s.lead(m[1] * e + b * 0, m[0], m[2] * e, 0.45); });
      ['D5', 'E5', 'G5', 'B5'].forEach(function (n, i) { s.lead(b * 12 + i * x, n, x, 0.5); });
      s.lead(b * 13, 'C6', b * 3, 0.55); s.pad(b * 13, ['C4', 'E4', 'G4', 'C5'], b * 3, 0.5);
      ['C6', 'D6', 'E6', 'G6', 'A6', 'C7'].forEach(function (n, i) { s.bell(b * 13 + i * 0.07, n, 0.35); });
      for (var bar = 0; bar < 4; bar++) {
        var ch = chords[bar];
        for (var q = 0; q < 4; q++) {
          var t = (bar * 4 + q) * b; if (bar === 3 && q > 0) break;
          s.bass(t, q % 2 ? up(ROOT[ch]) : ROOT[ch], e * 1.6, 0.8); s.kick(t, q % 2 ? 0.6 : 0.9);
          if (q % 2) s.clap(t, 0.55); s.hat(t + e, 0.25);
          if (bar > 0) CH[ch].forEach(function (n, k) { s.pluck(t + k * x * 0.5, up(n), 0.22); });
        }
      }
      s.bass(b * 13, 'C2', b * 2.5, 0.9); s.kick(b * 13, 1); s.crash(b * 13, 0.35);
      // soft chords underneath so the jingle flows instead of stopping between notes
      s.pad(0, ['C4', 'E4', 'G4'], 4 * b, 0.42); s.pad(4 * b, ['A3', 'C4', 'E4'], 4 * b, 0.42); s.pad(8 * b, ['F3', 'A3', 'C4'], 4 * b, 0.42); s.pad(12 * b, ['G3', 'B3', 'D4'], b, 0.42);
    } },
    // while classes get ready — light and happy, loops
    lobby: { name: 'Get ready (happy loop)', bpm: 116, bars: 8, loop: true, write: function (s, b) {
      var e = b / 2, prog = ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'], arp = [0, 1, 2, 3, 2, 1, 0, 2];
      var motif = [[['E5', 0, 1], ['G5', 1, 1], ['A5', 2, 2], ['G5', 5, 1], ['E5', 6, 2]], [['C6', 0, 1], ['B5', 1, 1], ['G5', 2, 2], ['A5', 5, 1], ['G5', 6, 2]]];
      prog.forEach(function (ch, bar) {
        var t0 = bar * 4 * b, tones = CH[ch].concat([up(CH[ch][0])]);
        arp.forEach(function (k, i) { s.pluck(t0 + i * e, up(tones[k]), i % 2 ? 0.25 : 0.32); });
        for (var q = 0; q < 4; q++) { var t = t0 + q * b; s.bass(t, q === 3 ? up(ROOT[ch]) : ROOT[ch], e * 1.3, 0.75); if (q === 3) s.bass(t + e, ROOT[ch], e * 0.8, 0.6); s.hat(t, 0.16); s.hat(t + e, 0.22); if (q % 2 === 0) s.kick(t, 0.75); else s.clap(t, 0.45); }
        if (bar % 2 === 1) motif[(bar >> 1) % 2].forEach(function (m) { s.bell(t0 - 4 * b + 2 * b + m[1] * e, m[0], 0.32); });
      });
    } },
    // during a question — tense, with a ticking clock
    think: { name: 'Thinking time (ticking)', bpm: 120, bars: 4, loop: true, write: function (s, b) {
      var e = b / 2, x = b / 4, prog = ['Am', 'F', 'Dm', 'E'];
      prog.forEach(function (ch, bar) {
        var t0 = bar * 4 * b, tones = CH[ch];
        for (var i = 0; i < 8; i++) { var t = t0 + i * e; s.tick(t, i % 2 === 0, i % 2 ? 0.42 : 0.55); s.bass(t, ROOT[ch], e * 0.55, i % 2 ? 0.45 : 0.7); }
        for (var j = 0; j < 16; j++) s.pluck(t0 + j * x, up(tones[[0, 1, 2, 1][j % 4]]), 0.12 + (bar === 3 ? j * 0.008 : 0));
        s.kick(t0, 0.55); s.kick(t0 + x * 1.3, 0.4); s.kick(t0 + 2 * b, 0.5); s.kick(t0 + 2 * b + x * 1.3, 0.35);
        s.pad(t0, tones.map(function (n) { return midi(n) - 12; }), 4 * b, 0.3);
      });
      ['E5', 'F5', 'G#5', 'B5'].forEach(function (n, i) { s.bell(3 * 4 * b + 2 * b + i * e, n, 0.25); });
    } },
    // answer shown and leaderboard — bouncy groove
    board: { name: 'Leaderboard groove', bpm: 124, bars: 4, loop: true, write: function (s, b) {
      var e = b / 2, x = b / 4, prog = ['C', 'Am', 'F', 'G'], bl = [[0, 0], [1.5, 1], [2, 0], [2.75, 2], [3.5, 1]];
      var riff = [['G5', 0], ['E5', 0.5], ['G5', 1], ['A5', 1.5], ['G5', 2.5], ['E5', 3]];
      prog.forEach(function (ch, bar) {
        var t0 = bar * 4 * b, r = ROOT[ch];
        bl.forEach(function (p) { s.bass(t0 + p[0] * b, p[1] === 1 ? up(r) : p[1] === 2 ? midi(r) + 7 : r, e * 0.9, 0.8); });
        for (var q = 0; q < 4; q++) { var t = t0 + q * b; s.kick(t, 0.8); s.hat(t + e, 0.26, q === 3); if (q % 2) s.clap(t, 0.5); }
        for (var k = 0; k < 4; k++) CH[ch].forEach(function (n) { s.pluck(t0 + k * b + e, up(n), 0.12); });
        if (bar % 2 === 0) riff.forEach(function (m) { s.lead(t0 + m[1] * b, bar === 2 ? midi(m[0]) - 2 : m[0], e * 0.8, 0.35); });
      });
    } },
    // the winners — celebration
    win: { name: 'Winners celebration', bpm: 128, bars: 8, loop: true, write: function (s, b) {
      var e = b / 2, prog = ['C', 'G', 'Am', 'F', 'C', 'F', 'G', 'C'];
      var mel = [['C5', 0, 1], ['E5', 1, 1], ['G5', 2, 2], ['C6', 4, 2], ['B5', 6, 1], ['C6', 7, 1], ['D6', 8, 2], ['C6', 10, 1], ['A5', 11, 1], ['G5', 12, 4],
        ['E5', 16, 1], ['G5', 17, 1], ['C6', 18, 2], ['A5', 20, 2], ['G5', 22, 2], ['F5', 24, 1], ['A5', 25, 1], ['G5', 26, 2], ['E5', 28, 2], ['C5', 30, 2]];
      mel.forEach(function (m) { s.lead(m[1] * b, m[0], m[2] * b * 0.95, 0.45); });
      prog.forEach(function (ch, bar) {
        var t0 = bar * 4 * b; s.pad(t0, CH[ch].map(function (n) { return up(n); }), 4 * b, 0.32);
        for (var q = 0; q < 4; q++) { var t = t0 + q * b; s.kick(t, 0.85); s.hat(t + e, 0.25); if (q % 2) s.snare(t, 0.5); s.bass(t, q % 2 ? up(ROOT[ch]) : ROOT[ch], e * 1.5, 0.75); }
        if (bar % 2 === 0) { s.crash(t0, 0.22); [0, 1, 2].forEach(function (k) { s.bell(t0 + 2 * b + k * 0.09, up(CH[ch][k], 2), 0.25); }); }
      });
    } }
  };

  var cache = {};
  function render(key, sampleRate) {
    if (cache[key]) return cache[key];
    var song = SONGS[key]; if (!song) return Promise.reject(new Error('no such tune'));
    var b = 60 / song.bpm, secs = song.bars * 4 * b + (song.loop ? 0 : 1.2), sr = sampleRate || 32000;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var c = new OAC(2, Math.ceil(secs * sr), sr), s = new Studio(c); mix(s);
    song.write(s, b);
    cache[key] = c.startRendering().then(function (buf) {
      // looping tunes: fold the tail (reverb ring-out) back onto the start so the loop is seamless
      return buf;
    });
    cache[key].catch(function () { delete cache[key]; });
    return cache[key];
  }
  window.Tunes = {
    list: Object.keys(SONGS).map(function (k) { var sg = SONGS[k]; return { id: 'bi:' + k, key: k, name: sg.name, loop: sg.loop, duration: sg.bars * 4 * 60 / sg.bpm + (sg.loop ? 0 : 1.2), builtin: true }; }),
    render: function (id, sr) { return render(String(id).replace(/^bi:/, ''), sr); },
    // what plays by default where nobody chose something else
    defaults: { welcome: { id: 'bi:opening', once: true }, lobby: { id: 'bi:lobby' }, question: { id: 'bi:think' }, reveal: { id: 'bi:board' }, board: { id: 'keep' }, end: { id: 'bi:win' } }
  };
})();
