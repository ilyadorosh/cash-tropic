import {
  AIR,
  BLACK,
  CARROT,
  BEET,
  GLASS,
  GRASS,
  HOT,
  HUMUS,
  LEAF,
  PALE,
  PETAL,
  PLANK,
  PLOUGH,
  PURPLE,
  ROAD,
  ROSE,
  SEED,
  SKIN,
  SOIL,
  SPROUT,
  STONE,
  TIMBER,
  TOMATO,
  WHITE,
  WOOD,
} from "../engine/matter";
import { builder } from "./town";

/**
 * The garlic land. So the fields between Nuremberg, Fürth and Erlangen are
 * called, and here they lie between the three as well. What grows is as large
 * as a house, and along the river the ground is cut open like a page in an old
 * book about plants: leaves above, and below whatever they are up to.
 */
export const FIELD = { x0: 332, cut: 366, z0: 246, z1: 318, y: 54, low: 40 };
export const BRIDGE = { x0: 372, x1: 395, z: 285 };
/** The iron pot, in the middle of it all. */
export const POT = { x: 349, z: 282 };

const ease = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** The middle of the river, on this stretch. */
const mid = (z: number) =>
  z < 270 ? 408 - ((z - 232) * 24) / 38 : 384 + ((z - 270) * 4) / 60;

const near = (x: number, z: number) =>
  z > 230 && z < 336 && x > 326 && x < mid(z);
/** Nothing grows wild here, nor over there, or you would see only trees. */
export const sown = (x: number, z: number) =>
  near(x, z) || (x > 326 && x < 424 && z > 256 && z < 314);

/** A hill for the field, and a wall of earth where the knife went through. */
export function cliff(x: number, z: number, h: number) {
  const { x0, cut, z0, z1, y, low } = FIELD;
  if (!near(x, z)) return h;
  if (x < cut) {
    const far = Math.hypot(
      Math.max(x0 + 12 - x, 0),
      Math.max(z0 + 5 - z, 0, z - z1 + 5),
    );
    return h + (y - h) * ease(15, 0, far);
  }
  const way = low + Math.max(z0 - z, z - z1, 0) * 0.75;
  // The corner between the river and the bend of the road stays as it was.
  const keep = ease(0, 12, Math.min(x - 374, z0 + 10 - z));
  return h < way ? h : way + (h - way) * keep;
}

type Spot = [u: number, y: number, w: number];
/** u: along the cut, y: up from the grass, w: into the hill. */
interface Pen {
  dot(u: number, y: number, w: number, m: number): void;
  /** A ball, or an egg. `m` may look at how far out it is, from 0 to 1. */
  ball(
    at: Spot,
    r: number | Spot,
    m: number | ((far: number, u: number, y: number, w: number) => number),
  ): void;
  line(way: Spot[], m: number, r?: number): void;
  /** The same ball, but the knife went through all of it. */
  half: Pen["ball"];
}

function pen(
  set: (x: number, y: number, z: number, m: number) => void,
  x0: number,
  y0: number,
  z0: number,
  /** From here on nothing is left of what lies in the ground. */
  cut = Infinity,
): Pen {
  const dot = (u: number, y: number, w: number, m: number) => {
    const x = x0 - Math.round(w);
    const h = Math.round(y);
    if (m && !(h < 0 && x >= cut)) set(x, y0 + h, z0 + Math.round(u), m);
  };
  const ball = (
    [cu, cy, cw]: Spot,
    size: number | Spot,
    m: Parameters<Pen["ball"]>[2],
    from = -Infinity,
  ) => {
    const [a, b, c] = typeof size === "number" ? [size, size, size] : size;
    for (let w = Math.max(from, Math.ceil(cw - c)); w <= cw + c; w++)
      for (let y = Math.ceil(cy - b); y <= cy + b; y++)
        for (let u = Math.ceil(cu - a); u <= cu + a; u++) {
          const far = Math.hypot((u - cu) / a, (y - cy) / b, (w - cw) / c);
          if (far <= 1)
            dot(
              u,
              y,
              w,
              typeof m === "number" ? m : m(far, u - cu, y - cy, w - cw),
            );
        }
  };
  const line: Pen["line"] = (way, m, r = 0) => {
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]];
      const n = Math.ceil(Math.hypot(...a.map((v, k) => b[k] - v)) * 2);
      for (let k = 0; k <= n; k++) {
        const p = a.map((v, j) => v + ((b[j] - v) * k) / n) as Spot;
        if (r) ball(p, r, m);
        else dot(...p, m);
      }
    }
  };
  return { dot, ball, line, half: (at, r, m) => ball(at, r, m, 0) };
}

