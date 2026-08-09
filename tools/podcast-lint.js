#!/usr/bin/env node
/* ============================================================
   Podcast対話スクリプトの機械チェック
   使い方: node tools/podcast-lint.js [ID ...](省略時はコンテンツの podcasts/ 全部)
   規約: docs/podcast-spec.md
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { ROOT, content } = require('./paths');
const sandbox = { window: { DECK: {
  registry: [], genres: [], slides: {}, scripts: {}, textbooks: {}, podcasts: {},
  defineSlides(id, s) { this.slides[id] = s; },
  defineScripts(id, m) { this.scripts[id] = m; },
  defineTextbook(id, tb) { this.textbooks[id] = tb; },
  definePodcast(id, p) { this.podcasts[id] = p; },
} } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(content('registry.js'), 'utf8'), sandbox);

const args = process.argv.slice(2);
const dir = content('podcasts');
const files = args.length
  ? args.map(id => content('podcasts', `${id}.js`))
  : (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')).map(f => content('podcasts', f)) : []);
files.forEach(p => {
  if (!fs.existsSync(p)) { console.log(`ERROR: ${path.relative(ROOT, p)} が存在しない`); process.exitCode = 1; return; }
  vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox);
});

const D = sandbox.window.DECK;
let errors = 0, warns = 0;
const err = (id, m) => { console.log(`  ERROR ${id}: ${m}`); errors++; };
const warn = (id, m) => { console.log(`  warn  ${id}: ${m}`); warns++; };
const len = s => [...String(s)].length;

// TTSに不向きな文字(「」・数字・%は可)
const FORBIDDEN = /[()（）\[\]【】<>*#/\\|@=+;:_~^{}→←↑↓■□●○◆★☆♪\n\t]|https?:|www\./;
const BANNED = ['モジュール', 'ユニット', 'スライド', '講義前', '要更新', 'TODO', 'プレースホルダ', '前回の', '次回'];

const targets = args.length ? args : Object.keys(D.podcasts);
for (const id of targets) {
  const p = D.podcasts[id];
  console.log(`\n=== ${id}`);
  if (!p) { err(id, 'definePodcast が無い'); continue; }
  if (!p.title) err(id, 'title が無い');
  const turns = p.turns || [];
  if (turns.length < 16 || turns.length > 36) err(id, `ターン数 ${turns.length}(16〜36)`);
  let total = 0, prevS = '', run = 0;
  turns.forEach((t, i) => {
    const tag = `${id} turn${i + 1}`;
    if (t.s !== 'A' && t.s !== 'B') err(tag, `話者が不正: ${t.s}`);
    const n = len(t.t);
    total += n;
    if (n < 6) warn(tag, `短すぎる(${n}字)`);
    if (n > 160) err(tag, `長すぎる(${n}字・上限160)`);
    const bad = String(t.t).match(FORBIDDEN);
    if (bad) err(tag, `TTS不適な文字: 「${bad[0]}」`);
    BANNED.forEach(w => { if (String(t.t).includes(w)) err(tag, `禁止語「${w}」`); });
    if (t.s === prevS) { run++; if (run >= 2) err(tag, '同じ話者が3連続'); }
    else { run = 0; prevS = t.s; }
  });
  if (total < 1600 || total > 2800) err(id, `合計 ${total}字(1,600〜2,800)`);
  console.log(`  ${turns.length}ターン / ${total}字(読み上げ目安 約${(total / 550).toFixed(1)}分)`);
}
console.log(`\n---- 結果: ${errors} errors / ${warns} warnings ----`);
process.exit(errors ? 1 : 0);
