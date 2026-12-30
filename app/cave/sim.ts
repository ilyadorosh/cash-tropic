/**
 * The cave's falling sand: the rules, the creatures and the caves, with nothing
 * about how it looks. Taken over from public/heaven/index.html, rule for rule.
 * One cell is one byte of material; y grows downwards.
 */

export const W = 320,
  H = 480;
const N = W * H;
const rnd = Math.random;
export const E = 0,
  ROCK = 1,
  SAND = 2,
  WATER = 3,
  OIL = 4,
  FIRE = 5,
  LAVA = 6,
  ACID = 7,
  WOOD = 8,
  STEAM = 9,
  SMOKE = 10,
  POWDER = 11,
  GOLD = 12,
  BED = 13,
  OBS = 14,
  LEAF = 15;
// kind: 0 empty, 1 static, 2 powder, 3 liquid, 4 gas, 5 fire
export const KIND = new Uint8Array([
  0, 1, 2, 3, 3, 5, 3, 3, 1, 4, 4, 2, 2, 1, 1, 1,
]);
const DENS = new Float32Array([
  0, 99, 8, 3, 2, 0.2, 6, 3.5, 99, 0.5, 0.5, 8, 9, 99, 99, 99,
]);
const FLAM = new Float32Array(16);
FLAM[WOOD] = 0.025;
FLAM[LEAF] = 0.06;
FLAM[OIL] = 0.3;
FLAM[POWDER] = 0.6;
export const BASE: number[][] = [
  [14, 11, 22, 6],
  [84, 72, 92, 16],
  [212, 174, 106, 22],
  [40, 96, 204, 10],
  [62, 44, 30, 8],
  [255, 170, 60, 0],
  [255, 104, 28, 30],
  [104, 236, 56, 24],
  [122, 78, 44, 18],
  [168, 176, 190, 16],
  [66, 62, 72, 12],
  [56, 56, 60, 14],
  [255, 196, 52, 46],
  [34, 30, 42, 8],
  [44, 30, 64, 10],
  [92, 148, 66, 26],
];
export const LR = new Float32Array(16),
  LG = new Float32Array(16),
  LB = new Float32Array(16);
LR[FIRE] = 0.28;
LG[FIRE] = 0.15;
LB[FIRE] = 0.05;
LR[LAVA] = 0.14;
LG[LAVA] = 0.06;
LB[LAVA] = 0.015;
LR[ACID] = 0.02;
LG[ACID] = 0.07;
LB[ACID] = 0.015;
LR[GOLD] = 0.03;
LG[GOLD] = 0.022;
LB[GOLD] = 0.006;

export const GATES = 3;
export type State = "title" | "play" | "dead" | "won";
export type Spell = "spark" | "bomb" | "dig" | "water" | "fire" | "grow";
export interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  burn: number;
  ground: boolean;
  face: number;
  hurtT: number;
  dead: boolean;
  acidImmune: boolean;
}
export interface Hero extends Body {
  mana: number;
  lev: number;
  cd: number;
  inv: number;
  gold: number;
}
export interface Enemy extends Body {
  acid: boolean;
  hop: number;
  sense: number;
}
export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  k: Spell;
  l: number;
  dead: boolean;
}
export interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  l: number;
  ml: number;
  r: number;
  g: number;
  b: number;
  gr: number;
}
export interface Flash {
  x: number;
  y: number;
  s: number;
  t: number;
}
export const SPELLS: {
  id: Spell;
  name: string;
  cost: number;
  cd: number;
  col: string;
  icon: string;
}[] = [
  { id: "spark", name: "Spark", cost: 5, cd: 9, col: "#fff0a0", icon: "✨" },
  { id: "bomb", name: "Bomb", cost: 38, cd: 45, col: "#ff7a48", icon: "💣" },
  { id: "dig", name: "Dig", cost: 6, cd: 7, col: "#c7a2ff", icon: "⛏️" },
  { id: "water", name: "Water", cost: 1, cd: 1, col: "#5fa4ff", icon: "💧" },
  { id: "fire", name: "Fire", cost: 1.6, cd: 2, col: "#ff9a2e", icon: "🔥" },
];
/** What you carry where nothing should blow up. */
export const GENTLE: typeof SPELLS = [
  SPELLS[2],
  SPELLS[3],
  { id: "grow", name: "Grow", cost: 24, cd: 26, col: "#a6e06a", icon: "🌱" },
];

/** Shovel and brush for a place that somebody made on purpose. */
export interface Kit {
  fill(x0: number, y0: number, x1: number, y1: number, t: number): void;
  oval(cx: number, cy: number, rx: number, ry: number, t: number): void;
  /** A way through the points, 2r wide. */
  way(points: [number, number][], r: number, t: number): void;
  /** Smooth noise, 0 to 1. */
  noise(x: number, y: number): number;
  /** Turns cells of one kind into another where `where` says so. */
  swap(
    from: number,
    to: number,
    where: (x: number, y: number) => boolean,
  ): void;
  /** Something that never runs dry, and somewhere it runs off to. */
  spring(x: number, y: number, t: number): void;
  drain(x0: number, y0: number, x1: number, y1: number): void;
}
/** One stop on a road that somebody made, instead of a random cave. */
export interface Place {
  id: string;
  name: string;
  /** Its name at home. */
  local: string;
  /** What you hear when you arrive. */
  hello: string;
  keepsake: { icon: string; name: string; story: string };
  /** The surface: the first solid cell, for each column. */
  edge(x: number): number;
  start: [number, number];
  gate: [number, number];
  keep: [number, number];
  /** Where you stand when the road is over. */
  end?: [number, number];
  /** Colours for materials that look different here. */
  tones: Partial<Record<number, [number, number, number]>>;
  wall: number;
  dig(k: Kit): void;
}

