// Text to and from other apps. Call both from a tap.

/** Returns what to tell the owner. */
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

/** What was copied last, or "" when the phone doesn't allow it. iOS asks with a Paste bubble. */
export const copiedText = () => Promise.resolve().then(() => navigator.clipboard.readText()).catch(() => "");
