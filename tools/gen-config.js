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
    background_color: b.pwaBg || b.bg || '#FFFFFF',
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
  const a = site.auth || {};
  const c = site.content || {};
  const owners = a.owners || [];
  return [
    '# tools/gen-config.js が site.config.js から生成する。直接編集しない',
    `OWNERS=${owners.join(',')}`,
    `AUTH_MODE=${a.mode || 'allowlist'}`,
    `AUTH_DOMAINS=${(a.domains || []).join(',')}`,
    `CONTENT_DIR=${c.root || 'content'}`,
    `AUDIO_DIR=${c.audioRoot || 'out/audio'}`,
    `PUBLIC_PATHS=${((site.landing || {}).publicPaths || []).join(',')}`,
    `CONTENT_BUCKET=${d.contentBucket || ''}`,
    `REGION=${d.region || 'asia-northeast1'}`,
    '',
  ].join('\n');
}

// rules文字列に安全に埋められるメールだけを許す。RFC上は引用符も合法だが、
// 現実に使われないうえ黙って壊れたrulesを吐くほうが危険なので拒否する
const SAFE_EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/* rules のオーナー判定行を差し替える。マーカーの外は1バイトも変えない */
function patchRules(text, owners) {
  const nb = text.split(MARK_BEGIN).length - 1;
  const ne = text.split(MARK_END).length - 1;
  if (nb > 1 || ne > 1) {
    throw new Error(`firestore.rules のマーカーが複数組ある(begin=${nb} end=${ne})。1組だけにすること`);
  }
  for (const o of owners) {
    if (!SAFE_EMAIL.test(o)) throw new Error(`オーナーのメールに使えない文字が含まれる: ${JSON.stringify(o)}`);
  }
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

/* firebase.json / firebase.protected.json のコンテンツ経路を content.root に追従させる。
   - rewrites: functionId 'content' への転送を <root>/** と <audioRoot>/** に張り直す
   - ignore:   同じ2経路を静的公開から除外する(ここが漏れると保護対象が素で配信される)
   それ以外のキー・順序・無関係なエントリは触らない */
function patchHosting(text, content, region) {
  const cfg = JSON.parse(text);
  const h = cfg.hosting;
  if (!h) throw new Error('firebase.json に hosting セクションがない');
  const root = (content && content.root) || 'content';
  const audio = (content && content.audioRoot) || 'out/audio';
  const wanted = [`/${root}/**`, `/${audio}/**`];

  const others = (h.rewrites || []).filter(r => !(r.function && r.function.functionId === 'content'));
  const contentRewrites = wanted.map(source => ({ source, function: { functionId: 'content', region } }));
  // content転送は他のrewriteより先(先勝ちのため、/lecture/** 等より前に置く)
  const apiIdx = others.findIndex(r => r.function && r.function.functionId === 'api');
  h.rewrites = apiIdx >= 0
    ? [...others.slice(0, apiIdx + 1), ...contentRewrites, ...others.slice(apiIdx + 1)]
    : [...contentRewrites, ...others];

  // 旧経路のignoreを落として新経路を入れる。音声はトップ階層ごと除外する
  const audioTop = audio.split('/')[0];
  const isContentIgnore = (v) => /^[\w.-]+\/\*\*$/.test(v) && !['functions/**', 'tools/**', 'tests/**',
    'docs/**', 'skills/**', 'node_modules/**'].includes(v);
  const keep = (h.ignore || []).filter(v => !isContentIgnore(v));
  h.ignore = [...keep, `${root}/**`, `${audioTop}/**`].filter((v, i, a) => a.indexOf(v) === i);
  return JSON.stringify(cfg, null, 2) + '\n';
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
    // 保護配信の経路。ここが content.root とズレると保護対象が静的公開される
    ...['firebase.json', 'firebase.protected.json']
      .filter((f) => fs.existsSync(path.join(ROOT, f)))
      .map((f) => ({
        file: f,
        want: patchHosting(fs.readFileSync(path.join(ROOT, f), 'utf8'), site.content,
          (site.deploy && site.deploy.region) || 'asia-northeast1'),
      })),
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

module.exports = { buildManifest, buildFunctionsEnv, patchRules, patchHosting, MARK_BEGIN, MARK_END };
if (require.main === module) main();