const TURN = Math.PI * 2;
const around = (n: number, f: (a: number, b: number, k: number) => void) => {
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.35) / n) * TURN;
    f(Math.cos(a), Math.sin(a), k);
  }
};
/** Thin roots, like an old beard. */
const beard = ({ line }: Pen, y: number, wide: number, deep: number, n = 5) => {
  for (let k = 0; k < n; k++) {
    const a = (k / (n - 1)) * 2 - 1;
    line(
      [
        [a * wide * 0.3, y, 0],
        [a * wide * 0.75, y - deep * 0.45, k % 2],
        [a * wide, y - deep * (1 - a * a * 0.35), k % 3],
      ],
      PALE,
    );
  }
};
/** A leaf on a stalk: it goes up, out, and then hangs over. */
const blade = (
  { line, dot }: Pen,
  [u, y, w]: Spot,
  [du, dw]: [number, number],
  tall: number,
  long: number,
  wide: number,
  stalk = SPROUT,
  leaf = LEAF,
) => {
  const tip: Spot = [u + du * long * 0.5, y + tall, w + dw * long * 0.5];
  line([[u, y, w], [u + du, y + tall * 0.55, w + dw], tip], stalk);
  for (let t = 0; t <= 1; t += 0.5 / long)
    for (let s = -wide; s <= wide; s += 0.5) {
      const half = wide * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08));
      if (Math.abs(s) > half) continue;
      const out = long * (0.5 + t * 0.75);
      dot(
        u + du * out - dw * s,
        y + tall + Math.sin(t * 2.6) * 1.6 - Math.abs(s) * 0.25,
        w + dw * out + du * s,
        Math.abs(s) < 0.3 && t < 0.8 ? stalk : leaf,
      );
    }
};

// ── Below the ground ────────────────────────────────────────────────────────

/** A root: a larder for the second year. */
const carrot = (p: Pen) => {
  for (let y = 1; y > -13; y--) {
    const r = y > 0 ? 1.8 : 3.5 * (1 + y / 14) ** 0.85 + 0.35;
    p.half([0, y, 0], [r, 0.9, r], (far) => (far < 0.42 ? PETAL : CARROT));
  }
  for (const [s, y] of [
    [1, -4],
    [-1, -6],
    [1, -9],
    [-1, -10],
  ])
    p.line(
      [
        [s, y, 0],
        [s * 5, y - 1.5, 0],
      ],
      SKIN,
    );
  p.line(
    [
      [0, -12, 0],
      [0.6, -14, 0],
    ],
    CARROT,
  );
  around(8, (a, b, k) => {
    const out = k % 2 ? 4.6 : 3;
    const top = k % 2 ? 9 : 11.5;
    p.line(
      [
        [a * 0.6, 1, b * 0.6],
        [a * out * 0.45, top * 0.55, b * out * 0.45],
        [a * out, top, b * out],
      ],
      SPROUT,
    );
    // Feathers, shorter towards the tip.
    for (let t = 0.4; t <= 1; t += 0.15) {
      const wide = (1.15 - t) * 3.4;
      const [u, w] = [a * out * t, b * out * t];
      p.line(
        [
          [u - b * wide, top * t + 0.6, w + a * wide],
          [u, top * t, w],
          [u + b * wide, top * t + 0.6, w - a * wide],
        ],
        LEAF,
      );
    }
  });
};

