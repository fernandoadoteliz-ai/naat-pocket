// Opens offline, and shows a notification when there's something to review. Pushes carry no text.
const CACHE = "naat-d1f610b4ea1f";
const FILES = ["./", "style.css", "manifest.webmanifest", "icon-180.png", "src/app.js", "src/areas.js", "src/areas-screen.js", "src/boot.js", "src/files.js", "src/github.js", "src/habits.js", "src/habits-screen.js", "src/look.js", "src/markdown.js", "src/old-chat.js", "src/push.js", "src/review.js",
  "src/review-screen.js", "src/tasks-screen.js", "src/tasks.js", "src/update.js", "src/xolo.js", "src/xolo-view.js",
  "fonts/jetbrains-mono-latin-400-normal.woff2", "fonts/jetbrains-mono-latin-700-normal.woff2"];

// The name is a fingerprint of the files (npm test says when it's out of date). A copy
// that doesn't match is a mix of two versions, so it isn't used; the next open tries again.
async function install() {
  const files = await Promise.all(FILES.map(async (f) => {
    const res = await fetch(f, { cache: "reload" });
    if (!res.ok) throw new Error(`${f}: ${res.status}`);
    return [f, res, new Uint8Array(await res.clone().arrayBuffer())];
  }));
  const all = new Uint8Array(await new Blob(files.map(([, , bytes]) => bytes)).arrayBuffer());
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", all)), (n) => n.toString(16).padStart(2, "0")).join("");
  if (!CACHE.endsWith(hash.slice(0, 12))) throw new Error("Not one whole version yet.");
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(([f, res]) => cache.put(f, res)));
  await self.skipWaiting();
}

self.addEventListener("install", (e) => e.waitUntil(install()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

// Always this version's own copy, so the app opens at once with any signal. src/update.js moves to a new one.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true })) ?? fetch(e.request);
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
