/* Podcast音声の存在索引 pod-index.js をコンテンツルート(既定 data/)に生成する(研修セット再生の絞り込み用)
   正はデプロイ対象の実ファイル 音声ルート(既定 out/audio/)の podcast/*.mp3(デモ・ワーク等は音声が無い)
   実行: node tools/gen-pod-index.js — deploy.sh が毎回実行する */
'use strict';
const fs = require('fs');
const { content, audio } = require('./paths');
// 音声はgit管理外なので、まだ生成していないクローンでは空の索引を作る
const dir = audio('podcast');
const ids = (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
  .filter((f) => f.endsWith('.mp3'))
  .map((f) => f.replace(/\.mp3$/, ''))
  .sort();
const out = '/* 自動生成: node tools/gen-pod-index.js(deploy.shが実行)。手で編集しない */\n'
  + 'window.DECK = window.DECK || {};\n'
  + 'window.DECK.podIndex = ' + JSON.stringify(ids) + ';\n';
fs.writeFileSync(content('pod-index.js'), out);
console.log('pod-index.js: ' + ids.length + ' episodes');
