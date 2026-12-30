import { astar } from "../lib/astar";

/**
 * The room and everything that happens in it, without any drawing.
 *
 * The floor is a hexagon with a pillar in the middle, but the angle around the
 * pillar does not repeat after one turn. With `worlds` = 2 it takes two full
 * turns to come home (a branched double cover, like the square root's Riemann
 * surface). So a position is x, z and `phi`, the angle walked around the
 * pillar, which runs from 0 to 2π × worlds.
 */
export const HEX = 1.25;
export const RINGS = 6;
/** Distance from the pillar to the middle of each wall. */
export const WALL = HEX * 1.5 * RINGS + HEX * 0.8;
export const PILLAR = 1.35;
export const BLOCK = 0.95;
const TURN = Math.PI * 2;
const BODY = 0.38;

export interface Spot {
  x: number;
  z: number;
  phi: number;
}
export interface Light extends Spot {
  taken: boolean;
}
export type Mood = "asleep" | "hunt" | "search";
export interface Input {
  /** Forward and sideways, each from -1 to 1. */
  ahead: number;
  side: number;
  quiet: boolean;
}
export type SimEvent =
  | { type: "say"; text: string }
  | { type: "light" | "open" | "caught" | "out" | "step" | "seen" };

/** The nearest copy of angle `a`, for a period of `p`. */
export const wrap = (a: number, p = TURN) => a - p * Math.floor(a / p + 0.5);
const mod = (a: number, p: number) => ((a % p) + p) % p;
const angle = (x: number, z: number) => Math.atan2(z, x);

export function randomFrom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The hexes of one turn of the floor, without the one under the pillar. */
export const TILES: { q: number; r: number; x: number; z: number }[] = [];
const index = new Map<string, number>();
for (let q = -RINGS; q <= RINGS; q++)
  for (let r = -RINGS; r <= RINGS; r++)
    if (Math.abs(q + r) <= RINGS && (q || r)) {
      index.set(`${q},${r}`, TILES.length);
      TILES.push({
        q,
        r,
        x: HEX * Math.sqrt(3) * (q + r / 2),
        z: HEX * 1.5 * r,
      });
    }
const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];

export class Sim {
  readonly period: number;
  readonly door: Spot;
  readonly blocks: Spot[] = [];
  readonly lights: Light[] = [];
  player: Spot;
  yaw = 0;
  hunter: Spot;
  mood: Mood = "asleep";
  open = false;
  over: "caught" | "out" | null = null;
  time = 0;
  /** Steps along the floor between the hunter and the player. */
  gap = Infinity;
  events: SimEvent[] = [];

  private blocked = new Set<number>();
  private path: number[] = [];
  private goal = -1;
  private think = 0;
  private unseen = 0;
  private quietFor = 0;
  private spin = 0;
  private stride = 0;
  private noise = 0;
  private rnd: () => number;

  constructor(
    readonly worlds: number,
    seed = 1,
  ) {
    this.period = TURN * worlds;
    this.door = { x: 0, z: WALL, phi: Math.PI / 2 };
    this.player = { x: 0, z: WALL - 2.4, phi: Math.PI / 2 };
    this.hunter = { x: 0, z: 0, phi: 0 };
    // A layout is only used when every free tile can be reached.
    for (let s = seed; ; s++) {
      this.rnd = randomFrom(s * 977 + worlds);
      if (this.lay()) break;
    }
  }

  get left() {
    return this.lights.filter((l) => !l.taken).length;
  }

  // ── the space ────────────────────────────────────────────────────────────

  /** Signed angle from a to b, the short way through all the worlds. */
  sweep(a: Spot, b: Spot) {
    return wrap(b.phi - a.phi, this.period);
  }

  /** Straight-line distance, or Infinity when the pillar's twist is between. */
  reach(a: Spot, b: Spot) {
    return Math.abs(this.sweep(a, b)) < Math.PI
      ? Math.hypot(a.x - b.x, a.z - b.z)
      : Infinity;
  }

  private node(tile: number, near: number) {
    const { x, z } = TILES[tile];
    const phi = near + wrap(angle(x, z) - near);
    const world = Math.floor(mod(phi + 1e-6, this.period) / TURN);
    return tile + world * TILES.length;
  }

  spot(node: number): Spot {
    const { x, z } = TILES[node % TILES.length];
    const world = Math.floor(node / TILES.length);
    return { x, z, phi: mod(angle(x, z) + 1e-9, TURN) + world * TURN };
  }

