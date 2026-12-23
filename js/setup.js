/* Home, Classes & cards, Quizzes (editor), Settings */
(function () {
  'use strict';
  var A = window.App, $ = A.$, $$ = A.$$, esc = A.esc, LET = A.LET;

  function offAll(list) { list.forEach(function (u) { u(); }); list.length = 0; }

  /* ================= HOME ================= */
  (function () {
    var subs = [];
    A.views.home = {
      render: function (el) {
        function draw() {
          var s = A.settings(), st = A.allStudents(), live = A.G.game && A.G.game.status === 'live' ? A.G.game : null;
          if (!A.owner) {
            el.innerHTML = '<section class="hero"><div>' + A.wm('he') + '<div style="margin:6px 0 16px">' + A.wm('en', 'font-size:26px') + '</div><h2 style="color:#fff">Ready to scan</h2><p>Point your phone at the class and every card it sees turns into a name and an answer. The principal runs the game and finishes each round.</p><div class="rowx"><a class="btn gold big" href="#scan">Open scanner</a><a class="btn glass" href="#screen">Show screen</a>' + A.installHtml() + '</div></div><div style="display:grid;place-items:center">' + A.fan('big float') + '</div></section>';
            return;
          }
          var steps = [
            { t: 'Add your classes', d: st.length ? A.S.classes.length + ' classes · ' + st.length + ' students' : 'Import the list from the office, or type the names', href: 'classes', act: 'classes', done: st.length > 0 },
            { t: s.printedAt && !s.cardsV2 ? 'Reprint the cards' : 'Print the cards', d: s.printedAt && !s.cardsV2 ? 'New portrait layout — ב is now on the left. Old cards won’t scan right.' : s.printedAt ? 'Printed ' + new Date(s.printedAt).toLocaleDateString() : 'Hebrew names, colours and shapes', href: 'classes', act: st.length ? 'print' : 'classes', done: !!(s.printedAt && s.cardsV2) },
            { t: 'Write a quiz', d: A.S.quizzes.length ? A.S.quizzes.length + ' quizzes ready' : 'Hebrew or English, your fonts', href: 'quizzes', act: 'quiz', done: A.S.quizzes.length > 0 },
            { t: 'Play!', d: A.S.games.length ? A.S.games.length + ' games played' : 'Bonuses, streaks, leaderboard', href: 'play', done: A.S.games.length > 0 }
          ];
          var doneN = steps.filter(function (x) { return x.done; }).length;
          var hr = new Date().getHours(), hello = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
          var tile = function (k, ic, t, d, cls, href) { return '<a class="mtile ' + (cls || '') + '" ' + (href ? 'href="#' + href + '"' : 'href="#home" data-go="' + k + '"') + '><span class="mi" aria-hidden="true">' + ic + '</span><b>' + t + '</b><span>' + d + '</span></a>'; };
          var nq = A.S.quizzes.length, sn = A.styleName ? A.styleName() : 'Styles & songs';
          var mtiles = (live
            ? [tile('', '🖥️', 'Projector', 'The big screen', 'big blue', 'screen'), tile('newgame', '＋', 'New game', 'End or keep this one', 'big')]
            : [tile('', '＋', 'New game', 'Pick a quiz — or Quick game', 'big gold', 'play'), tile('', '🖥️', 'Projector', 'The big screen', 'big blue', 'screen')])
            .concat([tile('', '❓', 'Quizzes', nq ? nq + ' ready · write or import' : 'Write or import', '', 'quizzes'), tile('', '👥', 'Classes & cards', st.length ? st.length + ' students · print cards' : 'Names, photos, printing', '', 'classes'), tile('', '📜', 'Pesukim', '& Brachos to say together', '', 'say'), tile('music', '🎵', 'Music', sn)]);
          var mhome = '<div class="mhome"><div class="mhello"><b>' + hello + '</b>' + (s.school ? '<span dir="auto">' + esc(s.school) + '</span>' : '') + '</div>' +
            (live ? '<a class="mlive" href="#play"><span class="pill live">Live</span><b dir="auto">' + esc(live.title) + '</b><span class="small">Question ' + (live.q + 1) + ' of ' + live.questions.length + ' · ' + A.phaseName(live.phase) + '</span><span class="btn gold big">▶ Continue the game</span></a>' : '') +
            '<div class="mgrid">' + mtiles.join('') + (A.cloud ? tile('crew', '👥', 'Game crew', 'Director · MC · Mashgiach · Scanners', 'wide soft') : '') + '</div>' +
            (doneN < 4 && !live ? '<div class="msetup"><div class="spread"><b>Getting started</b><span class="small muted">' + doneN + ' of 4 done</span></div>' + steps.map(function (x, i) { return '<a href="#' + x.href + '" class="' + (x.done ? 'done' : '') + '"' + (!x.done && x.act ? ' data-step="' + x.act + '"' : '') + '><span class="ck">' + (x.done ? '✓' : i + 1) + '</span><span class="grow">' + esc(x.t) + '</span><span aria-hidden="true">›</span></a>'; }).join('') + '</div>' : '') + '</div>';
          el.innerHTML = mhome +
            '<section class="hero"><span class="hshapes" aria-hidden="true"><i class="s0"></i><i class="s1"></i><i class="s2"></i><i class="s3"></i></span><div>' +
            '<div class="eyebrow" style="color:var(--acc)">' + (live ? 'A game is live' : doneN === 4 ? 'All set' : 'Getting started · ' + doneN + ' of 4 done') + '</div>' +
            '<h1>' + (live ? A.esc(live.title) : 'One card. Every kid. The whole school.') + '</h1>' +
            '<p>' + (live ? 'Question ' + (live.q + 1) + ' of ' + live.questions.length + ' — ' + A.phaseName(live.phase) + '.' : 'Students hold up their card with their answer — <bdi>א</bdi>, <bdi>ב</bdi>, <bdi>ג</bdi> or <bdi>ד</bdi> — on top. Teachers scan the room, and points go to each class.') + '</p>' +
            (live ? '<div class="rowx"><a class="btn gold big" href="#play">▶ Continue the game</a><button class="btn white big" id="newGame">＋ Start a new game</button></div><div class="rowx" style="margin-top:10px"><a class="btn glass" href="#screen">Projector screen</a>' + A.installHtml() + '</div>'
              : '<div class="rowx"><a class="btn gold big" href="#play">Start a game</a><button class="btn white big" id="quickHome">⚡ Quick game</button></div><div class="rowx" style="margin-top:10px"><button class="btn glass" id="impQuizHome">⇪ Import a quiz</button><a class="btn glass" href="#screen">Projector screen</a>' + A.installHtml() + '</div>') +
            (live ? '' : '<div class="progress" aria-label="Setup progress"><i style="width:' + (doneN * 25) + '%"></i></div>') +
            '</div><div aria-hidden="true" style="display:grid;place-items:center"><canvas id="heroCard" class="cardprev float" style="max-width:250px;transform:rotate(-5deg)"></canvas></div></section>' +
            (doneN === 4 ? '' : '<div class="steps">' + steps.map(function (x, i) {
              return '<a class="step' + (x.done ? ' done' : '') + '" href="#' + x.href + '"' + (!x.done && x.act ? ' data-step="' + x.act + '"' : '') + '>' + (x.done ? '<span class="L L' + i + '"><i>✓</i></span>' : A.Lb(i)) + '<span><b>' + esc(x.t) + '</b><span class="small muted">' + esc(x.d) + '</span></span></a>';
            }).join('') + '</div>') +
            (A.cloud ? '<div class="panel invpanel" style="margin-top:18px"><div class="two"><div><div class="eyebrow">For your teachers</div><h3>Invite them to scan</h3><p class="small muted">Send this link. It opens the scanner on their phone — no account or password. They can scan, but only you can run the game.</p>' +
              '<div class="rowx"><input readonly id="tlink" value="' + esc(A.link('scan')) + '" style="flex:1;min-width:220px"><button class="btn sm" id="tcopy">Copy link</button></div>' +
              '<p class="small muted" style="margin-top:12px">For the projector computer: <a href="' + esc(A.link('screen')) + '">screen link</a> · <button class="btn sm ghost" id="scopy">Copy</button></p></div>' +
              '<div style="display:grid;place-items:center;gap:6px"><div id="tqr" style="width:170px;height:170px;background:#fff;border-radius:16px;padding:8px;box-shadow:var(--shadow)" aria-label="QR code for the teacher link"></div><span class="small muted">Teachers can scan this with their camera</span></div></div></div>' : '') +
            '<a class="panel saypanel" href="#say"><span class="ic" aria-hidden="true">📜</span><span class="grow"><b>Pesukim &amp; Brachos</b><span class="small muted" style="display:block">The <span dir="rtl">י״ב פסוקים</span>, Shehakol, Mezonos, Al HaMichya and Borei Nefashos — big letters with nekudos, to say together on the projector.</span></span><span class="btn sm gold">Open</span></a>' +
            (A.musicStyles ? '<div class="panel musicrow"><div class="spread"><div><b>🎵 Music</b> <span class="small muted">— one tap picks the style for the whole game</span></div><button class="btn sm ghost" data-go="music">All music settings</button></div>' + A.musicStyles(true) + '</div>' : '') +
            '<div class="grid" style="margin-top:18px">' +
            '<div class="panel"><div class="eyebrow">How it works</div><h3>Three screens, one game</h3><p class="small muted" style="margin:0">The projector computer shows the <b>Screen</b>. Teachers use the <b>Scanner</b> on their phones. Only your account can finish a round, reveal the answer, give points or move on.</p></div>' +
            '<div class="panel"><div class="eyebrow">Tips</div><h3>For a clean scan</h3><p class="small muted" style="margin:0">Cards flat and still, fingers on the white edge. Stand 2 to 5 metres away and sweep slowly. Every scan adds to the round, so go again to catch anyone missed.</p></div>' +
            '<div class="panel"><div class="eyebrow">Make it yours</div><h3>Colours & fonts</h3><p class="small muted" style="margin:0 0 10px">Choose a colour theme, dark mode, and the Hebrew and English fonts for your quizzes.</p><a class="btn sm ghost" href="#settings">Open settings</a></div>' +
            '</div>';
          if (A.cloud) {
            A.qr(A.link('scan'), $('#tqr', el));
            var cp = function (t) { navigator.clipboard.writeText(t).then(function () { A.note('Link copied'); }, function () { A.note('Couldn’t copy — press and hold the link to copy it'); }); };
            $('#tcopy', el).onclick = function () { cp(A.link('scan')); };
            $('#scopy', el).onclick = function () { cp(A.link('screen')); };
          }
          if ($('#newGame', el)) $('#newGame', el).onclick = A.newGame;
          $$('[data-step]', el).forEach(function (a) {
            a.onclick = function (e) {
              e.preventDefault(); var k = a.dataset.step;
              if (k === 'quiz') return A.newQuiz();
              A.pendingAct = k === 'print' ? 'print' : 'import'; A.go('classes');
            };
          });
          if (A.bindMusicStyles) A.bindMusicStyles(el);
          $$('[data-go]', el).forEach(function (a) {
            a.onclick = function (e) {
              e.preventDefault(); var k = a.dataset.go;
              if (k === 'quick') A.quickGame(); else if (k === 'newgame') A.newGame(); else if (k === 'invite') A.invite(); else if (k === 'crew') { if (A.crewDialog) A.crewDialog(); else A.invite(); } else if (k === 'music') A.musicDialog();
              else if (k === 'imp') A.importQuiz(function (id) { A.pendingQuiz = id; A.go('play'); });
            };
          });
          if ($('#quickHome', el)) $('#quickHome', el).onclick = A.quickGame;
          if ($('#impQuizHome', el)) $('#impQuizHome', el).onclick = function () { A.importQuiz(function (id) { A.pendingQuiz = id; A.go('play'); }); };
          var cv = $('#heroCard', el);
          if (cv) Cards.preview(cv, { number: 18, name: 'מנחם מענדל', cls: 'כיתה ז׳' }, 'std', { school: s.school, fontHe: s.fontHe, style: s.cardStyle === 'shapes' ? 'shapes' : 'bw' });
        }
        draw();
        ['classes', 'quizzes', 'game', 'settings', 'install', 'games'].forEach(function (k) { subs.push(A.on(k, function () { if (A.cur === 'home') draw(); })); });
      },
      leave: function () { offAll(subs); }
    };
  })();

  /* ================= CLASSES ================= */
  (function () {
    var subs = [], open = null;
    function classDoc(c) { return { name: c.name, color: c.color, order: c.order || 0, rebbe: c.rebbe || '', students: c.students || [] }; }
    function saveClass(c) { return A.save('classes/' + c.id, classDoc(c)); }

    A.views.classes = {
      render: function (el) {
        function draw() {
          var st = A.allStudents();
          el.innerHTML =
            '<div class="spread"><div><h1>Classes & cards</h1><p class="muted">Each class plays as a team. Card numbers are unique across the whole school, so any teacher can scan any card.</p></div>' +
            '<div class="rowx"><button class="btn ghost" id="impS">Import from a file</button><button class="btn ghost" id="addClass">Add a class</button><button class="btn gold" id="print"' + (st.length ? '' : ' disabled') + '>Print cards</button></div></div>' +
            (A.S.classes.length ? '<div class="list" id="clist"></div>' : '<div class="empty"><h3>No classes yet</h3><p>Drop in the list from the office (Excel, CSV or Word), or add a class and paste the names.</p><div class="rowx" style="justify-content:center"><button class="btn" id="impS2">Import a student list</button><button class="btn ghost" id="addClass2">Add a class</button></div></div>');
          var list = $('#clist', el);
          if (list) A.S.classes.forEach(function (c) { list.appendChild(classRow(c)); });
          $('#addClass', el).onclick = addClass; if ($('#addClass2', el)) $('#addClass2', el).onclick = addClass;
          $('#impS', el).onclick = A.importStudents; if ($('#impS2', el)) $('#impS2', el).onclick = A.importStudents;
          $('#print', el).onclick = printDialog;
        }
        function classRow(c) {
          var d = document.createElement('div'); d.className = 'panel';
          var studs = c.students || [], cards = studs.map(function (s) { return s.card; }).sort(function (a, b) { return a - b; });
          d.innerHTML = '<div class="spread"><div class="rowx"><span class="swatch" style="background:' + esc(c.color) + '"></span><h3 style="margin:0" dir="auto">' + esc(c.name) + '</h3><span class="pill">' + studs.length + ' students</span>' +
            (cards.length ? '<span class="small muted">cards ' + cards[0] + (cards.length > 1 ? '–' + cards[cards.length - 1] : '') + '</span>' : '') + '</div>' +
            '<button class="btn sm ghost" data-t>' + (open === c.id ? 'Close' : 'Edit') + '</button></div>';
          d.querySelector('[data-t]').onclick = function () { open = open === c.id ? null : c.id; draw(); };
          if (open === c.id) d.appendChild(editor(c));
          return d;
        }
        function editor(c) {
          var e = document.createElement('div'); e.style.marginTop = '14px';
          e.innerHTML =
            '<div class="f2"><div><label for="cn">Class name</label><input id="cn" dir="auto" value="' + esc(c.name) + '"></div>' +
            '<div><label for="crb">Rebbe / teacher</label><input id="crb" dir="auto" placeholder="ר׳ מנחם מענדל כהן" value="' + esc(c.rebbe || '') + '"></div>' +
            '<div><label>Colour</label><div class="colors">' + A.COLORS.map(function (k) { return '<button aria-label="colour ' + k + '" data-c="' + k + '" style="background:' + k + '"' + (k === c.color ? ' class="on"' : '') + '></button>'; }).join('') + '</div></div></div>' +
            '<h3 style="margin-top:16px">Students</h3>' +
            '<div class="list" id="slist"></div>' +
            '<div style="margin-top:12px"><label for="newNames">Add students — one name per line</label><textarea id="newNames" dir="auto" placeholder="מנחם מענדל כהן&#10;לוי יצחק גרינברג"></textarea>' +
            '<div class="rowx" style="margin-top:8px"><button class="btn" id="addNames">Add students</button><span class="small muted">Each new student gets the next free card number.</span></div></div>' +
            '<div class="rowx end" style="margin-top:16px"><button class="btn sm red" id="delClass">Delete class</button></div>';
          var t;
          $('#cn', e).oninput = function (ev) { c.name = ev.target.value; clearTimeout(t); t = setTimeout(function () { saveClass(c); }, 600); };
          $('#crb', e).oninput = function (ev) { c.rebbe = ev.target.value; clearTimeout(t); t = setTimeout(function () { saveClass(c); }, 600); };
          $$('.colors button', e).forEach(function (b) { b.onclick = function () { c.color = b.dataset.c; saveClass(c); }; });
          var sl = $('#slist', e);
          (c.students || []).slice().sort(function (a, b) { return a.card - b.card; }).forEach(function (s) {
            var r = document.createElement('div'); r.className = 'item strow';
            r.innerHTML = (s.photo ? '<button class="avbtn" title="Change the photo">' + A.avatar(s) + '</button>' : '') + '<button class="cnum" style="border:0;cursor:pointer" title="Change card number">#' + s.card + '</button><input class="grow" dir="auto" value="' + esc(s.name) + '" aria-label="Student name"><select aria-label="Move to class" style="width:auto;max-width:150px">' +
              A.S.classes.map(function (k) { return '<option value="' + esc(k.id) + '"' + (k.id === c.id ? ' selected' : '') + '>' + esc(k.name) + '</option>'; }).join('') + '</select>' + (s.photo ? '' : '<button class="x phadd" title="Add a photo" aria-label="Add a photo of ' + esc(s.name) + '">📷</button>') + '<button class="x" aria-label="Remove student">✕</button>';
            var tt;
            r.querySelector('input').oninput = function (ev) { s.name = ev.target.value; clearTimeout(tt); tt = setTimeout(function () { saveClass(c); }, 700); };
            r.querySelector('.cnum').onclick = function () { changeCard(c, s); };
            var pb = r.querySelector('.avbtn') || r.querySelector('.phadd'); pb.onclick = function () { photoDialog(c, s); };
            r.querySelector('select').onchange = function (ev) {
              var to = A.S.classes.find(function (k) { return k.id === ev.target.value; }); if (!to || to.id === c.id) return;
              c.students = c.students.filter(function (x) { return x.id !== s.id; }); to.students = (to.students || []).concat([s]);
              saveClass(c); saveClass(to);
            };
            r.querySelector('.x:not(.phadd)').onclick = function () { A.confirm('Remove ' + s.name + '?', 'Remove', function () { c.students = c.students.filter(function (x) { return x.id !== s.id; }); saveClass(c); }); };
            sl.appendChild(r);
          });
          if (!(c.students || []).length) sl.innerHTML = '<p class="small muted">No students yet.</p>';
          A.fillAvatars(sl);
          $('#addNames', e).onclick = function () {
            var names = $('#newNames', e).value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
            if (!names.length) return;
            var nums = A.freeCards(names.length);
            if (nums.length < names.length) { A.note('There are only 1,000 card numbers.'); return; }
            c.students = (c.students || []).concat(names.map(function (n, i) { return { id: A.newId(), name: n, card: nums[i] }; }));
            saveClass(c).then(function () { A.note(names.length + ' students added'); });
          };
          $('#delClass', e).onclick = function () {
            A.confirm('Delete ' + c.name + ' and its ' + (c.students || []).length + ' students?', 'Delete class', function () { open = null; A.save('classes/' + c.id, null, 'delete'); });
          };
          return e;
        }
        // a student's photo: take one with the phone, or choose a picture
        function photoDialog(c, s) {
          A.modal('<div class="spread"><h3 style="margin:0">Photo · <span dir="auto">' + esc(s.name) + '</span></h3><button class="x" data-close aria-label="Close">✕</button></div>' +
            (s.photo ? '<div class="phbig">' + A.avatar(s, 'xl') + '</div>' : '<p class="muted" style="margin:10px 0 14px">No photo yet — only the name shows until you add one.</p>') +
            '<div class="stack"><label class="btn gold" style="cursor:pointer">📷 Take or choose a photo<input type="file" accept="image/*" class="vh" id="phf"></label>' +
            (s.photo ? '<button class="btn ghost" id="phdel">Remove the photo</button>' : '') +
            '<p class="small muted" style="margin:0">The photo is cut to a square around the face. It shows on the projector when this student is picked or on a streak. ' + (A.cloud ? 'Only your account can see photos once the privacy rule is on.' : '') + '</p></div>', function (box, close) {
            A.fillAvatars(box);
            $('#phf', box).onchange = function (e) {
              var f = e.target.files[0]; if (!f) return;
              var lab = e.target.closest('label'); lab.classList.add('busy');
              A.savePhoto(s.id, f).then(function () { s.photo = Date.now(); return saveClass(c); }).then(function () { close(); A.note('Photo saved for ' + s.name); })
                .catch(function (er) { lab.classList.remove('busy'); A.note(er.message || 'Couldn’t save the photo'); });
            };
            if ($('#phdel', box)) $('#phdel', box).onclick = function () { A.removePhoto(s.id).then(function () { delete s.photo; return saveClass(c); }).then(close); };
          });
        }
        function changeCard(c, s) {
          A.modal('<h3>Card number for <span dir="auto">' + esc(s.name) + '</span></h3><label for="nc">Card number (1–1000)</label><input id="nc" type="number" min="1" max="1000" value="' + s.card + '"><p class="small muted" id="ncm"></p><div class="rowx end"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="ncok">Save</button></div>', function (box, close) {
            $('#ncok', box).onclick = function () {
              var v = parseInt($('#nc', box).value, 10);
              if (!(v >= 1 && v <= 1000)) { $('#ncm', box).textContent = 'Pick a number from 1 to 1000.'; return; }
              var other = A.allStudents().find(function (x) { return x.card === v && x.id !== s.id; });
              if (other) { $('#ncm', box).textContent = 'Card ' + v + ' already belongs to ' + other.name + ' (' + other.cname + ').'; return; }
              s.card = v; saveClass(c); close();
            };
          });
        }
        function addClass() {
          var n = A.S.classes.length;
          A.modal('<h3>New class</h3><label for="ncn">Name</label><input id="ncn" dir="auto" placeholder="כיתה ג׳"><div class="rowx end" style="margin-top:14px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="ncgo">Add class</button></div>', function (box, close) {
            function go() {
              var name = $('#ncn', box).value.trim(); if (!name) return;
              var id = A.newId(); open = id;
              A.save('classes/' + id, { name: name, color: A.COLORS[n % A.COLORS.length], order: n, students: [] }); close();
            }
            $('#ncgo', box).onclick = go; $('#ncn', box).onkeydown = function (e) { if (e.key === 'Enter') go(); };
          });
        }
        function printDialog() {
          var s = A.settings(), psz = s.cardSize === 'std' ? 'std' : 'sq', pst = s.cardStyle === 'shapes' ? 'shapes' : 'bw';
          A.modal('<h2>Print cards</h2>' +
            '<div class="stack"><div><label>Classes</label><div class="rowx">' + A.S.classes.map(function (c) { return '<label class="chip" style="margin:0"><input type="checkbox" checked value="' + esc(c.id) + '" style="width:auto;min-height:0"> <span dir="auto">' + esc(c.name) + '</span></label>'; }).join('') + '</div></div>' +
            '<div class="f2"><div><label for="psz">Card size</label><select id="psz"><option value="sq"' + (psz === 'sq' ? ' selected' : '') + '>Square 8.5″ — 1 per page</option><option value="std"' + (psz === 'std' ? ' selected' : '') + '>Standard — 2 per sheet (half page each)</option></select></div>' +
            '<div><label for="ppp">Paper</label><select id="ppp"><option value="letter">Letter</option><option value="a4"' + (s.cardPaper === 'a4' ? ' selected' : '') + '>A4</option></select></div>' +
            '<div><label for="pex">Extra blank cards</label><input id="pex" type="number" min="0" max="200" value="0"></div></div>' +
            '<div><label>Card style</label><div class="pstyles">' +
              '<label class="pstyle"><input type="radio" name="pst" value="bw"' + (pst === 'bw' ? ' checked' : '') + '><span><b>Letters only</b><small>Black א ב ג ד on each side — no shapes, no colours</small></span></label>' +
              '<label class="pstyle"><input type="radio" name="pst" value="shapes"' + (pst === 'shapes' ? ' checked' : '') + '><span><b>Colours &amp; shapes</b><small>א blue square, ב red circle, ג orange triangle, ד green star — like the answers on the screen</small></span></label>' +
            '</div></div>' +
            '<div class="printwrap"><canvas id="pprev" class="cardprev"></canvas>' +
            '<div class="tipcard"><span class="tt">🖨️ Print on cardstock</span><p>Use white <b>cardstock</b> (65–110 lb / 175–300 gsm) so the cards stay flat and last all year. Matte paper scans best — glossy paper and lamination can shine under the lights.</p><p>Print at <b>100% / actual size</b> (not “fit to page”). <b>Square cards:</b> stack all the pages, line them up and cut once on the dotted line ✂ — every card comes out 8.5″ × 8.5″. Standard cards print two to a sheet — cut along the dotted line.</p></div></div>' +
            '<p class="small muted" id="pmsg"></p>' +
            '<div class="rowx end"><button class="btn ghost" data-close>Close</button><button class="btn gold" id="pgo">Download PDF</button></div></div>', function (box) {
            function style() { var r = $('input[name=pst]:checked', box); return r ? r.value : 'bw'; }
            function sel() { return $$('input[type=checkbox]', box).filter(function (i) { return i.checked; }).map(function (i) { return i.value; }); }
            function list() {
              var ids = sel(), cards = [];
              A.S.classes.forEach(function (c) { if (ids.indexOf(c.id) >= 0) (c.students || []).slice().sort(function (a, b) { return a.card - b.card; }).forEach(function (st) { cards.push({ number: st.card, name: st.name, cls: c.name }); }); });
              var ex = Math.max(0, Math.min(200, parseInt($('#pex', box).value, 10) || 0));
              A.freeCards(ex).forEach(function (n) { cards.push({ number: n }); });
              return cards;
            }
            function prev() { var l = list(); Cards.preview($('#pprev', box), l[0] || { number: 1 }, $('#psz', box).value, { school: s.school, paper: $('#ppp', box).value, fontHe: s.fontHe, style: style() }); }
            prev(); box.onchange = prev;
            $('#pgo', box).onclick = async function () {
              var l = list(); if (!l.length) { A.note('Choose at least one class.'); return; }
              var b = this; b.disabled = true;
              try {
                var pick = { cardStyle: style(), cardSize: $('#psz', box).value, cardPaper: $('#ppp', box).value };
                if (pick.cardStyle !== s.cardStyle || pick.cardSize !== s.cardSize || pick.cardPaper !== s.cardPaper) A.save('config/settings', Object.assign(A.clone(A.S.settings || {}), pick));
                var blob = await Cards.buildPdf(l, { size: pick.cardSize, paper: pick.cardPaper, school: s.school, fontHe: s.fontHe, style: pick.cardStyle, onProgress: function (i, n) { $('#pmsg', box).textContent = 'Making cards… ' + i + ' of ' + n; } });
                $('#pmsg', box).textContent = l.length + ' cards ready.';
                var ok = await A.downloadFile('GishmaCard answer cards' + (pick.cardSize === 'sq' ? ' square' : '') + '.pdf', blob);
                if (ok) A.save('config/settings', Object.assign(A.clone(A.S.settings || {}), Object.assign({ printedAt: Date.now(), cardsV2: true }, pick)));
              } catch (e) { console.error(e); $('#pmsg', box).textContent = 'Couldn’t make the PDF: ' + (e.message || e); }
              b.disabled = false;
            };
          });
        }
        draw();
        if (A.pendingAct) { var pa = A.pendingAct; A.pendingAct = null; setTimeout(function () { if (A.cur !== 'classes') return; if (pa === 'print' && A.allStudents().length) printDialog(); else if (pa === 'import') A.importStudents(); }, 60); }
        subs.push(A.on('classes', function () { if (A.cur !== 'classes') return; var f = document.activeElement; if (f && f.closest && f.closest('.panel') && (f.tagName === 'INPUT' || f.tagName === 'TEXTAREA')) return; draw(); }));
      },
      leave: function () { offAll(subs); }
    };
  })();

  /* ================= FULL ACCESS: other people who can run the game ================= */
  function drawAdmins(box) {
    var sc = A.school || {}, list = (sc.admins || []).slice(), me = String(A.email || '').toLowerCase(), pr = !!A.principal, link = location.origin + location.pathname;
    box.innerHTML = '<div class="eyebrow">Running the game</div><h3>👑 People with full access</h3>' +
      '<p class="small muted">Someone you add here can do everything you can — run games, write quizzes, classes and cards, settings and music. They sign in at the main site with Google, using the email you add. Teachers who only scan don’t need this: send them the scanner link.</p>' +
      '<div class="list admlist">' +
        '<div class="item"><span class="grow"><b>' + esc(A.isOwnerUser ? me : (sc.ownerEmail || 'The principal')) + '</b>' + (A.isOwnerUser ? ' <span class="small muted">(you)</span>' : '') + '</span><span class="pill">Principal</span></div>' +
        list.map(function (e) { return '<div class="item"><span class="grow"><b>' + esc(e) + '</b>' + (e === me ? ' <span class="small muted">(you)</span>' : '') + '</span><span class="pill">Full access</span>' + (pr ? '<button class="btn sm ghost red" data-rmadm="' + esc(e) + '">Remove</button>' : '') + '</div>'; }).join('') +
      '</div>' +
      (pr ? '<div class="admadd"><input id="admEmail" type="email" inputmode="email" autocomplete="off" placeholder="their Google email, e.g. name@gmail.com"><button class="btn" id="admAdd">Give full access</button></div><p class="small muted" id="admMsg" style="margin:6px 0 0"></p>'
        : '<p class="small muted" style="margin:8px 0 0">Only the principal can add or remove people.</p>');
    if (!pr) return;
    function save(next, added, removed) {
      return Cloud.setAdmins(sc.id, next, added, removed).then(function () { sc.admins = next; drawAdmins(box); }, function (e) {
        console.error(e); $('#admMsg', box).textContent = e && e.code === 'permission-denied' ? 'Your database needs its rules updated before people can be added (Firebase → Firestore → Rules).' : 'That didn’t save — check the connection and try again.';
        throw e;
      });
    }
    $('#admAdd', box).onclick = function () {
      var inp = $('#admEmail', box), e = inp.value.trim().toLowerCase(), msg = $('#admMsg', box);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { msg.textContent = 'Type their full email address.'; inp.focus(); return; }
      if (e === me) { msg.textContent = 'That’s you — you already have full access.'; return; }
      if (list.indexOf(e) >= 0) { msg.textContent = e + ' already has full access.'; return; }
      A.run(this, function () { return save(list.concat([e]), [e], []); }).then(function () { shareAccess(e, link); });
    };
    $('#admEmail', box).onkeydown = function (ev) { if (ev.key === 'Enter') $('#admAdd', box).click(); };
    $$('[data-rmadm]', box).forEach(function (b) { b.onclick = function () {
      var e = b.dataset.rmadm;
      A.confirm('Take away full access from ' + e + '? They won’t be able to run games or change anything.', 'Remove', function () { A.run(b, function () { return save(list.filter(function (x) { return x !== e; }), [], [e]); }).then(function () { A.note(e + ' removed'); }); });
    }; });
  }
  // after adding someone: the message to send them
  function shareAccess(e, link) {
    var s = A.settings(), msg = 'You now have full access to run GishmaCard' + (s.school ? ' for ' + s.school : '') + '. Open ' + link + ' and press “Sign in with Google” with ' + e + '.';
    A.modal('<div class="spread"><h2 style="margin:0">✅ Full access given</h2><button class="x" data-close aria-label="Close">✕</button></div>' +
      '<p>Send them the main link. They press <b>Sign in with Google</b> and use <b>' + esc(e) + '</b> — then they can run everything, just like you.</p>' +
      '<input readonly id="alink" value="' + esc(link) + '">' +
      '<div class="rowx" style="margin-top:10px">' + (navigator.share ? '<button class="btn gold" id="ashare">Share…</button>' : '') + '<button class="btn" id="acopy">Copy message</button>' +
      '<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">WhatsApp</a>' +
      '<a class="btn ghost" href="mailto:' + encodeURIComponent(e) + '?subject=' + encodeURIComponent('GishmaCard — full access') + '&body=' + encodeURIComponent(msg) + '">Email</a></div>', function (b2) {
      $('#acopy', b2).onclick = function () { navigator.clipboard.writeText(msg).then(function () { A.note('Message copied'); }, function () { $('#alink', b2).select(); }); };
      if ($('#ashare', b2)) $('#ashare', b2).onclick = function () { navigator.share({ title: 'GishmaCard', text: msg }).catch(function () { }); };
    });
  }

  /* ================= QUIZZES ================= */
  var MODES = [['percent', 'Class % correct × points'], ['each', 'Points per correct student'], ['all', 'All-or-nothing (class reaches X% correct)'], ['none', 'No points']];
  A.MODES = MODES;
  function newQuestion(lang) {
    var s = A.settings();
    return { id: A.newId(), kind: 'mc', lang: lang || 'he', text: '', choices: ['', '', '', ''], n: 4, correct: [0], points: s.defPoints, mode: s.defMode, thr: 80, penalty: 0, double: false, timer: 0 };
  }
  A.tfLabels = function (lang) { return lang === 'en' ? ['True', 'False'] : ['נכון', 'לא נכון']; };
  A.qChoices = function (q) { return q.kind === 'tf' ? A.tfLabels(q.lang) : (q.choices || []).slice(0, q.n || 4); };

  A.sampleQuiz = function () {
    function q(o) { var b = newQuestion(o.lang); return Object.assign(b, o); }
    return {
      title: 'Sample quiz — Yidden & Yom Tov', lang: 'he', updated: Date.now(),
      questions: [
        q({ lang: 'he', text: 'כמה ימים נמשך חג החנוכה?', choices: ['6', '7', '8', '9'], correct: [2] }),
        q({ lang: 'en', text: 'How many books are in the Chumash?', choices: ['4', '5', '6', '10'], correct: [1], mode: 'each', points: 10 }),
        q({ lang: 'he', kind: 'tf', text: 'ראש השנה חל בחודש תשרי', correct: [0] }),
        q({ lang: 'he', text: 'כמה שבטים היו לבני ישראל?', choices: ['7', '10', '12', '13'], correct: [2], double: true }),
        q({ lang: 'en', text: 'Which day is Shabbos?', choices: ['Friday', 'Saturday', 'Sunday', 'Monday'], correct: [1], mode: 'all', thr: 90 }),
        q({ lang: 'en', kind: 'survey', text: 'Which Yom Tov do you love most?', choices: ['Pesach', 'Sukkos', 'Purim', 'Chanukah'], correct: [], mode: 'none' })
      ]
    };
  };

  (function () {
    var subs = [], editing = null, draft = null, saveT = null, dirty = false, tab = 'questions';
    function L() { draft[tab] = draft[tab] || []; return draft[tab]; }
    function persist() {
      dirty = true; clearTimeout(saveT);
      saveT = setTimeout(flush, 500);
    }
    function flush() {
      clearTimeout(saveT); if (!draft || !dirty) return;
      dirty = false; draft.updated = Date.now(); var d = A.clone(draft); delete d.id; A.save('quizzes/' + draft.id, d);
    }
    A.views.quizzes = {
      render: function (el) {
        function drawList() {
          editing = null; draft = null;
          el.innerHTML = '<div class="spread"><div><h1>Quizzes</h1><p class="muted">Write questions in Hebrew or English. Each question has its own points and marking.</p></div>' +
            '<div class="rowx"><button class="btn ghost" id="sample">Add sample quiz</button><button class="btn ghost" id="impQ">Import from a file</button><button class="btn" id="newQ">New quiz</button></div></div>' +
            (A.S.quizzes.length ? '<div class="list" id="qlist"></div>' : '<div class="empty"><h3>No quizzes yet</h3><p>Start one from scratch, or add the sample to see how it works.</p></div>');
          var ql = $('#qlist', el);
          A.S.quizzes.forEach(function (z) {
            var r = document.createElement('div'); r.className = 'item qrow';
            var n = (z.questions || []).length, tot = (z.questions || []).reduce(function (s, q) { return s + (q.mode === 'none' || q.kind === 'survey' ? 0 : (+q.points || 0) * (q.double ? 2 : 1)); }, 0);
            r.innerHTML = '<span class="Llang' + (z.lang === 'en' ? '' : ' he') + '" style="font-size:18px">' + (z.lang === 'en' ? 'E' : 'ע') + '</span><div class="grow"><b dir="auto">' + esc(z.title || 'Untitled quiz') + '</b><div class="small muted">' + n + ' questions · up to ' + tot + ' points · ' + ((z.tiebreak || []).length ? '⚖ ' + z.tiebreak.length + ' tiebreak' : '<span style="color:#B45309">no tiebreak questions</span>') + '</div></div>' +
              '<button class="btn sm" data-e>Edit</button><button class="btn sm ghost" data-d>Copy</button><button class="btn sm ghost" data-dl title="Download this quiz as a file" aria-label="Download quiz">⬇</button><button class="x" data-x aria-label="Delete quiz">✕</button>';
            r.querySelector('[data-e]').onclick = function () { openEditor(z); };
            r.querySelector('[data-dl]').onclick = function () { A.downloadQuiz(z); };
            r.querySelector('.grow').onclick = function () { openEditor(z); };
            r.querySelector('[data-d]').onclick = function () { var c = A.clone(z); delete c.id; c.title = (c.title || '') + ' (copy)'; c.updated = Date.now(); A.save('quizzes/' + A.newId(), c); };
            r.querySelector('[data-x]').onclick = function () { A.confirm('Delete “' + (z.title || 'Untitled quiz') + '”?', 'Delete', function () { A.save('quizzes/' + z.id, null, 'delete'); }); };
            ql.appendChild(r);
          });
          $('#newQ', el).onclick = function () { var id = A.newId(), z = { title: '', lang: 'he', updated: Date.now(), questions: [newQuestion('he')] }; A.save('quizzes/' + id, z); z.id = id; openEditor(z); };
          $('#impQ', el).onclick = function () {
            A.importQuestions(function (qs0, title, meta) {
              var sp = A.splitTb(qs0), qs = sp.main;
              var id = A.newId(), z = A.quizFromImport(title, qs, sp.tb, meta);
              A.save('quizzes/' + id, z).then(function () { A.note(qs.length + ' questions imported'); z.id = id; openEditor(z); });
            });
          };
          $('#sample', el).onclick = function () { A.save('quizzes/' + A.newId(), A.sampleQuiz()).then(function () { A.note('Sample quiz added'); }); };
          // opened from another page: straight into a new quiz, or into one quiz
          if (A.pendingEdit) { var pe = A.pendingEdit; A.pendingEdit = null; if (pe === 'new') $('#newQ', el).click(); else { var pz = A.S.quizzes.find(function (q) { return q.id === pe; }); if (pz) openEditor(pz); } }
        }
        function openEditor(z) { editing = z.id; draft = A.clone(z); draft.tiebreak = draft.tiebreak || []; tab = A.pendingTab || 'questions'; A.pendingTab = null; dirty = false; drawEditor(); }
        function drawEditor() {
          var z = draft;
          el.innerHTML = '<div class="spread"><button class="btn sm ghost" id="back">← All quizzes</button><span class="rowx"><span class="small muted" id="savedMsg">Saves as you type</span><button class="btn sm ghost" id="dlQ" title="Download this quiz as a file">⬇ Download</button><button class="btn sm gold" id="playQ">▶ Start a game with this quiz</button></span></div>' +
            '<div class="panel" style="margin-top:12px"><div class="f2"><div style="grid-column:span 2"><label for="qt">Quiz title</label><input id="qt" dir="auto" value="' + esc(z.title) + '" placeholder="Parshas Shemos quiz"></div>' +
            '<div><label>New questions in</label><div class="seg" id="ql"><button data-l="he"' + (z.lang !== 'en' ? ' class="on"' : '') + '>עברית</button><button data-l="en"' + (z.lang === 'en' ? ' class="on"' : '') + '>English</button></div></div></div>' +
            '<div class="rowx" style="margin-top:12px"><span class="small muted">All questions:</span><input id="allPts" type="number" min="0" style="width:110px" placeholder="points"><select id="allMode" style="width:auto">' + MODES.map(function (m) { return '<option value="' + m[0] + '">' + m[1] + '</option>'; }).join('') + '</select><button class="btn sm ghost" id="applyAll">Apply to all</button></div>' +
            '<div class="rowx" style="margin-top:12px"><span class="small muted">Fonts for this quiz:</span><button class="btn sm ghost" id="qfHe">Hebrew: <b>' + esc(z.fontHe || 'school default') + '</b></button><button class="btn sm ghost" id="qfEn">English: <b>' + esc(z.fontEn || 'school default') + '</b></button>' + (z.fontHe || z.fontEn ? '<button class="btn sm ghost" id="qfReset">Use the school fonts</button>' : '') + '</div></div>' +
            '<div class="qtabs" id="qtabs"><button data-tab="questions"' + (tab === 'questions' ? ' class="on"' : '') + '>Questions <span class="cnt">' + (z.questions || []).length + '</span></button><button data-tab="tiebreak"' + (tab === 'tiebreak' ? ' class="on"' : '') + '>⚖ Tiebreak <span class="cnt' + ((z.tiebreak || []).length < 3 ? ' low' : '') + '">' + (z.tiebreak || []).length + '</span></button></div>' +
            (tab === 'tiebreak' ? '<div class="tbnote"><b>Tiebreak questions</b> are only used if classes are tied for a top place at the end of the game — the tied classes answer one, and the class with more right answers wins the tie. Add <b>3 to 5</b>.</div>' : '') +
            '<div id="qs" style="margin-top:12px"></div>' +
            '<div class="rowx" style="margin-top:16px"><button class="btn" id="addQ">' + (tab === 'tiebreak' ? 'Add tiebreak question' : 'Add question') + '</button><button class="btn ghost" id="paste">Paste questions</button><button class="btn ghost" id="impQ2">Import from a file</button></div>';
          $('#back', el).onclick = function () { flush(); drawList(); };
          $('#dlQ', el).onclick = function () { A.downloadQuiz(draft); };
          $('#playQ', el).onclick = function () {
            flush();
            if (!(draft.questions || []).some(function (q) { return q.text || A.qChoices(q).some(Boolean); })) { A.note('Add a question first.'); return; }
            A.pendingQuiz = draft.id;
            if (A.G.game && A.G.game.status === 'live') A.newGame(); else A.go('play');
          };
          $('#qt', el).oninput = function (e) { z.title = e.target.value; persist(); };
          $$('#ql button', el).forEach(function (b) { b.onclick = function () { z.lang = b.dataset.l; persist(); $$('#ql button', el).forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
          $('#applyAll', el).onclick = function () {
            var p = $('#allPts', el).value, m = $('#allMode', el).value;
            L().forEach(function (q) { if (q.kind === 'survey') return; if (p !== '') q.points = +p; q.mode = m; });
            persist(); drawQs();
          };
          $$('#qtabs button', el).forEach(function (b) { b.onclick = function () { flush(); tab = b.dataset.tab; drawEditor(); }; });
          $('#addQ', el).onclick = function () { L().push(newQuestion(z.lang)); persist(); drawQs(); updTabs(); var last = $$('#qs .q', el).pop(); if (last) { last.scrollIntoView({ block: 'center' }); last.querySelector('textarea').focus(); } };
          $('#paste', el).onclick = pasteDialog;
          $('#impQ2', el).onclick = function () {
            A.importQuestions(function (qs) {
              var sp = A.splitTb(qs);
              if (tab === 'tiebreak') draft.tiebreak = draft.tiebreak.concat(sp.main, sp.tb); else { draft.questions = draft.questions.concat(sp.main); draft.tiebreak = draft.tiebreak.concat(sp.tb); }
              persist(); drawEditor(); A.note(qs.length + ' questions added' + (sp.tb.length && tab !== 'tiebreak' ? ' (' + sp.tb.length + ' to Tiebreak)' : ''));
            }, tab === 'tiebreak' ? 'tb' : undefined);
          };
          $('#qfHe', el).onclick = function () { A.fontDialog('he', z.fontHe || A.settings().fontHe, function (n) { z.fontHe = n; persist(); drawEditor(); }); };
          $('#qfEn', el).onclick = function () { A.fontDialog('en', z.fontEn || A.settings().fontEn, function (n) { z.fontEn = n; persist(); drawEditor(); }); };
          if ($('#qfReset', el)) $('#qfReset', el).onclick = function () { z.fontHe = ''; z.fontEn = ''; persist(); drawEditor(); };
          drawQs();
        }
        function drawQs() {
          var box = $('#qs', el); box.innerHTML = '';
          L().forEach(function (q, i) { box.appendChild(qEditor(q, i)); });
          if (!L().length) box.innerHTML = '<div class="empty">' + (tab === 'tiebreak' ? 'No tiebreak questions yet. Add 3–5, or import them.' : 'No questions yet.') + '</div>';
          updTabs();
        }
        function updTabs() {
          var b = $$('#qtabs .cnt', el); if (b.length < 2) return;
          b[0].textContent = (draft.questions || []).length; b[1].textContent = (draft.tiebreak || []).length; b[1].classList.toggle('low', (draft.tiebreak || []).length < 3);
        }
        function qfont(q) { var st = A.settings(); return Fonts.forText(q.lang === 'en' ? 'en' : 'he', { he: draft.fontHe || st.fontHe, en: draft.fontEn || st.fontEn }); }
        function qEditor(q, i) {
          var d = document.createElement('div'); d.className = 'q';
          var he = q.lang !== 'en', ch = A.qChoices(q), noPts = q.kind === 'survey' || q.mode === 'none';
          d.innerHTML =
            '<div class="qhead"><span class="qnum">' + (i + 1) + '</span>' +
            '<div class="seg" data-k>' + [['mc', 'Multiple choice'], ['tf', 'True / false'], ['survey', 'Survey']].map(function (k) { return '<button data-v="' + k[0] + '"' + (q.kind === k[0] ? ' class="on"' : '') + '>' + k[1] + '</button>'; }).join('') + '</div>' +
            '<div class="seg" data-lang><button data-v="he"' + (he ? ' class="on"' : '') + '>עב</button><button data-v="en"' + (!he ? ' class="on"' : '') + '>EN</button></div>' +
            '<span style="flex:1"></span><button class="x" data-up aria-label="Move up">↑</button><button class="x" data-dn aria-label="Move down">↓</button><button class="x" data-dup aria-label="Duplicate">⧉</button><button class="x" data-del aria-label="Delete question">✕</button></div>' +
            '<textarea data-text dir="' + (he ? 'rtl' : 'ltr') + '" style="font-size:19px;font-weight:700;font-family:' + esc(qfont(q)) + '" placeholder="' + (he ? 'כתבו את השאלה כאן' : 'Type the question') + '">' + esc(q.text) + '</textarea>' +
            (q.img ? '<div class="qimg"><img data-img="' + esc(q.img) + '" alt="Question picture"><button class="x" data-rmimg aria-label="Remove picture">✕</button></div>' : '') +
            (A.Video && A.Video.has(q) ? '<div class="qvid"><span class="qvi">🎬</span><div class="grow"><b>Video before the question</b><div class="small muted">' + esc(A.Video.label(q.video)) + '</div></div>' + (q.video.yt ? '<label class="small">Start at <input type="number" min="0" step="1" data-vstart value="' + (+q.video.start || 0) + '"> sec</label><label class="small">Stop at <input type="number" min="0" step="1" data-vend value="' + (+q.video.end || '') + '" placeholder="end"> sec</label>' : '') + '<button class="x" data-rmvid aria-label="Remove video">✕</button></div>' : '') +
            '<div class="rowx" style="margin-top:8px">' + (q.img ? '' : '<button class="btn sm ghost" data-addimg>🖼️ Add a picture</button><input type="file" accept="image/*" data-file hidden>') +
              (A.Video && !A.Video.has(q) ? '<button class="btn sm ghost" data-addvid>🎬 Add a video</button><input type="file" accept="video/*,.mp4,.mov,.webm,.m4v" data-vfile hidden>' : '') + '</div>' +
            '<div class="qvidadd" data-vbox hidden><b>🎬 A video the kids watch before this question</b><span class="small muted">Paste a YouTube link (any length) — or upload a short video file (up to ' + (A.Video ? A.Video.MAXMB : 60) + ' MB).</span>' +
              '<div class="rowx"><input type="url" data-vurl placeholder="https://www.youtube.com/watch?v=…" style="flex:1;min-width:200px"><button class="btn sm" data-vlink>Use this link</button><button class="btn sm ghost" data-vup>Upload a file</button></div><p class="small muted" data-vmsg style="margin:0"></p></div>' +
            '<div class="choices" dir="' + (he ? 'rtl' : 'ltr') + '" style="font-family:' + esc(qfont(q)) + '">' + ch.map(function (c, j) {
              var on = (q.correct || []).indexOf(j) >= 0;
              return '<div class="choice">' + A.Lb(j, ' style="font-size:20px"') + '' +
                (q.kind === 'tf' ? '<div class="grow" style="flex:1;font-weight:600" dir="' + (he ? 'rtl' : 'ltr') + '">' + esc(c) + '</div>' : '<input data-ch="' + j + '" dir="' + (he ? 'rtl' : 'ltr') + '" value="' + esc(c) + '" placeholder="' + (he ? 'תשובה ' : 'Answer ') + LET[j] + '">') +
                (q.kind === 'survey' ? '' : '<button class="ok' + (on ? ' on' : '') + '" data-ok="' + j + '" aria-label="Correct answer" aria-pressed="' + on + '">✓</button>') + '</div>';
            }).join('') + '</div>' +
            (q.kind === 'mc' ? '<div class="rowx" style="margin-top:8px"><span class="small muted">Answers:</span><div class="seg" data-n>' + [2, 3, 4].map(function (n) { return '<button data-v="' + n + '"' + ((q.n || 4) === n ? ' class="on"' : '') + '>' + n + '</button>'; }).join('') + '</div><span class="small muted">Tap ✓ on every correct answer.</span></div>' : '') +
            (q.kind === 'survey' ? '<p class="small muted" style="margin:8px 0 0">Survey — no right answer, no points.</p>' :
              '<div class="qopts">' +
              '<div><label>Marking</label><select data-mode>' + MODES.map(function (m) { return '<option value="' + m[0] + '"' + (q.mode === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></div>' +
              '<div' + (noPts ? ' hidden' : '') + '><label>Points</label><input data-pts type="number" min="0" value="' + (+q.points || 0) + '"></div>' +
              '<div' + (q.mode === 'all' ? '' : ' hidden') + '><label>Class needs % correct</label><input data-thr type="number" min="1" max="100" value="' + (+q.thr || 80) + '"></div>' +
              '<div' + (q.mode === 'each' ? '' : ' hidden') + '><label>Minus per wrong answer</label><input data-pen type="number" min="0" value="' + (+q.penalty || 0) + '"></div>' +
              '<div' + (noPts ? ' hidden' : '') + '><label>Double points</label><button class="btn sm ' + (q.double ? 'gold' : 'ghost') + '" data-dbl aria-pressed="' + !!q.double + '">' + (q.double ? '×2 on' : '×2 off') + '</button></div>' +
              '<div><label>Timer (seconds, 0 = none)</label><input data-timer type="number" min="0" max="600" value="' + (+q.timer || 0) + '"></div>' +
              '</div><p class="small muted" style="margin:8px 0 0" data-explain>' + explain(q) + '</p>');
          function re() { var n = qEditor(q, i); d.replaceWith(n); }
          d.addEventListener('click', function (e) {
            var b = e.target.closest('button'); if (!b) return;
            var segK = b.closest('[data-k]'), segL = b.closest('[data-lang]'), segN = b.closest('[data-n]');
            if (segK) { q.kind = b.dataset.v; if (q.kind === 'tf') { q.correct = [(q.correct || [0])[0] === 1 ? 1 : 0]; } if (q.kind === 'survey') { q.correct = []; q.mode = 'none'; } else if (q.mode === 'none') { q.mode = A.settings().defMode; if (!q.correct || !q.correct.length) q.correct = [0]; } persist(); re(); }
            else if (segL) { q.lang = b.dataset.v; persist(); re(); }
            else if (segN) { q.n = +b.dataset.v; q.correct = (q.correct || []).filter(function (c) { return c < q.n; }); if (!q.correct.length) q.correct = [0]; persist(); re(); }
            else if (b.dataset.ok != null) {
              var j = +b.dataset.ok, cs = q.correct || [];
              if (q.kind === 'tf') cs = [j];
              else if (cs.indexOf(j) >= 0) { if (cs.length > 1) cs = cs.filter(function (x) { return x !== j; }); }
              else cs = cs.concat([j]).sort();
              q.correct = cs; persist(); re();
            }
            else if (b.hasAttribute('data-dbl')) { q.double = !q.double; persist(); re(); }
            else if (b.hasAttribute('data-up') && i > 0) { var Q = L(), t = Q[i - 1]; Q[i - 1] = q; Q[i] = t; persist(); drawQs(); }
            else if (b.hasAttribute('data-dn') && i < L().length - 1) { var Q2 = L(), t2 = Q2[i + 1]; Q2[i + 1] = q; Q2[i] = t2; persist(); drawQs(); }
            else if (b.hasAttribute('data-dup')) { var c = A.clone(q); c.id = A.newId(); L().splice(i + 1, 0, c); persist(); drawQs(); }
            else if (b.hasAttribute('data-del')) { L().splice(i, 1); persist(); drawQs(); }
            else if (b.hasAttribute('data-addimg')) { d.querySelector('[data-file]').click(); }
            else if (b.hasAttribute('data-rmimg')) { q.img = null; persist(); re(); }
            else if (b.hasAttribute('data-addvid')) { var vb = d.querySelector('[data-vbox]'); vb.hidden = !vb.hidden; if (!vb.hidden) d.querySelector('[data-vurl]').focus(); }
            else if (b.hasAttribute('data-rmvid')) { q.video = null; persist(); re(); }
            else if (b.hasAttribute('data-vup')) { d.querySelector('[data-vfile]').click(); }
            else if (b.hasAttribute('data-vlink')) {
              var v = A.Video.parseYT(d.querySelector('[data-vurl]').value);
              if (!v) { d.querySelector('[data-vmsg]').textContent = 'That isn’t a YouTube link. Copy it from the video’s Share button.'; return; }
              q.video = v; persist(); re();
            }
          });
          d.addEventListener('input', function (e) {
            var t = e.target;
            if (t.hasAttribute('data-text')) q.text = t.value;
            else if (t.dataset.ch != null) { q.choices[+t.dataset.ch] = t.value; }
            else if (t.hasAttribute('data-pts')) q.points = Math.max(0, +t.value || 0);
            else if (t.hasAttribute('data-thr')) q.thr = Math.min(100, Math.max(1, +t.value || 80));
            else if (t.hasAttribute('data-pen')) q.penalty = Math.max(0, +t.value || 0);
            else if (t.hasAttribute('data-timer')) q.timer = Math.min(600, Math.max(0, +t.value || 0));
            else if (t.hasAttribute('data-vend') && q.video) { q.video.end = Math.max(0, Math.round(+t.value || 0)) || 0; }
            else if (t.hasAttribute('data-vstart') && q.video) { q.video.start = Math.max(0, Math.round(+t.value || 0)) || 0; }
            var ex = d.querySelector('[data-explain]'); if (ex) ex.innerHTML = explain(q);
            persist();
          });
          d.addEventListener('change', function (e) {
            if (e.target.hasAttribute('data-mode')) { q.mode = e.target.value; persist(); re(); }
            if (e.target.hasAttribute('data-vfile') && e.target.files[0]) {
              var msg = d.querySelector('[data-vmsg]'); d.querySelector('[data-vbox]').hidden = false; msg.textContent = 'Saving the video…';
              A.Video.save(e.target.files[0], function (p) { msg.textContent = 'Saving the video… ' + Math.round(p * 100) + '%'; })
                .then(function (v) { q.video = v; persist(); re(); A.note('Video added'); }, function (er) { msg.textContent = er.message || 'That video couldn’t be saved.'; });
            }
            if (e.target.hasAttribute('data-file') && e.target.files[0]) {
              A.note('Adding the picture…');
              A.saveImage(e.target.files[0]).then(function (id) { q.img = id; persist(); re(); }, function () { A.note('That file isn’t a picture we can use.'); });
            }
          });
          var im = d.querySelector('[data-img]'); if (im) A.image(q.img).then(function (u) { if (u) im.src = u; });
          return d;
        }
        function explain(q) {
          var p = (+q.points || 0) * (q.double ? 2 : 1), x = q.double ? ' (doubled)' : '';
          if (q.mode === 'percent') { var f = function (v) { return Math.round(v * 10) / 10; }; return 'The class gets its share of the <b>' + p + '</b> points' + x + ': 25% correct → <b>' + f(p * 0.25) + '</b>, 80% → <b>' + f(p * 0.8) + '</b>, everyone → <b>' + p + '</b>. Fair for big and small classes.'; }
          if (q.mode === 'each') return 'Every correct student earns <b>' + p + '</b> points' + x + ' for their class' + (q.penalty ? ', and each wrong answer takes off ' + q.penalty : '') + '.';
          if (q.mode === 'all') return 'A class gets <b>' + p + '</b> points' + x + ' only if at least ' + (q.thr || 80) + '% of it answers correctly.';
          return 'No points for this question.';
        }
        function pasteDialog() {
          A.modal('<h3>Paste questions</h3><p class="small muted">Question on its own line, answers below it. Put * before the right answer. Leave a blank line between questions.</p>' +
            '<textarea id="pt" dir="auto" style="min-height:220px" placeholder="כמה ימים נמשך חג החנוכה?&#10;7&#10;*8&#10;9&#10;&#10;Which day is Shabbos?&#10;Friday&#10;*Saturday"></textarea>' +
            '<div class="rowx end" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="pgo">Add questions</button></div>', function (box, close) {
            $('#pgo', box).onclick = function () {
              var blocks = $('#pt', box).value.split(/\n\s*\n/).map(function (b) { return b.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean); }).filter(function (b) { return b.length >= 3; });
              blocks.forEach(function (b) {
                var lang = A.HEB.test(b[0]) ? 'he' : 'en', q = newQuestion(lang), ans = b.slice(1, 5);
                q.text = b[0]; q.n = Math.max(2, ans.length);
                q.choices = [0, 1, 2, 3].map(function (j) { return ans[j] ? ans[j].replace(/^\*\s*/, '') : ''; });
                q.correct = ans.map(function (a, j) { return /^\*/.test(a) ? j : -1; }).filter(function (j) { return j >= 0; });
                if (!q.correct.length) { q.kind = 'survey'; q.mode = 'none'; }
                L().push(q);
              });
              persist(); close(); drawQs(); A.note(blocks.length + ' questions added');
            };
          });
        }
        drawList();
        subs.push(A.on('quizzes', function () { if (A.cur === 'quizzes' && !editing) drawList(); }));
      },
      leave: function () {
        offAll(subs);
        flush(); editing = null; draft = null;
      }
    };
  })();

  /* ================= SETTINGS ================= */
  A.fontDialog = function (kind, current, onPick) {
    A.modal('<div class="spread"><h2 style="margin:0">' + (kind === 'he' ? 'Hebrew font' : 'English font') + '</h2><button class="x" data-close aria-label="Close">✕</button></div><p class="small muted">' + (kind === 'he' ? 'Used for Hebrew questions and answers on the screen, and for names on the cards.' : 'Used for English questions and answers on the screen.') + '</p><div class="fontbox" id="fbox"></div><div class="rowx end" style="margin-top:14px"><button class="btn" data-close>Done</button></div>', function (box) {
      box.classList.add('wide');
      Fonts.picker($('#fbox', box), kind, current, onPick);
    });
  };
  (function () {
    var subs = [], t = null, s = null, dirty = false;
    function persist() { dirty = true; clearTimeout(t); t = setTimeout(function () { dirty = false; A.save('config/settings', A.clone(s)); }, 600); }
    A.views.settings = {
      render: function (el) {
        s = A.settings();
        function num(k, label, help) { return '<div><label for="s_' + k + '">' + label + '</label><input id="s_' + k + '" data-k="' + k + '" type="number" min="0" value="' + (+s[k] || 0) + '">' + (help ? '<div class="small muted">' + help + '</div>' : '') + '</div>'; }
        function fontRow(kind) {
          var n = kind === 'he' ? s.fontHe : s.fontEn, sample = kind === 'he' ? 'כמה ימים נמשך חג החנוכה?' : 'How many days is Chanukah?';
          Fonts.load(n);
          return '<div class="fontrow"><span class="sample" dir="' + (kind === 'he' ? 'rtl' : 'ltr') + '" style="font-family:' + esc(Fonts.stack(n)) + '">' + sample + '</span><span class="small muted"><b>' + esc(n) + '</b></span><button class="btn sm ghost" data-font="' + kind + '">Change</button></div>';
        }
        var P = Theme.P, mode = Theme.getMode(), cur = s.palette || 'royal', cust = s.custom || { b1: '#4338CA', b2: '#2563EB', acc: '#FFC233' };
        el.innerHTML = '<h1>Settings</h1>' +
          '<div class="two"><div class="stack">' +
          '<div class="panel"><div class="eyebrow">Look</div><h3>Colour theme</h3><p class="small muted">The whole school sees the same theme, on every phone and screen.</p><div class="palettes" id="pals">' +
          Object.keys(P).map(function (k) { var p = P[k]; return '<button class="pal' + (cur === k ? ' on' : '') + '" data-p="' + k + '"><div class="sw" style="background:linear-gradient(135deg,' + p.b1 + ',' + p.b2 + ')"><i style="background:' + p.acc + '"></i></div><b>' + p.name + '</b></button>'; }).join('') +
          '<button class="pal' + (cur === 'custom' ? ' on' : '') + '" data-p="custom"><div class="sw" style="background:linear-gradient(135deg,' + cust.b1 + ',' + cust.b2 + ')"><i style="background:' + cust.acc + '"></i></div><b>Your own</b></button></div>' +
          '<div class="rowx" id="custom" style="margin-top:12px"' + (cur === 'custom' ? '' : ' hidden') + '><label class="rowx" style="margin:0">Colour 1 <input type="color" id="c_b1" value="' + cust.b1 + '"></label><label class="rowx" style="margin:0">Colour 2 <input type="color" id="c_b2" value="' + cust.b2 + '"></label><label class="rowx" style="margin:0">Highlight <input type="color" id="c_acc" value="' + cust.acc + '"></label></div>' +
          '<div class="spread" style="margin-top:16px"><div><b>Light or dark</b><div class="small muted">Just for this device. The projector screen is always dark.</div></div><div class="seg" id="mode">' + [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match device']].map(function (m) { return '<button data-m="' + m[0] + '"' + (mode === m[0] ? ' class="on"' : '') + '>' + m[1] + '</button>'; }).join('') + '</div></div>' +
          '<div class="spread" style="margin-top:12px"><div><b>Sound effects</b><div class="small muted">On the projector screen. Just for this device.</div></div><div class="seg" id="snd"><button data-v="1"' + (Snd.on ? ' class="on"' : '') + '>On</button><button data-v="0"' + (!Snd.on ? ' class="on"' : '') + '>Off</button></div></div></div>' +
          '<div class="panel"><div class="eyebrow">Fonts</div><h3>Quiz fonts</h3><p class="small muted">The school’s default. Each quiz can pick its own too.</p><div class="stack">' + fontRow('he') + fontRow('en') + '</div></div>' +
          '<div class="panel"><div class="eyebrow">Points</div><h3>Automatic bonuses</h3><p class="small muted">Set any to 0 to turn it off.</p><div class="f2">' +
          num('streakN', 'Streak: correct in a row', 'How many right answers in a row count as a streak.') +
          num('streakPts', 'Streak bonus (per student)', 'Goes to the student’s class each time they hit a streak.') +
          num('achdusPts', 'Achdus bonus', 'The whole class got it right.') +
          num('allAnsweredPts', 'Everyone answered', 'Every student in the class held up a card.') +
          num('roundWinPts', 'Top class of the round', 'Highest % correct this question.') +
          '</div></div>' +
          '</div><div class="stack">' +
          A.musicPanel() +
          '<div class="panel"><div class="eyebrow">School</div><h3>Name</h3><label for="s_school">School name (printed on the cards)</label><input id="s_school" data-t="school" dir="auto" value="' + esc(s.school) + '"></div>' +
          '<div class="panel"><div class="eyebrow">Points</div><h3>Behaviour buttons</h3><p class="small muted">Quick buttons for giving or taking points during the game.</p><div class="list" id="beh"></div><button class="btn sm ghost" id="addBeh" style="margin-top:10px">Add a button</button></div>' +
          '<div class="panel"><div class="eyebrow">Questions</div><h3>New questions start with</h3><div class="f2">' + num('defPoints', 'Points', 'With “Class % correct”, the class gets its share: 10 points and 25% correct → 2.5.') +
          '<div><label for="s_mode">Marking</label><select id="s_mode">' + A.MODES.map(function (m) { return '<option value="' + m[0] + '"' + (s.defMode === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></div></div></div>' +
          '<div class="panel"><div class="eyebrow">Game</div><h3>Scanning & screen</h3>' +
          '<label class="rowx" style="color:var(--ink)"><input type="checkbox" id="s_lock" style="width:auto;min-height:0"' + (s.lockFirst ? ' checked' : '') + '> Lock each answer once it’s scanned</label>' +
          '<label class="rowx" style="color:var(--ink);margin-top:8px"><input type="checkbox" id="s_names" style="width:auto;min-height:0"' + (s.anon2 === true ? ' checked' : '') + '> Keep the projector anonymous — don’t show which students were scanned (you still see every answer on the Play page)</label>' +
          '<label class="rowx" style="color:var(--ink);margin-top:8px"><input type="checkbox" id="s_top" style="width:auto;min-height:0"' + (s.showTop ? ' checked' : '') + '> Show the top 5 students at the end of a game</label></div>' +
          (A.cloud ? '<div class="panel"><div class="eyebrow">Account</div><h3>' + (A.siteAdmin ? '🛡️ Site admin' : A.principal ? 'Principal account' : 'Your account') + '</h3><p class="small muted">' + (A.siteAdmin ? 'You opened this school as the site admin' + (A.school && A.school.ownerEmail ? ' — its principal is <b>' + esc(A.school.ownerEmail) + '</b>' : '') : 'Signed in as <b>' + esc(A.email) + '</b>' + (A.principal ? '' : ' — full access, given by the principal')) + '.</p><div class="rowx"><button class="btn sm ghost" id="signout">Sign out</button></div></div>' +
            '<div class="panel" id="admins"></div>' : '') +
          '</div></div>';
        function drawBeh() {
          var b = $('#beh', el); b.innerHTML = '';
          s.behaviors.forEach(function (x, i) {
            var r = document.createElement('div'); r.className = 'item';
            r.innerHTML = '<input class="grow" dir="auto" value="' + esc(x.label) + '" aria-label="Label"><input type="number" style="width:90px" value="' + x.pts + '" aria-label="Points"><button class="x" aria-label="Remove">✕</button>';
            var ins = r.querySelectorAll('input');
            ins[0].oninput = function (e) { x.label = e.target.value; persist(); };
            ins[1].oninput = function (e) { x.pts = parseInt(e.target.value, 10) || 0; persist(); };
            r.querySelector('.x').onclick = function () { s.behaviors.splice(i, 1); persist(); drawBeh(); };
            b.appendChild(r);
          });
        }
        drawBeh();
        $('#addBeh', el).onclick = function () { s.behaviors.push({ label: 'New', pts: 5 }); persist(); drawBeh(); };
        $('#pals', el).onclick = function (e) {
          var b = e.target.closest('[data-p]'); if (!b) return;
          s.palette = b.dataset.p; if (s.palette === 'custom') s.custom = cust;
          $$('.pal', el).forEach(function (x) { x.classList.toggle('on', x === b); });
          $('#custom', el).hidden = s.palette !== 'custom';
          Theme.apply(s); persist();
        };
        ['b1', 'b2', 'acc'].forEach(function (k) { $('#c_' + k, el).oninput = function (e) { cust[k] = e.target.value; s.custom = cust; s.palette = 'custom'; Theme.apply(s); persist(); }; });
        $('#mode', el).onclick = function (e) { var b = e.target.closest('[data-m]'); if (!b) return; Theme.setMode(b.dataset.m); $$('#mode button', el).forEach(function (x) { x.classList.toggle('on', x === b); }); };
        $('#snd', el).onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; Snd.set(b.dataset.v === '1'); $$('#snd button', el).forEach(function (x) { x.classList.toggle('on', x === b); }); if (Snd.on) setTimeout(function () { Snd.play('reveal'); }, 50); };
        el.addEventListener('click', function (e) {
          var b = e.target.closest('[data-font]'); if (!b) return;
          var kind = b.dataset.font;
          A.fontDialog(kind, kind === 'he' ? s.fontHe : s.fontEn, function (n) {
            if (kind === 'he') s.fontHe = n; else s.fontEn = n;
            persist();
            var row = el.querySelector('[data-font="' + kind + '"]').closest('.fontrow'); row.outerHTML = fontRow(kind);
          });
        });
        el.addEventListener('input', function (e) {
          var k = e.target.dataset.k, tk = e.target.dataset.t;
          if (k) { s[k] = Math.max(0, parseInt(e.target.value, 10) || 0); persist(); }
          if (tk) { s[tk] = e.target.value; persist(); }
        });
        $('#s_mode', el).onchange = function (e) { s.defMode = e.target.value; persist(); };
        $('#s_lock', el).onchange = function (e) { s.lockFirst = e.target.checked; persist(); };
        $('#s_names', el).onchange = function (e) { s.anon2 = e.target.checked; persist(); };
        $('#s_top', el).onchange = function (e) { s.showTop = e.target.checked; persist(); };
        $('#musicBtn', el).onclick = function () { A.musicDialog(); };
        A.bindMusicStyles(el);
        if ($('#signout', el)) $('#signout', el).onclick = function () { A.confirm('Sign out on this device?', 'Sign out', A.signOut); };
        if ($('#admins', el)) drawAdmins($('#admins', el));
      },
      leave: function () { offAll(subs); clearTimeout(t); if (dirty) { dirty = false; A.save('config/settings', A.clone(s)); } }
    };
  })();
})();
