// Ladlewise service worker: keeps the inventory, the shopping list and
// opened recipes readable offline. Everything that changes data, and all AI,
// still needs the network.
//
// - Built assets (/_next/static, icons, brand) are cache-first: their URLs
//   change with every build.
// - Page loads are network-first. The pages listed in OFFLINE_PAGES are saved
//   on every successful load and served from the cache when offline.
// - The app asks for pages to be saved in the background (message "cache"),
//   because moving between tabs does not load whole pages.
// - Signing out empties the page cache (message "clear").

const VERSION = "1";
const STATIC_CACHE = "lw-static";
const PAGES_CACHE = `lw-pages-v${VERSION}`;
const OFFLINE_URL = "/offline";
/** A saved page is refreshed in the background when older than this. */
const REFRESH_AFTER_MS = 5 * 60 * 1000;
const SAVED_AT = "x-lw-saved-at";

const OFFLINE_PAGES = [
  /^\/$/,
  /^\/inventory$/,
  /^\/shopping$/,
  /^\/recipes$/,
  /^\/recipes\/[0-9a-f-]{36}$/,
];

const isOfflinePage = (pathname) =>
  OFFLINE_PAGES.some((re) => re.test(pathname));
const isStatic = (pathname) =>
  pathname.startsWith("/_next/static/") ||
  pathname.startsWith("/_next/image") ||
  pathname.startsWith("/icons/") ||
  pathname.startsWith("/brand/") ||
  pathname.startsWith("/pwa/");

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES_CACHE);
      try {
        await cache.add(
          new Request(OFFLINE_URL, { credentials: "same-origin" }),
        );
      } catch {
        // Offline during install: the fallback is saved on the next visit.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("lw-pages-") && key !== PAGES_CACHE) {
          await caches.delete(key);
        }
      }
      await self.clients.claim();
    })(),
  );
});

/** Saves a successful page response with the time it was saved. */
async function savePage(url, response) {
  if (!response.ok || response.redirected) return;
  if (!(response.headers.get("content-type") || "").includes("text/html")) {
    return;
  }
  const headers = new Headers(response.headers);
  headers.set(SAVED_AT, String(Date.now()));
  const body = await response.blob();
  const cache = await caches.open(PAGES_CACHE);
  await cache.put(url, new Response(body, { status: 200, headers }));
}

async function fetchAndSave(pathname) {
  const url = new URL(pathname, self.location.origin).toString();
  const response = await fetch(url, {
    credentials: "same-origin",
    redirect: "manual",
  });
  await savePage(url, response);
}

async function refreshIfStale(pathname, force) {
  if (!isOfflinePage(pathname)) return;
  if (force) return fetchAndSave(pathname);
  const url = new URL(pathname, self.location.origin).toString();
  const cache = await caches.open(PAGES_CACHE);
  const saved = await cache.match(url);
  const savedAt = Number(saved?.headers.get(SAVED_AT) ?? 0);
  if (Date.now() - savedAt < REFRESH_AFTER_MS) return;
  await fetchAndSave(pathname);
}

async function handleNavigation(request) {
  const url = new URL(request.url);
  const key = url.origin + url.pathname;
  try {
    const response = await fetch(request);
    if (isOfflinePage(url.pathname)) {
      await savePage(key, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const cache = await caches.open(PAGES_CACHE);
    const saved =
      (isOfflinePage(url.pathname) && (await cache.match(key))) ||
      (await cache.match(OFFLINE_URL));
    if (saved) return saved;
    throw error;
  }
}

async function handleStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
  } else if (isStatic(url.pathname)) {
    event.respondWith(handleStatic(request));
  }
  // Everything else (RSC payloads, API, server actions) goes to the network.
  // When an RSC request fails offline, Next.js falls back to a full page
  // load, which the navigation handler above answers from the cache.
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "cache" && Array.isArray(data.paths)) {
    event.waitUntil(
      Promise.all(
        data.paths
          .filter((p) => typeof p === "string")
          .map((p) => refreshIfStale(p, data.force === true).catch(() => {})),
      ),
    );
  } else if (data.type === "clear") {
    event.waitUntil(caches.delete(PAGES_CACHE));
  }
});
