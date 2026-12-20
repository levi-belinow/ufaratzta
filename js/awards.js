/* After a game: printable certificates (winning classes, top students) and a result sheet for each class.
   Every page is drawn on a canvas (so Hebrew and any font print right) and put into one PDF. */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, LET = A.LET, HEB = /[\u0590-\u05FF]/;
  var COLORS = ['#2253E6', '#E11D48', '#E38900', '#059669'];
  var EN_PLACE = ['1st Place', '2nd Place', '3rd Place', '4th Place', '5th Place', '6th Place', '7th Place', '8th Place', '9th Place', '10th Place'];
  var HE_PLACE = ['מקום ראשון', 'מקום שני', 'מקום שלישי', 'מקום רביעי', 'מקום חמישי', 'מקום שישי', 'מקום שביעי', 'מקום שמיני', 'מקום תשיעי', 'מקום עשירי'];
  var MEDAL = [['#FFD54A', '#E8A400'], ['#E3E8EF', '#9AA5B4'], ['#F0B07A', '#B8692E']];

  function css(v, d) { return (getComputedStyle(document.documentElement).getPropertyValue(v) || d).trim() || d; }
  function loadResults(G0) {
    if (A.G.gid === G0.id && A.G.results) return Promise.resolve(A.G.results);
    return A.db.doc('results/' + G0.id).get().then(function (s) { return s && s.exists ? s.data() : { q: {} }; }).catch(function () { return { q: {} }; });
  }
  function students(G0, R) {
    var rq = (R && R.q) || {}, roster = G0.roster || {};
    return Object.keys(roster).map(function (card) {
      var pts = 0, ok = 0, ans = 0;
      Object.keys(rq).forEach(function (k) { var q = rq[k], Q = G0.questions[k] || {}; if (Q.tb) return; if (q.stud && card in q.stud) pts += q.stud[card]; if (q.resp && card in q.resp) { ans++; if (Q.kind !== 'survey' && (Q.correct || []).indexOf(q.resp[card]) >= 0) ok++; } });
      return { card: +card, name: roster[card][0], cid: roster[card][1], pts: pts, ok: ok, ans: ans };
    });
  }
  function gem(n) {   // 1–999 in Hebrew letters, with ׳ or ״
    var H = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'], T = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], O = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
    var r = n % 100, s = H[Math.floor(n / 100)] + (r === 15 ? 'טו' : r === 16 ? 'טז' : T[Math.floor(r / 10)] + O[r % 10]);
    return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳';
  }
  function hebDate(d) {
    try {
      var p = {}; new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
      var mon = ''; new Intl.DateTimeFormat('he-u-ca-hebrew', { month: 'long' }).formatToParts(d).forEach(function (x) { if (x.type === 'month') mon = x.value; });
      return gem(+p.day) + ' ' + mon + ' ' + gem((+p.year) % 1000);
    } catch (e) { return ''; }
  }
  function engDate(d) { return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); }
  function fontsReady() {
    if (!document.fonts) return Promise.resolve();
    return Promise.all(['900 60px "Frank Ruhl Libre"', '700 60px "Frank Ruhl Libre"', '400 60px "Secular One"', '400 60px "Lilita One"', '700 60px "Fredoka"', '700 60px "Rubik"', '500 60px "Rubik"'].map(function (f) { return document.fonts.load(f, 'אבג abc 123').catch(function () { }); }));
  }
  function nameFont(t, px) { return (HEB.test(t) ? '400 ' + px + 'px "Secular One", "Frank Ruhl Libre", serif' : '400 ' + px + 'px "Lilita One", "Fredoka", sans-serif'); }
  // draw text centred, shrinking it until it fits
  function fit(ctx, t, x, y, maxW, font, px, dir) {
    var s = px; ctx.font = font(t, s); while (ctx.measureText(t).width > maxW && s > 10) { s *= 0.94; ctx.font = font(t, s); }
    ctx.direction = dir || (HEB.test(t) ? 'rtl' : 'ltr'); ctx.fillText(t, x, y); ctx.direction = 'ltr';
  }
  function f(w, fam) { return function (t, px) { return w + ' ' + px + 'px ' + fam; }; }
  function shape(ctx, i, x, y, D, fill) {
    var h = D / 2; ctx.save(); ctx.translate(x, y); ctx.fillStyle = fill; ctx.beginPath();
    if (i === 0) { var r = D * 0.16, s = h * 0.9; ctx.moveTo(-s + r, -s); ctx.arcTo(s, -s, s, s, r); ctx.arcTo(s, s, -s, s, r); ctx.arcTo(-s, s, -s, -s, r); ctx.arcTo(-s, -s, s, -s, r); }
    else if (i === 1) ctx.arc(0, 0, h * 0.97, 0, Math.PI * 2);
    else if (i === 2) { ctx.moveTo(0, -h * 0.98); ctx.lineTo(h, h * 0.8); ctx.lineTo(-h, h * 0.8); }
    else { for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = (k % 2 ? 0.56 : 1) * h; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr + h * 0.08); } }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function frame(ctx, W, H) {
    var b1 = css('--b1', '#4338CA'), b2 = css('--b2', '#2563EB'), acc = css('--acc', '#FFC233');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, b1); g.addColorStop(1, b2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.fillRect(56, 56, W - 112, H - 112);
    ctx.strokeStyle = acc; ctx.lineWidth = 5; ctx.strokeRect(86, 86, W - 172, H - 172);
    ctx.fillStyle = '#FBFAF6'; ctx.fillRect(92, 92, W - 184, H - 184);
    [[0, 150, 150], [1, W - 150, 150], [2, 150, H - 150], [3, W - 150, H - 150]].forEach(function (c) { shape(ctx, c[0], c[1], c[2], 64, COLORS[c[0]]); });
    return { b1: b1, b2: b2, acc: acc };
  }

  /* ---------- one certificate (landscape, 2200 x 1700) ---------- */
  function drawCert(ctx, d) {
    var W = 2200, H = 1700, he = d.lang === 'he', th = frame(ctx, W, H), cx = W / 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#333'; ctx.font = '700 40px "Frank Ruhl Libre", serif'; ctx.textAlign = 'right'; ctx.direction = 'rtl'; ctx.fillText('בס״ד', W - 230, 175); ctx.direction = 'ltr'; ctx.textAlign = 'center';
    if (d.school) { ctx.fillStyle = '#555'; fit(ctx, d.school, cx, 250, 1500, f('700', '"Rubik", sans-serif'), 50); }
    ctx.fillStyle = th.b1; fit(ctx, he ? 'תעודת הצטיינות' : 'Certificate of Achievement', cx, 410, 1700, f('900', '"Frank Ruhl Libre", serif'), he ? 140 : 122);
    // medal
    var m = MEDAL[d.place - 1] || [th.b2, th.b1], my = 600;
    ctx.fillStyle = th.b1; ctx.beginPath(); ctx.moveTo(cx - 70, my + 40); ctx.lineTo(cx - 105, my + 190); ctx.lineTo(cx - 60, my + 165); ctx.lineTo(cx - 30, my + 200); ctx.lineTo(cx - 5, my + 60); ctx.fill();
    ctx.fillStyle = th.b2; ctx.beginPath(); ctx.moveTo(cx + 70, my + 40); ctx.lineTo(cx + 105, my + 190); ctx.lineTo(cx + 60, my + 165); ctx.lineTo(cx + 30, my + 200); ctx.lineTo(cx + 5, my + 60); ctx.fill();
    var mg = ctx.createLinearGradient(cx - 95, my - 95, cx + 95, my + 95); mg.addColorStop(0, m[0]); mg.addColorStop(1, m[1]);
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(cx, my, 100, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(cx, my, 80, 0, Math.PI * 2); ctx.stroke();
    if (d.kind === 'student') shape(ctx, 3, cx, my - 4, 110, '#fff');
    else { ctx.fillStyle = '#fff'; ctx.font = '700 110px "Fredoka", sans-serif'; ctx.fillText(String(d.place), cx, my + 40); }
    // what for
    var line = d.kind === 'student' ? (he ? 'תלמיד מצטיין · ' + (HE_PLACE[d.place - 1] || '') : 'Top Student · ' + (EN_PLACE[d.place - 1] || '')) :
      d.kind === 'member' ? (he ? 'הכיתה המנצחת · ' + (HE_PLACE[d.place - 1] || '') : 'Winning Class · ' + (EN_PLACE[d.place - 1] || '')) : (he ? HE_PLACE[d.place - 1] || '' : EN_PLACE[d.place - 1] || '');
    ctx.fillStyle = '#B07800'; fit(ctx, line, cx, 870, 1600, f('700', '"Rubik", sans-serif'), 64);
    ctx.fillStyle = '#14183A'; fit(ctx, d.who, cx, 1030, 1700, nameFont, 150);
    ctx.fillStyle = '#555';
    var sub = [];
    if (d.cls && d.kind !== 'class') sub.push(d.cls);
    if (d.rebbe) sub.push((he ? 'מלמד: ' : 'Rebbe: ') + d.rebbe);
    var bd = he ? 'rtl' : 'ltr';
    if (sub.length) fit(ctx, sub.join('  ·  '), cx, 1110, 1600, f('500', '"Rubik", sans-serif'), 46, bd);
    var I = function (t) { return '\u2068' + t + '\u2069'; };   // keeps a Hebrew/English title in one piece inside the other language
    var body = he ? '\u200F' + 'על הישגים מצוינים ב' + I(d.game) + (d.pts != null ? ' · ' + d.pts + ' נקודות' : '') : '\u200E' + 'for outstanding achievement in ' + I(d.game) + (d.pts != null ? ' · ' + d.pts + ' points' : '');
    ctx.fillStyle = '#333'; fit(ctx, body, cx, 1185, 1700, f('500', '"Rubik", sans-serif'), 44, bd);
    if (d.prize) {
      var pt = (he ? '\u200Fפרס: ' : '\u200EPrize: ') + '\u2068' + d.prize + '\u2069'; ctx.font = '700 46px "Rubik", sans-serif'; var pw = Math.min(1500, ctx.measureText(pt).width + 150);
      ctx.fillStyle = th.acc; roundRect(ctx, cx - pw / 2, 1218, pw, 84, 42); ctx.fill();
      shape(ctx, 3, he ? cx + pw / 2 - 56 : cx - pw / 2 + 56, 1260, 48, '#fff');
      ctx.fillStyle = '#14183A'; fit(ctx, pt, he ? cx - 20 : cx + 20, 1276, pw - 140, f('700', '"Rubik", sans-serif'), 44, bd);
    }
    // date and signatures
    ctx.fillStyle = '#666'; ctx.font = '500 36px "Rubik", sans-serif';
    ctx.direction = 'rtl'; ctx.fillText(hebDate(d.date), cx, 1372); ctx.direction = 'ltr'; ctx.fillText(engDate(d.date), cx, 1420);
    [[he ? cx + 560 : cx - 560, he ? 'מנהל' : 'Menahel', d.signer], [he ? cx - 560 : cx + 560, he ? 'מלמד' : 'Rebbe', d.rebbe]].forEach(function (s) {
      ctx.strokeStyle = '#999'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s[0] - 260, 1475); ctx.lineTo(s[0] + 260, 1475); ctx.stroke();
      ctx.fillStyle = '#444'; fit(ctx, s[2] ? s[1] + ' · ' + s[2] : s[1], s[0], 1525, 560, f('500', '"Rubik", sans-serif'), 36, bd);
    });
    ctx.fillStyle = '#9aa0b8'; ctx.font = '400 30px "Lilita One", sans-serif'; ctx.fillText('GishmaCard', cx, 1585);
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function certList(G0, R, o) {
    var out = [], rk = A.ranked(G0), prizes = G0.prizes || [], date = new Date(G0.ended || G0.created || Date.now());
    var base = { lang: o.lang, school: o.school, signer: o.signer, game: G0.title || 'GishmaCard', date: date };
    var nPl = o.places === 'all' ? rk.length : Math.min(rk.length, +o.places || 0);
    if (o.classes) rk.slice(0, nPl).forEach(function (c, i) { out.push(Object.assign({}, base, { kind: 'class', place: i + 1, who: c.name, rebbe: c.rebbe || '', pts: G0.totals[c.id] || 0, prize: prizes[i] || '' })); });
    var st = students(G0, R);
    if (o.top) st.filter(function (s) { return s.pts > 0; }).sort(function (a, b) { return b.pts - a.pts || b.ok - a.ok; }).slice(0, +o.topN || 3).forEach(function (s, i) {
      var c = rk.find(function (k) { return k.id === s.cid; }) || {}; out.push(Object.assign({}, base, { kind: 'student', place: i + 1, who: s.name, cls: c.name || '', rebbe: c.rebbe || '', pts: s.pts }));
    });
    if (o.members && rk[0]) st.filter(function (s) { return s.cid === rk[0].id; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'he'); }).forEach(function (s) {
      out.push(Object.assign({}, base, { kind: 'member', place: 1, who: s.name, cls: rk[0].name, rebbe: rk[0].rebbe || '', pts: null, prize: prizes[0] || '' }));
    });
    return out;
  }

  /* ---------- a result sheet for one class (portrait, 1700 x 2200; landscape when there are many questions) ---------- */
  function sheetPages(G0, R, cid, lang) {
    var qs = G0.questions || [], rq = (R && R.q) || {}, played = qs.map(function (Q, i) { return i; }).filter(function (i) { return rq[i]; });
    var c = (G0.classes || []).find(function (k) { return k.id === cid; }) || {}, rank = A.ranked(G0).findIndex(function (k) { return k.id === cid; }) + 1;
    var st = students(G0, R).filter(function (s) { return s.cid === cid; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'he'); });
    var land = played.length > 14, perRow = land ? 30 : 16, rowsPer = land ? 20 : 30, pages = [];
    var qChunks = []; for (var i = 0; i < Math.max(1, played.length); i += perRow) qChunks.push(played.slice(i, i + perRow));
    qChunks.forEach(function (qc) { for (var r = 0; r < Math.max(1, st.length); r += rowsPer) pages.push({ land: land, qc: qc, rows: st.slice(r, r + rowsPer), c: c, rank: rank, lang: lang, G0: G0, rq: rq, first: r === 0 }); });
    return pages;
  }
  function drawSheet(ctx, p, school) {
    var W = p.land ? 2200 : 1700, H = p.land ? 1700 : 2200, he = p.lang === 'he', G0 = p.G0, rq = p.rq, b1 = css('--b1', '#4338CA');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, b1); g.addColorStop(1, css('--b2', '#2563EB')); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 22);
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#333'; ctx.font = '700 34px "Frank Ruhl Libre", serif'; ctx.textAlign = 'right'; ctx.direction = 'rtl'; ctx.fillText('בס״ד', W - 90, 90); ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    if (school) { ctx.fillStyle = '#666'; ctx.font = '700 32px "Rubik", sans-serif'; ctx.direction = HEB.test(school) ? 'rtl' : 'ltr'; ctx.textAlign = HEB.test(school) ? 'right' : 'left'; ctx.fillText(school, HEB.test(school) ? W - 260 : 90, 90); ctx.direction = 'ltr'; ctx.textAlign = 'left'; }
    ctx.fillStyle = b1; ctx.font = '700 30px "Rubik", sans-serif'; ctx.fillText(he ? 'תוצאות הכיתה' : 'CLASS RESULTS', 90, 160);
    ctx.fillStyle = '#14183A'; ctx.font = nameFont(p.c.name || '', 84); ctx.direction = HEB.test(p.c.name) ? 'rtl' : 'ltr'; ctx.textAlign = 'left';
    ctx.fillText(p.c.name || '', 90, 255); ctx.direction = 'ltr';
    ctx.fillStyle = '#555'; ctx.font = '500 34px "Rubik", sans-serif';
    var info = [(p.c.rebbe ? (he ? 'מלמד: ' : 'Rebbe: ') + p.c.rebbe : ''), G0.title, engDate(new Date(G0.ended || G0.created || Date.now()))].filter(Boolean).join('   ·   ');
    ctx.fillText(info, 90, 315);
    ctx.textAlign = 'right'; ctx.fillStyle = '#14183A'; ctx.font = '700 46px "Fredoka", sans-serif';
    ctx.fillText((he ? 'מקום ' : 'Place ') + p.rank + '  ·  ' + (G0.totals[p.c.id] || 0) + (he ? ' נק׳' : ' pts'), W - 90, 255); ctx.textAlign = 'left';
    // table
    var x0 = 90, x1 = W - 90, top = 380, rh = p.land ? 58 : 56, nW = p.land ? 420 : 420, numW = 90, tailW = 220, qn = p.qc.length;
    var qW = qn ? Math.min(90, (x1 - x0 - nW - numW - tailW) / qn) : 0, qx = x0 + numW + nW, tx = qx + qW * qn;
    ctx.fillStyle = '#F1F3FA'; ctx.fillRect(x0, top, x1 - x0, rh * 2);
    ctx.fillStyle = '#555'; ctx.font = '700 26px "Rubik", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('#', x0 + numW / 2, top + rh * 0.65); ctx.textAlign = 'left'; ctx.fillText(he ? 'שם' : 'Name', x0 + numW + 10, top + rh * 0.65);
    ctx.fillText(he ? 'תשובה נכונה' : 'Right answer', x0 + numW + 10, top + rh * 1.65); ctx.textAlign = 'center';
    p.qc.forEach(function (qi, k) {
      var Q = G0.questions[qi] || {}, x = qx + qW * k + qW / 2;
      ctx.fillStyle = '#555'; ctx.font = '700 26px "Rubik", sans-serif'; ctx.fillText(Q.tb ? 'TB' : 'Q' + (qi + 1), x, top + rh * 0.65);
      var key = Q.kind === 'survey' ? '—' : (Q.correct || []).map(function (j) { return LET[j]; }).join(' ');
      ctx.fillStyle = '#059669'; ctx.font = '900 30px "Frank Ruhl Libre", serif'; ctx.fillText(key || '—', x, top + rh * 1.65);
    });
    ctx.fillStyle = '#555'; ctx.font = '700 26px "Rubik", sans-serif'; ctx.fillText(he ? 'נכון' : 'Right', tx + tailW * 0.27, top + rh * 0.65); ctx.fillText(he ? 'נק׳' : 'Points', tx + tailW * 0.75, top + rh * 0.65);
    var y = top + rh * 2;
    p.rows.forEach(function (s, r) {
      if (r % 2) { ctx.fillStyle = '#FAFBFE'; ctx.fillRect(x0, y, x1 - x0, rh); }
      ctx.fillStyle = '#888'; ctx.font = '500 26px "Rubik", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('#' + s.card, x0 + numW / 2, y + rh * 0.66);
      ctx.fillStyle = '#14183A'; ctx.font = '700 30px "Rubik", sans-serif';
      var nm = s.name; while (ctx.measureText(nm).width > nW - 20 && nm.length > 3) nm = nm.slice(0, -1);
      ctx.direction = HEB.test(nm) ? 'rtl' : 'ltr'; ctx.textAlign = HEB.test(nm) ? 'right' : 'left'; ctx.fillText(nm, HEB.test(nm) ? x0 + numW + nW - 12 : x0 + numW + 10, y + rh * 0.68); ctx.direction = 'ltr'; ctx.textAlign = 'center';
      p.qc.forEach(function (qi, k) {
        var Q = G0.questions[qi] || {}, q = rq[qi] || {}, a = q.resp ? q.resp[s.card] : undefined, x = qx + qW * k, sv = Q.kind === 'survey' || !(Q.correct || []).length;
        if (a == null) { ctx.fillStyle = '#bbb'; ctx.font = '500 28px "Rubik", sans-serif'; ctx.fillText('–', x + qW / 2, y + rh * 0.66); return; }
        var ok = !sv && (Q.correct || []).indexOf(a) >= 0;
        ctx.fillStyle = sv ? '#EEF0F6' : ok ? '#DDF5E9' : '#FDE4E8'; roundRect(ctx, x + 5, y + 6, qW - 10, rh - 12, 10); ctx.fill();
        ctx.fillStyle = sv ? '#555' : ok ? '#047857' : '#BE123C'; ctx.font = '900 30px "Frank Ruhl Libre", serif'; ctx.fillText(LET[a], x + qW / 2, y + rh * 0.68);
      });
      ctx.fillStyle = '#14183A'; ctx.font = '700 30px "Rubik", sans-serif';
      ctx.fillText(s.ok + '/' + p.qc.filter(function (qi) { var Q = G0.questions[qi] || {}; return !Q.tb && Q.kind !== 'survey' && (Q.correct || []).length; }).length, tx + tailW * 0.27, y + rh * 0.68);
      ctx.fillText(String(s.pts), tx + tailW * 0.75, y + rh * 0.68);
      ctx.strokeStyle = '#E6E8F0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y + rh); ctx.lineTo(x1, y + rh); ctx.stroke();
      y += rh;
    });
    // % right per question for the whole class
    ctx.fillStyle = '#F1F3FA'; ctx.fillRect(x0, y, x1 - x0, rh); ctx.fillStyle = '#555'; ctx.font = '700 26px "Rubik", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(he ? '% מהכיתה צדקו' : '% of class right', x0 + numW + 10, y + rh * 0.66); ctx.textAlign = 'center';
    p.qc.forEach(function (qi, k) { var per = (rq[qi] && rq[qi].per && rq[qi].per[p.c.id]) || null, Q = G0.questions[qi] || {}; ctx.fillText(per && per.n && Q.kind !== 'survey' ? Math.round(per.ok * 100 / per.n) + '%' : '—', qx + qW * k + qW / 2, y + rh * 0.66); });
    ctx.fillStyle = '#9aa0b8'; ctx.font = '400 26px "Lilita One", sans-serif'; ctx.fillText('GishmaCard', W / 2, H - 60);
  }

  /* ---------- canvas pages -> one PDF ---------- */
  var jsPdfLoading = null;
  function loadJsPdf() {
    if (window.jspdf) return Promise.resolve(window.jspdf);
    if (jsPdfLoading) return jsPdfLoading;
    jsPdfLoading = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload = function () { res(window.jspdf); }; s.onerror = function () { jsPdfLoading = null; rej(new Error('PDF library did not load')); }; document.head.appendChild(s); });
    return jsPdfLoading;
  }
  async function toPdf(items, draw, onProgress) {
    var r = await Promise.all([loadJsPdf(), fontsReady()]), doc = null, K = 0.8;
    for (var i = 0; i < items.length; i++) {
      var land = items[i].land !== false, W = land ? 2200 : 1700, H = land ? 1700 : 2200, cv = document.createElement('canvas');
      cv.width = W * K; cv.height = H * K; var ctx = cv.getContext('2d'); ctx.scale(K, K); draw(ctx, items[i]);
      var o = land ? 'landscape' : 'portrait';
      if (!doc) doc = new r[0].jsPDF({ unit: 'pt', format: 'letter', orientation: o, compress: true }); else doc.addPage('letter', o);
      var pw = land ? 792 : 612, ph = land ? 612 : 792;
      doc.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
      if (onProgress) onProgress(i + 1, items.length);
      await new Promise(function (res) { setTimeout(res, 0); });
    }
    return doc.output('blob');
  }
  function previewInto(cv, item, draw) {
    var land = item.land !== false, W = land ? 2200 : 1700, H = land ? 1700 : 2200, K = (cv.clientWidth || 520) * (window.devicePixelRatio || 1) / W;
    cv.width = W * K; cv.height = H * K; cv.style.aspectRatio = W + '/' + H;
    return fontsReady().then(function () { var ctx = cv.getContext('2d'); ctx.setTransform(K, 0, 0, K, 0, 0); draw(ctx, item); });
  }
  function fileName(G0, what) { return ((G0.title || 'GishmaCard').replace(/[^\w\u0590-\u05FF .-]/g, '').trim() || 'GishmaCard') + ' ' + what + '.pdf'; }

  /* ---------- the windows ---------- */
  A.certificates = async function (G0) {
    var s = A.settings(), R = await loadResults(G0), lang = s.certLang || (HEB.test(G0.title || '') ? 'he' : 'en');
    A.modal('<div class="spread"><h2 style="margin:0">Certificates</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">Ready to print, with the yeshiva’s name, the class, the Rebbe and the prize.</p>' +
      '<div class="certgrid"><div class="stack">' +
      '<div><label>Language</label><div class="seg" id="clang"><button type="button" data-v="he"' + (lang === 'he' ? ' class="on"' : '') + '>עברית</button><button type="button" data-v="en"' + (lang === 'en' ? ' class="on"' : '') + '>English</button></div></div>' +
      '<label class="chk"><input type="checkbox" id="cc" checked><span>Winning classes — <select id="cpl" style="width:auto;display:inline-block;min-height:34px;padding:2px 8px"><option value="1">1st place</option><option value="2">top 2</option><option value="3" selected>top 3</option><option value="all">every class</option></select></span></label>' +
      '<label class="chk"><input type="checkbox" id="ct" checked><span>Top students — <select id="ctn" style="width:auto;display:inline-block;min-height:34px;padding:2px 8px"><option value="1">best 1</option><option value="3" selected>best 3</option><option value="5">best 5</option><option value="10">best 10</option></select></span></label>' +
      '<label class="chk"><input type="checkbox" id="cm"><span>A certificate for every student in the winning class</span></label>' +
      '<div><label for="csc">Yeshiva / school name</label><input id="csc" dir="auto" value="' + esc(s.school || '') + '"></div>' +
      '<div><label for="csg">Signed by (Menahel)</label><input id="csg" dir="auto" placeholder="Rabbi …" value="' + esc(s.signer || '') + '"></div>' +
      (G0.prizes && G0.prizes.some(Boolean) ? '<p class="small muted" style="margin:0">Prizes from the game are printed on the winners’ certificates.</p>' : '<p class="small muted" style="margin:0">Tip: set prizes when you start a game and they’ll print here.</p>') +
      '</div><div><canvas id="cprev" class="certprev"></canvas><p class="small muted" id="cmsg" style="text-align:center"></p></div></div>' +
      '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Close</button><button class="btn gold" id="cgo">Download PDF</button></div>', function (box) {
      box.classList.add('wide');
      function opts() { var on = $('#clang .on', box); return { lang: on ? on.dataset.v : 'en', classes: $('#cc', box).checked, places: $('#cpl', box).value, top: $('#ct', box).checked, topN: $('#ctn', box).value, members: $('#cm', box).checked, school: $('#csc', box).value.trim(), signer: $('#csg', box).value.trim() }; }
      function prev() { var l = certList(G0, R, opts()); $('#cmsg', box).textContent = l.length ? l.length + ' certificate' + (l.length > 1 ? 's' : '') : 'Nothing chosen yet'; if (l.length) previewInto($('#cprev', box), l[0], drawCert); }
      $('#clang', box).onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; $$('#clang button', box).forEach(function (x) { x.classList.toggle('on', x === b); }); prev(); };
      box.addEventListener('change', prev); var t; box.addEventListener('input', function () { clearTimeout(t); t = setTimeout(prev, 300); });
      prev();
      $('#cgo', box).onclick = async function () {
        var o = opts(), l = certList(G0, R, o); if (!l.length) { A.note('Choose at least one kind of certificate.'); return; }
        var b = this; b.disabled = true;
        if (o.signer !== (s.signer || '') || o.lang !== s.certLang || (o.school && o.school !== s.school)) A.save('config/settings', Object.assign(A.clone(A.S.settings || {}), { signer: o.signer, certLang: o.lang, school: o.school || s.school }));
        try {
          var blob = await toPdf(l, drawCert, function (i, n) { $('#cmsg', box).textContent = 'Making certificates… ' + i + ' of ' + n; });
          $('#cmsg', box).textContent = l.length + ' certificates ready — print on cardstock for the nicest result.';
          await A.downloadFile(fileName(G0, 'certificates'), blob);
        } catch (e) { console.error(e); $('#cmsg', box).textContent = 'Couldn’t make the PDF: ' + (e.message || e); }
        b.disabled = false;
      };
    });
  };
  A.classSheets = async function (G0) {
    var s = A.settings(), R = await loadResults(G0), lang = s.certLang || 'en';
    A.modal('<div class="spread"><h2 style="margin:0">Class result sheets</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">One sheet per class: every student’s answer to every question, right or wrong, with their points — for the Rebbe.</p>' +
      '<div class="certgrid"><div class="stack"><div><label>Classes</label><div class="rowx">' + A.ranked(G0).map(function (c) { return '<label class="chip" style="margin:0"><input type="checkbox" checked value="' + esc(c.id) + '" style="width:auto;min-height:0"> <span class="dot" style="background:' + esc(c.color) + '"></span><span dir="auto">' + esc(c.name) + '</span></label>'; }).join('') + '</div></div>' +
      '<div><label>Headings</label><div class="seg" id="slang"><button type="button" data-v="he"' + (lang === 'he' ? ' class="on"' : '') + '>עברית</button><button type="button" data-v="en"' + (lang === 'en' ? ' class="on"' : '') + '>English</button></div></div>' +
      '<p class="small muted" style="margin:0"><span style="color:#047857;font-weight:800">Green</span> = right, <span style="color:#BE123C;font-weight:800">red</span> = wrong, – = didn’t answer.</p></div>' +
      '<div><canvas id="sprev" class="certprev"></canvas><p class="small muted" id="smsg" style="text-align:center"></p></div></div>' +
      '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Close</button><button class="btn gold" id="sgo">Download PDF</button></div>', function (box) {
      box.classList.add('wide');
      function pages() { var on = $('#slang .on', box), lg = on ? on.dataset.v : 'en', out = []; $$('.chip input', box).filter(function (i) { return i.checked; }).forEach(function (i) { out = out.concat(sheetPages(G0, R, i.value, lg)); }); return out; }
      function draw(ctx, p) { drawSheet(ctx, p, s.school); }
      function prev() { var p = pages(); $('#smsg', box).textContent = p.length ? p.length + ' page' + (p.length > 1 ? 's' : '') : 'Choose a class'; if (p.length) previewInto($('#sprev', box), p[0], draw); }
      $('#slang', box).onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; $$('#slang button', box).forEach(function (x) { x.classList.toggle('on', x === b); }); prev(); };
      box.addEventListener('change', prev); prev();
      $('#sgo', box).onclick = async function () {
        var p = pages(); if (!p.length) { A.note('Choose at least one class.'); return; }
        var b = this; b.disabled = true;
        try { var blob = await toPdf(p, draw, function (i, n) { $('#smsg', box).textContent = 'Making sheets… ' + i + ' of ' + n; }); $('#smsg', box).textContent = p.length + ' pages ready.'; await A.downloadFile(fileName(G0, 'class results'), blob); }
        catch (e) { console.error(e); $('#smsg', box).textContent = 'Couldn’t make the PDF: ' + (e.message || e); }
        b.disabled = false;
      };
    });
  };
  A.awardsPanel = function (G0) {
    return '<div class="panel awards"><div class="aw-ic" aria-hidden="true">🏆</div><div class="grow"><h3 style="margin:0">Certificates & result sheets</h3><p class="small muted" style="margin:4px 0 0">Certificates for the winning classes and top students, and a sheet for each class showing who answered what.</p></div>' +
      '<div class="rowx"><button class="btn gold" data-aw="cert">Certificates</button><button class="btn ghost" data-aw="sheets">Class result sheets</button></div></div>';
  };
  A.bindAwards = function (el, G0) {
    $$('[data-aw]', el).forEach(function (b) { b.onclick = function () { (b.dataset.aw === 'cert' ? A.certificates : A.classSheets)(G0); }; });
  };
  A._awards = { drawCert: drawCert, certList: certList, sheetPages: sheetPages, drawSheet: drawSheet, students: students };
})();
