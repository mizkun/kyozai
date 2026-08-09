/* ============================================================
   研修セット(プリセット)のGUID解決と同期
   - 実体はローカル(localStorage deckPresets)と Firestore decks/{guid} の二重持ち
   - 解決順: ローカル即答 → 無ければFirestore(要ログイン。member以上がread可)
   - 書き込み(save/rename/remove)は owner/trainer のみrulesが通す。失敗は握りつぶす
     (ローカルが常に正で、Firestoreは共有用の写し)
   前提: auth-gate.js が window.AUTH_USER / 'authready' を提供
   ============================================================ */
(function () {
  'use strict';
  function locals() {
    try { var a = JSON.parse(localStorage.getItem('deckPresets')); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function local(id) {
    var hit = null;
    locals().forEach(function (p) { if (!hit && p.id === id) hit = p; });
    return hit;
  }
  function fbReady() {
    return !!(window.firebase && firebase.apps && firebase.apps.length && firebase.firestore && window.AUTH_USER);
  }
  // 本物のログイン確定を待つ。auth-gateはロールキャッシュで先に authready(user=null) を
  // 発火し、Firebase認証の確定後にもう一度 user 付きで発火する — 2発目まで待つのが正
  function whenUser() {
    if (window.AUTH_USER) return Promise.resolve(window.AUTH_USER);
    return new Promise(function (res) {
      var settled = false;
      var done = function (u) { if (!settled) { settled = true; res(u || null); } };
      var t = setTimeout(function () { done(window.AUTH_USER); }, 8000);
      document.addEventListener('authready', function h(ev) {
        var u = ev.detail && ev.detail.user;
        if (u) { clearTimeout(t); document.removeEventListener('authready', h); done(u); }
      });
    });
  }
  function col() { return firebase.firestore().collection('decks'); }

  function fetchDeck(id) {
    var p = local(id);
    if (p) return Promise.resolve(p);
    // file://検収やSDK未読込では即null(ローカルのみで動く)
    if (!(window.firebase && firebase.apps && firebase.apps.length && firebase.firestore)) return Promise.resolve(null);
    return whenUser().then(function (u) {
      if (!u) return null;
      return col().doc(id).get().then(function (d) {
        if (!d.exists) return null;
        var v = d.data() || {};
        return { id: id, name: v.name || '', spec: v.spec || '', ac: v.ac || '', ac2: v.ac2 || '' };
      }).catch(function () { return null; });
    });
  }
  function save(p) {
    if (!fbReady()) return;
    col().doc(p.id).set({
      name: p.name || '', spec: p.spec || '', ac: p.ac || '', ac2: p.ac2 || '',
      by: window.AUTH_USER.uid,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }).catch(function () {});
  }
  function rename(id, name) {
    if (!fbReady()) return;
    col().doc(id).set({
      name: name, updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }).catch(function () {});
  }
  function remove(id) {
    if (!fbReady()) return;
    col().doc(id).delete().catch(function () {});
  }
  // Firestore上の全プリセット(共有の写し)。管理ページの一覧の自己修復に使う
  function listRemote() {
    if (!(window.firebase && firebase.apps && firebase.apps.length && firebase.firestore)) return Promise.resolve([]);
    return whenUser().then(function (u) {
      if (!u) return [];
      return col().get().then(function (snap) {
        var out = [];
        snap.forEach(function (d) {
          var v = d.data() || {};
          out.push({ id: d.id, name: v.name || '', spec: v.spec || '', ac: v.ac || '', ac2: v.ac2 || '' });
        });
        return out;
      }).catch(function () { return []; });
    });
  }

  window.DECKSTORE = { local: local, fetchDeck: fetchDeck, save: save, rename: rename, remove: remove, listRemote: listRemote };
})();
