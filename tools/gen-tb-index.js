/* 教科書の存在索引 tb-index.js をコンテンツルート(既定 data/)に生成する(遅延ロードのサイドバー用)
   実行: node tools/gen-tb-index.js — deploy.sh が毎回実行する。新ユニット追加時も自動反映 */
'use strict';
const fs = require('fs');
const { content } = require('./paths');
const ids = fs.readdirSync(content('textbooks'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => f.replace(/\.js$/, ''))
  .sort();
const out = '/* 自動生成: node tools/gen-tb-index.js(deploy.shが実行)。手で編集しない */\n'
  + 'window.DECK = window.DECK || {};\n'
  + 'window.DECK.tbIndex = ' + JSON.stringify(ids) + ';\n';
fs.writeFileSync(content('tb-index.js'), out);
console.log('tb-index.js: ' + ids.length + ' units');
