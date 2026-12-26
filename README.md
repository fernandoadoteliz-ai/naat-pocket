# na'at pocket

The phone side of [na'at](https://github.com/fernandoadoteliz-ai), a personal assistant: tick off tasks, jot notes, and check how an AI sorted them. A small web app with a terminal look: no server, no build step, no dependencies, no tracking.

```
phone ──notes, ticks, answers──▶ your private repo "naat-cloud" ◀──tasks── your computer
  ▲                                     │        ▲
  └────── review, notification ─────────┘        └── a Claude run, once a day
```

- **Tasks** is the first screen: what your computer last sent (`context/tasks.json`) and newer to-dos from your phone. Tap one to tick it. Your computer ticks it in the vault at its next sync. Repeating tasks can't be ticked here, because Obsidian makes their next date.
- **Habits** sit above the tasks: one tap logs today, another takes it back. Seven dots show the last 7 days next to how many you aim for. A note such as "I read 14 pages" counts too. No streaks, no reminders.
- **The box** adds a task or a note. A task is on the list at once, without AI. A note waits to be sorted in the evening, or when you tap "sort now". Both are kept on the phone until GitHub has them.
- **The xolo** on the box is na'at's mascot: it rests, stands while your notes are sorted, holds a note while some wait, and sleeps when you're offline. Tap it to change its pose.
- **Areas** shows what each of the nine life areas is working towards: goals, projects, open tasks and recent notes, from the phone and the computer. Areas marked private stay on the computer.
- Instagram links are described by [Muse](https://muse.ai), Meta's AI, through a repo that naat-cloud shares with it. Pocket has nothing to do for that.
- **Review** shows how na'at sorted your notes, up to three questions, the weekend plan and, on Fridays, how your habits went. You approve, move, answer, keep or drop with a tap, and it counts how often the sorting was right.

It began as a chat. Using it showed that the Claude app is a better place to talk, and that a phone screen is best for adding, checking and approving.

Every change is one small file, so the phone, the computer and the Claude run never write over each other. "Sort now" edits one issue in naat-cloud, "na'at bell", which starts a [Claude Code cloud task](https://code.claude.com/docs/en/routines). It holds a time, never your words.

This repo holds only the app. Your notes and your key are never in it.

## Send to it from anywhere

An iPhone Shortcut can add a thought, a link or dictated text to the same notes, from the Share Sheet, Siri or the Action button: [docs/shortcut.md](docs/shortcut.md).

## Your key

You sign in with a fine-grained GitHub key that opens only `naat-cloud` (Contents and Issues: read and write). It is stored in this app on your phone and sent only to `api.github.com`; the page's security policy blocks every other address. If you lose the phone, [delete the key](https://github.com/settings/personal-access-tokens).

## Work on it

`npm start` serves the app locally. `npm test` runs it in Chromium against a fake GitHub (needs Playwright installed globally).

## Updates
The phone keeps a whole version of the app and opens from it, with or without signal. When a new version is out, the app moves to it by itself. If it ever can't start, it says why and offers "try again".
