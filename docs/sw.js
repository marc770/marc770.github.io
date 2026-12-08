// Makes every visit use the latest files.
//
// GitHub Pages tells browsers they may reuse files for 10 minutes, so right
// after a deploy people could see the old version, or new HTML with old
// CSS/JS. This worker asks the server for every file again ("no-cache") and
// tells the browser not to reuse its own copies. Unchanged files only cost a
// quick "not modified" answer from the server, so it stays fast.
//
// It also cleans up after the old site, which was an installable app whose
// service worker (also /sw.js) kept its pages in a cache. The caches that
// hold the NPC language model (webllm/…, js/quiz/llm.js) and the translator
// (transformers-cache, js/quiz/translate.js) are kept.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = (key) => key.startsWith('webllm/') || key === 'transformers-cache';
    const oldCaches = (await caches.keys()).filter((key) => !keep(key));
    await Promise.all(oldCaches.map((key) => caches.delete(key)));
    await self.clients.claim();
    // Pages that came from the old app's cache: reload them with the real site.
    if (oldCaches.length) {
      for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fresh(request));
});

async function fresh(request) {
  const response = await fetch(request, { cache: 'no-cache' });
  // Redirects and the like pass through untouched.
  if (response.type !== 'basic' || response.redirected || !response.ok) return response;
  // Replace "reuse for 10 minutes" with "check again", so the browser's
  // in-memory copies don't outlive a deploy either.
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-cache');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
