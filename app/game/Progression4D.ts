// Progression: teach the topology one mechanic at a time.
//
// Each level unlocks exactly one new way the world bends. The player wraps
// their head around a mechanic by using it on a goal that is impossible
// without it — then it becomes a toy forever after.
//
// Levels are grouped into chapters and every level is selectable at any
// time (like lessons in a course). Completion is tracked by the caller; the
// manager only knows the active level and its progress.

import type { RingTier } from "./WorldSeed";

// ========== TYPES ==========

export type GoalType = "collect" | "portal" | "wrap" | "build";
export type ChapterId = "drive" | "bend" | "make";

export interface Goal {
  type: GoalType;
  count: number;
  /** Collect goals: the ring's own |W| must be at least this. */
  minAbsW?: number;
  /** Collect goals: only rings of these tiers count. */
  tiers?: RingTier[];
}

export interface Mechanics {
  wSteering: boolean;
  portals: boolean;
  wrap: boolean;
  build: boolean;
  /** Highest material tier available in build mode. */
  materialTier: number;
}

export interface ChapterDef {
  id: ChapterId;
  name: string;
  blurb: string;
}

export interface LevelDef {
  id: string;
  chapter: ChapterId;
  name: string;
  /** Shown when the level starts: the teaching moment. */
  flavor: string;
  /** What the level teaches, in plain words (menu and course text). */
  concept: string;
  /** What is new in this level. */
  unlocks: string;
  /** Persistent one-line objective, progress appended at runtime. */
  objective: string;
  /** Rough play time, for the course listing. */
  minutes: number;
  mechanics: Mechanics;
  goal: Goal | null;
}

export const CHAPTERS: ChapterDef[] = [
  {
    id: "drive",
    name: "Drive",
    blurb: "Plain 3D first, then your first step into W.",
  },
  {
    id: "bend",
    name: "Bend",
    blurb: "Walls that vanish, doors across space, a dimension that loops.",
  },
  {
    id: "make",
    name: "Make",
    blurb: "Seeds and diffs: build something and share it.",
  },
];

// ========== LEVEL SEQUENCE ==========

const OFF: Mechanics = {
  wSteering: false,
  portals: false,
  wrap: false,
  build: false,
  materialTier: 0,
};

export const LEVELS: LevelDef[] = [
  {
    id: "awakening",
    chapter: "drive",
    name: "01 · Wake Up",
    flavor:
      "Systems check. Wheels: online. Fourth dimension: offline. " +
      "Collect 3 rings. The rings are the glowing ones. They are all glowing.",
    concept:
      "Warm up with plain 3D driving. Everything else in Kaivos builds on it.",
    unlocks: "Driving: W/S throttle, A/D steer, Space jump, drag to look",
    objective: "Collect rings",
    minutes: 2,
    mechanics: OFF,
    goal: { type: "collect", count: 3, tiers: ["tutorial"] },
  },
  {
    id: "fourth-direction",
    chapter: "drive",
    name: "02 · The Fourth Direction",
    flavor:
      "You may have noticed objects fading in and out of existence. That is " +
      "not a malfunction. Hold Q or E while driving to slide along W and " +
      "follow the arrow.",
    concept:
      "A 4D world is a stack of 3D slices along a fourth axis, W. You only " +
      "ever see one slice, so objects swell and fade as you slide through " +
      "their W range.",
    unlocks: "W steering (Q/E)",
    objective: "Collect rings deep in W",
    minutes: 4,
    mechanics: { ...OFF, wSteering: true },
    goal: { type: "collect", count: 2, minAbsW: 4, tiers: ["w", "bonus"] },
  },
  {
    id: "phase",
    chapter: "bend",
    name: "03 · Walls Are Local",
    flavor:
      "That gold vault is solid at W 0. But a wall only exists near its own " +
      "W. Slide along W (Q/E) until the walls fade, then drive straight in.",
    concept:
      "In 4D, solidity is local. A wall blocks you only while your W is " +
      "close to its W, so the shortest path through a wall can run through " +
      "the fourth dimension.",
    unlocks: "Phasing through walls",
    objective: "Reach the ring inside the vault",
    minutes: 3,
    mechanics: { ...OFF, wSteering: true },
    goal: { type: "collect", count: 1, tiers: ["vault"] },
  },
  {
    id: "shortcuts",
    chapter: "bend",
    name: "04 · Shortcuts",
    flavor:
      "You could drive there. Or you could already be there. " +
      "The hoops are doors. Take one.",
    concept:
      "Space does not have to be a grid. Portals connect distant points, " +
      "even at different W, turning the world into a graph.",
    unlocks: "Portals",
    objective: "Travel through a portal",
    minutes: 2,
    mechanics: { ...OFF, wSteering: true, portals: true, materialTier: 1 },
    goal: { type: "portal", count: 1 },
  },
  {
    id: "the-loop",
    chapter: "bend",
    name: "05 · The Loop",
    flavor:
      "The boundary at the edge of W was a lie we told for your own good. " +
      "W does not end. It returns. Drive into it until you surprise yourself.",
    concept:
      "W is a circle, not a line. Keep going and you arrive from the other " +
      "side: a topology with no edges and no dead ends.",
    unlocks: "W becomes a ring",
    objective: "Drive through the W seam",
    minutes: 3,
    mechanics: {
      ...OFF,
      wSteering: true,
      portals: true,
      wrap: true,
      materialTier: 2,
    },
    goal: { type: "wrap", count: 1 },
  },
  {
    id: "the-garden",
    chapter: "make",
    name: "06 · The Garden",
    flavor:
      "You know the shape of this place now. Shapes are for making. " +
      "Press B, then click — leave something beautiful behind.",
    concept:
      "A world is a seed plus your edits. Only the edits are stored, so a " +
      "whole garden fits in a few hundred bytes and can be shared.",
    unlocks: "Build mode (B) and materials",
    objective: "Place blocks",
    minutes: 3,
    mechanics: {
      wSteering: true,
      portals: true,
      wrap: true,
      build: true,
      materialTier: 3,
    },
    goal: { type: "build", count: 5 },
  },
  {
    id: "free-play",
    chapter: "make",
    name: "∞ · Free Play",
    flavor: "The garden is yours. Everything you build persists in this seed.",
    concept: "Everything is unlocked. Build, explore and share your seed.",
    unlocks: "All materials",
    objective: "Play",
    minutes: 10,
    mechanics: {
      wSteering: true,
      portals: true,
      wrap: true,
      build: true,
      materialTier: 4,
    },
    goal: null,
  },
];

