#!/usr/bin/env node
/* ============================================================
   一括更新パイプライン(docs/update-runbook.md の自動化)
   使い方:
     node tools/update-all.js                 … stale(6ヶ月経過)を全部更新→lint→デプロイ
     node tools/update-all.js --dry-run       … 対象の一覧と発注計画だけ表示(何もしない)
     node tools/update-all.js --months 3      … 3ヶ月経過で対象にする
     node tools/update-all.js --units K,AG    … 対象ユニットを絞る
     node tools/update-all.js --limit 5       … 一度に回すユニット数の上限(既定10)
     node tools/update-all.js --model sonnet  … 更新エージェントのモデル(既定sonnet)
     node tools/update-all.js --include-suspects … asOf無しの時事疑いも対象に含める
     node tools/update-all.js --no-deploy     … 最後のfirebase deployを省略
     node tools/update-all.js --no-tts        … 音声の再生成を省略
   前提: claude CLI(ログイン済み)。更新エージェントがWebで裏取りしてファイルを直す。
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const { ROOT, content, audio } = require('./paths');
const rel = p => path.relative(ROOT, p); // 画面・発注プロンプトに出すときはルート相対に戻す
const args = process.argv.slice(2);
const flag = n => args.includes(n);
const opt = (n, dflt) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : dflt; };

const MONTHS = opt('--months', '6');
const MODEL = opt('--model', 'sonnet');
const LIMIT = +opt('--limit', '10');
const ONLY = opt('--units', '').split(',').map(s => s.trim()).filter(Boolean);
const LOG_DIR = path.join(ROOT, '.update-logs'); // 先頭ドット=firebaseのignore対象
const STAMP = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

const sh = (cmd, cmdArgs, opts = {}) =>
  spawnSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });

/* ---------- 1. 対象の洗い出し ---------- */
const fresh = JSON.parse(execFileSync('node', ['tools/freshness.js', '--json', '--months', MONTHS], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
let items = [...fresh.stale];
if (flag('--include-suspects')) items = items.concat(fresh.suspects.map(s => ({ ...s, suspect: true })));
if (ONLY.length) items = items.filter(it => ONLY.includes(it.unit));

const byUnit = {};
items.forEach(it => { (byUnit[it.unit] = byUnit[it.unit] || []).push(it); });
const units = Object.keys(byUnit).slice(0, LIMIT);
const dropped = Object.keys(byUnit).length - units.length;

if (!units.length) {
  console.log(`✓ 更新対象なし(stale ${fresh.stale.length}件 / 閾値${MONTHS}ヶ月)。全て最新です。`);
  process.exit(0);
}
console.log(`対象: ${units.length}ユニット(${items.length}項目 / 閾値${MONTHS}ヶ月${dropped > 0 ? ` / --limitで${dropped}ユニット持ち越し` : ''})`);
units.forEach(u => console.log(`  ${u}: ${byUnit[u].map(it => `${it.id}[${it.kind}${it.asOf ? ' ' + it.asOf : ''}]`).join(' ')}`));

if (flag('--dry-run')) { console.log('\n(--dry-run のためここまで)'); process.exit(0); }
fs.mkdirSync(LOG_DIR, { recursive: true });

/* ---------- 2. ユニット単位で更新エージェントに発注 ---------- */
const unitFiles = u => ['modules', 'textbooks', 'scripts', 'podcasts']
  .map(d => content(d, `${u}.js`)).filter(fs.existsSync);
const hashOf = p => { try { return require('crypto').createHash('md5').update(fs.readFileSync(p)).digest('hex'); } catch (e) { return null; } };

const buildPrompt = (u, list) => `ユニット ${u} の時事コンテンツを最新化する。対象: ${list.map(it => `${it.id}(${it.kind}${it.asOf ? `, asOf ${it.asOf}` : ', asOf無し・時事疑い'})`).join(' / ')}

手順(docs/update-runbook.md 準拠):
1. 対象ファイルは ${rel(content('modules', `${u}.js`))}(スライド)・${rel(content('textbooks', `${u}.js`))}(教科書)・${rel(content('scripts', `${u}.js`))}(音声原稿)・${rel(content('podcasts', `${u}.js`))}(Podcast)。まず対象項目を読む。
2. 各項目の sources / note のURLをWebFetchし、記述が現状と一致するか裏取りする。リンク切れならWebSearchで公式の後継ページを探す(見つからなければ記述を保守化)。
3. 変わっていない → 変更せず asOf も据え置き。
4. 変わっていた → 本文を新しい事実に更新し、sources を新URL(WebFetchで実在確認済み)に差し替え、asOf を新しい情報の時点に繰り上げる。発表は「開始すると発表」のように出典の時点より強い断定をしない。
5. 数値・固有名詞を更新したら、スライド⇔音声原稿⇔教科書⇔Podcastの4面で同じ内容になっているか横断確認して揃える。
6. 禁止: 捏造・匿名事例(「ある会社」等)・講師個人固有の話題。実名と一次情報のみ。学習者に見える面に制作メモを書かない。
7. 完了条件: node tools/lint.js ${u} と node tools/tb-lint.js ${u} と node tools/script-lint.js と node tools/podcast-lint.js が全て0 errors。
8. 最後に、項目ごとに {変更なし | 更新(旧→新の要点) | 出典消失で保守化} の一覧だけを簡潔に報告する。`;

const ALLOWED = 'Read,Glob,Grep,Edit,Write,WebFetch,WebSearch,Bash(node tools/*)';
const results = [];

for (const u of units) {
  const before = Object.fromEntries(unitFiles(u).map(p => [p, hashOf(p)]));
  process.stdout.write(`\n=== ${u}(${byUnit[u].length}項目)更新中… `);
  const t0 = Date.now();
  const r = sh('claude', ['--model', MODEL, '-p', buildPrompt(u, byUnit[u]),
    '--allowedTools', ALLOWED, '--permission-mode', 'acceptEdits'], { timeout: 20 * 60 * 1000 });
  const log = path.join(LOG_DIR, `${STAMP}-${u}.log`);
  fs.writeFileSync(log, `${r.stdout || ''}\n--- stderr ---\n${r.stderr || ''}`);
  const changed = unitFiles(u).filter(p => hashOf(p) !== before[p]);
  const min = ((Date.now() - t0) / 60000).toFixed(1);

  // 検証: 構文 + ユニットlint
  let ok = r.status === 0;
  for (const p of changed) if (sh('node', ['--check', p]).status !== 0) ok = false;
  if (sh('node', ['tools/lint.js', u]).status !== 0) ok = false;
  if (fs.existsSync(content('textbooks', `${u}.js`)) &&
      sh('node', ['tools/tb-lint.js', u]).status !== 0) ok = false;

  // 音声の再生成(原稿が変わっていて、生成済み音声がある場合のみ)
  let tts = '';
  if (!flag('--no-tts') && ok) {
    if (changed.some(p => p.includes('/scripts/')) && fs.existsSync(audio(u))) {
      sh('node', ['tools/export-scripts.js']);
      const t = sh('node', ['tools/tts.js', u, '--force'], { timeout: 20 * 60 * 1000 });
      tts += t.status === 0 ? 'ナレーション再生成 ' : 'ナレーション再生成失敗 ';
    }
    if (changed.some(p => p.includes('/podcasts/')) && fs.existsSync(audio('podcast', `${u}.mp3`))) {
      const t = sh('node', ['tools/tts-podcast.js', u], { timeout: 20 * 60 * 1000 });
      tts += t.status === 0 ? 'Podcast再生成' : 'Podcast再生成失敗';
    }
  }
  console.log(`${ok ? '✓' : '✗'} ${min}分 / 変更 ${changed.length}ファイル ${tts}(log: ${rel(log)})`);
  results.push({ unit: u, ok, changed: changed.map(rel), tts });
}

/* ---------- 3. 仕上げ: 全体lint → freshness → デプロイ ---------- */
console.log('\n=== 仕上げ検証 ===');
let allOk = results.every(x => x.ok);
for (const [tool, a] of [['lint.js', []], ['tb-lint.js', []], ['script-lint.js', []], ['podcast-lint.js', []]]) {
  const r = sh('node', [`tools/${tool}`, ...a]);
  const line = (r.stdout || '').trim().split('\n').pop();
  console.log(`  ${tool}: ${line}`);
  if (r.status !== 0) allOk = false;
}
const after = JSON.parse(execFileSync('node', ['tools/freshness.js', '--json', '--months', MONTHS], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
console.log(`  freshness: stale ${fresh.stale.length} → ${after.stale.length}`);

const anyChange = results.some(x => x.changed.length);
if (!flag('--no-deploy') && allOk && anyChange) {
  console.log('\n=== デプロイ ===');
  const d = sh('firebase', ['deploy', '--only', 'hosting'], { stdio: 'inherit', timeout: 10 * 60 * 1000 });
  if (d.status !== 0) allOk = false;
} else if (!anyChange) {
  console.log('\n変更ファイルなし(全項目「変わっていない」判定)— デプロイ省略');
} else if (!allOk) {
  console.log('\n⚠ 失敗ユニットあり — デプロイ見送り。ログを確認して該当ユニットだけ --units で再実行を');
}

console.log('\n==== サマリ ====');
results.forEach(x => console.log(`  ${x.ok ? '✓' : '✗'} ${x.unit}: ${x.changed.length ? x.changed.join(', ') : '変更なし'} ${x.tts}`));
if (dropped > 0) console.log(`  (未処理 ${dropped}ユニットあり — もう一度実行すると続きから)`);
process.exit(allOk ? 0 : 1);
