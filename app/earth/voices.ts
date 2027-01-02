import { ear } from "../engine/bell";
import { babble } from "../engine/voice";

/** How people sound: a mumble, real words in German, or not at all. */
export const SOUND = ["Mumble", "German", "Quiet"];
const KEY = "earth-voices";
let way = -1;

export function sound(): number {
  if (way < 0)
    try {
      way = Math.max(0, SOUND.indexOf(localStorage.getItem(KEY) ?? SOUND[0]));
    } catch {
      way = 0;
    }
  return way;
}
export function setSound(next: number) {
  way = next;
  try {
    localStorage.setItem(KEY, SOUND[next]);
  } catch {
    // Then it is only for today.
  }
  if (next === 2 && "speechSynthesis" in window) speechSynthesis.cancel();
  ear();
}

/** Reads it out, in German, and a little slower than people talk. */
export function aloud(text: string, who = -1, loud = 1) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = "de-DE";
  words.rate = who < 0 ? 0.85 : 1;
  words.volume = Math.min(1, loud);
  // Not everybody has the same voice.
  if (who >= 0) words.pitch = 0.6 + ((who * 37) % 11) * 0.09;
  speechSynthesis.speak(words);
}

/** Somebody says this, so far away, and on that side of you. */
export function speak(text: string, who: number, loud: number, side: number) {
  const how = sound();
  if (how === 0) babble(text, who, loud, side);
  else if (how === 1 && loud > 0.45) aloud(text, who, loud);
}
