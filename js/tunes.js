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
  // a gentle vibrato on a note
  Studio.prototype.vib = function (o, t, d, rate, depth) { var c = this.c, l = c.createOscillator(), g = c.createGain(); l.frequency.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(depth, t + 0.25); l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + d + 0.3); };
  // clarinet-like reed for the Chassidish style
  Studio.prototype.clar = function (t, n, d, v) { var c = this.c, f = hz(n), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300; lp.Q.value = 2; lp.connect(this.L); var o = this.osc('square', f, t, d * 0.94, (v || 0.5) * 0.85, lp, 0.025, 0.09); this.vib(o, t, d, 5.6, f * 0.011); var o2 = this.osc('triangle', f, t, d * 0.94, (v || 0.5) * 0.5, lp, 0.025, 0.09); this.vib(o2, t, d, 5.6, f * 0.011); };
  // 8-bit video-game sounds
  Studio.prototype.chip = function (t, n, d, v) { this.osc('square', hz(n), t, d * 0.85, (v || 0.5) * 0.55, this.C8, 0.002, 0.02); };
  Studio.prototype.chipBass = function (t, n, d, v) { this.osc('triangle', hz(n), t, d * 0.9, v || 0.8, this.Bs, 0.002, 0.02); };
  Studio.prototype.chipNoise = function (t, v, long) { this.noise(t, long ? 0.22 : 0.045, v || 0.3, this.D, long ? 'bandpass' : 'highpass', long ? 2500 : 7000, long ? 0.8 : 0); };
  // orchestra
  Studio.prototype.brass = function (t, n, d, v) { var c = this.c, f = hz(n), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.07); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.3); lp.connect(this.Br); this.osc('sawtooth', f, t, d * 0.95, (v || 0.5) * 0.6, lp, 0.03, 0.12, -6); this.osc('sawtooth', f, t, d * 0.95, (v || 0.5) * 0.6, lp, 0.03, 0.12, 6); };
  Studio.prototype.strings = function (t, notes, d, v) { var s = this, lp = s.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(s.St); notes.forEach(function (n) { var f = hz(n); [-9, 0, 9].forEach(function (dt) { var o = s.osc('sawtooth', f, t, d, (v || 0.4) / notes.length / 2, lp, 0.35, 0.5, dt); s.vib(o, t, d, 5, f * 0.004); }); }); };
  Studio.prototype.timp = function (t, n, v) { var c = this.c, o = c.createOscillator(), g = c.createGain(), f = hz(n); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.06, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); g.gain.setValueAtTime(v || 0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); o.connect(g); g.connect(this.D); o.start(t); o.stop(t + 1.15); this.noise(t, 0.08, (v || 0.9) * 0.25, this.D, 'lowpass', 400); };
  // soft mallets, tambourine and shaker
  Studio.prototype.keys = function (t, n, v, dec) { var f = hz(n); this.osc('sine', f, t, 0.02, v || 0.5, this.P, 0.004, dec || 0.5); this.osc('sine', f * 4, t, 0.01, (v || 0.5) * 0.1, this.P, 0.002, 0.12); this.osc('triangle', f * 2, t, 0.01, (v || 0.5) * 0.15, this.P, 0.003, (dec || 0.5) * 0.5); };
  Studio.prototype.tamb = function (t, v) { for (var k = 0; k < 2; k++) this.noise(t + k * 0.012, 0.07, (v || 0.25) * (k ? 0.6 : 1), this.H, 'highpass', 8500); };
  Studio.prototype.shaker = function (t, v) { this.noise(t, 0.06, v || 0.12, this.H, 'bandpass', 6000, 1); };
  function mix(s) {   // channel levels
    s.L = s.bus(0.13, 0.12, 0.35); s.B = s.bus(0.12, -0.2, 0.6); s.P = s.bus(0.16, -0.12, 0.3); s.Bs = s.bus(0.32, 0, 0);
    s.Pd = s.bus(0.12, 0, 0.5); s.D = s.bus(0.55, 0, 0.05); s.H = s.bus(0.22, 0.25, 0); s.T = s.bus(0.32, 0.18, 0.1);
    s.C8 = s.bus(0.1, 0.08, 0.08); s.Br = s.bus(0.13, -0.1, 0.4); s.St = s.bus(0.2, 0.1, 0.6);
  }
  var CH = { C: ['C4', 'E4', 'G4'], Am: ['A3', 'C4', 'E4'], F: ['F3', 'A3', 'C4'], G: ['G3', 'B3', 'D4'], Dm: ['D4', 'F4', 'A4'], E: ['E3', 'G#3', 'B3'], Em: ['E3', 'G3', 'B3'],
    A: ['A3', 'C#4', 'E4'], Gm: ['G3', 'Bb3', 'D4'], Bb: ['Bb3', 'D4', 'F4'], D: ['D4', 'F#4', 'A4'], Bm: ['B3', 'D4', 'F#4'] };
  var ROOT = { C: 'C2', Am: 'A1', F: 'F1', G: 'G1', Dm: 'D2', E: 'E2', Em: 'E2', A: 'A1', Gm: 'G1', Bb: 'Bb1', D: 'D2', Bm: 'B1' };
  // a melody written as "note/beats" ("A4/1 C#5/.5 r/1 …"; "+" plays notes together)
  function seq(s, inst, str, b, start, v) {
    var t = start || 0;
    str.replace(/\|/g, ' ').trim().split(/\s+/).forEach(function (tok) {
      var p = tok.split('/'), d = +(p[1] || 1);
      if (p[0] !== 'r') p[0].split('+').forEach(function (n) { inst(s, t * b, n, d * b, v); });
      t += d;
    });
    return t;
  }
  var I = {   // instruments in one shape: (studio, time, note, length, volume)
    clar: function (s, t, n, d, v) { s.clar(t, n, d, v); }, chip: function (s, t, n, d, v) { s.chip(t, n, d, v); }, brass: function (s, t, n, d, v) { s.brass(t, n, d, v); },
    keys: function (s, t, n, d, v) { s.keys(t, n, v, Math.min(1.4, d + 0.35)); }, bell: function (s, t, n, d, v) { s.bell(t, n, v); }, lead: function (s, t, n, d, v) { s.lead(t, n, d, v); }
  };
  // freilach "oom-pah": bass on the beat, chord in between, tambourine
  function oompah(s, prog, b, o) {
    o = o || {};
    prog.forEach(function (ch, bar) {
      for (var q = 0; q < 4; q++) {
        var t = (bar * 4 + q) * b;
        if (q % 2 === 0) { s.bass(t, q === 2 ? midi(ROOT[ch]) + 7 : ROOT[ch], b * 0.7, o.bass || 0.75); if (o.kick !== false) s.kick(t, 0.5); }
        else { CH[ch].forEach(function (n) { s.pluck(t, up(n), o.chord || 0.16); }); if (o.clap) s.clap(t, 0.35); }
        if (o.tamb !== false) { s.tamb(t + b / 2, 0.2); if (q % 2) s.tamb(t, 0.14); }
      }
    });
  }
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
    } },

    /* ================= 🎻 Chassidish: freilach clarinet, oom-pah and tambourine (A freygish) ================= */
    op_ch: { name: 'Freilach welcome', bpm: 132, bars: 4, loop: false, write: function (s, b) {
      seq(s, I.clar, 'A4/.5 C#5/.5 E5/.5 A5/.5 G5/.5 F5/.5 E5/.5 D5/.5 | C#5/1 D5/.5 E5/.5 F5/1 E5/1 | D5/.5 E5/.5 F5/.5 G5/.5 F5/.5 E5/.5 D5/.5 C#5/.5', b, 0, 0.5);
      for (var k = 0; k < 8; k++) s.clar((12 + k / 8) * b, k % 2 ? 'Bb5' : 'A5', b / 8, 0.42);   // a little trill
      s.clar(13 * b, 'A5', 2.6 * b, 0.5);
      oompah(s, ['A', 'A', 'Dm'], b, { bass: 0.8 });
      s.bass(12 * b, 'A1', 2.5 * b, 0.9); s.kick(12 * b, 0.9); s.crash(12 * b, 0.32); CH.A.forEach(function (n) { s.pluck(12 * b, up(n), 0.25); });
      for (var r = 0; r < 10; r++) s.tamb((12 + r * 0.25) * b, 0.12 + r * 0.01);
      s.pad(0, ['A3', 'C#4', 'E4'], 8 * b, 0.25); s.pad(8 * b, ['D4', 'F4', 'A4'], 4 * b, 0.25); s.pad(12 * b, ['A3', 'C#4', 'E4'], 3 * b, 0.3);
    } },
    lb_ch: { name: 'Freilach — getting ready', bpm: 126, bars: 8, loop: true, write: function (s, b) {
      seq(s, I.clar, 'A4/1 C#5/.5 D5/.5 E5/1 E5/1 | F5/.5 E5/.5 D5/.5 C#5/.5 D5/1 E5/1 | F5/1 F5/.5 G5/.5 A5/1 F5/1 | E5/.5 F5/.5 E5/.5 D5/.5 C#5/2 | D5/1 D5/.5 E5/.5 F5/1 G5/1 | E5/.5 F5/.5 E5/.5 D5/.5 C#5/1 A4/1 | Bb4/1 D5/1 F5/1 E5/.5 D5/.5 | C#5/1 Bb4/.5 C#5/.5 A4/2', b, 0, 0.42);
      oompah(s, ['A', 'A', 'Dm', 'A', 'Gm', 'A', 'Bb', 'A'], b);
    } },
    q_ch: { name: 'Freilach — thinking (ticking)', bpm: 120, bars: 4, loop: true, write: function (s, b) {
      ['Dm', 'Gm', 'A', 'A'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b, r = midi(ROOT[ch]);
        for (var i = 0; i < 8; i++) { var t = t0 + i * b / 2; s.tick(t, i % 2 === 0, i % 2 ? 0.4 : 0.55); s.bass(t, [r, r + 7, r + 12, r + 7][i % 4], b * 0.3, i % 2 ? 0.45 : 0.65); }
        s.kick(t0, 0.55); s.kick(t0 + 0.3 * b, 0.35); s.kick(t0 + 2 * b, 0.5); s.kick(t0 + 2.3 * b, 0.32);
        s.pad(t0, CH[ch].map(function (n) { return midi(n) - 12; }), 4 * b, 0.26);
      });
      seq(s, I.clar, 'A4/4 | Bb4/4 | C#5/4 | D5/2 C#5/2', b, 0, 0.28);
    } },
    bd_ch: { name: 'Freilach dance (leaderboard)', bpm: 132, bars: 4, loop: true, write: function (s, b) {
      seq(s, I.clar, 'E5/.5 F5/.5 E5/.5 D5/.5 C#5/.5 D5/.5 E5/1 | F5/.5 G5/.5 F5/.5 E5/.5 D5/1 A4/1 | Bb4/.5 D5/.5 G5/.5 F5/.5 E5/.5 D5/.5 C#5/.5 Bb4/.5 | A4/1 C#5/1 E5/1 r/1', b, 0, 0.44);
      oompah(s, ['A', 'Dm', 'Gm', 'A'], b, { clap: true });
    } },
    w_ch: { name: 'Freilach simcha (winners)', bpm: 138, bars: 8, loop: true, write: function (s, b) {
      var m = 'A4/.5 C#5/.5 E5/1 E5/.5 F5/.5 E5/1 | D5/.5 E5/.5 F5/1 E5/.5 D5/.5 C#5/1 | D5/1 F5/1 A5/1 G5/1 | F5/.5 G5/.5 F5/.5 E5/.5 D5/1 C#5/1 | A5/1 G5/.5 F5/.5 E5/1 F5/1 | G5/1 F5/.5 E5/.5 D5/1 E5/1 | F5/.5 E5/.5 D5/.5 C#5/.5 D5/1 Bb4/1 | A4/1 C#5/1 A4/2';
      seq(s, I.clar, m, b, 0, 0.48); seq(s, function (st, t, n, d, v) { st.brass(t, midi(n) - 12, d, v); }, m, b, 0, 0.22);
      oompah(s, ['A', 'A', 'Dm', 'A', 'Dm', 'Gm', 'A', 'A'], b, { clap: true, bass: 0.85 });
      s.crash(0, 0.25); s.crash(16 * b, 0.25);
    } },

    /* ================= 👾 Arcade: 8-bit video-game sounds (C major) ================= */
    op_ar: { name: 'Arcade start', bpm: 150, bars: 4, loop: false, write: function (s, b) {
      seq(s, I.chip, 'C5/.25 E5/.25 G5/.25 C6/.25 E5/.25 G5/.25 C6/.25 E6/.25 G5/.25 C6/.25 E6/.25 G6/.25 C6/.25 E6/.25 G6/.25 C7/.25 | E6/1 D6/.5 C6/.5 D6/1 G5/1 | A5/.5 B5/.5 C6/.5 D6/.5 E6/1 G6/1 | C7/2.5', b, 0, 0.5);
      seq(s, I.chip, 'r/12 C6+E6+G6/2.5', b, 0, 0.22);
      ['C', 'C', 'G', 'C'].forEach(function (ch, bar) { if (!bar) return; for (var i = 0; i < 8; i++) { var t = (bar * 4 + i / 2) * b; if (bar === 3 && i > 3) break; s.chipBass(t, i % 2 ? up(ROOT[ch], 2) : up(ROOT[ch]), b * 0.45, 0.7); s.chipNoise(t + b / 4, 0.12); if (i % 2 === 0) s.kick(t, 0.5); } });
      s.chipNoise(12 * b, 0.35, true); s.chipBass(12 * b, 'C3', 2 * b, 0.8);
    } },
    lb_ar: { name: 'Arcade lobby', bpm: 140, bars: 8, loop: true, write: function (s, b) {
      seq(s, I.chip, 'E5/1 G5/1 C6/1 G5/1 | A5/1 C6/.5 B5/.5 A5/2 | F5/1 A5/1 C6/1 A5/1 | G5/.5 A5/.5 B5/.5 C6/.5 D6/2 | E6/1 D6/.5 C6/.5 G5/1 E5/1 | A5/1 B5/.5 C6/.5 E6/2 | F6/.5 E6/.5 D6/.5 C6/.5 A5/1 C6/1 | B5/.5 C6/.5 D6/.5 B5/.5 G5/2', b, 0, 0.42);
      ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'].forEach(function (ch, bar) {
        var tones = CH[ch].concat([up(CH[ch][0])]);
        for (var i = 0; i < 16; i++) s.chip((bar * 4 + i / 4) * b, up(tones[[0, 1, 2, 3, 2, 1, 2, 1][i % 8]]), b / 4, 0.12);
        for (var j = 0; j < 8; j++) { var t = (bar * 4 + j / 2) * b; s.chipBass(t, j % 2 ? up(ROOT[ch], 2) : up(ROOT[ch]), b * 0.45, 0.6); s.chipNoise(t, j % 2 ? 0.12 : 0.07); }
        s.kick(bar * 4 * b, 0.6); s.kick((bar * 4 + 2) * b, 0.55); s.chipNoise((bar * 4 + 1) * b, 0.25, true); s.chipNoise((bar * 4 + 3) * b, 0.25, true);
      });
    } },
    q_ar: { name: 'Arcade countdown (ticking)', bpm: 150, bars: 4, loop: true, write: function (s, b) {
      ['Am', 'F', 'Dm', 'E'].forEach(function (ch, bar) {
        var r = midi(ROOT[ch]) + 12;
        for (var i = 0; i < 16; i++) s.chip((bar * 4 + i / 4) * b, i % 2 ? r + 7 : r, b / 4, 0.16);
        for (var q = 0; q < 4; q++) { var t = (bar * 4 + q) * b; s.tick(t, q % 2 === 0, 0.5); if (q % 2 === 0) s.kick(t, 0.5); s.chipBass(t, r - 12, b * 0.4, 0.55); }
        s.chip((bar * 4 + 3) * b, ['A5', 'C6', 'D6', 'E6'][bar], b * 0.8, 0.32);
      });
    } },
    bd_ar: { name: 'Arcade bonus round (leaderboard)', bpm: 140, bars: 4, loop: true, write: function (s, b) {
      ['C', 'G', 'Am', 'F'].forEach(function (ch, bar) {
        var tones = CH[ch].map(function (n) { return up(n); }).concat([up(CH[ch][0], 2)]);
        [0, 1, 2, 1, 0, 1, 2, 3].forEach(function (k, i) { s.chip((bar * 4 + i / 2) * b, up(tones[k]), b / 2, i === 7 ? 0.4 : 0.32); });
        for (var j = 0; j < 8; j++) { var t = (bar * 4 + j / 2) * b; s.chipBass(t, j % 2 ? up(ROOT[ch], 2) : up(ROOT[ch]), b * 0.45, 0.65); s.chipNoise(t + b / 4, 0.1); }
        s.kick(bar * 4 * b, 0.65); s.kick((bar * 4 + 2) * b, 0.6); s.chipNoise((bar * 4 + 1) * b, 0.28, true); s.chipNoise((bar * 4 + 3) * b, 0.28, true);
      });
    } },
    w_ar: { name: 'Arcade victory (winners)', bpm: 150, bars: 8, loop: true, write: function (s, b) {
      seq(s, I.chip, 'G5/.5 C6/.5 E6/.5 G6/.5 E6/1 C6/1 | D6/.5 F6/.5 A6/1 G6/2 | E6/1 C6/1 A5/1 C6/1 | D6/.5 E6/.5 D6/.5 B5/.5 G5/2 | G5/.5 C6/.5 E6/.5 G6/.5 A6/1 G6/1 | F6/.5 E6/.5 D6/.5 C6/.5 D6/2 | E6/1 G6/1 C7/1 B6/1 | C7/2 G6/1 C7/1', b, 0, 0.45);
      ['C', 'F', 'C', 'G', 'C', 'F', 'G', 'C'].forEach(function (ch, bar) {
        var tones = CH[ch].concat([up(CH[ch][0])]);
        for (var i = 0; i < 16; i++) s.chip((bar * 4 + i / 4) * b, up(tones[[0, 1, 2, 3][i % 4]]), b / 4, 0.1);
        for (var j = 0; j < 8; j++) { var t = (bar * 4 + j / 2) * b; s.chipBass(t, j % 2 ? up(ROOT[ch], 2) : up(ROOT[ch]), b * 0.45, 0.65); s.chipNoise(t + b / 4, 0.1); }
        for (var q = 0; q < 4; q++) { var tq = (bar * 4 + q) * b; if (q % 2 === 0) s.kick(tq, 0.65); else s.chipNoise(tq, 0.3, true); }
      });
      s.chipNoise(0, 0.3, true); s.chipNoise(16 * b, 0.3, true);
    } },

    /* ================= 🎺 Royal orchestra: trumpets, strings and timpani (D) ================= */
    op_or: { name: 'Royal fanfare', bpm: 100, bars: 3.6, loop: false, write: function (s, b) {
      for (var i = 0; i < 8; i++) s.timp(i * b / 4, 'D2', 0.25 + i * 0.08);
      seq(s, I.brass, 'r/2 A3/.333 A3/.333 A3/.334 D4/1 | F4/1 A4/1 D5/2 | C5/1 Bb4/.5 A4/.5 G4/1 A4/1', b, 0, 0.5);
      seq(s, I.brass, 'r/4 D4/1 F4/1 A4/2 | G4/1 F4/.5 E4/.5 D4/1 C#4/1', b, 0, 0.3);
      s.strings(0, ['D3', 'F3', 'A3', 'D4'], 8 * b, 0.45); s.strings(8 * b, ['G3', 'Bb3', 'D4'], 2 * b, 0.45); s.strings(10 * b, ['A3', 'C#4', 'E4'], 2 * b, 0.45);
      s.timp(4 * b, 'D2', 0.8); s.timp(8 * b, 'G1', 0.7); s.timp(10 * b, 'A1', 0.75);
      ['D5', 'A4', 'F#4', 'D4'].forEach(function (n) { s.brass(12 * b, n, 2.4 * b, 0.42); });
      s.strings(12 * b, ['D4', 'F#4', 'A4', 'D5'], 2.4 * b, 0.55); s.timp(12 * b, 'D2', 1); s.crash(12 * b, 0.4); s.bass(12 * b, 'D2', 2.4 * b, 0.6);
    } },
    lb_or: { name: 'Royal march — getting ready', bpm: 96, bars: 8, loop: true, write: function (s, b) {
      seq(s, I.brass, 'D5/2 F5/1 E5/1 | D5/2 Bb4/2 | C5/1 D5/1 F5/1 A5/1 | G5/2 E5/2 | F5/2 A5/1 G5/1 | F5/2 D5/2 | Bb4/1 D5/1 G5/1 F5/1 | E5/4', b, 0, 0.36);
      ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b, tones = CH[ch];
        s.strings(t0, tones.map(function (n) { return midi(n) - 12; }), 4 * b, 0.32);
        for (var i = 0; i < 8; i++) s.pluck(t0 + i * b / 2, up(tones[[0, 1, 2, 1][i % 4]], 0), 0.14);
        s.bass(t0, ROOT[ch], 2 * b, 0.55); s.bass(t0 + 2 * b, midi(ROOT[ch]) + 7, 2 * b, 0.45);
        if (bar % 2 === 0) s.timp(t0, ROOT[ch].replace(/\d/, '2'), 0.45);
        s.snare(t0 + 3.5 * b, 0.18);
      });
    } },
    q_or: { name: 'Royal suspense (ticking)', bpm: 110, bars: 4, loop: true, write: function (s, b) {
      ['Dm', 'Bb', 'Gm', 'A'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b, r = midi(ROOT[ch]);
        for (var i = 0; i < 8; i++) { var t = t0 + i * b / 2; s.bass(t, i % 4 === 3 ? r + 12 : r, b * 0.35, 0.6); s.tick(t, i % 2 === 0, i % 2 ? 0.38 : 0.5); }
        s.timp(t0, ROOT[ch].replace(/\d/, '2'), 0.5); s.timp(t0 + 0.35 * b, ROOT[ch].replace(/\d/, '2'), 0.32); s.timp(t0 + 2 * b, ROOT[ch].replace(/\d/, '2'), 0.45);
        s.strings(t0, CH[ch].map(function (n) { return up(n); }), 4 * b, 0.22);
        s.brass(t0 + 2 * b, up(ROOT[ch], 2), 2 * b, 0.22);
      });
    } },
    bd_or: { name: 'Royal march (leaderboard)', bpm: 104, bars: 4, loop: true, write: function (s, b) {
      seq(s, I.brass, 'D5/.5 D5/.5 A4/.5 D5/.5 F#5/1 E5/1 | D5/.5 B4/.5 G4/1 B4/1 D5/1 | E5/.5 E5/.5 C#5/.5 E5/.5 A5/1 G5/1 | F#5/1 D5/1 A4/1 D5/1', b, 0, 0.42);
      ['D', 'G', 'A', 'D'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b;
        s.strings(t0, CH[ch], 4 * b, 0.3); s.bass(t0, ROOT[ch], b * 0.9, 0.7); s.bass(t0 + 2 * b, midi(ROOT[ch]) + 7, b * 0.9, 0.6);
        for (var q = 0; q < 4; q++) { var t = t0 + q * b; if (q % 2 === 0) s.kick(t, 0.6); else s.snare(t, 0.4); }
        for (var r = 0; r < 4; r++) s.snare(t0 + (3 + r / 4) * b, 0.12 + r * 0.04);
        s.timp(t0, ROOT[ch].replace(/\d/, '2'), 0.55);
      });
    } },
    w_or: { name: 'Royal triumph (winners)', bpm: 108, bars: 8, loop: true, write: function (s, b) {
      var m = 'D5/1 F#5/1 A5/2 | B5/1 A5/1 F#5/2 | G5/1 B5/1 D6/1 B5/1 | A5/4 | D6/1 C#6/1 B5/1 A5/1 | G5/1 F#5/1 E5/2 | F#5/1 A5/1 G5/1 E5/1 | D5/4';
      seq(s, I.brass, m, b, 0, 0.46); seq(s, function (st, t, n, d, v) { st.brass(t, midi(n) - 12, d, v); }, m, b, 0, 0.25);
      ['D', 'Bm', 'G', 'A', 'D', 'G', 'A', 'D'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b;
        s.strings(t0, CH[ch].map(function (n) { return up(n); }), 4 * b, 0.32); s.bass(t0, ROOT[ch], 2 * b, 0.65); s.bass(t0 + 2 * b, midi(ROOT[ch]) + 7, 2 * b, 0.5);
        for (var q = 0; q < 4; q++) { var t = t0 + q * b; if (q % 2 === 0) s.kick(t, 0.6); else s.snare(t, 0.4); }
        s.timp(t0, ROOT[ch].replace(/\d/, '2'), 0.6); if (bar % 4 === 0) s.crash(t0, 0.3);
      });
    } },

    /* ================= 🌙 Calm: soft mallets, music box and pads (F major) ================= */
    op_ca: { name: 'Soft welcome', bpm: 92, bars: 3, loop: false, write: function (s, b) {
      seq(s, I.keys, 'F4/.5 A4/.5 C5/.5 F5/.5 A5/.5 C6/.5 A5/.5 F5/.5 | C5/1 F5/1 A5/1 G5/1 | F5/3', b, 0, 0.45);
      s.pad(0, ['F3', 'A3', 'C4'], 4 * b, 0.3); s.pad(4 * b, ['Bb3', 'D4', 'F4'], 2 * b, 0.3); s.pad(6 * b, ['C4', 'E4', 'G4'], 2 * b, 0.3); s.pad(8 * b, ['F3', 'A3', 'C4', 'F4'], 3 * b, 0.34);
      ['F6', 'A6', 'C7'].forEach(function (n, k) { s.bell(8 * b + k * 0.12, n, 0.28); });
      s.bass(0, 'F1', 4 * b, 0.45); s.bass(4 * b, 'Bb1', 2 * b, 0.45); s.bass(6 * b, 'C2', 2 * b, 0.45); s.bass(8 * b, 'F1', 3 * b, 0.5);
      for (var i = 0; i < 16; i++) s.shaker(i * b / 2 + b / 4, 0.06);
    } },
    lb_ca: { name: 'Soft and easy — getting ready', bpm: 88, bars: 8, loop: true, write: function (s, b) {
      seq(s, I.keys, 'A4/1 C5/1 F5/2 | E5/1 D5/1 A4/2 | Bb4/1 D5/1 F5/1 D5/1 | C5/2 G4/2 | A4/1 C5/1 F5/1 A5/1 | G5/1 F5/1 D5/2 | D5/1 E5/1 F5/1 G5/1 | E5/2 G5/2', b, 0, 0.42);
      ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b; s.pad(t0, CH[ch], 4 * b, 0.22); s.bass(t0, ROOT[ch], 3 * b, 0.45);
        for (var i = 0; i < 8; i++) { s.keys(t0 + i * b / 2, up(CH[ch][[0, 1, 2, 1][i % 4]], 0), 0.12, 0.4); s.shaker(t0 + i * b / 2 + b / 4, 0.05); }
        s.kick(t0, 0.32);
      });
    } },
    q_ca: { name: 'Quiet thinking (soft ticking)', bpm: 96, bars: 4, loop: true, write: function (s, b) {
      ['Dm', 'Bb', 'F', 'C'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b, tones = CH[ch].map(function (n) { return up(n); });
        for (var i = 0; i < 16; i++) s.bell(t0 + i * b / 4, tones[[0, 1, 2, 1][i % 4]], 0.1);
        for (var q = 0; q < 4; q++) s.tick(t0 + q * b, q % 2 === 0, 0.26);
        s.pad(t0, CH[ch], 4 * b, 0.2); s.bass(t0, ROOT[ch], 4 * b, 0.4);
      });
    } },
    bd_ca: { name: 'Gentle bounce (leaderboard)', bpm: 100, bars: 4, loop: true, write: function (s, b) {
      seq(s, I.keys, 'A5/1 G5/.5 F5/.5 C5/2 | E5/1 F5/.5 G5/.5 E5/2 | D5/1 F5/1 A5/1 F5/1 | D5/1 C5/1 Bb4/2', b, 0, 0.42);
      ['F', 'C', 'Dm', 'Bb'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b;
        for (var q = 0; q < 4; q++) { var t = t0 + q * b; CH[ch].forEach(function (n) { s.keys(t + b / 2, n, 0.08, 0.3); }); s.shaker(t + b / 2, 0.06); if (q % 2 === 0) { s.kick(t, 0.38); s.bass(t, ROOT[ch], b * 1.6, 0.5); } }
      });
    } },
    w_ca: { name: 'Happy and gentle (winners)', bpm: 104, bars: 8, loop: true, write: function (s, b) {
      var m = 'F5/1 A5/1 C6/2 | Bb5/1 A5/1 G5/2 | A5/1 F5/1 D5/1 F5/1 | E5/2 C5/2 | F5/1 A5/1 C6/1 D6/1 | C6/1 Bb5/1 A5/2 | G5/1 A5/1 Bb5/1 E5/1 | F5/4';
      seq(s, I.keys, m, b, 0, 0.45); seq(s, I.bell, m.replace(/(\d)\//g, function (x, d) { return (+d + 1) + '/'; }), b, 0, 0.12);
      ['F', 'C', 'Dm', 'C', 'F', 'Bb', 'C', 'F'].forEach(function (ch, bar) {
        var t0 = bar * 4 * b; s.pad(t0, CH[ch].map(function (n) { return up(n); }), 4 * b, 0.22); s.bass(t0, ROOT[ch], 2 * b, 0.5); s.bass(t0 + 2 * b, midi(ROOT[ch]) + 7, 2 * b, 0.4);
        for (var q = 0; q < 4; q++) { var t = t0 + q * b; if (q % 2 === 0) s.kick(t, 0.4); else s.clap(t, 0.25); s.shaker(t + b / 2, 0.06); }
      });
    } }
  };

  // five styles; each has a tune for every part of the game
  var STYLES = [
    { id: 'classic', name: 'Classic', icon: '🎉', desc: 'Bright and happy — GishmaCard’s own sound', ids: ['opening', 'lobby', 'think', 'board', 'win'] },
    { id: 'ch', name: 'Chassidish', icon: '🎻', desc: 'Freilach clarinet, oom-pah and tambourine', ids: ['op_ch', 'lb_ch', 'q_ch', 'bd_ch', 'w_ch'] },
    { id: 'ar', name: 'Arcade', icon: '👾', desc: '8-bit video-game beeps and bloops', ids: ['op_ar', 'lb_ar', 'q_ar', 'bd_ar', 'w_ar'] },
    { id: 'or', name: 'Royal orchestra', icon: '🎺', desc: 'Trumpets, strings and timpani', ids: ['op_or', 'lb_or', 'q_or', 'bd_or', 'w_or'] },
    { id: 'ca', name: 'Calm', icon: '🌙', desc: 'Soft and gentle — good for younger kids', ids: ['op_ca', 'lb_ca', 'q_ca', 'bd_ca', 'w_ca'] }
  ];
  var PARTS = ['welcome', 'lobby', 'question', 'reveal', 'end'];
  function styleSlots(id) {
    var st = STYLES.find(function (x) { return x.id === id; }); if (!st) return null;
    return { welcome: { id: 'bi:' + st.ids[0], start: 0, end: 0, once: true }, lobby: { id: 'bi:' + st.ids[1], start: 0, end: 0 }, question: { id: 'bi:' + st.ids[2], start: 0, end: 0 }, reveal: { id: 'bi:' + st.ids[3], start: 0, end: 0 }, board: { id: 'keep' }, end: { id: 'bi:' + st.ids[4], start: 0, end: 0 } };
  }
  function styleOf(slots) {
    slots = slots || {};
    if (!Object.keys(slots).length) return 'classic';
    var hit = null;
    STYLES.forEach(function (st) { var want = styleSlots(st.id); if (PARTS.every(function (p) { var a = slots[p] || (st.id === 'classic' ? defaults[p] : null); return a && a.id === want[p].id && !(+a.start) && !(+a.end) && !(a.rot && a.rot.length); }) && (!slots.board || slots.board.id === 'keep')) hit = st.id; });
    return hit;
  }
  var defaults = { welcome: { id: 'bi:opening', once: true }, lobby: { id: 'bi:lobby' }, question: { id: 'bi:think' }, reveal: { id: 'bi:board' }, board: { id: 'keep' }, end: { id: 'bi:win' } };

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
  var styleOfKey = {}; STYLES.forEach(function (st) { st.ids.forEach(function (k) { styleOfKey[k] = st.id; }); });
  window.Tunes = {
    list: Object.keys(SONGS).map(function (k) { var sg = SONGS[k]; return { id: 'bi:' + k, key: k, name: sg.name, loop: sg.loop, style: styleOfKey[k] || 'classic', duration: sg.bars * 4 * 60 / sg.bpm + (sg.loop ? 0 : 1.2), builtin: true }; }),
    render: function (id, sr) { return render(String(id).replace(/^bi:/, ''), sr); },
    styles: STYLES, styleSlots: styleSlots, styleOf: styleOf,
    // what plays by default where nobody chose something else (the Classic style)
    defaults: defaults
  };
})();
