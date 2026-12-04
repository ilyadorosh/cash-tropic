// Collision for Kaivos: a circle (the car) against axis-aligned boxes whose
// footprint breathes with the player's W slice.
//
// Design rules that fix "constant collisions":
//  - The collision box IS the visible box (same slice scale, no hidden margin).
//  - A hit pushes the car out along the contact normal and the caller only
//    bleeds the head-on part of the speed, so walls are slid along, not
//    stuck to.
//  - A solid stops being solid exactly when it turns ghostly on screen.

import { getRingSlice } from "./Topology4D";

/** Slice scale at or below which a solid becomes a passable ghost. */
export const SOLID_MIN_SCALE = 0.3;
export const CAR_RADIUS = 1.4;
export const CAR_HEIGHT = 2.5;
/**
 * How far a surface may be above the car's feet and still be driven onto
 * instead of hit. Walls and floors share it so the car never stands on
 * something it just bounced off.
 */
export const STEP_UP = 1.2;

export interface RampInfo {
  /** Direction the ramp rises toward: 0:+X 1:-X 2:+Z 3:-Z. */
  dir: 0 | 1 | 2 | 3;
  rise: number;
}

export interface Solid {
  x: number;
  z: number;
  /** Half extents at full (scale 1) slice. */
  hw: number;
  hd: number;
  y0: number;
  /** Top of a flat solid, or of the high end of a ramp. */
  y1: number;
  w: number;
  wExtent: number;
  ramp?: RampInfo;
}

/** Visual and collision XZ scale for a given slice scale. */
export function footprintScale(sliceScale: number): number {
  return 0.3 + 0.7 * sliceScale;
}

/** Height of a ramp's surface above (px, pz), for a slice footprint scale f. */
export function rampHeightAt(
  s: Solid,
  px: number,
  pz: number,
  f: number,
): number {
  const ramp = s.ramp;
  if (!ramp) return s.y1;
  const alongX = ramp.dir < 2;
  const half = (alongX ? s.hw : s.hd) * f;
  const coord = alongX ? px - s.x : pz - s.z;
  let t = half > 0 ? (coord + half) / (2 * half) : 0;
  t = Math.min(1, Math.max(0, t));
  if (ramp.dir === 1 || ramp.dir === 3) t = 1 - t;
  return s.y0 + t * ramp.rise;
}

/** Top surface height of a solid above (px, pz). */
export function solidTopAt(
  s: Solid,
  px: number,
  pz: number,
  f: number,
): number {
  return s.ramp ? rampHeightAt(s, px, pz, f) : s.y1;
}

export function isSolidAt(
  solid: Pick<Solid, "w" | "wExtent">,
  playerW: number,
  period: number,
): boolean {
  const slice = getRingSlice(solid.w, solid.wExtent, playerW, period);
  return slice.visible && slice.scale > SOLID_MIN_SCALE;
}

export interface Push {
  nx: number;
  nz: number;
  depth: number;
}

/** Push-out of a circle from an axis-aligned box, or null if apart. */
export function circleBoxPush(
  px: number,
  pz: number,
  r: number,
  cx: number,
  cz: number,
  hw: number,
  hd: number,
): Push | null {
  const qx = Math.max(cx - hw, Math.min(px, cx + hw));
  const qz = Math.max(cz - hd, Math.min(pz, cz + hd));
  const dx = px - qx;
  const dz = pz - qz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;

  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, nz: dz / d, depth: r - d };
  }

  // Center is inside the box: leave through the nearest face.
  const left = px - (cx - hw);
  const right = cx + hw - px;
  const back = pz - (cz - hd);
  const front = cz + hd - pz;
  const m = Math.min(left, right, back, front);
  if (m === left) return { nx: -1, nz: 0, depth: left + r };
  if (m === right) return { nx: 1, nz: 0, depth: right + r };
  if (m === back) return { nx: 0, nz: -1, depth: back + r };
  return { nx: 0, nz: 1, depth: front + r };
}

export interface WallResult {
  x: number;
  z: number;
  /** Average contact normal (unit) when hit, else 0,0. */
  nx: number;
  nz: number;
  hit: boolean;
}

export function resolveWalls(
  x: number,
  z: number,
  feetY: number,
  w: number,
  solids: readonly Solid[],
  period: number,
  radius = CAR_RADIUS,
  height = CAR_HEIGHT,
): WallResult {
  let hit = false;
  let nx = 0;
  let nz = 0;

  // Two or three passes settle corners between neighbouring boxes.
  for (let pass = 0; pass < 3; pass++) {
    let any = false;
    for (const s of solids) {
      if (feetY + height <= s.y0) continue;
      const slice = getRingSlice(s.w, s.wExtent, w, period);
      if (!slice.visible || slice.scale <= SOLID_MIN_SCALE) continue;
      const f = footprintScale(slice.scale);
      const hw = s.hw * f;
      const hd = s.hd * f;
      // A ramp is a wall from the sides and back but not along its slope:
      // judge it by its height at the point nearest the car.
      const top = s.ramp
        ? rampHeightAt(
            s,
            Math.max(s.x - hw, Math.min(x, s.x + hw)),
            Math.max(s.z - hd, Math.min(z, s.z + hd)),
            f,
          )
        : s.y1;
      if (feetY >= top - STEP_UP) continue;
      const p = circleBoxPush(x, z, radius, s.x, s.z, hw, hd);
      if (!p) continue;
      x += p.nx * p.depth;
      z += p.nz * p.depth;
      nx += p.nx;
      nz += p.nz;
      any = true;
      hit = true;
    }
    if (!any) break;
  }

  const len = Math.hypot(nx, nz);
  if (len > 1e-6) {
    nx /= len;
    nz /= len;
  } else {
    nx = 0;
    nz = 0;
  }
  return { x, z, nx, nz, hit };
}

/**
 * Speed lost on contact. Only the part of the motion pointing into the wall
 * is bled: grazing a wall barely slows you, ramming it stops you.
 */
export function speedAfterContact(
  speed: number,
  headingX: number,
  headingZ: number,
  nx: number,
  nz: number,
): number {
  const into = -(headingX * nx + headingZ * nz) * Math.sign(speed || 1);
  if (into <= 0) return speed;
  return speed * (1 - 0.22 * Math.min(1, into));
}

/** True if the XZ point lies inside any box (full footprint, any W). */
export function insideAnyFootprint(
  x: number,
  z: number,
  boxes: ReadonlyArray<{ x: number; z: number; hw: number; hd: number }>,
  margin = 0,
): boolean {
  for (const b of boxes) {
    if (
      Math.abs(x - b.x) < b.hw + margin &&
      Math.abs(z - b.z) < b.hd + margin
    ) {
      return true;
    }
  }
  return false;
}
