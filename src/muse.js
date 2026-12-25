// Instagram links na'at can't open, as a list to hand to Muse, Meta's AI. Pure: no network, no DOM.
// Only the links go: never the owner's words, area or note names. The answer comes back as a quick
// note that starts with "From Muse"; naat-cloud's CLAUDE.md says how it is filed.
import { recentNotes } from "./areas.js";
import { unsorted } from "./review.js";

const LINK = /https?:\/\/(?:www\.)?instagram\.com\/(reels?|p|tv)\/([\w-]+)/g;
const STATUS = /^>\s*Link (not )?read(.*)$/i;
const ANSWER = /^\W*From Muse\b/i;
const MAX = 12; // more in one go and the answers get thin

/** The links in one note that nobody has read. A status line speaks for the links above it. */
function unread(text) {
  const out = [];
  let above = [];
  for (const line of text.split("\n")) {
    const status = STATUS.exec(line);
    if (status) {
      if (status[1] && !/Muse/i.test(status[2])) out.push(...above);
      above = [];
    } else if (!line.startsWith(">")) for (const [, kind, id] of line.matchAll(LINK)) above.push({ id, url: `https://www.instagram.com/${kind}/${id}/` });
  }
  return [...out, ...above];
}

/** Links waiting for Muse, oldest first, each once. */
export function forMuse(paths, get) {
  const waiting = unsorted(paths, get).map((p) => get(p) ?? "");
  const answered = new Set(waiting.filter((t) => ANSWER.test(t)).flatMap((t) => [...t.matchAll(LINK)].map((m) => m[2])));
  const notes = recentNotes(paths).map((p) => get(p) ?? "").concat(waiting.filter((t) => !ANSWER.test(t)));
  const links = new Map(notes.flatMap(unread).filter((l) => !answered.has(l.id)).map((l) => [l.id, l.url]));
  return [...links.values()];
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
