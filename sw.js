const CACHE_PREFIX = 'work-and-energy-';
const CACHE_NAME = 'work-and-energy-v3';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/main.css',
  './assets/icon.svg',
  './js/core/math-render.js',
  './js/core/physics-work.js',
  './js/core/physics-spring-incline.js',
  './js/core/physics-coaster.js',
  './js/core/physics-power.js',
  './js/core/scenarios.js',
  './js/core/missions.js',
  './js/render/backdrop.js',
  './js/render/pbr-lab-engine.js',
  './js/render/mode1-work.js',
  './js/render/mode2-spring-incline.js',
  './js/render/mode3-coaster.js',
  './js/render/mode4-power.js',
  './js/render/diagram-2d.js',
  './js/render/mini-chart.js',
  './js/render/charts.js',
  './js/app.js',
  './share/aurora-shell.css',
  './share/aurora-sidebar.js',
  './share/sims-catalog.js',
  './share/canvas-labels.js',
  './share/math-core.js',
  './share/tooltip.js',
  './share/vendor/three.module.min.js',
  './share/vendor/three.core.min.js',
  './share/realworld/diorama-core.js',
  './share/realworld/physics-lab-core.js',
  './share/realworld/tikz-diagram-core.js'
];

function isCacheable(res) {
  return Boolean(res && res.status === 200 && (res.type === 'basic' || res.type === 'cors'));
}

function matchCurrentCache(req, opts) {
  return caches.open(CACHE_NAME).then((cache) => cache.match(req, opts));
}

function isCodeAsset(pathname) {
  return pathname.endsWith('/') || /\.(?:html|css|js|mjs|webmanifest)$/i.test(pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        PRECACHE_URLS.map(async (u) => {
          const req = isCodeAsset(u) ? new Request(u, { cache: 'no-cache' }) : u;
          const res = await fetch(req);
          if (!res.ok) throw new Error(`Failed to precache ${u}: ${res.status}`);
          await cache.put(u, res);
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (isCodeAsset(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (isCacheable(res)) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          matchCurrentCache(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') {
              return matchCurrentCache('./index.html', { ignoreSearch: true });
            }
            return Response.error();
          })
        )
    );
    return;
  }

  event.respondWith(
    matchCurrentCache(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (isCacheable(res)) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
