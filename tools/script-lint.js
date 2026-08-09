#!/usr/bin/env node
/* ============================================================
   音声解説スクリプトの機械チェック
   使い方: node tools/script-lint.js [ID ...](省略時はコンテンツの scripts/ 全部)
   規約: docs/narration-spec.md
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { ROOT, content } = require('./paths');
const sandbox = { window: { DECK: {
  registry: [], genres: [], slides: {}, scripts: {},
  defineSlides(id, s) { this.slides[id] = s; },
  defineScripts(id, m) { this.scripts[id] = m; },
} } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(content('registry.js'), 'utf8'), sandbox);
fs.readdirSync(content('modules')).filter(f => f.endsWith('.js'))
  .forEach(f => vm.runInContext(fs.readFileSync(content('modules', f), 'utf8'), sandbox));

const args = process.argv.slice(2);
const scriptFiles = args.length
  ? args.map(id => content('scripts', `${id}.js`))
  : (fs.existsSync(content('scripts'))
    ? fs.readdirSync(content('scripts')).filter(f => f.endsWith('.js')).map(f => content('scripts', f))
    : []);
scriptFiles.forEach(p => {
  if (!fs.existsSync(p)) { console.log(`ERROR: ${path.relative(ROOT, p)} が存在しない`); process.exitCode = 1; return; }
  vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox);
});

const D = sandbox.window.DECK;
let errors = 0, warns = 0;
const err = (id, msg) => { console.log(`  ERROR ${id}: ${msg}`); errors++; };
const warn = (id, msg) => { console.log(`  warn  ${id}: ${msg}`); warns++; };
const len = s => [...String(s)].length;

// TTSで読めない・読み上げ原稿に不適な文字
const FORBIDDEN = /[()（）\[\]【】<>*#/\\|@=+;:_~^{}→←↑↓■□●○◆★☆♪\n\t]|https?:|www\./;
const BANNED_WORDS = ['モジュール', 'ユニット', 'スライドID'];

const targets = args.length ? args : Object.keys(D.scripts);
for (const id of targets) {
  const sc = D.scripts[id];
  const slides = D.slides[id];
  console.log(`\n=== ${id}`);
  if (!sc) { err(id, 'scripts が未定義'); continue; }
  if (!slides) { err(id, 'モジュール(スライド)が存在しない'); continue; }

  const expect = ['cover', ...slides.map(s => s.id)];
  expect.forEach(key => { if (!sc[key]) err(id, `${key} の原稿が無い`); });
  Object.keys(sc).forEach(key => { if (!expect.includes(key)) warn(id, `不明なキー: ${key}`); });

  let total = 0;
  for (const [key, text] of Object.entries(sc)) {
    const n = len(text);
    total += n;
    const min = key === 'cover' ? 60 : 80;
    if (n < min) warn(`${id}:${key}`, `短すぎる(${n}字)`);
    if (n > 280) err(`${id}:${key}`, `長すぎる(${n}字・上限280)`);
    const bad = String(text).match(FORBIDDEN);
    if (bad) err(`${id}:${key}`, `TTS不適な文字/URL: 「${bad[0]}」`);
    BANNED_WORDS.forEach(w => { if (String(text).includes(w)) err(`${id}:${key}`, `禁止語「${w}」`); });
    // 学習者が聴く原稿に制作メモ・運用注記を残さない
    ['要更新', '講義前', 'プレースホルダ', 'サンプル値', 'TODO'].forEach(w => {
      if (String(text).includes(w)) err(`${id}:${key}`, `原稿に制作メモの残骸「${w}」`);
    });
    if (!/[。!?！？」]$/.test(String(text).trim())) warn(`${id}:${key}`, '文末が句点等で終わっていない');
  }
  console.log(`  ${Object.keys(sc).length}本 / 合計${total}字(読み上げ目安 約${Math.round(total / 350)}分)`);
}
console.log(`\n---- 結果: ${errors} errors / ${warns} warnings ----`);
process.exit(errors ? 1 : 0);
