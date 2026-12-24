// GitHub as the app sees it, in memory. `route` plugs it into a Playwright page.
import { createHash } from "node:crypto";

export const KEY = "test-key";
const sha = (text) => createHash("sha1").update(text).digest("hex");

export function fakeGitHub(files = {}) {
  const hub = { files: { ...files }, issues: [], rings: 0, conflicts: 0, offline: false, calls: [], gist: {} };
  hub.route = (page) => page.route("https://api.github.com/**", (route) => {
    if (hub.offline) return route.abort();
    const req = route.request();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const send = (status, body) => route.fulfill({ status, headers: cors, json: body });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (new URL(req.url()).pathname === "/gists/abc") return req.headers().authorization ? send(403, {}) : send(200, { files: hub.gist });
    if (req.headers().authorization !== `Bearer ${KEY}`) return send(401, { message: "Bad credentials" });
    const path = decodeURIComponent(new URL(req.url()).pathname);
    const body = req.postDataJSON?.() ?? null;
    hub.calls.push(`${req.method()} ${path}`);
    const base = "/repos/alex/naat-cloud";
    if (path === "/user") return send(200, { login: "alex" });
    if (path === base) return send(200, { private: true });
    if (path === `${base}/git/trees/main`) return send(200, { tree: Object.entries(hub.files).map(([p, t]) => ({ path: p, sha: sha(t) })) });
    if (path.startsWith(`${base}/git/blobs/`)) {
      const text = Object.values(hub.files).find((t) => sha(t) === path.split("/").at(-1));
      return send(200, { content: Buffer.from(text).toString("base64") });
    }
    if (path.startsWith(`${base}/contents/`)) {
      const file = path.slice(`${base}/contents/`.length);
      const old = hub.files[file];
      if (req.method() === "GET") return old === undefined ? send(404, { message: "Not Found" }) : send(200, { sha: sha(old) });
      if (req.method() === "DELETE") return old === undefined ? send(404, {}) : (delete hub.files[file], send(200, {}));
      if (hub.conflicts > 0) return hub.conflicts--, send(409, { message: "is at abc but expected def" });
      if (old !== undefined && !body.sha) return send(422, { message: '"sha" wasn\'t supplied.' });
      if (old !== undefined && body.sha !== sha(old)) return send(409, { message: "does not match" });
      hub.files[file] = Buffer.from(body.content, "base64").toString();
      return send(201, {});
    }
    if (path === `${base}/issues` && req.method() === "GET") return send(200, hub.issues);
    if (path === `${base}/issues`) return hub.issues.push({ number: 1, ...body }), send(201, { number: 1 });
    if (path === `${base}/issues/1`) return hub.rings++, Object.assign(hub.issues[0], body), send(200, {});
    return send(404, { message: "Not Found" });
  });
  return hub;
}
