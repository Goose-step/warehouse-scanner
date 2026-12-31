/* 倉庫條碼掃描作業 — Service Worker 離線快取與版本更新核心 */
'use strict';

const CACHE_NAME = 'wh-scanner-pwa-v11';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './vendor/html5-qrcode.min.js',
  './vendor/qrcode.min.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(PRECACHE_ASSETS);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return Promise.resolve();
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }

  // 僅攔截同源 HTTP/HTTPS 請求
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  const isHtmlNavigation =
    request.mode === 'navigate' || url.pathname.endsWith('index.html');

  if (isHtmlNavigation) {
    // HTML 頁面採 Network-First：有網路優先抓新版並更新快取，斷網退回快取
    event.respondWith(
      fetch(request)
        .then(function (networkResponse) {
          if (networkResponse && networkResponse.ok) {
            const copyForRequest = networkResponse.clone();
            const copyForIndex = networkResponse.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(request, copyForRequest);
              cache.put('./index.html', copyForIndex);
            });
          }
          return networkResponse;
        })
        .catch(function () {
          return caches.match(request, { ignoreSearch: true })
            .then(function (cached) {
              return cached || caches.match('./index.html') || caches.match('./');
            });
        })
    );
    return;
  }

  // 其餘同源靜態資源採 Cache-First：離線秒開，未命中再抓網路並寫入快取
  event.respondWith(
    caches.match(request, { ignoreSearch: true })
      .then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (networkResponse) {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(request, copy);
            });
          }
          return networkResponse;
        });
      })
  );
});
