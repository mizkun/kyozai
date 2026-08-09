/* 教科書本文の全文検索索引 search-index.js をコンテンツルート(既定 data/)に生成する
   実行: node tools/gen-search-index.js — deploy.sh が毎回実行する
   形式: window.DECK.searchIndex = [{ id, secs: [[見出し, 本文プレーンテキスト], ...] }, ...]
   本文は標準(L3)+専門(L5)+コラム/注記を連結し、タグ・数式マーカーを除去したもの。
   L3で日常語彙を、L5で専門用語(例: KLダイバージェンス)を拾う。全5レベル収録だと
   3.7MBになるため、この2レベルに絞ってサイズと網羅のバランスを取っている */
'use strict';
const fs = require('fs');
const vm = require('vm');
const { content } = require('./paths');

function stripHtml(s) {
  return String(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\$([^$]{1,300}?)\$/g, ' $1 ') // 数式は中身だけ残す
    .replace(/\s+/g, ' ')
    .trim();
}

const files = fs.readdirSync(content('textbooks')).filter((f) => f.endsWith('.js')).sort();
const index = [];
let failed = 0;

files.forEach((f) => {
  const id = f.replace(/\.js$/, '');
  const sandbox = { window: { DECK: { defineTextbook: (tid, tb) => { sandbox.__tb = tb; } } } };
  try {
    vm.runInNewContext(fs.readFileSync(content('textbooks', f), 'utf8'), sandbox, { timeout: 5000 });
  } catch (e) {
    console.error(`  skip(評価失敗): ${f} — ${e.message}`);
    failed += 1;
    return;
  }
  const tb = sandbox.__tb;
  if (!tb || !Array.isArray(tb.sections)) { console.error(`  skip(構造不明): ${f}`); failed += 1; return; }
  const secs = tb.sections.map((sec) => {
    const parts = [];
    const body = sec.body || {};
    const std = body[3] || body[4] || body[2] || body[1]; // 標準系で存在する最初のレベル
    if (std) parts.push(std);
    if (body[5] && body[5] !== std) parts.push(body[5]);
    (sec.extras || []).forEach((e) => {
      if (e.html) parts.push(e.html);
      if (e.note) parts.push(e.note);
      if (e.title) parts.push(e.title);
    });
    return [String(sec.h || ''), stripHtml(parts.join(' '))];
  });
  index.push({ id, secs });
});

const out = '/* 自動生成: node tools/gen-search-index.js(deploy.shが実行)。手で編集しない */\n'
  + 'window.DECK = window.DECK || {};\n'
  + 'window.DECK.searchIndex = ' + JSON.stringify(index) + ';\n';
fs.writeFileSync(content('search-index.js'), out);
const kb = Math.round(Buffer.byteLength(out) / 1024);
console.log(`search-index.js: ${index.length} units / ${kb}KB${failed ? ` (失敗${failed})` : ''}`);
if (failed) process.exitCode = 1;
