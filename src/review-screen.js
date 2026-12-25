// Draws what na'at wants looked at: how notes were sorted, questions, the weekend plan.
import { el, markdown } from "./markdown.js";
import { taskFile } from "./review.js";
import { AREAS } from "./tasks.js";
import { dayLabel } from "./tasks-screen.js";

const name = (area) => (area ? area[0].toUpperCase() + area.slice(1) : "Inbox");
const stamp = (at) => new Date(at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export class ReviewScreen {
  constructor(box, files, draw) {
    this.box = box;
    this.files = files;
    this.draw = draw;
    this.moved = {}; // review id -> { note: area }, before it is approved
    this.typed = {}; // answers being typed, so a refresh doesn't lose them
  }

  answer(review, item, value) {
    document.activeElement?.blur(); // or show() would wait for the field
    return this.files.put({ [`answers/${review.id}-${item}.json`]: JSON.stringify({ ...value, at: new Date().toISOString() }) + "\n" }, "review: answer from the phone");
  }

  sorted(r) {
    const moved = r.sortedOk?.areas ?? (this.moved[r.id] ??= {});
    const rows = r.sorted.map((n) => {
      const area = moved[n.note] ?? n.area;
      const about = [n.goal ? "goal" : n.tasks ? "" : "note", n.tasks && `${n.tasks} task${n.tasks > 1 ? "s" : ""}`, n.unread && `${n.unread} link${n.unread > 1 ? "s" : ""} not read`].filter(Boolean).join(" · ");
      const pick = el("select", { "aria-label": `Area of ${n.text}`, disabled: !!r.sortedOk, onchange: (e) => {
        if (e.target.value === n.area) delete moved[n.note];
        else moved[n.note] = e.target.value;
        e.target.blur();
        this.draw();
      } }, ...(n.area ? [] : [el("option", { value: "" }, "Inbox")]), ...AREAS.map((a) => el("option", { value: a, selected: a === area }, name(a))));
      return el("div", { className: "sorted" }, el("span", {}, el("span", {}, n.text), el("small", {}, about)), pick);
    });
    const changes = Object.keys(moved).length;
    const end = r.sortedOk
      ? el("p", { className: "settled" }, changes ? `✓ Approved, ${changes} moved` : "✓ Approved")
      : el("div", { className: "choices" }, el("button", { className: "yes", onclick: () => this.answer(r, "s", { ok: true, areas: moved }) }, changes ? `Approve with ${changes} moved` : "Looks right"));
    return [el("h2", {}, "How I sorted your notes"), ...rows, end];
  }

  question(r, q, i) {
    const given = r.answers[i];
    if (given) return [el("p", { className: "question" }, q.text), el("p", { className: "settled" }, `✓ ${given.value}`)];
    const key = `${r.id}-q${i}`;
    const send = (value) => value.trim() && (delete this.typed[key], this.answer(r, `q${i}`, { value: value.trim() }));
    const field = el("input", { id: key, value: this.typed[key] ?? "", placeholder: q.options ? "Something else" : "Your answer", "aria-label": q.text, enterKeyHint: "send", oninput: (e) => (this.typed[key] = e.target.value) });
    return [
      el("p", { className: "question" }, q.text),
      ...(q.options ? [el("div", { className: "choices" }, ...q.options.map((o) => el("button", { onclick: () => send(o) }, o)))] : []),
      el("form", { className: "own", onsubmit: (e) => { e.preventDefault(); send(field.value); } }, field, el("button", {}, "send")),
    ];
  }

  planned(r, p, i) {
    const given = r.planned[i];
    const about = [name(p.area), p.day && dayLabel(p.day)].filter(Boolean).join(" · ");
    // A kept action becomes a to-do right here, without waiting for a run.
    const keep = () => this.files.put({ ...taskFile(`${p.text} #${p.area}`, p.day, new Date()), [`answers/${r.id}-p${i}.json`]: JSON.stringify({ value: "yes", at: new Date().toISOString() }) + "\n" }, "review: plan");
    return el("div", { className: "sorted" }, el("span", {}, el("span", {}, p.text), el("small", {}, about)),
      given ? el("span", { className: "settled" }, given.value === "yes" ? "✓ in your tasks" : "dropped")
        : el("span", { className: "choices" }, el("button", { className: "yes", onclick: keep }, "keep"), el("button", { onclick: () => this.answer(r, `p${i}`, { value: "no" }) }, "drop")));
  }

  /** How the habits went, in whole days; na'at's code adds them up. */
  week({ from, to, habits }) {
    const about = (h) => [h.before !== undefined && `${h.before} a week before`, h.since && `started ${dayLabel(h.since)}`].filter(Boolean).join(" · ");
    return [el("h2", {}, `Your week, ${dayLabel(from)} to ${dayLabel(to)}`),
      ...habits.map((h) => el("div", { className: "sorted" }, el("span", {}, el("span", {}, h.name), el("small", {}, about(h))), el("span", { className: h.kept >= h.days ? "settled" : "muted" }, `${h.kept} of ${h.days} days`)))];
  }

  show(list) {
    // Redrawing would close the keyboard under someone typing an answer.
    if (this.box.contains(document.activeElement) && document.activeElement.matches("input, select")) return;
    const nodes = list.flatMap((r) => [
      el("div", { className: "about muted" }, stamp(r.at)),
      ...(r.message ? [el("article", {}, ...markdown(r.message))] : []),
      ...(r.week ? this.week(r.week) : []),
      ...(r.sorted?.length ? this.sorted(r) : []),
      ...(r.skipped?.length ? [el("h2", {}, "Not sorted here"), ...r.skipped.map((n) => el("div", { className: "sorted" }, el("span", {}, el("span", {}, n.text), el("small", {}, n.why))))] : []),
      ...(r.questions?.length ? [el("h2", {}, r.questions.length > 1 ? "Questions" : "A question"), ...r.questions.flatMap((q, i) => this.question(r, q, i))] : []),
      ...(r.plan?.length ? [el("h2", {}, "Plan for the weekend"), ...r.plan.map((p, i) => this.planned(r, p, i))] : []),
    ]);
    if (!list.length) nodes.push(el("p", { className: "empty" }, "Nothing to review. na'at sorts your notes in the evening and shows you here."));
    const { score } = list[0] ?? {};
    if (score) nodes.push(el("div", { className: "about muted" }, `Sorted right so far: ${score.right} of ${score.total}`));
    this.box.replaceChildren(...nodes);
  }
}
