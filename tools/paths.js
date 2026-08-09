/* ============================================================
   ツール共通のパス解決 — コンテンツの置き場を site.config.js から引く
   tools/*.js はコンテンツの場所を直書きせず、必ずここを通す。
   これで content.root / audioRoot を差し替えるだけで別のコンテンツ束に載せ替えられる。

     ROOT     … リポジトリルートの絶対パス
     CONTENT  … コンテンツ(既定 data/)の絶対パス
     AUDIO    … 音声(既定 out/audio/)の絶対パス
     SITE     … site.config.js の設定オブジェクトそのもの
     content(...parts) … CONTENT配下の絶対パスを組む  例: content('modules', 'A.js')
     audio(...parts)   … AUDIO配下の絶対パスを組む    例: audio('podcast', 'B.mp3')

   画面表示・エージェントへの指示文にパスを出すときは path.relative(ROOT, …) で
   ルート相対に戻す(既定設定なら data/modules/A.js のように出る)。
   設計: docs/oss/design-doc.md §5
   ============================================================ */
'use strict';
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = require(path.join(ROOT, 'site.config.js'));
const CFG = SITE.content || {};

const CONTENT = path.join(ROOT, CFG.root || 'data');
const AUDIO = path.join(ROOT, CFG.audioRoot || 'out/audio');

const content = (...parts) => path.join(CONTENT, ...parts);
const audio = (...parts) => path.join(AUDIO, ...parts);

module.exports = { ROOT, CONTENT, AUDIO, SITE, content, audio };
