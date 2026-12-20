/* Card reader: finds answer cards in a grayscale image and reads
   which card it is (by its 6x6 pattern) and which printed edge is on top.
   Held in portrait: א top, ב left, ג bottom, ד right — so the answer is
   EDGE_ANS[edge] with edges numbered top 0, right 1, bottom 2, left 3.
   Works in a Web Worker, the page, or Node (for tests). */
(function (root) {
  'use strict';
  var G = 8, N = 6, SHARP = 0.6;           // 8x8 grid: 1-cell black border + 6x6 data
  var EDGE_ANS = [0, 3, 2, 1];             // top א, right ד, bottom ג, left ב
  var LO = null, HI = null, NC = 0;

  function pc(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24;
  }
  function hexBits(h) {
    var v = parseInt(h, 16), b = [];
    for (var i = 0; i < 36; i++) { b.push(Math.floor(v / Math.pow(2, i)) % 2); }
    return b;
  }
  // clockwise turn of the 6x6 grid: new[i][j] = old[5-j][i]
  function rotBits(b) {
    var r = new Array(36);
    for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) r[i * N + j] = b[(N - 1 - j) * N + i];
    return r;
  }
  function pack(b) {
    var lo = 0, hi = 0;
    for (var i = 0; i < 18; i++) { if (b[i]) lo |= (1 << i); if (b[i + 18]) hi |= (1 << i); }
    return [lo, hi];
  }
  function init(codes) {
    NC = codes.length; LO = new Int32Array(NC * 4); HI = new Int32Array(NC * 4);
    for (var k = 0; k < NC; k++) {
      var b = hexBits(codes[k]);
      for (var r = 0; r < 4; r++) { var p = pack(b); LO[k * 4 + r] = p[0]; HI[k * 4 + r] = p[1]; b = rotBits(b); }
    }
  }
  // bits (row-major 6x6, 1 = black) for drawing card k in canonical orientation (א on top)
  function cardBits(k) { return hexBits(root.CARD_CODES[k]); }

  function match(lo, hi) {
    var best = 99, bi = -1, second = 99;
    for (var i = 0; i < NC * 4; i++) {
      var d = pc(lo ^ LO[i]) + pc(hi ^ HI[i]);
      if (d < best) { if (bi >= 0 && (bi >> 2) !== (i >> 2)) second = best; best = d; bi = i; }
      else if (d < second && (i >> 2) !== (bi >> 2)) second = d;
    }
    return { k: bi >> 2, r: bi & 3, err: best, second: second };
  }

  function cross(ax, ay, bx, by, cx, cy) { return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); }

  function hull(pts) {
    pts.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var n = pts.length, lower = [], upper = [], i, p;
    for (i = 0; i < n; i++) {
      p = pts[i];
      while (lower.length >= 2 && cross(lower[lower.length - 2][0], lower[lower.length - 2][1], lower[lower.length - 1][0], lower[lower.length - 1][1], p[0], p[1]) <= 0) lower.pop();
      lower.push(p);
    }
    for (i = n - 1; i >= 0; i--) {
      p = pts[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2][0], upper[upper.length - 2][1], upper[upper.length - 1][0], upper[upper.length - 1][1], p[0], p[1]) <= 0) upper.pop();
      upper.push(p);
    }
    upper.pop(); lower.pop();
    return lower.concat(upper);
  }
  function polyArea(P) {
    var s = 0;
    for (var i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return s / 2;
  }

  function quadFromHull(H) {
    var n = H.length; if (n < 4) return null;
    var cx = 0, cy = 0, i;
    for (i = 0; i < n; i++) { cx += H[i][0]; cy += H[i][1]; }
    cx /= n; cy /= n;
    function far(px, py) { var b = -1, bd = -1; for (var i = 0; i < n; i++) { var dx = H[i][0] - px, dy = H[i][1] - py, d = dx * dx + dy * dy; if (d > bd) { bd = d; b = i; } } return b; }
    function sides(a, c) {
      var mx = -Infinity, mn = Infinity, bi = -1, di = -1;
      for (var i = 0; i < n; i++) {
        var s = cross(H[a][0], H[a][1], H[c][0], H[c][1], H[i][0], H[i][1]);
        if (s > mx) { mx = s; bi = i; } if (s < mn) { mn = s; di = i; }
      }
      return [bi, di];
    }
    var A = far(cx, cy), C = far(H[A][0], H[A][1]);
    var bd = sides(A, C), B = bd[0], D = bd[1];
    var ac = sides(B, D); A = ac[0]; C = ac[1];
    var bd2 = sides(A, C); B = bd2[0]; D = bd2[1];
    var idx = [A, B, C, D];
    if (new Set(idx).size < 4) return null;
    var Q = idx.map(function (j) { return [H[j][0], H[j][1]]; });
    var qx = (Q[0][0] + Q[1][0] + Q[2][0] + Q[3][0]) / 4, qy = (Q[0][1] + Q[1][1] + Q[2][1] + Q[3][1]) / 4;
    Q.sort(function (a, b) { return Math.atan2(a[1] - qy, a[0] - qx) - Math.atan2(b[1] - qy, b[0] - qx); });
    if (polyArea(Q) < 0) Q.reverse();
    return Q;
  }

  function supportQuad(H, Q) {
    var L = [], j, i;
    for (j = 0; j < 4; j++) {
      var a = Q[j], b = Q[(j + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      var nx = dy / len, ny = -dx / len;            // outward normal for a positively ordered quad
      var off = -Infinity;
      for (i = 0; i < H.length; i++) { var d = H[i][0] * nx + H[i][1] * ny; if (d > off) off = d; }
      L.push([nx, ny, off]);
    }
    var R = [];
    for (j = 0; j < 4; j++) {
      var l1 = L[(j + 3) % 4], l2 = L[j], det = l1[0] * l2[1] - l1[1] * l2[0];
      if (Math.abs(det) < 1e-6) return null;
      var x = (l1[2] * l2[1] - l1[1] * l2[2]) / det, y = (l1[0] * l2[2] - l1[2] * l2[0]) / det;
      if (Math.hypot(x - Q[j][0], y - Q[j][1]) > 0.25 * Math.hypot(Q[j][0] - Q[(j + 2) % 4][0], Q[j][1] - Q[(j + 2) % 4][1])) return null;
      R.push([x, y]);
    }
    return R;
  }

  // unit square (0,0),(1,0),(1,1),(0,1) -> quad q0..q3
  function homography(q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    var det = dx1 * dy2 - dx2 * dy1; if (Math.abs(det) < 1e-9) return null;
    var g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
  }
  function mapPt(M, u, v) { var w = M[6] * u + M[7] * v + 1; return [(M[0] * u + M[1] * v + M[2]) / w, (M[3] * u + M[4] * v + M[5]) / w]; }

  function sample(gray, w, h, x, y) {
    if (x < 0) x = 0; if (y < 0) y = 0; if (x > w - 1.001) x = w - 1.001; if (y > h - 1.001) y = h - 1.001;
    var xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, o = yi * w + xi;
    return (gray[o] * (1 - fx) + gray[o + 1] * fx) * (1 - fy) + (gray[o + w] * (1 - fx) + gray[o + w + 1] * fx) * fy;
  }

  function otsu(vals) {
    var s = vals.slice().sort(function (a, b) { return a - b; }), n = s.length, tot = 0, i;
    for (i = 0; i < n; i++) tot += s[i];
    var best = -1, bt = s[0], cum = 0;
    for (i = 0; i < n - 1; i++) {
      cum += s[i];
      var w0 = (i + 1) / n, w1 = 1 - w0, m0 = cum / (i + 1), m1 = (tot - cum) / (n - i - 1), v = w0 * w1 * (m0 - m1) * (m0 - m1);
      if (v > best) { best = v; bt = (s[i] + s[i + 1]) / 2; }
    }
    return bt;
  }

  function readQuad(gray, w, h, Q, maxErr) {
    var M = homography(Q); if (!M) return null;
    // sample a 10x10 grid: the 8x8 marker plus one ring of paper around it
    var raw = new Float64Array(100), offs = [[0, 0], [-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]], R, C;
    for (R = -1; R <= G; R++) for (C = -1; C <= G; C++) {
      var s = 0;
      for (var o = 0; o < 5; o++) { var p = mapPt(M, (C + 0.5 + offs[o][0]) / G, (R + 0.5 + offs[o][1]) / G); s += sample(gray, w, h, p[0], p[1]); }
      raw[(R + 1) * 10 + C + 1] = s / 5;
    }
    // undo some of the blur: push each cell away from the average of its 4 neighbours
    var vals = new Array(64), k = SHARP;
    for (R = 0; R < G; R++) for (C = 0; C < G; C++) {
      var ii = (R + 1) * 10 + C + 1, nm = (raw[ii - 1] + raw[ii + 1] + raw[ii - 10] + raw[ii + 10]) / 4;
      vals[R * G + C] = raw[ii] + k * (raw[ii] - nm);
    }
    var t = otsu(vals), sb = 0, nb = 0, sw = 0, nw = 0, borderWhite = 0, lo = 0, hi = 0;
    for (var i = 0; i < 64; i++) { if (vals[i] > t) { sw += vals[i]; nw++; } else { sb += vals[i]; nb++; } }
    if (!nw || !nb || sw / nw - sb / nb < 18) return null;
    for (R = 0; R < G; R++) for (C = 0; C < G; C++) {
      var white = vals[R * G + C] > t;
      if (R === 0 || C === 0 || R === G - 1 || C === G - 1) { if (white) borderWhite++; }
      else if (!white) { var bi = (R - 1) * N + (C - 1); if (bi < 18) lo |= 1 << bi; else hi |= 1 << (bi - 18); }
    }
    if (borderWhite > 3) return null;
    var m = match(lo, hi);
    if (m.err > maxErr || m.second - m.err < 3) return null;
    // which printed edge points up in the picture
    var mids = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], bestE = 0, bestY = Infinity;
    for (var e = 0; e < 4; e++) { var mp = mids[(e + m.r) % 4], pt = mapPt(M, mp[0], mp[1]); if (pt[1] < bestY) { bestY = pt[1]; bestE = e; } }
    return { card: m.k + 1, answer: EDGE_ANS[bestE], edge: bestE, err: m.err, corners: Q };
  }

  function detect(gray, w, h, opt) {
    opt = opt || {};
    var maxErr = opt.maxErr == null ? 3 : opt.maxErr;
    var r = opt.radius || Math.max(6, Math.round(Math.max(w, h) / 70));
    var minSide = opt.minSide || 14;
    var W1 = w + 1, I = new Uint32Array(W1 * (h + 1)), x, y;
    for (y = 0; y < h; y++) {
      var rs = 0, ro = y * w, io = (y + 1) * W1, ip = y * W1;
      for (x = 0; x < w; x++) { rs += gray[ro + x]; I[io + x + 1] = I[ip + x + 1] + rs; }
    }
    // runs of dark pixels (adaptive threshold), labelled with union-find (8-connected)
    var cap = 1 << 16, RY = new Int32Array(cap), RX0 = new Int32Array(cap), RX1 = new Int32Array(cap), P = new Int32Array(cap), nr = 0;
    function grow() {
      cap *= 2;
      var a = new Int32Array(cap); a.set(RY); RY = a; a = new Int32Array(cap); a.set(RX0); RX0 = a;
      a = new Int32Array(cap); a.set(RX1); RX1 = a; a = new Int32Array(cap); a.set(P); P = a;
    }
    function find(i) { var r0 = i; while (P[r0] !== r0) r0 = P[r0]; while (P[i] !== r0) { var n2 = P[i]; P[i] = r0; i = n2; } return r0; }
    function unite(a, b) { a = find(a); b = find(b); if (a !== b) { if (a < b) P[b] = a; else P[a] = b; } }
    var prevS = 0, prevE = 0;
    for (y = 0; y < h; y++) {
      var y0 = y - r < 0 ? 0 : y - r, y1 = y + r >= h ? h - 1 : y + r, rowS = nr, inRun = false, start = 0, gofs = y * w;
      var top = y0 * W1, bot = (y1 + 1) * W1, rh = y1 - y0 + 1;
      for (x = 0; x <= w; x++) {
        var dark = false;
        if (x < w) {
          var x0 = x - r < 0 ? 0 : x - r, x1 = x + r >= w ? w - 1 : x + r;
          var area = (x1 - x0 + 1) * rh, sum = I[bot + x1 + 1] - I[top + x1 + 1] - I[bot + x0] + I[top + x0];
          var mean = sum / area, g = gray[gofs + x];
          dark = g < mean - 7 - mean * 0.06;
        }
        if (dark && !inRun) { inRun = true; start = x; }
        else if (!dark && inRun) {
          inRun = false;
          if (nr >= cap) grow();
          RY[nr] = y; RX0[nr] = start; RX1[nr] = x - 1; P[nr] = nr; nr++;
        }
      }
      // connect with previous row
      var p = prevS;
      for (var c = rowS; c < nr; c++) {
        while (p < prevE && RX1[p] < RX0[c] - 1) p++;
        var q = p;
        while (q < prevE && RX0[q] <= RX1[c] + 1) { unite(c, q); q++; }
      }
      prevS = rowS; prevE = nr;
    }
    // component stats
    var cnt = new Int32Array(nr), mnx = new Int32Array(nr), mxx = new Int32Array(nr), mny = new Int32Array(nr), mxy = new Int32Array(nr), i;
    for (i = 0; i < nr; i++) {
      var rt = find(i), len = RX1[i] - RX0[i] + 1;
      if (cnt[rt] === 0) { mnx[rt] = RX0[i]; mxx[rt] = RX1[i]; mny[rt] = RY[i]; mxy[rt] = RY[i]; }
      else { if (RX0[i] < mnx[rt]) mnx[rt] = RX0[i]; if (RX1[i] > mxx[rt]) mxx[rt] = RX1[i]; if (RY[i] < mny[rt]) mny[rt] = RY[i]; if (RY[i] > mxy[rt]) mxy[rt] = RY[i]; }
      cnt[rt] += len;
    }
    var maxSide = Math.min(w, h) * 0.95, cand = new Map();
    for (i = 0; i < nr; i++) {
      if (P[i] !== i) continue;
      var bw = mxx[i] - mnx[i] + 1, bh = mxy[i] - mny[i] + 1;
      if (bw < minSide || bh < minSide || bw > maxSide || bh > maxSide) continue;
      if (bw > bh * 4 || bh > bw * 4) continue;
      if (cnt[i] < 0.12 * bw * bh || cnt[i] > 0.92 * bw * bh) continue;
      cand.set(i, { rows: new Int32Array(bh).fill(-1), rowsR: new Int32Array(bh).fill(-1), y0: mny[i] });
    }
    for (i = 0; i < nr; i++) {
      var cc = cand.get(find(i)); if (!cc) continue;
      var ry = RY[i] - cc.y0;
      if (cc.rows[ry] < 0 || RX0[i] < cc.rows[ry]) cc.rows[ry] = RX0[i];
      if (RX1[i] > cc.rowsR[ry]) cc.rowsR[ry] = RX1[i];
    }
    var found = new Map();
    cand.forEach(function (cc) {
      var pts = [];
      for (var k = 0; k < cc.rows.length; k++) {
        if (cc.rows[k] < 0) continue;
        var yy = cc.y0 + k;
        pts.push([cc.rows[k], yy], [cc.rows[k], yy + 1], [cc.rowsR[k] + 1, yy], [cc.rowsR[k] + 1, yy + 1]);
      }
      var H = hull(pts), Q = quadFromHull(H); if (!Q) return;
      var ha = Math.abs(polyArea(H)), qa = Math.abs(polyArea(Q));
      if (qa < 0.62 * ha) return;
      var sides = [0, 1, 2, 3].map(function (j) { var a = Q[j], b = Q[(j + 1) % 4]; return Math.hypot(a[0] - b[0], a[1] - b[1]); });
      var smin = Math.min.apply(null, sides), smax = Math.max.apply(null, sides);
      if (smin < minSide * 0.8 || smin < smax * 0.3) return;
      // corners rounded by blur: push each side out to the hull's supporting line and intersect
      var Q2 = supportQuad(H, Q), res = null;
      if (Q2 && ha / Math.abs(polyArea(Q2)) > 0.8) res = readQuad(gray, w, h, Q2, maxErr);
      if (!res) res = readQuad(gray, w, h, Q, maxErr);
      if (!res) return;
      var prev = found.get(res.card);
      if (!prev || res.err < prev.err) found.set(res.card, res);
    });
    return Array.from(found.values()).sort(function (a, b) { return a.card - b.card; });
  }

  var api = { setSharp: function (v) { SHARP = v; }, init: init, detect: detect, cardBits: cardBits, G: G, N: N };
  root.CardReader = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
