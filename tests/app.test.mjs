// The real page in Chromium, sized like an iPhone, against the fake GitHub.
// Needs Playwright on the machine; nothing here ships with the app.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { idFor, pathFor } from "../src/thread.js";
import { fakeGitHub, KEY } from "./fake-github.mjs";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
let browser, site;
before(async () => { browser = await chromium.launch(); site = await serve(); });
after(async () => { await browser.close(); site.close(); });

const ago = (s) => idFor(new Date(Date.now() - s * 1000));
const answer = (hub, text) => {
  const last = Object.keys(hub.files).filter((p) => p.endsWith("-me.md")).sort().at(-1).match(/(\w+)-me/)[1];
  hub.files[pathFor(ago(0), "naat")] = `---\nthrough: ${last}\n---\n${text}\n`;
};

async function open(hub, { signedIn = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const page = await context.newPage();
  page.problems = [];
  page.on("pageerror", (e) => page.problems.push(e.message));
  page.on("console", (m) => /Content Security/.test(m.text()) && page.problems.push(m.text()));
  await hub.route(page);
  await page.goto(site.url);
  if (signedIn) {
    await page.fill("#input", KEY);
    await page.click("text=sign in >> nth=-1");
    await page.waitForSelector("text=commands");
  }
  return page;
}
const send = async (page, text) => { await page.fill("#input", text); await page.click("#hints button >> nth=0"); };

test("a wrong key is refused and not kept", async () => {
  const page = await open(fakeGitHub(), { signedIn: false });
  await send(page, "nope");
  await page.waitForSelector("text=doesn't know this key");
  assert.equal(await page.evaluate(() => localStorage.getItem("naat.key")), null);
  assert.deepEqual(page.problems, []);
});

test("a message is saved, rings the bell once, and its reply shows up", async () => {
  const hub = fakeGitHub();
  const page = await open(hub);
  await send(page, "¿Qué hago este fin de semana? 🌵");
  await page.waitForSelector("text=na'at is on it");
  assert.deepEqual(Object.values(hub.files), ["¿Qué hago este fin de semana? 🌵\n"]);
  await page.waitForFunction(() => localStorage.getItem("naat.bell") === "1");
  assert.equal(hub.rings, 1);
  assert.doesNotMatch(hub.issues[0].body, /semana/);
  answer(hub, "Two things:\n1. **Rest**\n2. Call `Ana`");
  await page.waitForSelector("article b", { timeout: 8000 });
  assert.equal(await page.locator("text=na'at is on it").count(), 0);
  assert.deepEqual(page.problems, []);
});

test("a message written offline is kept, then sent once", async () => {
  const hub = fakeGitHub();
  const page = await open(hub);
  hub.offline = true;
  await send(page, "Buy milk");
  await page.waitForSelector("text=saved on this phone");
  await page.reload();
  await page.waitForSelector("text=Buy milk");
  hub.offline = false;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await page.waitForSelector("text=na'at is on it");
  assert.equal(Object.keys(hub.files).length, 1);
  assert.equal(await page.locator(".me").count(), 1);
});

test("a write that collides with a reply is tried again", async () => {
  const hub = fakeGitHub();
  const page = await open(hub);
  hub.conflicts = 2;
  await send(page, "Hello");
  await page.waitForSelector("text=na'at is on it");
  assert.equal(Object.keys(hub.files).length, 1);
});

test("HTML and unsafe links in a reply stay text", async () => {
  const hub = fakeGitHub({ [pathFor(ago(60), "me")]: "hi\n" });
  answer(hub, "<img src=x onerror=alert(1)> [x](javascript:alert(1))");
  const page = await open(hub);
  await page.waitForSelector("article");
  assert.equal(await page.locator("article img, article a").count(), 0);
});

test("a long chat loads its last part first", async () => {
  const files = {};
  for (let i = 0; i < 55; i++) files[pathFor(ago(9000 - i * 60), "me")] = `note ${i}\n`;
  const page = await open(fakeGitHub(files));
  await page.waitForSelector("text=note 54");
  assert.equal(await page.locator(".me").count(), 40);
  await page.click("text=earlier");
  await page.waitForSelector("text=/^note 0$/");
  assert.equal(await page.locator(".me").count(), 55);
});

test("a Shortcut capture shows up in its place in the chat", async () => {
  const [day, time] = new Date(Date.now() - 90000).toISOString().split("T");
  const page = await open(fakeGitHub({
    [pathFor(ago(120), "me")]: "before\n",
    [`chat/phone/${day}-${time.slice(0, 8).replace(/:/g, "")}+0000.md`]: "from the Shortcut\n",
    [pathFor(ago(60), "me")]: "after\n",
  }));
  await page.waitForSelector("text=from the Shortcut");
  assert.deepEqual(await page.locator(".me").allInnerTexts().then((t) => t.map((x) => x.replace(/❯\s*/, ""))), ["before", "from the Shortcut", "after"]);
});

test("commands: help lists them, look changes the background, out forgets the key", async () => {
  const page = await open(fakeGitHub());
  await page.click("text=commands");
  await page.click("text=/look");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(17, 19, 23)");
  await send(page, "/out");
  await page.waitForSelector("text=Signed out");
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ["naat.look"]);
});

