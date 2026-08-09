/* ============================================================
   コンテンツ遅延ローダー
   - data/modules/<ID>.js と data/textbooks/<ID>.js を、章を開いた時に
     動的<script>で注入する(textbook.htmlのタグ約200本を置き換える)
   - 正本はgit管理のJSのまま。fetch/JSONを使わないので file:// でも動く
   - 教科書が無いユニット(デモ・ハンズオン等)は modules だけ読めれば良いので
     textbooks 側の404は握りつぶす
   ============================================================ */
(function () {
  'use strict';
  window.DECK = window.DECK || {};
  var pending = {};
  function root() { return (window.SITE && window.SITE.content && window.SITE.content.root) || 'data'; }

  function inject(src, optional) {
    if (!pending[src]) {
      pending[src] = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = src;
        s.onload = function () { resolve(); };
        s.onerror = function () {
          if (optional) resolve();
          else reject(new Error('load failed: ' + src));
        };
        document.head.appendChild(s);
      });
    }
    return pending[src];
  }

  // ユニット1つ分(スライド正本+教科書)を読み込む。多重呼び出しはキャッシュされる
  window.DECK.loadUnit = function (id) {
    if (!/^[A-Za-z0-9-]+$/.test(id)) return Promise.reject(new Error('bad unit id'));
    return Promise.all([
      inject(root() + '/modules/' + id + '.js', true),
      inject(root() + '/textbooks/' + id + '.js', true),
    ]);
  };
})();
