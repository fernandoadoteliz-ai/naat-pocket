// The real page in Chromium, sized like an iPhone, against the fake GitHub.
// Needs Playwright on the machine; nothing here ships with the app.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fakeGitHub, KEY } from "./fake-github.mjs";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
let browser, site;
before(async () => { browser = await chromium.launch(); site = await serve(); });
after(async () => { await browser.close(); site.close(); });

const ago = (s) => new Date(Date.now() - s * 1000);
const id = (date) => date.toISOString().replace(/[-:.]/g, "");
const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString("en-CA");
const LIST = "context/tasks.json";
const list = (tasks, extra = {}) => ({ [LIST]: JSON.stringify({ v: 1, at: new Date().toISOString(), today: day(0), hidden: 2, inbox: 0, have: ["inbox/old.md"], tasks, ...extra }) });
const ids = ["00000000000001", "00000000000002", "00000000000003"];
const TASKS = [
  { id: ids[0], text: "Send invoice", area: "Engine", day: day(-2) },
  { id: ids[1], text: "Book physio", area: "Vessel", day: day(0), subtasks: 1 },
  { id: ids[2], text: "Water plants", area: "Sanctuary", day: day(1), repeats: true },
];
const under = (hub, dir) => Object.keys(hub.files).filter((f) => f.startsWith(dir));
const settled = (page) => page.waitForFunction(() => localStorage.getItem("naat.pending") === "{}");
const again = (page) => page.evaluate(() => dispatchEvent(new Event("online")));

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
    await page.click("#signin");
    await page.waitForSelector("#add-task");
  }
  return page;
}

test("a wrong key is refused and not kept", async () => {
  const page = await open(fakeGitHub(), { signedIn: false });
  await page.fill("#input", "nope");
  await page.click("#signin");
  await page.waitForSelector("text=doesn't know this key");
  assert.equal(await page.evaluate(() => localStorage.getItem("naat.key")), null);
  assert.deepEqual(page.problems, []);
});

test("it opens on the tasks: the computer's and newer to-dos from notes", async () => {
  const page = await open(fakeGitHub({ ...list(TASKS), "inbox/old.md": "- [ ] Already on the list\n", "inbox/new.md": "---\narea: fuel\n---\n- [ ] Call the bank\n" }));
  await page.waitForSelector("text=Call the bank");
  assert.deepEqual(await page.locator("#tasks h2").allInnerTexts(), ["Late", "Today", "Next 7 days", "No date"]);
  assert.deepEqual(await page.locator("#tasks .what").allInnerTexts(), ["Send invoice", "Book physio", "Water plants", "Call the bank"]);
  assert.match(await page.locator("#tasks").innerText(), /From your computer[\s\S]*2 private tasks stay/);
  assert.equal(await page.locator("button.task:has-text('Water plants')").count(), 0);
  assert.deepEqual(page.problems, []);
});

test("ticking saves one file without starting Claude; tapping again takes it back", async () => {
  const hub = fakeGitHub(list(TASKS));
  const page = await open(hub);
  await page.click("text=Send invoice");
  await settled(page);
  assert.deepEqual(under(hub, "ticks/"), [`ticks/${ids[0]}.json`]);
  assert.equal(JSON.parse(hub.files[`ticks/${ids[0]}.json`]).text, "Send invoice");
  assert.equal(hub.rings, 0);
  await page.click("text=Send invoice");
  await page.waitForSelector(".task.done", { state: "detached" });
  await settled(page);
  assert.deepEqual(under(hub, "ticks/"), []);
});

