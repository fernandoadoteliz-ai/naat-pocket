// The screen: sign-in, the chat, the / commands and the way to the tasks.
import { Chat } from "./chat.js";
import { connect } from "./github.js";
import { applyLook, nextLook } from "./look.js";
import { el, markdown } from "./markdown.js";
import { pushSupported, subscribe } from "./push.js";
import { TaskList } from "./tasklist.js";
import { drawTasks, dueCount, localDay } from "./tasks-screen.js";
import { answerSeconds, clock, dateOf } from "./thread.js";

const $ = (id) => document.getElementById(id);
const log = $("log"), input = $("input"), hints = $("hints"), state = $("state");
const KEY_URL = "https://github.com/settings/personal-access-tokens/new?name=naat-pocket&description=Lets+na%27at+pocket+read+and+write+your+private+naat-cloud+repo&expires_in=90&contents=write&issues=write";
const TASKS_URL = "https://claude.ai/code/routines";
const SLOW = 10 * 60;
const touch = matchMedia("(pointer: coarse)").matches;
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;

let github = null;
let chat = null;
let tasklist = null;
let settled = null; // while the tasks are open: the ones ticked before
let notes = []; // lines the app itself shows under the chat, gone on the next message
let polling = 0;

const COMMANDS = {
  "/notify": ["tell me when na'at replies", notify],
  "/look": ["black or gray background", () => say(`Background: ${nextLook()}.`)],
  "/out": ["sign out of this phone", signOut],
};

