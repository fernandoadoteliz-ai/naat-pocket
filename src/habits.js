// Habits and the days they were kept, as files. Pure: no network, no disk. The same file is
// bin/habits.mjs in naat-cloud; change them together.
//   habits/<id>.json                    { name, area, days, least?, unit?, since, paused? }: `days` of every 7 to aim for
//   log/<yyyy-mm-dd>-<id>-<from>.json   { value?, at }: one day of one habit. `from` is tap, note or watch,
//                                       so the phone, a run and a Shortcut never write the same file
import { addDays, AREAS } from "./tasks.js";

const HABIT = /^habits\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/;
const LOG = /^log\/(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)-(tap|note|watch)\.json$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const WEEKS_BEFORE = 4;

export const logPath = (day, id, from) => `log/${day}-${id}-${from}.json`;
export const habitPaths = (paths) => paths.filter((p) => HABIT.test(p));
export const logPaths = (paths, since) => paths.filter((p) => LOG.exec(p)?.[1] >= since);

/** What is wrong with a habit, in words, or null. */
export function habitProblem(h) {
  if (typeof h?.name !== "string" || !h.name.trim() || h.name.length > 60) return "needs a name of at most 60 characters";
  if (!AREAS.includes(h.area)) return `needs one of these areas: ${AREAS.join(", ")}`;
  if (!Number.isInteger(h.days) || h.days < 1 || h.days > 7) return "needs days, from 1 to 7: how many of every 7 days to aim for";
  if (!DAY.test(h.since)) return "needs since, the day it started, like 2026-12-28";
  if (h.least !== undefined && !(h.least > 0)) return "has a least that isn't a number above 0";
  return null;
}

/** The habits in use, oldest first. `read(path)` gives a file's JSON, or null. */
export function habitsIn(paths, read) {
  return habitPaths(paths).map((p) => ({ ...read(p), id: HABIT.exec(p)[1] }))
    .filter((h) => !habitProblem(h) && !h.paused)
    .sort((a, b) => (a.since + a.id < b.since + b.id ? -1 : 1));
}

/** One day of a habit: { done, from, value? }. An entry without a number means it was done. */
export function dayOf(habit, day, paths, read) {
  const entries = ["tap", "note", "watch"].filter((from) => paths.includes(logPath(day, habit.id, from)))
    .map((from) => ({ from, value: read(logPath(day, habit.id, from))?.value }));
  const counts = (e) => e.value === undefined || e.value >= (habit.least ?? 0);
  const value = Math.max(...entries.map((e) => e.value ?? 0), 0);
  return { done: entries.some(counts), from: entries.map((e) => e.from), ...(value ? { value } : {}) };
}

/** The 7 days that end on `last`, oldest first. */
export const sevenDays = (last) => Array.from({ length: 7 }, (_, i) => addDays(last, i - 6));

/**
 * The 7 whole days before `today`, and how many days a week it was in the weeks before. Today is left out:
 * it isn't over. `before` needs at least one whole week since the habit started.
 */
export function weekOf(habits, today, paths, read) {
  const last = addDays(today, -1);
  const kept = (h, end) => sevenDays(end).filter((d) => dayOf(h, d, paths, read).done).length;
  const rows = habits.filter((h) => h.since <= last).map((h) => {
    const ends = Array.from({ length: WEEKS_BEFORE }, (_, i) => addDays(last, -7 * (i + 1))).filter((end) => sevenDays(end)[0] >= h.since);
    const before = ends.length && Math.round((ends.reduce((n, end) => n + kept(h, end), 0) / ends.length) * 10) / 10;
    return { name: h.name, area: h.area, kept: kept(h, last), days: h.days, ...(ends.length ? { before } : {}), ...(h.since > sevenDays(last)[0] ? { since: h.since } : {}) };
  });
  return rows.length ? { from: sevenDays(last)[0], to: last, habits: rows } : null;
}
