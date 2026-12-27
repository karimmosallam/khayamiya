/* Khayamiya service worker: opens from the phone, with or without internet. New files arrive all together when VERSION changes.
   Change VERSION with every upload, or phones keep the old version. */
importScripts('core.js');
const VERSION = 'khayamiya-2026-12-27b';
const FILES = ['./', './index.html', './styles.css', './core.js', './art.js', './game.js', './store.js', './app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/maskable-512.png',
  './fonts/lalezar-latin.woff2', './fonts/lalezar-arabic.woff2', './fonts/plex-latin-500.woff2', './fonts/plex-latin-700.woff2', './fonts/plex-arabic-500.woff2', './fonts/plex-arabic-700.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('khayamiya-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/server.json')) return;
  // a file that is missing from the phone's copy is put back, because another app on the same address can empty it
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(r => { if (r.ok && !u.search) c.put(e.request, r.clone()).catch(() => {}); return r; }, err => { if (e.request.mode === 'navigate') return caches.match('./index.html'); throw err; }))));
});

// The reminder. The server sends only "now"; what is left is counted here, on the phone.
function readState() {
  return new Promise(res => {
    let r; try { r = indexedDB.open('khayamiya', 1); } catch (e) { return res(null); }
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); }; r.onerror = () => res(null);
    r.onsuccess = () => { try { const q = r.result.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => { r.result.close(); res(Core.clean(q.result)); }; q.onerror = () => res(null); } catch (e) { res(null); } };
  });
}
self.addEventListener('push', e => e.waitUntil(readState().then(async s => {
  const left = s && s.start ? Core.day(s, Core.dayOf(Date.now())).left : null;
  const body = left === null ? 'Your habits are waiting.' : left === 0 ? 'All done for today.' : left === 1 ? 'One habit left for today.' : left + ' habits left for today.';
  try { if (left !== null && self.navigator.setAppBadge) await (left ? self.navigator.setAppBadge(left) : self.navigator.clearAppBadge()); } catch (err) { /* no badge here */ }
  await self.registration.showNotification('Khayamiya', { body, tag: 'daily', icon: './icons/icon-192.png' }); // iPhone needs every push to show something
})));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const w = l.find(c => c.url.startsWith(self.registration.scope)); return w ? w.focus() : self.clients.openWindow(self.registration.scope); }));
});
