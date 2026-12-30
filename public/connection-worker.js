// Cache the connection screen only. Normal game files and saves stay outside this cache.
const cacheName = 'gzt-connection-v2';
const screen = '/connection-offline.html';
const files = [screen, '/ConnectionScreen.css', '/connection-retry.js',
  '/assets/startup/branding/game-logo.png', '/assets/startup/branding/app-icon-32.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)));
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([caches.delete('gzt-connection-v1'), self.clients.claim()]));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(cacheName)).match(screen)));
  } else if (files.includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(cacheName)).match(url.pathname)));
  }
});
