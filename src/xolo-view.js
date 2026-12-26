// Puts the xolo on the add box. Its pose says the mood until a tap picks another one; style.css moves it.
import { COLORS, frames, POSES } from "./xolo.js";

const POSE = { idle: "lie", thinking: "stand", notes: "sit", offline: "lie" };
const SAYS = { idle: "resting", thinking: "sorting your notes", notes: "holding notes to sort", offline: "asleep, offline" };
const PIXEL = 3;

function shape(name, attributes, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

const pixels = (rows) => shape("g", {}, ...rows.flatMap((row, y) => [...row].flatMap((c, x) => (COLORS[c] ? [shape("rect", { x, y, width: 1, height: 1, fill: COLORS[c] })] : []))));

/** Returns a function that shows a mood, or hides the xolo when there is none. */
export function xoloOn(button) {
  let mood = null, pose = null;
  const draw = () => {
    const drawings = frames(pose, mood);
    const w = drawings[0][0].length, h = drawings[0].length;
    button.className = mood;
    button.dataset.pose = pose;
    button.setAttribute("aria-label", `The xolo is ${SAYS[mood]}. Change its pose`);
    button.replaceChildren(shape("svg", { viewBox: `0 0 ${w} ${h}`, width: w * PIXEL, height: h * PIXEL, "shape-rendering": "crispEdges", "aria-hidden": "true" }, ...drawings.map(pixels)));
  };
  button.addEventListener("click", () => {
    pose = POSES[(POSES.indexOf(pose) + 1) % POSES.length];
    draw();
  });
  return (now) => {
    button.hidden = !now;
    if (!now || now === mood) return;
    mood = now;
    pose = POSE[now];
    draw();
  };
}
