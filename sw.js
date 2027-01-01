// Adds two headers to this site's own files so the browser lets the cat finder use several processor cores.
// It stores nothing and contacts nothing else.
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || (r.cache === 'only-if-cached' && r.mode !== 'same-origin')) return;
  e.respondWith(fetch(r).then(a => {
    if (!a.status || a.type === 'opaque' || a.type === 'opaqueredirect') return a;
    const h = new Headers(a.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
    return new Response([204, 205, 304].includes(a.status) ? null : a.body, { status: a.status, statusText: a.statusText, headers: h });
  }));
});
