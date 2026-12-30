import type { Change, CityState, Reason, Sight } from "./levers";

export interface Turn {
  me: boolean;
  text: string;
}
interface Question {
  say?: string;
  why?: Reason;
  who?: { name: string; persona: string };
  talk?: Turn[];
  sight: Sight;
  city: CityState;
}

/** The engine's side: what it sees, what it is, and how to change it. */
export interface CityLink {
  sight(): Sight;
  city(): CityState;
  change(c: Change): void;
  /** What the player sees right now. */
  picture(): HTMLCanvasElement;
}

/** Asks the model, and says how long the round trip took. */
export async function ask(q: Question): Promise<Change & { ms: number }> {
  const from = performance.now();
  const res = await fetch("/api/game/mind", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(q),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? "No answer");
  return { ...data, ms: performance.now() - from };
}