/** Root and stem in one. Year rings, all of them from one summer. */
const beet = (p: Pen) => {
  p.line(
    [
      [0, -6, 0],
      [0.5, -10, 0],
      [0, -14, 0],
    ],
    BEET,
    0.8,
  );
  p.half([0, -3, 0], 4.5, (far) => (Math.round(far * 4.5) % 2 ? BEET : PURPLE));
  p.line(
    [
      [1, -8, 0],
      [4, -10, 0],
    ],
    SKIN,
  );
  p.line(
    [
      [-1, -9, 0],
      [-4, -12, 0],
    ],
    SKIN,
  );
  around(8, (a, b, k) =>
    blade(
      p,
      [a, 1, b],
      [a, b],
      k % 2 ? 5 : 7.5,
      4.2,
      k % 2 ? 1.6 : 2,
      PURPLE,
      LEAF,
    ),
  );
};

/** Not a root: a stem that went down, and its eyes are buds. */
const potato = (p: Pen) => {
  const stem: Spot[] = [
    [0, 8, 1],
    [0, -3, 0],
  ];
  p.line(stem, SPROUT, 0.7);
  for (const [u, y, a, b] of [
    [-3.6, -4.4, 2.9, 2.2],
    [3.6, -6.2, 3.2, 2.3],
    [-2.2, -10.6, 3.2, 2.3],
    [3.8, -11.4, 1.8, 1.4],
  ] as const) {
    p.line(
      [
        [0, -2.5, 0],
        [u * 0.45, y * 0.55, 0],
        [u, y, 0],
      ],
      SKIN,
    );
    p.ball([u, y, 0], [a, b, a], (far) => (far > 0.66 ? SKIN : PALE));
  }
  for (const [u, y, w, r] of [
    [-3, 4, 1, 2.2],
    [3, 5, 2, 2.3],
    [0, 7.5, 0, 2.5],
    [-2, 8, 4, 2],
    [1.5, 4, -2, 1.9],
  ]) {
    p.line(
      [
        [0, y - 2.5, 1],
        [u, y, w],
      ],
      SPROUT,
    );
    p.ball([u, y, w], [r, r * 0.7, r], LEAF);
  }
  for (const [u, y, w] of [
    [-3.4, 7, 0],
    [0, 10, 0],
    [3, 8, 1],
  ] as Spot[]) {
    p.ball([u, y, w], [1.5, 0.6, 1.5], PALE);
    p.dot(u, y + 1, w, PETAL);
  }
};

/** Leaves, packed tight, each around the next. */
const onion = (p: Pen) => {
  beard(p, -6, 4, 6.5);
  p.line(
    [
      [0, 3, 0],
      [0, 0, 0],
    ],
    SPROUT,
    1.1,
  );
  p.half([0, -2.6, 0], [4.6, 4.1, 4.6], (far) =>
    far > 0.88 ? SKIN : Math.round(far * 4.6) % 2 ? PALE : PURPLE,
  );
  p.dot(0, -3, 0, SPROUT);
  p.dot(0, -2, 0, SPROUT);
  for (const [a, b, top] of [
    [-1, 0.2, 9],
    [1, -0.3, 8],
    [-0.5, 1, 11],
    [0.6, 1, 10],
  ])
    p.line(
      [
        [a * 0.5, 2, b * 0.5],
        [a * 1.8, top * 0.6, b * 1.8],
        [a * 4, top, b * 4],
        [a * 5, top - 1.5, b * 5],
      ],
      SPROUT,
      0.7,
    );
  p.line(
    [
      [0, 2, 0],
      [0, 13, 0],
    ],
    SPROUT,
  );
  p.ball([0, 14.5, 0], 2.9, (far, u, y, w) =>
    (Math.round(u) + Math.round(y) + Math.round(w)) % 2 ? PALE : PURPLE,
  );
};

