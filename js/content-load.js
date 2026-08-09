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

  function inject(src) {
    if (!pending[src]) {
      pending[src] = new Promise(function (resolve) {
        var s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = function () { resolve(); }; // 欠品は許容(教科書やPodcastが無いユニットがある)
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
    var srcs = [];
    reg.forEach(function (r) {
      dirs.forEach(function (d) { srcs.push(root + '/' + d + '/' + r.id + '.js'); });
    });
    return Promise.all(srcs.map(inject));
  }

  window.CONTENT = { loadAll: loadAll, inject: inject };
})();
