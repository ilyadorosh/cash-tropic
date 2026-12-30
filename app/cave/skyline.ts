import * as THREE from "three";

/** What stands behind a place, under its own sky. Depth runs away from you. */
export interface Skyline {
  group: THREE.Group;
  move?(seconds: number): void;
}

type Vec = [number, number, number];

function kit(ground: number) {
  const group = new THREE.Group();
  const paints = new Map<number, THREE.Material>();
  const paint = (color: number, flat = false) => {
    const id = flat ? -color - 1 : color;
    if (!paints.has(id))
      paints.set(
        id,
        flat
          ? new THREE.MeshBasicMaterial({ color })
          : new THREE.MeshLambertMaterial({ color }),
      );
    return paints.get(id)!;
  };
  const put = (
    shape: THREE.BufferGeometry,
    color: number,
    [x, up, z]: Vec,
    flat = false,
  ) => {
    const m = new THREE.Mesh(shape, paint(color, flat));
    m.position.set(x, -ground + up, -z);
    group.add(m);
    return m;
  };
  return {
    group,
    box: (w: number, h: number, d: number, color: number, [x, up, z]: Vec) =>
      put(new THREE.BoxGeometry(w, h, d), color, [x, up + h / 2, z]),
    cyl: (r: number, h: number, color: number, [x, up, z]: Vec, top = r) =>
      put(new THREE.CylinderGeometry(top, r, h, 18), color, [x, up + h / 2, z]),
    cone: (r: number, h: number, color: number, [x, up, z]: Vec, sides = 12) =>
      put(new THREE.ConeGeometry(r, h, sides), color, [x, up + h / 2, z]),
    ball: (r: number, color: number, at: Vec, flat = false) =>
      put(new THREE.SphereGeometry(r, 20, 14), color, at, flat),
    /** Sky from top to horizon, and one big disc of sun. */
    sky(high: number, low: number, sun?: Vec) {
      const shape = new THREE.PlaneGeometry(1600, 420, 1, 1);
      const a = new THREE.Color(high);
      const b = new THREE.Color(low);
      shape.setAttribute(
        "color",
        new THREE.Float32BufferAttribute(
          [a, a, b, b].flatMap((c) => c.toArray()),
          3,
        ),
      );
      const m = new THREE.Mesh(
        shape,
        new THREE.MeshBasicMaterial({ vertexColors: true }),
      );
      m.position.set(160, -ground + 150, -330);
      group.add(m);
      if (sun) this.ball(15, 0xfff3cf, sun, true);
    },
    /** Land or sea from the edge of the cave to the horizon. */
    land(color: number, down = 0, from = 17) {
      put(new THREE.BoxGeometry(1600, 60, 320 - from), color, [
        160,
        -30 - down,
        from + (320 - from) / 2,
      ]);
    },
    hill(x: number, z: number, wide: number, high: number, color: number) {
      const m = put(new THREE.SphereGeometry(1, 24, 14), color, [x, -4, z]);
      m.scale.set(wide, high, wide * 0.4);
    },
    cloud(x: number, up: number, z: number, s: number) {
      const c = new THREE.Group();
      for (const [dx, dy, r] of [
        [-1.4, 0, 0.8],
        [0, 0.3, 1.15],
        [1.3, 0, 0.9],
      ]) {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(r, 14, 10),
          paint(0xffffff, true),
        );
        m.position.set(dx, dy, 0);
        m.scale.y = 0.6;
        c.add(m);
      }
      c.position.set(x, -ground + up, -z);
      c.scale.setScalar(s);
      group.add(c);
      return c;
    },
    fir(x: number, z: number, s: number, color = 0x2f6b4a) {
      this.cyl(0.6 * s, 4 * s, 0x6b4a34, [x, 0, z]);
      for (let k = 0; k < 3; k++)
        this.cone((4 - k) * s, 6 * s, color, [x, (3 + k * 3.4) * s, z], 9);
    },
    tree(x: number, z: number, s: number, color: number, candles = false) {
      this.cyl(0.8 * s, 6 * s, 0x5c4534, [x, 0, z]);
      for (const [dx, dy, r] of [
        [0, 10, 5],
        [-3.4, 8, 3.6],
        [3.4, 8.4, 3.8],
      ])
        this.ball(r * s, color, [x + dx * s, dy * s, z]);
      if (candles)
        for (let k = 0; k < 7; k++)
          this.cone(
            0.5 * s,
            2 * s,
            0xfff2e4,
            [x + (k - 3) * 1.7 * s, (11 + Math.sin(k * 2) * 2) * s, z - 4 * s],
            6,
          );
    },
    house(x: number, z: number, w: number, h: number, wall: number, roof = 1) {
      this.box(w, h, 10, wall, [x, 0, z]);
      if (roof) {
        const r = this.cone(
          w * 0.74,
          h * 0.32,
          roof > 1 ? roof : 0xa2543c,
          [x, h, z],
          4,
        );
        r.rotation.y = Math.PI / 4;
        r.scale.z = 0.6;
      }
      for (let y = 4; y < h - 3; y += 6)
        for (let k = -1; k <= 1; k++)
          this.box(w * 0.13, 3, 0.4, 0x5a6472, [x + k * w * 0.28, y, z - 5]);
    },
    /** An onion dome with a small cross. */
    onion(x: number, up: number, z: number, r: number, color: number) {
      this.ball(r, color, [x, up + r * 0.6, z]);
      this.cone(r * 0.62, r * 1.7, color, [x, up + r * 1.2, z]);
      this.box(r * 0.1, r * 1.1, r * 0.1, 0xf3d489, [x, up + r * 2.7, z]);
      this.box(r * 0.5, r * 0.1, r * 0.1, 0xf3d489, [x, up + r * 3.3, z]);
    },
  };
}

