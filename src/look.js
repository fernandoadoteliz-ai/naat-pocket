// The background: black, or the gray of the desktop app.
export function applyLook() {
  const gray = localStorage.getItem("naat.look") === "gray";
  document.documentElement.dataset.look = gray ? "gray" : "black";
  document.querySelector("meta[name=theme-color]").content = gray ? "#111317" : "#000000";
}

export function nextLook() {
  const next = document.documentElement.dataset.look === "gray" ? "black" : "gray";
  localStorage.setItem("naat.look", next);
  applyLook();
  return next;
}