test("a task added here is on the list at once, with its date and area", async () => {
  const hub = fakeGitHub();
  const page = await open(hub);
  await page.fill("#input", "Llamar al banco #fuel");
  await page.fill("#when", day(0));
  await page.click("#add-task");
  await page.waitForSelector("h2:has-text('Today') + button:has-text('Llamar al banco')");
  await settled(page);
  const [path] = under(hub, "inbox/");
  assert.match(path, /^inbox\/\d{4}-\d\d-\d\d-llamar-al-banco-\d{9}\.md$/);
  assert.match(hub.files[path], new RegExp(`area: fuel[\\s\\S]*kind: task[\\s\\S]*- \\[ \\] Llamar al banco #fuel 📅 ${day(0)}\\n$`));
  assert.equal(await page.inputValue("#when"), "");
  assert.equal(hub.rings, 0);
});

test("notes written offline are kept through a restart, then sent once, even in the same second", async () => {
  const hub = fakeGitHub();
  const page = await open(hub);
  hub.offline = true;
  for (const text of ["Idea one", "Idea two"]) { await page.fill("#input", text); await page.click("#add-note"); }
  await page.waitForSelector("text=saved, offline");
  await page.reload();
  await page.waitForSelector("text=Idea two");
  hub.offline = false;
  hub.conflicts = 1;
  await again(page);
  await settled(page);
  assert.deepEqual(under(hub, "chat/phone/").map((p) => hub.files[p]).sort(), ["Idea one\n", "Idea two\n"]);
  assert.equal(hub.rings, 0);
});

test("sort now rings the bell without the note's words, and stops when the review is there", async () => {
  const hub = fakeGitHub();
  const page = await open(hub);
  await page.fill("#input", "secret plan");
  await page.click("#add-note");
  await page.click("text=sort now");
  await page.waitForSelector("text=sorting…");
  await page.waitForFunction(() => localStorage.getItem("naat.pending") === "{}");
  for (let i = 0; i < 50 && !hub.rings; i++) await page.waitForTimeout(50);
  assert.equal(hub.rings, 1);
  assert.doesNotMatch(hub.issues[0].body, /secret/);
  const [path] = under(hub, "chat/phone/");
  const [, d, t, z] = /(\d{4}-\d\d-\d\d)-(\d{6})(.{5})\.md$/.exec(path);
  const capture = id(new Date(`${d}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4)}${z.slice(0, 3)}:${z.slice(3)}`));
  hub.files[`review/${id(ago(0))}.json`] = JSON.stringify({ v: 1, at: new Date().toISOString(), handled: [capture], sorted: [{ note: "inbox/plan.md", area: "engine", text: "Plan", tasks: 1 }] });
  await again(page);
  await page.waitForSelector("text=To sort", { state: "detached" });
  assert.equal(await page.locator("#tabs b").innerText(), "1");
});

const REVIEW = id(ago(60));
const review = { v: 1, at: ago(60).toISOString(), handled: [], score: { right: 9, total: 10 }, message: "Two are due **Friday**. <img src=x onerror=alert(1)>",
  sorted: [{ note: "inbox/bank.md", area: "engine", text: "Call the bank", tasks: 1 }, { note: "inbox/clay.md", area: "craft", text: "Pottery", tasks: 0 }],
  questions: [{ text: "Which bank?", options: ["Blue", "Red"] }, { text: "How was the physio?" }],
  plan: [{ text: "Finish the deck", area: "engine", day: day(1) }, { text: "Movie night", area: "playground" }] };