const GOLDEN = 0xf0b83a;

const PAINT: Record<string, () => Skyline> = {
  truskavets() {
    const k = kit(100);
    k.sky(0x6fb4e2, 0xe9f3e4, [250, 78, 300]);
    k.land(0x74a35a, 6);
    k.hill(40, 250, 190, 74, 0x7fa9b4);
    k.hill(250, 260, 210, 92, 0x8fb5c0);
    k.hill(150, 190, 170, 46, 0x5f9468);
    for (let n = 0; n < 26; n++)
      k.fir(-60 + n * 18 + ((n * 7) % 9), 60 + ((n * 37) % 70), 1.5);
    // The pump room, with arches, and a wooden villa.
    k.box(74, 15, 18, 0xf6efe0, [196, -4, 34]);
    for (let n = 0; n < 7; n++)
      k.box(6, 10, 0.6, 0x51707c, [169 + n * 9, -4, 24.6]);
    k.cyl(12, 18, 0xf6efe0, [196, -4, 32]);
    k.cone(14, 9, 0x4f7f78, [196, 14, 32], 18);
    k.house(98, 40, 22, 22, 0xb9824e, 0x7b4a38);
    k.cyl(3.4, 28, 0xb9824e, [86, -4, 34]);
    k.cone(4.6, 11, 0x7b4a38, [86, 24, 34], 8);
    const clouds = [k.cloud(60, 74, 200, 13), k.cloud(230, 60, 220, 10)];
    return {
      group: k.group,
      move: (t) => clouds.forEach((c, i) => (c.position.x = drift(t, i))),
    };
  },
  lviv() {
    const k = kit(100);
    k.sky(0x86a8d8, 0xffe2bd, [60, 62, 300]);
    k.land(0x9b8c80);
    k.hill(250, 230, 120, 50, 0x6f9c68);
    const walls = [0xe8c98c, 0xd99a86, 0xc7d0b0, 0xf0dcc0, 0xb7c4d4, 0xe2ae74];
    for (let n = 0; n < 13; n++)
      k.house(
        -50 + n * 34,
        90 + ((n * 31) % 26),
        27,
        26 + ((n * 13) % 15),
        walls[n % 6],
      );
    // The opera: columns, a gable, a round roof and a winged figure on top.
    const stone = 0xf4e4c4;
    k.box(74, 24, 26, stone, [170, 0, 42]);
    k.box(44, 32, 26, stone, [170, 0, 36]);
    for (let n = 0; n < 6; n++)
      k.cyl(1.5, 17, 0xffffff, [152 + n * 7.2, 8, 21]);
    for (let n = 0; n < 5; n++)
      k.box(5, 9, 0.6, 0x6a4b3a, [155.6 + n * 7.2, 0, 22.6]);
    k.box(46, 2.6, 4, 0xffffff, [170, 25, 22]);
    const gable = k.cone(27, 8, stone, [170, 32, 36], 4);
    gable.rotation.y = Math.PI / 4;
    gable.scale.z = 0.7;
    const roof = k.ball(21, 0x6fa08e, [170, 30, 48]);
    roof.scale.set(1, 0.85, 0.8);
    k.cone(1.4, 7, GOLDEN, [170, 40, 34]);
    k.ball(1.1, GOLDEN, [170, 47.5, 34]);
    for (const s of [-1, 1]) {
      const wing = k.box(5.4, 1.5, 0.5, GOLDEN, [170 + s * 3, 44, 34]);
      wing.rotation.z = s * 0.75;
    }
    // Town hall tower, and a church with green domes.
    k.box(13, 62, 13, 0xf1e3c8, [101, 0, 76]);
    k.box(15, 2, 15, 0xffffff, [101, 52, 76]);
    k.cone(8, 7, 0x6d8f86, [101, 62, 76], 4);
    k.box(30, 30, 16, 0xe7d3b2, [266, 0, 70]);
    k.onion(266, 34, 66, 9, 0x5f9486);
    for (const x of [252, 280]) {
      k.box(6, 42, 6, 0xe7d3b2, [x, 0, 62]);
      k.onion(x, 42, 62, 3.6, 0x5f9486);
    }
    return { group: k.group };
  },
  rivne() {
    const k = kit(102);
    k.sky(0x9cc4cf, 0xf6efd6, [90, 48, 300]);
    k.land(0x7d9a58);
    for (let n = 0; n < 60; n++) {
      const z = 30 + ((n * 47) % 170);
      const x = -90 + ((n * 83) % 500);
      const far = z / 200;
      const green = new THREE.Color(0x35694a).lerp(
        new THREE.Color(0xa9c6b4),
        far,
      );
      const bark = new THREE.Color(0xb8683c).lerp(
        new THREE.Color(0xcdb9a0),
        far,
      );
      const h = 38 + ((n * 17) % 16);
      k.cyl(1.3, h, bark.getHex(), [x, 0, z]);
      for (const [dy, r] of [
        [0, 9],
        [6, 6.5],
      ])
        k.ball(r, green.getHex(), [x, h + dy, z]).scale.y = 0.55;
    }
    return { group: k.group };
  },
  kyiv() {
    const k = kit(98);
    k.sky(0x5f8fd0, 0xffd9a0, [268, 40, 310]);
    k.land(0x5b8f55);
    k.land(0x5b8fc4, 47);
    k.hill(60, 200, 150, 40, 0x5c8f5a);
    // The far bank, flat, with new towers.
    for (let n = 0; n < 9; n++)
      k.box(13, 26 + ((n * 19) % 28), 10, 0xd9d2cc, [262 + n * 22, -40, 270]);
    // Golden domes and a tall bell tower over the trees.
    const white = 0xfbf6ea;
    k.box(44, 26, 22, white, [112, 0, 96]);
    k.cyl(7, 12, white, [112, 26, 96]);
    k.onion(112, 38, 96, 9, GOLDEN);
    for (const [x, z] of [
      [96, 90],
      [128, 90],
      [102, 104],
      [122, 104],
    ]) {
      k.cyl(3.6, 9, white, [x, 26, z]);
      k.onion(x, 35, z, 4.8, GOLDEN);
    }
    [13, 11, 9, 7].forEach((r, i) =>
      k.cyl(r / 1.5, 15, i % 2 ? white : 0xf1e6cf, [160, i * 15, 92]),
    );
    k.onion(160, 60, 92, 6, GOLDEN);
    // The round hall over the metro.
    k.cyl(24, 15, 0xe9dcc2, [44, 0, 52]);
    k.cyl(26, 2, 0xffffff, [44, 15, 52]);
    k.ball(19, 0xc7bfae, [44, 15, 52]).scale.y = 0.35;
    for (let n = -2; n <= 2; n++)
      k.box(4, 10, 0.6, 0x4a4650, [44 + n * 7, 0, 28 + Math.abs(n) * 1.6]);
    for (const [x, z, s] of [
      [80, 34, 1.4],
      [184, 38, 1.9],
      [204, 44, 1.6],
      [-16, 40, 1.8],
    ])
      k.tree(x, z, s, 0x4c8a48, true);
    // A blue train comes in, waits, and leaves.
    const train = new THREE.Group();
    const part = (
      w: number,
      h: number,
      color: number,
      x: number,
      y: number,
      deep = 1.8,
    ) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, deep),
        new THREE.MeshBasicMaterial({ color }),
      );
      m.position.set(x, y, 0);
      train.add(m);
    };
    for (let c = 0; c < 4; c++) {
      part(44, 14, 0x2f6db4, c * 46, 0, 1.2);
      part(44, 1.6, 0xf2e6b8, c * 46, -3.4);
      for (let w = 0; w < 5; w++)
        part(5.6, 5, 0xffe9ac, c * 46 - 17 + w * 8.5, 2);
    }
    train.position.set(0, -372, -12);
    k.group.add(train);
    return {
      group: k.group,
      move(t) {
        const u = (t % 16) / 16;
        const away =
          u < 0.3
            ? -((1 - u / 0.3) ** 2)
            : u < 0.65
              ? 0
              : ((u - 0.65) / 0.35) ** 2;
        train.position.x = 88 + away * 420;
      },
    };
  },
  odesa() {
    const k = kit(96);
    k.sky(0x4fa3e0, 0xe4f4f6, [70, 80, 310]);
    // The town ends where the steps go down. After that, only sea.
    k.box(760, 60, 120, 0xc9b48a, [-212, -61, 78]);
    k.land(0x2f86bd, 33);
    const sea = k.box(1600, 1, 300, 0x3a94cc, [160, -32, 168]);
    const walls = [0xf3dfae, 0xe9c48f, 0xf7efdc, 0xd8b98a];
    for (let n = 0; n < 6; n++)
      k.house(
        -40 + n * 32,
        96,
        27,
        25 + ((n * 11) % 9),
        walls[n % 4],
        0x9a5b45,
      );
    // The opera, round in front.
    k.cyl(24, 19, 0xf6e8c8, [70, 0, 58]);
    k.cyl(20, 7, 0xf6e8c8, [70, 19, 58]);
    k.ball(19, 0x8fa39a, [70, 25, 58]).scale.y = 0.55;
    for (let n = -4; n <= 4; n++)
      k.cyl(0.9, 15, 0xffffff, [70 + n * 4.8, 2, 33 + n * n * 0.7]);
    for (const [x, s] of [
      [18, 1.6],
      [118, 1.5],
    ])
      k.tree(x, 34, s, 0x6da84f);
    // Lighthouse, cranes, and two sails.
    k.box(9, 6, 9, 0xe7e2d6, [252, -32, 104]);
    k.cyl(3.6, 30, 0xffffff, [252, -28, 104], 2.6);
    const lamp = k.ball(3, 0xff5a3c, [252, 4, 104], true);
    for (const x of [312, 338]) {
      k.box(2.4, 38, 2.4, 0xd8643c, [x, -32, 180]);
      k.box(34, 2, 2, 0xd8643c, [x - 7, 5, 180]);
    }
    const sails = [
      [214, 130],
      [286, 78],
    ].map(([x, z]) => {
      const s = k.cone(6, 17, 0xffffff, [x, -29, z], 3);
      s.scale.z = 0.25;
      return s;
    });
    return {
      group: k.group,
      move(t) {
        lamp.scale.setScalar(0.8 + 0.5 * Math.max(0, Math.sin(t * 1.6)));
        sea.position.y = -96 - 30.5 + Math.sin(t * 0.8) * 0.4;
        sails.forEach((s, i) => {
          s.rotation.z = Math.sin(t * 0.9 + i) * 0.07;
          s.position.x = (i ? 286 : 214) + Math.sin(t * 0.05 + i) * 14;
        });
      },
    };
  },
};

