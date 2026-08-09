#!/usr/bin/env node
/* ============================================================
   Podcast対話スクリプト → mp3(2ボイスの掛け合い)
   使い方:
     node tools/tts-podcast.js B        … 1章生成
     node tools/tts-podcast.js --all    … 全章
     オプション: --force(既存を作り直す)
   入力: コンテンツルート(site.config.js の content.root・既定 data)/podcasts/{ID}.js
   出力: 音声ルート(同 content.audioRoot・既定 out/audio)/podcast/{ID}.mp3
   設定: .env
     ELEVENLABS_API_KEY=必須
     ELEVENLABS_VOICE_A=ナビ役の声(既定: Rachel)
     ELEVENLABS_VOICE_B=解説役の声(既定: ELEVENLABS_VOICE_ID と同じ)
     ELEVENLABS_MODEL=既定 eleven_v3
   まず text-to-dialogue API(自然な掛け合い)を試し、権限が無ければ
   1ターンずつ text-to-speech で生成して ffmpeg で結合する。
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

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
const VOICE_B = env.ELEVENLABS_VOICE_B || env.ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB';
const MODEL = env.ELEVENLABS_MODEL || 'eleven_v3';

// podcasts を読む
const sandbox = { window: { DECK: { podcasts: {}, definePodcast(id, p) { this.podcasts[id] = p; } } } };
vm.createContext(sandbox);
const dir = content('podcasts');
fs.readdirSync(dir).filter(f => f.endsWith('.js'))
  .forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox));
const PODS = sandbox.window.DECK.podcasts;

const argv = process.argv.slice(2);
const FORCE = argv.includes('--force');
const units = argv.includes('--all') ? Object.keys(PODS) : argv.filter(a => !a.startsWith('--'));
if (!units.length) { console.error('使い方: node tools/tts-podcast.js <ID...> | --all [--force]'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
let dialogueOK = null; // null=未判定 / true / false(権限なし→フォールバック)

async function post(url, body) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const text = await res.text();
    const e = new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    e.status = res.status;
    if (res.status === 429 || res.status >= 500) {
      console.log(`  … HTTP ${res.status}、${2 * attempt}s待って再試行(${attempt}/5)`);
      await sleep(2000 * attempt);
      continue;
    }
    throw e;
  }
  throw new Error('再試行の上限に達しました');
}

// v3音声タグ(各ターン冒頭に付けて明るさを演出。空文字で無効化)
const V3_TAG = process.env.ELEVENLABS_V3_TAG ?? env.ELEVENLABS_V3_TAG ?? '[excited]';

async function genDialogue(pod) {
  // v3 の text-to-dialogue(1コールで自然な掛け合い)
  const inputs = pod.turns.map(t => ({
    text: (V3_TAG ? V3_TAG + ' ' : '') + t.t,
    voice_id: t.s === 'A' ? VOICE_A : VOICE_B,
  }));
  return post('https://api.elevenlabs.io/v1/text-to-dialogue?output_format=mp3_44100_128',
    { inputs, model_id: 'eleven_v3' });
}

async function genPerTurn(pod, tmpDir) {
  fs.mkdirSync(tmpDir, { recursive: true });
  const parts = [];
  for (let i = 0; i < pod.turns.length; i++) {
    const t = pod.turns[i];
    const f = path.join(tmpDir, `${String(i).padStart(3, '0')}.mp3`);
    if (!fs.existsSync(f) || fs.statSync(f).size === 0) {
      const voice = t.s === 'A' ? VOICE_A : VOICE_B;
      const body = MODEL.startsWith('eleven_v3')
        ? { text: t.t, model_id: MODEL }
        : { text: t.t, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } };
      const buf = await post(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, body);
      fs.writeFileSync(f, buf);
      await sleep(350);
    }
    parts.push(f);
  }
  // ffmpegで結合
  const listFile = path.join(tmpDir, 'list.txt');
  fs.writeFileSync(listFile, parts.map(p => `file '${p}'`).join('\n'));
  const out = path.join(tmpDir, 'joined.mp3');
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', out], { stdio: 'pipe' });
  return fs.readFileSync(out);
}

(async () => {
  console.log(`voiceA=${VOICE_A} / voiceB=${VOICE_B} / model=${MODEL}`);
  const outDir = audio('podcast');
  fs.mkdirSync(outDir, { recursive: true });
  let done = 0, skipped = 0, chars = 0;
  for (const id of units) {
    const pod = PODS[id];
    if (!pod) { console.log(`ERROR: ${id} の definePodcast が無い`); continue; }
    const outFile = path.join(outDir, `${id}.mp3`);
    if (!FORCE && fs.existsSync(outFile) && fs.statSync(outFile).size > 0) { skipped++; continue; }
    const total = pod.turns.reduce((a, t) => a + [...t.t].length, 0);
    process.stdout.write(`=== ${id} ${pod.title}(${pod.turns.length}ターン/${total}字)… `);
    let buf = null;
    if (dialogueOK !== false) {
      try {
        buf = await genDialogue(pod);
        dialogueOK = true;
        console.log(`dialogue APIで生成 ${(buf.length / 1024 / 1024).toFixed(1)}MB`);
      } catch (e) {
        if (e.status === 401 || e.status === 403 || e.status === 404) {
          console.log(`dialogue API不可(${e.message.slice(0, 60)})→ ターン毎生成に切替`);
          dialogueOK = false;
        } else throw e;
      }
    }
    if (!buf) {
      buf = await genPerTurn(pod, audio('podcast', '.tmp', id));
      console.log(`  ターン毎生成+結合 ${(buf.length / 1024 / 1024).toFixed(1)}MB`);
    }
    fs.writeFileSync(outFile, buf);
    done++; chars += total;
  }
  console.log(`\n---- 生成 ${done}章 / スキップ ${skipped}章 / 消費 約${chars.toLocaleString()}文字 ----`);
})().catch(e => { console.error(`\n❌ ${e.message}`); process.exit(1); });
