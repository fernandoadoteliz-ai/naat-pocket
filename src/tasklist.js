// The ongoing tasks on this phone: the last list seen, and ticks waiting to be
// sent. No DOM. Ticking never starts Claude; the computer applies it at its next sync.
import { LIST, mergeTasks, newNotes, tickOf, tickPath } from "./tasks.js";

export class TaskList {
  constructor(github, store, onChange) {
    this.github = github;
    this.store = store;
    this.onChange = onChange;
    const saved = JSON.parse(store.getItem("naat.tasks") ?? "{}");
    this.blobs = saved.blobs ?? {}; // path -> { sha, text }
    this.ticks = new Set(saved.ticks); // ticked, and saved in naat-cloud
    this.pending = JSON.parse(store.getItem("naat.ticks") ?? "{}"); // id -> { done, tick }
    this.writes = 0;
  }

  get list() {
    try {
      return JSON.parse(this.blobs[LIST]?.text ?? "null");
    } catch {
      return null;
    }
  }

  tasks(today) {
    const notes = Object.fromEntries(Object.entries(this.blobs).filter(([p]) => p !== LIST).map(([p, b]) => [p, b.text]));
    return mergeTasks(this.list, notes, today).map((t) => ({ ...t, done: this.pending[t.id]?.done ?? this.ticks.has(t.id) }));
  }

  get waiting() {
    return Object.keys(this.pending).length;
  }

  save() {
    this.store.setItem("naat.tasks", JSON.stringify({ blobs: this.blobs, ticks: [...this.ticks] }));
    this.store.setItem("naat.ticks", JSON.stringify(this.pending));
  }

  /** Tick or untick; kept on this phone until GitHub has it. */
  async toggle(task) {
    const done = !task.done;
    if (done === this.ticks.has(task.id) && !this.flushing) delete this.pending[task.id];
    else this.pending[task.id] = { done, tick: { text: task.text, ...(task.note ? { note: task.note } : {}), at: new Date().toISOString() } };
    this.save();
    this.onChange();
    await this.flush();
  }

  flush() {
    this.flushing ??= this.#flush().finally(() => (this.flushing = null));
    return this.flushing;
  }

  async #flush() {
    try {
      for (let id; (id = Object.keys(this.pending)[0]); ) {
        const change = this.pending[id];
        if (change.done) await this.github.write(tickPath(id), JSON.stringify(change.tick) + "\n", "tasks: ticked on the phone");
        else await this.github.remove(tickPath(id), "tasks: unticked on the phone");
        this.writes++;
        this.ticks[change.done ? "add" : "delete"](id);
        // Tapped again meanwhile: that newer change still has to go.
        if (this.pending[id] === change) delete this.pending[id];
        this.save();
      }
      this.error = null;
    } catch (e) {
      this.error = e;
    }
    this.onChange();
  }

  /** `files` is naat-cloud's file list, asked for when `writes` had the value `seen`. */
  async update(files, seen) {
    try {
      const sha = new Map(files.map((f) => [f.path, f.sha]));
      const read = async (path) => {
        if (this.blobs[path]?.sha !== sha.get(path)) this.blobs[path] = { sha: sha.get(path), text: await this.github.readBlob(sha.get(path)) };
      };
      if (sha.has(LIST)) await read(LIST);
      const notes = newNotes([...sha.keys()], this.list);
      await Promise.all(notes.map(read));
      const keep = new Set([LIST, ...notes].filter((p) => sha.has(p)));
      for (const path of Object.keys(this.blobs)) if (!keep.has(path)) delete this.blobs[path];
      // A tick sent since then isn't in this list of files yet.
      if (seen === this.writes) this.ticks = new Set(files.map((f) => tickOf(f.path)).filter(Boolean));
      this.save();
    } catch (e) {
      this.error = e;
    }
    this.onChange();
  }
}
