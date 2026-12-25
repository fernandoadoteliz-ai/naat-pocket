// The app around the two screens: sign-in, the add box, settings and polling.
import { AreasScreen } from "./areas-screen.js";
import { Files } from "./files.js";
import { connect } from "./github.js";
import { applyLook, nextLook } from "./look.js";
import { el } from "./markdown.js";
import { museNote } from "./muse.js";
import { leftFromChat } from "./old-chat.js";
import { pushSupported, subscribe } from "./push.js";
import { captureFile, fromGist, openCount, reviews, SETTINGS, taskFile, unsorted, wanted } from "./review.js";
import { copiedText, shareText } from "./share.js";
import { ReviewScreen } from "./review-screen.js";
import { dayLabel, drawTasks, localDay, tasksOf } from "./tasks-screen.js";
import { keepUpdated } from "./update.js";

const $ = (id) => document.getElementById(id);
const input = $("input"), when = $("when");
const KEY_URL = "https://github.com/settings/personal-access-tokens/new?name=naat-pocket&description=Lets+na%27at+pocket+read+and+write+your+private+naat-cloud+repo&expires_in=90&contents=write&issues=write";
const SORT_LIMIT = 10 * 60000;
const GIST_EVERY = 10 * 60000;
const touch = matchMedia("(pointer: coarse)").matches;
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;

let github = null, files = null;
let review = null, areas = null;
let screen = location.hash === "#review" ? "review" : "tasks";
let settled = null; // tasks already ticked when the task screen opened
let sorting = 0; // when "sort now" was pressed
let flash = "";
let gistAt = 0;
let polling = 0;

