#!/usr/bin/env node
/* ============================================================
   コンテンツ保守DB(data/maintenance.json)の管理
   ユニットごとに「マスト更新間隔」と「最終監修日/最終変更日」を持ち、
   期限切れを機械的に洗い出す。content-update Skillの発注リストの正。

   使い方:
     node tools/maintenance.js --due            … 期限超過ユニット一覧(発注リスト)
     node tools/maintenance.js --due --json     … 同上をJSONで
     node tools/maintenance.js --summary        … 頻度クラス別の全体表
     node tools/maintenance.js --touch K,V --date 2026-07-10 [--changed K]
                                                … 監修日を記録(--changedは本文変更もあった分)
     node tools/maintenance.js --check          … registryとの過不足検査(health-check用)

   cadenceDays の目安:
     30  = 鮮度が命(モデル地図・料金・ベンチ・規制・政策)
     90  = 事例・実務(業界事例・職種活用・導入手法)
     180 = 概念中心(仕組み・原則。実例の固有名詞だけ古びる)
     null= 定期更新対象外(数学・ワーク等。構造変更時のみ)
   lastAudited は「変更なし」でも裏取りしたら更新する(監修の事実の記録)。
   ============================================================ */
'use strict';
const fs = require('fs');
const { content } = require('./paths');

const DB_PATH = content('maintenance.json');

function loadDb() {
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}
function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 1) + '\n');
}
function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}
/* 期限超過ユニット。today='YYYY-MM-DD' */
function dueUnits(db, today) {
  const out = [];
  for (const [id, u] of Object.entries(db.units)) {
    if (u.cadenceDays == null) continue;
    const elapsed = daysBetween(u.lastAudited, today);
    if (elapsed > u.cadenceDays) {
      out.push({ id, cadenceDays: u.cadenceDays, lastAudited: u.lastAudited, elapsed, overdueDays: elapsed - u.cadenceDays });
    }
  }
  return out.sort((a, b) => b.overdueDays - a.overdueDays);
}
/* 監修日を記録。opts.changed = 本文変更もあったID配列(lastChangedも更新) */
function touch(db, ids, date, opts = {}) {
  const changed = new Set(opts.changed || []);
  for (const id of ids) {
    if (!db.units[id]) throw new Error(`未知のユニットID: ${id}`);
    db.units[id].lastAudited = date;
    if (changed.has(id)) db.units[id].lastChanged = date;
  }
  for (const id of changed) {
    if (!db.units[id]) throw new Error(`未知のユニットID: ${id}`);
  }
  return db;
}
function registryIds() {
  const vm = require('vm');
  const sandbox = { window: { DECK: {} } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(content('registry.js'), 'utf8'), sandbox);
  return sandbox.window.DECK.registry.map(r => r.id);
}

module.exports = { loadDb, saveDb, dueUnits, touch, registryIds, DB_PATH };

/* ---------- CLI ---------- */
if (require.main === module) {
  const argv = process.argv.slice(2);
  const flag = n => argv.includes(n);
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const today = opt('--date', new Date().toISOString().slice(0, 10));
  const db = loadDb();

  if (flag('--check')) {
    const reg = new Set(registryIds());
    const dbIds = new Set(Object.keys(db.units));
    const missing = [...reg].filter(id => !dbIds.has(id));
    const extra = [...dbIds].filter(id => !reg.has(id));
    if (missing.length || extra.length) {
      if (missing.length) console.error('maintenance.jsonに無い:', missing.join(', '));
      if (extra.length) console.error('registryに無い:', extra.join(', '));
      process.exit(1);
    }
    console.log(`✓ maintenance.json: 全${dbIds.size}ユニット網羅`);
    process.exit(0);
  }

  if (flag('--touch')) {
    const ids = (opt('--touch', '') || '').split(',').map(s => s.trim()).filter(Boolean);
    const changed = (opt('--changed', '') || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!ids.length) { console.error('--touch ID1,ID2 が必要'); process.exit(1); }
    touch(db, ids, today, { changed });
    saveDb(db);
    console.log(`✓ ${ids.length}ユニットの lastAudited を ${today} に更新` + (changed.length ? `(うち変更あり: ${changed.join(', ')})` : ''));
    process.exit(0);
  }

  if (flag('--summary')) {
    const byClass = {};
    for (const [id, u] of Object.entries(db.units)) {
      const k = u.cadenceDays == null ? '対象外' : `${u.cadenceDays}日`;
      (byClass[k] = byClass[k] || []).push(id);
    }
    for (const [k, ids] of Object.entries(byClass).sort((a, b) => (parseInt(a[0]) || 9e9) - (parseInt(b[0]) || 9e9))) {
      console.log(`\n[${k}] ${ids.length}ユニット`);
      console.log('  ' + ids.join(' '));
    }
    const due = dueUnits(db, today);
    console.log(`\n基準日 ${today}: 期限超過 ${due.length}件`);
    process.exit(0);
  }

  // 既定 = --due
  const due = dueUnits(db, today);
  if (flag('--json')) { console.log(JSON.stringify(due, null, 1)); process.exit(0); }
  if (!due.length) { console.log(`✓ 期限超過なし(基準日 ${today})`); process.exit(0); }
  console.log(`期限超過 ${due.length}件(基準日 ${today}):`);
  for (const d of due) {
    console.log(`  ${d.id.padEnd(8)} 間隔${String(d.cadenceDays).padStart(3)}日 / 最終監修 ${d.lastAudited}(${d.elapsed}日前・${d.overdueDays}日超過)`);
  }
}
