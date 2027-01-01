import { useEffect, useState } from "react";
import { isNight, KEY, nextTurn, type Wish } from "./night";

const dark = () => matchMedia("(prefers-color-scheme: dark)");
function wished(): Wish | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
const put = () => {
  const on = isNight(new Date(), dark().matches, wished());
  document.documentElement.toggleAttribute("data-night", on);
  return on;
};

/** Is it night, and a switch for the other way round. */
export function useNight() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const look = () => setOn(put());
    look();
    const device = dark();
    device.addEventListener("change", look);
    // It gets late while you talk.
    const t = setInterval(look, 30_000);
    window.addEventListener(KEY, look);
    return () => {
      device.removeEventListener("change", look);
      clearInterval(t);
      window.removeEventListener(KEY, look);
    };
  }, []);
  const turn = () => {
    const now = new Date();
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ on: !on, until: nextTurn(now) }),
      );
    } catch {
      // Then it stays as it is.
    }
    window.dispatchEvent(new Event(KEY));
  };
  return [on, turn] as const;
}