const outside = (href, text) => el("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
const get = (path) => files.get(path);

function problem(e) {
  if (e.status === 401) return "GitHub refused the key. It may have expired: sign out in review, then sign in with a new one.";
  if (e.status === 403 || e.status === 404) return "The key can't open naat-cloud. It needs that repo, with Contents and Issues set to read and write.";
  if (e.status === 0) return e.message;
  if (e.status) return `GitHub had a problem (${e.status}). Trying again.`;
  return "No connection. Trying again.";
}

// --- drawing -------------------------------------------------------------

function drawSignIn() {
  $("tasks").replaceChildren(el("div", { className: "signin" },
    el("p", {}, "Sign in with your GitHub key. It opens only your private naat-cloud repo and stays on this phone."),
    !installed && touch ? el("p", { className: "accent" }, "First add na'at to your Home Screen (Share, then Add to Home Screen) and open it from there. The key you paste here won't carry over.") : "",
    el("p", {}, "1. ", outside(KEY_URL, "Make a key on GitHub")),
    el("p", {}, "2. Under Repository access, pick Only select repositories, then naat-cloud."),
    el("p", {}, "3. Generate it, copy it and paste it below."),
    el("p", { className: "muted" }, flash)));
}

function settings() {
  return ["alerts", notify, "background", () => say(`Background: ${nextLook()}.`), "sign out", signOut]
    .flatMap((name, i, all) => (i % 2 ? [] : [el("button", { onclick: all[i + 1] }, name)]));
}

function draw() {
  const list = files ? reviews(files.paths, get) : [];
  if (files) settled ??= new Set(tasksOf(files, localDay()).filter((t) => t.done).map((t) => t.id));
  if (sorting && (Date.now() - sorting > SORT_LIMIT || !unsorted(files.paths, get).length)) sorting = 0;
  const at = files ? screen : "tasks";
  $("tasks").hidden = at !== "tasks";
  $("areas").hidden = at !== "areas";
  $("review").hidden = $("settings").hidden = at !== "review";
  document.querySelector("footer").hidden = at !== "tasks";
  const open = openCount(list);
  $("tabs").hidden = !files;
  $("tabs").replaceChildren(...["tasks", "areas", "review"].map((name) => el("button", { "aria-current": String(name === at), onclick: () => go(name) }, name, ...(name === "review" && open ? [" ", el("b", {}, String(open))] : []))));

  if (!files) drawSignIn();
  else if (at === "tasks") drawTasks($("tasks"), files, { settled, sorting, sortNow, askMuse: (text) => shareText(text).then(say), pasteMuse });
  else if (at === "areas") areas.show();
  else {
    review.show(list);
    $("settings").replaceChildren(...settings());
  }
  const error = files?.error;
  $("state").textContent = !files ? "" : error && !error.status ? (files.unsent ? "saved, offline" : "offline") : files.unsent ? "saving" : "";
  $("notice").textContent = error?.status ? problem(error) : files ? flash : "";
  $("notice").classList.toggle("bad", !!error?.status);
  input.placeholder = files ? "Add a task or note" : "Paste your key";
  input.classList.toggle("key", !files);
  $("tag").textContent = files ? "" : "sign in";
  $("signin").hidden = !!files;
  $("add").hidden = !files;
  drawWhen();
}

function drawWhen() {
  $("day").textContent = when.value ? (when.value === localDay() ? "Today" : dayLabel(when.value)) : "no date";
  $("day").classList.toggle("accent", !!when.value);
}

function say(text) {
  flash = text;
  draw();
}

function go(name) {
  if (screen !== name) settled = null;
  screen = name;
  if (name === "areas") areas.picked = null;
  flash = "";
  document.activeElement?.blur();
  draw();
  $(name).scrollTop = 0;
  poll();
}

function resize() {
  input.style.height = "auto";
  input.style.height = `${input.scrollHeight}px`;
}

// --- actions -------------------------------------------------------------

function add(kind) {
  const text = input.value.trim();
  if (!text) return input.focus();
  const change = kind === "task" ? taskFile(text, when.value, new Date()) : captureFile(`${text}${when.value ? `\n\nDate: ${when.value}` : ""}`, new Date(), (p) => files.has(p));
  input.value = when.value = "";
  resize();
  flash = kind === "task" ? "Task added." : "Note saved.";
  files.put(change, kind === "task" ? "tasks: added on the phone" : "note: from the phone").then(poll);
}

async function pasteMuse() {
  const note = museNote(await copiedText());
  if (!note) return say("No answer copied. Copy it in Muse, or paste it below as a note.");
  files.put(captureFile(note, new Date(), (p) => files.has(p)), "note: from the phone").then(poll);
  say("Answer saved.");
}
async function sortNow() {
  sorting = Date.now();
  draw();
  await files.flush();
  try {
    if (files.error) throw files.error;
    await github.ring();
    poll();
  } catch (e) {
    sorting = 0;
    say(problem(e));
  }
}

async function signIn() {
  const key = input.value.trim();
  if (!key) return input.focus();
  say("Checking the key");
  try {
    const login = await connect(key).signIn();
    localStorage.setItem("naat.key", key);
    localStorage.setItem("naat.login", login);
    input.value = flash = "";
    start();
  } catch (e) {
    say(e.status === 401 ? "GitHub doesn't know this key. Copy it again, all of it." : problem(e));
  }
}

function signOut() {
  if (files.unsent) return say("Something hasn't been sent yet. Sign out once you're back online.");
  for (const k of Object.keys(localStorage)) if (k.startsWith("naat.") && k !== "naat.look") localStorage.removeItem(k);
  clearTimeout(polling);
  files = github = review = areas = settled = null;
  say("Signed out. Your notes are still in naat-cloud.");
}

async function notify() {
  if (!pushSupported()) return say(installed ? "This browser can't show notifications." : "Notifications work once na'at is on your Home Screen.");
  try {
    await files.put({ "phone/push.json": await subscribe() }, "phone: notifications on");
    say(files.error ? problem(files.error) : "Alerts are on. They only say there's something to review, never what.");
  } catch (e) {
    say(e.message);
  }
}

// --- running -------------------------------------------------------------

/** Notes the old Shortcut left in the gist become quick notes here. */
async function collectGist() {
  const id = files.json(SETTINGS)?.gist;
  if (!id || Date.now() - gistAt < GIST_EVERY) return;
  gistAt = Date.now();
  const found = Object.entries(fromGist(await github.readGist(id).catch(() => null))).filter(([path]) => files && !files.has(path));
  if (found.length) await files.put(Object.fromEntries(found), "note: from the old Shortcut");
}

/** Look for changes: often while a sort is running, rarely otherwise, never in the background. */
async function poll() {
  clearTimeout(polling);
  if (!files || document.hidden) return;
  const current = files;
  if (files.unsent) await files.flush();
  await current.refresh();
  if (files === current && !files.error) await collectGist();
  if (files !== current) return;
  clearTimeout(polling);
  polling = setTimeout(poll, sorting ? 5000 : 30000);
}

function start() {
  const key = localStorage.getItem("naat.key");
  if (key) {
    github = connect(key);
    github.signIn(localStorage.getItem("naat.login"));
    files = new Files(github, localStorage, wanted, () => files && draw());
    review = new ReviewScreen($("review"), files, draw);
    areas = new AreasScreen($("areas"), files, draw);
    const left = leftFromChat(localStorage);
    if (Object.keys(left).length) files.put(left, "phone: left from the chat");
  }
  draw();
  poll();
}

$("composer").addEventListener("submit", (e) => e.preventDefault());
$("add-task").addEventListener("click", () => add("task"));
$("add-note").addEventListener("click", () => add("note"));
$("signin").addEventListener("click", signIn);
when.addEventListener("input", drawWhen);
input.addEventListener("input", resize);
input.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing || (touch && files)) return;
  e.preventDefault();
  files ? add("task") : signIn();
});
// Taking the press here would close the phone's keyboard after every task.
for (const id of ["add-task", "add-note"]) $(id).addEventListener("pointerdown", (e) => e.preventDefault());
document.addEventListener("visibilitychange", poll);
addEventListener("online", poll);
navigator.serviceWorker?.addEventListener("message", (e) => e.data === "review" && files && go("review"));

// iOS lays the keyboard over the page; shrink the app to what's left.
visualViewport?.addEventListener("resize", () => {
  document.documentElement.style.setProperty("--app-height", `${visualViewport.height}px`);
  scrollTo(0, 0);
});

keepUpdated();
applyLook();
start();
if (!touch) input.focus();
