// Okmánytár – offline futás: előbb a hálózat (hogy a frissítés megjöjjön), ha nincs net, a gyorsítótár.
const C = 'okm-v1';
const A = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(A))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))));
  self.clients.claim();
});
// Push: a szerver üres üzenetet küld, a szöveg a telefonon tárolt lejáratlistából áll össze.
function kv(key) {
  return new Promise(res => {
    const r = indexedDB.open('okmanytar', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => res(undefined);
    r.onsuccess = () => {
      const g = r.result.transaction('kv').objectStore('kv').get(key);
      g.onsuccess = () => res(g.result);
      g.onerror = () => res(undefined);
    };
  });
}

async function notify() {
  const list = (await kv('reminders')) || [];
  const ro = (await kv('lang')) === 'ro';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = list.map(x => ({ ...x, n: Math.round((new Date(x.d + 'T00:00:00') - today) / 864e5) }))
    .filter(x => x.n >= 0 && x.n <= 30).sort((a, b) => a.n - b.n);
  const line = x => `${x.what} (${x.who}): ` + (x.n === 0 ? (ro ? 'expiră azi' : 'ma jár le') : (ro ? `${x.n} zile` : `${x.n} nap`));
  await self.registration.showNotification(ro ? 'Okmánytár – expirări' : 'Okmánytár – lejáratok', {
    body: due.length ? due.map(line).join('\n') : (ro ? 'Notificările funcționează. Nimic nu expiră în 30 de zile.' : 'Az értesítés működik. 30 napon belül nem jár le semmi.'),
    icon: 'icon-192.png', badge: 'icon-192.png', tag: 'okm-lejarat', renotify: true,
  });
}

self.addEventListener('push', e => e.waitUntil(notify()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(w => (w.length ? w[0].focus() : self.clients.openWindow('./'))));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(r => {
      const cp = r.clone();
      caches.open(C).then(c => c.put(e.request, cp)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request))
  );
});
