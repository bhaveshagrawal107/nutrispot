// ==========================================================================
// NUTRISPOT - SERVICE WORKER (Add-to-Home-Screen + Web Push + Safe Caching)
// Never caches /api/* requests so Postgres reads/writes are always live!
// ==========================================================================

const CACHE_NAME = "nutrispot-v12";
const SHELL_FILES = [
  "./index.html",
  "./student.html",
  "./owner.html",
  "./ngo.html",
  "./admin.html",
  "./style.css",
  "./i18n.js",
  "./data.js",
  "./database.js",
  "./indb-data.js",
  "./nutrition.js",
  "./app.js",
  "./nutrispot-logo.jpg",
  "./nutrispot-mark.png",
  "./icon-192.png",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network first, never cache /api/* backend calls!
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  if (event.request.url.includes("/api/")) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && event.request.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});

// Real Web Push notifications (dispatched via VAPID server keys)
self.addEventListener("push", (event) => {
  let data = { title: "NutriSpot Update", body: "New menu or waiting time update!", url: "./student.html" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "./icon-192.png",
      badge: "./nutrispot-mark.png",
      data: { url: data.url || "./student.html" }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "./student.html";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(targetUrl).catch(() => {});
          return c.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
