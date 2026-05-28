// ============================================================
//  Kreutzträger Kälteanlage Dashboard – Service Worker
//  Version: 2.0.0 | Mai 2026
//  Kreutzträger Kältetechnik GmbH & Co. KG
// ============================================================

const CACHE_NAME = 'kt-dashboard-v2.0.0';
const OFFLINE_URL = './offline.html';

const CACHE_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './manifest.json',
  './icons/icon-72x72.png',
  './icons/icon-96x96.png',
  './icons/icon-128x128.png',
  './icons/icon-144x144.png',
  './icons/icon-152x152.png',
  './icons/icon-192x192.png',
  './icons/icon-384x384.png',
  './icons/icon-512x512.png',
];

// ============================================================
//  INSTALL – App-Shell cachen
// ============================================================
self.addEventListener('install', (event) => {
  console.log('[SW] Installing v2.0.0...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Caching app shell...');
        return cache.addAll(CACHE_ASSETS);
      })
      .then(() => {
        console.log('[SW] Install complete!');
        return self.skipWaiting();
      })
      .catch((err) => console.error('[SW] Install failed:', err))
  );
});

// ============================================================
//  ACTIVATE – Alte Caches löschen
// ============================================================
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating...');
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => {
          console.log('[SW] Deleting old cache:', k);
          return caches.delete(k);
        })
      ))
      .then(() => {
        console.log('[SW] Activation complete!');
        return self.clients.claim();
      })
  );
});

// ============================================================
//  FETCH – Cache-First mit Network-Fallback
// ============================================================
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Nur GET-Requests, keine Chrome-Extensions
  if (request.method !== 'GET') return;
  if (request.url.startsWith('chrome-extension://')) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        // Stale-While-Revalidate: Cache zurückgeben + im Hintergrund updaten
        fetch(request)
          .then((fresh) => {
            if (fresh && fresh.ok) {
              caches.open(CACHE_NAME).then(c => c.put(request, fresh.clone()));
            }
          })
          .catch(() => {});
        return cached;
      }

      // Netzwerk versuchen
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type !== 'opaque') {
            caches.open(CACHE_NAME).then(c => c.put(request, response.clone()));
          }
          return response;
        })
        .catch(() => {
          // Offline-Fallback für HTML-Seiten
          if (request.destination === 'document') {
            return caches.match(OFFLINE_URL);
          }
          return new Response('', { status: 408, statusText: 'Offline' });
        });
    })
  );
});

// ============================================================
//  PUSH NOTIFICATIONS
// ============================================================
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data;
  try { data = event.data.json(); }
  catch { data = { title: 'Kreutzträger Dashboard', body: event.data.text() }; }

  const options = {
    body: data.body || 'Neue Meldung von der Kälteanlage',
    icon: './icons/icon-192x192.png',
    badge: './icons/icon-72x72.png',
    vibrate: [200, 100, 200],
    tag: data.tag || 'kt-notification',
    renotify: true,
    requireInteraction: data.priority === 'high',
    data: { url: data.url || './' },
    actions: [
      { action: 'open',    title: '📊 Dashboard öffnen' },
      { action: 'dismiss', title: '✕ Schließen' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(
      data.title || '⚠️ Kreutzträger Kälteanlage', options
    )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const url = event.notification.data?.url || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        for (const client of list) {
          if ('focus' in client) return client.focus();
        }
        if (clients.openWindow) return clients.openWindow(url);
      })
  );
});

// ============================================================
//  MESSAGE – Kommunikation mit der App
// ============================================================
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'GET_VERSION') {
    event.ports[0]?.postMessage({ version: CACHE_NAME });
  }
  if (event.data === 'CLEAR_CACHE') {
    caches.delete(CACHE_NAME).then(() => {
      event.ports[0]?.postMessage({ success: true });
    });
  }
});

console.log('[SW] Kreutzträger Dashboard Service Worker v2.0.0 geladen');
