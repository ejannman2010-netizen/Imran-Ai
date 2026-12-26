const CACHE_NAME = 'imran-ai-v2';
const STATIC_ASSETS = ['/', '/index.html', '/icon.svg', '/manifest.webmanifest', '/pwa-192x192.png'];

const OFFLINE_HTML = `<!doctype html>
<html lang="ms">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tiada Sambungan — IMRAN AI</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#09090b; color:#f4f4f5; font-family:system-ui,-apple-system,sans-serif; padding:24px; text-align:center; }
    .card { max-width:360px; background:#13111c; border:1px solid rgba(139,92,246,.28); border-radius:20px; padding:28px; }
    h1 { font-size:20px; margin:0 0 8px; }
    p { font-size:14px; color:#a1a1aa; line-height:1.5; margin:0 0 20px; }
    button { background:#7c3aed; color:#fff; border:0; border-radius:12px; padding:12px 24px; font-size:14px; font-weight:600; cursor:pointer; }
    small { display:block; margin-top:16px; color:#52525b; font-size:11px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Tiada Sambungan Internet</h1>
    <p>IMRAN AI tidak dapat bersambung buat masa ini. Sila pastikan Wi-Fi atau data mudah alih anda aktif, kemudian cuba semula.</p>
    <button onclick="location.reload()">Cuba Semula</button>
    <small>IMRAN AI Technologies · imranaitechnologies@gmail.com</small>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/live')) return;
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            return caches.match('/index.html').then(
              (indexCached) =>
                indexCached ||
                new Response(OFFLINE_HTML, {
                  status: 503,
                  headers: { 'Content-Type': 'text/html; charset=utf-8' },
                })
            );
          })
        )
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
