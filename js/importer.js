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
  A.lib = function (name) { return lib(name); };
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
    var out = { sheets: [], docs: [], texts: [], images: {}, other: [], quizfiles: [], all: {} };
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
    out.all[base(f.name)] = f;
    if (A.isQuizFile && A.isQuizFile(base(f.name))) out.quizfiles.push(f);
    else if (IMG.test(f.name)) out.images[base(f.name)] = f;
    else if (SHEET.test(f.name)) out.sheets.push(f);
    else if (DOC.test(f.name)) out.docs.push(f);
    else if (TXT.test(f.name)) out.texts.push(f);
    else out.other.push(f);
  }
  var TB = /^\s*(tie ?-?break(er)?s?( questions)?|שאלות שוויון|שוויון|שאלות הכרעה|הכרעה)\b/i, HOWTO = /(instruction|how to|read me|הוראות|הסבר)/i;
  async function readSheets(f) {
    var XLSX = await lib('XLSX'), wb = XLSX.read(await f.arrayBuffer(), { type: 'array', codepage: 65001 }), out = [];
    wb.SheetNames.forEach(function (n) {
      if (HOWTO.test(n)) return;
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' }).map(function (r) { return r.map(norm); }).filter(function (r) { return r.some(Boolean); });
      if (rows.length) out.push({ name: n, rows: rows, tb: TB.test(n) || /(tie ?break|שוויון|הכרעה)/i.test(n) });
    });
    return out;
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
    H_CLASS = /(class|grade|group|team|homeroom|כיתה|כתה|קבוצה|שיעור)/i, H_CARD = /(card|number|^no\.?$|^#$|מספר|כרטיס)/i, H_PHOTO = /(photo|picture|image|pic\b|תמונה)/i;
  function guessStudents(rows) {
    var hi = -1, map = { name: -1, first: -1, last: -1, cls: -1, card: -1, photo: -1 };
    for (var r = 0; r < Math.min(rows.length, 8) && hi < 0; r++) {
      var row = rows[r], hit = false;
      row.forEach(function (c, i) {
        if (!c) return;
        if (H_NAME.test(c) && map.name < 0) { map.name = i; hit = true; }
        else if (H_FIRST.test(c) && map.first < 0) { map.first = i; hit = true; }
        else if (H_LAST.test(c) && map.last < 0) { map.last = i; hit = true; }
        else if (H_PHOTO.test(c) && map.photo < 0) { map.photo = i; hit = true; }
        else if (H_CLASS.test(c) && map.cls < 0) { map.cls = i; hit = true; }
        else if (H_CARD.test(c) && map.card < 0) { map.card = i; hit = true; }
      });
      if (hit) hi = r;
    }
    if (hi < 0) { map.name = 0; }  // no header: first column is the name
    if (map.name < 0 && map.first < 0 && map.last < 0) map.name = 0;
    return { header: hi, map: map, cols: Math.max.apply(null, rows.map(function (r) { return r.length; })) };
  }

  /* ---- photos that come with the students ---- */
  var IMG_RE = /\.(jpe?g|png|webp|gif|bmp)$/i;
  function isImg(f) { return IMG_RE.test(f.name || '') || /^image\//.test(f.type || ''); }
  function nkey(s) { return norm(String(s || '')).toLowerCase().replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[\s_\-.,'"׳״()]+/g, ''); }
  // finds the picture for a student: the file named in the sheet, a file named after the student, or after the card number
  function photoFinder(files) {
    var by = {};
    (files || []).forEach(function (f) { by[nkey(f.name)] = f; var d = (f.name.match(/^\s*#?(\d{1,4})(?!\d)/) || [])[1]; if (d && !by['#' + (+d)]) by['#' + (+d)] = f; });
    return function (name, card, fileCol) { return (fileCol && by[nkey(fileCol)]) || (name && by[nkey(name)]) || (card && by['#' + card]) || null; };
  }
  // a Word file with a table: one student per row, and a photo pasted in the row
  async function docxTable(f) {
    var m = await lib('mammoth'), r = await m.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
    var d = document.createElement('div'); d.innerHTML = r.value;
    var t = Array.prototype.slice.call(d.querySelectorAll('table')).sort(function (a, b) { return b.rows.length - a.rows.length; })[0];
    if (!t || t.rows.length < 2) return null;
    var rows = [], photos = {};
    Array.prototype.forEach.call(t.rows, function (tr, ri) {
      rows.push(Array.prototype.map.call(tr.cells, function (td) { return norm(td.textContent || ''); }));
      var img = tr.querySelector('img[src^="data:image"]'); if (img) photos[ri] = img.getAttribute('src');
    });
    return { rows: rows, photos: photos };
  }
  // the template: a table with the name, class and a box for the photo
  async function photoDocxTemplate() {
    var JSZip = await lib('JSZip'), z = new JSZip(), W = [3300, 2000, 2700, 1500];
    function cell(t, o) {
      o = o || {}; var rtl = HEB_RE.test(t), sz = o.s || 22;
      return '<w:tc><w:tcPr><w:tcW w:w="' + o.w + '" w:type="dxa"/>' + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') + '<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr>' + (rtl ? '<w:bidi/>' : '') + '<w:jc w:val="center"/></w:pPr><w:r><w:rPr>' + (o.b ? '<w:b/><w:bCs/>' : '') + (o.c ? '<w:color w:val="' + o.c + '"/>' : '') + '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>' + (rtl ? '<w:rtl/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xesc(t) + '</w:t></w:r></w:p></w:tc>';
    }
    function row(cells, h, head) { return '<w:tr><w:trPr><w:cantSplit/>' + (h ? '<w:trHeight w:val="' + h + '" w:hRule="atLeast"/>' : '') + (head ? '<w:tblHeader/>' : '') + '</w:trPr>' + cells.join('') + '</w:tr>'; }
    function para(t, o) { o = o || {}; var rtl = HEB_RE.test(t), sz = o.h ? 34 : o.s || 21; return '<w:p><w:pPr><w:spacing w:after="80"/>' + (rtl ? '<w:bidi/><w:jc w:val="right"/>' : '') + '</w:pPr><w:r><w:rPr>' + (o.h ? '<w:b/><w:bCs/>' : '') + (o.c ? '<w:color w:val="' + o.c + '"/>' : '') + '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>' + (rtl ? '<w:rtl/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xesc(t) + '</w:t></w:r></w:p>'; }
    var H = { b: 1, fill: 'E6EBFB' }, rows = [row([cell('Name · שם', Object.assign({ w: W[0] }, H)), cell('Class · כיתה', Object.assign({ w: W[1] }, H)), cell('Photo · תמונה', Object.assign({ w: W[2] }, H)), cell('Card # · מספר', Object.assign({ w: W[3], s: 18 }, H))], 520, true)];
    for (var i = 0; i < 40; i++) rows.push(row([cell('', { w: W[0] }), cell('', { w: W[1] }), cell('', { w: W[2] }), cell('', { w: W[3] })], 1700));
    var borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (b) { return '<w:' + b + ' w:val="single" w:sz="6" w:space="0" w:color="B7C1E2"/>'; }).join('');
    var body = para('GishmaCard · students with photos · תלמידים עם תמונות', { h: 1 }) +
      para('Write each student’s name and class, and paste a photo in the Photo box (copy the picture, click in the box, paste). Card # is optional — leave it empty and GishmaCard gives the next free number. Then drop this file into GishmaCard → Classes & cards → Import.', { c: '555555' }) +
      para('כתבו את שם התלמיד והכיתה, והדביקו תמונה בתיבה "תמונה". מספר כרטיס — לא חובה. אחר כך גררו את הקובץ אל GishmaCard ← כיתות וכרטיסים ← ייבוא.', { c: '555555' }) +
      '<w:tbl><w:tblPr><w:tblW w:w="9500" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' + borders + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' + rows.join('') + '</w:tbl>' + para('');
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1000" w:right="1100" w:bottom="1000" w:left="1100" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>');
    await A.downloadFile('GishmaCard students with photos template.docx', await z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  }
  A.photoDocxTemplate = photoDocxTemplate; A.docxTable = docxTable;

  A.importStudents = function () {
    A.modal('<div class="spread"><h2 style="margin:0">Import students</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">An Excel or CSV export from your school office works, or a Word or text file with one name per line. Hebrew or English column names are fine. <b>Photos:</b> use the Word template and paste a photo next to each name — or drop photos named after the students (<span dir="rtl">מנחם מענדל כהן.jpg</span>) or their card number (12.jpg), with or without the list.</p>' +
      '<div id="idrop"></div><div id="istep"></div>' +
      '<div class="rowx" style="margin-top:12px"><span class="small muted">Templates:</span><button class="btn sm ghost" id="itplw">📷 Word — names with photos</button><button class="btn sm ghost" id="itpl">Excel — names</button></div>', function (box, close) {
      box.classList.add('wide');
      dropZone($('#idrop', box), { multiple: true, accept: '.xlsx,.xls,.csv,.tsv,.ods,.txt,.docx,image/*', title: 'Drop the student list here', hint: 'Excel, CSV, Word or text — and photos', onFiles: function (fs) {
        var imgs = fs.filter(isImg), docs = fs.filter(function (f) { return !isImg(f); });
        if (docs.length) load(docs[0], imgs); else if (imgs.length) photosOnly(imgs);
      } });
      $('#itplw', box).onclick = function () { photoDocxTemplate().catch(function (e) { A.note(e.message || 'Could not make the template'); }); };
      $('#itpl', box).onclick = async function () {
        try {
          var XLSX = await lib('XLSX'), wb = XLSX.utils.book_new();
          var ws = XLSX.utils.aoa_to_sheet([['Name · שם', 'Class · כיתה', 'Card # (optional) · מספר כרטיס', 'Photo file (optional) · תמונה'], ['מנחם מענדל כהן', 'כיתה ז׳', '', 'menachem.jpg'], ['לוי יצחק גרינברג', 'כיתה ז׳', '', ''], ['Yosef Levine', 'כיתה ח׳', '', '']]);
          ws['!cols'] = [{ wch: 28 }, { wch: 16 }, { wch: 28 }, { wch: 28 }];
          XLSX.utils.book_append_sheet(wb, ws, 'Students');
          await A.downloadFile('GishmaCard students template.xlsx', new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })]));
        } catch (e) { A.note(e.message || 'Could not make the template'); }
      };
      async function load(f, imgs) {
        var st = $('#istep', box); st.innerHTML = '<p class="muted">Reading ' + esc(f.name) + '…</p>';
        try {
          var rows, ph = { files: imgs || [] };
          if (DOC.test(f.name)) { var tb = await docxTable(f); if (tb) { ph.byRow = tb.photos; return mapping(tb.rows, guessStudents(tb.rows), f.name, ph); } }
          if (SHEET.test(f.name)) rows = await readRows(f);
          else rows = (await readText(f)).split(/\r?\n/).map(norm).filter(Boolean).map(function (l) { return [l.replace(/^\s*(\d+[.)]|[-•*])\s*/, '')]; });
          if (!rows.length) { st.innerHTML = '<p class="muted">That file looks empty.</p>'; return; }
          mapping(rows, guessStudents(rows), f.name, ph);
        } catch (e) { console.error(e); st.innerHTML = '<p class="muted">Couldn’t read that file: ' + esc(e.message || e) + '</p>'; }
      }
      // only photos: match each one to a student by its file name
      function photosOnly(files) {
        var st = $('#istep', box), find = photoFinder(files), used = new Set(), pairs = [];
        A.S.classes.forEach(function (c) { (c.students || []).forEach(function (s) { var f = find(s.name, s.card); if (f && !used.has(f)) { used.add(f); pairs.push([c, s, f]); } }); });
        var miss = files.filter(function (f) { return !used.has(f); });
        st.innerHTML = '<div class="panel tint" style="margin-top:14px"><b>📷 ' + pairs.length + ' of ' + files.length + ' photos matched a student</b>' +
          (pairs.length ? '<div class="names" style="margin-top:8px">' + pairs.slice(0, 40).map(function (x) { return '<span dir="auto">' + esc(x[1].name) + ' <span class="muted">← ' + esc(x[2].name) + '</span></span>'; }).join('') + '</div>' : '') +
          (miss.length ? '<p class="small" style="margin:10px 0 0"><b>Not matched:</b> ' + miss.slice(0, 20).map(function (f) { return '<span dir="auto">' + esc(f.name) + '</span>'; }).join(', ') + (miss.length > 20 ? ' +' + (miss.length - 20) : '') + '</p><p class="small muted" style="margin:4px 0 0">Name each photo after the student (<span dir="rtl">מנחם מענדל כהן.jpg</span>) or the card number (12.jpg).</p>' : '') +
          '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="phGo"' + (pairs.length ? '' : ' disabled') + '>Save ' + pairs.length + ' photo' + (pairs.length === 1 ? '' : 's') + '</button></div></div>';
        $('#phGo', st).onclick = async function () {
          var b = this, ok = 0, touched = {}; b.disabled = true;
          for (var i = 0; i < pairs.length; i++) {
            b.textContent = 'Saving… ' + (i + 1) + ' / ' + pairs.length;
            try { await A.savePhoto(pairs[i][1].id, pairs[i][2]); var c = touched[pairs[i][0].id] = touched[pairs[i][0].id] || A.clone(pairs[i][0]); var s2 = (c.students || []).find(function (x) { return x.id === pairs[i][1].id; }); if (s2) s2.photo = Date.now(); ok++; } catch (e) { console.warn(e); }
          }
          for (var id in touched) { var c = touched[id]; await A.save('classes/' + id, { name: c.name, color: c.color, order: c.order || 0, rebbe: c.rebbe || '', students: c.students }); }
          close(); A.note('📷 ' + ok + ' photos saved', 3500);
        };
      }
      function mapping(rows, g, fname, ph) {
        ph = ph || {}; var findPhoto = photoFinder(ph.files);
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
          rows.slice(g.header + 1).forEach(function (r, ri) {
            var name = n >= 0 && r[n] ? r[n] : [fi >= 0 ? r[fi] : '', la >= 0 ? r[la] : ''].filter(Boolean).join(' ');
            name = norm(name); if (!name) return;
            var card = k >= 0 ? parseInt(r[k], 10) : NaN; card = card >= 1 && card <= 1000 ? card : null;
            var photo = (ph.byRow && ph.byRow[g.header + 1 + ri]) || findPhoto(name, card, g.map.photo >= 0 ? r[g.map.photo] : '');
            out.push({ name: name, cls: c >= 0 ? norm(r[c]) : '', card: card, photo: photo || null });
          });
          return out;
        }
        function preview() {
          var p = people(), dest = $('#mDest', st).value;
          $('#mNewWrap', st).hidden = dest !== '__new';
          var groups = {};
          p.forEach(function (x) { var key = dest === '__col' ? (x.cls || '(no class)') : dest === '__new' ? ($('#mNew', st).value || 'New class') : (cls.find(function (c) { return c.id === dest; }) || {}).name; (groups[key] = groups[key] || []).push(x); });
          var nph = p.filter(function (x) { return x.photo; }).length;
          $('#mPrev', st).innerHTML = '<b>' + p.length + ' students</b>' + (nph ? ' <span class="pill">📷 ' + nph + ' photo' + (nph > 1 ? 's' : '') + '</span>' : '') + ' → ' + Object.keys(groups).map(function (k) { return '<span class="pill" style="margin:2px"><bdi>' + esc(k) + '</bdi> · ' + groups[k].length + '</span>'; }).join(' ') +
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
          var pend = [];
          p.forEach(function (x) {
            var c = target(x); c.students = c.students || [];
            var same = c.students.find(function (s) { return norm(s.name).toLowerCase() === x.name.toLowerCase(); });
            if (skip && same) { skipped++; if (x.photo) { pend.push([same, x.photo]); touched[c.id] = c; } return; }
            var card = x.card && !used.has(x.card) ? x.card : null;
            if (!card) { for (var i = 1; i <= 1000; i++) if (!used.has(i)) { card = i; break; } }
            if (!card) return;
            var ns = { id: A.newId(), name: x.name, card: card };
            used.add(card); c.students.push(ns); touched[c.id] = c; added++;
            if (x.photo) pend.push([ns, x.photo]);
          });
          var phOk = 0;
          for (var q = 0; q < pend.length; q++) {
            b.textContent = 'Saving photos… ' + (q + 1) + ' / ' + pend.length;
            try { await A.savePhoto(pend[q][0].id, pend[q][1]); pend[q][0].photo = Date.now(); phOk++; } catch (e) { console.warn(e); }
          }
          for (var id in touched) { var c = touched[id]; await A.save('classes/' + id, { name: c.name, color: c.color, order: c.order || 0, rebbe: c.rebbe || '', students: c.students }); }
          close(); A.note(added + ' students added' + (made ? ' · ' + made + ' new class' + (made > 1 ? 'es' : '') : '') + (skipped ? ' · ' + skipped + ' already there' : '') + (phOk ? ' · 📷 ' + phOk + ' photos' : ''), 4500);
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
    if (!answers.some(Boolean)) { q.n = 4; q.correct = []; q._todo = true; }   // no answers in the file: fill them in later
    else if (!correct.length) { q.kind = 'survey'; q.mode = 'none'; q.correct = []; }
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
      m = { q: -1, a: [], ok: -1, time: -1, pts: -1, img: -1, mode: -1, tb: -1 };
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
          else if (/(tie ?break|שוויון|הכרעה)/i.test(c) && m.tb < 0) m.tb = i;
        });
        if (m.q >= 0 && m.a.length >= 2) { hi = r; break; }
      }
    }
    if (hi < 0) { m = { q: 0, a: [1, 2, 3, 4], ok: 5, time: -1, pts: -1, img: -1, mode: -1, tb: -1 }; }  // no header: question, 4 answers, correct
    var qs = [], skipped = 0, num = 0;
    rows.slice(hi + 1).forEach(function (r) {
      var text = r[m.q]; if (!text) { if (r.some(Boolean)) skipped++; return; }
      num++;
      var answers = m.a.map(function (i) { return r[i] || ''; }), correct = m.ok >= 0 ? correctFrom(r[m.ok], answers) : [];
      var modeRaw = m.mode >= 0 ? norm(r[m.mode]).toLowerCase() : '', mode = /each|per/.test(modeRaw) ? 'each' : /all|nothing/.test(modeRaw) ? 'all' : /none|no points|survey/.test(modeRaw) ? 'none' : /percent|%/.test(modeRaw) ? 'percent' : '';
      qs.push(makeQ(text, answers, correct, { timer: m.time >= 0 ? parseInt(r[m.time], 10) : 0, points: m.pts >= 0 && r[m.pts] !== '' ? parseInt(r[m.pts], 10) : NaN, mode: mode, img: m.img >= 0 && !/^https?:/i.test(r[m.img]) ? base(r[m.img]) : '', num: num }));
      qs[qs.length - 1]._num = num;
      if (m.tb >= 0 && /^(y|yes|x|1|true|✓|✔|כן|v)$/i.test(norm(r[m.tb]))) qs[qs.length - 1]._tb = true;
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
    var tbMode = false;
    lines.forEach(function (L) {
      var t = String(L.t || '').replace(/\u00a0/g, ' ').trim();
      if (!t) { end(); prevLi = false; return; }
      if (/^\s*(#|\/\/)/.test(t)) return;   // a note line, not part of the quiz
      if (TB.test(t) && t.length < 40 && !/[?？]\s*$/.test(t)) { end(); tbMode = true; return; }
      if (L.h) { end(); title = title || t; return; }
      var k = t.match(KEY);
      if (k && cur) { cur.key = k[4]; return; }
      var isLi = L.li != null, looksQ = nested ? L.li === 0 : ((Q_NUM.test(t) && !A_MARK.test(t)) || /[?？]\s*$/.test(t) || (isLi && !prevLi));
      prevLi = isLi;
      if (cur && looksQ && cur.lines.length < 3 && !cur.lines.some(function (x) { return x.q; })) { skipped++; cur = null; }   // a stray instruction line
      if (cur && (cur.lines.length >= 5 || (cur.lines.length >= 3 && looksQ) || (looksQ && cur.lines[cur.lines.length - 1].q && cur.lines[0].q))) end();
      if (!cur) cur = { lines: [], tb: tbMode };
      cur.lines.push({ t: t, em: !!L.em, q: looksQ });
    });
    end();
    var qs = [];
    blocks.forEach(function (b) {
      if (b.lines.length < 3 && !b.lines[0].q && !Q_NUM.test(b.lines[0].t) && !/[?？]\s*$/.test(b.lines[0].t)) { skipped++; return; }
      var text = b.lines[0].t.replace(/^\s*(\d{1,3}|[א-ת]{1,2}["״']?)\s*[.)]\s*/, '').replace(/^\s*(Q|שאלה)\s*\d*\s*[:.)-]\s*/i, '');
      var answers = [], correct = [], em = [];
      b.lines.slice(1, 5).forEach(function (a, i) {
        var t = a.t, star = /^\s*\*|\*\s*$|\((correct|נכון|נכונה)\)\s*$|[✓✔]\s*$/i.test(t);
        t = t.replace(/^\s*\*\s*/, '').replace(/\s*(\*|\((correct|נכון|נכונה)\)|[✓✔])\s*$/i, '').replace(A_MARK, '').replace(/^\s*[-•]\s*/, '');
        answers.push(t); if (star) correct.push(i); if (a.em) em.push(i);
      });
      if (!correct.length && b.key) correct = correctFrom(b.key, answers);
      if (!correct.length && em.length && em.length < answers.length) correct = em;
      var q = makeQ(text, answers, correct); if (b.tb) q._tb = true;
      qs.push(q);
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
  /* ---------- templates: an Excel workbook (questions, tiebreak, how-to) and a Word document ---------- */
  async function xlsxTemplate() {
    var XLSX = await lib('XLSX'), wb = XLSX.utils.book_new();
    var head = ['Question · שאלה', 'Answer 1 · א', 'Answer 2 · ב', 'Answer 3 · ג', 'Answer 4 · ד', 'Correct · נכונה (1-4 / א-ד)', 'Points · נקודות', 'Timer (sec) · זמן', 'Picture file · תמונה'];
    var cols = [{ wch: 46 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 12 }, { wch: 14 }, { wch: 22 }];
    var q = XLSX.utils.aoa_to_sheet([head,
      ['כמה ימים נמשך חג החנוכה?', '6', '7', '8', '9', 'ג', 100, 20, 'menorah.jpg'],
      ['How many books are in the Chumash?', '4', '5', '6', '10', 'ב', 100, '', ''],
      ['ראש השנה חל בחודש תשרי', 'נכון', 'לא נכון', '', '', 'א', 100, '', ''],
      ['Which two are Yamim Tovim in Tishrei? (two right answers)', 'Sukkos', 'Pesach', 'Rosh Hashanah', 'Shavuos', 'א,ג', 100, '', ''],
      ['Which Yom Tov do you love most? (survey — leave Correct empty)', 'Pesach', 'Sukkos', 'Purim', 'Chanukah', '', '', '', ''],
      ['מי היה המלך הראשון? (no answers yet — fill them in later)', '', '', '', '', '', '', '', '']]);
    q['!cols'] = cols;
    var t = XLSX.utils.aoa_to_sheet([head, ['כמה שבטים היו?', '10', '12', '13', '7', 'ב', '', 20, ''], ['How many days of Sukkos (in Eretz Yisroel)?', '6', '7', '8', '9', 'ב', '', 20, ''], ['מי בנה את המשכן?', 'בצלאל', 'משה', 'אהרן', 'יהושע', 'א', '', 20, '']]);
    t['!cols'] = cols;
    var how = XLSX.utils.aoa_to_sheet([['How to fill this in · הוראות'], [''],
      ['• One question per row on the “Questions” sheet. Hebrew or English.'], ['• Answer 1–4 are א ב ג ד. Two answers are enough; “נכון / לא נכון” makes a true/false question.'],
      ['• Correct: 1–4, א–ד, A–D, or the answer itself. Several are fine, like “א,ג”. Leave it empty for a survey.'],
      ['• Points and Timer are optional. Leave Answers empty if you want to fill them in later in GishmaCard.'],
      ['• Pictures: type the picture’s file name, then put the pictures and this file together in a ZIP (or drop them all at once).'],
      ['• Tiebreak sheet: 3–5 questions used only if classes are tied at the end.']]);
    how['!cols'] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(wb, q, 'Questions'); XLSX.utils.book_append_sheet(wb, t, 'Tiebreak'); XLSX.utils.book_append_sheet(wb, how, 'Instructions');
    await A.downloadFile('GishmaCard quiz template.xlsx', new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })]));
  }
  function xesc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  async function docxTemplate() {
    var JSZip = await lib('JSZip'), z = new JSZip();
    function para(t, o) {
      o = o || {}; var rtl = HEB_RE.test(t);
      return '<w:p><w:pPr>' + (o.h ? '<w:spacing w:before="240" w:after="80"/>' : '<w:spacing w:after="40"/>') + (rtl ? '<w:bidi/><w:jc w:val="right"/>' : '') + '</w:pPr><w:r><w:rPr>' + (o.b || o.h ? '<w:b/><w:bCs/>' : '') + (o.c ? '<w:color w:val="' + o.c + '"/>' : '') +
        '<w:sz w:val="' + (o.h ? 32 : o.s || 24) + '"/><w:szCs w:val="' + (o.h ? 32 : o.s || 24) + '"/>' + (rtl ? '<w:rtl/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xesc(t) + '</w:t></w:r></w:p>';
    }
    var body = [para('# GishmaCard quiz · שאלון', { h: 1 }),
      para('# Write each question on its own line, the answers on the lines under it, and put * before the right answer (or make it bold). Leave an empty line between questions. Lines that start with # are notes and are skipped.', { s: 20, c: '666666' }),
      para('# כתבו כל שאלה בשורה נפרדת, את התשובות בשורות שמתחתיה, וסמנו את התשובה הנכונה ב-* (או בהדגשה). השאירו שורה ריקה בין שאלה לשאלה. שורה שמתחילה ב-# היא הערה.', { s: 20, c: '666666' }), para(''),
      para('1. כמה ימים נמשך חג החנוכה?', { b: 1 }), para('א. 6'), para('ב. 7'), para('*ג. 8'), para('ד. 9'), para(''),
      para('2. How many books are in the Chumash?', { b: 1 }), para('a) 4'), para('*b) 5'), para('c) 6'), para('d) 10'), para(''),
      para('3. ראש השנה חל בחודש תשרי', { b: 1 }), para('*נכון'), para('לא נכון'), para(''),
      para('4. מי היה המלך הראשון?  (no answers yet — fill them in later in GishmaCard)', { b: 1 }), para(''),
      para('Tiebreak questions', { h: 1 }), para('# 3–5 questions, used only if classes are tied at the end · שאלות שוויון', { s: 20, c: '666666' }),
      para('1. כמה שבטים היו?', { b: 1 }), para('א. 10'), para('*ב. 12'), para('ג. 13'), para(''),
      para('2. Who built the Mishkan?', { b: 1 }), para('*a) Betzalel'), para('b) Moshe'), para('c) Aharon')].join('');
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>');
    await A.downloadFile('GishmaCard quiz template.docx', await z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  }
  var HEB_RE = /[\u0590-\u05FF]/;
  // a little picture of what the file should look like
  function guideHtml() {
    var L = function (j) { return A.Lb(j, ' style="font-size:11px"'); };
    return '<div class="guide"><div class="gcol"><b>Excel / Google Sheets / CSV</b><div class="gsheet"><table><tr><th>Question</th><th>' + L(0) + '</th><th>' + L(1) + '</th><th>' + L(2) + '</th><th>' + L(3) + '</th><th>Correct</th><th class="gx">Points</th><th class="gx">Timer</th><th class="gx">Picture</th></tr>' +
      '<tr><td dir="rtl">כמה ימים חנוכה?</td><td>6</td><td>7</td><td>8</td><td>9</td><td class="ok">ג</td><td class="gx">100</td><td class="gx">20</td><td class="gx">menorah.jpg</td></tr>' +
      '<tr><td>Books in Chumash?</td><td>4</td><td>5</td><td>6</td><td>10</td><td class="ok">2</td><td class="gx"></td><td class="gx"></td><td class="gx"></td></tr></table></div>' +
      '<p class="small muted">Grey columns are optional. A sheet called <b>Tiebreak</b> holds the tiebreak questions.</p></div>' +
      '<div class="gcol"><b>Word or text</b><div class="gdoc"><div dir="rtl"><b>1. כמה ימים נמשך חג החנוכה?</b><br>א. 6<br>ב. 7<br><span class="ok">*ג. 8</span><br>ד. 9</div><div class="small muted" style="margin:6px 0 2px">— empty line —</div><div><b>2. How many books in the Chumash?</b><br>a) 4<br><span class="ok">*b) 5</span><br>…</div></div>' +
      '<p class="small muted">* or <b>bold</b> marks the right answer. A heading “Tiebreak” starts the tiebreak questions.</p></div></div>' +
      '<p class="small muted" style="margin:8px 0 0">No answers yet? Just drop a list of questions — they come in empty and you fill in the answers here.</p>';
  }

  /* opens the import window; onDone(questions, suggestedTitle) — tiebreak questions carry _tb */
  A.importQuestions = function (onDone, mode) {
    A.modal('<div class="spread"><h2 style="margin:0">' + (mode === 'tb' ? 'Import tiebreak questions' : 'Import a quiz') + '</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p class="small muted">Drop an Excel, Google Sheets or CSV file (Kahoot’s template works too), a Word document, or a ZIP with the file and its pictures. You can also drop the file together with the picture files.</p>' +
      '<div id="qdrop"></div><div id="qstep"></div>' +
      '<details class="guidebox"' + (mode === 'tb' ? '' : ' open') + '><summary><b>How should the file look?</b> <span class="small muted">— or start from a template</span></summary>' + guideHtml() +
      '<div class="rowx" style="margin-top:10px"><button class="btn sm" id="qtpl">⬇ Excel template</button><button class="btn sm ghost" id="qtplw">⬇ Word template</button></div></details>', function (box, close) {
      box.classList.add('wide');
      dropZone($('#qdrop', box), { multiple: true, accept: '.xlsx,.xls,.csv,.tsv,.ods,.docx,.txt,.zip,.json,image/*', title: 'Drop your quiz file here', hint: 'Excel, CSV, Word, text or ZIP — pictures too, or a quiz downloaded from GishmaCard', onFiles: function (f) { var g = $('.guidebox', box); if (g) g.open = false; load(f); } });
      $('#qtpl', box).onclick = function () { xlsxTemplate().catch(function (e) { A.note(e.message || 'Could not make the template'); }); };
      $('#qtplw', box).onclick = function () { docxTemplate().catch(function (e) { A.note(e.message || 'Could not make the template'); }); };
      var parsed = null;
      async function load(files) {
        var st = $('#qstep', box); st.innerHTML = '<p class="muted">Reading…</p>';
        try {
          var c = await collect(files), res = { qs: [], skipped: 0 }, title = c.zipName || '', meta = null, lost = 0;
          // a quiz downloaded from GishmaCard: everything comes from its own file (its Excel copy is only for reading)
          if (c.quizfiles.length) { c.sheets = []; c.docs = []; c.texts = []; c.images = {}; }
          for (var qf = 0; qf < c.quizfiles.length; qf++) {
            var rq = await A.readQuizFile(c.quizfiles[qf], function (n) { return c.all[base(n)] || null; });
            res.qs = res.qs.concat(rq.qs); title = rq.title; meta = meta || rq.meta;
          }
          res.qs.forEach(function (q) { lost += q._lost || 0; });
          for (var i = 0; i < c.sheets.length; i++) {
            var shs = await readSheets(c.sheets[i]);
            shs.forEach(function (sh) { var r = fromRows(sh.rows); if (sh.tb) r.qs.forEach(function (q) { q._tb = true; }); res.qs = res.qs.concat(r.qs); res.skipped += r.skipped; });
            title = title || c.sheets[i].name;
          }
          var tf = c.docs.concat(c.texts);
          for (var j = 0; j < tf.length; j++) { var r2 = fromText(DOC.test(tf[j].name) ? await docxLines(tf[j]) : await readText(tf[j])); res.qs = res.qs.concat(r2.qs); res.skipped += r2.skipped; title = title || (r2.title ? r2.title + '.' : '') || tf[j].name; }
          // pictures: by name, or 1.jpg / q1.png by question number
          var imgs = c.images, nImg = 0, missing = [];
          res.qs.forEach(function (q, k) {
            var want = q._img, n = q._num || k + 1, f = null;
            if (want && !/^https?:/i.test(want)) { f = imgs[want] || imgs[Object.keys(imgs).find(function (x) { return x.replace(/\.[^.]+$/, '') === want.replace(/\.[^.]+$/, ''); })]; if (!f) missing.push(want); }
            if (!f) { var key = Object.keys(imgs).find(function (x) { return new RegExp('^(q|question|שאלה)?[ _-]?0*' + n + '\\.[a-z]+$', 'i').test(x); }); if (key) f = imgs[key]; }
            q._file = f || null; if (f || q._picFile) nImg++;
          });
          if (!res.qs.length) { st.innerHTML = '<p class="muted">No questions found in that file. Open “How should the file look?” below for the format.</p>'; return; }
          parsed = res; parsed.meta = meta; parsed.title = meta ? title : (title || 'Imported quiz').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
          var nVid = res.qs.filter(function (q) { return q._vidFile || (q.video && q.video.yt); }).length;
          if (mode === 'tb') res.qs.forEach(function (q) { q._tb = true; });
          var nTb = res.qs.filter(function (q) { return q._tb; }).length, nTodo = res.qs.filter(function (q) { return q._todo; }).length;
          st.innerHTML = '<div class="panel tint" style="margin-top:14px"><b>' + (res.qs.length - nTb) + ' questions</b>' + (nTb ? ' · <b>' + nTb + ' tiebreak</b>' : '') + (nImg ? ' · ' + nImg + ' with pictures' : '') + (nVid ? ' · ' + nVid + ' with videos' : '') + (lost ? ' · <span style="color:var(--bad)">' + lost + ' picture/video missing from the file</span>' : '') + (res.skipped ? ' · ' + res.skipped + ' line' + (res.skipped > 1 ? 's' : '') + ' skipped (not a question)' : '') + (nTodo ? '<div class="small" style="color:#B45309;margin-top:4px">✎ ' + nTodo + ' question' + (nTodo > 1 ? 's have' : ' has') + ' no answers yet — you can fill them in after importing.</div>' : '') + (missing.length ? '<div class="small" style="color:var(--bad)">Pictures not found: ' + esc(missing.slice(0, 5).join(', ')) + (missing.length > 5 ? '…' : '') + '</div>' : '') +
            '<div class="list" style="margin-top:10px;max-height:40vh;overflow:auto">' + res.qs.map(function (q, k) {
              var ch = A.qChoices(q);
              return '<div class="item" style="display:block"><div class="spread"><b dir="' + (q.lang === 'he' ? 'rtl' : 'ltr') + '" style="flex:1 1 220px"><bdi>' + (k + 1) + '.</bdi> ' + esc(q.text) + '</b>' + (q._tb ? '<span class="pill tbpill">⚖ Tiebreak</span>' : '') + (q._todo ? '<span class="pill todopill">✎ needs answers</span>' : '') + '<span class="pill">' + (q._todo ? 'Multiple choice' : q.kind === 'survey' ? 'Survey' : q.kind === 'tf' ? 'True / false' : 'Multiple choice') + (q._file ? ' · picture' : '') + (q.timer ? ' · ' + q.timer + 's' : '') + '</span></div>' +
                '<div class="rowx small" style="margin-top:6px" dir="' + (q.lang === 'en' ? 'ltr' : 'rtl') + '">' + ch.map(function (a, j) { var ok = q.correct.indexOf(j) >= 0; return '<span class="rowx" style="gap:4px' + (ok ? ';font-weight:800;color:var(--ok)' : '') + '">' + A.Lb(j, ' style="font-size:12px"') + '<bdi>' + esc(a || '—') + '</bdi>' + (ok ? ' ✓' : '') + '</span>'; }).join('') + '</div></div>';
            }).join('') + '</div></div>' +
            '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="qGo">Add ' + res.qs.length + ' questions</button></div>';
          $('#qGo', st).onclick = async function () {
            var b = this; b.disabled = true; b.textContent = 'Adding…';
            var nv = parsed.qs.filter(function (q) { return q._vidFile; }).length, kv = 0;
            for (var k = 0; k < parsed.qs.length; k++) {
              var q = parsed.qs[k];
              if (q._vidFile) { kv++; b.textContent = 'Adding video ' + kv + ' of ' + nv + '…'; }
              if (q._file) { try { q.img = await A.saveImage(q._file); } catch (e) { console.warn(e); } }
              if (q._picFile || q._vidFile) await A.finishQuizFileQ(q);
              delete q._file; delete q._img; delete q._num; delete q._todo; delete q._lost;
            }
            close(); onDone(parsed.qs, parsed.title, parsed.meta || {});
          };
        } catch (e) { console.error(e); st.innerHTML = '<p class="muted">Couldn’t read that: ' + esc(e.message || e) + '</p>'; }
      }
    });
  };
  A.dropZone = dropZone;
  // imported questions -> { main: [...], tb: [...] } (tiebreak ones were marked while reading)
  A.splitTb = function (qs) { var o = { main: [], tb: [] }; qs.forEach(function (q) { var t = q._tb; delete q._tb; (t ? o.tb : o.main).push(q); }); return o; };
  A._import = { fromRows: fromRows, fromText: fromText, correctFrom: correctFrom };
})();
