/* ============================================================
   コンテンツ一括ローダー(管理面・授業面)
   registry に載っている全ユニットの本文を読み込む。教材が増えても
   HTMLに1行足す必要がない(以前は各ページに手書きのscriptタグが206本あった)。
   - 並列で読む。各ファイルは DECK.defineSlides/defineScript で自分の枠に
     登録するだけなので順序に依存しない
   - 欠けているファイル(音声原稿の無いユニット等)は握りつぶす
   - 正本はgit管理のJSのまま。fetch/JSONを使わないので file:// でも動く
   使い方: CONTENT.loadAll().then(APP_BOOT)
   遅延ロード(章を開いた時だけ読む)は js/loader.js。用途が違う
   ============================================================ */
(function () {
  'use strict';
  window.DECK = window.DECK || {};
  var pending = {};

  var failed = [];

  // optional=true の種別だけ欠品を許す。スライド本体(modules)の取りこぼしは
  // 「教材が未作成」に見えてしまうので、握り潰さず記録して呼び出し側へ返す
  function inject(src, optional) {
    if (!pending[src]) {
      pending[src] = new Promise(function (resolve) {
        var s = document.createElement('script');
        s.src = src;
        s.onload = function () { resolve(true); };
        s.onerror = function () {
          if (!optional) failed.push(src);
          resolve(false);
        };
        document.head.appendChild(s);
      });
    }
    return pending[src];
  }

  /* kinds: 読み込むコンテンツ種別。既定はスライド+ナレーション原稿 */
  function loadAll(kinds) {
    var cfg = (window.SITE && window.SITE.content) || {};
    var root = cfg.root || 'data';
    var reg = window.DECK.registry || [];
    var dirs = kinds || ['modules', 'scripts'];
    var jobs = [];
    reg.forEach(function (r) {
      dirs.forEach(function (d) { jobs.push([root + '/' + d + '/' + r.id + '.js', d !== 'modules']); });
    });
    failed = [];
    return Promise.all(jobs.map(function (j) { return inject(j[0], j[1]); })).then(function () {
      if (failed.length) {
        // 起動は止めない(残りの教材は使える)が、黙って欠けるのが一番まずいので必ず出す
        console.error('[content-load] 必須コンテンツの読み込みに失敗: ' + failed.length + '件', failed);
      }
      return { failed: failed.slice() };
    });
  }

  window.CONTENT = { loadAll: loadAll, inject: inject, failures: function () { return failed.slice(); } };
})();
