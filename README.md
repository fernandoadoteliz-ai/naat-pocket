# na'at pocket

Chat with your [na'at](https://github.com/fernandoadoteliz-ai) orchestrator from your phone. A small web app with a terminal look: no server, no build step, no dependencies, no tracking.

```
phone ──▶ your private repo "naat-cloud" ──▶ a Claude run on your own plan
  ▲                                                   │
  └────────────── reply, as a new file ◀──────────────┘
```

1. Each message you send becomes one file in `naat-cloud`, a private GitHub repo you own.
2. The app edits one issue there, "na'at bell". It holds a message id, never text. That edit starts a [Claude Code cloud task](https://code.claude.com/docs/en/routines).
3. The run answers with another file, and the app shows it.

The **tasks** button shows what's ongoing: the open tasks your computer last sent (`context/tasks.json`) plus newer to-dos from your phone notes, with the time of that list on top. Tap one to tick it. The tick waits in `ticks/` and your computer ticks the task in the vault the next time na'at opens there. No AI runs for this. Repeating tasks can't be ticked here, because Obsidian makes their next date.

This repo holds only the app. Your notes and your key are never in it.

## Send to it from anywhere

An iPhone Shortcut can drop a thought, a link or dictated text into the same chat, from the Share Sheet, Siri or the Action button: [docs/shortcut.md](docs/shortcut.md).

## Your key

You sign in with a fine-grained GitHub key that opens only `naat-cloud` (Contents and Issues: read and write). It is stored in this app on your phone and sent only to `api.github.com`; the page's security policy blocks every other address. If you lose the phone, [delete the key](https://github.com/settings/personal-access-tokens).

## Work on it

`npm start` serves the app locally. `npm test` runs it in Chromium against a fake GitHub (needs Playwright installed globally).
