// The conversation: what's cached on this phone, what's waiting to be sent, and
// what's new in the repo. No DOM; the screen redraws when `onChange` fires.
import { idFor, parseMessage, parsePath, pathFor, unanswered } from "./thread.js";

const PAGE = 40;

export class Chat {
  /** @param store localStorage, or anything with getItem/setItem/removeItem */
  constructor(github, store, onChange) {
    this.github = github;
    this.store = store;
    this.onChange = onChange;
    this.texts = JSON.parse(store.getItem("naat.texts") ?? "{}"); // path -> text; message files never change
    this.outbox = JSON.parse(store.getItem("naat.outbox") ?? "[]");
    this.shown = PAGE;
    this.total = 0;
    this.repo = null; // every file in naat-cloud, as of the last refresh
    this.error = null;
  }

  get messages() {
    const saved = Object.entries(this.texts).map(([path, text]) => parseMessage(path, text)).filter(Boolean);
    const ids = new Set(saved.map((m) => m.id));
    const unsent = this.outbox.filter((m) => !ids.has(m.id)).map((m) => ({ ...m, who: "me", unsent: true }));
    return [...saved, ...unsent].sort((a, b) => (a.id < b.id ? -1 : 1));
  }

  get waiting() {
    return unanswered(this.messages);
  }

  get hasEarlier() {
    return this.total > Object.keys(this.texts).length;
  }

  save() {
    this.store.setItem("naat.texts", JSON.stringify(this.texts));
    this.store.setItem("naat.outbox", JSON.stringify(this.outbox));
  }

  async send(text) {
    this.outbox.push({ id: idFor(new Date()), text });
    this.save();
    this.onChange();
    await this.flush();
  }

  /** Save what's waiting on this phone, then ring once for all of it. */
  flush() {
    this.flushing ??= this.#flush().finally(() => (this.flushing = null));
    return this.flushing;
  }

  async #flush() {
    try {
      let last = this.store.getItem("naat.ring");
      while (this.outbox.length) {
        const { id, text } = this.outbox[0];
        const path = pathFor(id, "me");
        await this.github.write(path, text + "\n", "chat: message");
        this.texts[path] = text;
        this.outbox.shift();
        this.save();
        this.store.setItem("naat.ring", (last = id));
        this.onChange();
      }
      if (last) {
        const known = Number(this.store.getItem("naat.bell")) || undefined;
        this.store.setItem("naat.bell", await this.github.ring(last, known));
        if (this.store.getItem("naat.ring") === last) this.store.removeItem("naat.ring");
      }
      this.error = null;
    } catch (e) {
      this.error = e;
    }
    this.onChange();
  }

  async refresh() {
    try {
      this.repo = await this.github.listFiles();
      const files = this.repo.map((f) => ({ ...f, id: parsePath(f.path)?.id })).filter((f) => f.id).sort((a, b) => (a.id < b.id ? -1 : 1));
      this.total = files.length;
      const window = files.slice(-this.shown);
      const fresh = window.filter((f) => !(f.path in this.texts));
      const texts = await Promise.all(fresh.map((f) => this.github.readBlob(f.sha)));
      fresh.forEach((f, i) => (this.texts[f.path] = texts[i]));
      // Keep only this window, so the phone's copy stays small.
      const keep = new Set(window.map((f) => f.path));
      for (const path of Object.keys(this.texts)) if (!keep.has(path) && parsePath(path).id < (window[0]?.id ?? "")) delete this.texts[path];
      this.save();
      this.error = null;
    } catch (e) {
      this.error = e;
    }
    this.onChange();
  }

  async earlier() {
    this.shown += PAGE;
    await this.refresh();
  }
}
