/* Printable answer cards: layout, on-screen preview and PDF.
   Each card: black-bordered 8x8 pattern in the middle, א on top,
   ב right, ג bottom, ד left (each upright when its edge is on top),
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

  function pages(size, paper) {
    var P = PAPER[paper] || PAPER.letter;
    if (size === 'big') return { w: P[0], h: P[1], orient: 'portrait', rects: [{ x: 0, y: 0, w: P[0], h: P[1] }] };
    return { w: P[0], h: P[1], orient: 'portrait', rects: [{ x: 0, y: 0, w: P[0], h: P[1] / 2 }, { x: 0, y: P[1] / 2, w: P[0], h: P[1] / 2 }] };
  }

  function layout(r, size) {
    var m = Math.min(r.w, r.h) * (size === 'big' ? 0.635 : 0.58), c = m / 8, g = 1.25 * c, L = 0.95 * c, pad = Math.max(16, 0.6 * c);
    var mx = r.x + (r.w - m) / 2, my = r.y + (r.h - m) / 2, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    return {
      m: m, c: c, mx: mx, my: my, pad: pad, L: L,
      letters: [[cx, my - g - L / 2, 0], [mx + m + g + L / 2, cy, 90], [cx, my + m + g + L / 2, 180], [mx - g - L / 2, cy, 270]],
      bsd: [r.x + r.w - pad, r.y + pad], num: [r.x + pad, r.y + pad],
      name: [r.x + pad, r.y + r.h - pad], nameMax: mx - g - r.x - pad * 1.4,
      school: [r.x + r.w - pad, r.y + r.h - pad], schoolMax: r.x + r.w - pad - (mx + m + g) - 4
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
  function drawCard(ctx, r, card, size, opt) {
    var Lo = layout(r, size), c = Lo.c;
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = brand().css; ctx.lineWidth = 1.6;
    roundRect(ctx, r.x + 8, r.y + 8, r.w - 16, r.h - 16, 14); ctx.stroke();
    ctx.fillStyle = '#000'; ctx.fillRect(Lo.mx, Lo.my, Lo.m, Lo.m);
    ctx.fillStyle = '#fff';
    whiteRuns(card.number - 1).forEach(function (w) { ctx.fillRect(Lo.mx + w[1] * c - 0.15, Lo.my + w[0] * c - 0.15, (w[2] - w[1] + 1) * c + 0.3, c + 0.3); });
    ctx.fillStyle = '#6b6b6b'; ctx.font = '900 ' + (Lo.L * 1.05) + 'px "Frank Ruhl Libre", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    Lo.letters.forEach(function (p, i) { ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(p[2] * Math.PI / 180); ctx.fillText(LETTERS[i], 0, Lo.L * 0.08); ctx.restore(); });
    ctx.fillStyle = '#333'; ctx.font = '700 ' + (c * 0.42) + 'px "Frank Ruhl Libre", serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.direction = 'rtl'; ctx.fillText('בס״ד', Lo.bsd[0], Lo.bsd[1]);
    ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillStyle = '#14183a';
    ctx.font = '700 ' + (c * 0.78) + 'px Rubik, sans-serif'; ctx.fillText('#' + card.number, Lo.num[0], Lo.num[1]);
    if (card.name) fitText(ctx, card.name, Lo.name[0], Lo.name[1] - (card.cls ? c * 0.5 : 0), Lo.nameMax, c * 0.62, '700', '#14183a', 'left');
    if (card.cls) fitText(ctx, card.cls, Lo.name[0], Lo.name[1], Lo.nameMax, c * 0.4, '500', '#555', 'left');
    if (opt && opt.school) fitText(ctx, opt.school, Lo.school[0], Lo.school[1], Lo.schoolMax, c * 0.36, '500', '#888', 'right');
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
    if (align === 'left') { ctx.textAlign = rtl ? 'right' : 'left'; ctx.fillText(text, rtl ? x + w : x, yBottom); }
    else { ctx.textAlign = rtl ? 'left' : 'right'; ctx.fillText(text, rtl ? x - w : x, yBottom); }
    ctx.direction = 'ltr';
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // small preview canvas of one card
  function preview(canvas, card, size, opt) {
    var pg = pages(size, (opt && opt.paper) || 'letter'), r = pg.rects[0], dpr = window.devicePixelRatio || 1;
    if (opt && opt.fontHe) NAMEFONT = opt.fontHe;
    var cssW = canvas.clientWidth || 360, s = cssW / r.w;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(r.h * s * dpr);
    canvas.style.height = (r.h * s) + 'px';
    var ctx = canvas.getContext('2d'); ctx.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
    return fontsReady().then(function () { drawCard(ctx, { x: 0, y: 0, w: r.w, h: r.h }, card, size, opt); });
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

  /* cards: [{number, name, cls}]  opt: {size:'std'|'big', paper:'letter'|'a4', school, onProgress} -> Blob */
  function buildPdf(cards, opt) {
    var size = opt.size || 'std', paper = opt.paper || 'letter';
    if (opt.fontHe) NAMEFONT = opt.fontHe;
    var bc = brand().rgb;
    return Promise.all([loadJsPdf(), fontsReady()]).then(function (r) {
      var jsPDF = r[0].jsPDF, pg = pages(size, paper);
      var doc = new jsPDF({ unit: 'pt', format: paper === 'a4' ? 'a4' : 'letter', orientation: 'portrait', compress: true });
      var per = pg.rects.length, L0 = layout(pg.rects[0], size), c = L0.c;
      var letterImgs = LETTERS.map(function (t, i) { return textImg(t, '900', '"Frank Ruhl Libre", serif', L0.L * 1.05, '#6b6b6b', 0, L0.letters[i][2]); });
      var bsd = textImg('בס״ד', '700', '"Frank Ruhl Libre", serif', c * 0.42, '#333333', 0, 0);
      var school = opt.school ? textImg(opt.school, '500', 'Rubik, sans-serif', c * 0.36, '#888888', L0.schoolMax, 0) : null;
      var i = 0;
      function step(resolve) {
        var end = Math.min(cards.length, i + 12);
        for (; i < end; i++) {
          var slot = i % per; if (i > 0 && slot === 0) doc.addPage();
          var rect = pg.rects[slot], Lo = layout(rect, size), card = cards[i];
          doc.setDrawColor(bc[0], bc[1], bc[2]); doc.setLineWidth(1.6); doc.roundedRect(rect.x + 8, rect.y + 8, rect.w - 16, rect.h - 16, 14, 14, 'S');
          if (per > 1 && slot === 0) { doc.setDrawColor(170); doc.setLineWidth(0.6); doc.setLineDashPattern([4, 4], 0); doc.line(0, rect.y + rect.h, rect.w, rect.y + rect.h); doc.setLineDashPattern([], 0); }
          doc.setFillColor(0, 0, 0); doc.rect(Lo.mx, Lo.my, Lo.m, Lo.m, 'F');
          doc.setFillColor(255, 255, 255);
          whiteRuns(card.number - 1).forEach(function (w) { doc.rect(Lo.mx + w[1] * Lo.c - 0.15, Lo.my + w[0] * Lo.c - 0.15, (w[2] - w[1] + 1) * Lo.c + 0.3, Lo.c + 0.3, 'F'); });
          letterImgs.forEach(function (im, j) { var p = Lo.letters[j]; doc.addImage(im.url, 'PNG', p[0] - im.w / 2, p[1] - im.h / 2, im.w, im.h, 'L' + j, 'FAST'); });
          doc.addImage(bsd.url, 'PNG', Lo.bsd[0] - bsd.w, Lo.bsd[1] - bsd.h * 0.12, bsd.w, bsd.h, 'BSD', 'FAST');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(c * 0.74); doc.setTextColor(20, 24, 58); doc.text('#' + card.number, Lo.num[0], Lo.num[1] + c * 0.62);
          var nameY = Lo.name[1];
          if (card.cls) { var ci = textImg(card.cls, '500', nameFamily(), c * 0.4, '#555555', Lo.nameMax, 0); doc.addImage(ci.url, 'PNG', Lo.name[0], nameY - ci.h, ci.w, ci.h, undefined, 'FAST'); nameY -= ci.h; }
          if (card.name) { var ni = textImg(card.name, '700', nameFamily(), c * 0.62, '#14183a', Lo.nameMax, 0); doc.addImage(ni.url, 'PNG', Lo.name[0], nameY - ni.h, ni.w, ni.h, undefined, 'FAST'); }
          if (school) doc.addImage(school.url, 'PNG', Lo.school[0] - school.w, Lo.school[1] - school.h, school.w, school.h, 'SCH', 'FAST');
        }
        if (opt.onProgress) opt.onProgress(i, cards.length);
        if (i < cards.length) setTimeout(function () { step(resolve); }, 0);
        else resolve(doc.output('blob'));
      }
      return new Promise(step);
    });
  }

  window.Cards = { preview: preview, buildPdf: buildPdf, LETTERS: LETTERS, drawCard: drawCard, pages: pages };
})();