const drift = (t: number, i: number) =>
  ((60 + i * 170 + t * 1.6 + 200) % 620) - 200;

export const skyline = (id: string) => PAINT[id]();

/** The thing you came for, small enough to carry. */
export function keepsake(id: string) {
  const g = new THREE.Group();
  const add = (
    shape: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const m = new THREE.Mesh(
      shape,
      new THREE.MeshLambertMaterial({ color, emissive: color }),
    );
    (m.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.35;
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  if (id === "truskavets") {
    add(new THREE.CylinderGeometry(1.7, 1.3, 3, 16), 0xf6f2ea);
    add(new THREE.TorusGeometry(1, 0.3, 8, 16), 0x3e7fc0, -1.8);
    add(
      new THREE.CylinderGeometry(0.25, 0.35, 3, 8),
      0xf6f2ea,
      2,
      0.6,
    ).rotation.z = -0.6;
  } else if (id === "lviv") {
    add(new THREE.SphereGeometry(1.7, 16, 12), 0x8a5230).scale.set(1, 1.4, 0.8);
    add(new THREE.BoxGeometry(0.3, 4, 0.3), 0x3c2012, 0, 0, 1.25);
  } else if (id === "rivne") {
    const m = add(new THREE.DodecahedronGeometry(2.2), 0xff9a24);
    (m.material as THREE.Material).transparent = true;
    (m.material as THREE.Material).opacity = 0.72;
    add(new THREE.SphereGeometry(0.5, 8, 6), 0x2a1a10);
    for (const s of [-1, 1])
      add(new THREE.BoxGeometry(1.1, 0.1, 0.4), 0x4a3420, s * 0.6, 0.35);
  } else if (id === "kyiv") {
    add(new THREE.CylinderGeometry(2.1, 2.1, 0.45, 28), 0x3fb07a).rotation.x =
      Math.PI / 2;
    add(new THREE.TorusGeometry(1.5, 0.16, 8, 28), 0xc9f2dc, 0, 0, 0.25);
  } else {
    for (let k = 0; k < 7; k++) {
      const a = (k - 3) * 0.36;
      const rib = add(new THREE.CapsuleGeometry(0.4, 2.6, 4, 8), 0xffd9b0);
      rib.position.set(Math.sin(a) * 1.5, Math.cos(a) * 1.5 - 1, 0);
      rib.rotation.z = -a;
    }
  }
  return g;
}
