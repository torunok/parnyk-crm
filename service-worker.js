const CACHE = "parnyk-crm-v20260622-3";
const ASSETS = [
  "./",
  "index.html",
  "archive.html",
  "reports.html",
  "activity.html",
  "admin.html",
  "styles.css?v=20260622-3",
  "cloud-config.js?v=20260622-3",
  "cloud.js?v=20260622-3",
  "app.js?v=20260622-3",
  "archive.js?v=20260622-3",
  "reports.js?v=20260622-3",
  "activity.js?v=20260622-3",
  "admin.js?v=20260622-3",
  "favicon.svg",
  "manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.pathname.includes("/api/") || url.hostname.includes("supabase.co")) return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
