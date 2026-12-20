/* Import from files: student lists (Excel, CSV, text, Word) and questions (Excel/CSV incl. Kahoot's
   template, Word, text, or a ZIP of a spreadsheet plus its pictures). Libraries load only when needed. */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, LET = A.LET;
  var LIB = {
    XLSX: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
    JSZip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
    mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.13.0/mammoth.browser.min.js'
  };
  var loading = {};
  function lib(name) {
    if (window[name]) return Promise.resolve(window[name]);
    if (loading[name]) return loading[name];
    loading[name] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = LIB[name];
      s.onload = function () { window[name] ? res(window[name]) : rej(new Error(name + ' did not load')); };
      s.onerror = function () { loading[name] = null; rej(new Error('Could not load the file reader. Check the internet connection.')); };
      document.head.appendChild(s);
    });
    return loading[name];
  }
  var IMG = /\.(jpe?g|png|gif|webp|bmp)$/i, SHEET = /\.(xlsx|xlsm|xls|csv|tsv|ods)$/i, DOC = /\.docx$/i, TXT = /\.txt$/i, ZIP = /\.zip$/i;
  function base(n) { return String(n || '').split(/[\\/]/).pop().toLowerCase().trim(); }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  /* unpack a drop: spreadsheets, documents, text and pictures (ZIPs are opened) */
  async function collect(files) {
    var out = { sheets: [], docs: [], texts: [], images: {}, other: [] };
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (ZIP.test(f.name)) {
        out.zipName = out.zipName || f.name;
        var JSZip = await lib('JSZip'), zip = await JSZip.loadAsync(f), names = Object.keys(zip.files);
        for (var j = 0; j < names.length; j++) {
          var e = zip.files[names[j]]; if (e.dir || /(^|\/)(__MACOSX|\.)/.test(names[j])) continue;
          var blob = await e.async('blob'), file = new File([blob], base(names[j]), { type: IMG.test(names[j]) ? 'image/' + names[j].split('.').pop().toLowerCase().replace('jpg', 'jpeg') : '' });
          add(out, file);
        }
      } else add(out, f);
    }
    return out;
  }
  function add(out, f) {
    if (IMG.test(f.name)) out.images[base(f.name)] = f;
    else if (SHEET.test(f.name)) out.sheets.push(f);
    else if (DOC.test(f.name)) out.docs.push(f);
    else if (TXT.test(f.name)) out.texts.push(f);
    else out.other.push(f);
  }
  async function readRows(f) {
    var XLSX = await lib('XLSX'), buf = await f.arrayBuffer();
    var wb = XLSX.read(buf, { type: 'array', codepage: 65001 });
    for (var i = 0; i < wb.SheetNames.length; i++) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]], { header: 1, raw: false, defval: '' })
        .map(function (r) { return r.map(norm); }).filter(function (r) { return r.some(Boolean); });
      if (rows.length) return rows;
    }
    return [];
  }
  async function readText(f) {
    if (DOC.test(f.name)) { var m = await lib('mammoth'); var r = await m.extractRawText({ arrayBuffer: await f.arrayBuffer() }); return (r.value || '').replace(/\n\n/g, '\n'); }
    return await f.text();
  }

  /* ---------- the drop zone ---------- */
  function dropZone(box, opt) {
    var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    var title = touch ? opt.title.replace(/^Drop (.*) here$/, 'Tap to choose $1') : opt.title;
    box.innerHTML = '<label class="drop" tabindex="0"><input type="file" class="vh" ' + (opt.multiple ? 'multiple ' : '') + 'accept="' + opt.accept + '"><span class="dicon" aria-hidden="true">⇪</span><b>' + esc(title) + '</b><span class="small muted">' + esc(opt.hint) + '</span><span class="btn sm ghost">Choose file' + (opt.multiple ? 's' : '') + '</span></label>';
    var lab = box.querySelector('.drop'), inp = box.querySelector('input');
    function go(fs) { lab.classList.add('compact'); opt.onFiles(fs); }
    inp.onchange = function () { if (inp.files.length) go(Array.prototype.slice.call(inp.files)); inp.value = ''; };
    ['dragenter', 'dragover'].forEach(function (t) { lab.addEventListener(t, function (e) { e.preventDefault(); lab.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { lab.addEventListener(t, function (e) { e.preventDefault(); lab.classList.remove('over'); }); });
    lab.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files; if (f && f.length) go(Array.prototype.slice.call(f)); });
  }

  /* =============== STUDENTS =============== */
  var H_NAME = /^(name|full ?name|student( name)?|talmid|שם( מלא| התלמיד| תלמיד)?|תלמיד)$/i, H_FIRST = /(first|given|פרטי)/i, H_LAST = /(last|surname|family|משפחה)/i,
    H_CLASS = /(class|grade|group|team|homeroom|כיתה|כתה|קבוצה|שיעור)/i, H_CARD = /(card|number|^no\.?$|^#$|מספר|כרטיס)/i;
  function guessStudents(rows) {
    var hi = -1, map = { name: -1, first: -1, last: -1, cls: -1, card: -1 };
    for (var r = 0; r < Math.min(rows.length, 8) && hi < 0; r++) {
      var row = rows[r], hit = false;
      row.forEach(function (c, i) {
        if (!c) return;
        if (H_NAME.test(c) && map.name < 0) { map.name = i; hit = true; }
        else if (H_FIRST.test(c) && map.first < 0) { map.first = i; hit = true; }
        else if (H_LAST.test(c) && map.last < 0) { map.last = i; hit = true; }
        else if (H_CLASS.test(c) && map.cls < 0) { map.cls = i; hit = true; }
        else if (H_CARD.test(c) && map.card < 0) { map.card = i; hit = true; }
      });
      if (hit) hi = r;
    }
    if (hi < 0) { map.name = 0; }  // no header: first column is the name
    if (map.name < 0 && map.first < 0 && map.last < 0) map.name = 0;
    return { header: hi, map: map, cols: Math.max.apply(null, rows.map(function (r) { return r.length; })) };
  }

  A.importStudents = function () {
    A.modal('<div class="spread"><h2 style="margin:0">Import students</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">An Excel or CSV export from your school office works, or a Word or text file with one name per line. Hebrew or English column names are fine.</p>' +
      '<div id="idrop"></div><div id="istep"></div>' +
      '<div class="rowx" style="margin-top:12px"><button class="btn sm ghost" id="itpl">Download a template</button></div>', function (box, close) {
      box.classList.add('wide');
      dropZone($('#idrop', box), { accept: '.xlsx,.xls,.csv,.tsv,.ods,.txt,.docx', title: 'Drop the student list here', hint: 'Excel, CSV, Word or text', onFiles: function (fs) { load(fs[0]); } });
      $('#itpl', box).onclick = async function () {
        try {
          var XLSX = await lib('XLSX'), wb = XLSX.utils.book_new();
          var ws = XLSX.utils.aoa_to_sheet([['Name · שם', 'Class · כיתה', 'Card # (optional) · מספר כרטיס'], ['מנחם מענדל כהן', 'כיתה ז׳', ''], ['לוי יצחק גרינברג', 'כיתה ז׳', ''], ['Yosef Levine', 'כיתה ח׳', '']]);
          ws['!cols'] = [{ wch: 28 }, { wch: 16 }, { wch: 28 }];
          XLSX.utils.book_append_sheet(wb, ws, 'Students');
          await A.downloadFile('GishmaCard students template.xlsx', new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })]));
        } catch (e) { A.note(e.message || 'Could not make the template'); }
      };
      async function load(f) {
        var st = $('#istep', box); st.innerHTML = '<p class="muted">Reading ' + esc(f.name) + '…</p>';
        try {
          var rows;
          if (SHEET.test(f.name)) rows = await readRows(f);
          else rows = (await readText(f)).split(/\r?\n/).map(norm).filter(Boolean).map(function (l) { return [l.replace(/^\s*(\d+[.)]|[-•*])\s*/, '')]; });
          if (!rows.length) { st.innerHTML = '<p class="muted">That file looks empty.</p>'; return; }
          mapping(rows, guessStudents(rows), f.name);
        } catch (e) { console.error(e); st.innerHTML = '<p class="muted">Couldn’t read that file: ' + esc(e.message || e) + '</p>'; }
      }
      function mapping(rows, g, fname) {
        var st = $('#istep', box), heads = g.header >= 0 ? rows[g.header] : null;
        function colOpts(sel, none) {
          var o = none ? '<option value="-1">— none —</option>' : '';
          for (var i = 0; i < g.cols; i++) o += '<option value="' + i + '"' + (sel === i ? ' selected' : '') + '>' + esc(heads && heads[i] ? heads[i] : 'Column ' + (i + 1)) + '</option>';
          return o;
        }
        var cls = A.S.classes;
        var colName = function (i) { return i >= 0 ? (heads && heads[i] ? heads[i] : 'column ' + (i + 1)) : ''; };
        var found = [g.map.name >= 0 ? 'Name ← ' + colName(g.map.name) : 'Name ← ' + [colName(g.map.first), colName(g.map.last)].filter(Boolean).join(' + '), g.map.cls >= 0 ? 'Class ← ' + colName(g.map.cls) : '', g.map.card >= 0 ? 'Card # ← ' + colName(g.map.card) : ''].filter(Boolean);
        st.innerHTML = '<div class="panel tint" style="margin-top:14px"><details class="cols"' + (g.header < 0 ? ' open' : '') + '><summary><span>' + found.map(function (x) { return '<span class="pill"><bdi>' + esc(x) + '</bdi></span>'; }).join(' ') + '</span><span class="btn sm ghost">Change columns</span></summary><div class="f2" style="margin-top:10px">' +
          '<div><label>Full name column</label><select id="mName">' + colOpts(g.map.name, true) + '</select></div>' +
          '<div><label>…or first name</label><select id="mFirst">' + colOpts(g.map.first, true) + '</select></div>' +
          '<div><label>…and last name</label><select id="mLast">' + colOpts(g.map.last, true) + '</select></div>' +
          '<div><label>Class column</label><select id="mClass">' + colOpts(g.map.cls, true) + '</select></div>' +
          '<div><label>Card number column</label><select id="mCard">' + colOpts(g.map.card, true) + '</select></div></div></details>' +
          '<div class="f2" style="margin-top:10px"><div><label>Put the students in</label><select id="mDest"><option value="__col">The class in the class column (new classes are made)</option>' + cls.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '<option value="__new">A new class…</option></select></div>' +
          '<div id="mNewWrap" hidden><label>New class name</label><input id="mNew" dir="auto" placeholder="כיתה ז׳"></div></div>' +
          '<label class="chk"><input type="checkbox" id="mSkip" checked><span>Skip names that are already in that class</span></label></div>' +
          '<div id="mPrev" style="margin-top:12px"></div><div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="mGo">Import</button></div>';
        if (g.map.cls < 0) $('#mDest', st).value = cls.length ? cls[0].id : '__new';
        function people() {
          var n = +$('#mName', st).value, fi = +$('#mFirst', st).value, la = +$('#mLast', st).value, c = +$('#mClass', st).value, k = +$('#mCard', st).value, out = [];
          rows.slice(g.header + 1).forEach(function (r) {
            var name = n >= 0 && r[n] ? r[n] : [fi >= 0 ? r[fi] : '', la >= 0 ? r[la] : ''].filter(Boolean).join(' ');
            name = norm(name); if (!name) return;
            var card = k >= 0 ? parseInt(r[k], 10) : NaN;
            out.push({ name: name, cls: c >= 0 ? norm(r[c]) : '', card: card >= 1 && card <= 1000 ? card : null });
          });
          return out;
        }
        function preview() {
          var p = people(), dest = $('#mDest', st).value;
          $('#mNewWrap', st).hidden = dest !== '__new';
          var groups = {};
          p.forEach(function (x) { var key = dest === '__col' ? (x.cls || '(no class)') : dest === '__new' ? ($('#mNew', st).value || 'New class') : (cls.find(function (c) { return c.id === dest; }) || {}).name; (groups[key] = groups[key] || []).push(x); });
          $('#mPrev', st).innerHTML = '<b>' + p.length + ' students</b> → ' + Object.keys(groups).map(function (k) { return '<span class="pill" style="margin:2px"><bdi>' + esc(k) + '</bdi> · ' + groups[k].length + '</span>'; }).join(' ') +
            '<div class="names" style="margin-top:8px">' + p.slice(0, 24).map(function (x) { return '<span dir="auto">' + esc(x.name) + '</span>'; }).join('') + (p.length > 24 ? '<span>+' + (p.length - 24) + ' more</span>' : '') + '</div>';
        }
        st.addEventListener('change', preview); st.addEventListener('input', preview); preview();
        $('#mGo', st).onclick = async function () {
          var p = people(), dest = $('#mDest', st).value, skip = $('#mSkip', st).checked;
          if (!p.length) { A.note('No names found.'); return; }
          if (dest === '__new' && !$('#mNew', st).value.trim()) { $('#mNew', st).focus(); return; }
          var b = this; b.disabled = true;
          var byKey = {}, touched = {}, used = new Set(A.allStudents().map(function (s) { return s.card; })), added = 0, skipped = 0, made = 0;
          A.S.classes.forEach(function (c) { byKey[norm(c.name).toLowerCase()] = A.clone(c); });
          function target(x) {
            var name = dest === '__col' ? (x.cls || 'Imported') : dest === '__new' ? $('#mNew', st).value.trim() : null;
            if (!name) { var c = A.S.classes.find(function (k) { return k.id === dest; }); name = c.name; }
            var key = norm(name).toLowerCase();
            if (!byKey[key]) { byKey[key] = { id: A.newId(), name: name, color: A.COLORS[(A.S.classes.length + made) % A.COLORS.length], order: A.S.classes.length + made, students: [] }; made++; }
            return byKey[key];
          }
          p.forEach(function (x) {
            var c = target(x); c.students = c.students || [];
            if (skip && c.students.some(function (s) { return norm(s.name).toLowerCase() === x.name.toLowerCase(); })) { skipped++; return; }
            var card = x.card && !used.has(x.card) ? x.card : null;
            if (!card) { for (var i = 1; i <= 1000; i++) if (!used.has(i)) { card = i; break; } }
            if (!card) return;
            used.add(card); c.students.push({ id: A.newId(), name: x.name, card: card }); touched[c.id] = c; added++;
          });
          for (var id in touched) { var c = touched[id]; await A.save('classes/' + id, { name: c.name, color: c.color, order: c.order || 0, rebbe: c.rebbe || '', students: c.students }); }
          close(); A.note(added + ' students added' + (made ? ' · ' + made + ' new class' + (made > 1 ? 'es' : '') : '') + (skipped ? ' · ' + skipped + ' already there' : ''), 4000);
        };
      }
    });
  };

  /* =============== QUESTIONS =============== */
  var H_Q = /(question|שאלה)/i, H_ANS = /(answer|option|choice|תשובה|אפשרות)\s*[#-]?\s*([1-4a-dא-ד])(?![\w\u0590-\u05FF])/i, H_ANS_ONLY = /^([1-4a-dא-ד])[.)]?$/i,
    H_OK = /(correct|right|key|נכונ)/i, H_TIME = /(time|timer|sec|זמן)/i, H_PTS = /(points|score|נקוד)/i, H_IMG = /(image|picture|photo|pic|תמונה)/i, H_MODE = /(marking|mode|סימון)/i;
  function idxOf(tok) {
    tok = String(tok).trim().replace(/[.)]$/, '');
    if (/^[1-4]$/.test(tok)) return +tok - 1;
    var l = 'abcd'.indexOf(tok.toLowerCase()); if (tok.length === 1 && l >= 0) return l;
    var h = 'אבגד'.indexOf(tok); if (tok.length === 1 && h >= 0) return h;
    return -1;
  }
  function correctFrom(cell, answers) {
    var raw = norm(cell); if (!raw) return [];
    var parts = raw.split(/\s*[,;/&+]\s*|\s+and\s+|\s+ו/), out = [];
    parts.forEach(function (t) {
      var i = idxOf(t);
      if (i < 0) i = answers.findIndex(function (a) { return a && norm(a).toLowerCase() === norm(t).toLowerCase(); });
      if (i >= 0 && out.indexOf(i) < 0) out.push(i);
    });
    if (!out.length) { var i2 = answers.findIndex(function (a) { return a && norm(a).toLowerCase() === raw.toLowerCase(); }); if (i2 >= 0) out.push(i2); }
    return out.sort();
  }
  var TRUE = /^(true|yes|נכון|כן)$/i, FALSE = /^(false|no|לא נכון|לא)$/i;
  function makeQ(text, answers, correct, extra) {
    var s = A.settings(), lang = A.HEB.test(text) ? 'he' : 'en';
    answers = answers.map(norm).slice(0, 4);
    while (answers.length > 2 && !answers[answers.length - 1]) answers.pop();
    correct = correct.filter(function (i) { return i < answers.length; });
    var q = { id: A.newId(), kind: 'mc', lang: lang, text: norm(text), choices: [0, 1, 2, 3].map(function (i) { return answers[i] || ''; }), n: Math.max(2, answers.length), correct: correct, points: s.defPoints, mode: s.defMode, thr: 80, penalty: 0, double: false, timer: 0 };
    if (answers.length === 2 && TRUE.test(answers[0]) && FALSE.test(answers[1])) { q.kind = 'tf'; q.correct = correct.length ? [correct[0]] : [0]; }
    if (!correct.length) { q.kind = 'survey'; q.mode = 'none'; q.correct = []; }
    if (extra) {
      if (extra.points >= 0 && !isNaN(extra.points)) q.points = extra.points;
      if (extra.timer > 0) q.timer = Math.min(600, extra.timer);
      if (extra.mode) q.mode = extra.mode;
      if (extra.img) q._img = extra.img;
    }
    return q;
  }
  function fromRows(rows) {
    var hi = -1, m;
    for (var r = 0; r < Math.min(rows.length, 15); r++) {
      m = { q: -1, a: [], ok: -1, time: -1, pts: -1, img: -1, mode: -1 };
      if (rows[r].some(function (c) { return H_Q.test(c) && c.length < 80; })) {
        rows[r].forEach(function (c, i) {
          if (c.length >= 80) return;
          var am = c.match(H_ANS) || c.match(H_ANS_ONLY);
          if (H_Q.test(c) && m.q < 0) m.q = i;
          else if (H_OK.test(c) && m.ok < 0) m.ok = i;
          else if (am && m.a.length < 4) m.a.push(i);
          else if (H_TIME.test(c) && m.time < 0) m.time = i;
          else if (H_PTS.test(c) && m.pts < 0) m.pts = i;
          else if (H_IMG.test(c) && m.img < 0) m.img = i;
          else if (H_MODE.test(c) && m.mode < 0) m.mode = i;
        });
        if (m.q >= 0 && m.a.length >= 2) { hi = r; break; }
      }
    }
    if (hi < 0) { m = { q: 0, a: [1, 2, 3, 4], ok: 5, time: -1, pts: -1, img: -1, mode: -1 }; }  // no header: question, 4 answers, correct
    var qs = [], skipped = 0, num = 0;
    rows.slice(hi + 1).forEach(function (r) {
      var text = r[m.q]; if (!text) { if (r.some(Boolean)) skipped++; return; }
      num++;
      var answers = m.a.map(function (i) { return r[i] || ''; }), correct = m.ok >= 0 ? correctFrom(r[m.ok], answers) : [];
      var modeRaw = m.mode >= 0 ? norm(r[m.mode]).toLowerCase() : '', mode = /each|per/.test(modeRaw) ? 'each' : /all|nothing/.test(modeRaw) ? 'all' : /none|no points|survey/.test(modeRaw) ? 'none' : /percent|%/.test(modeRaw) ? 'percent' : '';
      qs.push(makeQ(text, answers, correct, { timer: m.time >= 0 ? parseInt(r[m.time], 10) : 0, points: m.pts >= 0 && r[m.pts] !== '' ? parseInt(r[m.pts], 10) : NaN, mode: mode, img: m.img >= 0 && !/^https?:/i.test(r[m.img]) ? base(r[m.img]) : '', num: num }));
      qs[qs.length - 1]._num = num;
    });
    return { qs: qs, skipped: skipped };
  }
  /* text: question line, then 2–4 answer lines. A new question starts after a blank line, after 4 answers,
     or at a numbered line / a line ending in "?". Right answer: * or (correct), an "Answer: ב" line,
     or (from Word) the answers in bold, underline or highlight. */
  var Q_NUM = /^\s*(\d{1,3}|[א-ת]{1,2}["״']?)\s*[.)]\s+\S/, A_MARK = /^\s*([a-dA-Dא-ד]|[1-4])\s*[.)]\s+/, KEY = /^\s*(answer|correct( answer)?|key|תשובה( נכונה)?|נכונה)\s*[:\-–]\s*(\S+)/i;
  function fromText(input) {
    var lines = typeof input === 'string' ? input.replace(/\r/g, '').split('\n').map(function (t) { return { t: t }; }) : input;
    var blocks = [], cur = null, title = '', skipped = 0;
    var nested = lines.some(function (L) { return L.li > 0; });
    var prevLi = false;
    function end() { if (cur && cur.lines.length) blocks.push(cur); cur = null; }
    lines.forEach(function (L) {
      var t = String(L.t || '').replace(/\u00a0/g, ' ').trim();
      if (!t) { end(); prevLi = false; return; }
      if (L.h) { end(); title = title || t; return; }
      var k = t.match(KEY);
      if (k && cur) { cur.key = k[4]; return; }
      var isLi = L.li != null, looksQ = nested ? L.li === 0 : ((Q_NUM.test(t) && !A_MARK.test(t)) || /[?？]\s*$/.test(t) || (isLi && !prevLi));
      prevLi = isLi;
      if (cur && looksQ && cur.lines.length < 3 && !cur.lines.some(function (x) { return x.q; })) { skipped++; cur = null; }   // a stray instruction line
      if (cur && (cur.lines.length >= 5 || (cur.lines.length >= 3 && looksQ))) end();
      if (!cur) cur = { lines: [] };
      cur.lines.push({ t: t, em: !!L.em, q: looksQ });
    });
    end();
    var qs = [];
    blocks.forEach(function (b) {
      if (b.lines.length < 3) { skipped++; return; }
      var text = b.lines[0].t.replace(/^\s*(\d{1,3}|[א-ת]{1,2}["״']?)\s*[.)]\s*/, '').replace(/^\s*(Q|שאלה)\s*\d*\s*[:.)-]\s*/i, '');
      var answers = [], correct = [], em = [];
      b.lines.slice(1, 5).forEach(function (a, i) {
        var t = a.t, star = /^\s*\*|\*\s*$|\((correct|נכון|נכונה)\)\s*$|[✓✔]\s*$/i.test(t);
        t = t.replace(/^\s*\*\s*/, '').replace(/\s*(\*|\((correct|נכון|נכונה)\)|[✓✔])\s*$/i, '').replace(A_MARK, '').replace(/^\s*[-•]\s*/, '');
        answers.push(t); if (star) correct.push(i); if (a.em) em.push(i);
      });
      if (!correct.length && b.key) correct = correctFrom(b.key, answers);
      if (!correct.length && em.length && em.length < answers.length) correct = em;
      qs.push(makeQ(text, answers, correct));
    });
    return { qs: qs, skipped: skipped, title: title };
  }
  /* Word: keep list structure and bold / underline / highlight */
  async function docxLines(f) {
    var m = await lib('mammoth');
    var r = await m.convertToHtml({ arrayBuffer: await f.arrayBuffer() }, { ignoreEmptyParagraphs: false, styleMap: ['u => strong', 'highlight => strong'] });
    var doc = new DOMParser().parseFromString('<div>' + r.value + '</div>', 'text/html'), out = [];
    function own(el) { var c = el.cloneNode(true); Array.prototype.slice.call(c.querySelectorAll('ol,ul')).forEach(function (x) { x.remove(); }); return c; }
    function emph(el) { var all = norm(el.textContent), b = Array.prototype.slice.call(el.querySelectorAll('strong,b')).map(function (x) { return x.textContent; }).join(''); return !!all && norm(b).replace(/\s/g, '') === all.replace(/\s/g, ''); }
    function walk(node, depth) {
      Array.prototype.forEach.call(node.children, function (el) {
        var tag = el.tagName;
        if (tag === 'OL' || tag === 'UL') {
          Array.prototype.forEach.call(el.children, function (li) {
            var o = own(li); out.push({ t: norm(o.textContent), em: emph(o), li: depth });
            Array.prototype.forEach.call(li.children, function (k) { if (k.tagName === 'OL' || k.tagName === 'UL') walk({ children: [k] }, depth + 1); });
          });
        } else if (tag === 'TABLE') {
          Array.prototype.forEach.call(el.querySelectorAll('tr'), function (tr) { out.push({ t: norm(tr.textContent) }); });
          out.push({ t: '' });
        } else out.push({ t: norm(el.textContent), em: emph(el), h: /^H[1-6]$/.test(tag) });
      });
    }
    walk(doc.body.firstChild, 0);
    return out;
  }

  /* opens the import window; onDone(questions, suggestedTitle) */
  A.importQuestions = function (onDone) {
    A.modal('<div class="spread"><h2 style="margin:0">Import questions</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">Drop an Excel or CSV file (Kahoot’s spreadsheet template works too), a Word document, or a ZIP with the spreadsheet and its pictures. You can also drop the spreadsheet together with the picture files.</p>' +
      '<div id="qdrop"></div><div id="qstep"></div>' +
      '<div class="rowx" style="margin-top:12px"><button class="btn sm ghost" id="qtpl">Download the question template</button><button class="btn sm ghost" id="qhow">How should the file look?</button></div><div id="qhowbox" hidden class="small muted" style="margin-top:8px"></div>', function (box, close) {
      box.classList.add('wide');
      dropZone($('#qdrop', box), { multiple: true, accept: '.xlsx,.xls,.csv,.tsv,.ods,.docx,.txt,.zip,image/*', title: 'Drop your quiz file here', hint: 'Excel, CSV, Word, text or ZIP — pictures too', onFiles: load });
      $('#qhow', box).onclick = function () {
        var h = $('#qhowbox', box); h.hidden = !h.hidden;
        h.innerHTML = '<b>Spreadsheet:</b> one question per row, with columns <i>Question</i>, <i>Answer 1–4</i> (or א ב ג ד), <i>Correct</i> (1–4, א–ד, A–D, or the answer itself; several allowed, like “1,3”), and optional <i>Points</i>, <i>Timer</i> and <i>Picture</i> (the picture’s file name). Hebrew column names work too. Leave <i>Correct</i> empty for a survey.<br><b>Word or text:</b> the question on one line, the answers on the next lines, a * before the right answer, and a blank line between questions. Numbered lists like “1.” and “א.” are fine.<br><b>Pictures:</b> put them in a ZIP with the spreadsheet, or drop them together. Name them in the Picture column, or call them 1.jpg, 2.jpg… to match the question numbers.';
      };
      $('#qtpl', box).onclick = async function () {
        try {
          var XLSX = await lib('XLSX'), wb = XLSX.utils.book_new();
          var ws = XLSX.utils.aoa_to_sheet([
            ['Question · שאלה', 'Answer 1 · א', 'Answer 2 · ב', 'Answer 3 · ג', 'Answer 4 · ד', 'Correct · נכונה (1-4 / א-ד)', 'Points · נקודות', 'Timer (sec) · זמן', 'Picture file · תמונה'],
            ['כמה ימים נמשך חג החנוכה?', '6', '7', '8', '9', 'ג', 100, 20, 'menorah.jpg'],
            ['How many books are in the Chumash?', '4', '5', '6', '10', '2', 10, '', ''],
            ['ראש השנה חל בחודש תשרי', 'נכון', 'לא נכון', '', '', 'א', 100, '', ''],
            ['Which Yom Tov do you love most? (survey — no correct answer)', 'Pesach', 'Sukkos', 'Purim', 'Chanukah', '', '', '', '']
          ]);
          ws['!cols'] = [{ wch: 44 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 12 }, { wch: 14 }, { wch: 20 }];
          XLSX.utils.book_append_sheet(wb, ws, 'Questions');
          await A.downloadFile('GishmaCard question template.xlsx', new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })]));
        } catch (e) { A.note(e.message || 'Could not make the template'); }
      };
      var parsed = null;
      async function load(files) {
        var st = $('#qstep', box); st.innerHTML = '<p class="muted">Reading…</p>';
        try {
          var c = await collect(files), res = { qs: [], skipped: 0 }, title = c.zipName || '';
          for (var i = 0; i < c.sheets.length; i++) { var r = fromRows(await readRows(c.sheets[i])); res.qs = res.qs.concat(r.qs); res.skipped += r.skipped; title = title || c.sheets[i].name; }
          var tf = c.docs.concat(c.texts);
          for (var j = 0; j < tf.length; j++) { var r2 = fromText(DOC.test(tf[j].name) ? await docxLines(tf[j]) : await readText(tf[j])); res.qs = res.qs.concat(r2.qs); res.skipped += r2.skipped; title = title || (r2.title ? r2.title + '.' : '') || tf[j].name; }
          // pictures: by name, or 1.jpg / q1.png by question number
          var imgs = c.images, nImg = 0, missing = [];
          res.qs.forEach(function (q, k) {
            var want = q._img, n = q._num || k + 1, f = null;
            if (want && !/^https?:/i.test(want)) { f = imgs[want] || imgs[Object.keys(imgs).find(function (x) { return x.replace(/\.[^.]+$/, '') === want.replace(/\.[^.]+$/, ''); })]; if (!f) missing.push(want); }
            if (!f) { var key = Object.keys(imgs).find(function (x) { return new RegExp('^(q|question|שאלה)?[ _-]?0*' + n + '\\.[a-z]+$', 'i').test(x); }); if (key) f = imgs[key]; }
            q._file = f || null; if (f) nImg++;
          });
          if (!res.qs.length) { st.innerHTML = '<p class="muted">No questions found in that file. Open “How should the file look?” below for the format.</p>'; return; }
          parsed = res; parsed.title = (title || 'Imported quiz').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
          st.innerHTML = '<div class="panel tint" style="margin-top:14px"><b>' + res.qs.length + ' questions</b>' + (nImg ? ' · ' + nImg + ' with pictures' : '') + (res.skipped ? ' · ' + res.skipped + ' line' + (res.skipped > 1 ? 's' : '') + ' skipped (not a question)' : '') + (missing.length ? '<div class="small" style="color:var(--bad)">Pictures not found: ' + esc(missing.slice(0, 5).join(', ')) + (missing.length > 5 ? '…' : '') + '</div>' : '') +
            '<div class="list" style="margin-top:10px;max-height:40vh;overflow:auto">' + res.qs.map(function (q, k) {
              var ch = A.qChoices(q);
              return '<div class="item" style="display:block"><div class="spread"><b dir="' + (q.lang === 'he' ? 'rtl' : 'ltr') + '" style="flex:1 1 220px"><bdi>' + (k + 1) + '.</bdi> ' + esc(q.text) + '</b><span class="pill">' + (q.kind === 'survey' ? 'Survey' : q.kind === 'tf' ? 'True / false' : 'Multiple choice') + (q._file ? ' · picture' : '') + (q.timer ? ' · ' + q.timer + 's' : '') + '</span></div>' +
                '<div class="rowx small" style="margin-top:6px" dir="' + (q.lang === 'en' ? 'ltr' : 'rtl') + '">' + ch.map(function (a, j) { var ok = q.correct.indexOf(j) >= 0; return '<span class="rowx" style="gap:4px' + (ok ? ';font-weight:800;color:var(--ok)' : '') + '">' + A.Lb(j, ' style="font-size:12px"') + '<bdi>' + esc(a || '—') + '</bdi>' + (ok ? ' ✓' : '') + '</span>'; }).join('') + '</div></div>';
            }).join('') + '</div></div>' +
            '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="qGo">Add ' + res.qs.length + ' questions</button></div>';
          $('#qGo', st).onclick = async function () {
            var b = this; b.disabled = true; b.textContent = 'Adding…';
            for (var k = 0; k < parsed.qs.length; k++) {
              var q = parsed.qs[k];
              if (q._file) { try { q.img = await A.saveImage(q._file); } catch (e) { console.warn(e); } }
              delete q._file; delete q._img; delete q._num;
            }
            close(); onDone(parsed.qs, parsed.title);
          };
        } catch (e) { console.error(e); st.innerHTML = '<p class="muted">Couldn’t read that: ' + esc(e.message || e) + '</p>'; }
      }
    });
  };
  A.dropZone = dropZone;
  A._import = { fromRows: fromRows, fromText: fromText, correctFrom: correctFrom };
})();