const outside = (href, text) => el("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
const say = (...nodes) => { notes = [el("div", { className: "local muted" }, ...nodes)]; draw(true); };

function problem(e) {
  if (e.status === 401) return "GitHub refused the key. It may have expired: /out, then sign in with a new one.";
  if (e.status === 403 || e.status === 404) return "The key can't open naat-cloud. It needs that repo, with Contents and Issues set to read and write.";
  if (e.status === 0) return e.message;
  if (e.status) return `GitHub had a problem (${e.status}). Trying again.`;
  return "No connection. Trying again.";
}

// --- drawing -------------------------------------------------------------

function dayName(date) {
  const today = new Date().toDateString();
  if (date.toDateString() === today) return "Today";
  return date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
}

function drawSignIn() {
  log.replaceChildren(
    el("div", { className: "local" },
      el("p", {}, "Sign in with your GitHub key. It opens only your private naat-cloud repo and stays on this phone."),
      !installed && touch ? el("p", { className: "accent" }, "First add na'at to your Home Screen (Share, then Add to Home Screen) and open it from there. The key you paste here won't carry over.") : "",
      el("p", {}, "1. ", outside(KEY_URL, "Make a key on GitHub")),
      el("p", {}, "2. Under Repository access, pick Only select repositories, then naat-cloud."),
      el("p", {}, "3. Generate it, copy it and paste it below.")),
    ...notes);
}

function drawChat(toEnd) {
  const atEnd = toEnd || log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  const messages = chat.messages;
  const nodes = [];
  if (chat.hasEarlier) nodes.push(el("button", { className: "earlier", onclick: () => chat.earlier() }, "earlier"));
  if (!messages.length && !notes.length) nodes.push(el("div", { className: "local muted" }, "Tell na'at what's going on, or ask it anything across your life."));
  let day = "";
  for (const m of messages) {
    const date = dateOf(m.id);
    if (dayName(date) !== day) nodes.push(el("div", { className: "day" }, (day = dayName(date))));
    if (m.who === "me") {
      nodes.push(el("div", { className: "me" }, el("span", { className: "prompt" }, "❯"), el("span", {}, m.text)));
      continue;
    }
    const seconds = answerSeconds(messages, m);
    const time = date.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
    nodes.push(el("article", { className: "naat" }, ...markdown(m.text), el("div", { className: "meta" }, seconds === null ? time : `${time} · ${clock(seconds)}`)));
  }
  const [first] = chat.waiting;
  if (first) nodes.push(waitingRow(first));
  log.replaceChildren(...nodes, ...notes);
  if (atEnd) log.scrollTop = log.scrollHeight;
}

function waitingRow(first) {
  if (first.unsent) return el("div", { className: chat.error ? "step bad" : "step" }, chat.error ? "Not sent yet. It's saved on this phone." : "Sending");
  const seconds = Math.max(0, Math.round((Date.now() - dateOf(first.id)) / 1000));
  if (seconds > SLOW) return el("div", { className: "step" }, el("span", {}, "No reply yet. See if the run ", outside(TASKS_URL, "started or stopped"), "."));
  return el("div", { className: "step" }, "na'at is on it", el("time", {}, clock(seconds)));
}

function drawSwitch() {
  $("switch").hidden = !chat;
  $("tasks").hidden = !settled;
  log.hidden = !!settled;
  document.querySelector("footer").hidden = !!settled;
  $("where").textContent = settled ? "Ongoing tasks" : "Whole life";
  if (!chat) return;
  const due = dueCount(tasklist.tasks(localDay()), localDay());
  $("switch").replaceChildren(...(settled ? ["chat"] : ["tasks", ...(due ? [" ", el("b", {}, String(due))] : [])]));
  if (settled) drawTasks($("tasks"), tasklist, settled, localDay());
}

function draw(toEnd = false) {
  drawSwitch();
  if (!chat) drawSignIn();
  else drawChat(toEnd);
  const error = chat?.error;
  state.textContent = error && !error.status ? "offline" : "";
  if (error?.status) log.append(el("div", { className: "local bad" }, problem(error)));
  input.placeholder = chat ? "Ask anything" : "Paste your key";
  input.classList.toggle("key", !chat);
  $("tag").textContent = chat ? "orchestrator" : "sign in";
  hints.replaceChildren(
    // Taking the press here would close the phone's keyboard before every send.
    el("button", { className: "send", onclick: submit, onpointerdown: (e) => chat && e.preventDefault() }, el("b", {}, touch ? "↵" : "Enter"), chat ? " send" : " sign in"),
    ...(chat ? [el("button", { onclick: help }, el("b", {}, "/"), " commands")] : []));
}

function resize() {
  input.style.height = "auto";
  input.style.height = `${input.scrollHeight}px`;
}

// --- actions -------------------------------------------------------------

function switchScreen() {
  settled = settled ? null : new Set(tasklist.tasks(localDay()).filter((t) => t.done).map((t) => t.id));
  $("tasks").scrollTop = 0;
  draw(true);
  poll();
}

async function submit() {
  const text = input.value.trim();
  if (!text) return input.focus();
  if (!chat) return signIn(text);
  input.value = "";
  resize();
  notes = [];
  if (COMMANDS[text]) return COMMANDS[text][1]();
  if (/^\/\w*$/.test(text)) return help();
  const sending = chat.send(text);
  draw(true);
  await sending;
  poll();
}

async function signIn(key) {
  say("Checking the key");
  try {
    const login = await connect(key).signIn();
    localStorage.setItem("naat.key", key);
    localStorage.setItem("naat.login", login);
    input.value = "";
    notes = [];
    start();
  } catch (e) {
    say(el("p", { className: "bad" }, e.status === 401 ? "GitHub doesn't know this key. Copy it again, all of it." : problem(e)));
  }
}

function signOut() {
  if (chat.outbox.length || tasklist.waiting) return say("Something hasn't been sent yet. Sign out once you're back online.");
  for (const k of Object.keys(localStorage)) if (k.startsWith("naat.") && k !== "naat.look") localStorage.removeItem(k);
  clearTimeout(polling);
  chat = github = tasklist = settled = null;
  say("Signed out. Your chat is still in naat-cloud.");
}

function help() {
  say(el("div", { className: "rows" }, ...Object.entries(COMMANDS).map(([name, [what, run]]) => el("button", { onclick: run }, el("b", {}, name), what))));
}

async function notify() {
  if (!pushSupported()) return say(installed ? "This browser can't show notifications." : "Notifications work once na'at is on your Home Screen.");
  try {
    const file = await subscribe();
    await github.write("phone/push.json", file, "phone: notifications on", { replace: true });
    say("Notifications are on. They only say that a message arrived, never what it says.");
  } catch (e) {
    say(e.status === undefined ? e.message : problem(e));
  }
}

// --- running -------------------------------------------------------------

/** Look for replies: often while one is due, rarely otherwise, never in the background. */
async function poll() {
  clearTimeout(polling);
  if (!chat || document.hidden) return;
  const current = chat;
  if (chat.outbox.length || localStorage.getItem("naat.ring")) await chat.flush();
  if (tasklist.waiting) await tasklist.flush();
  if (chat !== current) return;
  const seen = tasklist.writes;
  await current.refresh();
  if (chat !== current) return;
  if (!current.error) await tasklist.update(current.repo, seen);
  if (chat !== current) return;
  clearTimeout(polling);
  polling = setTimeout(poll, chat.waiting.length ? 5000 : 30000);
}

function start() {
  const key = localStorage.getItem("naat.key");
  if (key) {
    github = connect(key);
    github.signIn(localStorage.getItem("naat.login"));
    tasklist = new TaskList(github, localStorage, () => chat && drawSwitch());
    chat = new Chat(github, localStorage, () => chat && draw());
  }
  draw(true);
  poll();
}

$("composer").addEventListener("submit", (e) => e.preventDefault());
$("switch").addEventListener("click", switchScreen);
input.addEventListener("input", resize);
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && (!touch || !chat)) {
    e.preventDefault();
    submit();
  }
});
document.addEventListener("visibilitychange", poll);
addEventListener("online", poll);
setInterval(() => {
  const time = log.querySelector(".step time");
  const [first] = chat?.waiting ?? [];
  if (time && first) time.textContent = clock(Math.max(0, Math.round((Date.now() - dateOf(first.id)) / 1000)));
}, 1000);

// iOS lays the keyboard over the page; shrink the app to what's left.
const fit = () => {
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  document.documentElement.style.setProperty("--app-height", `${visualViewport.height}px`);
  scrollTo(0, 0);
  if (atEnd) log.scrollTop = log.scrollHeight;
};
visualViewport?.addEventListener("resize", fit);

navigator.serviceWorker?.register("sw.js");
applyLook();
start();
if (!touch) input.focus();
