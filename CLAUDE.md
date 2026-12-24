# na'at pocket

A web app to chat with the na'at orchestrator and tick off ongoing tasks, installed on an iPhone's Home Screen. Plain JavaScript modules served as they are by GitHub Pages from `main`: a push to `main` is a release.

## Where things live
- `src/thread.js`: the chat as files, pure. The same format is read by `bin/chat.mjs` in the private `naat-cloud` repo; change both together.
- `src/chat.js`: cache, outbox and refresh. No DOM.
- `src/github.js`: the only file that uses the network.
- `src/app.js`: the screen, the `/` commands, polling. `src/markdown.js`: replies as DOM nodes.
- `src/tasks.js`: the task list and ticks as files, pure. The same file is `bin/tasks.mjs` in naat-cloud, and `src/phone/cloud-tasks.ts` in naat-manager writes the list; change them together. `src/tasklist.js`: cache and unsent ticks, no DOM. `src/tasks-screen.js`: draws them.
- `src/push.js` and `sw.js`: notifications and offline.

## Rules
- No dependencies, no build step. Ask before adding either.
- This repo is public. No notes, names, keys or repo contents in code, tests or commits. Fixtures use "Alex".
- Never use `innerHTML`. Don't loosen the Content-Security-Policy in `index.html`.
- Colors follow `src/tui/render/theme.ts` in naat-manager. Minimal is the point: a new control has to earn its place.
- A new file in `src/` goes in the list in `sw.js`.
- Files stay under 250 lines. Run `npm test` before you say you're done.
