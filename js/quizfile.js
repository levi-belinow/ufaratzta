/* Download a quiz as one ZIP file — and open it again later, on this school or another one.
   Inside the ZIP:
     quiz.gishmacard.json   everything GishmaCard needs (questions, answers, points, timers, tiebreak, fonts)
     q01-picture.jpg …      the pictures
     q03-video.mp4 …        uploaded videos (YouTube videos stay as links)
     Questions.xlsx         a readable copy to open in Excel or print
   Dropping the ZIP into “Import from a file” brings the whole quiz back, pictures and videos included. */
(function () {
  'use strict';
  var A = window.App, esc = A.esc, KIND = 'gishmacard-quiz', JSON_NAME = 'quiz.gishmacard.json';

  function safeName(t) { return String(t || 'Quiz').normalize('NFC').replace(/[\u0591-\u05C7]/g, '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Quiz'; }
  function ext(type, name) {
    var m = String(name || '').match(/\.([a-z0-9]{2,4})$/i); if (m) return m[1].toLowerCase();
    return { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/ogg': 'ogv' }[type] || 'mp4';
  }
  function dataToU8(d) { var bin = atob(String(d).slice(String(d).indexOf(',') + 1)), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; }

  /* ---------- download ---------- */
  A.exportQuiz = async function (z, onStep) {
    var JSZip = await A.lib('JSZip'), zip = new JSZip(), say = onStep || function () { };
    var out = { kind: KIND, version: 1, app: 'GishmaCard', exported: new Date().toISOString(), quiz: { title: z.title || '', lang: z.lang || 'he', fontEn: z.fontEn || null, fontHe: z.fontHe || null, questions: [], tiebreak: [] } };
    var lists = [['questions', 'q', z.questions || []], ['tiebreak', 'tb', z.tiebreak || []]], missing = 0, nPic = 0, nVid = 0;
    for (var L = 0; L < lists.length; L++) {
      var key = lists[L][0], pre = lists[L][1], qs = lists[L][2];
      for (var i = 0; i < qs.length; i++) {
        var q = A.clone(qs[i]), tag = pre + ('0' + (i + 1)).slice(-2);
        delete q.id;
        if (q.img) {
          say('Adding pictures…');
          var d = await A.image(q.img);
          if (d) { var pn = tag + '-picture.jpg'; zip.file(pn, dataToU8(d), { binary: true }); q.picture = pn; nPic++; } else missing++;
          delete q.img;
        }
        if (q.video && q.video.file) {
          say('Adding video ' + (nVid + 1) + '…');
          try {
            var b = await A.Video.blob(q.video.file), vn = tag + '-video.' + ext(q.video.type || b.type, q.video.name);
            zip.file(vn, b, { binary: true, compression: 'STORE' });
            q.video = { fileName: vn, name: q.video.name || vn, type: q.video.type || b.type || 'video/mp4', size: b.size }; nVid++;
          } catch (e) { console.warn(e); q.video = null; missing++; }
        }
        out.quiz[key].push(q);
      }
    }
    zip.file(JSON_NAME, JSON.stringify(out, null, 1));
    try { say('Making the Excel copy…'); zip.file('Questions.xlsx', await readableXlsx(out.quiz)); } catch (e) { console.warn('xlsx copy skipped', e); }
    say('Packing the file…');
    var blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    var ok = await A.downloadFile('GishmaCard quiz - ' + safeName(z.title) + '.zip', blob);
    return { ok: ok, pictures: nPic, videos: nVid, missing: missing, size: blob.size };
  };
  // a readable copy in the same columns as the Excel template (so it can be opened, printed, or imported anywhere)
  async function readableXlsx(Z) {
    var XLSX = await A.lib('XLSX'), wb = XLSX.utils.book_new();
    var head = ['Question · שאלה', 'Answer 1 · א', 'Answer 2 · ב', 'Answer 3 · ג', 'Answer 4 · ד', 'Correct · נכונה (1-4 / א-ד)', 'Points · נקודות', 'Timer (sec) · זמן', 'Picture file · תמונה', 'Video · סרטון'];
    var cols = [{ wch: 46 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 20 }, { wch: 34 }];
    function rows(qs) {
      return [head].concat(qs.map(function (q) {
        var ch = A.qChoices ? A.qChoices(q) : (q.choices || []), heb = q.lang !== 'en';
        var v = q.video ? (q.video.yt ? 'https://youtu.be/' + q.video.yt + (q.video.start ? '?t=' + Math.round(q.video.start) : '') : q.video.fileName || '') : '';
        return [q.text || ''].concat([0, 1, 2, 3].map(function (j) { return ch[j] || ''; }),
          [q.kind === 'survey' ? '' : (q.correct || []).map(function (j) { return heb ? A.LET[j] : 'ABCD'[j]; }).join(','), q.points != null ? q.points : '', q.timer || '', q.picture || '', v]);
      }));
    }
    var s1 = XLSX.utils.aoa_to_sheet(rows(Z.questions)); s1['!cols'] = cols; XLSX.utils.book_append_sheet(wb, s1, 'Questions');
    if (Z.tiebreak.length) { var s2 = XLSX.utils.aoa_to_sheet(rows(Z.tiebreak)); s2['!cols'] = cols; XLSX.utils.book_append_sheet(wb, s2, 'Tiebreak'); }
    return new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })]);
  }

  /* the ⬇ button: a small window that shows progress */
  A.downloadQuiz = function (z) {
    var hasVid = (z.questions || []).concat(z.tiebreak || []).some(function (q) { return q.video && q.video.file; });
    A.modal('<h2 style="margin-top:0">⬇ Download “' + esc(z.title || 'Untitled quiz') + '”</h2><p class="muted" id="dqmsg">Packing the questions' + (hasVid ? ', pictures and videos' : ' and pictures') + '…</p>' +
      '<p class="small muted">You get one ZIP file. To bring the quiz back — here or in another school — go to <b>Quizzes → Import from a file</b> and drop the ZIP in. Inside it there’s also an Excel copy you can open or print.</p>' +
      '<div class="rowx end"><button class="btn" data-close>Close</button></div>', function (box) {
      var m = box.querySelector('#dqmsg');
      A.exportQuiz(z, function (t) { m.textContent = t; }).then(function (r) {
        m.innerHTML = r.ok ? '✅ Downloaded — ' + ((z.questions || []).length + (z.tiebreak || []).length) + ' questions' + (r.pictures ? ', ' + r.pictures + ' picture' + (r.pictures > 1 ? 's' : '') : '') + (r.videos ? ', ' + r.videos + ' video' + (r.videos > 1 ? 's' : '') : '') + ' (' + (r.size / 1048576).toFixed(1) + ' MB).' + (r.missing ? ' ' + r.missing + ' picture or video couldn’t be found and was left out.' : '') : 'The download didn’t start. Try again.';
      }, function (e) { console.error(e); m.textContent = 'Couldn’t make the file: ' + (e.message || e); });
    });
  };

  /* ---------- open it again ---------- */
  A.isQuizFile = function (name) { return /\.gishmacard\.json$/i.test(name || '') || /^quiz\.gishmacard\.json$/i.test(name || ''); };
  // read the JSON (and find its pictures and videos among the other dropped / zipped files)
  // → { title, meta: { lang, fontEn, fontHe }, qs: [...] } — tiebreak questions carry _tb, media _picFile / _vidFile
  A.readQuizFile = async function (file, findFile) {
    var j; try { j = JSON.parse(await file.text()); } catch (e) { throw new Error('That file isn’t a GishmaCard quiz.'); }
    if (!j || j.kind !== KIND || !j.quiz) throw new Error('That file isn’t a GishmaCard quiz.');
    var Z = j.quiz, qs = [];
    function take(q, tb) {
      q = Object.assign({}, q); q.id = A.newId(); if (tb) q._tb = true;
      if (q.picture) { q._picFile = findFile(q.picture) || null; if (!q._picFile) q._lost = (q._lost || 0) + 1; delete q.picture; }
      if (q.video && q.video.fileName) { var f = findFile(q.video.fileName); if (f) q._vidFile = new File([f], q.video.name || q.video.fileName, { type: q.video.type || 'video/mp4' }); else q._lost = (q._lost || 0) + 1; q.video = null; }
      qs.push(q);
    }
    (Z.questions || []).forEach(function (q) { take(q, false); });
    (Z.tiebreak || []).forEach(function (q) { take(q, true); });
    return { title: Z.title || 'Imported quiz', meta: { lang: Z.lang || null, fontEn: Z.fontEn || null, fontHe: Z.fontHe || null }, qs: qs };
  };
  // save one question's picture and video into this school (called when the person presses “Add”)
  A.finishQuizFileQ = async function (q) {
    if (q._picFile) { try { q.img = await A.saveImage(q._picFile); } catch (e) { console.warn(e); } }
    if (q._vidFile) { try { q.video = await A.Video.save(q._vidFile); } catch (e) { console.warn(e); A.note(e.message || 'A video couldn’t be added'); } }
    delete q._picFile; delete q._vidFile; delete q._lost;
  };
})();
