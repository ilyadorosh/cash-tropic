import { useEffect, useMemo, useRef, useState } from "react";
import {
  createWords,
  ENGLISH,
  GERMAN,
  ICONS,
  pop,
  put,
  type Words as Engine,
} from "../lib/words";
import styles from "./words.module.scss";

const AT = "own-words";
const own = (): string[] => {
  try {
    const all = JSON.parse(localStorage.getItem(AT) ?? "[]");
    return Array.isArray(all) ? all.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
};
let engine: Record<string, Engine> = {};
/** One for each language it starts with. Your own words are in both. */
function open(lang: "de" | "en") {
  if (engine[lang]) return engine[lang];
  const w = createWords(ICONS);
  (lang === "de" ? GERMAN : ENGLISH).split("\n").forEach((s) => w.learn(s));
  own().forEach((s) => w.learn(s, 3));
  return (engine[lang] = w);
}
/** It remembers how you say things, on this device. */
export function remember(text: string) {
  const said = text.trim();
  if (!said || said.length > 300) return;
  Object.values(engine).forEach((w) => w.learn(said, 3));
  try {
    localStorage.setItem(AT, JSON.stringify([...own(), said].slice(-150)));
  } catch {
    // Then only for today.
  }
}

/**
 * A keyboard of words. The likely ones are bigger. Tap one, or keep your finger
 * down and slide from word to word.
 */
export function Words({
  text,
  write,
  lang,
  small,
}: {
  text: string;
  write(text: string): void;
  lang: "de" | "en";
  /** Only one row, where there is little room. */
  small?: boolean;
}) {
  // What was learnt is only there in the browser.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const words = useMemo(
    () => (ready ? open(lang).next(text, small ? 6 : 10) : []),
    [ready, lang, text, small],
  );
  /** Where the finger is, and since when. */
  const slide = useRef<{
    on: string;
    /** Where it took the last word. */
    from: [number, number];
    wait?: ReturnType<typeof setTimeout>;
  }>();
  const live = useRef({ text, write });
  live.current = { text, write };
  const take = (word: string) => {
    const { text, write } = live.current;
    navigator.vibrate?.(6);
    write(word === "⌫" ? pop(text) : put(text, word));
  };
  const stop = () => {
    clearTimeout(slide.current?.wait);
    slide.current = undefined;
  };
  useEffect(() => stop, []);
  if (!words.length && !text) return null;
  const all = text ? [...words, { word: "⌫", p: 0, icon: undefined }] : words;
  return (
    <div
      className={styles.words}
      data-small={small || undefined}
      role="group"
      aria-label="Next word"
      onPointerMove={(e) => {
        const s = slide.current;
        if (!s) return;
        const here: [number, number] = [e.clientX, e.clientY];
        // The words change under a finger that rests. That is not a choice.
        if (Math.hypot(here[0] - s.from[0], here[1] - s.from[1]) < 28) return;
        s.from = [-99, -99];
        const at = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>("[data-word]")?.dataset.word;
        if ((at ?? "") === s.on) return;
        s.on = at ?? "";
        clearTimeout(s.wait);
        // Only where you rest for a moment, not what you pass on the way.
        if (at)
          s.wait = setTimeout(() => {
            s.from = here;
            take(at);
          }, 130);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      {all.map(({ word, p, icon }) => (
        <button
          key={word}
          type="button"
          data-word={word}
          aria-label={word === "⌫" ? "Take back the last word" : word}
          style={{ fontSize: `${(small ? 15 : 16) + p * (small ? 2 : 8)}px` }}
          // The text field stays as it is, and so does the other keyboard.
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.releasePointerCapture?.(e.pointerId);
            slide.current = { on: word, from: [e.clientX, e.clientY] };
            take(word);
          }}
          onClick={(e) => {
            if (e.detail === 0) take(word);
          }}
        >
          {icon && <span aria-hidden="true">{icon}</span>}
          {word}
        </button>
      ))}
    </div>
  );
}