// --- ongoing tasks ---

const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString("en-CA");
const LIST = "context/tasks.json";
const list = (tasks, extra = {}) => ({ [LIST]: JSON.stringify({ v: 1, at: new Date().toISOString(), today: day(0), hidden: 2, inbox: 0, have: ["inbox/old.md"], tasks, ...extra }) });
const ids = ["00000000000001", "00000000000002", "00000000000003"];
const TASKS = [
  { id: ids[0], text: "Send invoice", area: "Engine", day: day(-2) },
  { id: ids[1], text: "Book physio", area: "Vessel", day: day(0), subtasks: 1 },
  { id: ids[2], text: "Water plants", area: "Sanctuary", day: day(1), repeats: true },
];
const ticks = (hub) => Object.keys(hub.files).filter((f) => f.startsWith("ticks/"));

test("the tasks button opens the computer's tasks and newer to-dos from phone notes", async () => {
  const hub = fakeGitHub({ ...list(TASKS), "inbox/old.md": "- [ ] Already on the list\n", "inbox/new.md": "---\narea: fuel\n---\n- [ ] Call the bank\n" });
  const page = await open(hub);
  await page.waitForSelector("#switch:has-text('tasks 2')");
  await page.click("#switch");
  assert.deepEqual(await page.locator("#tasks h2").allInnerTexts(), ["Late", "Today", "Next 7 days", "No date"]);
  assert.deepEqual(await page.locator("#tasks .what").allInnerTexts(), ["Send invoice", "Book physio", "Water plants", "Call the bank"]);
  assert.match(await page.locator("#tasks").innerText(), /From your computer[\s\S]*2 private tasks stay/);
  assert.equal(await page.locator("#composer").isVisible(), false);
  await page.click("#switch");
  assert.equal(await page.locator("#composer").isVisible(), true);
  assert.deepEqual(page.problems, []);
});

test("ticking saves one file without starting Claude; tapping again takes it back", async () => {
  const hub = fakeGitHub(list(TASKS));
  const page = await open(hub);
  await page.click("#switch:has-text('tasks 2')");
  await page.click("text=Send invoice");
  await page.waitForFunction(() => localStorage.getItem("naat.ticks") === "{}");
  assert.deepEqual(ticks(hub), [`ticks/${ids[0]}.json`]);
  assert.equal(JSON.parse(hub.files[ticks(hub)[0]]).text, "Send invoice");
  assert.equal(hub.rings, 0);
  assert.equal(await page.locator(".task.done").count(), 1);
  await page.click("text=Send invoice");
  await page.waitForSelector(".task.done", { state: "detached" });
  await page.waitForFunction(() => localStorage.getItem("naat.ticks") === "{}");
  assert.deepEqual(ticks(hub), []);
});

test("a tick made offline is kept and sent later", async () => {
  const hub = fakeGitHub(list(TASKS));
  const page = await open(hub);
  await page.click("#switch:has-text('tasks 2')");
  hub.offline = true;
  await page.click("text=Book physio");
  await page.waitForSelector("text=saved on this phone");
  await page.reload();
  await page.click("#switch:has-text('tasks 1')");
  await page.waitForSelector(".task.done");
  hub.offline = false;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await page.waitForFunction(() => localStorage.getItem("naat.ticks") === "{}");
  assert.deepEqual(ticks(hub), [`ticks/${ids[1]}.json`]);
});

test("a repeating task has no tick, and an applied tick leaves with its task", async () => {
  const hub = fakeGitHub({ ...list(TASKS), [`ticks/${ids[0]}.json`]: "{}" });
  const page = await open(hub);
  await page.click("#switch:has-text('tasks 1')");
  assert.deepEqual((await page.locator("#tasks h2").allInnerTexts()).at(-1), "Done");
  assert.equal(await page.locator("button.task:has-text('Water plants')").count(), 0);
  delete hub.files[`ticks/${ids[0]}.json`];
  Object.assign(hub.files, list(TASKS.slice(1)));
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await page.waitForSelector("text=Send invoice", { state: "detached" });
});
