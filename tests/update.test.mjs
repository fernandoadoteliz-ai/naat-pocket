// Opening the app: a whole version at a time, with any signal, and never a silent black screen.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("../", import.meta.url);
const sw = readFileSync(new URL("sw.js", root), "utf8");
const FILES = JSON.parse(/const FILES = (\[[\s\S]*?\]);/.exec(sw)[1]);
const NAME = /const CACHE = "(.*)"/.exec(sw)[1];
let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser.close());

test("sw.js lists every file and carries their fingerprint", () => {
  for (const f of readdirSync(new URL("src/", root))) assert.ok(FILES.includes(`src/${f}`), `src/${f} is missing from sw.js`);
  const hash = createHash("sha256");
  for (const f of FILES) hash.update(readFileSync(new URL(f === "./" ? "index.html" : f, root)));
  assert.equal(NAME, `naat-${hash.digest("hex").slice(0, 12)}`, "Put this name in sw.js as CACHE");
});

test("it opens without the server once installed", async () => {
  const site = await serve();
  const page = await (await browser.newContext()).newPage();
  await page.goto(site.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  site.close();
  await page.reload();
  await page.waitForSelector("text=Sign in with your GitHub key");
});

test("an open app moves to a new version by itself, but not to half of one", async () => {
  const site = await serve();
  const context = await browser.newContext();
  const page = await context.newPage();
  // The version before this one, as the phone has it.
  await context.route("**/sw.js", (r) => r.fulfill({ contentType: "text/javascript", body: `const CACHE = "naat-4";
    self.addEventListener("install", () => self.skipWaiting());
    self.addEventListener("activate", (e) => e.waitUntil(caches.open(CACHE).then(() => self.clients.claim())));` }));
  await page.goto(site.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.reload();
  await page.evaluate(() => { window.old = true; });

  const back = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await context.unroute("**/sw.js");
  await context.route("**/style.css", (r) => r.fulfill({ contentType: "text/css", body: "/* old */" }));
  await back();
  await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => caches.keys()), ["naat-4"]);
  assert.equal(await page.evaluate(() => window.old), true);

  await context.unroute("**/style.css");
  await back();
  await page.waitForFunction(() => !window.old);
  await page.waitForSelector("text=Sign in with your GitHub key");
  assert.deepEqual(await page.evaluate(() => caches.keys()), [NAME]);
  site.close();
});

test("when a file is broken it says so, and try again gets out", async () => {
  const site = await serve();
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await context.route("**/src/tasks.js", (r) => r.fulfill({ contentType: "text/javascript", body: "export const old = 1;" }));
  await page.goto(site.url);
  await page.waitForSelector("text=na'at couldn't open");
  await context.unroute("**/src/tasks.js");
  await page.click("text=try again");
  await page.waitForSelector("text=Sign in with your GitHub key");
  site.close();
});
