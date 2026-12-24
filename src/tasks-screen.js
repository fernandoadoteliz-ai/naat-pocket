// Draws the ongoing tasks. The state is in tasklist.js.
import { el } from "./markdown.js";
import { groupOf } from "./tasks.js";

const STALE = 48 * 3600 * 1000;

export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const dayLabel = (day) => new Date(`${day}T12:00:00`).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });

/** How many are late or due today, for the button. */
export const dueCount = (tasks, today) => tasks.filter((t) => !t.done && t.day && t.day <= today).length;

/** Say how old the list is, because the computer may have been off for days. */
function freshness(list) {
  if (!list) return el("p", {}, "Nothing from your computer yet. Its tasks arrive the next time na'at opens there.");
  const at = new Date(list.at);
  const when = at.toLocaleString("en", { weekday: "short", ...(Date.now() - at > STALE ? { month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" });
  return el("p", { className: Date.now() - at > STALE ? "accent" : "" }, `From your computer, ${when}`);
}

function row(task, today, toggle) {
  const about = [
    task.area || "Inbox",
    groupOf(task, today) !== "Today" && task.day && dayLabel(task.day),
    task.subtasks && `with ${task.subtasks} subtask${task.subtasks > 1 ? "s" : ""}`,
    task.repeats && "repeats, tick it in Obsidian",
  ].filter(Boolean).join(" · ");
  const words = el("span", {}, el("span", { className: "what" }, task.high ? el("b", { className: "accent" }, "! ") : "", task.text), el("small", {}, about));
  if (task.repeats) return el("div", { className: "task" }, el("i", { className: "mark none" }, "↻"), words);
  return el("button", { className: task.done ? "task done" : "task", role: "checkbox", "aria-checked": String(task.done), onclick: () => toggle(task) }, el("i", { className: "mark" }, task.done ? "✓" : ""), words);
}

/** `settled` are the tasks that were already ticked when the screen opened; they go last. */
export function drawTasks(box, tasklist, settled, today) {
  const { list } = tasklist;
  const groups = new Map();
  const tasks = tasklist.tasks(today);
  for (const t of tasks) {
    const name = t.done && settled.has(t.id) ? "Done" : groupOf(t, today);
    groups.set(name, [...(groups.get(name) ?? []), t]);
  }
  const nodes = [...groups].sort(([a], [b]) => (a === "Done") - (b === "Done")).flatMap(([name, rows]) => [
    el("h2", { className: name === "Late" ? "bad" : "" }, name),
    ...rows.map((t) => row(t, today, (task) => tasklist.toggle(task))),
  ]);
  if (!tasks.length) nodes.push(el("p", { className: "local" }, "Nothing due. Tell na'at what to remember and it shows up here."));
  const notes = [];
  if (tasks.some((t) => t.done)) notes.push(el("p", {}, "Ticked tasks are ticked on your computer at its next sync."));
  if (list?.hidden) notes.push(el("p", {}, `${list.hidden} private task${list.hidden > 1 ? "s stay" : " stays"} on your computer (Self and Tribe).`));
  if (tasklist.waiting && tasklist.error) notes.push(el("p", { className: "bad" }, "Your last ticks are saved on this phone and go out when you're online."));
  const top = box.scrollTop;
  box.replaceChildren(el("div", { className: "about muted" }, freshness(list)), ...nodes, el("div", { className: "about muted" }, ...notes));
  box.scrollTop = top;
}
