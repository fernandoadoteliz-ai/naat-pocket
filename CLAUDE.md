# na'at pocket

The phone side of na'at: tasks, a quick add, the nine areas and a review screen, installed on an iPhone's Home Screen. Not a chat. Plain JavaScript modules served as they are by GitHub Pages from `main`: a push to `main` is a release.

## Where things live
- `src/files.js`: naat-cloud as this phone sees it: cache, and changes waiting to be sent. Every change the app makes goes through `put`. No DOM.
- `src/github.js`: the only file that uses the network.
- `src/tasks.js`: the task list and ticks as files, pure. The same file is `bin/tasks.mjs` in naat-cloud, and `src/phone/cloud-tasks.ts` in naat-manager writes the list; change them together.
- `src/review.js`: quick notes, reviews and answers as files, pure. `bin/review.mjs` in naat-cloud describes the format, and `src/phone/cloud.ts` and `cloud-notes.ts` in naat-manager read it; change them together.
- `src/habits.js`: habits and the days they were kept, pure. The same file is `bin/habits.mjs` in naat-cloud; change them together. `src/habits-screen.js` draws them.
- `src/areas.js`: goals, projects and notes by area, pure. `src/phone/cloud-areas.ts` in naat-manager sends the computer's part; change them together.
- `src/app.js`: sign-in, the add box, settings, polling. `src/tasks-screen.js`, `src/areas-screen.js`, `src/review-screen.js`: the three screens. `src/markdown.js`: text as DOM nodes.
- `src/xolo.js`: the mascot's drawings, pure. `src/tui/mascot/xolo.ts` in naat-manager draws the same dog; change them together. `src/xolo-view.js` puts it on the add box.
- `src/push.js` and `sw.js`: notifications and offline.
- `src/boot.js`: a message when the app can't start. `src/update.js`: moves an open app to a new version.

## Rules
- No dependencies, no build step. Ask before adding either.
- This repo is public. No notes, names, keys or repo contents in code, tests or commits. Fixtures use "Alex".
- Never use `innerHTML`. Don't loosen the Content-Security-Policy in `index.html`.
- Colors follow `src/tui/render/theme.ts` in naat-manager. Minimal is the point: a new control has to earn its place.
- A new file in `src/` goes in the list in `sw.js`.
- Every release needs a new `CACHE` name in `sw.js`, or phones keep the old version. `npm test` prints the name to use.
- Files stay under 250 lines. Run `npm test` before you say you're done.
