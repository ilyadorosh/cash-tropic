export const NCA_CATEGORIES = [
  "All",
  "Growth",
  "Morphing",
  "Swarms",
  "Regeneration",
  "Scale",
  "Chaos",
] as const;

export type NcaCategoryFilter = (typeof NCA_CATEGORIES)[number];
export type NcaCategory = Exclude<NcaCategoryFilter, "All">;

export interface NcaRun {
  id: string;
  title: string;
  channel: string;
  views: number;
  age: string;
  category: NcaCategory;
  description: string;
  accent: string;
  background: string;
  A: number;
  B: number;
  morph: number;
  fire: number;
  speed: number;
  seeds: number;
  gridSize: number;
  stepEvery: number;
  autoDamage?: boolean;
}

export const NCA_RUNS: NcaRun[] = [
  {
    id: "tiny-net-learns-to-breathe",
    title: "A tiny neural net learns to breathe",
    channel: "BLØB.haus",
    views: 18422,
    age: "2 days ago",
    category: "Growth",
    description:
      "One seed, sixteen channels, and a local rule repeated across every cell. No video file: this organism is being computed by your GPU right now.",
    accent: "#54f2c2",
    background: "#06120f",
    A: 0,
    B: 0,
    morph: 0,
    fire: 0.5,
    speed: 3,
    seeds: 1,
    gridSize: 56,
    stepEvery: 2,
  },
  {
    id: "identity-is-negotiable",
    title: "Class 0 → Class 2: identity is negotiable",
    channel: "Morph Lab",
    views: 9310,
    age: "5 days ago",
    category: "Morphing",
    description:
      "Two learned classes share the same substrate. Move the morph slider in the watch view and interrupt the transition while the network is still deciding.",
    accent: "#ff7ac8",
    background: "#160818",
    A: 0,
    B: 2,
    morph: 0.65,
    fire: 0.55,
    speed: 2,
    seeds: 1,
    gridSize: 64,
    stepEvery: 2,
  },
  {
    id: "nine-organisms-one-world",
    title: "Nine organisms share one small world",
    channel: "Substrate Studies",
    views: 12776,
    age: "1 week ago",
    category: "Swarms",
    description:
      "Nine initial life points grow under the same local rule. Their boundaries meet, compete, and reorganize without a central coordinator.",
    accent: "#8ea7ff",
    background: "#080d1c",
    A: 1,
    B: 1,
    morph: 0,
    fire: 0.6,
    speed: 2,
    seeds: 9,
    gridSize: 72,
    stepEvery: 3,
  },
  {
    id: "wound-it-watch-it-heal",
    title: "Wound it. Watch it forgive itself.",
    channel: "Regeneration Club",
    views: 24103,
    age: "3 days ago",
    category: "Regeneration",
    description:
      "Automatic disturbances keep arriving, but the network keeps rebuilding. Click the organism yourself to add a wound and watch the local rule recover.",
    accent: "#ffcb66",
    background: "#171006",
    A: 2,
    B: 2,
    morph: 0,
    fire: 0.65,
    speed: 4,
    seeds: 1,
    gridSize: 56,
    stepEvery: 2,
    autoDamage: true,
  },
  {
    id: "trained-56-running-96",
    title: "Trained at 56. Running at 96.",
    channel: "Scale Free",
    views: 15680,
    age: "2 weeks ago",
    category: "Scale",
    description:
      "The model was trained on a 56×56 grid and runs here on 96×96. Translation invariance lets the same local rule explore a larger world.",
    accent: "#c59aff",
    background: "#0e081b",
    A: 1,
    B: 1,
    morph: 0,
    fire: 0.45,
    speed: 1,
    seeds: 4,
    gridSize: 96,
    stepEvery: 4,
  },
  {
    id: "beautiful-bad-decisions",
    title: "Fire rate 0.95: beautiful bad decisions",
    channel: "Chaos Kitchen",
    views: 8641,
    age: "1 day ago",
    category: "Chaos",
    description:
      "Three seeds, a hot update rate, and a partial class morph. This run is deliberately less stable—pause it, reseed it, or poke it and compare.",
    accent: "#ff806c",
    background: "#190a09",
    A: 2,
    B: 1,
    morph: 0.35,
    fire: 0.95,
    speed: 5,
    seeds: 3,
    gridSize: 64,
    stepEvery: 2,
  },
];

export function getRunById(id: string | null | undefined): NcaRun | undefined {
  return NCA_RUNS.find((run) => run.id === id);
}

export function filterRuns(
  runs: NcaRun[],
  query: string,
  category: NcaCategoryFilter,
): NcaRun[] {
  const normalized = query.trim().toLocaleLowerCase();
  return runs.filter((run) => {
    if (category !== "All" && run.category !== category) return false;
    if (!normalized) return true;
    return [run.title, run.channel, run.description, run.category].some(
      (value) => value.toLocaleLowerCase().includes(normalized),
    );
  });
}

export function formatViews(views: number): string {
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (views >= 1_000) {
    const digits = views >= 100_000 ? 0 : 1;
    return `${(views / 1_000).toFixed(digits).replace(/\.0$/, "")}K`;
  }
  return String(Math.max(0, Math.floor(views)));
}
