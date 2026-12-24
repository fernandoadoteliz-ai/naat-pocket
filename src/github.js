// The only file that talks to the network. The owner's key reaches one private
// repo, naat-cloud; everything the app reads or writes is a file there.
const API = "https://api.github.com";
export const REPO = "naat-cloud";
const BELL = "na'at bell";

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const encode = (text) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""));
const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

export function connect(key) {
  let base = "";

  async function call(method, path, body) {
    const res = await fetch(API + path, {
      method,
      // Ask GitHub each time; unchanged answers come back as free 304s.
      cache: "no-cache",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/vnd.github+json" },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new GitHubError(res.status, (await res.json().catch(() => ({}))).message ?? res.statusText);
    return res.status === 204 ? null : res.json();
  }

  return {
    /** Check the key and find its owner's naat-cloud. Throws a GitHubError. */
    async signIn(login) {
      const owner = login ?? (await call("GET", "/user")).login;
      base = `/repos/${owner}/${REPO}`;
      if (!login) {
        const repo = await call("GET", base);
        if (!repo.private) throw new GitHubError(0, "naat-cloud is public. Make it private first.");
      }
      return owner;
    },

    /** Every file as { path, sha }. */
    async listFiles() {
      return (await call("GET", `${base}/git/trees/main?recursive=1`)).tree;
    },

    async readBlob(sha) {
      return decode((await call("GET", `${base}/git/blobs/${sha}`)).content);
    },

    /** Create or replace a file. A note landing at the same moment moves main, so try again. */
    async write(path, text, message) {
      let sha;
      for (let attempt = 1; ; attempt++) {
        try {
          await call("PUT", `${base}/contents/${path}`, { message, content: encode(text), branch: "main", sha });
          return;
        } catch (e) {
          // 422 without a sha: the file exists. It may be this very write, sent twice.
          if (e.status !== 409 && !(e.status === 422 && !sha) || attempt === 5) throw e;
          if (e.status === 409) await new Promise((r) => setTimeout(r, 300 * attempt));
          sha = await call("GET", `${base}/contents/${path}`).then((f) => f.sha, (x) => { if (x.status !== 404) throw x; });
        }
      }
    },

    /** Delete a file. One that is already gone is fine. */
    async remove(path, message) {
      for (let attempt = 1; ; attempt++) {
        try {
          const { sha } = await call("GET", `${base}/contents/${path}`);
          await call("DELETE", `${base}/contents/${path}`, { message, branch: "main", sha });
          return;
        } catch (e) {
          if (e.status === 404) return;
          if (e.status !== 409 || attempt === 4) throw e;
          await new Promise((r) => setTimeout(r, 300 * attempt));
        }
      }
    },

    /** Editing one issue is what starts Claude. It holds a time, never text. */
    async ring() {
      const body = `This issue is a doorbell, not a chat. na'at pocket edits it to start a run.\n\nLast ring: ${new Date().toISOString()}`;
      const number = (await call("GET", `${base}/issues?state=open&per_page=100`)).find((i) => i.title === BELL)?.number;
      if (number) return void (await call("PATCH", `${base}/issues/${number}`, { body }));
      const made = await call("POST", `${base}/issues`, { title: BELL, body: "Setting up." });
      await call("PATCH", `${base}/issues/${made.number}`, { body });
    },

    /** The old Shortcut's gist. Read without the key, which has no rights there. */
    async readGist(id) {
      const res = await fetch(`${API}/gists/${encodeURIComponent(id)}`, { cache: "no-cache", headers: { Accept: "application/vnd.github+json" } });
      if (!res.ok) throw new GitHubError(res.status, res.statusText);
      return (await res.json()).files;
    },
  };
}
