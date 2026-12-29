export type PlayLoopStage = "blackhole" | "automata" | "music" | "notes";

export interface PlayLoopProgress {
  bestScore: number;
  wave: number;
  musicPlayed: boolean;
  notesHeard: number;
  visited: Record<PlayLoopStage, boolean>;
}

export const PLAY_LOOP_STORAGE_KEY = "cash-tropic:play-loop-v1";

export const PLAY_LOOP_STAGES: Array<{
  id: PlayLoopStage;
  label: string;
  description: string;
}> = [
  {
    id: "blackhole",
    label: "BLACK HOLE",
    description:
      "Drag back, release, and feed the hole. Recoil moves your pod.",
  },
  {
    id: "automata",
    label: "AUTOMATA",
    description:
      "Perturb a living neural cellular automaton and watch it recover.",
  },
  {
    id: "music",
    label: "LOVE ORGAN",
    description: "Play chords, read the notes, and make a little progression.",
  },
  {
    id: "notes",
    label: "KIND NOTES",
    description: "Read a local note or ask the city model for a new one.",
  },
];

const STAGE_IDS = PLAY_LOOP_STAGES.map((stage) => stage.id);

export function createInitialPlayLoopProgress(): PlayLoopProgress {
  return {
    bestScore: 0,
    wave: 0,
    musicPlayed: false,
    notesHeard: 0,
    visited: {
      blackhole: false,
      automata: false,
      music: false,
      notes: false,
    },
  };
}

function nonNegativeInteger(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : fallback;
}

export function parsePlayLoopProgress(value: string | null): PlayLoopProgress {
  const initial = createInitialPlayLoopProgress();
  if (!value) return initial;
  try {
    const parsed = JSON.parse(value) as Partial<PlayLoopProgress>;
    const visited = (parsed.visited ?? {}) as Partial<
      Record<PlayLoopStage, boolean>
    >;
    return {
      bestScore: nonNegativeInteger(parsed.bestScore),
      wave: nonNegativeInteger(parsed.wave),
      musicPlayed: parsed.musicPlayed === true,
      notesHeard: nonNegativeInteger(parsed.notesHeard),
      visited: Object.fromEntries(
        STAGE_IDS.map((id) => [id, visited[id] === true]),
      ) as Record<PlayLoopStage, boolean>,
    };
  } catch {
    return initial;
  }
}

export function readPlayLoopProgress(): PlayLoopProgress {
  if (typeof window === "undefined") return createInitialPlayLoopProgress();
  try {
    return parsePlayLoopProgress(
      window.localStorage.getItem(PLAY_LOOP_STORAGE_KEY),
    );
  } catch {
    return createInitialPlayLoopProgress();
  }
}

export function markPlayLoopStage(
  progress: PlayLoopProgress,
  stage: PlayLoopStage,
): PlayLoopProgress {
  if (progress.visited[stage]) return progress;
  return {
    ...progress,
    visited: { ...progress.visited, [stage]: true },
  };
}

export function recordBlackHoleRun(
  progress: PlayLoopProgress,
  score: number,
  wave: number,
): PlayLoopProgress {
  return {
    ...markPlayLoopStage(progress, "blackhole"),
    bestScore: Math.max(progress.bestScore, nonNegativeInteger(score)),
    wave: Math.max(progress.wave, nonNegativeInteger(wave)),
  };
}

export function recordMusicChord(progress: PlayLoopProgress): PlayLoopProgress {
  return {
    ...markPlayLoopStage(progress, "music"),
    musicPlayed: true,
  };
}

export function recordKindNote(progress: PlayLoopProgress): PlayLoopProgress {
  return {
    ...markPlayLoopStage(progress, "notes"),
    notesHeard: progress.notesHeard + 1,
  };
}
