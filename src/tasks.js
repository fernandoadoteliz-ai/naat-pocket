// The task list as files. Pure: no network, no DOM. The same file is
// bin/tasks.mjs in naat-cloud; src/phone/cloud-tasks.ts in naat-manager writes the list.
//   context/tasks.json      the computer's open tasks, written when na'at syncs there
//   inbox/<name>.md         notes na'at kept; a `- [ ]` line in one is a to-do
//   ticks/<id>.json         one task ticked on the phone; the computer applies and removes it
export const LIST = "context/tasks.json";
const NOTE = /^inbox\/[\p{L}\p{N}][\p{L}\p{N}._ -]*\.md$/u;
const TICK = /^ticks\/([0-9a-f]{14})\.json$/;
export const AREAS = ["self", "vessel", "tribe", "world", "craft", "engine", "fuel", "sanctuary", "playground"];
const DAYS_AHEAD = 14;

export const tickPath = (id) => `ticks/${id}.json`;
export const tickOf = (path) => TICK.exec(path)?.[1];
/** Notes the computer hasn't copied yet; the to-dos of the others are in its list. */
export const newNotes = (paths, list) => paths.filter((p) => NOTE.test(p) && !list?.have?.includes(p));

export function addDays(day, n) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 53-bit hash (cyrb53) as 14 hex digits, the same the computer makes. */
export function taskId(note, text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const ch of `${note}\n${text}`) {
    a = Math.imul(a ^ ch.codePointAt(0), 2654435761);
    b = Math.imul(b ^ ch.codePointAt(0), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, "0");
}

/** The words of a task without dates, marks, tags and link brackets. Same as naat-manager's cleanTaskText. */
function clean(s) {
  return s
    .replace(/(📅|⏳|🛫|✅|➕)\uFE0F?\s*\d{4}-\d{2}-\d{2}/gu, "")
    .replace(/🔁\uFE0F?[^📅⏳🛫✅⏫🔼🔽]*/gu, "")
    .replace(/[⏫🔼🔽]\uFE0F?/gu, "")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/(^|\s)#[\w/-]+/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const dated = (mark, s) => new RegExp(`${mark}\\uFE0F?\\s*(\\d{4}-\\d{2}-\\d{2})`, "u").exec(s)?.[1];
const areaName = (id) => (AREAS.includes(id) ? id[0].toUpperCase() + id.slice(1) : "");

/** The open to-dos of one note. */
export function todosIn(note, text) {
  const area = /^---\r?\n[\s\S]*?^area:\s*(\S+)[\s\S]*?^---/m.exec(text)?.[1] ?? "";
  const out = [];
  let above = []; // tasks the current line may be nested under
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\s*)[-*]\s+\[([ xX/-])\]\s+(.*)$/.exec(line);
    if (!m) {
      if (line.trim() && !/^\s/.test(line)) above = [];
      continue;
    }
    const indent = m[1].replace(/\t/g, "    ").length;
    above = above.filter((p) => p.indent < indent);
    const open = !/[xX]/.test(m[2]);
    const words = clean(m[3]);
    const task = { indent, id: taskId(note, words), text: words, note, area: areaName(area) || areaName(AREAS.find((a) => m[3].toLowerCase().includes(`#${a}`))) };
    const day = dated("⏳", m[3]) ?? dated("📅", m[3]) ?? dated("🛫", m[3]);
    if (day) task.day = day;
    if (m[3].includes("⏫")) task.high = true;
    if (open) {
      for (const p of above) p.subtasks = (p.subtasks ?? 0) + 1;
      if (m[3].includes("🔁")) for (const p of [...above, task]) p.repeats = true;
      // A subtask with no date of its own shows as a number on its parent.
      if (words && (day || !above.length)) out.push(task);
    }
    above.push(task);
  }
  return out.map(({ indent: _, ...t }) => t);
}

/** The computer's list and the to-dos of newer notes ({ path: text }), as one list by day. */
export function mergeTasks(list, notes, today) {
  const until = addDays(today, DAYS_AHEAD);
  const phone = Object.entries(notes).flatMap(([path, text]) => todosIn(path, text)).filter((t) => !t.day || t.day <= until);
  const all = new Map([...(list?.tasks ?? []), ...phone].map((t) => [t.id, t]));
  const key = (t) => `${t.day ?? "9999"}${t.high ? 0 : 1}${t.text}`;
  return [...all.values()].sort((a, b) => (key(a) < key(b) ? -1 : 1));
}

/** Which heading a task goes under. */
export function groupOf(task, today) {
  if (!task.day) return "No date";
  if (task.day < today) return "Late";
  if (task.day === today) return "Today";
  return task.day <= addDays(today, 7) ? "Next 7 days" : "Later";
}
