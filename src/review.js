// What na'at shows for review and what the owner answers. Pure: no network, no DOM.
// bin/review.mjs in naat-cloud describes the files.
import { recentNotes } from "./areas.js";
import { habitPaths, logPaths } from "./habits.js";
import { addDays, AREAS, LIST, newNotes } from "./tasks.js";

const REVIEW = /^review\/(\d{8}T\d{9}Z)\.json$/;
const CAPTURE = /^chat\/phone\/(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})(\d{2})([+-]\d{2})(\d{2})\.md$/;
const DAYS = 7; // older ones no longer ask for anything
const CAPTURE_DAYS = 60;
export const SETTINGS = "naat.json";

const idFor = (date) => date.toISOString().replace(/[-:.]/g, "");
const pad = (n) => String(n).padStart(2, "0");
const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export function captureId(path) {
  const c = CAPTURE.exec(path);
  const date = c && new Date(`${c[1]}T${c[2]}:${c[3]}:${c[4]}${c[5]}:${c[6]}`);
  return date && !Number.isNaN(date.getTime()) ? idFor(date) : null;
}

/** Where a quick note goes: local time and offset, like the Shortcut writes it. */
export function capturePath(date) {
  const minutes = -date.getTimezoneOffset();
  const offset = `${minutes < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(minutes) / 60))}${pad(Math.abs(minutes) % 60)}`;
  return `chat/phone/${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}${offset}.md`;
}

/** A quick note as a file. Names go by the second, so a second note in one second takes the next. */
export function captureFile(text, now, taken) {
  while (taken(capturePath(now))) now.setSeconds(now.getSeconds() + 1);
  return { [capturePath(now)]: `${text}\n` };
}

/** Muse's descriptions of saved posts (bin/muse.mjs in naat-cloud), in a few words. Null for any other note. */
export function museTitle(text) {
  if (!/^\W*From Muse\b/i.test(text)) return null;
  const n = new Set([...text.matchAll(/instagram\.com\/(?:reels?|p|tv)\/([\w-]+)/g)].map((m) => m[1])).size;
  return `Muse's answer, ${n} post${n === 1 ? "" : "s"}`;
}

const reviewPaths = (paths) => paths.filter((p) => REVIEW.test(p)).sort();

/** Quick notes no run has sorted yet. */
export function unsorted(paths, get, now = Date.now()) {
  const newest = parse(get(reviewPaths(paths).at(-1)) ?? "null");
  const done = new Set(newest?.handled);
  const since = idFor(new Date(now - CAPTURE_DAYS * 86400000));
  return paths.filter((p) => {
    const id = captureId(p);
    return id && id >= since && !done.has(id);
  });
}

/** Recent reviews, newest first, each with what was already answered. */
export function reviews(paths, get, now = Date.now()) {
  const since = `review/${idFor(new Date(now - DAYS * 86400000))}`;
  return reviewPaths(paths).filter((p) => p >= since).reverse().flatMap((path) => {
    const id = REVIEW.exec(path)[1];
    const r = parse(get(path) ?? "null");
    if (!r || !["message", "sorted", "skipped", "questions", "plan"].some((k) => r[k]?.length) && !r.week) return [];
    const answer = (item) => parse(get(`answers/${id}-${item}.json`) ?? "null");
    return [{ ...r, id, sortedOk: answer("s"), answers: (r.questions ?? []).map((_, i) => answer(`q${i}`)), planned: (r.plan ?? []).map((_, i) => answer(`p${i}`)) }];
  });
}

/** How many things still ask for a tap. */
export const openCount = (list) => list.reduce((n, r) => n + (r.sorted?.length && !r.sortedOk ? 1 : 0) + [...r.answers, ...r.planned].filter((a) => !a).length, 0);

/** The files whose text the screens need. */
export function wanted(paths, get) {
  const since = idFor(new Date(Date.now() - DAYS * 86400000));
  const recent = reviewPaths(paths).filter((p, i, all) => i === all.length - 1 || p >= `review/${since}`);
  const answers = paths.filter((p) => p.startsWith("answers/") && p >= `answers/${since}`);
  const list = parse(get(LIST) ?? "null");
  // Until the newest review is read, every quick note looks unsorted.
  const known = !recent.length || get(recent.at(-1)) !== null;
  const notes = list || !paths.includes(LIST) ? newNotes(paths, list) : [];
  return [SETTINGS, LIST].filter((p) => paths.includes(p)).concat(recent, answers, habitPaths(paths), logPaths(paths, addDays(new Date().toISOString().slice(0, 10), -8)), [...new Set([...notes, ...recentNotes(paths)])], known ? unsorted(paths, get) : []);
}

/** The area the owner moved each note to. */
export function moves(paths, get) {
  return Object.assign({}, ...paths.filter((p) => /^answers\/\w+-s\.json$/.test(p)).sort().map((p) => parse(get(p) ?? "null")?.areas ?? {}));
}

/** A to-do typed in pocket, as a file. Its #area tag files it. */
export function taskFile(text, day, now) {
  const tag = AREAS.find((a) => new RegExp(`(^|\\s)#${a}(?![\\w/-])`, "i").test(text));
  const words = text.replace(/\s+/g, " ").trim();
  const slug = words.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/#\S+/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "task";
  const created = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  // The time keeps two tasks with the same words apart.
  const path = `inbox/${created}-${slug}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${String(now.getMilliseconds()).padStart(3, "0")}.md`;
  return { [path]: `---\n${tag ? `area: ${tag}\n` : ""}source: phone\nkind: task\ncreated: ${created}\n---\n- [ ] ${words}${day ? ` 📅 ${day}` : ""}\n` };
}

/** Notes the old Shortcut left in the gist, as quick notes: { path: text }. */
export function fromGist(files) {
  const out = {};
  for (const [name, file] of Object.entries(files ?? {})) {
    const m = /^capture-(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(\d\d)\.(md|txt)$/.exec(name);
    if (m && file?.content?.trim()) out[capturePath(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]))] = file.content.trimEnd() + "\n";
  }
  return out;
}
