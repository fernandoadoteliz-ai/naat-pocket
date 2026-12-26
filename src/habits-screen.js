// Draws the habits: one tap logs today, and seven dots show the last 7 days.
import { dayOf, habitsIn, logPath, sevenDays } from "./habits.js";
import { el } from "./markdown.js";

function toggle(files, habit, today, tapped) {
  const text = tapped ? null : JSON.stringify({ at: new Date().toISOString() }) + "\n";
  return files.put({ [logPath(today, habit.id, "tap")]: text }, tapped ? "habit: taken back on the phone" : "habit: logged on the phone");
}

function row(files, habit, today) {
  const { paths } = files;
  const days = sevenDays(today).map((d) => dayOf(habit, d, paths, (p) => files.json(p)));
  const now = days.at(-1);
  const kept = days.filter((d) => d.done).length;
  const amount = now.value && `${now.value}${habit.unit ? ` ${habit.unit}` : ""} today`;
  const inside = [
    el("i", { className: "mark" }, now.done ? "✓" : ""),
    el("span", {}, el("span", {}, habit.name), el("small", {}, [`${kept} of ${habit.days} days`, amount].filter(Boolean).join(" · "))),
    el("span", { className: "dots", "aria-hidden": "true" }, ...days.map((d) => (d.done ? el("b", {}, "●") : "·"))),
  ];
  const tapped = now.from.includes("tap");
  const className = now.done ? "task habit done" : "task habit";
  // Done by a note or the watch: there is no tap to take back.
  if (now.done && !tapped) return el("div", { className }, ...inside);
  return el("button", { className, role: "checkbox", "aria-checked": String(now.done), onclick: () => toggle(files, habit, today, tapped) }, ...inside);
}

/** All habits, or those of one area. Nothing at all while there are none. */
export function drawHabits(files, today, area) {
  const habits = habitsIn(files.paths, (p) => files.json(p)).filter((h) => !area || h.area === area);
  return habits.length ? [el("h2", {}, "Habits"), ...habits.map((h) => row(files, h, today))] : [];
}
