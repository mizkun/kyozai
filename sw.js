/* ============================================================
   Service Worker(PWA) — 方針: 体感速度と鮮度の両立
   - HTMLはnetwork-first。静的JS/CSS/data/iconはstale-while-revalidate。
     2回目以降は手元のキャッシュを即返し、裏で最新化する
   - 音声(out/audio/)はキャッシュしない(1GB超のため)
   - バージョンを上げると旧キャッシュは activate で掃除される
   ============================================================ */
const CACHE = 'aitb-shell-v9';

self.addEventListener('install', (e) => { self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;      // 外部(フォント・SDK)はブラウザ任せ
  if (url.pathname.startsWith('/out/audio/')) return; // 音声はキャッシュしない
  if (url.pathname === '/sw.js') return;

  const staticLike = /\.(?:js|css|png|svg|webp|jpg|jpeg|ico|json)$/i.test(url.pathname);
  if (staticLike) {
    e.respondWith(
      caches.match(req).then((cached) => {
        const fresh = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
        return cached || fresh;
      })
    );
    return;
  }

  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req))
  );
});