export function levelById(id: string | null | undefined): LevelDef | null {
  return LEVELS.find((l) => l.id === id) ?? null;
}

export function levelsInChapter(chapter: ChapterId): LevelDef[] {
  return LEVELS.filter((l) => l.chapter === chapter);
}

/** The level after `id`, or null at the end. */
export function nextLevel(id: string): LevelDef | null {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i < LEVELS.length - 1 ? LEVELS[i + 1] : null;
}

/** First level not yet completed, or the last one when all are done. */
export function recommendedLevel(completed: readonly string[]): LevelDef {
  return (
    LEVELS.find((l) => !completed.includes(l.id)) ?? LEVELS[LEVELS.length - 1]
  );
}

// ========== PROGRESSION MANAGER ==========

export interface GameEventContext {
  /** Collect events: the ring's own |W|. */
  absW?: number;
  /** Collect events: the ring's tier. */
  tier?: RingTier;
}

export interface EventResult {
  /** True exactly once per level run, when the goal is met. */
  completed: boolean;
  level: LevelDef;
  next: LevelDef | null;
}

export class ProgressionManager {
  private levelIndex = 0;
  private progress = 0;

  constructor(levelId: string = LEVELS[0].id) {
    this.setLevel(levelId);
  }

  get level(): LevelDef {
    return LEVELS[this.levelIndex];
  }

  get mechanics(): Mechanics {
    return this.level.mechanics;
  }

  get count(): number {
    return this.progress;
  }

  /** Objective line with live progress, e.g. "Collect rings — 2/3". */
  get objectiveText(): string {
    const goal = this.level.goal;
    if (!goal) return this.level.objective;
    return `${this.level.objective} — ${Math.min(this.progress, goal.count)}/${goal.count}`;
  }

  /** Switch level and reset its progress. Returns false for unknown ids. */
  setLevel(levelId: string): boolean {
    const i = LEVELS.findIndex((l) => l.id === levelId);
    if (i < 0) return false;
    this.levelIndex = i;
    this.progress = 0;
    return true;
  }

  /**
   * Feed a gameplay event. Events that don't match the current goal are
   * ignored. `completed` is true once, on the event that meets the goal.
   */
  onEvent(type: GoalType, ctx: GameEventContext = {}): EventResult {
    const level = this.level;
    const next = nextLevel(level.id);
    const goal = level.goal;
    const miss = { completed: false, level, next };
    if (!goal || goal.type !== type) return miss;
    if (this.progress >= goal.count) return miss;
    if (
      goal.minAbsW !== undefined &&
      (ctx.absW === undefined || ctx.absW < goal.minAbsW)
    ) {
      return miss;
    }
    if (goal.tiers && (!ctx.tier || !goal.tiers.includes(ctx.tier))) {
      return miss;
    }

    this.progress += 1;
    return { completed: this.progress >= goal.count, level, next };
  }
}
