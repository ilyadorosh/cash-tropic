/**
 * What you earn, and what you have built in for it. It lies on this device and
 * nowhere else.
 */
export interface Purse {
  money: number;
  /** Jobs done, and how many in a row without a mishap. */
  jobs: number;
  row: number;
  best: number;
  parts: Partial<Record<Part["id"], number>>;
}
export interface Part {
  id: "engine" | "tyres" | "straps" | "shoes" | "dozer";
  icon: string;
  name: string;
  /** One step after the other, each with its price. */
  steps: Array<{ name: string; price: number; does: string }>;
}
export const PARTS: Part[] = [
  {
    id: "engine",
    icon: "🚗",
    name: "Engine",
    steps: [
      { name: "New spark plugs", price: 35, does: "12% quicker" },
      { name: "Turbo", price: 90, does: "25% quicker" },
      { name: "Electric motor", price: 220, does: "40% quicker" },
    ],
  },
  {
    id: "tyres",
    icon: "🛞",
    name: "Tyres",
    steps: [
      { name: "Winter tyres", price: 25, does: "Tighter corners" },
      { name: "Sports tyres", price: 80, does: "Corners at full speed" },
    ],
  },
  {
    id: "straps",
    icon: "🪢",
    name: "Straps",
    steps: [
      { name: "One strap", price: 20, does: "One more bump goes well" },
      { name: "A padded box", price: 70, does: "Three more bumps go well" },
    ],
  },
  {
    id: "shoes",
    icon: "👟",
    name: "Shoes",
    steps: [
      { name: "Running shoes", price: 15, does: "Walk 20% quicker" },
      { name: "Very good shoes", price: 60, does: "Walk 40% quicker" },
    ],
  },
  {
    id: "dozer",
    icon: "🚜",
    name: "Dozer",
    steps: [
      { name: "A bigger gearbox", price: 60, does: "30% quicker" },
      { name: "A racing dozer", price: 180, does: "70% quicker" },
    ],
  },
];
export const EMPTY: Purse = { money: 0, jobs: 0, row: 0, best: 0, parts: {} };

const whole = (v: unknown, most: number) =>
  Math.max(0, Math.min(most, Math.floor(Number(v)) || 0));
/** Whatever was kept, it comes out as a purse. */
export function clean(v: any): Purse {
  const parts: Purse["parts"] = {};
  PARTS.forEach((p) => {
    const n = whole(v?.parts?.[p.id], p.steps.length);
    if (n) parts[p.id] = n;
  });
  return {
    money: whole(v?.money, 1e6),
    jobs: whole(v?.jobs, 1e6),
    row: whole(v?.row, 1e6),
    best: whole(v?.best, 1e6),
    parts,
  };
}
const AT = "earth-purse";
export function open(): Purse {
  try {
    return clean(JSON.parse(localStorage.getItem(AT) ?? "null"));
  } catch {
    return clean(null);
  }
}
export function keep(p: Purse) {
  try {
    localStorage.setItem(AT, JSON.stringify(p));
  } catch {
    // Then it is only there for today.
  }
}

/** The next step of a part, or nothing if there is none. */
export const ahead = (p: Purse, part: Part) =>
  part.steps[p.parts[part.id] ?? 0] ?? null;
export function buy(p: Purse, id: Part["id"]): Purse | null {
  const part = PARTS.find((q) => q.id === id)!;
  const step = ahead(p, part);
  if (!step || step.price > p.money) return null;
  return {
    ...p,
    money: p.money - step.price,
    parts: { ...p.parts, [id]: (p.parts[id] ?? 0) + 1 },
  };
}
/** What all of it does to whatever you steer. */
export function tuned(p: Purse, kind: string) {
  const n = (id: Part["id"]) => p.parts[id] ?? 0;
  const pace =
    kind === "car"
      ? [1, 1.12, 1.25, 1.4][n("engine")]
      : kind === "foot"
        ? [1, 1.2, 1.4][n("shoes")]
        : kind === "dozer"
          ? [1, 1.3, 1.7][n("dozer")]
          : 1;
  return { pace, grip: kind === "car" ? [1, 1.35, 1.8][n("tyres")] : 1 };
}
export const spare = (p: Purse) => [0, 1, 3][p.parts.straps ?? 0];
