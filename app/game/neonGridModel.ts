export type NeonGridTarget = "factory" | "cafe" | "market";
export type NeonGridPhase = "inspect" | "cafe" | "market" | "complete";

export interface NeonGridPoint {
  x: number;
  z: number;
}

export interface NeonGridSnapshot {
  phase: NeonGridPhase;
  target: NeonGridTarget | null;
  objective: string;
  detail: string;
  power: number;
  reward: number;
  completed: boolean;
}

export interface NeonGridHudSnapshot extends NeonGridSnapshot {
  near: NeonGridTarget | null;
  distance: number | null;
}

export interface NeonGridEvent {
  type: "started" | "powered" | "complete" | "info";
  title: string;
  detail: string;
  reward?: number;
  respect?: number;
}

export const NEON_GRID_POSITIONS = {
  factory: { x: 0, z: 0 },
  console: { x: 0, z: 11 },
  cafe: { x: -22, z: -20 },
  market: { x: 0, z: -30 },
} as const;

export const NEON_GRID_TARGET_LABELS: Record<NeonGridTarget, string> = {
  factory: "TRANSFORMER CONSOLE",
  cafe: "CAFÉ NEON",
  market: "MARKT LICHT",
};

const TARGET_OFFSETS: Record<NeonGridTarget, NeonGridPoint> = {
  factory: NEON_GRID_POSITIONS.console,
  cafe: NEON_GRID_POSITIONS.cafe,
  market: NEON_GRID_POSITIONS.market,
};

const TARGET_RADIUS = 6;
const COMPLETE_REWARD = 250;
const COMPLETE_RESPECT = 10;

const PHASE_CONTENT: Record<
  NeonGridPhase,
  Pick<NeonGridSnapshot, "target" | "objective" | "detail" | "power">
> = {
  inspect: {
    target: "factory",
    objective: "Inspect the transformer console",
    detail: "Follow the cyan beacon north of spawn · E at the console",
    power: 0,
  },
  cafe: {
    target: "cafe",
    objective: "Carry power to Café Neon",
    detail: "Follow the left cable to the cyan kiosk · E to connect",
    power: 0.34,
  },
  market: {
    target: "market",
    objective: "Carry power to Markt Licht",
    detail: "Follow the rear cable to the amber kiosk · E to connect",
    power: 0.67,
  },
  complete: {
    target: null,
    objective: "Neon grid restored",
    detail: "Both shops are online · +$250 · +10 respect",
    power: 1,
  },
};

function distance2D(a: NeonGridPoint, b: NeonGridPoint) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export class NeonGridMission {
  private phase: NeonGridPhase = "inspect";
  private readonly origin: NeonGridPoint;

  constructor(origin: NeonGridPoint = { x: 0, z: 0 }) {
    this.origin = { ...origin };
  }

  getTargetPosition(target: NeonGridTarget): NeonGridPoint {
    const offset = TARGET_OFFSETS[target];
    return {
      x: this.origin.x + offset.x,
      z: this.origin.z + offset.z,
    };
  }

  nearTarget(position: NeonGridPoint): NeonGridTarget | null {
    let nearest: NeonGridTarget | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const target of Object.keys(TARGET_OFFSETS) as NeonGridTarget[]) {
      const distance = distance2D(position, this.getTargetPosition(target));
      if (distance <= TARGET_RADIUS && distance < nearestDistance) {
        nearest = target;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  distanceToTarget(position: NeonGridPoint): number | null {
    const target = PHASE_CONTENT[this.phase].target;
    return target ? distance2D(position, this.getTargetPosition(target)) : null;
  }

  getSnapshot(): NeonGridSnapshot {
    const content = PHASE_CONTENT[this.phase];
    return {
      phase: this.phase,
      ...content,
      reward: this.phase === "complete" ? COMPLETE_REWARD : 0,
      completed: this.phase === "complete",
    };
  }

  interact(position: NeonGridPoint): NeonGridEvent | null {
    const near = this.nearTarget(position);
    if (!near) return null;

    const expected = PHASE_CONTENT[this.phase].target;
    if (near !== expected) {
      return {
        type: "info",
        title: "GRID // CONNECTION PENDING",
        detail: expected
          ? `Next connection: ${NEON_GRID_TARGET_LABELS[expected]}`
          : "The grid is stable. Explore the neon block.",
      };
    }

    if (this.phase === "inspect") {
      this.phase = "cafe";
      return {
        type: "started",
        title: "TRANSFORMER ONLINE",
        detail: "Café Neon is next · follow the left cyan cable",
      };
    }

    if (this.phase === "cafe") {
      this.phase = "market";
      return {
        type: "powered",
        title: "CAFÉ NEON ONLINE",
        detail: "Markt Licht is next · follow the rear amber cable",
      };
    }

    if (this.phase === "market") {
      this.phase = "complete";
      return {
        type: "complete",
        title: "NEON GRID RESTORED",
        detail: "Both shops online · +$250 · +10 respect",
        reward: COMPLETE_REWARD,
        respect: COMPLETE_RESPECT,
      };
    }

    return {
      type: "info",
      title: "GRID // STABLE",
      detail: "Both shops are already online.",
    };
  }

  reset() {
    this.phase = "inspect";
  }
}

export function createInitialNeonGridHudSnapshot(): NeonGridHudSnapshot {
  return {
    ...new NeonGridMission().getSnapshot(),
    near: null,
    distance: null,
  };
}