/** Buds again. Each of them wants to be a plant. */
const garlic = (p: Pen) => {
  beard(p, -5.5, 3.6, 6);
  p.half([0, -2.4, 0], [4.7, 3.6, 4.7], PALE);
  around(6, (a, b) =>
    p.ball([a * 2.5, -2.7, b * 2.5], [1.5, 2.5, 1.5], (far) =>
      far > 0.62 ? PURPLE : PALE,
    ),
  );
  for (const s of [-1, 1])
    p.ball([s * 2.4, -2.7, 0], [1.9, 2.9, 1.5], (far) =>
      far > 0.68 ? PURPLE : PALE,
    );
  p.line(
    [
      [0, -5, 0],
      [0, 9, 0],
    ],
    SPROUT,
    0.6,
  );
  for (const [s, y, w] of [
    [-1, 2, 0.4],
    [1, 4, -0.3],
    [-1, 6, -0.4],
    [1, 8, 0.4],
  ])
    p.line(
      [
        [0, y, 0],
        [s * 2.4, y + 3.4, w * 3],
        [s * 4.6, y + 3.6, w * 5],
        [s * 5.8, y + 1.6, w * 6],
      ],
      LEAF,
      0.6,
    );
  // The flower makes a loop before it opens.
  const loop: Spot[] = [];
  for (let a = 0; a <= 1.35; a += 0.06)
    loop.push([
      2.3 - 2.3 * Math.cos(a * TURN),
      11 + 2.4 * Math.sin(a * TURN),
      -a,
    ]);
  p.line([[0, 9, 0], ...loop], SPROUT);
  p.ball(loop[loop.length - 1], [1, 1.5, 1], PALE);
};

/** At its roots live bacteria that catch nitrogen out of the air. */
const pea = (p: Pen) => {
  for (const s of [-1, 1])
    p.line(
      [
        [s * 3.6, 0, 1],
        [0, 14, 1],
      ],
      WOOD,
    );
  for (const [u, y] of [
    [0, -12],
    [4, -9],
    [-4, -8],
    [3, -4],
    [-3.4, -4],
  ]) {
    p.line(
      [
        [0, 0, 0],
        [u * 0.4, y * 0.45, 0],
        [u, y, 0],
      ],
      PALE,
    );
    for (const t of [0.5, 0.95])
      p.ball([u * t + 0.6, y * t, 0], [1, 1, 1], PURPLE);
  }
  const vine: Spot[] = [];
  for (let y = 0; y <= 13; y += 0.4) {
    const r = 3.4 * (1 - y / 15);
    vine.push([Math.cos(y * 1.3) * r, y, 1 + Math.sin(y * 1.3) * r]);
  }
  p.line(vine, SPROUT);
  vine.forEach(([u, y, w], i) => {
    if (i % 3 === 1)
      p.ball([u * 1.25, y, w > 1 ? w + 0.8 : w - 0.8], [1.6, 0.9, 1.3], LEAF);
  });
  p.ball([-2.5, 11, -0.5], 1.1, PALE);
  p.ball([2, 9, -1.5], 1.1, PURPLE);
  // One pod is open.
  p.ball([0, 4.5, -2.5], [4.6, 1.9, 1], (_, u, y) =>
    Math.abs(y) < 1 && Math.abs(u) < 4 ? (Math.round(u) % 2 ? LEAF : 0) : LEAF,
  );
  for (const u of [-3, -1, 1, 3]) p.ball([u, 4.5, -3], [0.9, 1, 0.9], SPROUT);
};