  neighbors(node: number): number[] {
    const { q, r } = TILES[node % TILES.length];
    const { phi } = this.spot(node);
    const out: number[] = [];
    for (const [dq, dr] of SIDES) {
      const t = index.get(`${q + dq},${r + dr}`);
      if (t === undefined) continue;
      const n = this.node(t, phi);
      if (!this.blocked.has(n)) out.push(n);
    }
    return out;
  }

  cell(p: Spot): number {
    let best = -1;
    let nearest = Infinity;
    TILES.forEach((t, i) => {
      const d = (t.x - p.x) ** 2 + (t.z - p.z) ** 2;
      if (d >= nearest) return;
      const n = this.node(i, p.phi);
      if (this.blocked.has(n)) return;
      nearest = d;
      best = n;
    });
    return best;
  }

  /**
   * Ignoring the twist can only make the distance shorter, so plain hexagon
   * distance is still a safe guess and the path is still the shortest.
   */
  route(from: number, to: number) {
    return astar(
      from,
      [to],
      (n) => this.neighbors(n),
      (a, b) => {
        const s = TILES[a % TILES.length];
        const t = TILES[b % TILES.length];
        const q = s.q - t.q;
        const r = s.r - t.r;
        return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
      },
    );
  }

  /** Whether light travels straight from a to b. */
  sees(a: Spot, b: Spot, margin = 0) {
    const far = this.reach(a, b);
    if (far === Infinity) return false;
    const steps = Math.ceil(far / 0.25);
    for (let i = 1; i < steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps;
      const z = a.z + ((b.z - a.z) * i) / steps;
      if (Math.hypot(x, z) < PILLAR + margin) return false;
      const p = { x, z, phi: a.phi + wrap(angle(x, z) - a.phi) };
      if (this.blocks.some((o) => this.reach(o, p) < BLOCK + margin))
        return false;
    }
    return true;
  }

  // ── building a room ──────────────────────────────────────────────────────

  private lay() {
    this.blocks.length = this.lights.length = 0;
    this.blocked.clear();
    const total = TILES.length * this.worlds;
    const start = this.cell(this.player);
    const den = this.cell({
      x: 0,
      z: this.worlds % 2 ? -5 : 5,
      phi: Math.PI / 2 + Math.PI * this.worlds,
    });
    this.hunter = this.spot(den);
    const clear = (n: number, p: Spot, d: number) =>
      this.reach(this.spot(n), p) > d;
    for (let i = 0; i < 9 * this.worlds; i++) {
      const n = Math.floor(this.rnd() * total);
      const s = this.spot(n);
      if (
        !this.blocked.has(n) &&
        Math.hypot(s.x, s.z) > 3.6 &&
        clear(n, this.player, 3.2) &&
        clear(n, this.hunter, 2.4)
      ) {
        this.blocked.add(n);
        this.blocks.push(s);
      }
    }
    const seen = new Set([start]);
    const queue = [start];
    for (const at of queue)
      for (const n of this.neighbors(at))
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
    if (seen.size + this.blocked.size !== total) return false;
    // One light in each world, away from the door, the pillar and the hunter.
    for (let w = 0; w < this.worlds; w++) {
      const options = queue.filter((n) => {
        const s = this.spot(n);
        const r = Math.hypot(s.x, s.z);
        return (
          Math.floor(n / TILES.length) === w &&
          r > 5 &&
          r < WALL - 1.4 &&
          clear(n, this.player, 7) &&
          clear(n, this.hunter, 5) &&
          this.lights.every((l) => clear(n, l, 8))
        );
      });
      if (!options.length) return false;
      const n = options[Math.floor(this.rnd() * options.length)];
      this.lights.push({ ...this.spot(n), taken: false });
    }
    return true;
  }

  // ── time ─────────────────────────────────────────────────────────────────

  private say(text: string) {
    if (this.quietFor > 0) return;
    this.quietFor = 3.2;
    this.events.push({ type: "say", text });
  }

  step(dt: number, input: Input) {
    if (this.over) return;
    this.time += dt;
    this.quietFor -= dt;
    this.walk(dt, input);
    this.collect();
    if (!this.over && this.mood !== "asleep") this.hunt(dt);
  }

  private move(p: Spot, x: number, z: number) {
    p.phi = mod(p.phi + wrap(angle(x, z) - angle(p.x, p.z)), this.period);
    p.x = x;
    p.z = z;
  }

