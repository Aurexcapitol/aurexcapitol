/*
 * Aurex service worker (spec 2.1 / 3.11).
 *
 * Cache-First ONLY for immutable, content-hashed static files (JS/CSS chunks,
 * fonts, icons). Everything else, including every page, RSC payload, server
 * action, /api route and Supabase request, goes straight to the network and is
 * never stored, so a balance can never be shown from a cache. When a page
 * cannot be reached offline the user gets a plain notice instead.
 */
const VERSION = "v1";
const STATIC_CACHE = `aurex-static-${VERSION}`;
const MAX_ENTRIES = 200;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key !== STATIC_CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:woff2?|ttf|otf)$/.test(url.pathname)
  );
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
    trim(cache);
  }
  return response;
}

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#090D16;color:#F5F7FA;font:16px/1.5 system-ui,sans-serif;padding:24px}
main{max-width:28rem}h1{font-size:2rem;margin:0 0 .5rem;letter-spacing:-.02em}p{color:#9AA4B2;margin:0 0 1.5rem}
a{display:inline-flex;min-height:44px;align-items:center;padding:0 1.25rem;background:#F5F7FA;color:#090D16;text-decoration:none;font-weight:500}</style>
</head><body><main><h1>You're offline.</h1><p>Balances are only ever shown live, so this page needs a connection. Reconnect and try again.</p>
<a href="">Try again</a></main></body></html>`;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase, rates: network only

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === "navigate") {
    // Network-only. The response is never cached; offline gets a notice.
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
          }),
      ),
    );
  }
  // Anything else: not intercepted, the browser fetches it normally.
});
