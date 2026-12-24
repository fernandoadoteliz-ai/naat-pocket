import assert from "node:assert/strict";
import { test } from "node:test";
import { groupOf, mergeTasks, newNotes, taskId, todosIn } from "../src/tasks.js";

const TODAY = "2026-12-28";
const NOTE = "inbox/2026-12-28-bank.md";

test("ids are the ones the computer makes (tests/cloud-tasks.test.ts in naat-manager has the same)", () => {
  assert.equal(taskId(NOTE, "Call the bank"), "0e9f1e81014541");
  assert.equal(taskId("inbox/a.md", "Café con Ana 🌵"), "1ba6a08adee132");
});

test("to-dos in a note: words, day, area, priority; done ones are left out", () => {
  const [bank, rent, ...rest] = todosIn(NOTE, "---\narea: fuel\nsource: chat\n---\nSome text\n- [ ] Call the bank ⏫ 📅 2026-12-30 #money\n- [x] Old\n- [ ] Pay [[Rent|the rent]]\n");
  assert.deepEqual(bank, { id: taskId(NOTE, "Call the bank"), text: "Call the bank", note: NOTE, area: "Fuel", day: "2026-12-30", high: true });
  assert.equal(rent.text, "Pay the rent");
  assert.equal(rest.length, 0);
});

test("subtasks count on their parent, and a repeating one marks it", () => {
  const tasks = todosIn(NOTE, "- [ ] Trip\n  - [ ] Tickets\n  - [x] Hotel\n  - [ ] Visa 📅 2026-12-29\n- [ ] Plants\n  - [ ] Water 🔁 every week\n");
  assert.deepEqual(tasks.map((t) => [t.text, t.subtasks, t.repeats]), [["Trip", 2, undefined], ["Visa", undefined, undefined], ["Plants", 1, true]]);
});

test("the computer's list and newer notes make one list by day", () => {
  const list = { have: ["inbox/old.md"], tasks: [{ id: "1", text: "Later", area: "", day: "2027-01-05" }, { id: "2", text: "Someday", area: "" }] };
  assert.deepEqual(newNotes(["inbox/old.md", NOTE, "me.md", "inbox/../x.md"], list), [NOTE]);
  const merged = mergeTasks(list, { [NOTE]: "- [ ] Bank 📅 2026-12-28\n- [ ] Next year 📅 2027-06-01\n" }, TODAY);
  assert.deepEqual(merged.map((t) => t.text), ["Bank", "Later", "Someday"]);
  assert.deepEqual(merged.map((t) => groupOf(t, TODAY)), ["Today", "Later", "No date"]);
  assert.deepEqual(mergeTasks(null, {}, TODAY), []);
});
