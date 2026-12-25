// Hands text to another app. Call from a tap. Returns what to tell the owner.
export async function shareText(text) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return "";
    } catch (e) {
      if (e.name === "AbortError") return "";
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "List copied. Paste it in Muse.";
  } catch {
    return "Couldn't share the list. Try again.";
  }
}
