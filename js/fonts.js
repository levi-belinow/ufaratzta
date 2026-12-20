/* Font catalogue (all Google Fonts, checked for Hebrew support) and loader.
   w: weights to request ('' = the font has one weight). */
(function () {
  'use strict';
  var HE = [
    { g: 'Sefer & yeshivish', list: [
      { n: 'Frank Ruhl Libre', w: '400;700' }, { n: 'David Libre', w: '400;700' }, { n: 'Noto Serif Hebrew', w: '400;700' },
      { n: 'Noto Rashi Hebrew', w: '400;700', note: 'Rashi script' }, { n: 'Suez One', w: '' }, { n: 'Tinos', w: '400;700' },
      { n: 'Bellefair', w: '' }, { n: 'Cardo', w: '400;700' }] },
    { g: 'Kid-friendly & round', list: [
      { n: 'Fredoka', w: '400;700' }, { n: 'Varela Round', w: '' }, { n: 'M PLUS Rounded 1c', w: '400;700' },
      { n: 'Secular One', w: '' }, { n: 'Rubik Bubbles', w: '' }, { n: 'Karantina', w: '400;700' }] },
    { g: 'Modern & mainstream', list: [
      { n: 'Heebo', w: '400;700' }, { n: 'Assistant', w: '400;700' }, { n: 'Rubik', w: '400;700' }, { n: 'Alef', w: '400;700' },
      { n: 'Noto Sans Hebrew', w: '400;700' }, { n: 'Open Sans', w: '400;700' }, { n: 'IBM Plex Sans Hebrew', w: '400;700' },
      { n: 'Miriam Libre', w: '400;700' }, { n: 'Arimo', w: '400;700' }, { n: 'Lunasima', w: '400;700' }] },
    { g: 'Handwriting', list: [
      { n: 'Gveret Levin', w: '' }, { n: 'Playpen Sans Hebrew', w: '400;700' }, { n: 'Amatic SC', w: '400;700' }, { n: 'Solitreo', w: '', note: 'Solitreo cursive' }] }
  ];
  var EN = [
    { g: 'Round & friendly', list: [
      { n: 'Nunito', w: '400;700' }, { n: 'Fredoka', w: '400;700' }, { n: 'Baloo 2', w: '400;700' }, { n: 'Quicksand', w: '400;700' },
      { n: 'Varela Round', w: '' }, { n: 'Comfortaa', w: '400;700' }, { n: 'M PLUS Rounded 1c', w: '400;700' }, { n: 'Sniglet', w: '' }] },
    { g: 'Clean & modern', list: [
      { n: 'Inter', w: '400;700' }, { n: 'Poppins', w: '400;700' }, { n: 'Montserrat', w: '400;700' }, { n: 'Lexend', w: '400;700' },
      { n: 'Rubik', w: '400;700' }, { n: 'Open Sans', w: '400;700' }, { n: 'Lato', w: '400;700' }, { n: 'Atkinson Hyperlegible Next', w: '400;700' }] },
    { g: 'Classic', list: [
      { n: 'Merriweather', w: '400;700' }, { n: 'Roboto Slab', w: '400;700' }, { n: 'Lora', w: '400;700' }, { n: 'Tinos', w: '400;700' }] },
    { g: 'Bold & fun', list: [
      { n: 'Lilita One', w: '' }, { n: 'Righteous', w: '' }, { n: 'Bungee', w: '' }, { n: 'Luckiest Guy', w: '' }, { n: 'Titan One', w: '' }] },
    { g: 'Easy reading', list: [
      { n: 'Andika', w: '400;700' }, { n: 'ABeeZee', w: '' }, { n: 'Comic Neue', w: '400;700' }, { n: 'Mooli', w: '' }] }
  ];
  var ALL = {};
  HE.concat(EN).forEach(function (g) { g.list.forEach(function (f) { ALL[f.n] = f; }); });
  var loaded = {};

  function load(name) {
    var f = ALL[name]; if (!f || loaded[name]) return;
    loaded[name] = true;
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + (f.w ? ':wght@' + f.w : '') + '&display=swap';
    document.head.appendChild(l);
  }
  function stack(name, other, generic) {
    var a = []; if (name) a.push('"' + name + '"'); if (other && other !== name) a.push('"' + other + '"');
    return a.concat(['"Rubik"', generic || 'sans-serif']).join(', ');
  }
  // font-family for a piece of text in a quiz: Hebrew text leads with the Hebrew font, English with the English one
  function forText(lang, fonts) {
    fonts = fonts || {};
    var he = fonts.he || 'Frank Ruhl Libre', en = fonts.en || 'Nunito';
    load(he); load(en);
    return lang === 'en' ? stack(en, he) : stack(he, en);
  }
  function ready(name) {
    if (!document.fonts || !name) return Promise.resolve();
    load(name);
    return Promise.race([document.fonts.load('700 40px "' + name + '"', 'אבג abc'), new Promise(function (r) { setTimeout(r, 2500); })]).catch(function () { });
  }

  /* picker: a grid of samples by group; calls onPick(name) */
  function picker(box, kind, current, onPick) {
    var groups = kind === 'he' ? HE : EN, sample = kind === 'he' ? 'כמה ימים נמשך חג החנוכה?' : 'How many days is Chanukah?';
    box.innerHTML = groups.map(function (g) {
      return '<div class="fgroup"><div class="fgname">' + g.g + '</div><div class="fgrid">' + g.list.map(function (f) {
        return '<button type="button" class="fopt' + (f.n === current ? ' on' : '') + '" data-f="' + f.n + '"><span class="fs" dir="' + (kind === 'he' ? 'rtl' : 'ltr') + '" style="font-family:' + stack(f.n).replace(/"/g, '&quot;') + '">' + sample + '</span><span class="fn">' + f.n + (f.note ? ' · ' + f.note : '') + '</span></button>';
      }).join('') + '</div></div>';
    }).join('');
    groups.forEach(function (g) { g.list.forEach(function (f) { load(f.n); }); });
    box.onclick = function (e) {
      var b = e.target.closest('[data-f]'); if (!b) return;
      box.querySelectorAll('.fopt').forEach(function (x) { x.classList.toggle('on', x === b); });
      onPick(b.dataset.f);
    };
  }

  window.Fonts = { HE: HE, EN: EN, load: load, stack: stack, forText: forText, ready: ready, picker: picker, known: function (n) { return !!ALL[n]; } };
})();
