#!/usr/bin/env node
/* ============================================================
   site.config.js から生成物を作る
     manifest.json      … PWAマニフェスト(名前・色・言語)
     functions/.env     … Cloud Functions の OWNERS / CONTENT_BUCKET / REGION
     firestore.rules    … オーナー判定行(マーカーの間だけ)
   使い方: node tools/gen-config.js [--check]
     --check … 生成物が設定と食い違っていれば非ゼロ終了(CI・health-check用)
   設定を変えたら必ず実行する。deploy.sh が先頭で自動実行する。
   テスト: node tests/gen-config.test.js
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MARK_BEGIN = '// >>> gen-config: owners (このマーカー間は tools/gen-config.js が生成する)';
const MARK_END = '// <<< gen-config: owners';

function buildManifest(site) {
  const b = site.brand || {};
  return {
    name: site.name,
    short_name: site.shortName || site.name,
    description: site.description || '',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: b.bg || '#FFFFFF',
    theme_color: b.accent || '#000000',
    lang: site.lang || 'ja',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
}

function buildFunctionsEnv(site) {
  const d = site.deploy || {};
  const owners = (site.auth && site.auth.owners) || [];
  return [
    '# tools/gen-config.js が site.config.js から生成する。直接編集しない',
    `OWNERS=${owners.join(',')}`,
    `CONTENT_BUCKET=${d.contentBucket || ''}`,
    `REGION=${d.region || 'asia-northeast1'}`,
    '',
  ].join('\n');
}

/* rules のオーナー判定行を差し替える。マーカーの外は1バイトも変えない */
function patchRules(text, owners) {
  const b = text.indexOf(MARK_BEGIN);
  const e = text.indexOf(MARK_END);
  if (b < 0 || e < 0 || e < b) throw new Error('firestore.rules にマーカーが見つからない');
  // マーカー行のインデントを踏襲する
  const lineStart = text.lastIndexOf('\n', b) + 1;
  const indent = text.slice(lineStart, b);
  const body = owners.length
    ? owners.map(o => `${indent}request.auth.token.email == '${o}' ||`).join('\n')
    : `${indent}false ||`;
  return text.slice(0, b) + MARK_BEGIN + '\n' + body + '\n' + indent + text.slice(e);
}

function main() {
  const site = require(path.join(ROOT, 'site.config.js'));
  const check = process.argv.includes('--check');
  const results = [];

  const targets = [
    {
      file: 'manifest.json',
      want: JSON.stringify(buildManifest(site), null, 2) + '\n',
    },
    {
      file: 'functions/.env',
      want: buildFunctionsEnv(site),
    },
    {
      file: 'firestore.rules',
      want: patchRules(fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8'),
        (site.auth && site.auth.owners) || []),
    },
  ];

  for (const t of targets) {
    const p = path.join(ROOT, t.file);
    const cur = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    if (cur === t.want) { results.push(`  = ${t.file}`); continue; }
    if (check) { results.push(`  ✗ ${t.file} が site.config.js と食い違っている`); continue; }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, t.want);
    results.push(`  ✓ ${t.file} を更新`);
  }

  const bad = results.filter(r => r.includes('✗'));
  console.log(results.join('\n'));
  if (bad.length) {
    console.error('→ node tools/gen-config.js を実行して同期すること');
    process.exit(1);
  }
}

module.exports = { buildManifest, buildFunctionsEnv, patchRules, MARK_BEGIN, MARK_END };
if (require.main === module) main();
