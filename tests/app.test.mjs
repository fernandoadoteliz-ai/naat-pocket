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
