/* コンテンツ保守DB(<content>/maintenance.json)とツールのテスト
   実行: node tests/maintenance.test.js
   仕様:
   - <content>/maintenance.json: { units: { <ID>: { cadenceDays, lastAudited, lastChanged, note? } } }
     cadenceDays = マスト更新間隔(日)。null = 定期更新の対象外(構造変更時のみ)
     lastAudited = 最後に監修した日(変更なしでも裏取りすれば更新)
     lastChanged = 最後に本文を変更した日
   - tools/maintenance.js が読み書きする。dueUnits(db, today) が期限超過を返す
   - registryの全ユニットを網羅していること(過不足なし)
*/
'use strict';
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const { content } = require('../tools/paths.js');
const { loadDb, dueUnits, touch } = require('../tools/maintenance.js');

// ---- DBの実在と形 ----
const db = loadDb();
assert.ok(db.units && typeof db.units === 'object', 'units マップがある');

// ---- registryとの完全一致 ----
const sandbox = { window: { DECK: {} } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(content('registry.js'), 'utf8'), sandbox);
const regIds = sandbox.window.DECK.registry.map(r => r.id);
const dbIds = Object.keys(db.units);
assert.deepStrictEqual(
  [...dbIds].sort(), [...regIds].sort(),
  'maintenance.json がregistryの全ユニットを過不足なく持つ'
);

// ---- 各エントリの形 ----
for (const [id, u] of Object.entries(db.units)) {
  assert.ok(u.cadenceDays === null || (Number.isInteger(u.cadenceDays) && u.cadenceDays > 0), `${id}: cadenceDaysは正整数かnull`);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(u.lastAudited), `${id}: lastAuditedはYYYY-MM-DD`);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(u.lastChanged), `${id}: lastChangedはYYYY-MM-DD`);
}

// ---- due計算(純関数・固定日付でテスト) ----
const fake = { units: {
  HOT:   { cadenceDays: 30,  lastAudited: '2026-06-01', lastChanged: '2026-06-01' },
  WARM:  { cadenceDays: 90,  lastAudited: '2026-05-01', lastChanged: '2026-01-01' },
  COLD:  { cadenceDays: 180, lastAudited: '2026-07-01', lastChanged: '2025-01-01' },
  NEVER: { cadenceDays: null, lastAudited: '2024-01-01', lastChanged: '2024-01-01' },
} };
// 2026-07-10時点: HOTは39日経過(30日超過=due)、WARMは70日(90日以内)、COLDは9日、NEVERは対象外
let due = dueUnits(fake, '2026-07-10');
assert.deepStrictEqual(due.map(d => d.id), ['HOT'], '期限超過のみ返す(nullは対象外)');
assert.ok(due[0].overdueDays === 9, `超過日数を持つ(got ${due[0].overdueDays})`);

// 88日後: WARMもdue(5/1+90=7/30<10/6)、COLDはまだ(7/1+180)
due = dueUnits(fake, '2026-10-06');
assert.deepStrictEqual(due.map(d => d.id).sort(), ['HOT', 'WARM'], '時間経過で増える');

// ---- touch(監査日の記録。changed=trueならlastChangedも) ----
const t1 = touch(structuredClone(fake), ['HOT', 'WARM'], '2026-07-10', { changed: ['HOT'] });
assert.strictEqual(t1.units.HOT.lastAudited, '2026-07-10');
assert.strictEqual(t1.units.HOT.lastChanged, '2026-07-10');
assert.strictEqual(t1.units.WARM.lastAudited, '2026-07-10');
assert.strictEqual(t1.units.WARM.lastChanged, '2026-01-01', '変更なしユニットのlastChangedは据え置き');
assert.throws(() => touch(structuredClone(fake), ['NOPE'], '2026-07-10', {}), /NOPE/, '未知IDはエラー');

// ---- 実DBの分布が妥当(全部同じ値のプレースホルダに退化していない) ----
// 教材が揃ってから意味を持つ検査。数本しか無い立ち上げ直後は対象外にする
if (dbIds.length >= 20) {
  const cadences = new Set(Object.values(db.units).map(u => u.cadenceDays));
  assert.ok(cadences.size >= 3, `頻度クラスが3種類以上ある(got ${[...cadences].join(',')})`);
}

console.log('maintenance: all tests passed');
