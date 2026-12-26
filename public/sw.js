/*
 * Opens the app without a connection, showing the last public calendar.
 * Registered by the Android app only (NativeShell); the website has no worker.
 *
 * The one page it keeps is /offline, which the server renders without reading
 * who's asking, plus the build files that page needs. Nothing else is stored:
 * no other page, no API answer, so nothing personal or committee-only. (The
 * app's proxy can add cookies to any request, so asking for /calendar without
 * them would not be enough.)
 *
 * A page that loads over the network is left alone. Only when a page can't be
 * fetched does it go to the saved copy. To switch this off, ship a worker here
 * that deletes the caches and unregisters.
 */

const CACHE = "volsoc-offline-v1";
const PAGE = "/offline";
const FRESH_MS = 5 * 60 * 1000;
const BUILD_FILE = /(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\\\s<>]+?\.(?:js|css|woff2)/g;

let savedAt = 0;
let saving = null;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(refresh());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("volsoc-") && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Build files are named by their content, so a saved one never goes stale.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
    return;
  }

  if (request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        event.waitUntil(refresh());
        return response;
      } catch {
        const saved = await caches.match(PAGE);
        // Nothing saved: let the app show its own error page.
        if (!saved) return Response.error();
        return url.pathname === PAGE ? saved : Response.redirect(PAGE, 302);
      }
    })(),
  );
});

/** Save the current public calendar, at most every few minutes. */
function refresh() {
  if (saving || Date.now() - savedAt < FRESH_MS) return saving ?? Promise.resolve();
  saving = save()
    .catch(() => {})
    .finally(() => {
      saving = null;
    });
  return saving;
}

const buildFiles = (text) =>
  (text.match(BUILD_FILE) || []).map((path) => new URL(path.startsWith("/_next/") ? path : `/_next/${path}`, self.location.origin).href);

async function save() {
  // "text/html" so the app's proxy (older web views) adds its bridge to the saved page.
  const response = await fetch(PAGE, { credentials: "omit", cache: "no-store", headers: { Accept: "text/html" } });
  if (!response.ok || response.redirected) return;
  const html = await response.clone().text();
  // Keep the last good copy rather than one that says it couldn't load.
  if (!html.includes("data-offline-ok")) return;

  const cache = await caches.open(CACHE);
  const files = new Set(buildFiles(html));
  for (const file of files) {
    let hit = await cache.match(file);
    if (!hit) {
      const fetched = await fetch(file);
      // All or nothing: a page missing a script would open blank.
      if (!fetched.ok) return;
      await cache.put(file, fetched.clone());
      hit = fetched;
    }
    // Style sheets name the fonts, relative to themselves or from the root.
    if (file.endsWith(".css")) {
      for (const [, ref] of (await hit.clone().text()).matchAll(/url\(\s*["']?([^"')]+\.woff2)["']?\s*\)/g)) {
        files.add(new URL(ref, file).href);
      }
    }
  }
  await cache.put(PAGE, response);
  savedAt = Date.now();

  for (const request of await cache.keys()) {
    if (new URL(request.url).pathname !== PAGE && !files.has(request.url)) await cache.delete(request);
  }
}
