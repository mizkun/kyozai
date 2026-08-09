/* ============================================================
   コンテンツ保護ゲートウェイ(Cloud Functions v2)
   - /api/session : Firebase AuthのIDトークン → __sessionクッキー発行
                    (Firestore users/{uid}.role が member 以上のときだけ)
   - /api/logout  : クッキー破棄
   - /data/** , /out/audio/** : __session検証後にGCSからストリーム配信
     (音声はRange対応=206。未認証は401)
   注意: Firebase HostingがFunctionsへ転送するクッキーは「__session」のみ
   ============================================================ */
'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

admin.initializeApp();
setGlobalOptions({ region: process.env.REGION || 'asia-northeast1', maxInstances: 10 });

// 設定は site.config.js が正。tools/gen-config.js が functions/.env を生成する
const BUCKET = process.env.CONTENT_BUCKET || '';
const OWNERS = String(process.env.OWNERS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const AUTH_MODE = process.env.AUTH_MODE || 'allowlist';
const DOMAINS = String(process.env.AUTH_DOMAINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const { decideAllowed } = require('./authorize.js');
const SESSION_DAYS = 14;

// コンテンツと音声の置き場。site.config.js から tools/gen-config.js が .env に書く
const CONTENT_DIR = process.env.CONTENT_DIR || 'data';
const AUDIO_DIR = process.env.AUDIO_DIR || 'out/audio';
// 未ログインでも配信するもの(ログインページの実物デモが使う分のみ)。
// site.config.js の landing.publicPaths が正
const PUBLIC_PATHS = new Set(
  String(process.env.PUBLIC_PATHS || '').split(',').map(s => s.trim()).filter(Boolean)
);

const TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
};

function cookieValue(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

async function verifySession(req) {
  const c = cookieValue(req, '__session');
  if (!c) return null;
  try { return await admin.auth().verifySessionCookie(c, false); }
  catch (e) { return null; }
}

/* ---- /api/session /api/logout ---- */
exports.api = onRequest({ cors: false }, async (req, res) => {
  const p = (req.path || '').replace(/\/+$/, '');
  if (req.method === 'POST' && p.endsWith('/logout')) {
    res.setHeader('Set-Cookie', '__session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax');
    res.json({ ok: true });
    return;
  }
  if (req.method !== 'POST' || !p.endsWith('/session')) { res.status(404).json({ error: 'not found' }); return; }
  try {
    // fresh=true は「このリクエスト時点で有効なクッキーが無かった」ことを表す。
    // その場合ページのコンテンツ読込は401だった可能性が高く、クライアントは一度だけリロードする
    const already = await verifySession(req);
    if (already && already.exp * 1000 - Date.now() > 7 * 24 * 3600 * 1000) {
      // 残り7日以上あるクッキーはそのまま使う(毎ページビューでの再発行を避ける)
      res.json({ ok: true, fresh: false });
      return;
    }
    const idToken = (req.body && req.body.idToken) || '';
    const decoded = await admin.auth().verifyIdToken(idToken);
    // 判定は functions/authorize.js の純関数が正(テスト: tests/authorize.test.js)
    const authCfg = { mode: AUTH_MODE, owners: OWNERS, domains: DOMAINS };
    let allowed = decideAllowed(decoded, authCfg, null);
    if (!allowed) {
      const doc = await admin.firestore().doc(`users/${decoded.uid}`).get();
      allowed = decideAllowed(decoded, authCfg, doc.exists ? doc.get('role') : null);
    }
    if (!allowed) { res.status(403).json({ error: 'not allowed' }); return; }
    const expiresIn = SESSION_DAYS * 24 * 3600 * 1000;
    const cookie = await admin.auth().createSessionCookie(idToken, { expiresIn });
    const secure = process.env.FUNCTIONS_EMULATOR ? '' : ' Secure;';
    res.setHeader('Set-Cookie',
      `__session=${encodeURIComponent(cookie)}; Max-Age=${SESSION_DAYS * 24 * 3600}; Path=/; HttpOnly;${secure} SameSite=Lax`);
    res.json({ ok: true, fresh: !already });
  } catch (e) {
    res.status(401).json({ error: 'invalid token' });
  }
});

/* ---- 保護コンテンツ配信 ---- */
async function streamLocal(res, filePath, range) {
  // エミュレータ/開発用: リポジトリのファイルをそのまま配信
  const stat = fs.statSync(filePath);
  serveStream(res, path.extname(filePath), stat.size, range,
    (start, end) => fs.createReadStream(filePath, start != null ? { start, end } : undefined));
}

async function streamGcs(res, objectPath, range) {
  const { Storage } = require('@google-cloud/storage');
  const file = new Storage().bucket(BUCKET).file(objectPath);
  const [meta] = await file.getMetadata();
  const size = Number(meta.size);
  serveStream(res, path.extname(objectPath), size, range,
    (start, end) => file.createReadStream(start != null ? { start, end } : {}));
}

function serveStream(res, ext, size, range, open) {
  res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m && (m[1] || m[2])) {
      let start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2], 10));
      let end = m[1] && m[2] ? Math.min(parseInt(m[2], 10), size - 1) : size - 1;
      if (start <= end && start < size) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        res.setHeader('Content-Length', end - start + 1);
        open(start, end).pipe(res);
        return;
      }
      res.status(416).setHeader('Content-Range', `bytes */${size}`);
      res.end();
      return;
    }
  }
  res.setHeader('Content-Length', size);
  open(null, null).pipe(res);
}

exports.content = onRequest({ cors: false }, async (req, res) => {
  // Hosting rewrite からの相対パス(/data/... /out/audio/...)
  const rel = decodeURIComponent((req.path || '').replace(/^\/+/, ''));
  const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ok = new RegExp(`^(${esc(CONTENT_DIR)}|${esc(AUDIO_DIR)})/[\\w./-]+$`).test(rel) && !rel.includes('..');
  if (!ok) { res.status(400).json({ error: 'bad path' }); return; }

  if (!PUBLIC_PATHS.has(rel)) {
    const user = await verifySession(req);
    if (!user) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(401).json({ error: 'auth required' });
      return;
    }
  }
  try {
    if (process.env.FUNCTIONS_EMULATOR) {
      await streamLocal(res, path.join(__dirname, '..', rel), req.headers.range);
    } else {
      await streamGcs(res, rel, req.headers.range);
    }
  } catch (e) {
    res.status(404).json({ error: 'not found' });
  }
});