/** One head, and hundreds of flowers. It looks east, where the sun comes up. */
const sunflower = (p: Pen) => {
  p.line(
    [
      [0, -1, 0],
      [0, -7, 0],
      [0.6, -14, 0],
    ],
    SKIN,
    0.9,
  );
  for (const [s, y] of [
    [1, -3],
    [-1, -4],
    [1, -7],
    [-1, -9],
  ])
    p.line(
      [
        [0, y, 0],
        [s * 3, y - 1, 0],
        [s * 4.4, y - 3.4, 0],
      ],
      PALE,
    );
  p.line(
    [
      [0, 0, 1],
      [0, 15, 1],
      [0, 17, 0],
    ],
    SPROUT,
    0.8,
  );
  blade(p, [0, 4, 1], [0.95, -0.3], 1.5, 4.4, 1.9);
  blade(p, [0, 7, 1], [-0.95, -0.3], 1.5, 4.4, 1.9);
  blade(p, [0, 11, 1], [0.9, 0.4], 1, 3.6, 1.6);
  for (let y = -6; y <= 6; y++)
    for (let u = -6; u <= 6; u++) {
      const r = Math.hypot(u, y);
      const a = Math.atan2(y, u);
      if (r < 4.8) p.dot(u, 18 + y, 0, LEAF);
      if (r < 3.3)
        p.dot(
          u,
          18 + y,
          -1,
          // Two families of spirals.
          Math.sin(a * 5 + r * 2.4) * Math.sin(a * 8 - r * 2.4) > 0.25
            ? SKIN
            : SEED,
        );
      else if (r < 4.9 + 0.9 * Math.sin(a * 12)) p.dot(u, 18 + y, -1, PETAL);
    }
};

/** The threads are the fungus. What you see is only its fruit. */
const mushroom = (p: Pen) => {
  const net = (u: number, y: number, a: number, long: number, n: number) => {
    const to: Spot = [u + Math.cos(a) * long, y + Math.sin(a) * long, n % 2];
    if (to[1] > -1.4) to[1] = -1.4;
    p.line([[u, y, 0], to], PALE);
    if (n > 0)
      for (const s of [-0.55, 0.5])
        net(to[0], to[1], a + s, long * 0.74, n - 1);
  };
  for (const a of [-0.5, -1.3, -2, -2.8]) net(0, -1, a, 3.4, 1);
  const one = (u: number, w: number, r: number, tall: number) => {
    p.line(
      [
        [u, -1, w],
        [u, tall, w],
      ],
      PALE,
      r * 0.36,
    );
    p.ball([u, tall, w], [r, r * 0.8, r], (far, _u, y) =>
      y < -0.5 ? 0 : y < 0.5 ? (far > 0.9 ? SKIN : PURPLE) : SKIN,
    );
  };
  one(-0.5, 0, 4, 4);
  one(3.6, -1, 2, 2);
  one(-4, 2, 1.7, 1);
};

const walnut = (p: Pen) => {
  for (const [u, y] of [
    [6, -6],
    [-6, -5],
    [3, -12],
    [-3.4, -13],
    [0, -14],
  ])
    p.line(
      [
        [0, 0, 1],
        [u * 0.5, y * 0.3, 0],
        [u, y, 0],
      ],
      WOOD,
      0.7,
    );
  p.line(
    [
      [0, 0, 1],
      [0.4, 11, 2],
    ],
    WOOD,
    1.6,
  );
  p.ball([0, 15, 2], [7, 5.4, 6], (far, u, y, w) =>
    far > 0.7 && Math.sin(u * 2.1 + w * 1.7) * Math.cos(y * 1.9 + w) > 0.55
      ? 0
      : LEAF,
  );
  for (const [u, w] of [
    [-3, 4],
    [3, 4],
    [4, 0],
    [-4, 0],
  ])
    p.line(
      [
        [0, 8, 2],
        [u, 13, w],
      ],
      WOOD,
    );
  // Green husks. One of them is open already.
  for (const [u, y, w] of [
    [-5, 10, -1],
    [4.5, 10, -2],
    [0, 9.6, -3.5],
  ] as Spot[])
    p.ball([u, y, w], 1.5, u ? SPROUT : SKIN);
};

// ── On the hill ─────────────────────────────────────────────────────────────

