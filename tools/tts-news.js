#!/usr/bin/env node
/* ============================================================
   週次AIニュースPodcastの音声生成
   入力: コンテンツルート(site.config.js の content.root・既定 data)の news/index.js + news/{issue}.js
         (window.DECK.newsEpisode)
   出力: 音声ルート(同 content.audioRoot・既定 out/audio)の news/latest.mp3(最新号のみ)と news/{week}.mp3
   声: ELEVENLABS_VOICE_A(聞き手)/ ELEVENLABS_VOICE_B(解説)— Podcastと同じ
   使い方: node tools/tts-news.js [--issue 2026-07-06]
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { ROOT, content, audio } = require('./paths');
const env = {};
try {
  fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').forEach(l => {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  });
} catch (e) {}
const KEY = env.ELEVENLABS_API_KEY;
if (!KEY) { console.error('❌ .env に ELEVENLABS_API_KEY がありません'); process.exit(1); }
const VOICE_A = env.ELEVENLABS_VOICE_A || '21m00Tcm4TlvDq8ikWAM';
const VOICE_B = env.ELEVENLABS_VOICE_B || 'T7yYq3WpB94yAuOXraRi';
const V3_TAG = env.ELEVENLABS_V3_TAG ?? '[excited]';

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : '';
}
function runJs(file, sandbox) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
}
function loadEpisode() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  const indexFile = content('news', 'index.js');
  if (!fs.existsSync(indexFile)) {
    runJs(content('news', 'latest.js'), sandbox);
    return { ep: sandbox.window.DECK && sandbox.window.DECK.newsEpisode, latest: true };
  }
  runJs(indexFile, sandbox);
  const D = sandbox.window.DECK || {};
  const wanted = argValue('--issue') || D.latestNewsIssue;
  const issue = (D.newsIssues || []).find(i => i.id === wanted) || (D.newsIssues || [])[0];
  if (!issue) return { ep: null, latest: false };
  runJs(path.join(ROOT, issue.src), sandbox);
  return { ep: sandbox.window.DECK && sandbox.window.DECK.newsEpisode, latest: issue.id === D.latestNewsIssue };
}
const loaded = loadEpisode();
const ep = loaded.ep;
if (!ep || !ep.turns || !ep.turns.length) { console.error('❌ ニュース号に turns がありません'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function post(url, body) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const text = await res.text();
    if (res.status === 429 || res.status >= 500) {
      console.log(`  … HTTP ${res.status}、${2 * attempt}s待って再試行(${attempt}/5)`);
      await sleep(2000 * attempt);
      continue;
    }
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  throw new Error('再試行の上限に達しました');
}

(async () => {
  const total = ep.turns.reduce((a, t) => a + [...t.t].length, 0);
  console.log(`=== ${ep.week} ${ep.title}(${ep.turns.length}ターン/${total}字)`);
  const inputs = ep.turns.map(t => ({
    text: (V3_TAG ? V3_TAG + ' ' : '') + t.t,
    voice_id: t.s === 'A' ? VOICE_A : VOICE_B,
  }));
  const buf = await post('https://api.elevenlabs.io/v1/text-to-dialogue?output_format=mp3_44100_128',
    { inputs, model_id: 'eleven_v3' });
  const outDir = audio('news');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${ep.week}.mp3`);
  fs.writeFileSync(outFile, buf);
  if (loaded.latest) fs.writeFileSync(path.join(outDir, 'latest.mp3'), buf);
  console.log(`生成完了 ${(buf.length / 1024 / 1024).toFixed(1)}MB → ${path.relative(ROOT, outFile)}` + (loaded.latest ? '(+latest.mp3)' : ''));
})().catch(e => { console.error(`❌ ${e.message}`); process.exit(1); });
