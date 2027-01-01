/** When the chat gets dark by itself, and when it gets light again. */
const EVENING = 20;
const MORNING = 7;
export const KEY = "night";

/** You wanted it the other way round. That holds until the next turn. */
export interface Wish {
  on: boolean;
  until: number;
}

/** Dark, because you said so, because it is late, or because your device is. */
export function isNight(now: Date, device: boolean, wish?: Wish | null) {
  if (wish && wish.until > now.getTime()) return wish.on;
  const h = now.getHours();
  return device || h >= EVENING || h < MORNING;
}

/** The next evening or the next morning. */
export function nextTurn(now: Date) {
  const turn = new Date(now);
  const h = now.getHours();
  turn.setHours(h < MORNING || h >= EVENING ? MORNING : EVENING, 0, 0, 0);
  if (turn <= now) turn.setDate(turn.getDate() + 1);
  return turn.getTime();
}

/** Runs while the page still arrives, so it never flashes white at night. */
export const EARLY = `try{var d=document.documentElement,h=new Date().getHours(),w=JSON.parse(localStorage.getItem("${KEY}"));if(w&&w.until>Date.now()?w.on:h>=${EVENING}||h<${MORNING}||matchMedia("(prefers-color-scheme: dark)").matches)d.setAttribute("data-night","")}catch(e){}`;
