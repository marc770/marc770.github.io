// The site used to be an installable app (PWA) whose service worker was
// registered at /sw.js and cached the old pages. Browsers that still have it
// check this file for updates, get this version instead, and it removes
// itself: caches are deleted, the worker unregisters, and open tabs reload
// with the current site.
//
// Keep this file for a while (it costs nothing). If the game ever gets its own
// service worker, register it at this same path so it replaces the old one.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
    await self.registration.unregister();
    const windows = await self.clients.matchAll({ type: 'window' });
    for (const client of windows) client.navigate(client.url);
  })());
});
