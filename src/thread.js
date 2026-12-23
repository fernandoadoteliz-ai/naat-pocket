// The chat as files. Pure: no network, no DOM.
//   chat/2026-12/20261223T035512123Z-me.md     what the owner wrote, as is
//   chat/2026-12/20261223T035630456Z-naat.md   a reply, with `through: <id>` on top:
//                                              the last message it answers
//   chat/phone/2026-12-22-215512-0600.md       sent by the iPhone Shortcut; the name is
//                                              its local time and offset from UTC
const MESSAGE = /^chat\/\d{4}-\d{2}\/(\d{8}T\d{9}Z)-(me|naat)\.md$/;
const CAPTURE = /^chat\/phone\/(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})(\d{2})([+-]\d{2})(\d{2})\.md$/;

/** { id, who } for a message file, null for anything else. */
export function parsePath(path) {
  const m = MESSAGE.exec(path);
  if (m) return { id: m[1], who: m[2] };
  const c = CAPTURE.exec(path);
  const date = c && new Date(`${c[1]}T${c[2]}:${c[3]}:${c[4]}${c[5]}:${c[6]}`);
  return date && !Number.isNaN(date.getTime()) ? { id: idFor(date), who: "me" } : null;
}

export function idFor(date) {
  return date.toISOString().replace(/[-:.]/g, "");
}

export function dateOf(id) {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(\d{3})Z$/.exec(id);
  return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7])) : new Date(NaN);
}

export function pathFor(id, who) {
  return `chat/${id.slice(0, 4)}-${id.slice(4, 6)}/${id}-${who}.md`;
}

export function parseMessage(path, text) {
  const file = parsePath(path);
  if (!file) return null;
  const { id, who } = file;
  if (who === "me") return { id, who, text: text.trimEnd() };
  const head = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  const through = head && /^through:\s*(\S+)/m.exec(head[1]);
  return { id, who, text: text.slice(head ? head[0].length : 0).trim(), through: through ? through[1] : null };
}

/** The owner's messages no reply covers yet, oldest first. */
export function unanswered(messages) {
  const last = messages.reduce((max, m) => (m.through && m.through > max ? m.through : max), "");
  return messages.filter((m) => m.who === "me" && m.id > last);
}

/** Seconds from the first message a reply covers until the reply. */
export function answerSeconds(messages, reply) {
  if (!reply.through) return null;
  const before = messages.filter((m) => m.who === "naat" && m.through && m.id < reply.id);
  const last = before.reduce((max, m) => (m.through > max ? m.through : max), "");
  const first = messages.find((m) => m.who === "me" && m.id > last && m.id <= reply.through);
  return first ? Math.max(0, Math.round((dateOf(reply.id) - dateOf(first.id)) / 1000)) : null;
}

export function clock(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
