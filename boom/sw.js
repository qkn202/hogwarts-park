// HOGWARTS BOOM ONLINE v17.5 — Subpath-Safe PWA Service Worker
// Never intercepts /api/* (REST, SSE, WebSocket) or sw.js.
// Normalized cache keys (strips ?v= query strings to eliminate double caching).
// Network-first for HTML/CSS/JS/shared (with offline /store -> store.html fallback); Stale-While-Revalidate for assets/*.png|webp & favicon.svg.

const CACHE_NAME = 'hogwarts-boom-v17.5';
const SHELL_PRECACHE = [
  './',
  './index.html',
  './store.html',
  './style.css',
  './manifest.webmanifest',
  './favicon.svg',
  './assets/manifest.json',
  './assets/icon-192.png',
  './assets/ui/lobby_bg.webp',
  './src/main.js',
  './src/store-page.js',
  './src/hud.js',
  './src/boom-renderer.js',
  './src/boom-sprites.js',
  './src/audio.js',
  './src/firebase-config.js',
  './src/firebase-net.js',
  './src/net.js',
  './src/asset-loader.js',
  './src/adventure-store.js',
  './src/store-manager.js',
  './src/quest-manager.js',
  './src/pixel-lib.js',
  './shared/boom-engine.mjs',
  './shared/mobile-steer.mjs',
  './shared/store-catalog.mjs',
  './shared/daily-quests.mjs',
  './shared/catalog.mjs',
  './shared/maps.mjs',
  './shared/adventure-data.mjs',
  './shared/adventure-stages.mjs'
];

function relPathname(pathname) {
  const scopePath = new URL(self.registration.scope).pathname.replace(/\/+$/, '');
  if (scopePath && pathname.startsWith(scopePath)) {
    return pathname.slice(scopePath.length) || '/';
  }
  return pathname;
}

function normalizedCacheKey(request) {
  try {
    const u = new URL(request.url);
    u.search = '';
    return u.toString();
  } catch (_) {
    return request;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(SHELL_PRECACHE.map((url) => cache.add(url).catch(() => {})))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(rel) {
  if (rel === '/favicon.svg') return true;
  if (rel.startsWith('/assets/') && (rel.endsWith('.png') || rel.endsWith('.webp'))) return true;
  return false;
}

function isAppShellOrCode(rel, request) {
  if (request.mode === 'navigate') return true;
  if (rel === '/' || rel === '/index.html' || rel === '/store.html' || rel === '/store' || rel === '/style.css' || rel === '/manifest.webmanifest') {
    return true;
  }
  if (rel.startsWith('/src/') || rel.startsWith('/shared/')) return true;
  if (rel.startsWith('/assets/') && rel.endsWith('.json')) return true;
  return false;
}

async function networkFirst(request, rel) {
  const cache = await caches.open(CACHE_NAME);
  const cacheKey = normalizedCacheKey(request);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      cache.put(cacheKey, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    const cached = (await cache.match(cacheKey)) || (await cache.match(request, { ignoreSearch: true }));
    if (cached) return cached;
    if (request.mode === 'navigate') {
      if (rel === '/store' || rel === '/store.html') {
        const storeFallback = await cache.match('./store.html');
        if (storeFallback) return storeFallback;
      }
      const fallback = (await cache.match('./index.html')) || (await cache.match('./'));
      if (fallback) return fallback;
    }
    return new Response('Offline — không thể tải tài nguyên.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cacheKey = normalizedCacheKey(request);
  const cached = (await cache.match(cacheKey)) || (await cache.match(request, { ignoreSearch: true }));
  const fetchPromise = fetch(request)
    .then((response) => {
      if (response && response.ok && response.type === 'basic') {
        cache.put(cacheKey, response.clone()).catch(() => {});
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(fetchPromise);
    return cached;
  }
  const networkResponse = await fetchPromise;
  if (networkResponse) return networkResponse;
  return new Response('', { status: 504, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const rel = relPathname(url.pathname);
  if (rel.startsWith('/api/') || rel === '/sw.js') return;
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/event-stream')) return;

  if (isStaticAsset(rel)) {
    event.respondWith(staleWhileRevalidate(request, event));
    return;
  }
  if (isAppShellOrCode(rel, request)) {
    event.respondWith(networkFirst(request, rel));
  }
});
