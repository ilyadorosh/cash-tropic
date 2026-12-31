/** What a shared chat may hold: words, and who said them. */
export interface Line {
  role: "user" | "assistant";
  text: string;
}
export interface SharedChat {
  title: string;
  lines: Line[];
}

const MAX_TITLE = 120;
const MAX_LINES = 400;
const MAX_LETTERS = 400_000;

/** A chat fit to be shared, or a sentence that says why it isn't. */
export function checkChat(body: unknown): SharedChat | string {
  const { title, lines } = (body ?? {}) as Record<string, unknown>;
  if (!Array.isArray(lines)) return "There is no chat in this.";

  const clean: Line[] = [];
  for (const line of lines) {
    const { role, text } = (line ?? {}) as Record<string, unknown>;
    if (role !== "user" && role !== "assistant") continue;
    // Postgres cannot store the letter zero.
    if (typeof text !== "string") continue;
    const words = text.replace(/\u0000/g, "").trim();
    if (words) clean.push({ role, text: words });
  }

  if (clean.length === 0) return "Pick at least one message with words.";
  const letters = clean.reduce((sum, line) => sum + line.text.length, 0);
  if (clean.length > MAX_LINES || letters > MAX_LETTERS)
    return "That's too long for one link. Pick fewer messages.";

  const name = typeof title === "string" ? title.replace(/\u0000/g, "") : "";
  return { title: name.trim().slice(0, MAX_TITLE) || "A chat", lines: clean };
}
