// Habits in the real page, against the fake GitHub.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fakeGitHub, KEY } from "./fake-github.mjs";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
let browser, site;
before(async () => { browser = await chromium.launch(); site = await serve(); });
after(async () => { await browser.close(); site.close(); });

const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString("en-CA");
const READ = { name: "Read 10 pages", area: "craft", days: 5, least: 10, unit: "pages", since: day(-20) };
const log = (n, from, value) => ({ [`log/${day(n)}-read-${from}.json`]: JSON.stringify(value ? { value } : {}) });
const under = (hub, dir) => Object.keys(hub.files).filter((f) => f.startsWith(dir));
const settled = (page) => page.waitForFunction(() => localStorage.getItem("naat.pending") === "{}");

async function open(hub) {
  const page = await (await browser.newContext({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true, serviceWorkers: "block" })).newPage();
  page.problems = [];
  page.on("pageerror", (e) => page.problems.push(e.message));
  page.on("console", (m) => /Content Security/.test(m.text()) && page.problems.push(m.text()));
  await hub.route(page);
  await page.goto(site.url);
  await page.fill("#input", KEY);
  await page.click("#signin");
  await page.waitForSelector("#add-task");
  return page;
}

test("one tap logs today, another takes it back, without starting Claude", async () => {
  const hub = fakeGitHub({ "habits/read.json": JSON.stringify(READ), ...log(-1, "tap"), ...log(-2, "note", 14), ...log(-3, "note", 4), ...log(-9, "tap") });
  const page = await open(hub);
  const row = page.locator(".habit");
  await page.waitForSelector("text=2 of 5 days");
  assert.equal(await row.locator(".dots").innerText(), "····●●·");
  await row.click();
  await page.waitForSelector("text=3 of 5 days");
  await settled(page);
  assert.ok(hub.files[`log/${day(0)}-read-tap.json`]);
  await row.click();
  await page.waitForSelector("text=2 of 5 days");
  await settled(page);
  assert.equal(under(hub, `log/${day(0)}`).length, 0);
  assert.equal(hub.rings, 0);
  assert.deepEqual(page.problems, []);
});

test("a tap made offline is kept through a restart and sent later", async () => {
  const hub = fakeGitHub({ "habits/read.json": JSON.stringify(READ) });
  const page = await open(hub);
  await page.waitForSelector(".habit");
  hub.offline = true;
  await page.click(".habit");
  await page.waitForSelector("text=saved, offline");
  await page.reload();
  await page.waitForSelector(".habit.done");
  hub.offline = false;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await settled(page);
  assert.equal(under(hub, "log/").length, 1);
});

test("a day logged by a note shows its amount and has nothing to tap; habits show under their area", async () => {
  const page = await open(fakeGitHub({ "habits/read.json": JSON.stringify(READ), "habits/old.json": JSON.stringify({ ...READ, name: "Old", paused: true }), ...log(0, "note", 14) }));
  await page.waitForSelector("text=14 pages today");
  assert.equal(await page.locator("button.habit").count(), 0);
  assert.equal(await page.locator(".habit").count(), 1);
  await page.click("#tabs button:has-text('areas')");
  await page.click(".area:has-text('Craft')");
  await page.waitForSelector("#areas .habit");
  await page.click("text=all areas");
  await page.click(".area:has-text('Fuel')");
  assert.equal(await page.locator("#areas .habit").count(), 0);
});

test("the tasks screen has no habits part until there is a habit", async () => {
  const page = await open(fakeGitHub());
  await page.waitForSelector("text=Nothing due");
  assert.equal(await page.locator("text=Habits").count(), 0);
});

test("the Friday review shows the week, even with nothing else in it", async () => {
  const id = new Date(Date.now() - 60000).toISOString().replace(/[-:.]/g, "");
  const week = { from: day(-7), to: day(-1), habits: [{ name: "Read 10 pages", area: "craft", kept: 5, days: 5, before: 2.5 }, { name: "Stretch", area: "vessel", kept: 1, days: 3, since: day(-3) }] };
  const page = await open(fakeGitHub({ [`review/${id}.json`]: JSON.stringify({ v: 1, at: new Date().toISOString(), kind: "evening", handled: [], week }) }));
  await page.click("#tabs button:has-text('review')");
  await page.waitForSelector("h2:has-text('Your week')");
  assert.match(await page.locator("#review").innerText(), /Read 10 pages\s+2\.5 a week before\s+5 of 5 days\s+Stretch\s+started .*\s+1 of 3 days/);
  assert.deepEqual(page.problems, []);
});
