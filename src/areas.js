// What each area is working on: goals, projects, tasks and lately's notes. Pure: no network, no DOM.
//   inbox/<yyyy-mm-dd>-<name>.md   a note, or with `type: goal` a goal; `goal: "[[name]]"` links a note to one
//   context/tasks.json `areas`     the computer's goals and projects, from src/phone/cloud-areas.ts in naat-manager
import { AREAS, LIST } from "./tasks.js";
import { moves, SETTINGS } from "./review.js";

const NOTE = /^inbox\/(\d{4}-\d{2}-\d{2})-[^/]+\.md$/;
const DAYS = 60;
const MAX_NOTES = 12;
const nameOf = (path) => path.replace(/^.*\//, "").replace(/\.md$/, "");

/** Notes recent enough to show. */
export function recentNotes(paths, now = Date.now()) {
  const since = new Date(now - DAYS * 86400000).toISOString().slice(0, 10);
  return paths.filter((p) => NOTE.exec(p)?.[1] >= since);
}

export function parseNote(path, text) {
  const head = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const field = (name) => new RegExp(`^${name}:[ \\t]*(.*)$`, "m").exec(head?.[1] ?? "")?.[1].trim().replace(/^["']|["']$/g, "") ?? "";
  const body = text.slice(head?.[0].length ?? 0).trim();
  const title = /^#\s+(.+)$/m.exec(body)?.[1].trim();
  const words = title ? body.replace(/^#\s+.+$/m, "").trim() : body;
  // An address or a mark says less than the line next to it.
  const first = words.split("\n").find((l) => l.trim() && !/^(https?:\/\/\S+|>.*)$/.test(l.trim()));
  return {
    path, name: nameOf(path), day: NOTE.exec(path)?.[1], area: field("area"), task: field("kind") === "task", isGoal: field("type") === "goal",
    goal: field("goal").replace(/^\[\[|\]\]$/g, ""), title: title ?? (first ?? words).replace(/^\s*[-*]\s+(\[.\]\s+)?/, "").trim(), body: words,
    unread: (words.match(/^>\s*Link not read/gim) ?? []).length,
  };
}

/** Every area in order: { id, local, goals, projects, notes, tasks }. `tasks` are the open ones, with the area's name. */
export function areasOf(files, tasks) {
  const { paths } = files;
  const get = (p) => files.get(p);
  const list = files.json(LIST);
  const localOnly = files.json(SETTINGS)?.localOnly ?? ["self", "tribe"];
  const moved = moves(paths, get);
  const notes = recentNotes(paths).filter((p) => get(p)).map((p) => parseNote(p, get(p))).map((n) => ({ ...n, area: moved[n.path] ?? n.area })).reverse();
  return AREAS.map((id) => {
    if (localOnly.includes(id)) return { id, local: true, goals: [], projects: [], notes: [], tasks: [] };
    const sent = list?.areas?.[id] ?? { goals: [], projects: [] };
    const known = new Set(sent.goals.map((g) => g.name));
    const mine = notes.filter((n) => n.area === id && !n.task);
    // Once the computer has a goal, it says whether the goal is still there.
    const own = mine.filter((n) => n.isGoal && (known.has(n.name) || !list?.areas || !list.have?.includes(n.path)));
    const goals = [...sent.goals.map((g) => ({ ...own.find((n) => n.name === g.name), ...g })), ...own.filter((n) => !known.has(n.name))];
    return { id, local: false, goals, projects: sent.projects, notes: mine.filter((n) => !n.isGoal).slice(0, MAX_NOTES), tasks: tasks.filter((t) => t.area.toLowerCase() === id && !t.done) };
  });
}
