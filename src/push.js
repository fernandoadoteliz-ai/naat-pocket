// Notifications. The phone makes its own key pair and saves it with its address
// in the private repo; a GitHub Action there sends an empty push after each reply.
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Call from a tap. Returns the file to save, or throws with a reason to show. */
export async function subscribe() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are off for na'at in iOS Settings.");
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(raw) });
  return JSON.stringify({ endpoint: sub.endpoint, publicKey: b64url(raw), privateKey: await crypto.subtle.exportKey("jwk", pair.privateKey) }, null, 2) + "\n";
}
