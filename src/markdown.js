// The little Markdown na'at writes, as DOM nodes. Text is never parsed as HTML.
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s)<>]+)/;

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in node ? (node[k] = v) : node.setAttribute(k, v);
  node.append(...children);
  return node;
}

function link(href, text) {
  return el("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
}

function inline(text) {
  return text.split(INLINE).filter(Boolean).map((part) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return el("b", {}, part.slice(2, -2));
    if (/^`[^`]+`$/.test(part)) return el("code", {}, part.slice(1, -1));
    const m = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part);
    if (m) return link(m[2], m[1]);
    if (/^https:\/\//.test(part)) return link(part, part.replace(/^https:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, ""));
    return part;
  });
}

export function markdown(text) {
  const out = [];
  let list = null;
  let para = null;
  let code = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("```")) {
      if (code) code = null;
      else out.push(el("pre", {}, (code = el("code"))));
      list = para = null;
      continue;
    }
    if (code) {
      code.append(line + "\n");
      continue;
    }
    const item = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(line);
    const head = /^#{1,6}\s+(.*)$/.exec(line);
    if (!line.trim()) list = para = null;
    else if (item) {
      para = null;
      if (!list) out.push((list = el("ul")));
      const mark = /\d/.test(item[2]) ? item[2] : "·";
      list.append(el("li", { className: item[1].length > 1 ? "in" : "" }, el("span", {}, mark), el("span", {}, ...inline(item[3]))));
    } else if (head) {
      list = para = null;
      out.push(el("h3", {}, ...inline(head[1])));
    } else {
      list = null;
      if (para) para.append(el("br"));
      else out.push((para = el("p")));
      para.append(...inline(line));
    }
  }
  return out;
}