test("review: move and approve, answer, keep and drop; each is one file and nothing waits after", async () => {
  const hub = fakeGitHub({ "inbox/bank.md": "---\narea: engine\n---\n- [ ] Call the bank\n", [`review/${REVIEW}.json`]: JSON.stringify(review) });
  const page = await open(hub);
  await page.click("#tabs button:has-text('review 5')");
  assert.equal(await page.locator("article img").count(), 0);
  await page.selectOption("[aria-label='Area of Call the bank']", "fuel");
  await page.click("text=Approve with 1 moved");
  await page.click("button:has-text('Blue')");
  await page.fill("[aria-label='How was the physio?']", "Better");
  await page.click("form.own:last-of-type button");
  await page.click("button:has-text('keep') >> nth=0");
  await page.click("button:has-text('drop')");
  await page.waitForSelector("#tabs b", { state: "detached" });
  await settled(page);
  const said = (item) => JSON.parse(hub.files[`answers/${REVIEW}-${item}.json`]);
  assert.deepEqual(said("s").areas, { "inbox/bank.md": "fuel" });
  assert.deepEqual(["q0", "q1", "p0", "p1"].map((i) => said(i).value), ["Blue", "Better", "yes", "no"]);
  assert.match(await page.locator("#review").innerText(), /Sorted right so far: 9 of 10/);
  await page.click("#tabs button:has-text('tasks')");
  await page.waitForSelector("button.task:has-text('Finish the deck')");
  assert.match(await page.locator("button.task:has-text('Call the bank')").innerText(), /Fuel/);
  assert.deepEqual(page.problems, []);
});

test("an answer being typed survives a refresh", async () => {
  const hub = fakeGitHub({ [`review/${REVIEW}.json`]: JSON.stringify(review) });
  const page = await open(hub);
  await page.click("#tabs button:has-text('review 5')");
  await page.locator("[aria-label='How was the physio?']").pressSequentially("Much bet");
  hub.files["inbox/x.md"] = "x\n";
  await again(page);
  await page.waitForFunction(() => localStorage.getItem("naat.files").includes("inbox/x.md"));
  await page.keyboard.type("ter");
  assert.equal(await page.inputValue("[aria-label='How was the physio?']"), "Much better");
});

test("notes from the old Shortcut's gist come in once", async () => {
  const hub = fakeGitHub({ "naat.json": JSON.stringify({ evening: "20:30", gist: "abc" }) });
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  hub.gist = { "naat-tasks.json": { content: "{}" }, [`capture-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-000105.md`]: { content: "From last night" } };
  const page = await open(hub);
  await page.waitForSelector("text=From last night");
  await settled(page);
  assert.equal(under(hub, "chat/phone/").length, 1);
  await page.reload();
  await page.waitForSelector("text=From last night");
  await page.waitForTimeout(300);
  assert.equal(hub.calls.filter((c) => c.startsWith("PUT")).length, 1);
});

test("what the old chat app hadn't sent is kept as a note", async () => {
  const hub = fakeGitHub();
  const page = await open(hub, { signedIn: false });
  await page.evaluate((key) => { for (const [k, v] of Object.entries({ key, login: "alex", texts: "{}", outbox: '[{"id":"20261224T052357680Z","text":"Unsent"}]' })) localStorage.setItem(`naat.${k}`, v); }, KEY);
  await page.reload();
  await settled(page);
  assert.deepEqual(under(hub, "chat/phone/").map((f) => hub.files[f]), ["Unsent\n"]);
  assert.equal(await page.evaluate(() => localStorage.getItem("naat.texts")), null);
});

test("settings: the background changes, and signing out forgets the key", async () => {
  const page = await open(fakeGitHub());
  await page.click("#tabs button:has-text('review')");
  await page.click("text=background");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(17, 19, 23)");
  await page.click("text=sign out");
  await page.waitForSelector("text=Signed out");
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ["naat.look"]);
});

const NOTES = {
  "naat.json": JSON.stringify({ evening: "20:30", localOnly: ["self", "tribe"] }),
  [`inbox/${day(-1)}-french.md`]: "---\ntype: goal\narea: craft\n---\n# Speak French\nhttps://example.com/a\nWould be nice\n\n> Link not read\n\nPossible steps:\n- Find a course\n",
  [`inbox/${day(0)}-film.md`]: `---\narea: craft\ngoal: "[[${day(-1)}-french]]"\n---\nhttps://example.com/b\nA film to practise with\n\n- [ ] Watch it\n`,
};

