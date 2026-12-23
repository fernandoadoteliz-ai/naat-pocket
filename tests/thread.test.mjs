import assert from "node:assert/strict";
import { test } from "node:test";
import { answerSeconds, dateOf, idFor, parseMessage, pathFor, unanswered } from "../src/thread.js";

const at = (iso) => idFor(new Date(iso));
const me = (iso, text = "hi") => parseMessage(pathFor(at(iso), "me"), text);
const naat = (iso, through) => parseMessage(pathFor(at(iso), "naat"), `---\nthrough: ${at(through)}\n---\nok\n`);

test("an id is a time, both ways", () => {
  assert.equal(at("2026-12-23T03:55:12.123Z"), "20261223T035512123Z");
  assert.equal(dateOf("20261223T035512123Z").toISOString(), "2026-12-23T03:55:12.123Z");
  assert.equal(pathFor("20261223T035512123Z", "me"), "chat/2026-12/20261223T035512123Z-me.md");
});

test("the owner's text is kept as written, even when it looks like frontmatter", () => {
  assert.equal(me("2026-12-23T01:00:00Z", "---\nthrough: x\n---\nhi\n").text, "---\nthrough: x\n---\nhi");
});

test("other files are not messages", () => {
  assert.equal(parseMessage("chat/notes.md", "x"), null);
  assert.equal(parseMessage("inbox/20261223T035512123Z-me.md", "x"), null);
});

test("a Shortcut capture is the owner's message, at the time in its name", () => {
  const m = parseMessage("chat/phone/2026-12-22-215512-0600.md", "Buy milk\n");
  assert.deepEqual([m.id, m.who, m.text], ["20261223T035512000Z", "me", "Buy milk"]);
  assert.equal(parseMessage("chat/phone/2026-12-22-215512.md", "x"), null);
});

test("a message waits until a reply covers it", () => {
  const [a, b, c] = [me("2026-12-23T01:00:00Z"), me("2026-12-23T01:00:10Z"), me("2026-12-23T01:00:40Z")];
  // c was written before the reply landed, but the reply doesn't cover it.
  const r = naat("2026-12-23T01:01:00Z", "2026-12-23T01:00:10Z");
  assert.deepEqual(unanswered([a, b, c, r]), [c]);
  assert.equal(answerSeconds([a, b, c, r], r), 60);
});
