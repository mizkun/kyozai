#!/usr/bin/env node
/* ============================================================
   新ユニット追加の足場づくり
   使い方:
     node tools/new-unit.js BM --genre "用語とニュース解読" --name "主要ベンチマーク一覧" \
       --lead "1行リード" [--levels 1,2,3] [--update 高] [--after E4]
   やること:
     1. registry.js に登録(--after のユニットの直後。無指定は末尾)
     2. modules/{ID}.js と scripts/{ID}.js の最小スタブを生成
     3. 教科書の存在索引(tb-index.js)を更新
     4. あとの執筆手順(チェックリスト)を表示
   教科書(textbooks/)とPodcast(podcasts/)は執筆時に作る(スタブ不要)
   ページ側は js/loader.js・js/content-load.js が動的に読むので、HTMLへのタグ追加は不要。
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const { ROOT, content } = require('./paths');
const rel = p => path.relative(ROOT, p); // 画面に出すときはルート相対に戻す

const argv = process.argv.slice(2);
const id = argv[0];
const opt = (name, dflt) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : dflt;
};
if (!id || id.startsWith('--')) { console.error('使い方: node tools/new-unit.js <ID> --genre <ジャンル> --name <名前> --lead <リード> [--levels 1,2,3] [--update 高] [--after <既存ID>]'); process.exit(1); }
const genre = opt('genre'), name = opt('name'), lead = opt('lead', '');
const levels = (opt('levels', '1,2,3')).split(',').map(Number);
const update = opt('update', '低');
const after = opt('after');
if (!genre || !name) { console.error('--genre と --name は必須'); process.exit(1); }

const regPath = content('registry.js');
let reg = fs.readFileSync(regPath, 'utf8');
if (new RegExp(`id:\\s*'${id}'`).test(reg)) { console.error(`❌ ID「${id}」は registry に既に存在します`); process.exit(1); }
const genres = (reg.match(/genres\s*=?\s*\[([^\]]*)\]/) || [])[1] || '';
if (!genres.includes(`'${genre}'`) && !reg.includes(`'${genre}'`)) {
  console.error(`⚠ ジャンル「${genre}」が genres に見当たりません。registry の genres 配列に追加してください`);
}

const entry = `  { id: '${id}', genre: '${genre}', name: '${name}', lead: '${lead}', levels: [${levels.join(', ')}], update: '${update}' },`;
if (after) {
  const re = new RegExp(`(\\{[^{}]*id:\\s*'${after}'[^{}]*\\},)`);
  if (!re.test(reg)) { console.error(`❌ --after の「${after}」が registry に見つかりません`); process.exit(1); }
  reg = reg.replace(re, `$1\n${entry}`);
} else {
  reg = reg.replace(/(\n\];)/, `\n${entry}$1`);
}
fs.writeFileSync(regPath, reg);
console.log(`✅ registry に ${id} を追加(${after ? after + 'の直後' : '末尾'})`);

// modules スタブ(lintが通る最小1枚)
const modPath = content('modules', `${id}.js`);
if (!fs.existsSync(modPath)) {
  fs.writeFileSync(modPath, `/* ============================================================
   ${id}. ${name}
   構成: (執筆時にここへ設計を書く)
   ============================================================ */
window.DECK.defineSlides('${id}', [
  {
    id: '${id}-1',
    title: '${name}',
    msg: 'このユニットは執筆中です',
    body: { plist: ['執筆中'] },
    point: '執筆中',
    note: 'スタブ。tools/new-unit.js が生成。執筆時に置き換える',
  },
]);
`);
  console.log(`✅ ${rel(modPath)}(スタブ)`);
}

// scripts スタブ
const scrPath = content('scripts', `${id}.js`);
if (!fs.existsSync(scrPath)) {
  fs.writeFileSync(scrPath, `window.DECK.defineScripts('${id}', {
  cover: 'ここからは${name}を見ていきます。このユニットの原稿は執筆中です。しばらくお待ちください。',
  '${id}-1': 'この原稿は執筆中です。ユニットの完成までしばらくお待ちください。この文はスタブとして機能します。',
});
`);
  console.log(`✅ ${rel(scrPath)}(スタブ)`);
}

// HTMLへのタグ列挙は廃止(js/loader.js・js/content-load.jsが動的ロード)。存在索引だけ更新する
require('child_process').execSync(`node ${path.join(__dirname, 'gen-tb-index.js')}`, { stdio: 'inherit' });

console.log(`
---- 次の手順(執筆) ----
1. スライド:   docs/slide-spec.md に従い ${rel(modPath)} を執筆 → node tools/lint.js ${id}
2. 音声原稿:   docs/narration-spec.md に従い ${rel(scrPath)} → node tools/script-lint.js ${id}
3. 教科書:     docs/textbook-spec.md に従い ${rel(content('textbooks', `${id}.js`))} → node tools/tb-lint.js ${id}
              (作成後 node tools/gen-tb-index.js — deploy.shでも自動実行)
4. Podcast:    docs/podcast-spec.md に従い ${rel(content('podcasts', `${id}.js`))} → node tools/podcast-lint.js ${id}
5. 時事なら:   スライド/節に asOf: 'YYYY-MM' → node tools/freshness.js で確認
6. 事例なら:   sources: [{label, url}](URLはWebFetchで実在確認)
7. 仕上げ:     全lint → デプロイ(firebase deploy --only hosting)
`);
