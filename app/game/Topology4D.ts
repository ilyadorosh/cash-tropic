// Topology for the 4D world: W lives on a ring (S^1), not a line.
//
// A linear W is a corridor. A ring W is a place: drive far enough into the
// fourth dimension and you come back from the other side. All slicing,
// visibility and collision math must use ring distance or objects pop at
// the seam.

import { getHypershapeSlice, SliceResult, Vec4 } from "./HyperMath";

// ========== RING MATH ==========

/**
 * Wrap a W coordinate onto the ring, into (-period/2, period/2].
 * With period 32: w=16 and w=-16 are the same place (the seam).
 */
export function wrapW(w: number, period: number): number {
  const half = period / 2;
  let wrapped = ((((w + half) % period) + period) % period) - half;
  // Prefer +half over -half so the seam has one canonical representation.
  if (wrapped === -half) wrapped = half;
  return wrapped;
}

/**
 * Shortest signed distance from `from` to `to` along the ring.
 * Positive means `to` is ahead in +W. Magnitude <= period/2.
 */
export function ringWDelta(from: number, to: number, period: number): number {
  return wrapW(to - from, period);
}

/** Shortest unsigned distance between two W coordinates on the ring. */
export function ringWDistance(a: number, b: number, period: number): number {
  return Math.abs(ringWDelta(a, b, period));
}

/**
 * Slice a hypershape on the ring. Drop-in replacement for
 * getHypershapeSlice that sees across the seam: an object at w=15 with
 * extent 4 is still visible to a player at w=-14 (distance 3 on a
 * period-32 ring).
 */
export function getRingSlice(
  objectW: number,
  objectWExtent: number,
  sliceW: number,
  period: number,
): SliceResult {
  // Remap the player W into the object's neighborhood so the linear
  // slice math works unchanged.
  const relW = ringWDelta(objectW, sliceW, period);
  return getHypershapeSlice(0, objectWExtent, relW);
}

/** True if `w` is within `margin` of the seam (either representation). */
export function nearSeam(w: number, period: number, margin = 2): boolean {
  return ringWDistance(w, period / 2, period) <= margin;
}

// ========== PORTALS ==========

export interface PortalEndpoint {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** Max ring distance in W at which a portal still catches the car. */
export const PORTAL_W_TOLERANCE = 4;

export interface PortalInstance {
  id: string;
  from: PortalEndpoint;
  to: PortalEndpoint;
  radius: number;
  active: boolean;
  wTolerance?: number;
}

/**
 * Portals connect arbitrary points in 4D. They are the second topology
 * lesson after the ring: space is a graph, not a grid.
 */
export class PortalSystem {
  portals: PortalInstance[] = [];
  private cooldownUntil = 0;

  addPortal(p: PortalInstance): void {
    this.portals.push(p);
  }

  setActive(active: boolean): void {
    for (const p of this.portals) p.active = active;
  }

  /**
   * Returns the portal the position teleports through, or null.
   * Ring distance is used for the W check so portals near the seam work.
   * A short cooldown after each teleport prevents portal ping-pong.
   */
  tryTeleport(pos: Vec4, period: number, now: number): PortalInstance | null {
    if (now < this.cooldownUntil) return null;
    for (const p of this.portals) {
      if (!p.active) continue;
      const dx = pos.x - p.from.x;
      const dy = pos.y - p.from.y;
      const dz = pos.z - p.from.z;
      const dist3 = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const wDist = ringWDistance(pos.w, p.from.w, period);
      if (dist3 <= p.radius && wDist <= (p.wTolerance ?? PORTAL_W_TOLERANCE)) {
        this.cooldownUntil = now + 1.2;
        return p;
      }
    }
    return null;
  }
}
