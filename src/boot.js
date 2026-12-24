// If the app can't start, say so with a way out instead of leaving a black screen.
// A plain script, so it runs even when a module fails to load.
(() => {
  const SLOW = 10000;
  let reason = "It took too long to load.";
  const started = () => document.getElementById("tasks")?.childElementCount > 0;

  async function startClean() {
    // Offline, the copy on this phone is all there is.
    if (navigator.onLine) {
      for (const reg of (await navigator.serviceWorker?.getRegistrations()) ?? []) await reg.unregister();
      for (const name of await caches.keys()) await caches.delete(name);
    }
    location.reload();
  }

  function check() {
    if (started()) return;
    const text = (tag, words) => Object.assign(document.createElement(tag), { textContent: words });
    const button = Object.assign(text("button", "try again"), { onclick: startClean });
    const box = Object.assign(document.createElement("div"), { className: "signin" });
    box.append(text("p", "na'at couldn't open. Your notes and key are safe."), text("p", reason), button);
    document.getElementById("notice").replaceChildren(box);
  }

  // Capture, because a script that fails to load doesn't bubble.
  addEventListener("error", (e) => {
    reason = e.message || `Couldn't load ${(e.target.src ?? e.target.href ?? "a file").split("/").pop()}.`;
    if (document.readyState === "loading") addEventListener("DOMContentLoaded", check);
    else check();
  }, true);
  setTimeout(check, SLOW);
})();
