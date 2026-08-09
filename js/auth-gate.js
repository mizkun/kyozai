/* ============================================================
   アクセス制限ゲート v2(Google OAuth / Firebase Auth + Firestoreロール)
   ロール(users/{uid}.role):
     owner   = 管理者(管理ページ・学習面の全機能)
     trainer = 研修者(管理ページ・学習面)
     member  = 購読者(学習面のみ)
     pending = 承認待ち(初回ログインで自動作成。オーナーがroleを付与するまで閲覧不可)
   ページ側で window.AUTH_REQUIRE = 'owner' | 'member' を宣言する(既定 owner)。
   判定の純関数は js/auth-decide.js(先に読み込むこと)。テスト: tests/auth-decide.test.js
   前提スクリプト: firebase-app-compat / firebase-auth-compat / firebase-firestore-compat / auth-decide
   注意: クライアントサイドのゲートなので、UIは守れるが
        静的ファイルへのURL直アクセスまでは防げない。
        本格保護(課金開始時)は Storage+Rules / 署名付きURL 方式へ。
   ============================================================ */
(function () {
  'use strict';

  // 許可確定をページへ通知(進捗同期などが 'authready' を待つ)
  function announce(user, role) {
    window.AUTH_USER = user;
    window.AUTH_ROLE = role;
    var fire = function () {
      try { document.dispatchEvent(new CustomEvent('authready', { detail: { user: user, role: role } })); } catch (e) {}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fire);
    else fire();
  }

  // ローカルファイル(検収スクショ・開発プレビュー)はゲート対象外。ホスティング配信時のみ有効
  if (location.protocol === 'file:') { announce(null, 'owner'); return; }

  // 設定は site.config.js が正。読み込みに失敗した場合は認可情報が無いので
  // フェイルクローズ(ログイン画面のまま先へ進ませない)
  var CFG = (window.SITE && window.SITE.auth) || {};
  var NAME = (window.SITE && window.SITE.name) || '';
  var COPYRIGHT = (window.SITE && window.SITE.copyright) || '';
  var LP = (window.SITE && window.SITE.landing) || {};
  var CFG_CONTENT = (window.SITE && window.SITE.content) || {};
  var CONTENT_ROOT = CFG_CONTENT.root || 'data';
  var AUDIO_ROOT = CFG_CONTENT.audioRoot || 'out/audio';
  // ロックアウト防止のブートストラップ。ロールの正は Firestore users/{uid}.role
  var OWNERS = CFG.owners || [];
  var REQUIRE = window.AUTH_REQUIRE || 'owner';
  var CFG_BRAND = (window.SITE && window.SITE.brand) || {};
  var BRAND = CFG_BRAND.accent || '#047857';
  var AMBER = CFG_BRAND.amber || '#B45309';
  var ROLE_CACHE_KEY = 'aitbAuthRoleV1';
  var ROLE_CACHE_TTL = 6 * 60 * 60 * 1000;

  function readRoleCache() {
    try {
      var c = JSON.parse(localStorage.getItem(ROLE_CACHE_KEY) || 'null');
      if (!c || !c.role || Date.now() - (c.ts || 0) > ROLE_CACHE_TTL) return null;
      return c;
    } catch (e) { return null; }
  }
  function writeRoleCache(user, role) {
    if (REQUIRE !== 'member' || !user || !role || role === 'pending') return;
    try {
      localStorage.setItem(ROLE_CACHE_KEY, JSON.stringify({
        role: role,
        email: (user.email || '').toLowerCase(),
        ts: Date.now(),
      }));
    } catch (e) {}
  }
  function clearRoleCache() {
    try { localStorage.removeItem(ROLE_CACHE_KEY); } catch (e) {}
  }

  // バックエンドなしモード: ログインを要求せず、全機能をローカルで使わせる。
  // 進捗もプリセットも localStorage に残る(learner.js / deck-store.js が
  // Firestore不在で素通りする作り)。社内ネットワーク限定の設置や試用向け
  if (CFG.provider === 'none') { announce(null, 'owner'); return; }

  var cachedRole = REQUIRE === 'member' ? readRoleCache() : null;
  var fastAllowed = cachedRole && window.AUTH_DECIDE(REQUIRE, cachedRole.role) === 'allow';
  if (fastAllowed) announce(null, cachedRole.role);
  else document.documentElement.style.visibility = 'hidden';

  var auth, authSettled = false, loginFallbackTimer = null;

  /* Firebase SDK を必要なときだけ読み込む(provider:'none' では1バイトも取りに行かない)。
     async=false で挿入順の実行を保証する */
  function loadSdk() {
    var ver = CFG.sdkVersion || '10.14.1';
    var base = 'https://www.gstatic.com/firebasejs/' + ver + '/';
    var libs = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js'];
    if (window.firebase && window.firebase.auth) return Promise.resolve(); // HTMLが先に読んでいた場合
    return Promise.all(libs.map(function (f) {
      return new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = base + f;
        s.async = false;
        s.onload = res;
        s.onerror = function () { rej(new Error('SDK load failed: ' + f)); };
        document.head.appendChild(s);
      });
    }));
  }

  function startAuth() {
    firebase.initializeApp(CFG.firebase || {});
    auth = firebase.auth();
    loginFallbackTimer = fastAllowed ? null : setTimeout(function () {
      if (!authSettled) loginScreen();
    }, 1400);
    watchAuth();
  }

  function gateScreen(html, full) {
    var el = document.getElementById('auth-gate');
    if (!el) {
      el = document.createElement('div');
      el.id = 'auth-gate';
      el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#F7F7F5;display:flex;align-items:center;justify-content:center;font-family:"M PLUS Rounded 1c","BIZ UDPGothic",sans-serif;visibility:visible;color:#1C1C21';
      document.documentElement.appendChild(el);
    }
    el.innerHTML = full ? html : '<div style="text-align:center;max-width:420px;padding:32px">' + html + '</div>';
    document.documentElement.style.visibility = 'visible';
    if (document.body) document.body.style.visibility = 'hidden';
    el.style.visibility = 'visible';
  }

  // ---- 保護配信セッション(コンテンツ保護ゲートウェイ稼働時のみ意味を持つ) ----
  // ログイン確定後に /api/session へIDトークンを渡し、__sessionクッキー(HttpOnly)を発行してもらう。
  // fresh=true = このページのコンテンツ読込はクッキー無しで走った(401だった)可能性が高い
  // → 一度だけリロードして取り直す。ゲートウェイ未稼働の本番では404になり、静かに何も起きない
  function mintContentSession(user) {
    if (!user || !user.getIdToken) return;
    user.getIdToken().then(function (t) {
      return fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: t }),
      });
    }).then(function (res) {
      if (!res || !res.ok) return null;
      return res.json();
    }).then(function (body) {
      if (!body || !body.fresh) return;
      if (sessionStorage.getItem('aitbSessReload')) return; // リロードループ防止
      try { sessionStorage.setItem('aitbSessReload', '1'); } catch (e) {}
      location.reload();
    }).catch(function () {});
  }

  function allow(user, role) {
    var el = document.getElementById('auth-gate');
    if (el) el.remove();
    if (document.body) document.body.style.visibility = '';
    document.documentElement.style.visibility = '';
    writeRoleCache(user, role);
    mintContentSession(user);
    announce(user, role);
  }

  function logoutButton(label) {
    return '<button id="auth-logout" style="font-size:15px;padding:12px 28px;border-radius:10px;border:1px solid #d8dae0;background:#fff;cursor:pointer">' + (label || 'ログアウトして選び直す') + '</button>';
  }
  // 保護配信のクッキーも破棄する(ゲートウェイ未稼働なら404で無害)
  function dropContentSession() {
    try { fetch('/api/logout', { method: 'POST' }).catch(function () {}); } catch (e) {}
    try { sessionStorage.removeItem('aitbSessReload'); } catch (e) {}
  }
  function bindLogout() {
    var b = document.getElementById('auth-logout');
    if (b) b.onclick = function () { clearRoleCache(); dropContentSession(); auth.signOut().then(function () { loginScreen(); }); };
  }

  function loginScreen(msg) {
    gateScreen(
      '<style>' +
        '#auth-gate{overflow:auto;align-items:stretch!important;justify-content:center!important;--accent:' + BRAND + ';--accent2:' + AMBER + '}' +
        '.auth-lp{width:100%;min-height:100%;display:flex;flex-direction:column;padding:22px 28px 46px;background:#F5F7F3;color:#1C1C21}' +
        '.auth-nav{width:min(1060px,100%);margin:0 auto 6px;display:flex;align-items:center;justify-content:space-between;gap:16px}' +
        '.auth-brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:15px}' +
        '.auth-mark{width:30px;height:30px;border-radius:9px;background:#047857;color:#fff;display:grid;place-items:center;box-shadow:0 10px 22px -14px rgba(4,90,66,.6)}' +
        '.auth-mark svg{width:14px;height:14px;fill:currentColor}' +
        '.auth-login-mini{border:1px solid #dedbd3;background:rgba(255,255,255,.8);border-radius:999px;padding:9px 16px;font-weight:800;color:#1C1C21;cursor:pointer;font-family:inherit;font-size:13px}' +
        '.auth-hero{width:min(720px,100%);margin:0 auto;display:flex;flex-direction:column;align-items:center;text-align:center;padding:58px 0 52px}' +
        '.auth-kicker{font-size:11.5px;font-weight:800;color:#8A5B27;letter-spacing:.18em;margin-bottom:20px}' +
        '.auth-copy h1{font-size:clamp(34px,4.6vw,50px);line-height:1.42;letter-spacing:.01em;margin:0 0 20px;font-weight:700}' +
        '.auth-sub{font-size:15.5px;line-height:2.05;color:#55555E;font-weight:500;margin:0 auto 28px;max-width:32em}' +
        '.auth-actions{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap}' +
        '.auth-primary{font-size:15px;padding:14px 28px;border-radius:999px;border:1px solid #047857;background:#047857;color:#fff;cursor:pointer;font-weight:800;font-family:inherit;box-shadow:0 16px 34px -22px rgba(4,90,66,.8)}' +
        '.auth-primary:active{transform:scale(.985)}' +
        '.auth-note{font-size:12px;color:#6E6E78;font-weight:700}' +
        '.auth-msg{margin-top:14px;color:#B45309;font-size:12px;font-weight:800}' +
        '.auth-section{width:min(1060px,100%);margin:0 auto;padding:54px 0;border-top:1px solid rgba(28,28,33,.07)}' +
        '.auth-h2{font-size:clamp(24px,3vw,34px);line-height:1.5;margin:0 0 10px;font-weight:700}' +
        '.auth-lead{font-size:14.5px;line-height:1.9;color:#62626B;font-weight:500;margin:0 0 26px}' +
        '.auth-formats{display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,1.55fr);grid-template-areas:"read watch" "pod watch";gap:18px 20px;align-items:stretch}' +
        '.fmt-read{grid-area:read}.fmt-watch{grid-area:watch}.fmt-pod{grid-area:pod}' +
        '.fmt-read,.fmt-watch,.fmt-pod{display:flex;flex-direction:column;min-width:0}' +
        '.auth-sell{margin:0 4px 10px}' +
        '.auth-sell b{display:block;font-size:17px;line-height:1.5;font-weight:800}' +
        '.auth-sell span{display:block;font-size:12px;line-height:1.7;color:#6E6E78;font-weight:700;margin-top:2px}' +
        '.auth-media{position:relative;flex:1;background:#fff;border:1px solid #E7E4DC;border-radius:20px;padding:0;box-shadow:0 24px 60px -46px rgba(28,28,33,.45);display:flex;flex-direction:column;overflow:hidden}' +
        '.auth-media-head{display:flex;align-items:center;gap:10px;padding:13px 18px;border-bottom:1px solid #EFECE5;background:#FCFCFA}' +
        '.auth-media-body{position:relative;flex:1;display:flex;flex-direction:column;gap:12px;padding:16px 18px 18px}' +
        '.auth-media-chip{flex:none;font-size:11px;font-weight:800;color:#047857;background:rgba(4,120,87,.07);border:1px solid rgba(4,120,87,.14);border-radius:999px;padding:4px 11px}' +
        '.auth-ep{font-size:13.5px;font-weight:800;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.auth-nowrap,.kb{display:inline-block}' +
        '.auth-read .auth-media-body{padding-bottom:100px}' +
        '.auth-read h3{font-size:16.5px;line-height:1.6;margin:0;font-weight:800}' +
        '.auth-ribbon{position:absolute;top:-1px;right:24px;width:18px;height:46px;background:#047857;clip-path:polygon(0 0,100% 0,100% 100%,50% 82%,0 100%);z-index:2}' +
        '.auth-body{font-size:13.5px;line-height:2.05;color:#3A3A41;font-weight:500;margin:0;min-height:224px}' +
        '.auth-dock{position:absolute;left:14px;right:14px;bottom:14px;border-radius:999px;background:rgba(255,255,255,.9);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);border:1px solid rgba(28,28,33,.09);box-shadow:0 16px 36px -22px rgba(28,28,33,.5),inset 0 1px 0 rgba(255,255,255,.95);padding:12px 16px 8px}' +
        '.auth-dock-chip{position:absolute;top:-12px;left:50%;transform:translateX(-50%);background:#DFF0E8;color:#065F46;border:1px solid rgba(4,120,87,.2);border-radius:999px;font-size:11px;font-weight:800;padding:3px 12px;white-space:nowrap}' +
        '.auth-range{width:100%;accent-color:#047857;margin:4px 0 0;display:block}' +
        '.auth-dock-ends{display:flex;justify-content:space-between;font-size:10.5px;color:#75757E;font-weight:800;margin-top:3px}' +
        '.auth-slide{background:#FDFDFC;border:1px solid #E4E1D8;border-radius:12px;padding:16px 18px 14px;box-shadow:0 10px 26px -20px rgba(28,28,33,.4)}' +
        '.auth-slide b{display:block;font-size:18px;line-height:1.5;margin-bottom:12px;color:#1C1C21}' +
        '.auth-slide-fig svg{max-width:100%;height:auto;display:block;margin:0 auto}' +
        '.auth-slide-fig.fig-port{display:none}' +
        '@media(max-width:760px){.auth-slide-fig.fig-land{display:none}.auth-slide-fig.fig-port{display:block}.auth-slide b{font-size:15px}}' +
        '.auth-slide-lines{display:grid;gap:8px;padding:8px 0 4px}' +
        '.auth-slide-line{border-left:2px solid #D8DAE0;padding-left:10px;font-size:12.5px;line-height:1.6;color:#55555E}' +
        '.auth-slide-point{display:block;margin-top:10px;border-top:1px solid #EEEBE4;padding-top:9px;font-size:11.5px;line-height:1.65;color:#047857;font-weight:700}' +
        '.auth-controls{display:flex;align-items:center;gap:10px;margin-top:2px}' +
        '.auth-ctrl{border:1px solid #E3DFD6;background:#fff;border-radius:999px;padding:9px 16px;font-family:inherit;font-size:12.5px;font-weight:800;color:#1C1C21;cursor:pointer}' +
        '.auth-ctrl.primary{background:#047857;border-color:#047857;color:#fff}' +
        '.auth-counter{margin-left:auto;font-size:12px;color:#8F8F99;font-weight:800;font-variant-numeric:tabular-nums}' +
        '.auth-player{display:flex;align-items:center;gap:14px}' +
        '.auth-play{width:52px;height:52px;flex:none;border:0;border-radius:50%;background:#047857;color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 14px 28px -18px rgba(4,90,66,.7)}' +
        '.auth-play svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
        '.auth-player-track{flex:1;min-width:0}' +
        '.auth-wave{height:6px;border-radius:999px;background:#E4E0D7;overflow:hidden;margin-bottom:8px}' +
        '.auth-wave span{display:block;height:100%;width:0%;border-radius:inherit;background:#047857;transition:width .25s}' +
        '.auth-time{font-size:11.5px;color:#777780;font-weight:800;font-variant-numeric:tabular-nums}' +
        '.auth-quote{font-size:12.5px;line-height:2;color:#4A4A52;font-weight:500;margin:0;border-top:1px dashed #E7E3DA;padding-top:12px}' +
        '.auth-count{display:grid;grid-template-columns:auto minmax(0,1fr);gap:48px;align-items:center}' +
        '.auth-count-num{display:flex;align-items:baseline;gap:8px;color:#047857}' +
        '.auth-count-num strong{font-size:clamp(88px,10vw,124px);line-height:.9;font-weight:800;letter-spacing:0;font-variant-numeric:tabular-nums}' +
        '.auth-count-num span{font-size:18px;font-weight:700}' +
        '.auth-count-body p{font-size:15px;line-height:2.05;color:#3A3A41;font-weight:500;margin:0 0 12px}' +
        '.auth-count-body .sub{font-size:13px;color:#6A6A73;font-weight:500;margin:0}' +
        '.auth-catalog{margin-top:30px;columns:3 250px;column-gap:30px}' +
        '.auth-cat-genre{break-inside:avoid;margin-bottom:20px}' +
        '.auth-cat-genre b{display:block;font-size:11px;font-weight:800;color:#047857;letter-spacing:.06em;margin-bottom:7px}' +
        '.auth-cat-genre span{display:block;font-size:13px;line-height:1.95;color:#4A4A52;font-weight:500}' +
        '.auth-final{width:min(1060px,100%);margin:0 auto;padding:62px 0 30px;text-align:center;border-top:1px solid rgba(28,28,33,.07)}' +
        '.auth-final svg{width:26px;height:26px;fill:#047857;margin-bottom:14px}' +
        '.auth-final h2{font-size:clamp(24px,3.2vw,36px);line-height:1.5;margin:0 0 24px;font-weight:700}' +
        '.auth-final .auth-note{display:block;margin-top:14px}' +
        '.auth-footer{width:min(1060px,100%);margin:26px auto 0;padding:18px 0 6px;border-top:1px solid rgba(28,28,33,.07);text-align:center;font-size:11.5px;color:#82828B;font-weight:700}' +
        '@media(max-width:980px){.auth-formats{grid-template-columns:1fr;grid-template-areas:"read" "watch" "pod"}.auth-count{grid-template-columns:1fr;gap:18px}.fmt-read,.fmt-watch,.fmt-pod{max-width:560px;width:100%;margin:0 auto}}' +
        '@media(max-width:640px){.auth-lp{padding:16px 18px 40px}.auth-copy h1{font-size:31px}.auth-sub{font-size:14px}.auth-hero{padding:44px 0 44px}.auth-section{padding:42px 0}.auth-count-num strong{font-size:84px}.auth-catalog{columns:2 150px;column-gap:22px}}' +
      '</style>' +
      '<div class="auth-lp">' +
        '<div class="auth-nav">' +
          '<div class="auth-brand"><span class="auth-mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h10v17l-5-3.8-5 3.8z"/></svg></span><span>' + NAME + '</span></div>' +
          '<button class="auth-login-mini" id="auth-login-top" type="button">ログイン</button>' +
        '</div>' +
        '<main class="auth-hero">' +
          '<section class="auth-copy">' +
            '<div class="auth-kicker">' + LP.kicker + '</div>' +
            '<h1>' + LP.headline + '</h1>' +
            '<p class="auth-sub">' + LP.sub + '</p>' +
            '<div class="auth-actions"><button class="auth-primary" id="auth-login" type="button">Googleでログイン</button><span class="auth-note">' + LP.loginNote + '</span></div>' +
            (msg ? '<div class="auth-msg">' + msg + '</div>' : '') +
          '</section>' +
        '</main>' +
        '<section class="auth-section">' +
          '<h2 class="auth-h2">' + (LP.formatsTitle || '') + '</h2>' +
          '<p class="auth-lead">' + (LP.formatsLead || '') + '</p>' +
          '<div class="auth-formats">' +
            '<div class="fmt-read">' +
              '<div class="auth-sell"><b>' + (LP.readTitle || '') + '</b><span>' + (LP.readSub || '') + '</span></div>' +
              '<div class="auth-media auth-read">' +
                '<span class="auth-ribbon" aria-hidden="true"></span>' +
                '<div class="auth-media-head"><span class="auth-media-chip">教科書</span><b class="auth-ep">' + (LP.readEp || '') + '</b></div>' +
                '<div class="auth-media-body">' +
                  '<h3 id="auth-depth-title">' + (LP.readHeading || '') + '</h3>' +
                  '<p class="auth-body" id="auth-depth-text"></p>' +
                  '<div class="auth-dock"><span class="auth-dock-chip" id="auth-depth-label"></span><input class="auth-range" id="auth-depth-range" type="range" min="0" max="100" value="50" aria-label="説明の深さ"><div class="auth-dock-ends"><span>入門</span><span>専門</span></div></div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="fmt-watch">' +
              '<div class="auth-sell"><b>' + (LP.watchTitle || '') + '</b><span>' + (LP.watchSub || '') + '</span></div>' +
              '<div class="auth-media">' +
                '<div class="auth-media-head"><span class="auth-media-chip">授業</span><b class="auth-ep">' + (LP.watchEp || '') + '</b></div>' +
                '<div class="auth-media-body"><audio id="auth-nar-audio" preload="none"></audio><div id="auth-watch-wrap"></div></div>' +
              '</div>' +
            '</div>' +
            '<div class="fmt-pod">' +
              '<div class="auth-sell"><b>' + (LP.podTitle || '') + '</b><span>' + (LP.podSub || '') + '</span></div>' +
              '<div class="auth-media">' +
                '<div class="auth-media-head"><span class="auth-media-chip">Podcast</span><b class="auth-ep">' + (LP.podEp || '') + '</b></div>' +
                '<div class="auth-media-body">' +
                  '<div class="auth-player"><audio id="auth-podcast-audio" preload="metadata" src="' + AUDIO_ROOT + '/news/latest.mp3"></audio>' +
                    '<button class="auth-play" id="auth-podcast-toggle" type="button" aria-label="再生"></button>' +
                    '<div class="auth-player-track"><div class="auth-wave"><span id="auth-podcast-fill"></span></div><div class="auth-time" id="auth-podcast-time"></div></div>' +
                  '</div>' +
                  '<p class="auth-quote">' + (LP.podQuote || '') + '</p>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<section class="auth-section">' +
          '<div class="auth-count">' +
            '<div class="auth-count-num"><strong>' + ((window.DECK && window.DECK.registry || []).length || '') + '</strong><span>' + (LP.catalogUnit || '本の教材') + '</span></div>' +
            '<div class="auth-count-body">' +
              '<p>' + (LP.catalogBody || '') + '</p>' +
              '<p class="sub">' + (LP.catalogSub || '') + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="auth-catalog" id="auth-catalog"></div>' +
        '</section>' +
        '<section class="auth-final">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h10v17l-5-3.8-5 3.8z"/></svg>' +
          '<h2>まずは、開いてみてください。</h2>' +
          '<button class="auth-primary" id="auth-login-bottom" type="button">Googleでログイン</button>' +
          '<span class="auth-note"><span class="kb">限定公開中です。</span><span class="kb">未許可のアカウントは</span><span class="kb">ログイン後に承認待ちとなります</span></span>' +
        '</section>' +
        '<footer class="auth-footer">' + COPYRIGHT + '</footer>' +
      '</div>',
      true
    );
    var start = function () {
      var provider = new firebase.auth.GoogleAuthProvider();
      auth.signInWithPopup(provider).catch(function (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/cancelled-popup-request')) {
          auth.signInWithRedirect(provider);
        } else {
          loginScreen('ログインに失敗しました(' + (e && e.code || '不明') + ')。もう一度どうぞ');
        }
      });
    };
    document.getElementById('auth-login').onclick = function () {
      start();
    };
    var top = document.getElementById('auth-login-top');
    if (top) top.onclick = start;
    var bottom = document.getElementById('auth-login-bottom');
    if (bottom) bottom.onclick = start;
    bindLoginDemo();
  }

  function bindLoginDemo() {
    function esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
      });
    }

    // 深さスライダー(実教材 data/textbooks/D.js 節1のL1〜L5から抜粋。教科書本体と同じ5段階)
    var depthValue = 50;
    var depthSamples = [
      {
        max: 20,
        label: '入門',
        text: 'ChatGPTのようなAIと話していると、こちらの言葉を理解して考えているように見えます。中で起きているのは、もっと単純なことです。「ここまでの文章の続きとして、いちばん自然な一語」を選ぶ。それだけを高速で繰り返しています。',
      },
      {
        max: 40,
        label: 'やさしい',
        text: 'AIの返答は、直前までの文章を条件に「次に来る確率が高い一語」を予測する処理の繰り返しでできています。「今日の天気は」の続きなら「晴れです」に42%、「雨でしょう」に23%と確率を配り、選んだ一語を文に足して、また全体から次を予測する。考えて書いているのではなく、統計的に自然な続きを選んでいます。',
      },
      {
        max: 60,
        label: '標準',
        text: '大規模言語モデル(LLM)の処理は、入力された文字列を条件として次の一語(トークン)の確率分布を計算し、そこから一語を選んで末尾に足す、という繰り返しです。選んだ一語を含めた全体が、次の予測の条件になります。この方式を自己回帰生成と呼びます。',
      },
      {
        max: 80,
        label: 'くわしい',
        text: '生成の各ステップでモデルが計算しているのは、語彙に含まれる全トークンへのスコアです。これを確率分布に変換して一語を選ぶ。この構造には「わからない」と答えるための自然な経路がありません。確率の合計は常に1で、どこかの語には必ず確率が配られるため、根拠の薄い文脈でも最も確率の高い続きが出力され続けます。',
      },
      {
        max: 100,
        label: '専門',
        text: '実務上の含意は明確です。pθの値がどれだけ高くても真偽の保証はゼロなので、真偽が問われる出力には外部の検証(検索・照合・人間の確認)を直列に置く。もっともらしさの生成はモデルに任せ、正しさの担保は仕組みで行う。この分業が、以降のすべての章の設計の前提になります。',
      },
    ];
    function depthSample(value) {
      for (var i = 0; i < depthSamples.length; i++) {
        if (value <= depthSamples[i].max) return depthSamples[i];
      }
      return depthSamples[2];
    }
    function updateDepth(value) {
      depthValue = Math.max(0, Math.min(100, Number(value) || 0));
      var d = depthSample(depthValue);
      var depthText = document.getElementById('auth-depth-text');
      var depthLabel = document.getElementById('auth-depth-label');
      if (depthText) depthText.textContent = d.text;
      if (depthLabel) depthLabel.textContent = d.label;
    }
    var range = document.getElementById('auth-depth-range');
    if (range) range.oninput = function () { updateDepth(range.value); };
    updateDepth(depthValue);

    // 授業スライド: 実データ(data/modules/F.js)を遅延ロードして実物の画面を描画する。
    // PC=横長スライド、モバイル=縦型(CSSで切替)。ナレーションは実音声(out/audio/F/)を再生し、
    // 曲が終わると次のスライドへ自動送り。取得できない間はテキスト抜粋のフォールバック
    var LP_SLIDE_IDS = LP.slideIds || [];
    var fallbackSlides = [
      {
        title: '「検索」ではなく「知識の再構成」',
        lines: ['検索は、該当データを取り出す工程', '生成は、学習した重みから続きを再構成する工程'],
        point: '「無い」と言えず埋めてしまう — これがハルシネーションの正体',
      },
      {
        title: '誤解①: Excelと同じ道具だと思っている',
        lines: ['Excelは決定的 — 100回やっても同じ答え', '生成AIは確率的 — 毎回すこし違う答え'],
        point: '「間違えない道具」ではなく「検算を前提に使う道具」と捉える',
      },
      {
        title: 'なぜ「嘘」は減ってきたのか',
        lines: ['ウェブで調べてから答える段階が加わった', '社内資料を取りに行き、出典を示すようになった'],
        point: 'それでも最後の砦は使い手 — 出典を確認する癖はなくならない',
      },
    ];
    var realSlides = null;
    var slideIndex = 0;
    var watchWrap = document.getElementById('auth-watch-wrap');
    var narAudio = document.getElementById('auth-nar-audio');
    var narPlaying = false;
    function currentSlides() { return realSlides || fallbackSlides; }
    function buildRealSlides() {
      var all = (window.DECK && window.DECK.slides && window.DECK.slides.F) || [];
      var out = [];
      LP_SLIDE_IDS.forEach(function (id) {
        for (var i = 0; i < all.length; i++) {
          var sl = all[i];
          if (sl && sl.id === id && sl.body && sl.body.figure && sl.body.figure.svg) {
            out.push({
              title: sl.title || '',
              figLand: sl.body.figure.svg,
              figPort: sl.body.figure.svgPortrait || null,
              point: sl.point || sl.msg || '',
            });
            break;
          }
        }
      });
      return out.length === LP_SLIDE_IDS.length ? out : null;
    }
    function ensureSlides(cb) {
      if (window.DECK && window.DECK.slides && window.DECK.slides.F) return cb(true);
      window.DECK = window.DECK || {};
      if (!window.DECK.slides) window.DECK.slides = {};
      if (!window.DECK.defineSlides) window.DECK.defineSlides = function (id, s) { this.slides[id] = s; };
      var sc = document.createElement('script');
      sc.src = CONTENT_ROOT + '/modules/' + LP.slideUnit + '.js';
      sc.onload = function () { cb(!!window.DECK.slides.F); };
      sc.onerror = function () { cb(false); };
      document.head.appendChild(sc);
    }
    function updateNarUi() {
      var t = document.getElementById('auth-nar-toggle');
      if (t) t.textContent = narPlaying ? '一時停止' : 'ナレーション再生';
    }
    function stopNar() {
      if (narAudio && !narAudio.paused) narAudio.pause();
      narPlaying = false;
      updateNarUi();
    }
    function playNar() {
      if (!narAudio) return;
      var pod = document.getElementById('auth-podcast-audio');
      if (pod && !pod.paused) pod.pause();
      narAudio.src = AUDIO_ROOT + '/' + LP.slideUnit + '/' + LP_SLIDE_IDS[slideIndex] + '.mp3';
      narPlaying = true;
      updateNarUi();
      var p = narAudio.play();
      if (p && p.catch) p.catch(function () { narPlaying = false; updateNarUi(); });
    }
    if (narAudio) {
      narAudio.onended = function () {
        if (slideIndex < LP_SLIDE_IDS.length - 1) {
          slideIndex++;
          renderWatch();
          playNar();
        } else {
          narPlaying = false;
          updateNarUi();
        }
      };
    }
    function renderWatch() {
      if (!watchWrap) return;
      var slides = currentSlides();
      var s = slides[slideIndex % slides.length];
      var inner = '<div class="auth-slide"><b>' + esc(s.title) + '</b>';
      if (s.figLand) {
        inner += '<div class="auth-slide-fig fig-land">' + s.figLand + '</div>';
        inner += '<div class="auth-slide-fig fig-port">' + (s.figPort || s.figLand) + '</div>';
      } else {
        inner += '<div class="auth-slide-lines">' + s.lines.map(function (line) { return '<span class="auth-slide-line">' + esc(line) + '</span>'; }).join('') + '</div>';
      }
      inner += '<span class="auth-slide-point">' + esc(s.point) + '</span></div>' +
        '<div class="auth-controls">' +
          '<button class="auth-ctrl primary" id="auth-nar-toggle" type="button">' + (narPlaying ? '一時停止' : 'ナレーション再生') + '</button>' +
          '<button class="auth-ctrl" id="auth-slide-prev" type="button">前へ</button>' +
          '<button class="auth-ctrl" id="auth-slide-next" type="button">次へ</button>' +
          '<span class="auth-counter">' + (slideIndex + 1) + ' / ' + slides.length + '</span>' +
        '</div>';
      watchWrap.innerHTML = inner;
      var toggle = document.getElementById('auth-nar-toggle');
      var prev = document.getElementById('auth-slide-prev');
      var next = document.getElementById('auth-slide-next');
      if (toggle) toggle.onclick = function () { if (narPlaying) stopNar(); else playNar(); };
      if (prev) prev.onclick = function () { slideIndex = (slideIndex + slides.length - 1) % slides.length; renderWatch(); if (narPlaying) playNar(); };
      if (next) next.onclick = function () { slideIndex = (slideIndex + 1) % slides.length; renderWatch(); if (narPlaying) playNar(); };
    }
    renderWatch();
    ensureSlides(function (ok) {
      if (!ok) return;
      var built = buildRealSlides();
      if (built) { realSlides = built; slideIndex = 0; renderWatch(); }
    });

    // 102本の教材一覧(ジャンル別)。registryはページ側スクリプトが読み込む
    function renderCatalog(tries) {
      var el = document.getElementById('auth-catalog');
      if (!el) return;
      var reg = window.DECK && window.DECK.registry;
      if (!reg || !reg.length) {
        if (tries > 0) setTimeout(function () { renderCatalog(tries - 1); }, 300);
        return;
      }
      var order = [];
      var byGenre = {};
      reg.forEach(function (r) {
        if (!r || !r.name) return;
        var g = r.genre || 'その他';
        if (!byGenre[g]) { byGenre[g] = []; order.push(g); }
        byGenre[g].push(r.name);
      });
      el.innerHTML = order.map(function (g) {
        return '<div class="auth-cat-genre"><b>' + esc(g) + '</b>' + byGenre[g].map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</div>';
      }).join('');
    }
    renderCatalog(12);

    // Podcast(実音声。取得できない環境では擬似進行にフォールバック)
    var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="8 5.5 18 12 8 18.5"/></svg>';
    var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="9" y1="6" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="18"/></svg>';
    var podcastProgress = 0;
    var podcastPlaying = false;
    var podcastTimer = null;
    var podcastTotal = 378;
    var podcastFallback = false;
    function fmt(seconds) {
      seconds = Math.max(0, Math.min(podcastTotal, Math.round(seconds)));
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    }
    function updatePodcastUi() {
      var fill = document.getElementById('auth-podcast-fill');
      var time = document.getElementById('auth-podcast-time');
      var toggle = document.getElementById('auth-podcast-toggle');
      var audio = document.getElementById('auth-podcast-audio');
      var total = audio && isFinite(audio.duration) && audio.duration > 0 ? audio.duration : podcastTotal;
      if (audio && !podcastFallback && isFinite(audio.currentTime)) podcastProgress = audio.currentTime;
      var pct = Math.min(100, (podcastProgress / total) * 100);
      if (fill) fill.style.width = pct + '%';
      if (time) time.textContent = fmt(podcastProgress) + ' / ' + fmt(total);
      if (toggle) {
        toggle.innerHTML = podcastPlaying ? ICON_PAUSE : ICON_PLAY;
        toggle.setAttribute('aria-label', podcastPlaying ? '一時停止' : '再生');
      }
    }
    function stopPodcastTimer() {
      if (podcastTimer) clearInterval(podcastTimer);
      podcastTimer = null;
      var wasFallback = podcastFallback;
      var audio = document.getElementById('auth-podcast-audio');
      if (audio && !audio.paused) audio.pause();
      if (audio && !wasFallback && isFinite(audio.currentTime)) podcastProgress = audio.currentTime;
      podcastFallback = false;
      podcastPlaying = false;
      updatePodcastUi();
    }
    function startPodcastTimer() {
      if (podcastTimer) clearInterval(podcastTimer);
      podcastFallback = true;
      podcastPlaying = true;
      updatePodcastUi();
      podcastTimer = setInterval(function () {
        podcastProgress += 4;
        if (podcastProgress >= podcastTotal) {
          podcastProgress = podcastTotal;
          stopPodcastTimer();
          return;
        }
        updatePodcastUi();
      }, 500);
    }
    function bindPodcast() {
      var toggle = document.getElementById('auth-podcast-toggle');
      var audio = document.getElementById('auth-podcast-audio');
      if (audio) {
        audio.ontimeupdate = updatePodcastUi;
        audio.onloadedmetadata = function () {
          if (podcastProgress > 0 && podcastProgress < audio.duration) {
            try { audio.currentTime = podcastProgress; } catch (e) {}
          }
          updatePodcastUi();
        };
        audio.onended = function () {
          podcastProgress = 0;
          podcastPlaying = false;
          updatePodcastUi();
        };
      }
      if (toggle) toggle.onclick = function () {
        if (podcastFallback && podcastPlaying) {
          stopPodcastTimer();
          return;
        }
        if (audio) {
          if (!audio.paused) {
            stopPodcastTimer();
            return;
          }
          if (audio.ended || podcastProgress >= (isFinite(audio.duration) ? audio.duration : podcastTotal)) {
            try { audio.currentTime = 0; } catch (e) {}
            podcastProgress = 0;
          }
          stopNar();
          podcastFallback = false;
          podcastPlaying = true;
          updatePodcastUi();
          var playResult = audio.play();
          if (playResult && playResult.catch) {
            playResult.catch(function () { startPodcastTimer(); });
          }
          return;
        }
        if (podcastProgress >= podcastTotal) podcastProgress = 0;
        if (podcastPlaying) stopPodcastTimer();
        else startPodcastTimer();
      };
      updatePodcastUi();
    }
    bindPodcast();
  }

  function pendingScreen(email) {
    gateScreen(
      '<div style="font-size:22px;font-weight:bold;color:#1a1a1a;margin-bottom:8px">承認待ちです</div>' +
      '<div style="font-size:14px;color:#666;margin-bottom:24px">' + email + ' の利用登録を受け付けました。<br>管理者の承認をお待ちください</div>' +
      logoutButton('別のアカウントでログイン')
    );
    bindLogout();
  }

  function deniedScreen(email, role) {
    var extra = (REQUIRE !== 'member' && role)
      ? '<div style="font-size:14px;color:#666;margin-bottom:24px">このページは管理者専用です。<br>学習者ページはこちら → <a href="/" style="color:' + BRAND + '">学習ホーム</a></div>'
      : '<div style="font-size:14px;color:#666;margin-bottom:24px">' + email + ' には閲覧権限がありません。<br>別のアカウントでログインし直してください</div>';
    gateScreen(
      '<div style="font-size:22px;font-weight:bold;color:#1a1a1a;margin-bottom:8px">アクセス権がありません</div>' + extra + logoutButton()
    );
    bindLogout();
  }

  function handle(user, role) {
    var d = window.AUTH_DECIDE(REQUIRE, role);
    if (d === 'allow') allow(user, role);
    else if (d === 'pending') pendingScreen((user.email || '').toLowerCase());
    else deniedScreen((user.email || '').toLowerCase(), role);
  }

  function watchAuth() {
    auth.onAuthStateChanged(function (user) {
      authSettled = true;
      if (loginFallbackTimer) clearTimeout(loginFallbackTimer);
      if (!user) { clearRoleCache(); loginScreen(); return; }
      var email = (user.email || '').toLowerCase();
      if (OWNERS.indexOf(email) >= 0) { allow(user, 'owner'); return; }
      // ドメイン許可モード / ログインのみモード。
      // ここはUIゲートに過ぎない。配信の可否は functions/index.js が
      // 「Googleサインイン + メール検証済み + 許可ドメイン」を検証して決める。
      // クライアントを騙してもコンテンツは 401/403 になる
      if (CFG.mode === 'domain' && (CFG.domains || []).length) {
        var dom = email.split('@')[1] || '';
        if (CFG.domains.indexOf(dom) >= 0) { allow(user, 'member'); return; }
      }
      if (CFG.mode === 'open') { allow(user, 'member'); return; }
      var ref = firebase.firestore().collection('users').doc(user.uid);
      ref.get().then(function (snap) {
        if (!snap.exists) {
          // 初回ログイン: 承認待ちとして登録(rulesは role:'pending' のcreateのみ許可)
          return ref.set({
            email: email,
            role: 'pending',
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          }).then(function () { handle(user, 'pending'); })
            .catch(function () { handle(user, 'pending'); });
        }
        handle(user, (snap.data() || {}).role || null);
      }).catch(function () { handle(user, null); });
    });
  }

  loadSdk().then(startAuth).catch(function () {
    gateScreen('<p style="font-size:14px;line-height:1.8">認証の読み込みに失敗しました。<br>ネットワークを確認して再読み込みしてください。</p>');
  });
})();
