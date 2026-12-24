// This app used to be a chat. Whatever it hadn't sent yet becomes files; its cache goes.
// Can be deleted once every phone has opened the new version.
import { capturePath } from "./review.js";

export function leftFromChat(store) {
  const changes = {};
  for (const { id, text } of JSON.parse(store.getItem("naat.outbox") ?? "[]")) {
    const [, y, mo, d, h, mi, s] = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/.exec(id);
    changes[capturePath(new Date(Date.UTC(y, mo - 1, d, h, mi, s)))] = `${text}\n`;
  }
  for (const [id, { done, tick }] of Object.entries(JSON.parse(store.getItem("naat.ticks") ?? "{}"))) {
    if (done) changes[`ticks/${id}.json`] = JSON.stringify(tick) + "\n";
  }
  for (const k of ["texts", "outbox", "ring", "bell", "tasks", "ticks"]) store.removeItem(`naat.${k}`);
  return changes;
}
