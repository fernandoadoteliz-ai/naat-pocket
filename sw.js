// Opens offline, and shows a notification when there's something to review. Pushes carry no text.
const CACHE = "naat-4";
const FILES = ["./", "style.css", "manifest.webmanifest", "icon-180.png", "src/app.js", "src/files.js", "src/github.js", "src/look.js", "src/markdown.js", "src/old-chat.js", "src/push.js", "src/review.js",
  "src/review-screen.js", "src/tasks-screen.js", "src/tasks.js",
  "fonts/jetbrains-mono-latin-400-normal.woff2", "fonts/jetbrains-mono-latin-700-normal.woff2"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

// Network first, so a new version shows up on the next open.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) await cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});

self.addEventListener("push", (e) => e.waitUntil(self.registration.showNotification("na'at", { body: "Something to review", tag: "naat", icon: "icon-180.png" })));

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window" });
    open?.postMessage("review");
    return open ? open.focus() : self.clients.openWindow("./#review");
  })());
});
