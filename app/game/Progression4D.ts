// Progression: teach the topology one mechanic at a time.
//
// Each level unlocks exactly one new way the world bends. The player wraps
// their head around a mechanic by using it on a goal that is impossible
// without it — then it becomes a toy forever after.

// ========== TYPES ==========

export type GoalType = "collect" | "portal" | "wrap" | "build";

export interface Goal {
  type: GoalType;
  count: number;
  /** For collect goals: only count rings grabbed at |playerW| >= this. */
  minAbsW?: number;
}

export interface Mechanics {
  wSteering: boolean;
  portals: boolean;
  wrap: boolean;
  build: boolean;
  /** Highest material tier available in build mode. */
  materialTier: number;
}

export interface LevelDef {
  id: string;
  name: string;
  /** Shown once when the level starts — the teaching moment. */
  flavor: string;
  /** Persistent one-line objective, progress appended at runtime. */
  objective: string;
  mechanics: Mechanics;
  goal: Goal | null;
}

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
    name: "01 · Wake Up",
    flavor:
      "Systems check. Wheels: online. Fourth dimension: offline. " +
      "Collect 3 rings. The rings are the glowing ones. They are all glowing.",
    objective: "Collect rings",
    mechanics: OFF,
    goal: { type: "collect", count: 3 },
  },
  {
    id: "fourth-direction",
    name: "02 · The Fourth Direction",
    flavor:
      "You may have noticed objects fading in and out of existence. That is " +
      "not a malfunction. Q/E steers toward where they are hiding.",
    objective: "Collect rings deep in W",
    mechanics: { ...OFF, wSteering: true },
    goal: { type: "collect", count: 2, minAbsW: 4 },
  },
  {
    id: "shortcuts",
    name: "03 · Shortcuts",
    flavor:
      "You could drive there. Or you could already be there. " +
      "The hoops are doors. Take one.",
    objective: "Travel through a portal",
    mechanics: { ...OFF, wSteering: true, portals: true, materialTier: 1 },
    goal: { type: "portal", count: 1 },
  },
  {
    id: "the-loop",
    name: "04 · The Loop",
    flavor:
      "The boundary at the edge of W was a lie we told for your own good. " +
      "W does not end. It returns. Drive into it until you surprise yourself.",
    objective: "Drive through the W seam",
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
    name: "05 · The Garden",
    flavor:
      "You know the shape of this place now. Shapes are for making. " +
      "Press B, then click — leave something beautiful behind.",
    objective: "Place blocks",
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
    name: "∞ · Free Play",
    flavor: "The garden is yours. Everything you build persists in this seed.",
    objective: "Play",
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

// ========== PROGRESSION MANAGER ==========

export interface LevelUpResult {
  leveledUp: boolean;
  newLevel?: LevelDef;
}

export class ProgressionManager {
  private levelIndex: number;
  private progress = 0;

  constructor(startLevel = 0) {
    this.levelIndex = Math.max(0, Math.min(startLevel, LEVELS.length - 1));
  }

  get level(): LevelDef {
    return LEVELS[this.levelIndex];
  }

  get levelNumber(): number {
    return this.levelIndex + 1;
  }

  get mechanics(): Mechanics {
    return this.level.mechanics;
  }

  get isComplete(): boolean {
    return this.levelIndex >= LEVELS.length - 1;
  }

  /** Objective line with live progress, e.g. "Collect rings — 2/3". */
  get objectiveText(): string {
    const goal = this.level.goal;
    if (!goal) return this.level.objective;
    return `${this.level.objective} — ${Math.min(this.progress, goal.count)}/${goal.count}`;
  }

  /**
   * Feed a gameplay event. Returns leveledUp=true exactly once per level.
   * Events that don't match the current goal are ignored (never wasted).
   */
  onEvent(type: GoalType, context: { absW?: number } = {}): LevelUpResult {
    const goal = this.level.goal;
    if (!goal || goal.type !== type) return { leveledUp: false };
    if (
      goal.minAbsW !== undefined &&
      (context.absW === undefined || context.absW < goal.minAbsW)
    ) {
      return { leveledUp: false };
    }

    this.progress += 1;
    if (this.progress < goal.count) return { leveledUp: false };

    if (this.isComplete) return { leveledUp: false };
    this.levelIndex += 1;
    this.progress = 0;
    return { leveledUp: true, newLevel: this.level };
  }

  // ---- persistence ----

  private static progressKey(seed: string): string {
    return `kaivos-progress:${seed}`;
  }

  save(seed: string): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        ProgressionManager.progressKey(seed),
        String(this.levelIndex),
      );
    } catch {
      // Storage unavailable; progression just resets next session.
    }
  }

  static load(seed: string): ProgressionManager {
    if (typeof window === "undefined") return new ProgressionManager(0);
    const raw = window.localStorage.getItem(
      ProgressionManager.progressKey(seed),
    );
    const idx = raw === null ? 0 : Number.parseInt(raw, 10);
    return new ProgressionManager(Number.isFinite(idx) ? idx : 0);
  }
}