test("areas: what each works towards, with steps that aren't tasks, and private ones shut", async () => {
  const page = await open(fakeGitHub(NOTES));
  await page.waitForSelector("text=Watch it");
  assert.equal(await page.locator("button.task").count(), 1);
  await page.click("#tabs button:has-text('areas')");
  assert.equal(await page.locator(".area").count(), 9);
  assert.match(await page.locator("div.area").first().innerText(), /Self[\s\S]*Stays on your computer/);
  await page.click(".area:has-text('Speak French')");
  assert.deepEqual(await page.locator("#areas h2").allInnerTexts(), ["Working towards", "To do", "Lately"]);
  assert.match(await page.locator(".fold:has-text('A film')").innerText(), /for Speak French/);
  await page.click("summary:has-text('Speak French')");
  await page.waitForSelector("text=Find a course");
  await again(page);
  await page.waitForTimeout(300);
  assert.ok(await page.locator("text=Find a course").isVisible());
  await page.click("#areas button.task:has-text('Watch it')");
  await settled(page);
  await page.click("text=all areas");
  assert.equal(await page.locator(".area").count(), 9);
  assert.deepEqual(page.problems, []);
});

test("areas: the computer's goals and projects join the phone's, and finished ones go", async () => {
  const areas = { engine: { goals: [{ name: "case", title: "Promotion", due: day(40), progress: 0.4 }], projects: [{ name: "startup", title: "Startup", paused: true }] } };
  const page = await open(fakeGitHub({ ...NOTES, ...list([], { areas, have: [`inbox/${day(-1)}-french.md`] }) }));
  await page.click("#tabs button:has-text('areas')");
  await page.click(".area:has-text('Promotion, Startup')");
  assert.match(await page.locator("#areas").innerText(), /Promotion\s+40% · by [\s\S]*Projects\s+Startup\s+paused/);
  await page.click("text=all areas");
  assert.equal(await page.locator("text=Speak French").count(), 0);
});

test("for Muse: only unread Instagram links that wait for days go, without a word of the notes, until the answer is pasted", async () => {
  const link = (id) => `https://www.instagram.com/reel/${id}/?evlk=abc`;
  const hub = fakeGitHub({
    [`inbox/${day(-5)}-a.md`]: `---\narea: tribe\n---\n${link("One1")}\nSecret words\n\n> Link not read\n\n${link("Two2")}\n\n> Link read by Muse: A recipe.\n`,
    [`inbox/${day(-5)}-b.md`]: `${link("Three3")}\n\n> Link not read: Muse couldn't open it\n\nhttps://www.linkedin.com/jobs/view/1/\n\n> Link not read\n`,
    [`inbox/${day(0)}-c.md`]: `${link("New9")}\n\n> Link not read\n`,
  });
  const page = await open(hub);
  await page.waitForSelector("text=1 post still waiting");
  await page.evaluate(() => { navigator.share = async ({ text }) => { window.shared = text; }; });
  await page.click("text=send list");
  const text = await page.evaluate(() => window.shared);
  assert.match(text, /one line per link[\s\S]*reel\/One1\/\n$/);
  assert.doesNotMatch(text, /Secret|tribe|evlk|Two2|Three3|New9|linkedin/);
  const copy = (t) => page.evaluate((copied) => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText: async () => copied } }), t);
  for (const wrong of ["", "Some words", text]) {
    await copy(wrong);
    await page.click("text=paste answer");
    await page.waitForSelector("text=No answer copied");
    await page.click("#tabs button:has-text('tasks')");
  }
  await copy("https://www.instagram.com/reel/One1/ — A talk about sleep.");
  await page.click("text=paste answer");
  await page.waitForSelector("text=Muse's answer, 1 post");
  assert.equal(await page.locator("text=still waiting").count(), 0);
  await settled(page);
  assert.deepEqual(under(hub, "chat/phone/").map((f) => hub.files[f]), ["From Muse\nhttps://www.instagram.com/reel/One1/ — A talk about sleep.\n"]);
  assert.deepEqual(page.problems, []);
});
