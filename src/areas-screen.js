// Draws the nine areas, and one of them: what it is working towards, what to do and what was noted.
import { areasOf } from "./areas.js";
import { el, markdown } from "./markdown.js";
import { dayLabel, localDay, taskRow, tasksOf } from "./tasks-screen.js";

const ABOUT = { self: "Mindset and values", vessel: "Health", tribe: "Family and friends", world: "Community", craft: "Art and learning", engine: "Work", fuel: "Money", sanctuary: "Home and travel", playground: "Fun" };
const name = (id) => id[0].toUpperCase() + id.slice(1);
const count = (n, one) => (n ? `${n} ${one}${n > 1 ? "s" : ""}` : "");
const line = (...parts) => parts.filter(Boolean).join(" · ");

export class AreasScreen {
  constructor(box, files, draw) {
    this.box = box;
    this.files = files;
    this.draw = draw;
    this.picked = null;
    this.open = new Set(); // unfolded notes, so a refresh doesn't fold them
  }

  pick(id) {
    this.picked = id;
    this.draw();
    this.box.scrollTop = 0;
  }

  row(a) {
    const now = [...a.goals, ...a.projects].slice(0, 3).map((x) => x.title).join(", ");
    const words = el("span", {}, el("span", { className: "what" }, name(a.id), el("span", { className: "muted" }, `  ${ABOUT[a.id]}`)),
      el("small", {}, a.local ? "Stays on your computer" : now || line(count(a.tasks.length, "task"), count(a.notes.length, "note")) || "Nothing yet"));
    return a.local ? el("div", { className: "task area" }, words) : el("button", { className: "task area", onclick: () => this.pick(a.id) }, words, el("span", { className: "count" }, a.tasks.length && now ? count(a.tasks.length, "task") : ""));
  }

  /** A title that unfolds to its whole text. */
  fold(n, about) {
    const words = [el("span", { className: "what" }, n.title), about ? el("small", {}, about) : ""];
    if (!n.body || n.body === n.title) return el("div", { className: "fold" }, ...words);
    const fold = el("details", { className: "fold", open: this.open.has(n.name) }, el("summary", {}, ...words), el("article", {}, ...markdown(n.body.replace(/^>\s?/gm, ""))));
    fold.addEventListener("toggle", () => (fold.open ? this.open.add(n.name) : this.open.delete(n.name)));
    return fold;
  }

  one(a) {
    const today = localDay();
    const part = (title, rows) => (rows.length ? [el("h2", {}, title), ...rows] : []);
    const aim = (x) => line(x.progress !== undefined && `${Math.round(x.progress * 100)}%`, x.due && `by ${dayLabel(x.due)}`, x.paused && "paused", count(x.unread, "link") && `${count(x.unread, "link")} not read`);
    const goalOf = (n) => a.goals.find((g) => g.name === n.goal)?.title;
    const nodes = [
      ...part("Working towards", a.goals.map((g) => this.fold(g, aim(g)))),
      ...part("Projects", a.projects.map((p) => this.fold(p, aim(p)))),
      ...part("To do", a.tasks.map((t) => taskRow(this.files, t, today))),
      ...part("Lately", a.notes.map((n) => this.fold(n, line(dayLabel(n.day), goalOf(n) && `for ${goalOf(n)}`, n.unread && `${count(n.unread, "link")} not read`)))),
    ];
    return [el("button", { className: "back", onclick: () => this.pick(null) }, "‹ all areas"), el("div", { className: "about" }, el("b", {}, name(a.id)), el("span", { className: "muted" }, `  ${ABOUT[a.id]}`)),
      ...(nodes.length ? nodes : [el("p", { className: "empty" }, `Nothing yet. A note with #${a.id} lands here once it's sorted.`)])];
  }

  show() {
    const areas = areasOf(this.files, tasksOf(this.files, localDay()));
    const one = areas.find((a) => a.id === this.picked && !a.local);
    this.box.replaceChildren(...(one ? this.one(one) : areas.map((a) => this.row(a))));
  }
}