/** A stem that swelled up. */
const kohlrabi = (p: Pen) => {
  p.line(
    [
      [0, -4, 0],
      [0, 2, 0],
    ],
    PALE,
    0.8,
  );
  p.ball([0, 4, 0], [3.9, 3.5, 3.9], (far, u, _y, w) =>
    far > 0.8 && (Math.round(u) * 2 + Math.round(w)) % 5 === 0 ? PALE : SPROUT,
  );
  around(7, (a, b, k) =>
    blade(p, [a * 2.4, 5 + (k % 2), b * 2.4], [a, b], 4.5 + (k % 3), 3.6, 1.7),
  );
};
/** A leaf that never closes, and turns sweet in the frost. */
const kale = (p: Pen) => {
  p.line(
    [
      [0, -3, 0],
      [0, 5, 0],
    ],
    SPROUT,
    0.9,
  );
  for (const [n, y, long, tall] of [
    [9, 1.5, 4.6, 2.4],
    [7, 3.5, 4, 4],
    [5, 5, 2.8, 5],
  ])
    around(n, (a, b, k) => {
      for (let t = 0; t <= 1; t += 0.12) {
        const out = long * t * 1.25;
        const up = y + tall * Math.sin(t * 2.1);
        const curl = Math.sin(t * 19 + k * 2) * 0.9;
        const wide = 0.5 + 1.9 * Math.sin(t * 2.9);
        for (let s = -wide; s <= wide; s += 0.6)
          p.dot(
            a * out - b * s,
            up + (Math.abs(s) > wide - 0.7 ? curl : 0),
            b * out + a * s,
            Math.abs(s) < 0.3 ? SPROUT : LEAF,
          );
      }
    });
};
/** One giant bud that never opens. */
const cabbage = (p: Pen) => {
  around(8, (a, b, k) =>
    blade(p, [a * 1.5, 0, b * 1.5], [a, b], 1.5 + (k % 2), 4.6, 2.3, PALE),
  );
  p.ball([0, 3.6, 0], [4.2, 3.9, 4.2], (_, u, y, w) =>
    Math.abs(Math.sin(Math.atan2(w, u) * 3 + y * 0.35)) < 0.16 && y > -2
      ? PALE
      : SPROUT,
  );
};
/** Flowers that haven't opened yet. */
const broccoli = (p: Pen) => {
  p.line(
    [
      [0, -2, 0],
      [0, 5, 0],
    ],
    SPROUT,
    1.9,
  );
  const head = (u: number, y: number, w: number, r: number) => {
    p.line(
      [
        [0, 3, 0],
        [u, y, w],
      ],
      SPROUT,
      0.9,
    );
    p.ball([u, y, w], [r, r * 0.85, r], (far, du, dy, dw) =>
      dy < -r * 0.45
        ? 0
        : far > 0.7 &&
            (Math.round(du) * 3 + Math.round(dw) * 5 + Math.round(dy)) % 4 === 0
          ? SPROUT
          : LEAF,
    );
  };
  around(6, (a, b, k) => head(a * 3.7, 7 + (k % 2) * 0.8, b * 3.7, 2.5));
  head(0, 9.4, 0, 3.2);
  p.dot(2, 12, 1, PETAL);
  p.dot(-1, 13, -1, PETAL);
  around(5, (a, b) => blade(p, [a * 1.6, 1, b * 1.6], [a, b], 2, 4, 1.4));
};
/** To a botanist it is a berry. */
const pumpkin = (p: Pen) => {
  p.ball([0, 3.8, 0], [5.6, 4.3, 5.6], (far, u, _y, w) => {
    const rib = Math.cos(Math.atan2(w, u) * 9);
    if (far > 0.86 && rib < -0.72) return 0;
    return rib > 0.2 ? CARROT : PETAL;
  });
  p.line(
    [
      [0, 7, 0],
      [0.5, 9.5, 0],
      [1.8, 10.5, 0.6],
    ],
    SPROUT,
    0.8,
  );
  const vine: Spot[] = [
    [5, 0, 0],
    [7.5, 0, 3],
    [7, 0, 7],
    [3, 0, 8.5],
    [-2, 0, 8],
  ];
  p.line(vine, SPROUT);
  vine.slice(1).forEach(([u, , w], i) => {
    p.line(
      [
        [u, 0, w],
        [u, 2, w],
      ],
      SPROUT,
    );
    p.ball([u, 2.4, w], [2, 0.7, 2], i === 2 ? PETAL : LEAF);
  });
};
/** A berry too, and a cousin of the potato. */
const tomato = (p: Pen) => {
  p.line(
    [
      [0, -2, 0],
      [0, 8, 0],
    ],
    SPROUT,
  );
  for (const [u, y, w] of [
    [1.6, 2, 0.5],
    [-1.6, 3.6, -0.4],
    [0.6, 5.2, 1.4],
    [-0.8, 6.6, -1.2],
  ]) {
    p.ball([-u * 1.3, y + 1, -w * 1.3], [1.4, 0.8, 1.4], LEAF);
    p.ball([u, y, w], 1.25, y > 6 ? PETAL : TOMATO);
  }
};

