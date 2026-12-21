/* Printable answer cards: layout, on-screen preview and PDF.
   Each card (portrait): black-bordered 8x8 pattern in the middle, א on top,
   ב left, ג bottom, ד right (each upright when its edge is on top). Each answer
   has its own colour and shape: א blue square, ב red circle, ג orange triangle, ד green star.
   בס״ד top right, card number top left, student name bottom left. */
(function () {
  'use strict';
  var LETTERS = ['א', 'ב', 'ג', 'ד'];
  var PAPER = { letter: [612, 792], a4: [595.28, 841.89] };
  var HEB = /[\u0590-\u05FF]/;
  var NAMEFONT = 'Rubik';
  function nameFamily() { return '"' + NAMEFONT + '", Rubik, sans-serif'; }
  function brand() {
    var c = (getComputedStyle(document.documentElement).getPropertyValue('--b1') || '#4338CA').trim();
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
    return m ? { css: c, rgb: [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] } : { css: '#4338CA', rgb: [67, 56, 202] };
  }

  /* Standard: two half-page portrait cards side by side on a landscape sheet.
     Square: one card per portrait page, a square as wide as the paper at the bottom; the strip above it is cut off
     (Letter: 8.5 x 8.5 in, with a 2.5 in strip). 'big' is the old name of the one-per-page card. */
  function pages(size, paper) {
    var P = PAPER[paper] || PAPER.letter;
    if (size === 'sq' || size === 'big') { var top = P[1] - P[0]; return { w: P[0], h: P[1], orient: 'portrait', cut: top, rects: [{ x: 0, y: top, w: P[0], h: P[0], inset: 18 }] }; }
    return { w: P[1], h: P[0], orient: 'landscape', rects: [{ x: 0, y: 0, w: P[1] / 2, h: P[0] }, { x: P[1] / 2, y: 0, w: P[1] / 2, h: P[0] }] };
  }
  // answer colours and shapes, the same as the game's answer tiles
  var COLORS = ['#2253E6', '#E11D48', '#E38900', '#059669'];
  var SHAPES = ['square', 'circle', 'triangle', 'star'];
  // outline of shape i in a box of size 2 centred on 0 (y down), and where its letter sits
  var STAR = [[0, -0.92], [0.3292, -0.373], [0.9511, -0.229], [0.5326, 0.253], [0.5878, 0.889], [0, 0.64], [-0.5878, 0.889], [-0.5326, 0.253], [-0.9511, -0.229], [-0.3292, -0.373]].map(function (p) { return [p[0] * 1.06, p[1] * 1.06]; });
  var TRI = [[0, -0.98], [1, 0.8], [-1, 0.8]];
  var GLYPH = [{ s: 0.78, y: 0.07 }, { s: 0.74, y: 0.07 }, { s: 0.58, y: 0.13 }, { s: 0.54, y: 0.07 }];   // letter size and drop, as a share of the shape size
  function shapePoly(i) { return i === 2 ? TRI : i === 3 ? STAR : null; }
  function tracePath(ctx, i, D) {
    var h = D / 2; ctx.beginPath();
    if (i === 0) roundRect(ctx, -h * 0.9, -h * 0.9, D * 0.9, D * 0.9, D * 0.16);
    else if (i === 1) ctx.arc(0, 0, h * 0.97, 0, Math.PI * 2);
    else { shapePoly(i).forEach(function (p, k) { k ? ctx.lineTo(p[0] * h, p[1] * h) : ctx.moveTo(p[0] * h, p[1] * h); }); ctx.closePath(); }
  }
  // an SVG of the shape with its letter, for the app
  function shapeSvg(i, fill, ink) {
    var body = i === 0 ? '<rect x="-0.9" y="-0.9" width="1.8" height="1.8" rx="0.32"/>' : i === 1 ? '<circle r="0.97"/>' : '<polygon points="' + shapePoly(i).map(function (p) { return p.join(','); }).join(' ') + '"/>';
    return '<svg viewBox="-1 -1 2 2" aria-hidden="true"><g fill="' + fill + '">' + body + '</g><text y="' + (GLYPH[i].y + 0.02) + '" font-size="' + (GLYPH[i].s * 2 * 0.98) + '" text-anchor="middle" dominant-baseline="central" fill="' + ink + '" font-family="Frank Ruhl Libre,serif" font-weight="900">' + LETTERS[i] + '</text></svg>';
  }

  function layout(r, size) {
    var side = r.w * 0.045, g = 0.95, D = 1.95;           // gap and badge size, in marker cells
    var c = Math.min((r.w - 2 * side) / (8 + 2 * (g + D)), (r.h * 0.74) / (8 + 2 * (g + D)));
    var m = 8 * c, pad = Math.max(18, r.w * 0.06);
    var cx = r.x + r.w / 2, cy = r.y + r.h * 0.47, mx = cx - m / 2, my = cy - m / 2, G = g * c, Dp = D * c;
    return {
      m: m, c: c, mx: mx, my: my, pad: pad, D: Dp, L: Dp,
      // indexed by answer: א top, ב left, ג bottom, ד right; the angle keeps each upright when its edge is up
      letters: [[cx, my - G - Dp / 2, 0], [mx - G - Dp / 2, cy, 270], [cx, my + m + G + Dp / 2, 180], [mx + m + G + Dp / 2, cy, 90]],
      bsd: [r.x + r.w - pad, r.y + pad], num: [r.x + pad, r.y + pad],
      school: [cx, r.y + pad], schoolMax: r.w * 0.42,
      name: [cx, r.y + r.h - pad * 1.05], nameMax: r.w - 2 * pad, bottomTop: my + m + G + Dp
    };
  }

  // card k (0-based) bits, 1 = black, row-major, א on top
  function bits(k) { return CardReader.cardBits(k); }

  // white runs inside the marker, as [row, colStart, colEnd] in 8x8 grid units
  function whiteRuns(k) {
    var b = bits(k), runs = [];
    for (var i = 0; i < 6; i++) {
      var j = 0;
      while (j < 6) {
        if (!b[i * 6 + j]) { var s = j; while (j < 6 && !b[i * 6 + j]) j++; runs.push([i + 1, s + 1, j]); }
        else j++;
      }
    }
    return runs;
  }

  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      window.Fonts ? Fonts.ready(NAMEFONT) : null,
      document.fonts.load('900 40px "Frank Ruhl Libre"', 'אבגד בס״ד'),
      document.fonts.load('700 40px "Rubik"', 'אבג abc 123'),
      document.fonts.load('500 40px "Rubik"', 'אבג abc')
    ]).catch(function () { });
  }

  // draw one card onto a 2D context whose units are PDF points
  // card style: 'shapes' (colour + shapes), 'color' (coloured letters) or 'bw' (black letters only)
  function styleOf(opt) { return opt && opt.style ? opt.style : opt && opt.color === false ? 'bw' : 'shapes'; }
  function drawCard(ctx, r, card, size, opt) {
    var Lo = layout(r, size), c = Lo.c, st = styleOf(opt);
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    var ins = r.inset || 8;
    ctx.strokeStyle = st === 'bw' ? '#9a9a9a' : brand().css; ctx.lineWidth = 1.6;
    roundRect(ctx, r.x + ins, r.y + ins, r.w - 2 * ins, r.h - 2 * ins, 16); ctx.stroke();
    ctx.fillStyle = '#000'; ctx.fillRect(Lo.mx, Lo.my, Lo.m, Lo.m);
    ctx.fillStyle = '#fff';
    whiteRuns(card.number - 1).forEach(function (w) { ctx.fillRect(Lo.mx + w[1] * c - 0.15, Lo.my + w[0] * c - 0.15, (w[2] - w[1] + 1) * c + 0.3, c + 0.3); });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    Lo.letters.forEach(function (p, i) {
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(p[2] * Math.PI / 180);
      if (st === 'shapes') {
        tracePath(ctx, i, Lo.D); ctx.fillStyle = COLORS[i]; ctx.fill(); ctx.fillStyle = '#fff';
        ctx.font = '900 ' + (Lo.D * GLYPH[i].s) + 'px "Frank Ruhl Libre", serif'; ctx.fillText(LETTERS[i], 0, Lo.D * GLYPH[i].y);
      } else {
        ctx.fillStyle = st === 'color' ? COLORS[i] : '#111111';
        ctx.font = '900 ' + (Lo.D * 1.02) + 'px "Frank Ruhl Libre", serif'; ctx.fillText(LETTERS[i], 0, Lo.D * 0.07);
      }
      ctx.restore();
    });
    ctx.fillStyle = '#333'; ctx.font = '700 ' + (c * 0.5) + 'px "Frank Ruhl Libre", serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.direction = 'rtl'; ctx.fillText('בס״ד', Lo.bsd[0], Lo.bsd[1]);
    ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillStyle = '#14183a';
    ctx.font = '700 ' + (c * 0.9) + 'px Rubik, sans-serif'; ctx.fillText('#' + card.number, Lo.num[0], Lo.num[1]);
    if (opt && opt.school) fitText(ctx, opt.school, Lo.school[0], Lo.school[1] + c * 0.5, Lo.schoolMax, c * 0.4, '500', '#888', 'center');
    if (card.name) fitText(ctx, card.name, Lo.name[0], Lo.name[1] - (card.cls ? c * 0.62 : 0), Lo.nameMax, c * 0.95, '700', '#14183a', 'center');
    if (card.cls) fitText(ctx, card.cls, Lo.name[0], Lo.name[1], Lo.nameMax, c * 0.48, '500', '#555', 'center');
    ctx.restore();
  }

  function fitText(ctx, text, x, yBottom, maxW, px, weight, color, align) {
    var size = px;
    ctx.font = weight + ' ' + size + 'px ' + nameFamily();
    while (ctx.measureText(text).width > maxW && size > 6) { size *= 0.92; ctx.font = weight + ' ' + size + 'px ' + nameFamily(); }
    ctx.fillStyle = color; ctx.textBaseline = 'alphabetic';
    var rtl = HEB.test(text), w = ctx.measureText(text).width;
    ctx.direction = rtl ? 'rtl' : 'ltr';
    // place the block by its left or right edge whatever the script
    if (align === 'center') { ctx.textAlign = 'center'; ctx.fillText(text, x, yBottom); }
    else if (align === 'left') { ctx.textAlign = rtl ? 'right' : 'left'; ctx.fillText(text, rtl ? x + w : x, yBottom); }
    else { ctx.textAlign = rtl ? 'left' : 'right'; ctx.fillText(text, rtl ? x - w : x, yBottom); }
    ctx.direction = 'ltr';
  }

  // the strip above a square card: a dashed cut line with scissors, and a short note
  var CUT1 = 'Cut along the dotted line', CUT2 = 'Stack all the pages, line them up and cut them together. Every card comes out a perfect square. Print at 100% (actual size).';
  function scissorsPath(x, y, k) {   // scissors pointing right, pivot at (x, y)
    return { rings: [[x - 9 * k, y - 4.6 * k], [x - 9 * k, y + 4.6 * k]], ringR: 3.6 * k,
      blades: [[x - 5.6 * k, y - 2.6 * k, x + 13 * k, y + 3.4 * k], [x - 5.6 * k, y + 2.6 * k, x + 13 * k, y - 3.4 * k]] };
  }
  function drawCutStrip(ctx, pg) {
    var y = pg.cut, w = pg.w, k = 1.35, sx = 34;
    ctx.save();
    ctx.strokeStyle = '#7a7a7a'; ctx.lineWidth = 0.9; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
    [sx, w - sx].forEach(function (x, n) {
      ctx.save(); ctx.translate(x, y); if (n) ctx.scale(-1, 1);
      ctx.fillStyle = '#fff'; ctx.fillRect(-16 * k, -7 * k, 32 * k, 14 * k);
      var S = scissorsPath(0, 0, k); ctx.strokeStyle = '#333'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      S.rings.forEach(function (c) { ctx.beginPath(); ctx.arc(c[0], c[1], S.ringR, 0, Math.PI * 2); ctx.stroke(); });
      ctx.lineWidth = 1.8; S.blades.forEach(function (b) { ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[2], b[3]); ctx.stroke(); });
      ctx.restore();
    });
    ctx.fillStyle = '#444'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 11px Rubik, sans-serif'; ctx.fillText(CUT1, w / 2, y - 30);
    ctx.fillStyle = '#777'; ctx.font = '400 8.5px Rubik, sans-serif'; ctx.fillText(CUT2, w / 2, y - 16);
    ctx.restore();
  }
  function pdfCutStrip(doc, pg) {
    var y = pg.cut, w = pg.w, k = 1.35, sx = 34;
    doc.setDrawColor(122); doc.setLineWidth(0.9); doc.setLineDashPattern([6, 4], 0); doc.line(0, y, w, y); doc.setLineDashPattern([], 0);
    [sx, w - sx].forEach(function (x, n) {
      var f = n ? -1 : 1, S = scissorsPath(0, 0, k);
      doc.setFillColor(255, 255, 255); doc.rect(x - 16 * k, y - 7 * k, 32 * k, 14 * k, 'F');
      doc.setDrawColor(51); doc.setLineCap('round');
      doc.setLineWidth(1.4); S.rings.forEach(function (c) { doc.circle(x + f * c[0], y + c[1], S.ringR, 'S'); });
      doc.setLineWidth(1.8); S.blades.forEach(function (b) { doc.line(x + f * b[0], y + b[1], x + f * b[2], y + b[3]); });
      doc.setLineCap('butt');
    });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(68); doc.text(CUT1, w / 2, y - 30, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(119); doc.text(CUT2, w / 2, y - 16, { align: 'center' });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // small preview canvas of one card
  function preview(canvas, card, size, opt) {
    var pg = pages(size, (opt && opt.paper) || 'letter'), r = pg.cut ? { x: 0, y: 0, w: pg.w, h: pg.h } : pg.rects[0], dpr = window.devicePixelRatio || 1;
    if (opt && opt.fontHe) NAMEFONT = opt.fontHe;
    var cssW = canvas.clientWidth || 360, s = cssW / r.w;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(r.h * s * dpr);
    canvas.style.height = (r.h * s) + 'px';
    var ctx = canvas.getContext('2d'); ctx.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
    return fontsReady().then(function () {
      if (pg.cut) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pg.w, pg.h); drawCutStrip(ctx, pg); drawCard(ctx, pg.rects[0], card, size, opt); }
      else drawCard(ctx, { x: 0, y: 0, w: r.w, h: r.h }, card, size, opt);
    });
  }

  var jsPdfLoading = null;
  function loadJsPdf() {
    if (window.jspdf) return Promise.resolve(window.jspdf);
    if (jsPdfLoading) return jsPdfLoading;
    jsPdfLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      s.onload = function () { window.jspdf ? res(window.jspdf) : rej(new Error('PDF library did not load')); };
      s.onerror = function () { jsPdfLoading = null; rej(new Error('PDF library did not load')); };
      document.head.appendChild(s);
    });
    return jsPdfLoading;
  }

  // text drawn to a canvas, returned as a PNG for the PDF (vector fonts can't do Hebrew in jsPDF)
  function textImg(text, weight, family, sizePt, color, maxW, rot) {
    var k = 5, cv = document.createElement('canvas'), ctx = cv.getContext('2d'), size = sizePt;
    ctx.font = weight + ' ' + size * k + 'px ' + family;
    while (maxW && ctx.measureText(text).width > maxW * k && size > 5) { size *= 0.92; ctx.font = weight + ' ' + size * k + 'px ' + family; }
    var w = Math.ceil(ctx.measureText(text).width + size * k * 0.3), h = Math.ceil(size * k * 1.35);
    var rw = rot % 180 ? h : w, rh = rot % 180 ? w : h;
    cv.width = rw; cv.height = rh;
    ctx = cv.getContext('2d'); ctx.font = weight + ' ' + size * k + 'px ' + family;
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = HEB.test(text) ? 'rtl' : 'ltr';
    ctx.translate(rw / 2, rh / 2); ctx.rotate(rot * Math.PI / 180); ctx.fillText(text, 0, size * k * 0.06);
    return { url: cv.toDataURL('image/png'), w: rw / k, h: rh / k };
  }

  function pdfShape(doc, i, p, D, rgb) {
    var h = D / 2, a = p[2] * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    if (rgb) doc.setFillColor(rgb[0], rgb[1], rgb[2]); else { doc.setDrawColor(92, 92, 92); doc.setLineWidth(D * 0.07); doc.setLineJoin('round'); }
    var st = rgb ? 'F' : 'S';
    if (i === 0) { doc.roundedRect(p[0] - h * 0.9, p[1] - h * 0.9, D * 0.9, D * 0.9, D * 0.16, D * 0.16, st); return; }
    if (i === 1) { doc.circle(p[0], p[1], h * 0.97, st); return; }
    var pts = shapePoly(i).map(function (q) { var x = q[0] * h, y = q[1] * h; return [p[0] + x * ca - y * sa, p[1] + x * sa + y * ca]; });
    var segs = []; for (var k = 1; k < pts.length; k++) segs.push([pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]]);
    doc.lines(segs, pts[0][0], pts[0][1], [1, 1], st, true);
  }

  /* cards: [{number, name, cls}]  opt: {size:'std'|'sq', paper:'letter'|'a4', style:'bw'|'shapes'|'color', school, onProgress} -> Blob */
  function buildPdf(cards, opt) {
    var size = opt.size || 'std', paper = opt.paper || 'letter';
    if (opt.fontHe) NAMEFONT = opt.fontHe;
    var bc = brand().rgb;
    return Promise.all([loadJsPdf(), fontsReady()]).then(function (r) {
      var jsPDF = r[0].jsPDF, pg = pages(size, paper), st = styleOf(opt);
      var doc = new jsPDF({ unit: 'pt', format: paper === 'a4' ? 'a4' : 'letter', orientation: pg.orient, compress: true });
      var per = pg.rects.length, L0 = layout(pg.rects[0], size), c = L0.c;
      var letterImgs = LETTERS.map(function (t, i) { return st === 'shapes' ? textImg(t, '900', '"Frank Ruhl Libre", serif', L0.D * GLYPH[i].s, '#ffffff', 0, L0.letters[i][2]) : textImg(t, '900', '"Frank Ruhl Libre", serif', L0.D * 1.02, st === 'color' ? COLORS[i] : '#111111', 0, L0.letters[i][2]); });
      var rgb = COLORS.map(function (h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
      var bsd = textImg('בס״ד', '700', '"Frank Ruhl Libre", serif', c * 0.5, '#333333', 0, 0);
      var school = opt.school ? textImg(opt.school, '500', 'Rubik, sans-serif', c * 0.4, '#888888', L0.schoolMax, 0) : null;
      var i = 0;
      function step(resolve) {
        var end = Math.min(cards.length, i + 12);
        for (; i < end; i++) {
          var slot = i % per; if (i > 0 && slot === 0) doc.addPage();
          var rect = pg.rects[slot], Lo = layout(rect, size), card = cards[i];
          var ins = rect.inset || 8;
          if (pg.cut) pdfCutStrip(doc, pg);
          if (st === 'bw') doc.setDrawColor(154); else doc.setDrawColor(bc[0], bc[1], bc[2]);
          doc.setLineWidth(1.6); doc.roundedRect(rect.x + ins, rect.y + ins, rect.w - 2 * ins, rect.h - 2 * ins, 16, 16, 'S');
          if (per > 1 && slot === 0) { doc.setDrawColor(170); doc.setLineWidth(0.6); doc.setLineDashPattern([4, 4], 0); doc.line(rect.x + rect.w, 0, rect.x + rect.w, rect.h); doc.setLineDashPattern([], 0); }
          doc.setFillColor(0, 0, 0); doc.rect(Lo.mx, Lo.my, Lo.m, Lo.m, 'F');
          doc.setFillColor(255, 255, 255);
          whiteRuns(card.number - 1).forEach(function (w) { doc.rect(Lo.mx + w[1] * Lo.c - 0.15, Lo.my + w[0] * Lo.c - 0.15, (w[2] - w[1] + 1) * Lo.c + 0.3, Lo.c + 0.3, 'F'); });
          letterImgs.forEach(function (im, j) {
            var p = Lo.letters[j];
            if (st === 'shapes') pdfShape(doc, j, p, Lo.D, rgb[j]);
            // the letter sits a little lower inside the triangle and star, in the shape's own "down"
            var a = p[2] * Math.PI / 180, dy = st === 'shapes' ? Lo.D * (GLYPH[j].y - 0.06 * GLYPH[j].s) : Lo.D * (0.07 - 0.06 * 1.02);
            doc.addImage(im.url, 'PNG', p[0] - im.w / 2 - Math.sin(a) * dy, p[1] - im.h / 2 + Math.cos(a) * dy, im.w, im.h, 'L' + j, 'FAST');
          });
          doc.addImage(bsd.url, 'PNG', Lo.bsd[0] - bsd.w, Lo.bsd[1] - bsd.h * 0.12, bsd.w, bsd.h, 'BSD', 'FAST');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(c * 0.86); doc.setTextColor(20, 24, 58); doc.text('#' + card.number, Lo.num[0], Lo.num[1] + c * 0.72);
          if (school) doc.addImage(school.url, 'PNG', Lo.school[0] - school.w / 2, Lo.school[1] + c * 0.5 - school.h * 0.8, school.w, school.h, 'SCH', 'FAST');
          var nameY = Lo.name[1];
          if (card.cls) { var ci = textImg(card.cls, '500', nameFamily(), c * 0.48, '#555555', Lo.nameMax, 0); doc.addImage(ci.url, 'PNG', Lo.name[0] - ci.w / 2, nameY - ci.h * 0.8, ci.w, ci.h, undefined, 'FAST'); nameY -= c * 0.62; }
          if (card.name) { var ni = textImg(card.name, '700', nameFamily(), c * 0.95, '#14183a', Lo.nameMax, 0); doc.addImage(ni.url, 'PNG', Lo.name[0] - ni.w / 2, nameY - ni.h * 0.8, ni.w, ni.h, undefined, 'FAST'); }
        }
        if (opt.onProgress) opt.onProgress(i, cards.length);
        if (i < cards.length) setTimeout(function () { step(resolve); }, 0);
        else resolve(doc.output('blob'));
      }
      return new Promise(step);
    });
  }

  window.Cards = { preview: preview, buildPdf: buildPdf, LETTERS: LETTERS, COLORS: COLORS, SHAPES: SHAPES, shapeSvg: shapeSvg, drawCard: drawCard, pages: pages, layout: layout };
})();
