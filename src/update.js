// New versions. The phone keeps an app open for days, so look each time it comes back to the front.
export function keepUpdated() {
  const worker = navigator.serviceWorker;
  if (!worker) return;
  const updating = !!worker.controller;
  const typing = () => [...document.querySelectorAll("textarea, input")].some((field) => field.value);
  worker.addEventListener("controllerchange", () => {
    if (updating && !typing()) location.reload();
  });
  // Offline or blocked: the version that is here keeps working.
  worker.register("sw.js").catch(() => {});
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) worker.getRegistration().then((reg) => reg?.update()).catch(() => {});
  });
}