/** From the village end to the tree, what you walk past below the field. */
export const CUT: Array<[id: string, z: number, draw: (p: Pen) => void]> = [
  ["sunflower", 251, sunflower],
  ["pea", 259, pea],
  ["beet", 268, beet],
  ["garlic", 277, garlic],
  ["carrot", 285, carrot],
  ["onion", 293, onion],
  ["potato", 302, potato],
  ["mushroom", 311, mushroom],
];
/** And what stands on it. */
export const HILL: Array<
  [id: string, x: number, z: number, draw: (p: Pen) => void]
> = [
  ["kohlrabi", 343, 272, kohlrabi],
  ["kale", 354, 273, kale],
  ["cabbage", 343, 292, cabbage],
  ["broccoli", 354, 293, broccoli],
  ["pumpkin", 344, 307, pumpkin],
  ["walnut", 337, 255, walnut],
];
/** Glass over the tomatoes, as on so many fields here. */
export const GLASSHOUSE = { x: 346, z: 250, w: 11, d: 16 };

const wave = (z: number) => Math.sin(z * 0.31) + Math.sin(z * 0.83 + 1);

export function field(cells: Uint8Array, high: Uint8Array) {
  const { ground, set } = builder(cells, high);
  const { cut, z0, z1, low } = FIELD;
  // Boards, not stones: on those every car would take the garden as a shortcut.
  const path = (x: number, z: number, m = PLANK) =>
    set(x, ground(x, z) - 1, z, m);

  // The wall of earth: dark on top, where everything lives, lighter below.
  for (let z = z0 - 14; z < z1 + 15; z++)
    for (let x = cut - 9; x < cut; x++) {
      const h = ground(x, z);
      for (let y = low - 2; y < h - 1; y++)
        set(x, y, z, y > h - 11 - Math.round(1.5 * wave(z)) ? HUMUS : SOIL);
    }
  // Those who dig here day and night.
  for (const [z, y] of [
    [297, -3],
    [272, -6],
    [255, -2],
  ])
    for (let k = 0; k < 5; k++)
      set(cut - 1, FIELD.y + y + (((k + 1) >> 1) & 1), z + k, ROSE);
  // Around it: down to the river, along the wall, and up again.
  for (let z = z0 - 13; z <= z1 + 13; z++)
    for (let x = cut + 2; x < cut + 5; x++) path(x, z);
  for (let x = 325; x < cut + 5; x++)
    for (let k = 0; k < 3; k++) {
      path(x, z0 - 13 + k);
      path(x, z1 + 11 + k);
      if (x < cut - 2) path(x, 281 + k);
    }
  // A bridge from the other bank, where you can see all of it at once.
  const { x0: from, x1: to, z: along } = BRIDGE;
  for (let x = from; x <= to + 7; x++)
    for (let z = along - 1; z <= along + 1; z++) {
      const top = low + Math.max(0, Math.min(6, x - to));
      for (let y = top; y < ground(x, z); y++) set(x, y, z, AIR);
      if (x > to || x % 5 === 0)
        for (let y = ground(x, z); y < top; y++) set(x, y, z, STONE);
      set(x, top - 1, z, x > to ? STONE : TIMBER);
    }

  // Furrows, and something small in every second one.
  for (let z = z0 + 1; z < z1; z++)
    for (let x = 334; x < cut - 6; x++) {
      if (z > 278 && z < 287) continue;
      if (z < 268 && x < 360) continue;
      const row = (x - 334) % 4;
      if (row > 1) continue;
      path(x, z, PLOUGH);
      if (row || z % 3) continue;
      const g = ground(x, z);
      set(x, g, z, (x - 334) % 8 ? LEAF : SPROUT);
    }

  const grow = (x: number, y: number, z: number, edge?: number) =>
    pen(set, x, y, z, edge);
  for (const [, z, draw] of CUT) draw(grow(cut - 1, FIELD.y, z, cut));
  for (const [, x, z, draw] of HILL) {
    const g = ground(x, z);
    // Room for it, so that no furrow runs through a cabbage.
    for (let b = -6; b <= 6; b++)
      for (let a = -6; a <= 6; a++)
        if (a * a + b * b < 42) {
          const h = ground(x + a, z + b);
          set(x + a, h, z + b, AIR);
          if (z + b < 281 || z + b > 283) path(x + a, z + b, GRASS);
        }
    draw(grow(x, g, z));
  }

  // The glasshouse.
  const g = GLASSHOUSE;
  const floor = ground(g.x + 5, g.z + 8);
  for (let z = 0; z < g.d; z++)
    for (let x = 0; x < g.w; x++) {
      const edge = x === 0 || x === g.w - 1;
      const end = z === 0 || z === g.d - 1;
      const roof = 6 + Math.min(x, g.w - 1 - x);
      for (let y = ground(g.x + x, g.z + z); y < floor; y++)
        set(g.x + x, y, g.z + z, SOIL);
      for (let y = floor; y < ground(g.x + x, g.z + z); y++)
        set(g.x + x, y, g.z + z, AIR);
      set(g.x + x, floor - 1, g.z + z, x === 5 ? ROAD : PLOUGH);
      for (let y = 0; y <= roof; y++) {
        const shell = y === roof || (edge && y < roof) || end;
        if (!shell || (end && Math.abs(x - 5) < 2 && y < 4)) continue;
        const rib = z % 5 === 0 || y === 0 || (end && x % 5 === 0);
        set(g.x + x, floor + y, g.z + z, rib ? WHITE : GLASS);
      }
    }
  for (const z of [3, 8, 12])
    for (const x of [2.5, 7.5])
      tomato(grow(Math.round(g.x + x), floor, g.z + z));

  // The pot, on three stones and a fire.
  const y = ground(POT.x, POT.z);
  for (let b = -5; b <= 5; b++)
    for (let a = -5; a <= 5; a++) {
      const r = Math.hypot(a, b);
      if (r > 5.4) continue;
      path(POT.x + a, POT.z + b, ROAD);
      for (let j = ground(POT.x + a, POT.z + b); j < y; j++)
        set(POT.x + a, j, POT.z + b, ROAD);
      if (r < 1.6) set(POT.x + a, y, POT.z + b, HOT);
      if (r < 3.3 && r > 2.3 && (a * b === 0 || Math.abs(a) === Math.abs(b)))
        set(POT.x + a, y, POT.z + b, BLACK);
      if (r < 3.4) set(POT.x + a, y + 1, POT.z + b, BLACK);
      for (let j = 2; j < 5; j++)
        if (r < 4.1 && r > 2.9) set(POT.x + a, y + j, POT.z + b, BLACK);
        else if (r <= 2.9 && j < 4)
          set(
            POT.x + a,
            y + j,
            POT.z + b,
            j < 3
              ? CARROT
              : [CARROT, PETAL, CARROT, LEAF, CARROT, TOMATO, PALE][
                  (a * 3 + b * 5 + 40) % 7
                ],
          );
    }
}
