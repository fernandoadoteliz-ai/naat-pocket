// The xolo, na'at's mascot: three poses, each in four moods. Pure: text in, text out. One letter is one
// pixel and "." is empty. src/tui/mascot/xolo.ts in naat-manager draws the same dog; change them together.
export const COLORS = { k: "#8a8f98", d: "#5d636e", a: "#e8a657", "#": "#d6d3cc" };
export const POSES = ["lie", "sit", "stand"];

const DOG = {
  // awake and asleep, then where the eye, the tail and the note go
  lie: { eye: [11, 3], tail: [0, 8], note: [14, 5], awake: [
    "..........k.k.......",
    "..........kkk.......",
    "..........kkkk......",
    "..........k.kkkd....",
    "..........kkkkkk....",
    ".........aaa........",
    "...kkkkkkkkkk.......",
    "..kkkkkkkkkkkk......",
    ".kkkddkkkkkkkk......",
    ".k.kkkkddkkkkkkkk...",
  ], asleep: [
    "....................",
    "....................",
    "....................",
    "............k.k.....",
    "............kkk.....",
    "...kkkkkkkk.kkkk....",
    "..kkkkkkkkkdkddkkd..",
    "..kkkkkkkkkdkkkkkk..",
    ".kkkddkkkkkkd.......",
    ".k.kkkkddkkkkkkkkkk.",
  ] },
  sit: { eye: [8, 3], tail: [0, 10], note: [11, 5], awake: [
    ".......k.k.....",
    ".......kkk.....",
    ".......kkkk....",
    ".......k.kkkd..",
    ".......kkkkkk..",
    "......aaa......",
    ".....kkkkk.....",
    "....kkkkkk.....",
    "...kkkkkkk.....",
    "...kkkkdkk.....",
    ".k.kkkd.kk.....",
    ".kkkkkkk.kkk...",
  ], asleep: [
    ".......k.k.....",
    ".......kkk.....",
    ".......kkkk....",
    ".......kddkkd..",
    ".......kkkkkk..",
    "......ddd......",
    ".....kkkkk.....",
    "....kkkkkk.....",
    "...kkkkkkk.....",
    "...kkkkdkk.....",
    ".k.kkkd.kk.....",
    ".kkkkkkk.kkk...",
  ] },
  stand: { eye: [13, 3], tail: [0, 4], note: [16, 5], awake: [
    "............k.k.....",
    "............kkk.....",
    "............kkkk....",
    "............k.kkkd..",
    ".k..........kkkkkk..",
    ".k.........aaa......",
    "..kkkkkkkkkkkk......",
    "...kkkkkkkkkkk......",
    "...kkkd..dkkk.......",
    "...kk.d..d.kk.......",
    "...k..d..d..k.......",
    "...kk.dd.dd.kk......",
  ], asleep: [
    "............k.k.....",
    "............kkk.....",
    "............kkkk....",
    "............kddkkd..",
    "............kkkkkk..",
    "...........ddd......",
    "..kkkkkkkkkkkk......",
    ".k.kkkkkkkkkkk......",
    ".k.kkkd..dkkk.......",
    "...kk.d..d.kk.......",
    "...k..d..d..k.......",
    "...kk.dd.dd.kk......",
  ] },
};
const PAPER = ["####", "#dd#", "####"];

/** Write rows over a drawing, starting at column x and row y. */
const over = (rows, [x, y], ...lines) => rows.map((row, i) => (lines[i - y] ? row.slice(0, x) + lines[i - y] + row.slice(x + lines[i - y].length) : row));

/** One or two drawings: how it rests, and the short move it makes (a blink, or the tail). */
export function frames(pose, mood) {
  const { awake, asleep, eye, tail, note } = DOG[pose];
  if (mood === "offline") return [asleep];
  if (mood === "thinking") {
    const bright = over(awake, eye, "a");
    return [bright, over(bright, tail, "k.")];
  }
  const dog = mood === "notes" ? over(awake, note, ...PAPER) : awake;
  return [dog, over(dog, eye, "d")];
}
