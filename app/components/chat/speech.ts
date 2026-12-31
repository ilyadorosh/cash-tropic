// The sidebar writes these two.
const LANG_KEY = "tts_lang";
const SELECTION_ONLY_KEY = "tts_read_selection";

function setting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Reads the selected words aloud, or the whole text when nothing is selected. */
export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  const selectionOnly = (setting(SELECTION_ONLY_KEY) ?? "true") === "true";
  const selected = window.getSelection()?.toString().trim();
  const words = selectionOnly && selected ? selected : text;
  if (!words) return;

  // Only one voice at a time.
  window.speechSynthesis.cancel();
  const speech = new SpeechSynthesisUtterance(words);
  speech.lang = setting(LANG_KEY) || "de-DE";
  window.speechSynthesis.speak(speech);
}
