import {
  E,
  GOLD,
  LEAF,
  OIL,
  type Place,
  POWDER,
  ROCK,
  SAND,
  W,
  WATER,
  WOOD,
} from "./sim";

const wave = (x: number, long: number, high: number, from = 0) =>
  Math.sin(x / long + from) * high;
const mix = (a: number, b: number, t: number) =>
  a + (b - a) * Math.max(0, Math.min(1, t));

/** The river bank in Kyiv: high on the right side of the Dnipro. */
const bank = (x: number) =>
  Math.round(96 + wave(x, 26, 2) + mix(0, 62, (x - 214) / 52));
/** Odesa goes down to the sea in steps. */
const steps = (x: number) =>
  Math.round(96 + 3 * Math.floor(mix(0, 14, (x - 112) / 98)));

/**
 * Five places in Ukraine, one summer around 2011, from the mountains to the
 * sea. What is said here is true, or says that it is a legend.
 */
export const UKRAINE: Place[] = [
  {
    id: "truskavets",
    name: "Truskavets",
    local: "Трускавець",
    hello:
      "A spa town at the foot of the Carpathians. Its water, Naftusia, smells of oil, and people come from far away to drink it.",
    keepsake: {
      icon: "🫖",
      name: "a cup with a spout",
      story:
        "You sip Naftusia, you never gulp it. Fresh from the spring, because it changes within hours.",
    },
    edge: (x) => Math.round(98 + wave(x, 21, 5) + wave(x, 57, 6, 2)),
    start: [70, 84],
    gate: [236, 446],
    keep: [52, 392],
    tones: {
      [ROCK]: [112, 96, 74],
      [SAND]: [164, 136, 92],
      13: [70, 60, 50],
    },
    wall: 0x5c4c3a,
    dig(k) {
      k.swap(ROCK, SAND, (x, y) => k.noise(x * 0.03, y * 0.12 + 40) > 0.68);
      k.swap(ROCK, LEAF, (x, y) => y < this.edge(x) + 3);
      // The way in, and a gallery that winds down past the spring.
      k.way(
        [
          [104, 92],
          [112, 130],
          [58, 168],
          [120, 206],
          [206, 214],
        ],
        8,
        E,
      );
      k.way(
        [
          [206, 214],
          [262, 250],
          [214, 300],
          [118, 306],
        ],
        8,
        E,
      );
      k.way(
        [
          [118, 306],
          [70, 340],
          [122, 372],
        ],
        7,
        E,
      );
      // Water below, oil on top: that is how they rest.
      for (const [x, y, r] of [
        [164, 158, 24],
        [236, 172, 18],
        [54, 246, 22],
        [160, 258, 26],
        [276, 320, 20],
        [170, 392, 30],
      ]) {
        k.oval(x, y, r, r * 0.6, WATER);
        k.swap(
          WATER,
          OIL,
          (a, b) => Math.abs(a - x) <= r && b < y - 3 && b >= y - r,
        );
      }
      k.spring(210, 196, WATER);
      k.drain(2, 462, W - 3, 474);
      k.fill(4, 458, W - 5, 474, E);
      k.swap(
        ROCK,
        GOLD,
        (x, y) => y > 130 && k.noise(x * 0.3 + 800, y * 0.3) > 0.92,
      );
    },
  },
  {
    id: "lviv",
    name: "Lviv",
    local: "Львів",
    hello:
      "The river Poltva still runs through the middle of Lviv. In the 19th century they covered it, and now the avenue and the opera stand on top.",
    keepsake: {
      icon: "☕",
      name: "one coffee bean",
      story:
        "Legend says the coffee of Lviv is mined under the old square. You have just been there, so you may say it too.",
    },
    edge: () => 100,
    start: [136, 90],
    gate: [70, 446],
    keep: [262, 156],
    tones: {
      [ROCK]: [150, 124, 104],
      [SAND]: [92, 54, 32],
      13: [84, 70, 64],
    },
    wall: 0x5e4438,
    dig(k) {
      // Cellars in a row, some of them full of coffee.
      for (let n = 0; n < 5; n++) {
        const x = 34 + n * 62;
        const full = n === 1 || n === 3 || n === 4;
        k.oval(x, 146, 25, 22, full ? SAND : E);
        k.fill(x - 25, 146, x + 25, 164, full ? SAND : E);
      }
      k.fill(59, 152, 69, 164, WOOD);
      k.fill(183, 152, 193, 164, WOOD);
      k.way(
        [
          [96, 92],
          [66, 112],
          [36, 132],
        ],
        7,
        E,
      );
      // More of it below, so it has somewhere to fall.
      k.oval(158, 194, 58, 10, E);
      // The Poltva in its vault.
      k.oval(160, 246, 156, 22, E);
      k.fill(4, 246, 315, 262, E);
      k.fill(4, 256, 315, 262, WATER);
      for (let x = 44; x < 300; x += 58) k.fill(x, 220, x + 3, 262, ROCK);
      for (let x = 40; x < 300; x += 58) k.fill(x, 236, x + 11, 261, E);
      k.spring(10, 244, WATER);
      k.drain(306, 250, 316, 262);
      // Old quarries underneath.
      k.way(
        [
          [250, 290],
          [180, 306],
          [96, 298],
          [44, 330],
          [120, 356],
          [220, 350],
          [272, 384],
          [200, 412],
        ],
        8,
        E,
      );
      k.swap(
        ROCK,
        GOLD,
        (x, y) => y > 170 && k.noise(x * 0.3 + 800, y * 0.3) > 0.92,
      );
      k.oval(158, 384, 24, 9, WATER);
    },
  },
  {
    id: "rivne",
    name: "Rivne",
    local: "Рівне",
    hello:
      "Pine forest, and amber in the sand below it, often just a few metres down. Dig slowly here: sand remembers everything you take away.",
    keepsake: {
      icon: "🟠",
      name: "amber with a fly in it",
      story:
        "Resin ran down a tree and caught a fly, more than thirty million years ago. Neither of them had plans that day.",
    },
    edge: (x) => Math.round(100 + wave(x, 34, 3) + wave(x, 13, 1.5, 1)),
    start: [160, 88],
    gate: [160, 448],
    keep: [276, 272],
    tones: {
      [ROCK]: [128, 118, 122],
      [SAND]: [214, 190, 138],
      [GOLD]: [255, 150, 28],
      13: [84, 78, 84],
    },
    wall: 0x7c6a4c,
    dig(k) {
      k.swap(ROCK, SAND, (x, y) => y < 326 + (k.noise(x * 0.03, 9) - 0.5) * 34);
      k.swap(SAND, LEAF, (x, y) => y < this.edge(x) + 2);
      // Shelves of clay carry the sand, until you cut them.
      for (let n = 0; n < 15; n++) {
        const y = 132 + n * 13;
        const x = 30 + ((n * 97) % 250);
        k.fill(x - 26, y, x + 26, y + 3, ROCK);
        k.oval(x, y + 9, 19, 5, E);
      }
      k.swap(
        SAND,
        GOLD,
        (x, y) => y > 112 && k.noise(x * 0.16 + 800, y * 0.16) > 0.83,
      );
      k.oval(70, 300, 34, 9, WATER);
      k.oval(238, 206, 24, 7, WATER);
      // Granite below, with a crack to follow.
      k.way(
        [
          [160, 336],
          [84, 366],
          [130, 396],
          [236, 388],
          [214, 430],
        ],
        8,
        E,
      );
    },
  },
  {
    id: "kyiv",
    name: "Kyiv",
    local: "Київ",
    hello:
      "Chestnuts, the high bank of the Dnipro, and Arsenalna: a metro station 105 metres down, one of the deepest in the world. Take the escalator.",
    keepsake: {
      icon: "🪙",
      name: "a metro token",
      story:
        "A little piece of plastic, and the whole city was yours. Small enough to lose, so everybody has one left in some coat.",
    },
    edge: bank,
    start: [52, 86],
    gate: [70, 450],
    keep: [292, 330],
    tones: {
      [ROCK]: [138, 116, 92],
      [SAND]: [190, 164, 118],
      [POWDER]: [92, 94, 104],
      13: [78, 68, 62],
    },
    wall: 0x54505e,
    dig(k) {
      k.swap(ROCK, LEAF, (x, y) => y < this.edge(x) + 3 && x > 118 && x < 262);
      k.swap(ROCK, SAND, (x, y) => k.noise(x * 0.05, y * 0.05 + 70) > 0.76);
      // The Dnipro.
      k.fill(262, 144, W - 2, 158, WATER);
      k.fill(258, 159, W - 2, 176, ROCK);
      // Two long escalators, one after the other.
      const stairs = (ax: number, ay: number, bx: number, by: number) => {
        k.way(
          [
            [ax, ay],
            [bx, by],
          ],
          10,
          E,
        );
        const way = Math.sign(bx - ax);
        const n = Math.floor(Math.abs(bx - ax) / 4);
        for (let s = 0; s <= n; s++) {
          const y = Math.round(ay + ((by - ay) * s) / n) + 7;
          const x = ax + way * s * 4;
          k.fill(x - 2, y, x + 2, y + 9, POWDER);
          k.fill(x - 2, y, x + 2, y + 1, WOOD);
        }
      };
      stairs(76, 98, 232, 214);
      k.fill(214, 202, 268, 222, E);
      k.fill(214, 222, 268, 226, POWDER);
      stairs(232, 224, 92, 342);
      // The station: a long vault, columns, a platform, two tunnels.
      k.oval(160, 362, 140, 24, E);
      k.fill(6, 362, 313, 380, E);
      k.fill(24, 381, 296, 385, POWDER);
      for (let x = 60; x < 290; x += 46) k.fill(x, 340, x + 5, 381, ROCK);
      for (let x = 58; x < 290; x += 46) k.fill(x, 362, x + 9, 380, E);
      k.way(
        [
          [250, 400],
          [180, 416],
          [120, 408],
        ],
        7,
        E,
      );
      k.swap(
        ROCK,
        GOLD,
        (x, y) => y > 130 && k.noise(x * 0.3 + 800, y * 0.3) > 0.92,
      );
    },
  },
  {
    id: "odesa",
    name: "Odesa",
    local: "Одеса",
    hello:
      "The houses of Odesa were cut from the ground they stand on. The holes became the catacombs, thousands of kilometres by most guesses. Nobody has a full map.",
    keepsake: {
      icon: "🐚",
      name: "a stone made of shells",
      story:
        "Coquina: an old sea, pressed into bricks. The whole city is a beach that stood up.",
    },
    edge: steps,
    start: [122, 88],
    gate: [282, 440],
    keep: [36, 330],
    end: [204, 116],
    tones: {
      [ROCK]: [214, 182, 122],
      [SAND]: [232, 210, 160],
      13: [122, 102, 72],
    },
    wall: 0x8a6c42,
    dig(k) {
      // The Black Sea.
      k.fill(212, 126, W - 2, 137, WATER);
      // Galleries on four levels: pillars were left to carry the city.
      const seen = (n: number) => k.noise(n * 7.3 + 5, n * 3.1);
      for (let level = 0; level < 5; level++) {
        const y = 176 + level * 48;
        for (let n = 0; n < 7; n++) {
          const x = 14 + n * 43;
          if (seen(level * 9 + n) > 0.2) k.fill(x, y, x + 34, y + 16, E);
          if (n < 6 && seen(level * 5 + n + 60) > 0.3)
            k.fill(x + 34, y + 4, x + 43, y + 16, E);
          if (level < 4 && (n + level * 2) % 3 === 0)
            k.fill(x + 10, y + 16, x + 23, y + 48, E);
          if (seen(level + n * 11 + 90) > 0.62)
            k.fill(x + 4, y + 9, x + 30, y + 16, SAND);
        }
      }
      k.way(
        [
          [84, 90],
          [78, 130],
          [96, 186],
        ],
        8,
        E,
      );
      k.oval(196, 400, 20, 9, WATER);
      k.swap(
        ROCK,
        GOLD,
        (x, y) => y > 150 && k.noise(x * 0.3 + 800, y * 0.3) > 0.92,
      );
    },
  },
];
