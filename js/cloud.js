/* Website mode: Firebase for data and sign-in.
   Used only when the page is NOT inside Claude and js/config.js holds a Firebase config.
   Each school is its own space: schools/{schoolId}/... ; the principal who created it is its owner.
   Teachers open a scanner link (?s=schoolId) and are signed in anonymously — no account needed. */
(function () {
  'use strict';
  var V = '11.10.0', BASE = 'https://www.gstatic.com/firebasejs/' + V + '/';
  var Cloud = window.Cloud = { user: null };

  /* settings come from js/config.js: either window.FIREBASE_CONFIG, or Firebase's own snippet
     ("const firebaseConfig = {...};") pasted over the whole file */
  function cfg() {
    var c = window.FIREBASE_CONFIG;
    try { if (!c && typeof firebaseConfig !== 'undefined') c = firebaseConfig; } catch (e) { }
    return c && /^AIza[0-9A-Za-z_-]{30,}$/.test(String(c.apiKey || '')) && c.projectId ? c : null;
  }
  Cloud.config = cfg;
  Cloud.available = function () { return !!cfg() && !(window.claude && window.claude.use); };

  Cloud.init = async function () {
    var mods = await Promise.all([import(BASE + 'firebase-app.js'), import(BASE + 'firebase-auth.js'), import(BASE + 'firebase-firestore.js')]);
    var appM = mods[0], authM = mods[1], fsM = mods[2];
    var app = appM.initializeApp(cfg());
    Cloud.M = { auth: authM, fs: fsM };
    Cloud.fs = fsM.initializeFirestore(app, { ignoreUndefinedProperties: true });
    Cloud.auth = authM.getAuth(app);
    try { var rr = await authM.getRedirectResult(Cloud.auth); if (rr && rr.user) Cloud.user = rr.user; } catch (e) { console.warn(e); }
    Cloud.user = await new Promise(function (res) { var un = authM.onAuthStateChanged(Cloud.auth, function (u) { un(); res(u); }); });
    return Cloud;
  };
  Cloud.isGoogle = function () { return !!(Cloud.user && !Cloud.user.isAnonymous); };

  /* the site admin: one account, signed in with the admin password (Firebase email + password),
     that can open every school. The database rules trust it through siteadmin/config. */
  var ADMIN_EMAIL = 'site-admin@ufaratzta.app';
  Cloud.ADMIN_EMAIL = ADMIN_EMAIL;
  Cloud.isSiteAdmin = function () { return !!(Cloud.user && !Cloud.user.isAnonymous && String(Cloud.user.email || '').toLowerCase() === ADMIN_EMAIL); };
  Cloud.adminSignIn = async function (pw) { var r = await Cloud.M.auth.signInWithEmailAndPassword(Cloud.auth, ADMIN_EMAIL, pw); Cloud.user = r.user; return r.user; };
  Cloud.adminCreate = async function (pw) {
    var r = await Cloud.M.auth.createUserWithEmailAndPassword(Cloud.auth, ADMIN_EMAIL, pw); Cloud.user = r.user;
    var F = Cloud.M.fs; await F.setDoc(F.doc(Cloud.fs, 'siteadmin', 'config'), { uid: r.user.uid, at: Date.now() });
    return r.user;
  };
  // a school by someone's email: the principal's, or someone the principal gave full access
  Cloud.schoolByEmail = async function (em) {
    em = String(em || '').trim().toLowerCase(); if (!em) return null;
    var F = Cloud.M.fs, s = await F.getDocs(F.query(F.collection(Cloud.fs, 'schools'), F.where('ownerEmail', '==', em), F.limit(1)));
    if (!s.empty) return Object.assign({ id: s.docs[0].id }, s.docs[0].data());
    var a = await F.getDoc(F.doc(Cloud.fs, 'adminOf', em));
    return a.exists() && a.data().sid ? Cloud.getSchool(a.data().sid) : null;
  };
  Cloud.allSchools = async function () {
    var F = Cloud.M.fs, s = await F.getDocs(F.collection(Cloud.fs, 'schools'));
    return s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
  };
  // remember the principal's email on the school, so the site admin can find it
  Cloud.noteOwnerEmail = function (school) {
    var em = Cloud.email(); if (!em || school.ownerEmail === em || school.owner !== Cloud.user.uid) return;
    var F = Cloud.M.fs; F.setDoc(F.doc(Cloud.fs, 'schools', school.id), { ownerEmail: em }, { merge: true }).catch(function () { });
  };

  Cloud.signInGoogle = async function () {
    var A = Cloud.M.auth, p = new A.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try { var r = await A.signInWithPopup(Cloud.auth, p); Cloud.user = r.user; return r.user; }
    catch (e) {
      var c = e && e.code;
      if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment' || c === 'auth/cancelled-popup-request') { await A.signInWithRedirect(Cloud.auth, p); return null; }
      throw e;
    }
  };
  Cloud.signInAnon = async function () { var r = await Cloud.M.auth.signInAnonymously(Cloud.auth); Cloud.user = r.user; return r.user; };
  Cloud.signOut = function () { return Cloud.M.auth.signOut(Cloud.auth); };

  Cloud.getSchool = async function (sid) {
    var F = Cloud.M.fs, s = await F.getDoc(F.doc(Cloud.fs, 'schools', sid));
    return s.exists() ? Object.assign({ id: sid }, s.data()) : null;
  };
  Cloud.mySchool = async function () {
    var F = Cloud.M.fs, q = F.query(F.collection(Cloud.fs, 'schools'), F.where('owner', '==', Cloud.user.uid), F.limit(1));
    var s = await F.getDocs(q);
    return s.empty ? null : Object.assign({ id: s.docs[0].id }, s.docs[0].data());
  };
  // someone the principal gave full access: find their school by their sign-in email
  Cloud.email = function () { return String((Cloud.user && Cloud.user.email) || '').toLowerCase(); };
  Cloud.adminSchool = async function () {
    var em = Cloud.email(); if (!em) return null;
    try { var F = Cloud.M.fs, s = await F.getDoc(F.doc(Cloud.fs, 'adminOf', em)); return s.exists() && s.data().sid ? await Cloud.getSchool(s.data().sid) : null; }
    catch (e) { return null; }
  };
  // the principal only: the list of emails with full access, and the index that lets them find the school
  Cloud.setAdmins = async function (sid, list, added, removed) {
    var F = Cloud.M.fs;
    // the index first: if the database doesn't allow it yet, nothing changes
    await Promise.all(added.map(function (e) { return F.setDoc(F.doc(Cloud.fs, 'adminOf', e), { sid: sid, by: Cloud.user.uid, at: Date.now() }); }));
    await F.setDoc(F.doc(Cloud.fs, 'schools', sid), { admins: list, ownerEmail: Cloud.email() }, { merge: true });
    await Promise.all(removed.map(function (e) { return F.deleteDoc(F.doc(Cloud.fs, 'adminOf', e)).catch(function () { }); }));
  };
  Cloud.createSchool = async function (name) {
    var F = Cloud.M.fs, id = Store.uid();
    var data = { owner: Cloud.user.uid, ownerEmail: Cloud.email(), name: name, created: Date.now() };
    await F.setDoc(F.doc(Cloud.fs, 'schools', id), data);
    return Object.assign({ id: id }, data);
  };

  /* the same small interface the app uses everywhere, scoped to one school */
  Cloud.db = function (sid) {   // sid null: the shared top level (the music bank)
    var F = Cloud.M.fs, fs = Cloud.fs, pre = sid == null ? '' : 'schools/' + sid + '/';
    function snapDoc(s) { return { id: s.id, exists: s.exists(), data: function () { return s.data(); }, metadata: s.metadata }; }
    function snapQ(q) { var docs = q.docs.map(snapDoc); return { docs: docs, size: docs.length, empty: !docs.length, metadata: q.metadata, docChanges: function () { return q.docChanges(); } }; }
    function docRef(path) {
      var r = F.doc(fs, pre + path);
      return {
        id: r.id, path: path,
        get: function () { return F.getDoc(r).then(snapDoc); },
        set: function (d) { return F.setDoc(r, d); },
        update: function (d) { return F.setDoc(r, d, { merge: true }); },   // deep-merges nested maps, like the Claude store
        delete: function () { return F.deleteDoc(r); },
        onSnapshot: function (n, e) { return F.onSnapshot(r, function (s) { n(snapDoc(s)); }, e); }
      };
    }
    function query(col, cons) {
      var cref = F.collection(fs, pre + col), qq = cons.length ? F.query.apply(null, [cref].concat(cons)) : cref;
      return {
        where: function (f, o, v) { return query(col, cons.concat([F.where(f, o, v)])); },
        get: function () { return F.getDocs(qq).then(snapQ); },
        onSnapshot: function (n, e) { return F.onSnapshot(qq, function (s) { n(snapQ(s)); }, e); },
        doc: function (id) { return docRef(col + '/' + (id || Store.uid())); },
        add: function (d) { var r = docRef(col + '/' + Store.uid()); return r.set(d).then(function () { return r; }); }
      };
    }
    return { doc: docRef, collection: function (c) { return query(c, []); }, cloud: true };
  };
})();
