/* ============================================================
   site.config.js の値をページへ適用する
   - brand.* を documentElement のインラインstyleに設定する
     (インラインなので、後から読まれるCSSの :root 既定値にも確実に勝つ)
   - <title data-page="授業"> を「授業 — <サイト名>」に合成。data-page 無しはサイト名のみ
   - [data-site-name] のテキストをサイト名に、[data-site-copyright] を著作権表記に差し替え
   CSS側は各 :root に既定値を持つので、このファイルが無くても表示は崩れない。
   前提: site.config.js を先に読み込むこと
   ============================================================ */
(function () {
  'use strict';
  var S = window.SITE;
  if (!S) return;

  var b = S.brand || {};
  var vars = {
    '--brand': b.accent,
    '--brand-deep': b.accentDeep,
    '--brand-soft': b.accentSoft,
    '--brand-line': b.accentLine,
    '--amber': b.amber,
    '--amber-soft': b.amberSoft,
    '--bg': b.bg,
    '--tbc': b.accent,
    '--tbc-bg': b.accentSoft,
  };
  var rootStyle = document.documentElement.style;
  for (var k in vars) if (vars[k]) rootStyle.setProperty(k, vars[k]);

  // PWA/ブラウザUIの色も追従させる
  var tc = document.querySelector('meta[name="theme-color"]');
  if (tc && b.accent) tc.setAttribute('content', b.accent);
  if (S.lang) document.documentElement.lang = S.lang;

  function applyText() {
    var t = document.querySelector('title');
    if (t) {
      var page = t.getAttribute('data-page');
      t.textContent = page ? page + ' — ' + S.name : S.name;
    }
    var i, els = document.querySelectorAll('[data-site-name]');
    for (i = 0; i < els.length; i++) els[i].textContent = S.name;
    els = document.querySelectorAll('[data-site-copyright]');
    for (i = 0; i < els.length; i++) els[i].textContent = S.copyright || '';
  }
  // titleはhead解析時点で存在する。body側の[data-site-*]はDOM構築後に拾い直す
  applyText();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyText);
})();
