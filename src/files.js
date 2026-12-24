// naat-cloud as this phone sees it: the files read so far, with the changes
// made here on top until GitHub has them. No DOM.
export class Files {
  /** @param store localStorage, or anything like it. @param wanted (paths, get) => paths whose text is needed */
  constructor(github, store, wanted, onChange) {
    this.github = github;
    this.store = store;
    this.wanted = wanted;
    this.onChange = onChange;
    const saved = JSON.parse(store.getItem("naat.files") ?? "{}");
    this.tree = new Set(saved.tree); // every path in the repo
    this.blobs = saved.blobs ?? {}; // path -> { sha, text }
    this.pending = JSON.parse(store.getItem("naat.pending") ?? "{}"); // path -> { text, message }; text null removes it
    this.writes = 0;
    this.error = null;
    this.loaded = this.tree.size > 0;
  }

  has(path) {
    return path in this.pending ? this.pending[path].text !== null : this.tree.has(path);
  }

  get(path) {
    return path in this.pending ? this.pending[path].text : (this.blobs[path]?.text ?? null);
  }

  json(path) {
    try {
      return JSON.parse(this.get(path));
    } catch {
      return null;
    }
  }

  get paths() {
    return [...new Set([...this.tree, ...Object.keys(this.pending)])].filter((p) => this.has(p)).sort();
  }

  get unsent() {
    return Object.keys(this.pending).length;
  }

  save() {
    this.store.setItem("naat.files", JSON.stringify({ tree: [...this.tree], blobs: this.blobs }));
    this.store.setItem("naat.pending", JSON.stringify(this.pending));
  }

  /** Create, replace or (text null) remove files. Kept on this phone until GitHub has them. */
  put(changes, message) {
    for (const [path, text] of Object.entries(changes)) {
      if (text === null && !this.tree.has(path) && !this.flushing) delete this.pending[path];
      else this.pending[path] = { text, message };
    }
    this.save();
    this.onChange();
    return this.flush();
  }

  flush() {
    this.flushing ??= this.#flush().finally(() => (this.flushing = null));
    return this.flushing;
  }

  async #flush() {
    try {
      for (let path; (path = Object.keys(this.pending)[0]); ) {
        const change = this.pending[path];
        if (change.text === null) await this.github.remove(path, change.message);
        else await this.github.write(path, change.text, change.message);
        this.writes++;
        if (change.text === null) this.tree.delete(path), delete this.blobs[path];
        else this.tree.add(path), (this.blobs[path] = { sha: "", text: change.text });
        // Changed again meanwhile: that newer change still has to go.
        if (this.pending[path] === change) delete this.pending[path];
        this.save();
      }
      this.error = null;
    } catch (e) {
      this.error = e;
    }
    this.onChange();
  }

  async refresh() {
    const seen = this.writes;
    try {
      const files = await this.github.listFiles();
      // Something was sent since; the next look will have it.
      if (seen !== this.writes) return;
      const sha = new Map(files.map((f) => [f.path, f.sha]));
      this.tree = new Set(sha.keys());
      const read = async (path) => {
        if (sha.has(path) && this.blobs[path]?.sha !== sha.get(path)) this.blobs[path] = { sha: sha.get(path), text: await this.github.readBlob(sha.get(path)) };
      };
      // What one file says decides which others matter, so ask until nothing new is wanted.
      let want = [];
      for (let before = null; want.join("\n") !== before; ) {
        before = want.join("\n");
        want = this.wanted([...this.tree], (path) => this.blobs[path]?.text ?? null);
        await Promise.all(want.map(read));
      }
      for (const path of Object.keys(this.blobs)) if (!want.includes(path)) delete this.blobs[path];
      this.loaded = true;
      this.save();
      this.error = null;
    } catch (e) {
      this.error = e;
    }
    this.onChange();
  }
}
