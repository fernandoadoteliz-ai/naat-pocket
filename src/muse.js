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

export function museText(links) {
  return `Open each Instagram link below and tell me what it holds.

Start your answer with the line: From Muse
Then, for each link: the link on its own line, and under it one paragraph on what the post shows and says. Include what is said aloud, names, numbers, places, tools and any steps. Write it in the post's language.
If you can't open a link, write "Couldn't open it". If you only see the caption and can't hear the audio, say so. Don't guess.

${links.slice(0, MAX).join("\n")}
`;
}
