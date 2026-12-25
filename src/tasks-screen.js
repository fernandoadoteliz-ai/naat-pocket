// Draws the ongoing tasks and the notes waiting to be sorted.
import { el } from "./markdown.js";
import { groupOf, LIST, mergeTasks, newNotes, tickPath } from "./tasks.js";
import { forMuse, museText, museTitle } from "./muse.js";
import { captureId, moves, SETTINGS, unsorted } from "./review.js";

const STALE = 48 * 3600 * 1000;

export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const dayLabel = (day) => new Date(`${day}T12:00:00`).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });

/** The computer's list and newer to-dos, each with `done` when ticked here. */
export function tasksOf(files, today) {
  const { paths } = files;
  const moved = moves(paths, (p) => files.get(p));
  const text = (p) => (moved[p] ? files.get(p).replace(/^area:.*$/m, `area: ${moved[p]}`) : files.get(p));
  const list = files.json(LIST);
  const notes = Object.fromEntries(newNotes(paths, list).filter((p) => files.get(p)).map((p) => [p, text(p)]));
  return mergeTasks(list, notes, today).map((t) => ({ ...t, done: files.has(tickPath(t.id)) }));
}

export function toggle(files, task) {
  const tick = { text: task.text, ...(task.note ? { note: task.note } : {}), at: new Date().toISOString() };
  return files.put({ [tickPath(task.id)]: task.done ? null : JSON.stringify(tick) + "\n" }, task.done ? "tasks: unticked on the phone" : "tasks: ticked on the phone");
}

/** Say how old the list is, because the computer may have been off for days. */
function freshness(list) {
  if (!list) return el("p", {}, "Your computer hasn't sent its tasks yet. They arrive the next time na'at opens there.");
  const at = new Date(list.at);
  const old = Date.now() - at > STALE;
  const when = at.toLocaleString("en", { weekday: "short", ...(old ? { month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" });
  return el("p", { className: old ? "accent" : "" }, `From your computer, ${when}`);
}

export function taskRow(files, task, today) {
  const about = [
    task.area || "Inbox",
    groupOf(task, today) !== "Today" && task.day && dayLabel(task.day),
    task.subtasks && `with ${task.subtasks} subtask${task.subtasks > 1 ? "s" : ""}`,
    task.repeats && "repeats, tick it in Obsidian",
  ].filter(Boolean).join(" · ");
  const words = el("span", {}, el("span", { className: "what" }, task.high ? el("b", { className: "accent" }, "! ") : "", task.text), el("small", {}, about));
  if (task.repeats) return el("div", { className: "task" }, el("i", { className: "mark none" }, "↻"), words);
  return el("button", { className: task.done ? "task done" : "task", role: "checkbox", "aria-checked": String(task.done), onclick: () => toggle(files, task) }, el("i", { className: "mark" }, task.done ? "✓" : ""), words);
}

/** "20:30" as "8:30 PM". */
export function eveningTime(files) {
  const [h, m] = (files.json(SETTINGS)?.evening ?? "20:30").split(":");
  return new Date(2026, 0, 1, h, m).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
}

function toSort(files, sorting, sortNow) {
  const notes = unsorted(files.paths, (p) => files.get(p)).reverse();
  if (!notes.length) return [];
  return [
    el("h2", { className: "split" }, el("span", {}, "To sort"), sorting ? el("span", {}, "sorting…") : el("button", { onclick: sortNow }, "sort now")),
    ...notes.map((p) => el("div", { className: "task" }, el("i", { className: "mark none" }, "·"),
      el("span", {}, el("span", { className: "what note" }, museTitle(files.get(p) ?? "") ?? files.get(p)?.trim() ?? "…"), el("small", {}, p in files.pending ? "saved on this phone" : captureId(p) ? `na'at sorts it at ${eveningTime(files)}` : "")))),
  ];
}

function museLinks(files, askMuse, pasteMuse) {
  const links = forMuse(files.paths, (p) => files.get(p));
  if (!links.length) return [];
  return [
    el("h2", { className: "split" }, el("span", {}, "For Muse"), el("div", {}, el("button", { onclick: () => askMuse(museText(links)) }, "send list"), el("button", { onclick: pasteMuse }, "paste answer"))),
    el("div", { className: "about muted" }, `${links.length} post${links.length > 1 ? "s" : ""} still waiting for Muse. You can send the list yourself, copy its answer and paste it here.`),
  ];
}

/** `settled` are the tasks that were already ticked when the screen opened; they go last. */
export function drawTasks(box, files, { settled, sorting, sortNow, askMuse, pasteMuse }) {
  const today = localDay();
  const list = files.json(LIST);
  const groups = new Map();
  const tasks = tasksOf(files, today);
  for (const t of tasks) {
    const name = t.done && settled.has(t.id) ? "Done" : groupOf(t, today);
    groups.set(name, [...(groups.get(name) ?? []), t]);
  }
  const draw = ([name, rows]) => [el("h2", { className: name === "Late" ? "bad" : "" }, name), ...rows.map((t) => taskRow(files, t, today))];
  const done = groups.get("Done");
  groups.delete("Done");
  const nodes = [...[...groups].flatMap(draw), ...toSort(files, sorting, sortNow), ...museLinks(files, askMuse, pasteMuse), ...(done ? draw(["Done", done]) : [])];
  if (!nodes.length) nodes.push(el("p", { className: "empty" }, files.loaded ? "Nothing due. Add a task or a note below." : "Loading"));
  const notes = [];
  if (tasks.some((t) => t.done)) notes.push(el("p", {}, "Ticked tasks are ticked on your computer at its next sync."));
  if (list?.hidden) notes.push(el("p", {}, `${list.hidden} private task${list.hidden > 1 ? "s stay" : " stays"} on your computer (Self and Tribe).`));
  box.replaceChildren(el("div", { className: "about muted" }, freshness(list)), ...nodes, el("div", { className: "about muted" }, ...notes));
}
