// Guidance: "where do I go?" for the active goal.
//
// The old game never told the player where objectives were, and with a
// fourth axis that is fatal: the thing you need can be invisible because
// you are on the wrong W. Guidance reduces any goal to a nearest target and
// then to what the HUD needs: an arrow, a distance and a W hint.

import { ringWDelta, ringWDistance } from "./Topology4D";
import type { Goal } from "./Progression4D";
import type { RingTier } from "./WorldSeed";

export type GuideKind = "ring" | "portal" | "seam";

export interface GuideTarget {
  id: string;
  label: string;
  kind: GuideKind;
  /** Seam targets have no place in XZ, only a W. */
  hasXZ: boolean;
  x: number;
  z: number;
  w: number;
}

export interface GuideInfo {
  id: string;
  label: string;
  kind: GuideKind;
  hasXZ: boolean;
  /** Horizontal distance, 0 for seam targets. */
  distance: number;
  /** Screen rotation in degrees, clockwise from "ahead of the camera". */
  arrowDeg: number | null;
  /** Signed ring distance from the player's W to the target's W. */
  wDelta: number;
  /** Q slides toward +W, E toward -W. Null when W already matches. */
  wKey: "Q" | "E" | null;
  /** True when the target's W is close enough to touch it. */
  wOk: boolean;
  hint: string;
}

/** How close in W counts as "in your slice". Rings collect at 2.5. */
export const GUIDE_W_TOLERANCE = 1.5;
/** One unit of W costs about this much driving, for choosing a target. */
const W_WEIGHT = 2.5;

export interface RingLike {
  x: number;
  z: number;
  w: number;
  tier: RingTier;
  collected: boolean;
}

export interface PortalLike {
  id: string;
  x: number;
  z: number;
  w: number;
}

export function ringTargets(
  rings: readonly RingLike[],
  goal: Pick<Goal, "minAbsW" | "tiers">,
): GuideTarget[] {
  const out: GuideTarget[] = [];
  rings.forEach((r, i) => {
    if (r.collected) return;
    if (goal.minAbsW !== undefined && Math.abs(r.w) < goal.minAbsW) return;
    if (goal.tiers && !goal.tiers.includes(r.tier)) return;
    out.push({
      id: `ring-${i}`,
      label: r.tier === "vault" ? "Vault ring" : "Ring",
      kind: "ring",
      hasXZ: true,
      x: r.x,
      z: r.z,
      w: r.w,
    });
  });
  return out;
}

export function portalTargets(portals: readonly PortalLike[]): GuideTarget[] {
  return portals.map((p) => ({
    id: `portal-${p.id}`,
    label: "Portal",
    kind: "portal" as const,
    hasXZ: true,
    x: p.x,
    z: p.z,
    w: p.w,
  }));
}

export function seamTarget(period: number): GuideTarget {
  return {
    id: "seam",
    label: "W seam",
    kind: "seam",
    hasXZ: false,
    x: 0,
    z: 0,
    w: period / 2,
  };
}

/** Targets for the active goal. Build and free-play have none. */
export function targetsForGoal(
  goal: Goal | null,
  world: {
    rings: readonly RingLike[];
    portals: readonly PortalLike[];
    period: number;
  },
): GuideTarget[] {
  if (!goal) return [];
  switch (goal.type) {
    case "collect":
      return ringTargets(world.rings, goal);
    case "portal":
      return portalTargets(world.portals);
    case "wrap":
      return [seamTarget(world.period)];
    default:
      return [];
  }
}

/** Nearest target by driving distance plus a weighted cost for W. */
export function nearestTarget(
  targets: readonly GuideTarget[],
  px: number,
  pz: number,
  pw: number,
  period: number,
): GuideTarget | null {
  let best: GuideTarget | null = null;
  let bestCost = Infinity;
  for (const t of targets) {
    const d = t.hasXZ ? Math.hypot(t.x - px, t.z - pz) : 0;
    const cost = d + W_WEIGHT * ringWDistance(pw, t.w, period);
    if (cost < bestCost) {
      bestCost = cost;
      best = t;
    }
  }
  return best;
}

function wrapPi(a: number): number {
  const twoPi = Math.PI * 2;
  return a - twoPi * Math.floor((a + Math.PI) / twoPi);
}

/**
 * Everything the HUD needs about one target. `camYaw` is the camera's view
 * heading (forward = sin, cos) so the arrow matches what is on screen.
 */
export function describeGuide(
  t: GuideTarget,
  px: number,
  pz: number,
  pw: number,
  camYaw: number,
  period: number,
  wSteeringOn = true,
): GuideInfo {
  const dx = t.x - px;
  const dz = t.z - pz;
  const distance = t.hasXZ ? Math.hypot(dx, dz) : 0;
  const arrowDeg = t.hasXZ
    ? (wrapPi(camYaw - Math.atan2(dx, dz)) * 180) / Math.PI
    : null;

  const wDelta = ringWDelta(pw, t.w, period);
  const wOk = Math.abs(wDelta) <= GUIDE_W_TOLERANCE;
  const wKey = wOk ? null : wDelta > 0 ? "Q" : "E";

  let hint: string;
  if (!wOk && wSteeringOn) {
    const sign = wDelta > 0 ? "+" : "−";
    hint = `Slide W ${sign}${Math.abs(wDelta).toFixed(0)}: hold ${wKey} while driving`;
  } else if (t.hasXZ) {
    hint = distance < 12 ? "Almost there" : "In your slice: drive to it";
  } else {
    hint = "Keep sliding along W";
  }

  return {
    id: t.id,
    label: t.label,
    kind: t.kind,
    hasXZ: t.hasXZ,
    distance,
    arrowDeg,
    wDelta,
    wKey,
    wOk,
    hint,
  };
}