  private walk(dt: number, { ahead, side, quiet }: Input) {
    const p = this.player;
    const push = Math.min(1, Math.hypot(ahead, side));
    const speed = quiet ? 2 : 4.3;
    if (push > 0.05) {
      const k = (speed * dt * push) / Math.hypot(ahead, side);
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      let x = p.x + (-sin * ahead + cos * side) * k;
      let z = p.z + (-cos * ahead - sin * side) * k;
      const out = (cx: number, cz: number, r: number) => {
        const d = Math.hypot(x - cx, z - cz) || 0.001;
        if (d < r) {
          x = cx + ((x - cx) / d) * r;
          z = cz + ((z - cz) / d) * r;
        }
      };
      out(0, 0, PILLAR + BODY);
      const here = { x, z, phi: p.phi + wrap(angle(x, z) - angle(p.x, p.z)) };
      this.blocks.forEach(
        (b) => this.reach(b, here) < 3 && out(b.x, b.z, BLOCK + BODY),
      );
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const over = x * Math.cos(a) + z * Math.sin(a) - (WALL - BODY - 0.1);
        if (over > 0) {
          x -= Math.cos(a) * over;
          z -= Math.sin(a) * over;
        }
      }
      this.stride += Math.hypot(x - p.x, z - p.z);
      this.move(p, x, z);
      if (this.stride > 1.9) {
        this.stride = 0;
        if (!quiet) this.events.push({ type: "step" });
      }
    }
    // How many tiles away footsteps can be heard.
    this.noise = push * speed > 2.2 ? 9 : push > 0.05 ? 3 : 1;
  }

  private collect() {
    for (const l of this.lights) {
      if (l.taken || this.reach(l, this.player) > 1.2) continue;
      l.taken = true;
      this.events.push({ type: "light" });
      if (this.mood === "asleep") {
        this.mood = "search";
        this.goal = this.cell(l);
        this.say("Who took my light?");
      }
      if (!this.left) {
        this.open = true;
        this.events.push({ type: "open" });
        this.quietFor = 0;
        this.say("The door. No. NO.");
      }
    }
    if (this.open && this.reach(this.door, this.player) < 1.4) {
      this.over = "out";
      this.events.push({ type: "out" });
    }
  }

  private hunt(dt: number) {
    const h = this.hunter;
    this.think -= dt;
    this.unseen += dt;
    const seen = this.sees(h, this.player);
    if (this.think <= 0) {
      this.think = 0.2;
      const from = this.cell(h);
      const to = this.cell(this.player);
      const direct = this.route(from, to);
      this.gap = direct ? direct.length - 1 : Infinity;
      if (seen || this.gap <= this.noise) {
        if (this.mood !== "hunt") {
          this.events.push({ type: "seen" });
          this.say(seen ? "There you are." : "I hear you.");
        }
        this.mood = "hunt";
        this.unseen = 0;
        this.goal = to;
      } else if (this.mood === "hunt" && this.unseen > 2.5) {
        this.mood = "search";
        this.say("Where did you go?");
      }
      if (this.mood === "search" && from === this.goal) {
        // It has lost you, so it goes where you will have to come.
        const bait = this.open
          ? this.door
          : this.lights.filter((l) => !l.taken)[
              Math.floor(this.rnd() * this.left)
            ];
        this.goal = this.cell(bait);
        if (from === this.goal) {
          const all = TILES.length * this.worlds;
          do this.goal = Math.floor(this.rnd() * all);
          while (this.blocked.has(this.goal));
        } else
          this.say(
            this.open ? "I know where the door is." : "You still need a light.",
          );
      }
      this.path = this.route(from, this.goal)?.slice(1) ?? [];
      this.boast(from);
    }
    const speed =
      this.mood === "hunt"
        ? Math.min(3.6, 2.7 + 0.25 * (this.lights.length - this.left))
        : 2.3;
    if (this.reach(h, this.player) < 3 && this.sees(h, this.player, 0.3))
      this.towards(this.player, speed * dt);
    else if (
      this.path.length &&
      this.towards(this.spot(this.path[0]), speed * dt)
    )
      this.path.shift();
    if (this.reach(h, this.player) < 0.95) {
      this.over = "caught";
      this.events.push({ type: "caught" });
    }
  }

  /** Says which way round it is coming, when it changes its mind. */
  private boast(from: number) {
    let phi = this.spot(from).phi;
    const start = phi;
    this.path.forEach(
      (n) => (phi += wrap(this.spot(n).phi - phi, this.period)),
    );
    const way = Math.abs(phi - start) > 2 ? Math.sign(phi - start) : 0;
    if (!way) return;
    if (this.mood === "hunt" && this.spin && way !== this.spin)
      this.say("Then I'll go the other way round.");
    this.spin = way;
  }

  private towards(to: Spot, by: number) {
    const h = this.hunter;
    const d = Math.hypot(to.x - h.x, to.z - h.z);
    if (d <= by) {
      this.move(h, to.x, to.z);
      return true;
    }
    this.move(h, h.x + ((to.x - h.x) / d) * by, h.z + ((to.z - h.z) / d) * by);
    return false;
  }
}
