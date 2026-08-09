#!/usr/bin/env node
/* ============================================================
   音声解説スクリプトのエクスポート(TTS用・ElevenLabs前提)
   使い方: node tools/export-scripts.js [ID ...](省略時は全ユニット)
   出力: out/scripts/<ID>.json
     { unit, name, items: [{ key, title, text }] }  ※再生順(cover→スライド順)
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
const scriptsDir = content('scripts');
if (fs.existsSync(scriptsDir)) {
  fs.readdirSync(scriptsDir).filter(f => f.endsWith('.js'))
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(scriptsDir, f), 'utf8'), sandbox));
}

const D = sandbox.window.DECK;
const regById = {};
D.registry.forEach(r => { regById[r.id] = r; });

const outDir = path.join(ROOT, 'out/scripts');
fs.mkdirSync(outDir, { recursive: true });

const targets = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(D.scripts);
let files = 0;
for (const id of targets) {
  const sc = D.scripts[id], slides = D.slides[id], reg = regById[id];
  if (!sc || !slides) { console.log(`skip ${id}(scripts/slides無し)`); continue; }
  const items = [];
  if (sc.cover) items.push({ key: 'cover', title: reg ? reg.name : id, text: sc.cover });
  slides.forEach(sl => { if (sc[sl.id]) items.push({ key: sl.id, title: typeof sl.title === 'string' ? sl.title : Object.values(sl.title)[0], text: sc[sl.id] }); });
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({ unit: id, name: reg ? reg.name : id, items }, null, 2));
  files++;
}
console.log(`exported ${files} units → out/scripts/`);