export function createCave({
  calm = false,
  places,
  from = 1,
}: { calm?: boolean; places?: Place[]; from?: number } = {}) {
  const gates = places?.length ?? GATES;
  const tools = places ? GENTLE : SPELLS;
  const input = { mx: 0, up: false, down: false, fire: false, aiming: false };
  const view = { w: 200, h: 120 };
  const type = new Uint8Array(N),
    life = new Uint8Array(N),
    shade = new Uint8Array(N),
    stamp = new Uint8Array(N);
  let clock = 1,
    frameN = 0;
  const NB = [-W, W, -1, 1];

  function put(i: number, t: number) {
    type[i] = t;
    shade[i] = (rnd() * 256) | 0;
    stamp[i] = clock;
    life[i] =
      t === FIRE
        ? 20 + rnd() * 40
        : t === STEAM
          ? 90 + rnd() * 150
          : t === SMOKE
            ? 30 + rnd() * 60
            : 0;
  }
  function swap(i: number, j: number) {
    let a = type[i];
    type[i] = type[j];
    type[j] = a;
    a = life[i];
    life[i] = life[j];
    life[j] = a;
    a = shade[i];
    shade[i] = shade[j];
    shade[j] = a;
    stamp[i] = clock;
    stamp[j] = clock;
  }
  function canDisp(t: number, u: number) {
    const k = KIND[u];
    return (k === 0 || k >= 3) && DENS[u] < DENS[t];
  }

  /* ---------- cellular automaton rules ---------- */
  function canPowderEnter(t: number, i: number) {
    if (!canDisp(t, type[i])) return false;
    if (t !== SAND || (state !== "play" && state !== "title")) return true;
    const x = i % W,
      y = Math.floor(i / W);
    return (
      x < Math.floor(hero.x) ||
      x > Math.floor(hero.x + hero.w - 0.001) ||
      y < Math.floor(hero.y) ||
      y > Math.floor(hero.y + hero.h - 0.001)
    );
  }
  // Move one cell at a time so fast-falling material cannot pass through a floor.
  function fall(i: number, t: number, limit: number) {
    let moved = 0;
    while (moved < limit && Math.floor(i / W) < H - 2) {
      const b = i + W,
        u = type[b];
      if (
        !(t === WATER ? canDisp(t, u) : canPowderEnter(t, b)) ||
        (KIND[u] === 3 && t !== WATER && rnd() < 0.55)
      )
        break;
      swap(i, b);
      i = b;
      moved++;
    }
    return moved;
  }
  function upPowder(i: number, t: number) {
    const b = i + W;
    if (canPowderEnter(t, b)) {
      fall(i, t, t === SAND ? 4 : 1);
      return;
    }
    const d = rnd() < 0.5 ? -1 : 1;
    if (canPowderEnter(t, b + d) && canDisp(t, type[i + d])) {
      swap(i, b + d);
      return;
    }
    if (canPowderEnter(t, b - d) && canDisp(t, type[i - d])) swap(i, b - d);
  }
  function upLiquid(i: number, t: number, spread: number) {
    const b = i + W;
    if (canDisp(t, type[b])) {
      if (t === WATER) fall(i, t, 4);
      else swap(i, b);
      return;
    }
    let d = rnd() < 0.5 ? -1 : 1;
    if (canDisp(t, type[b + d])) {
      swap(i, b + d);
      return;
    }
    if (canDisp(t, type[b - d])) {
      swap(i, b - d);
      return;
    }
    let tg = -1;
    for (let s = 1; s <= spread; s++) {
      const j = i + d * s;
      if (!canDisp(t, type[j])) break;
      tg = j;
      if (canDisp(t, type[j + W])) break;
    }
    if (tg < 0) {
      d = -d;
      for (let s = 1; s <= spread; s++) {
        const j = i + d * s;
        if (!canDisp(t, type[j])) break;
        tg = j;
        if (canDisp(t, type[j + W])) break;
      }
    }
    if (tg >= 0) swap(i, tg);
  }
  function upGas(i: number, t: number) {
    if (life[i] <= 1) {
      if (t === STEAM && rnd() < 0.3) put(i, WATER);
      else type[i] = E;
      return;
    }
    life[i]--;
    const a = i - W,
      ka = KIND[type[a]];
    if ((ka === 0 || ka === 3) && rnd() < 0.75) {
      swap(i, a);
      return;
    }
    const d = rnd() < 0.5 ? -1 : 1,
      k1 = KIND[type[a + d]];
    if (k1 === 0 || k1 === 3) {
      swap(i, a + d);
      return;
    }
    if (type[i + d] === E) swap(i, i + d);
  }
  function upFire(i: number) {
    const l = life[i];
    for (let n = 0; n < 4; n++) {
      const j = i + NB[n],
        u = type[j];
      if (u === WATER) {
        put(i, STEAM);
        if (rnd() < 0.35) put(j, STEAM);
        return;
      }
      const f = FLAM[u];
      if (f > 0 && rnd() < f) {
        if (u === POWDER) {
          if (rnd() < 0.3) {
            explode(j % W, (j / W) | 0, 5, 14);
            return;
          }
          put(j, FIRE);
        } else {
          put(j, FIRE);
          life[j] = u === WOOD ? 110 + rnd() * 130 : 35 + rnd() * 40;
        }
      }
    }
    if (l <= 1) {
      if (rnd() < 0.45) put(i, SMOKE);
      else type[i] = E;
      return;
    }
    life[i] = l - 1;
    if (l < 70) {
      if (rnd() < 0.4) {
        const a = i - W + ((rnd() * 3) | 0) - 1;
        if (type[a] === E) swap(i, a);
      }
    } else if (rnd() < 0.08) {
      const a = i - W;
      if (type[a] === E) {
        put(a, FIRE);
        life[a] = 6 + rnd() * 14;
      }
    }
  }
  function upLava(i: number) {
    for (let n = 0; n < 4; n++) {
      const j = i + NB[n],
        u = type[j];
      if (u === WATER) {
        put(j, STEAM);
        if (rnd() < 0.5) {
          put(i, OBS);
          return;
        }
      } else if (FLAM[u] > 0 && rnd() < 0.12) {
        if (u === POWDER && rnd() < 0.4) {
          explode(j % W, (j / W) | 0, 5, 14);
          return;
        }
        put(j, FIRE);
      } else if (n === 0 && u === E && rnd() < 0.003) {
        if (rnd() < 0.5) {
          put(j, FIRE);
          life[j] = 8 + rnd() * 12;
        } else put(j, SMOKE);
      }
    }
    if (rnd() < 0.45) upLiquid(i, LAVA, 2);
  }
  function upAcid(i: number) {
    for (let n = 0; n < 4; n++) {
      const j = i + NB[n],
        u = type[j];
      if (u === E || u === ACID || u === BED || u === WATER || KIND[u] >= 4)
        continue;
      if (rnd() < 0.035) {
        put(j, rnd() < 0.25 ? SMOKE : E);
        if (rnd() < 0.18) {
          type[i] = E;
          return;
        }
      }
    }
    upLiquid(i, ACID, 3);
  }
  function step(x0: number, x1: number, y0: number, y1: number) {
    if (clock >= 255) {
      stamp.fill(0);
      clock = 1;
    } else clock++;
    const flip = clock & 1;
    for (let y = y1; y >= y0; y--) {
      const row = y * W;
      for (let k = x0; k <= x1; k++) {
        const x = flip ? k : x0 + x1 - k,
          i = row + x,
          t = type[i];
        if (t === E || KIND[t] === 1 || stamp[i] === clock) continue;
        switch (t) {
          case SAND:
          case POWDER:
          case GOLD:
            upPowder(i, t);
            break;
          case WATER:
            upLiquid(i, WATER, 5);
            break;
          case OIL:
            upLiquid(i, OIL, 4);
            break;
          case ACID:
            upAcid(i);
            break;
          case LAVA:
            upLava(i);
            break;
          case FIRE:
            upFire(i);
            break;
          case STEAM:
          case SMOKE:
            upGas(i, t);
            break;
        }
      }
    }
  }

  /* ---------- explosions & audio ---------- */
  let shake = 0,
    flashes: Flash[] = [],
    parts: Part[] = [],
    projs: Shot[] = [],
    enemies: Enemy[] = [];
  let AC: AudioContext | null = null,
    noiseBuf: AudioBuffer | null = null,
    lastBoom = 0,
    lastCoin = 0;
  function initAudio() {
    if (AC) return;
    try {
      AC = new AudioContext();
      const len = (AC.sampleRate * 0.6) | 0;
      noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++)
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    } catch (e) {
      AC = null;
    }
  }
  function boom(r: number) {
    if (!AC) return;
    const t = AC.currentTime;
    if (t - lastBoom < 0.05) return;
    lastBoom = t;
    const s = AC.createBufferSource();
    s.buffer = noiseBuf;
    const f = AC.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 260 + r * 70;
    const g = AC.createGain();
    g.gain.value = Math.min(0.5, 0.08 + r * 0.03);
    s.connect(f);
    f.connect(g);
    g.connect(AC.destination);
    s.start(t);
    s.stop(t + 0.6);
  }
  function blip(fr: number, dur: number, vol: number, typ?: OscillatorType) {
    if (!AC) return;
    const t = AC.currentTime;
    const o = AC.createOscillator(),
      g = AC.createGain();
    o.type = typ || "square";
    o.frequency.setValueAtTime(fr, t);
    o.frequency.exponentialRampToValueAtTime(fr * 0.5, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(AC.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  function spark(
    x: number,
    y: number,
    vx: number,
    vy: number,
    l: number,
    r: number,
    g: number,
    b: number,
    gr: number,
  ) {
    if (parts.length < 800) parts.push({ x, y, vx, vy, l, ml: l, r, g, b, gr });
  }
  function explode(cx: number, cy: number, r: number, dmg: number) {
    cx = Math.round(cx);
    cy = Math.round(cy);
    const r2 = r * r,
      inner = (r - 1.6) * (r - 1.6);
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y < 1 || y > H - 2) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        if (x < 1 || x > W - 2) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const i = y * W + x,
          u = type[i];
        if (u === BED) continue;
        if (u === POWDER) {
          put(i, FIRE);
          life[i] = 4 + rnd() * 6;
          continue;
        }
        if (u === WATER) {
          if (rnd() < 0.6) put(i, STEAM);
          continue;
        }
        if (u === GOLD && rnd() < 0.7) continue;
        if (d2 > inner) {
          if (KIND[u] === 1 && rnd() < 0.45) continue;
          put(i, rnd() < 0.4 ? FIRE : rnd() < 0.3 ? SMOKE : E);
        } else put(i, rnd() < 0.06 ? SMOKE : E);
      }
    }
    const pc = Math.min(18, r * 2);
    for (let k = 0; k < pc; k++) {
      const a = rnd() * 6.283,
        s = 0.5 + rnd() * r * 0.25;
      spark(
        cx,
        cy,
        Math.cos(a) * s,
        Math.sin(a) * s - 0.5,
        20 + rnd() * 25,
        255,
        150 + rnd() * 100,
        60,
        0.05,
      );
    }
    hurtArea(cx, cy, r * 1.8, dmg);
    if (!calm) shake = Math.max(shake, Math.min(8, r * 0.5));
    if (flashes.length < 24) flashes.push({ x: cx, y: cy, s: r * 0.5, t: 8 });
    boom(r);
  }

  /* ---------- bodies ---------- */
  const hero: Hero = {
    x: 0,
    y: 0,
    w: 4,
    h: 6,
    vx: 0,
    vy: 0,
    hp: 100,
    max: 100,
    mana: 100,
    lev: 100,
    cd: 0,
    face: 1,
    burn: 0,
    ground: false,
    inv: 0,
    hurtT: 0,
    gold: 0,
    dead: false,
    acidImmune: false,
  };
  let state: State = "title",
    depth = Math.max(1, Math.min(gates, from)),
    hurtFx = 0;
  const portal = { x: 0, y: 0 };
  const keep = { x: 0, y: 0, taken: true };
  let sprouts: { x: number; y: number; n: number }[] = [];
  let springs: { x: number; y: number; t: number }[] = [];
  let drains: [number, number, number, number][] = [];
  const cam = { x: 0, y: 0 };
  const aim = { x: 0, y: 0 };

  function solidT(t: number) {
    const k = KIND[t];
    return k === 1 || k === 2;
  }
  function collides(x: number, y: number, w: number, h: number) {
    const x0 = Math.floor(x),
      x1 = Math.floor(x + w - 0.001),
      y0 = Math.floor(y),
      y1 = Math.floor(y + h - 0.001);
    if (x0 < 0 || y0 < 0 || x1 >= W || y1 >= H) return true;
    for (let yy = y0; yy <= y1; yy++) {
      const r = yy * W;
      for (let xx = x0; xx <= x1; xx++) if (solidT(type[r + xx])) return true;
    }
    return false;
  }
  function unstick(b: Body) {
    if (!collides(b.x, b.y, b.w, b.h)) return;
    for (let s = 1; s <= 4; s++)
      if (!collides(b.x, b.y - s, b.w, b.h)) {
        b.y -= s;
        return;
      }
    const x0 = Math.floor(b.x),
      x1 = Math.floor(b.x + b.w - 0.001),
      y0 = Math.floor(b.y),
      y1 = Math.floor(b.y + b.h - 0.001);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (x < 1 || x > W - 2 || y < 1 || y > H - 2) continue;
        const i = y * W + x,
          u = type[i];
        if (u === BED) continue;
        if (KIND[u] === 1 || KIND[u] === 2) {
          if (u === GOLD && b === hero) hero.gold++;
          type[i] = E;
        }
      }
  }
  // Shift only the newly entered column, and only when there is room for it.
  function pushHeroSideways(b: Body, nx: number, dir: number) {
    const oldEdge = dir > 0 ? Math.floor(b.x + b.w - 0.001) : Math.floor(b.x);
    const edge = dir > 0 ? Math.floor(nx + b.w - 0.001) : Math.floor(nx);
    if (edge === oldEdge) return true;
    if (edge < 1 || edge >= W - 1) return false;
    const y0 = Math.floor(b.y),
      y1 = Math.floor(b.y + b.h - 0.001);
    const shifts: [number, number, number, boolean?][] = [];
    for (let y = y0; y <= y1; y++) {
      if (y < 1 || y >= H - 1) return false;
      const i = y * W + edge,
        t = type[i];
      if (t !== SAND && t !== WATER) {
        if (solidT(t)) return false;
        continue;
      }
      let dest = edge + dir;
      while (
        dest > 0 &&
        dest < W - 1 &&
        Math.abs(dest - edge) <= 10 &&
        (type[y * W + dest] === SAND || type[y * W + dest] === WATER)
      )
        dest += dir;
      if (
        dest <= 0 ||
        dest >= W - 1 ||
        Math.abs(dest - edge) > 10 ||
        !(type[y * W + dest] === E || KIND[type[y * W + dest]] === 4)
      ) {
        if (t === SAND) return false;
        const rear = dir > 0 ? Math.floor(b.x) : Math.floor(b.x + b.w - 0.001);
        const newRear = dir > 0 ? Math.floor(nx) : Math.floor(nx + b.w - 0.001);
        if (
          rear !== newRear &&
          rear > 0 &&
          rear < W - 1 &&
          (type[y * W + rear] === E || KIND[type[y * W + rear]] === 4)
        )
          shifts.push([y, edge, rear, true]);
        continue;
      }
      shifts.push([y, edge, dest]);
    }
    for (const [y, start, end, behind] of shifts) {
      if (behind) {
        swap(y * W + start, y * W + end);
        continue;
      }
      for (let x = end; x !== start; x -= dir) swap(y * W + x, y * W + x - dir);
    }
    return true;
  }
  function moveBody(b: Body) {
    const steps = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * 1.5),
    );
    const sx = b.vx / steps,
      sy = b.vy / steps;
    let hx = sx !== 0,
      hy = sy !== 0;
    b.ground = false;
    for (let s = 0; s < steps; s++) {
      if (hx) {
        const nx = b.x + sx;
        if (
          (b !== hero || pushHeroSideways(b, nx, Math.sign(sx))) &&
          !collides(nx, b.y, b.w, b.h)
        )
          b.x = nx;
        else {
          let ok = false;
          for (let u = 1; u <= 2; u++)
            if (!collides(nx, b.y - u, b.w, b.h)) {
              b.x = nx;
              b.y -= u;
              ok = true;
              break;
            }
          if (!ok) {
            b.vx = 0;
            hx = false;
          }
        }
      }
      if (hy) {
        const ny = b.y + sy;
        if (!collides(b.x, ny, b.w, b.h)) b.y = ny;
        else {
          if (sy > 0) b.ground = true;
          b.vy = 0;
          hy = false;
        }
      }
    }
  }
  function hurt(b: Body, a: number) {
    b.hp -= a;
    b.hurtT = 6;
    if (b === hero) {
      hurtFx = Math.min(1, hurtFx + a * 0.06);
    }
  }
  function hurtArea(cx: number, cy: number, R: number, dmg: number) {
    const one = (b: Body) => {
      if (b.dead) return;
      const dx = b.x + b.w / 2 - cx,
        dy = b.y + b.h / 2 - cy,
        d = Math.hypot(dx, dy);
      if (d >= R) return;
      const f = 1 - d / R;
      hurt(b, dmg * f * (b === hero ? 0.55 : 1));
      const k = (f * 2.2) / (d || 1);
      b.vx += dx * k;
      b.vy += dy * k - f * 0.8;
    };
    if (state === "play") one(hero);
    for (const e of enemies) one(e);
  }
  function envApply(b: Body, isHero: boolean) {
    let fire = 0,
      lava = 0,
      acid = 0,
      water = 0,
      gold = 0;
    const x0 = Math.floor(b.x) - 1,
      x1 = Math.floor(b.x + b.w - 0.001) + 1,
      y0 = Math.floor(b.y) - 1,
      y1 = Math.floor(b.y + b.h - 0.001) + 1;
    for (let y = y0; y <= y1; y++) {
      if (y < 1 || y > H - 2) continue;
      for (let x = x0; x <= x1; x++) {
        if (x < 1 || x > W - 2) continue;
        const i = y * W + x,
          t = type[i];
        if (t === GOLD && isHero) {
          type[i] = E;
          gold++;
          continue;
        }
        if (x === x0 || x === x1 || y === y0 || y === y1) continue;
        if (t === FIRE) fire++;
        else if (t === LAVA) lava++;
        else if (t === ACID) acid++;
        else if (t === WATER) water++;
      }
    }
    if (gold) {
      hero.gold += gold;
      const t = AC ? AC.currentTime : 0;
      if (t - lastCoin > 0.07) {
        lastCoin = t;
        blip(1320, 0.09, 0.03, "triangle");
      }
    }
    if (water > 3) b.burn = 0;
    if (fire || lava) b.burn = Math.max(b.burn, lava ? 160 : 100);
    let dmg = lava * 0.18 + (b.acidImmune ? 0 : acid * 0.12);
    if (b.burn > 0) {
      b.burn--;
      dmg += 0.09;
      if (rnd() < 0.35)
        spark(
          b.x + rnd() * b.w,
          b.y + rnd() * b.h,
          (rnd() - 0.5) * 0.3,
          -0.3 - rnd() * 0.4,
          10 + rnd() * 10,
          255,
          140 + rnd() * 90,
          40,
          -0.01,
        );
      if (rnd() < 0.03) {
        const i = (Math.floor(b.y) - 1) * W + Math.floor(b.x + rnd() * b.w);
        if (i > W && type[i] === E) {
          put(i, FIRE);
          life[i] = 10 + rnd() * 20;
        }
      }
    }
    dmg = Math.min(dmg, 1.2);
    if (dmg > 0) hurt(b, dmg);
  }

  /* ---------- spells ---------- */

  let cur = 0;
  function proj(
    x: number,
    y: number,
    vx: number,
    vy: number,
    g: number,
    k: Spell,
    l: number,
  ) {
    if (projs.length < 260) projs.push({ x, y, vx, vy, g, k, l, dead: false });
  }
  function cast() {
    const sp = tools[cur];
    if (hero.cd > 0 || hero.mana < sp.cost) return;
    const ox = hero.x + 2,
      oy = hero.y + 2.5;
    let dx = aim.x - ox,
      dy = aim.y - oy;
    const L = Math.hypot(dx, dy) || 1;
    dx /= L;
    dy /= L;
    const tx = ox + dx * 4,
      ty = oy + dy * 4;
    hero.mana -= sp.cost;
    hero.cd = sp.cd;
    switch (sp.id) {
      case "spark":
        proj(tx, ty, dx * 3.4, dy * 3.4, 0, "spark", 48);
        blip(880, 0.05, 0.025);
        break;
      case "bomb":
        proj(tx, ty, dx * 1.8, dy * 1.8 - 0.2, 0.05, "bomb", 100);
        blip(200, 0.12, 0.04);
        hero.vx -= dx * 0.6;
        break;
      case "dig":
        proj(tx, ty, dx * 2.4, dy * 2.4, 0, "dig", 34);
        blip(520, 0.04, 0.02, "sawtooth");
        break;
      case "grow":
        proj(tx, ty, dx * 2.4, dy * 2.4, 0.04, "grow", 70);
        blip(420, 0.12, 0.03, "triangle");
        break;
      case "water":
        {
          const a = Math.atan2(dy, dx) + (rnd() - 0.5) * 0.14,
            s = 2.4 + rnd() * 0.5;
          proj(tx, ty, Math.cos(a) * s, Math.sin(a) * s, 0.06, "water", 60);
        }
        break;
      case "fire":
        {
          const a = Math.atan2(dy, dx) + (rnd() - 0.5) * 0.3,
            s = 1.6 + rnd() * 0.6;
          proj(
            tx,
            ty,
            Math.cos(a) * s,
            Math.sin(a) * s,
            -0.015,
            "fire",
            16 + rnd() * 8,
          );
        }
        break;
    }
  }
  function spawnAt(x: number, y: number, t: number) {
    for (let k = 0; k < 4; k++) {
      if (y - k < 1) return;
      const i = (y - k) * W + x;
      if (type[i] === E || KIND[type[i]] === 4) {
        put(i, t);
        return;
      }
    }
  }
  function igniteArea(x: number, y: number, r: number) {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const X = x + dx,
          Y = y + dy;
        if (X < 1 || X > W - 2 || Y < 1 || Y > H - 2) continue;
        const i = Y * W + X,
          u = type[i];
        if (u === E) {
          if (rnd() < 0.5) {
            put(i, FIRE);
            life[i] = 8 + rnd() * 16;
          }
        } else if (FLAM[u] > 0) put(i, FIRE);
      }
  }
  function digAt(x: number, y: number) {
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy > 5) continue;
        const X = x + dx,
          Y = y + dy;
        if (X < 1 || X > W - 2 || Y < 1 || Y > H - 2) continue;
        const i = Y * W + X,
          u = type[i];
        if (u === BED || u === GOLD) continue;
        if (KIND[u] === 1 || u === SAND || u === POWDER) {
          type[i] = E;
          if (rnd() < 0.06)
            spark(
              X,
              Y,
              (rnd() - 0.5) * 0.6,
              -rnd() * 0.6,
              14,
              150,
              130,
              160,
              0.06,
            );
        }
      }
  }
  function impact(p: Shot, x: number, y: number) {
    switch (p.k) {
      case "spark":
        explode(x, y, 3, 9);
        break;
      case "bomb":
        explode(x, y, 12, 55);
        break;
      case "water":
        spawnAt(Math.floor(x), Math.floor(y), WATER);
        break;
      case "grow":
        {
          // It comes out of the ground, also when you aim at your own feet.
          const sx = Math.floor(x);
          let sy = Math.floor(y);
          for (let k = 0; k < 8 && solidT(type[sy * W + sx]); k++) sy--;
          sprouts.push({ x: sx, y: sy, n: 0 });
        }
        break;
      case "fire":
        igniteArea(Math.floor(x), Math.floor(y), 2);
        break;
    }
  }
  /** A young tree goes up, and takes you along if you stand on it. */
  function growAll() {
    if (frameN % 2) return;
    sprouts = sprouts.filter((s) => {
      const y = s.y - s.n,
        i = y * W + s.x,
        h = hero;
      const under =
        s.x >= Math.floor(h.x) &&
        s.x < h.x + h.w &&
        y >= Math.floor(h.y) &&
        y < h.y + h.h;
      const open = y > 2 && (type[i] === E || KIND[type[i]] >= 3);
      if (open && under && !collides(h.x, h.y - 1, h.w, h.h)) {
        h.y -= 1;
        h.vy = Math.min(0, h.vy);
      }
      if (open && s.n < 20) {
        if (y < Math.floor(h.y) || y >= h.y + h.h || !under) put(i, WOOD);
        s.n++;
        return true;
      }
      // A flat crown, so it carries you.
      for (let dy = 0; dy <= 2; dy++)
        for (let dx = -5 + dy * 2; dx <= 5 - dy * 2; dx++) {
          const x = s.x + dx,
            cy = y + 1 + dy;
          if (x < 1 || x > W - 2 || cy < 1 || cy > s.y) continue;
          const inside =
            x >= Math.floor(h.x) &&
            x < h.x + h.w &&
            cy >= Math.floor(h.y) &&
            cy < h.y + h.h;
          if (!inside && type[cy * W + x] === E) put(cy * W + x, LEAF);
        }
      return false;
    });
  }
  /** Springs run and drains swallow, as far as you can see. */
  function flow(x0: number, x1: number, y0: number, y1: number) {
    for (const s of springs)
      if (s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1)
        for (let dx = -1; dx <= 1; dx++)
          if (type[s.y * W + s.x + dx] === E) put(s.y * W + s.x + dx, s.t);
    for (const [ax, ay, bx, by] of drains)
      for (let y = Math.max(ay, y0); y <= Math.min(by, y1); y++)
        for (let x = Math.max(ax, x0); x <= Math.min(bx, x1); x++)
          if (KIND[type[y * W + x]] === 3) type[y * W + x] = E;
  }
  function bodyAt(x: number, y: number) {
    for (const e of enemies)
      if (
        !e.dead &&
        x >= e.x - 0.5 &&
        x <= e.x + e.w + 0.5 &&
        y >= e.y - 0.5 &&
        y <= e.y + e.h + 0.5
      )
        return e;
    return null;
  }
  function updateProjs() {
    for (const p of projs) {
      p.vy += p.g;
      p.l--;
      const n = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy))),
      );
      const sx = p.vx / n,
        sy = p.vy / n;
      for (let s = 0; s < n && !p.dead; s++) {
        const nx = p.x + sx,
          ny = p.y + sy,
          ix = Math.floor(nx),
          iy = Math.floor(ny);
        if (ix < 1 || ix > W - 2 || iy < 1 || iy > H - 2) {
          p.dead = true;
          break;
        }
        const i = iy * W + ix,
          u = type[i];
        if (p.k === "dig") {
          digAt(ix, iy);
          p.x = nx;
          p.y = ny;
          continue;
        }
        const e = bodyAt(nx, ny);
        if (e) {
          if (p.k === "water") {
            hurt(e, 0.6);
            e.vx += p.vx * 0.3;
            e.burn = 0;
            spawnAt(ix, iy, WATER);
          } else if (p.k === "fire") {
            hurt(e, 2.5);
            e.burn = Math.max(e.burn, 160);
          } else impact(p, nx, ny);
          p.dead = true;
          break;
        }
        if (p.k === "water" && u === FIRE) put(i, STEAM);
        if (p.k === "fire") {
          if (u === WATER) {
            put(i, STEAM);
            p.dead = true;
            break;
          }
          if (FLAM[u] > 0 && rnd() < 0.5) {
            if (u === POWDER) put(i, FIRE);
            else put(i, FIRE);
          }
        }
        if (solidT(type[i])) {
          if (p.k === "bomb") {
            const hx = solidT(type[Math.floor(p.y) * W + ix]),
              hy = solidT(type[iy * W + Math.floor(p.x)]);
            if (hx) p.vx *= -0.5;
            if (hy || !hx) p.vy *= -0.42;
            p.vx *= 0.85;
            break;
          }
          impact(p, p.x, p.y);
          p.dead = true;
          break;
        }
        p.x = nx;
        p.y = ny;
        if (p.k === "fire" && u === E && rnd() < 0.08) {
          put(i, FIRE);
          life[i] = 5 + rnd() * 10;
        }
      }
      if (!p.dead && p.l <= 0) {
        impact(p, p.x, p.y);
        p.dead = true;
      }
    }
    projs = projs.filter((p) => !p.dead);
  }
  function updateParts() {
    let j = 0;
    for (let k = 0; k < parts.length; k++) {
      const q = parts[k];
      q.vy += q.gr;
      q.x += q.vx;
      q.y += q.vy;
      q.vx *= 0.97;
      q.l--;
      if (q.l > 0) parts[j++] = q;
    }
    parts.length = j;
  }

  /* ---------- enemies ---------- */
  function makeEnemy(x: number, y: number, acid: boolean): Enemy {
    const hp = (acid ? 30 : 20) * (1 + 0.15 * (depth - 1));
    return {
      x,
      y,
      w: 4,
      h: 4,
      vx: 0,
      vy: 0,
      hp,
      max: hp,
      acid,
      acidImmune: acid,
      burn: 0,
      ground: false,
      hop: rnd() * 60,
      face: 1,
      hurtT: 0,
      dead: false,
      sense: 70 + depth * 6,
    };
  }
  function killEnemy(e: Enemy) {
    e.dead = true;
    const cx = Math.floor(e.x + 2),
      cy = Math.floor(e.y + 2);
    const n = 5 + ((rnd() * 6) | 0);
    for (let k = 0; k < n; k++) {
      const x = cx + ((rnd() * 7) | 0) - 3,
        y = cy + ((rnd() * 5) | 0) - 3;
      if (x > 0 && x < W - 1 && y > 0 && y < H - 1 && type[y * W + x] === E)
        put(y * W + x, GOLD);
    }
    if (e.acid)
      for (let k = 0; k < 12; k++) {
        const x = cx + ((rnd() * 7) | 0) - 3,
          y = cy + ((rnd() * 5) | 0) - 3;
        if (x > 0 && x < W - 1 && y > 0 && y < H - 1 && type[y * W + x] === E)
          put(y * W + x, ACID);
      }
    const c = e.acid ? [120, 230, 70] : [232, 92, 160];
    for (let k = 0; k < 16; k++) {
      const a = rnd() * 6.283,
        s = 0.4 + rnd() * 1.4;
      spark(
        e.x + 2,
        e.y + 2,
        Math.cos(a) * s,
        Math.sin(a) * s - 0.6,
        18 + rnd() * 18,
        c[0],
        c[1],
        c[2],
        0.07,
      );
    }
    blip(330, 0.12, 0.04, "triangle");
  }
  function updateEnemies(x0: number, x1: number, y0: number, y1: number) {
    const pcx = hero.x + 2,
      pcy = hero.y + 3;
    for (const e of enemies) {
      if (e.dead) continue;
      if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1) continue;
      unstick(e);
      const ci = Math.floor(e.y + 2) * W + Math.floor(e.x + 2),
        liq = KIND[type[ci]] === 3;
      e.vy += liq ? 0.04 : 0.17;
      if (liq) {
        e.vy *= 0.9;
        e.vx *= 0.92;
      }
      if (e.vy > 3) e.vy = 3;
      const dx = pcx - (e.x + 2),
        dy = pcy - (e.y + 2),
        d = Math.hypot(dx, dy);
      e.hop--;
      if (e.hurtT > 0) e.hurtT--;
      if (e.ground) {
        e.vx *= 0.6;
        if (e.hop <= 0 && state === "play" && d < e.sense) {
          e.vy = -(1.7 + rnd() * 0.9) * (dy < -10 ? 1.25 : 1);
          e.vx = Math.sign(dx) * (0.7 + rnd() * 0.5);
          e.hop = 34 + rnd() * 40;
          e.face = Math.sign(dx) || 1;
        } else if (e.hop <= 0) {
          e.vx = (rnd() - 0.5) * 1.2;
          e.vy = -1;
          e.hop = 80 + rnd() * 120;
          e.face = Math.sign(e.vx) || 1;
        }
      }
      moveBody(e);
      envApply(e, false);
      if (
        state === "play" &&
        hero.inv <= 0 &&
        e.x < hero.x + hero.w &&
        e.x + e.w > hero.x &&
        e.y < hero.y + hero.h &&
        e.y + e.h > hero.y
      ) {
        hurt(hero, e.acid ? 11 : 8);
        hero.vx += Math.sign(dx) * 1.6;
        hero.vy -= 1;
        hero.inv = 40;
        if (e.acid && rnd() < 0.5) hero.burn = 0;
      }
      if (e.hp <= 0) killEnemy(e);
    }
    enemies = enemies.filter((e) => !e.dead);
  }

  /* ---------- world generation ---------- */
  let seed = 1;
  function hash(x: number, y: number) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vn(x: number, y: number) {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      xf = x - xi,
      yf = y - yi,
      u = xf * xf * (3 - 2 * xf),
      v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi),
      b = hash(xi + 1, yi),
      c = hash(xi, yi + 1),
      d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function carve(cx: number, cy: number, r: number, mat: number) {
    const R = Math.ceil(r),
      r2 = r * r;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = Math.round(cx + dx),
          y = Math.round(cy + dy);
        if (x < 1 || x > W - 2 || y < 1 || y > H - 2) continue;
        type[y * W + x] = mat;
      }
  }
  /** A place somebody made: earth up to its edge, and what they dug there. */
  function settle(p: Place) {
    const inside = (x: number, y: number) =>
      x > 0 && x < W - 1 && y > 0 && y < H - 1;
    for (let x = 0; x < W; x++)
      for (let y = Math.max(0, Math.round(p.edge(x))); y < H; y++)
        type[y * W + x] = ROCK;
    const oval = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      t: number,
    ) => {
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
          if (inside(x, y) && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1)
            type[y * W + x] = t;
    };
    p.dig({
      fill(x0, y0, x1, y1, t) {
        for (let y = Math.round(y0); y <= y1; y++)
          for (let x = Math.round(x0); x <= x1; x++)
            if (inside(x, y)) type[y * W + x] = t;
      },
      oval,
      way(points, r, t) {
        for (let k = 1; k < points.length; k++) {
          const [ax, ay] = points[k - 1],
            [bx, by] = points[k];
          const n = Math.ceil(Math.hypot(bx - ax, by - ay));
          for (let s = 0; s <= n; s++)
            oval(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n, r, r, t);
        }
      },
      noise: vn,
      swap(from, to, where) {
        for (let y = 1; y < H - 1; y++)
          for (let x = 1; x < W - 1; x++)
            if (type[y * W + x] === from && where(x, y)) type[y * W + x] = to;
      },
      spring: (x, y, t) => springs.push({ x, y, t }),
      drain: (...box) => drains.push(box),
    });
    for (let x = 0; x < W; x++) type[x] = type[(H - 1) * W + x] = BED;
    for (let y = 0; y < H; y++) type[y * W] = type[y * W + W - 1] = BED;
    [portal.x, portal.y] = p.gate;
    oval(portal.x, portal.y, 13, 11, E);
    [keep.x, keep.y] = p.keep;
    keep.taken = false;
    oval(keep.x, keep.y, 6, 5, E);
    for (let k = 0; k < 40; k++) step(1, W - 2, 1, H - 2);
    [hero.x, hero.y] = p.start;
  }
  function generate(d: number) {
    seed = (Math.random() * 1e9) | 0;
    type.fill(E);
    life.fill(0);
    stamp.fill(0);
    for (let i = 0; i < N; i++) shade[i] = (Math.random() * 256) | 0;
    sprouts = [];
    springs = [];
    drains = [];
    if (places) {
      settle(places[d - 1]);
      hero.vx = hero.vy = hero.burn = 0;
      hero.dead = false;
      projs = [];
      parts = [];
      flashes = [];
      enemies = [];
      Object.assign(cam, camTarget());
      return;
    }
    // coarse cave CA: B5678/S45678 on a quarter-res grid
    const CW = Math.ceil(W / 4) + 1,
      CH = Math.ceil(H / 4) + 1;
    let g = new Uint8Array(CW * CH),
      g2 = new Uint8Array(CW * CH);
    const fill = 0.45 + Math.min(0.06, d * 0.01);
    for (let y = 0; y < CH; y++)
      for (let x = 0; x < CW; x++)
        g[y * CW + x] =
          x === 0 || y === 0 || x === CW - 1 || y === CH - 1 || rnd() < fill
            ? 1
            : 0;
    for (let it = 0; it < 5; it++) {
      for (let y = 0; y < CH; y++)
        for (let x = 0; x < CW; x++) {
          let n = 0;
          for (let yy = y - 1; yy <= y + 1; yy++)
            for (let xx = x - 1; xx <= x + 1; xx++)
              n +=
                xx < 0 || yy < 0 || xx >= CW || yy >= CH ? 1 : g[yy * CW + xx];
          g2[y * CW + x] = n >= 5 ? 1 : 0;
        }
      const t = g;
      g = g2;
      g2 = t;
    }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const jx = x / 4 + (vn(x * 0.09, y * 0.09) - 0.5) * 2.4,
          jy = y / 4 + (vn(x * 0.09 + 51, y * 0.09 + 17) - 0.5) * 2.4;
        const cx = Math.max(0, Math.min(CW - 1, Math.round(jx))),
          cy = Math.max(0, Math.min(CH - 1, Math.round(jy)));
        type[y * W + x] = g[cy * CW + cx] ? ROCK : E;
      }
    const tmp = new Uint8Array(N);
    for (let it = 0; it < 2; it++) {
      for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) {
          let n = 0;
          for (let yy = -1; yy <= 1; yy++)
            for (let xx = -1; xx <= 1; xx++)
              n += type[(y + yy) * W + x + xx] === ROCK ? 1 : 0;
          tmp[y * W + x] = n >= 5 ? ROCK : E;
        }
      for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) type[y * W + x] = tmp[y * W + x];
    }
    for (let x = 0; x < W; x++) {
      type[x] = BED;
      type[(H - 1) * W + x] = BED;
    }
    for (let y = 0; y < H; y++) {
      type[y * W] = BED;
      type[y * W + W - 1] = BED;
    }
    // main shaft (guaranteed route) and side tunnels
    let wx = W / 2,
      wy = 8;
    const ph = rnd() * 6,
      tx = 30 + rnd() * (W - 60);
    while (wy < H - 30) {
      carve(wx, wy, 4.5 + rnd() * 2.5, E);
      wy += 1.3;
      wx +=
        Math.sin(wy * 0.035 + ph) * 1.4 +
        (tx - wx) * 0.006 +
        (rnd() - 0.5) * 1.5;
      wx = Math.max(14, Math.min(W - 14, wx));
    }
    portal.x = Math.round(wx);
    portal.y = H - 26;
    for (let k = 0; k < 3 + d; k++) {
      let x = 20 + rnd() * (W - 40),
        y = 60 + rnd() * (H - 140),
        a = rnd() < 0.5 ? 0 : Math.PI;
      for (let s = 0; s < 120; s++) {
        carve(x, y, 3 + rnd() * 2, E);
        a += (rnd() - 0.5) * 0.5;
        x += Math.cos(a) * 1.4;
        y += Math.sin(a) * 0.6 + 0.15;
        if (x < 8 || x > W - 8 || y < 8 || y > H - 30) break;
      }
    }
    // veins inside rock
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (type[i] !== ROCK) continue;
        if (vn(x * 0.045 + 200, y * 0.045) > 0.7) type[i] = SAND;
        else if (y > 90 && vn(x * 0.07 + 400, y * 0.07 + 90) > 0.8 - d * 0.01)
          type[i] = POWDER;
        else if (vn(x * 0.3 + 800, y * 0.3 + 300) > 0.9) type[i] = GOLD;
      }
    // wooden bridges
    for (let k = 0; k < 14; k++) {
      const y = (40 + rnd() * (H - 80)) | 0,
        x = (10 + rnd() * (W - 20)) | 0;
      if (type[y * W + x] !== E) continue;
      let l = x,
        r = x;
      while (l > 1 && type[y * W + l - 1] === E && x - l < 60) l--;
      while (r < W - 2 && type[y * W + r + 1] === E && r - x < 60) r++;
      if (
        r - l < 8 ||
        r - l > 90 ||
        !solidT(type[y * W + l - 1]) ||
        !solidT(type[y * W + r + 1])
      )
        continue;
      for (let xx = l; xx <= r; xx++) {
        type[y * W + xx] = WOOD;
        if (type[(y + 1) * W + xx] === E) type[(y + 1) * W + xx] = WOOD;
      }
    }
    // pools, filled basin-first so they rest where they land
    const pools = 16 + d * 3;
    let placed = 0;
    for (let k = 0; k < pools * 4 && placed < pools; k++) {
      let x = (6 + rnd() * (W - 12)) | 0,
        y = (30 + rnd() * (H - 70)) | 0;
      if (type[y * W + x] !== E) continue;
      while (y < H - 3 && type[(y + 1) * W + x] === E) y++;
      if (y > H - 44 && Math.abs(x - portal.x) < 22) continue;
      const deep = y / H,
        r = rnd();
      let m = WATER;
      if (deep > 0.35 && r < 0.08 + d * 0.04 + deep * 0.1) m = LAVA;
      else if (deep > 0.25 && r < 0.24 + d * 0.04) m = ACID;
      else if (r < 0.45) m = OIL;
      const lvl = y - (2 + ((rnd() * 8) | 0)),
        cap = 120 + ((rnd() * 240) | 0);
      const q = [y * W + x];
      type[q[0]] = m;
      let c = 1,
        h = 0;
      while (h < q.length && c < cap) {
        const i = q[h++];
        for (let n = 0; n < 4; n++) {
          const j = i + NB[n];
          if (type[j] !== E || ((j / W) | 0) < lvl) continue;
          type[j] = m;
          q.push(j);
          if (++c >= cap) break;
        }
      }
      placed++;
    }
    // start chamber + platform, portal chamber + floor
    carve(W / 2, 14, 11, E);
    for (let y = 23; y <= 24; y++)
      for (let x = W / 2 - 8; x <= W / 2 + 2; x++) type[y * W + x] = WOOD;
    carve(portal.x, portal.y, 13, E);
    for (let dy = -15; dy <= 15; dy++)
      for (let dx = -15; dx <= 15; dx++) {
        if (dx * dx + dy * dy > 225 || dy < 8) continue;
        const x = portal.x + dx,
          y = portal.y + dy;
        if (x < 1 || x > W - 2 || y < 1 || y > H - 2) continue;
        type[y * W + x] = ROCK;
      }
    for (let i = 0; i < N; i++) {
      stamp[i] = 0;
      if (type[i] === FIRE) life[i] = 30;
    }
    for (let k = 0; k < 60; k++) step(1, W - 2, 1, H - 2);
    // hero
    hero.x = W / 2 - 2;
    hero.y = 16.99;
    hero.vx = hero.vy = 0;
    hero.burn = 0;
    hero.dead = false;
    hero.inv = 60;
    projs = [];
    parts = [];
    flashes = [];
    enemies = [];
    const n = 7 + d * 3;
    for (let t = 0; t < n * 40 && enemies.length < n; t++) {
      const x = 6 + rnd() * (W - 16),
        y = 50 + rnd() * (H - 90);
      if (Math.hypot(x - W / 2, y - 16) < 70) continue;
      if (collides(x, y, 4, 4) || !collides(x, y + 4, 4, 1)) continue;
      if (KIND[type[Math.floor(y + 2) * W + Math.floor(x + 2)]] === 3) continue;
      enemies.push(makeEnemy(x, y, rnd() < 0.15 + d * 0.1));
    }
    const t = camTarget();
    cam.x = t.x;
    cam.y = t.y;
  }

  function die() {
    state = "dead";
    hero.dead = true;
    for (let k = 0; k < 40; k++) {
      const a = rnd() * 6.283,
        s = 0.3 + rnd() * 1.6;
      spark(
        hero.x + 2,
        hero.y + 3,
        Math.cos(a) * s,
        Math.sin(a) * s - 0.8,
        30 + rnd() * 30,
        rnd() < 0.5 ? 126 : 238,
        rnd() < 0.5 ? 74 : 200,
        210,
        0.06,
      );
    }
    boom(8);
  }
  function nextDepth() {
    if (depth === gates) {
      state = "won";
      const end = places?.[depth - 1].end;
      if (end) {
        [hero.x, hero.y] = end;
        hero.vx = hero.vy = 0;
        Object.assign(cam, camTarget());
      }
      blip(880, 0.5, 0.08, "triangle");
      return;
    }
    depth++;
    hero.hp = Math.min(hero.max, hero.hp + 35);
    hero.mana = 100;
    hero.lev = 100;
    generate(depth);
    blip(660, 0.3, 0.05, "triangle");
  }
  function start() {
    if (state === "dead" || state === "won") {
      depth = 1;
      hero.hp = 100;
      hero.gold = 0;
      generate(1);
    }
    hero.mana = 100;
    hero.lev = 100;
    hero.cd = 0;
    state = "play";
  }
  function updateHero() {
    const h = hero;
    unstick(h);
    const ci = Math.floor(h.y + 3) * W + Math.floor(h.x + 2),
      liq = KIND[type[ci]] === 3;
    h.vx += (input.mx * 0.95 - h.vx) * (h.ground ? 0.35 : 0.12);
    if (input.up) {
      if (h.ground) h.vy = -2.1;
      else if (h.lev > 0) {
        h.vy -= 0.32;
        h.lev -= 0.75;
        if (h.vy < -1.6) h.vy = -1.6;
        if (rnd() < 0.6)
          spark(
            h.x + 1 + rnd() * 2,
            h.y + 6,
            (rnd() - 0.5) * 0.3,
            0.4 + rnd() * 0.4,
            14,
            190,
            140,
            255,
            0,
          );
      }
    }
    h.vy += liq ? 0.05 : 0.17;
    if (liq) {
      h.vy *= 0.9;
      h.vx *= 0.94;
      if (input.up) h.vy -= 0.12;
      else if (input.down) h.vy += 0.16;
    }
    if (h.vy > 3.2) h.vy = 3.2;
    moveBody(h);
    if ((h.ground || liq) && !input.up)
      h.lev = Math.min(100, h.lev + (liq ? 0.8 : 2.5));
    if (input.aiming) h.face = aim.x >= h.x + 2 ? 1 : -1;
    else if (input.mx) h.face = input.mx > 0 ? 1 : -1;
    h.mana = Math.min(100, h.mana + 0.42);
    if (h.cd > 0) h.cd--;
    if (h.inv > 0) h.inv--;
    if (h.hurtT > 0) h.hurtT--;
    envApply(h, true);
    if (h.hp <= 0) die();
  }
  function tick(width: number, height: number) {
    // Whole cells only: half a cell is no cell, and looking it up is slow.
    const VW = Math.ceil(width);
    const VH = Math.ceil(height);
    frameN++;
    view.w = VW;
    view.h = VH;
    if (!input.aiming) {
      aim.x = hero.x + 2 + hero.face * 30;
      aim.y = hero.y + 3;
    }
    const cx = Math.floor(cam.x - VW / 2),
      cy = Math.floor(cam.y - VH / 2);
    const x0 = Math.max(1, cx - 48),
      x1 = Math.min(W - 2, cx + VW + 48),
      y0 = Math.max(1, cy - 60),
      y1 = Math.min(H - 2, cy + VH + 60);
    step(x0, x1, y0, y1);
    flow(x0, x1, y0, y1);
    growAll();
    if (state === "play") {
      updateHero();
      if (
        !keep.taken &&
        Math.hypot(hero.x + 2 - keep.x, hero.y + 3 - keep.y) < 8
      ) {
        keep.taken = true;
        blip(990, 0.4, 0.06, "triangle");
      }
      if (state === "play" && input.fire) cast();
      const dx = hero.x + 2 - portal.x,
        dy = hero.y + 3 - portal.y;
      if (state === "play" && dx * dx + dy * dy < 40) nextDepth();
    } else if (state === "title") {
      hero.vx *= 0.8;
      hero.vy = Math.min(3, hero.vy + 0.17);
      unstick(hero);
      moveBody(hero);
    }
    updateEnemies(x0 - 10, x1 + 10, y0 - 10, y1 + 10);
    updateProjs();
    updateParts();
    for (const f of flashes) f.t--;
    flashes = flashes.filter((f) => f.t > 0);
    const t = camTarget();
    cam.x += (t.x - cam.x) * 0.14;
    cam.y += (t.y - cam.y) * 0.14;
    shake *= 0.86;
    hurtFx *= 0.93;
  }

  function camTarget() {
    return {
      x: Math.max(view.w * 0.3, Math.min(W - view.w * 0.3, hero.x + 2)),
      y: Math.max(
        view.h * (view.h > view.w ? 0.24 : 0.42),
        Math.min(H - view.h * 0.32, hero.y + 3),
      ),
    };
  }

  /** Lets something fall into the world around a point, wherever there is room. */
  function pour(
    t: number,
    count: number,
    cx: number,
    cy: number,
    spread: number,
  ) {
    let left = count;
    for (let tries = 0; left > 0 && tries < count * 6; tries++) {
      const x = Math.round(cx + (rnd() - 0.5) * spread * 2),
        y = Math.round(cy + (rnd() - 0.5) * spread * 0.5);
      if (x < 2 || x > W - 3 || y < 2 || y > H - 3 || type[y * W + x] !== E)
        continue;
      if (
        x >= hero.x - 1 &&
        x <= hero.x + hero.w &&
        y >= hero.y - 1 &&
        y <= hero.y + hero.h
      )
        continue;
      put(y * W + x, t);
      left--;
    }
    return count - left;
  }
  /** Digs towards the gate, a wish's worth at a time. */
  function tunnel(length: number) {
    let x = hero.x + 2;
    let y = hero.y + 4;
    for (let n = 0; n < length; n++) {
      const d = Math.hypot(portal.x - x, portal.y - y);
      if (d < 2) return;
      x += (portal.x - x) / d + Math.sin(n * 0.12) * 0.5;
      y += (portal.y - y) / d;
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          const i = Math.round(y + dy) * W + Math.round(x + dx);
          if (dx * dx + dy * dy > 17 || i < 0 || i >= N) continue;
          const u = type[i];
          if (u !== BED && u !== GOLD && KIND[u] !== 0) type[i] = E;
        }
      if (n % 3 === 0)
        spark(x, y, (rnd() - 0.5) * 2, -rnd(), 30, 200, 170, 255, 0.04);
    }
  }
  generate(depth);
  return {
    gates,
    tools,
    keep,
    type,
    life,
    shade,
    hero,
    portal,
    cam,
    aim,
    input,
    tick,
    start,
    pour,
    tunnel,
    explode,
    hush() {
      void AC?.close();
      AC = null;
    },
    initAudio,
    select(i: number) {
      cur = (i + tools.length) % tools.length;
    },
    get spell() {
      return cur;
    },
    get place() {
      return places?.[depth - 1];
    },
    get state() {
      return state;
    },
    get depth() {
      return depth;
    },
    get frame() {
      return frameN;
    },
    get shake() {
      return shake;
    },
    get hurtFx() {
      return hurtFx;
    },
    get enemies() {
      return enemies;
    },
    get shots() {
      return projs;
    },
    get parts() {
      return parts;
    },
    get flashes() {
      return flashes;
    },
  };
}
export type Cave = ReturnType<typeof createCave>;
