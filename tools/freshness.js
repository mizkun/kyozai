#!/usr/bin/env node
/* ============================================================
   鮮度チェック — 普遍パートと時事パートの分離を機械管理する
   使い方:
     node tools/freshness.js            … 全ユニットの鮮度レポート
     node tools/freshness.js --months 6 … 経過6ヶ月以上を「要更新」判定(既定6)
     node tools/freshness.js --strict   … asOf無しの時事疑いを error 扱い(exit 1)

   仕組み:
   - スライド: asOf: 'YYYY-MM' を持つ = 時事パート(モデル名・価格・事例・規制など)
   - 教科書:   節(section)に asOf: 'YYYY-MM' を持つ = 時事パート
   - asOf が無い = 普遍パート(仕組み・数学・考え方)
   - asOf からの経過月数が閾値を超えたものを「要更新」として列挙する
   - asOf が無いのに時事語(年号・モデル名・金額)を含むものは「時点マーク漏れ疑い」
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { content } = require('./paths');
const sandbox = { window: { DECK: {
  registry: [], genres: [], slides: {}, scripts: {}, textbooks: {},
  defineSlides(id, s) { this.slides[id] = s; },
  defineScripts(id, m) { this.scripts[id] = m; },
  defineTextbook(id, tb) { this.textbooks[id] = tb; },
} } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(content('registry.js'), 'utf8'), sandbox);
['modules', 'textbooks'].forEach(dir => {
  const p = content(dir);
  if (fs.existsSync(p)) fs.readdirSync(p).filter(f => f.endsWith('.js'))
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(p, f), 'utf8'), sandbox));
});
const D = sandbox.window.DECK;

const args = process.argv.slice(2);
const STALE_MONTHS = args.includes('--months') ? +args[args.indexOf('--months') + 1] : 6;
const STRICT = args.includes('--strict');
const JSON_OUT = args.includes('--json');

const now = new Date();
const nowYM = now.getFullYear() * 12 + now.getMonth(); // 0-index月
const AS_OF_RE = /^20\d\d-(0[1-9]|1[0-2])$/;
function ageMonths(asOf) {
  const [y, m] = asOf.split('-').map(Number);
  return nowYM - (y * 12 + (m - 1));
}

// asOf無しの本文に含まれていたら「時事疑い」とみなす語
const VOLATILE_RE = /20(2[3-9]|3\d)年|GPT-\d|Claude|Gemini|Llama|DeepSeek|Qwen|Copilot|Sora|億ドル|万ドル|億円|万円|月額|市場規模/;

const flat = v => {
  if (v == null) return [];
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(flat);
  if (typeof v === 'object') return Object.values(v).flatMap(flat);
  return [];
};

let stale = [], suspects = [], badFormat = 0;
let nUniv = 0, nDated = 0;
if (!JSON_OUT) console.log(`基準日: ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')} / 要更新の閾値: ${STALE_MONTHS}ヶ月\n`);

for (const r of D.registry) {
  const rows = [];
  (D.slides[r.id] || []).forEach(sl => {
    if (sl.asOf != null) {
      if (!AS_OF_RE.test(String(sl.asOf))) { console.log(`  ERROR ${sl.id}: asOf の形式が不正(YYYY-MM): ${sl.asOf}`); badFormat++; return; }
      nDated++;
      const age = ageMonths(sl.asOf);
      rows.push(`    [時事] ${sl.id} asOf ${sl.asOf}(${age}ヶ月前)${age >= STALE_MONTHS ? ' ★要更新' : ''}`);
      if (age >= STALE_MONTHS) stale.push({ id: sl.id, kind: 'slide', unit: r.id, asOf: sl.asOf, age });
    } else {
      nUniv++;
      // 普遍のはずなのに時事語を含む → マーク漏れ疑い
      const texts = [sl.title, sl.msg, sl.point, ...flat(sl.body)].map(String);
      const hit = texts.map(t => t.match(VOLATILE_RE)).find(Boolean);
      if (hit) suspects.push({ id: sl.id, kind: 'slide', unit: r.id, hit: hit[0] });
    }
  });
  const tb = D.textbooks[r.id];
  (tb ? tb.sections : []).forEach((sec, si) => {
    const tag = `${r.id} 節${si + 1}「${sec.h}」`;
    if (sec.asOf != null) {
      if (!AS_OF_RE.test(String(sec.asOf))) { console.log(`  ERROR ${tag}: asOf の形式が不正(YYYY-MM): ${sec.asOf}`); badFormat++; return; }
      nDated++;
      const age = ageMonths(sec.asOf);
      rows.push(`    [時事] ${tag} asOf ${sec.asOf}(${age}ヶ月前)${age >= STALE_MONTHS ? ' ★要更新' : ''}`);
      if (age >= STALE_MONTHS) stale.push({ id: tag, kind: 'textbook', unit: r.id, asOf: sec.asOf, age });
    } else {
      nUniv++;
      const texts = flat(sec.body).map(String);
      const hit = texts.map(t => t.match(VOLATILE_RE)).find(Boolean);
      if (hit) suspects.push({ id: tag, kind: 'textbook', unit: r.id, hit: hit[0] });
    }
  });
  if (rows.length && !JSON_OUT) { console.log(`=== ${r.id} ${r.title || ''}`); rows.forEach(l => console.log(l)); }
}

if (JSON_OUT) {
  // process.exit()はパイプ先へのstdoutフラッシュを待たず出力が切れるため、書き切りを待ってから終える
  process.exitCode = badFormat ? 1 : 0;
  process.stdout.write(JSON.stringify({ base: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, staleMonths: STALE_MONTHS, universal: nUniv, dated: nDated, stale, suspects }, null, 1) + '\n');
  return;
}
console.log(`\n---- 集計 ----`);
console.log(`普遍パート: ${nUniv} / 時事パート(asOf付き): ${nDated}`);
console.log(`\n★要更新(${STALE_MONTHS}ヶ月以上経過): ${stale.length}件`);
stale.forEach(s => console.log(`  - ${s.id} (${s.kind}, asOf ${s.asOf}, ${s.age}ヶ月前)`));
console.log(`\n時点マーク漏れ疑い(asOf無しで時事語を含む): ${suspects.length}件`);
suspects.forEach(s => console.log(`  - ${s.id} (${s.kind}) 「${s.hit}」`));
process.exit(badFormat || (STRICT && suspects.length) ? 1 : 0);
