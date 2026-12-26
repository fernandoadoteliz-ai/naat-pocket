// The mascot: every drawing is whole, and on the page its pose follows the mood until a tap changes it.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { COLORS, frames, POSES } from "../src/xolo.js";
import { fakeGitHub, KEY } from "./fake-github.mjs";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
let browser, site;
before(async () => { browser = await chromium.launch(); site = await serve(); });
after(async () => { await browser.close(); site.close(); });

test("every pose and mood is a full grid of known colors, and only offline stays still", () => {
  for (const pose of POSES) for (const mood of ["idle", "thinking", "notes", "offline"]) {
    const drawn = frames(pose, mood);
    assert.equal(drawn.length, mood === "offline" ? 1 : 2);
    for (const rows of drawn) {
      assert.ok(rows.length % 2 === 0 && rows.length <= 12, `${pose} ${mood}: ${rows.length} rows`);
      for (const row of rows) assert.ok(row.length === rows[0].length && [...row].every((c) => c === "." || COLORS[c]), `${pose} ${mood}: ${row}`);
    }
    if (drawn[1]) assert.notDeepEqual(drawn[0], drawn[1]);
  }
});

test("it rests, holds waiting notes, stands while sorting, sleeps offline, and a tap changes the pose", async () => {
  const hub = fakeGitHub();
  const page = await (await browser.newContext({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true, serviceWorkers: "block" })).newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => /Content Security/.test(m.text()) && problems.push(m.text()));
  await hub.route(page);
  await page.goto(site.url);
  assert.equal(await page.locator("#xolo").isVisible(), false);
  await page.fill("#input", KEY);
  await page.click("#signin");
  await page.waitForSelector("#xolo.idle[data-pose=lie]");

  const pose = () => page.locator("#xolo").getAttribute("data-pose");
  await page.focus("#input");
  await page.tap("#xolo");
  assert.equal(await pose(), "sit");
  assert.equal(await page.evaluate(() => document.activeElement.id), "input");
  await page.tap("#xolo");
  assert.equal(await pose(), "stand");
  // A redraw keeps the pose that was picked.
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await page.waitForTimeout(200);
  assert.equal(await pose(), "stand");
  await page.tap("#xolo");
  assert.equal(await pose(), "lie");

  await page.fill("#input", "An idea");
  await page.click("#add-note");
  await page.waitForSelector("#xolo.notes[data-pose=sit]");
  await page.click("text=sort now");
  await page.waitForSelector("#xolo.thinking[data-pose=stand]");
  hub.offline = true;
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await page.waitForSelector("#xolo.offline[data-pose=lie]");

  const [dog, box] = await Promise.all(["#xolo", "#composer"].map((s) => page.locator(s).boundingBox()));
  assert.ok(Math.abs(dog.y + dog.height - box.y) < 1.5 && dog.x + dog.width <= box.x + box.width, "it lies on the box");
  assert.ok(dog.width >= 44 && dog.height >= 44, "it is big enough to tap");
  assert.deepEqual(problems, []);
});
