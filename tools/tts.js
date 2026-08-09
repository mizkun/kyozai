#!/usr/bin/env node
/* ============================================================
   ElevenLabs TTS パイプライン — 音声解説スクリプトをmp3化する
   使い方:
     node tools/tts.js A          … ユニットAだけ生成
     node tools/tts.js A B C1    … 複数ユニット
     node tools/tts.js --all     … 全ユニット
     オプション: --limit N(先頭N本だけ) --force(既存mp3を作り直す)
   入力: out/scripts/{UNIT}.json(tools/export-scripts.js の出力)
   出力: 音声ルート(site.config.js の content.audioRoot・既定 out/audio)/{UNIT}/{連番}-{key}.mp3
   設定: .env
     ELEVENLABS_API_KEY=必須
     ELEVENLABS_VOICE_ID=任意(既定: Adam。ElevenLabsのVoicesで好みの声のIDをコピーして指定)
     ELEVENLABS_MODEL=任意(既定: eleven_multilingual_v2。eleven_turbo_v2_5なら文字単価が約半分)
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');

const { ROOT, audio } = require('./paths');

// .env を読む
const env = {};
try {
  fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').forEach(l => {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  });
} catch (e) {}
const KEY = env.ELEVENLABS_API_KEY;
if (!KEY) { console.error('❌ .env に ELEVENLABS_API_KEY がありません'); process.exit(1); }
const VOICE = process.env.ELEVENLABS_VOICE_ID || env.ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB';
const MODEL = process.env.ELEVENLABS_MODEL || env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
// v3系は previous_text/next_text 未対応(400 unsupported_model が返る)ため付けない
const CTX_OK = !MODEL.startsWith('eleven_v3');

const argv = process.argv.slice(2);
const args = [];
const flags = [];
let LIMIT = Infinity;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--limit') { LIMIT = +argv[++i] || 1; flags.push('--limit'); continue; }
  (argv[i].startsWith('--') ? flags : args).push(argv[i]);
}
const FORCE = flags.includes('--force');

const scriptsDir = path.join(ROOT, 'out/scripts');
const units = flags.includes('--all')
  ? fs.readdirSync(scriptsDir).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''))
  : args;
if (!units.length) { console.error('使い方: node tools/tts.js <UNIT...> | --all [--limit N] [--force]'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 声の性格(.envで上書き可)。塾講師トーン: 抑揚と勢いを出すため stability低め・style高め
const VS = {
  stability: +(env.ELEVENLABS_STABILITY || 0.35),
  similarity_boost: +(env.ELEVENLABS_SIMILARITY || 0.75),
  style: +(env.ELEVENLABS_STYLE || 0.4),
  use_speaker_boost: true,
};

// v3用: 音声タグ(冒頭に付けて感情・энергия演出。[excited]等)と安定度(0=Creative/0.5=Natural/1=Robust)
const V3_TAG = process.env.ELEVENLABS_V3_TAG ?? env.ELEVENLABS_V3_TAG ?? '[excited]';
const V3_STABILITY = +(process.env.ELEVENLABS_V3_STABILITY ?? env.ELEVENLABS_V3_STABILITY ?? 0.5);
const V3_SPEED = +(process.env.ELEVENLABS_V3_SPEED ?? env.ELEVENLABS_V3_SPEED ?? 1.0);

// 「1人が通しで話している」連続性: 前後スライドの本文(previous_text/next_text)と、
// 直前クリップの request-id(previous_request_ids)を渡してプロソディを繋ぐ(v2系のみ)
async function tts(text, ctx = {}) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const payload = MODEL.startsWith('eleven_v3')
      ? { text: (V3_TAG ? V3_TAG + ' ' : '') + text, model_id: MODEL, voice_settings: { stability: V3_STABILITY, speed: V3_SPEED } }
      : { text, model_id: MODEL, voice_settings: VS };
    if (CTX_OK && ctx.prevText) payload.previous_text = ctx.prevText.slice(-280);
    if (CTX_OK && ctx.nextText) payload.next_text = ctx.nextText.slice(0, 280);
    if (CTX_OK && ctx.prevIds && ctx.prevIds.length) payload.previous_request_ids = ctx.prevIds.slice(-3);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      return { buf: Buffer.from(await res.arrayBuffer()), requestId: res.headers.get('request-id') };
    }
    const body = await res.text();
    if (res.status === 401 || res.status === 403) {
      throw new Error(`認証/権限エラー(HTTP ${res.status}): ${body.slice(0, 200)}`);
    }
    if (res.status === 422 || res.status === 400) {
      // 一部モデルは continuity パラメータ未対応 — 外して1回だけ素で再試行
      if (ctx.prevText || ctx.prevIds) { ctx = {}; continue; }
      throw new Error(`リクエスト不正(HTTP ${res.status}): ${body.slice(0, 200)}`);
    }
    // 429/5xx はバックオフして再試行
    const wait = 2000 * attempt;
    console.log(`  … HTTP ${res.status}、${wait / 1000}s待って再試行(${attempt}/5)`);
    await sleep(wait);
  }
  throw new Error('再試行の上限に達しました');
}

(async () => {
  let done = 0, skipped = 0, chars = 0;
  console.log(`voice=${VOICE} / model=${MODEL}`);
  for (const unit of units) {
    const p = path.join(scriptsDir, `${unit}.json`);
    if (!fs.existsSync(p)) { console.log(`ERROR: ${p} が無い(先に node tools/export-scripts.js)`); continue; }
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    const outDir = audio(unit);
    fs.mkdirSync(outDir, { recursive: true });
    console.log(`\n=== ${unit} ${j.name || ''}(${j.items.length}本)`);
    let n = 0;
    const prevIds = []; // ユニット内で音声を継ぎ合わせる
    for (let i = 0; i < j.items.length; i++) {
      if (n >= LIMIT) break;
      const it = j.items[i];
      const file = path.join(outDir, `${it.key}.mp3`);
      if (!FORCE && fs.existsSync(file) && fs.statSync(file).size > 0) { skipped++; prevIds.length = 0; continue; }
      process.stdout.write(`  ${path.basename(file)}(${[...it.text].length}字)… `);
      const ctx = {
        prevText: i > 0 ? j.items[i - 1].text : '',
        nextText: i < j.items.length - 1 ? j.items[i + 1].text : '',
        prevIds: [...prevIds],
      };
      const { buf, requestId } = await tts(it.text, ctx);
      if (requestId) prevIds.push(requestId);
      fs.writeFileSync(file, buf);
      console.log(`${(buf.length / 1024).toFixed(0)}KB`);
      done++; n++; chars += [...it.text].length;
      await sleep(400); // レート制限に優しく
    }
  }
  console.log(`\n---- 生成 ${done}本 / スキップ(既存) ${skipped}本 / 消費 約${chars.toLocaleString()}文字 ----`);
})().catch(e => { console.error(`\n❌ ${e.message}`); process.exit(1); });
