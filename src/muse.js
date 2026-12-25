// Instagram links that Muse, Meta's AI, still has to describe. Pure: no network, no DOM.
// It normally gets them by itself (bin/muse.mjs in naat-cloud, whose toDescribe works like forMuse here).
// Only when some wait too long does pocket offer to do it by hand. Only the links go: never the owner's
// words, area or note names. The answer comes back as a quick note that starts with "From Muse".
import { recentNotes } from "./areas.js";
import { unsorted } from "./review.js";

const LINK = /https?:\/\/(?:www\.)?instagram\.com\/(reels?|p|tv)\/([\w-]+)/g;
const STATUS = /^>\s*Link (not )?read(.*)$/i;
const ANSWER = /^\W*From Muse\b/i;
const LATE_DAYS = 3;
const MAX = 12; // more in one go and the answers get thin

/** The posts in one note, each with whether it still waits. A status line speaks for the links above it. */
function posts(text) {
  const out = [];
  let above = [];
  for (const line of text.split("\n")) {
    const status = STATUS.exec(line);
    if (status) {
      const waits = !!status[1] && !/Muse/i.test(status[2]);
      out.push(...above.map((l) => ({ ...l, waits })));
      above = [];
    } else if (!line.startsWith(">")) for (const [, kind, id] of line.matchAll(LINK)) above.push({ id, url: `https://www.instagram.com/${kind}/${id}/` });
  }
  return [...out, ...above.map((l) => ({ ...l, waits: true }))];
}

/** Links Muse should have described by now, oldest first, each once. */
export function forMuse(paths, get, now = Date.now()) {
  const late = `inbox/${new Date(now - LATE_DAYS * 86400000).toISOString().slice(0, 10)}`;
  const answers = unsorted(paths, get).map((p) => get(p) ?? "").filter((t) => ANSWER.test(t));
  const all = recentNotes(paths).flatMap((path) => posts(get(path) ?? "").map((l) => ({ ...l, path })));
  const done = new Set([...answers.flatMap((t) => [...t.matchAll(LINK)].map((m) => m[2])), ...all.filter((l) => !l.waits).map((l) => l.id)]);
  return [...new Map(all.filter((l) => !done.has(l.id) && l.path < late).map((l) => [l.id, l.url])).values()];
}

const ASK = "Write one line for each Instagram link below.";

export function museText(links) {
  return `${ASK} They go in my notes, so I can find them later by topic.

Start your answer with the line: From Muse
Then one line per link, with nothing else before, between or after:
<link> - <the topics it covers, its main point, and every paper, book, film, tool, company, person or place it names>

At most 40 words per line, in English. Keep titles and names as they are. Leave out how people look, their clothes, the setting, the music and requests to follow or comment.
If you can't open a link, write "Couldn't open it". If you only saw the caption, end the line with "(caption only)". Don't guess.

${links.slice(0, MAX).join("\n")}
`;
}

/** What was copied in Muse, as a quick note. Null when it isn't an answer, such as the list itself. */
export function museNote(text) {
  const answer = text.trim();
  if (answer.includes(ASK) || !answer.match(LINK)) return null;
  return ANSWER.test(answer) ? answer : `From Muse\n${answer}`;
}

/** An answer waiting to be filed, in a few words. Null for any other note. */
export function museTitle(text) {
  if (!ANSWER.test(text)) return null;
  const n = new Set([...text.matchAll(LINK)].map((m) => m[2])).size;
  return `Muse's answer, ${n} post${n === 1 ? "" : "s"}`;
}
