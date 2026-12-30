import * as THREE from "three";

/**
 * One small sculpture per place. Everything is made of a few primitives so the
 * whole island is generated in milliseconds and nothing is downloaded.
 */
export interface Building {
  group: THREE.Group;
  /** Glows once the place has been visited. */
  light: THREE.MeshLambertMaterial;
  animate?: (t: number) => void;
}

const C = {
  cream: "#f6e7cf",
  coral: "#ff6b57",
  amber: "#ffb13d",
  teal: "#1fa99a",
  pink: "#ff7fb0",
  blue: "#4f6bd8",
  ink: "#29304a",
  stone: "#b9a893",
} as const;
type Color = keyof typeof C;

class Kit {
  group = new THREE.Group();
  light = new THREE.MeshLambertMaterial({
    color: "#5b6480",
    emissive: "#ff9a2e",
    emissiveIntensity: 0,
    flatShading: true,
  });
  private mats = new Map<Color, THREE.Material>();

  mat(color: Color | "light") {
    if (color === "light") return this.light;
    let m = this.mats.get(color);
    if (!m) {
      m = new THREE.MeshLambertMaterial({
        color: C[color],
        flatShading: true,
      });
      this.mats.set(color, m);
    }
    return m;
  }

  add(
    geometry: THREE.BufferGeometry,
    color: Color | "light",
    x = 0,
    y = 0,
    z = 0,
    parent: THREE.Object3D = this.group,
  ) {
    const mesh = new THREE.Mesh(geometry, this.mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** A box that stands on y. */
  box(
    w: number,
    h: number,
    d: number,
    color: Color | "light",
    x = 0,
    y = 0,
    z = 0,
    parent?: THREE.Object3D,
  ) {
    return this.add(
      new THREE.BoxGeometry(w, h, d),
      color,
      x,
      y + h / 2,
      z,
      parent,
    );
  }

  cyl(
    top: number,
    bottom: number,
    h: number,
    color: Color | "light",
    x = 0,
    y = 0,
    z = 0,
    sides = 16,
  ) {
    return this.add(
      new THREE.CylinderGeometry(top, bottom, h, sides),
      color,
      x,
      y + h / 2,
      z,
    );
  }

  ball(r: number, color: Color | "light", x = 0, y = 0, z = 0, detail = 2) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, x, y, z);
  }

  ring(r: number, tube: number, color: Color | "light", x = 0, y = 0, z = 0) {
    return this.add(new THREE.TorusGeometry(r, tube, 10, 48), color, x, y, z);
  }

  /** A tower with lit window bands on all sides. */
  tower(w: number, h: number, color: Color, x: number, z: number) {
    this.box(w, h, w, color, x, 0, z);
    for (let y = 0.9; y < h - 0.5; y += 1.1) {
      this.box(w + 0.08, 0.42, w * 0.72, "light", x, y, z);
      this.box(w * 0.72, 0.42, w + 0.08, "light", x, y, z);
    }
  }

  done(animate?: (t: number) => void): Building {
    return { group: this.group, light: this.light, animate };
  }
}

type Maker = (k: Kit) => Building;

export const MAKERS: Record<string, Maker> = {
  "3d-city": (k) => {
    k.tower(2.2, 7, "cream", -1.6, -1.2);
    k.tower(1.8, 9.5, "coral", 1.3, -1.6);
    k.tower(2, 4.6, "blue", 1.6, 1.5);
    k.box(1.7, 0.5, 0.9, "amber", -1.5, 0.25, 2.1);
    k.box(0.9, 0.45, 0.8, "light", -1.6, 0.75, 2.1);
    return k.done();
  },
  "vice-mitte": (k) => {
    [5.2, 4, 2.8, 1.6].forEach((w, i) => {
      k.box(w, 1.7, 3.2 - i * 0.35, "pink", 0, i * 1.7);
      k.box(w + 0.1, 0.22, 3.3 - i * 0.35, "light", 0, i * 1.7 + 1.2);
    });
    k.box(0.35, 4.2, 0.9, "teal", 0, 5.2, 1.1);
    return k.done();
  },
  kaivos: (k) => {
    k.cyl(2.4, 2.8, 0.8, "ink", 0, 0, 0, 8);
    const spin = new THREE.Group();
    spin.position.y = 4.4;
    k.group.add(spin);
    const frame = (s: number, t: number, c: Color | "light") => {
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const p = (s / 2) * a;
          const q = (s / 2) * b;
          k.add(new THREE.BoxGeometry(s + t, t, t), c, 0, p, q, spin);
          k.add(new THREE.BoxGeometry(t, s + t, t), c, p, 0, q, spin);
          k.add(new THREE.BoxGeometry(t, t, s + t), c, p, q, 0, spin);
        }
    };
    frame(3.8, 0.2, "teal");
    frame(1.9, 0.24, "light");
    return k.done((t) => spin.rotation.set(t * 0.25, t * 0.35, 0));
  },
  "0d-to-5d": (k) => {
    k.box(7, 0.5, 3, "stone");
    k.ball(0.28, "light", -2.8, 1);
    k.box(1.3, 0.16, 0.16, "coral", -1.5, 0.95);
    k.box(1.3, 1.3, 0.1, "amber", 0.1, 0.6);
    const cube = k.box(1.7, 1.7, 1.7, "teal", 2.2, 0.9);
    const halo = k.ring(1.8, 0.09, "light", 2.2, 1.9);
    return k.done((t) => {
      cube.rotation.y = t * 0.5;
      halo.rotation.set(t * 0.6, t * 0.4, 0);
    });
  },
  "simcity-logistics": (k) => {
    for (let i = 0; i < 6; i++) {
      const x = (i % 3) * 2.1 - 2.6;
      const z = i < 3 ? -1.4 : 1.4;
      k.box(1.4, 1.1, 1.4, i % 2 ? "cream" : "amber", x, 0, z);
      k.box(0.5, 0.45, 1.46, "light", x, 0.35, z);
      const roof = k.cyl(0, 1.15, 0.9, "coral", x, 1.1, z, 4);
      roof.rotation.y = Math.PI / 4;
    }
    k.box(1.8, 1.8, 3, "stone", 3.4, 0, 0);
    k.cyl(0.28, 0.4, 3.8, "ink", 3.6, 1, -0.8, 8);
    return k.done();
  },
  "overclocked-city": (k) => {
    for (const x of [-2.1, 0, 2.1]) {
      k.box(1.6, 5, 2.4, "ink", x);
      for (let y = 0.6; y < 4.6; y += 0.7) k.box(1.2, 0.2, 2.5, "light", x, y);
    }
    const fan = new THREE.Group();
    fan.position.set(0, 5.6, 0);
    k.group.add(fan);
    for (let i = 0; i < 4; i++) {
      const blade = k.box(1.7, 0.1, 0.55, "teal", 0, 0, 0, fan);
      blade.rotation.y = (i * Math.PI) / 2;
      blade.position.set(
        Math.cos((i * Math.PI) / 2),
        0,
        -Math.sin((i * Math.PI) / 2),
      );
    }
    return k.done((t) => (fan.rotation.y = t * 3));
  },
  "dig-lab": (k) => {
    for (let x = -2; x <= 2; x++)
      for (let z = -2; z <= 2; z++) {
        const h = Math.max(Math.abs(x), Math.abs(z)) * 0.7 + 0.25;
        k.box(
          1,
          h,
          1,
          h < 0.5 ? "light" : (x + z) % 2 ? "stone" : "amber",
          x,
          0,
          z,
        );
      }
    k.box(0.35, 5.4, 0.35, "coral", 2.7, 0, -2.5);
    const arm = new THREE.Group();
    arm.position.set(2.7, 5.2, -2.5);
    k.group.add(arm);
    k.box(4.6, 0.3, 0.3, "coral", -1.6, 0, 0, arm);
    k.box(0.06, 2.6, 0.06, "ink", -3.6, -2.6, 0, arm);
    return k.done((t) => (arm.rotation.y = -0.6 + Math.sin(t * 0.4) * 0.5));
  },
  undercity: (k) => {
    for (let i = 0; i < 4; i++)
      k.box(6 - i, 0.5, 6 - i, i % 2 ? "stone" : "amber", 0, i * 0.5);
    k.box(1.8, 0.1, 1.8, "ink", 0, 2);
    for (const x of [-1.2, 1.2]) k.box(0.3, 4.2, 0.3, "stone", x, 2);
    k.box(3.2, 0.35, 0.5, "coral", 0, 6.2);
    const wheel = k.ring(0.75, 0.12, "light", 0, 5.4);
    return k.done((t) => (wheel.rotation.z = t));
  },
  // White walls and a lit dome over a dark way down.
  "under-ukraine": (k) => {
    k.box(5, 0.5, 5, "stone");
    k.box(3.2, 3, 3.2, "cream", 0, 0.5);
    k.box(1.1, 1.8, 0.2, "ink", 0, 0.5, 1.65);
    k.cyl(0.8, 0.8, 1.1, "cream", 0, 3.5);
    k.ball(1.15, "light", 0, 5.2, 0, 2);
    k.cyl(0.02, 0.6, 1.3, "light", 0, 6);
    for (const x of [-1.2, 1.2]) {
      k.cyl(0.4, 0.4, 0.8, "cream", x, 3.5);
      k.ball(0.55, "teal", x, 4.6, 0, 2);
    }
    return k.done();
  },
  "black-hole-slingshot": (k) => {
    k.cyl(0.4, 0.7, 2.4, "stone");
    for (const s of [-1, 1]) {
      const arm = k.box(0.4, 2.8, 0.4, "coral", s * 0.9, 2.2);
      arm.rotation.z = -s * 0.45;
    }
    const hole = k.ball(0.75, "ink", 0, 5, 0, 2);
    const glow = k.ring(1.15, 0.12, "light", 0, 5);
    return k.done((t) => {
      hole.position.z = Math.sin(t * 1.3) * 0.8;
      glow.position.z = hole.position.z;
      glow.rotation.set(1.2, 0, t);
    });
  },
  "slingshot-cosmos": (k) => {
    for (let i = 0; i < 16; i++) {
      const a = i * 0.45;
      const step = k.box(1.5, 0.22, 0.7, i % 4 ? "cream" : "light");
      step.position.set(Math.cos(a) * 1.6, 0.3 + i * 0.36, Math.sin(a) * 1.6);
      step.rotation.y = -a;
    }
    k.cyl(0.22, 0.22, 6.2, "stone");
    [
      [0, 7, 0, 1.2],
      [1.1, 6.8, 0.3, 0.85],
      [-1.1, 6.75, -0.2, 0.9],
      [0.2, 6.7, 1, 0.8],
    ].forEach(([x, y, z, r]) => k.ball(r, "cream", x, y, z));
    return k.done();
  },
  // The bucket wheel, taller than the houses.
  earthworks: (k) => {
    k.box(3.4, 1.1, 2.6, "ink", -1.6);
    k.box(1.8, 1.6, 1.8, "amber", -1.8, 1.1);
    const arm = k.box(4.6, 0.4, 0.5, "amber", 0.6, 2.4);
    arm.rotation.z = 0.25;
    const wheel = k.ring(1.5, 0.35, "coral", 2.9, 3);
    return k.done((t) => {
      wheel.rotation.z = -t;
      wheel.scale.setScalar(1 + Math.sin(t * 6) * 0.015);
    });
  },
  // Things on a shelf, and three that found each other.
  graph: (k) => {
    k.cyl(3, 3.2, 0.4, "stone", 0, 0, 0, 24);
    const shelf = k.ring(3, 0.1, "light", 0, 3.4);
    shelf.rotation.x = 0.35;
    k.ball(0.9, "coral", 0, 3.4, 0, 2);
    k.ball(0.55, "amber", -1.7, 4, 0.3, 2);
    k.ball(0.55, "light", 1.6, 2.6, 0.4, 2);
    return k.done((t) => {
      shelf.rotation.z = t * 0.3;
    });
  },
  // A row of piles that keeps putting itself in order.
  "sand-sort": (k) => {
    k.box(6.4, 0.5, 2.6, "stone");
    const highs = [3, 1, 5, 2, 4, 6];
    const piles = highs.map((h, i) =>
      k.box(0.8, h * 0.8, 1.4, i % 2 ? "light" : "amber", 0, 0.5),
    );
    return k.done((t) => {
      const u = (Math.sin(t * 0.5) + 1) / 2;
      const s = u * u * (3 - 2 * u);
      piles.forEach((p, i) => {
        p.position.x = (i * (1 - s) + (highs[i] - 1) * s - 2.5) * 0.98;
      });
    });
  },
  "play-loop": (k) => {
    k.cyl(1.4, 2.2, 0.9, "stone", 0, 0, 0, 10);
    k.ball(1.35, "ink", 0, 3.6, 0, 3);
    const disc = k.ring(2.4, 0.22, "light", 0, 3.6);
    const outer = k.ring(3, 0.08, "coral", 0, 3.6);
    return k.done((t) => {
      disc.rotation.set(1.25, Math.sin(t * 0.5) * 0.2, t);
      outer.rotation.set(1.25, Math.sin(t * 0.5 + 0.5) * 0.25, 0);
    });
  },
  "turing-quest-1d": (k) => {
    for (let i = 0; i < 9; i++)
      k.box(1.5, 0.85, 1.5, [0, 3, 4, 7].includes(i) ? "light" : "cream", 0, i);
    const head = k.box(2.4, 0.5, 2.4, "teal");
    return k.done((t) => {
      const u = (t * 0.6) % 14;
      head.position.y = 0.6 + (u < 7 ? u : 14 - u);
    });
  },
  "turing-quest-reversible": (k) => {
    const glass = new THREE.Group();
    glass.position.y = 3.4;
    k.group.add(glass);
    k.add(new THREE.ConeGeometry(1.6, 2.6, 6), "light", 0, -1.3, 0, glass);
    const top = k.add(
      new THREE.ConeGeometry(1.6, 2.6, 6),
      "cream",
      0,
      1.3,
      0,
      glass,
    );
    top.rotation.x = Math.PI;
    for (const y of [-2.7, 2.7])
      k.add(new THREE.CylinderGeometry(2, 2, 0.3, 6), "coral", 0, y, 0, glass);
    k.box(4.8, 0.4, 2.4, "stone");
    return k.done((t) => {
      const u = (t * 0.12) % 2;
      const flip = Math.min(1, Math.max(0, (u % 1) * 6));
      glass.rotation.z =
        (Math.floor(u) + flip * flip * (3 - 2 * flip)) * Math.PI;
    });
  },
  "flow-state": (k) => {
    const rings = [1.2, 1.9, 2.6].map((r, i) =>
      k.ring(r, 0.16, (["light", "teal", "amber"] as const)[i], 0, 3),
    );
    k.cyl(0.3, 1.2, 0.6, "ink", 0, 0, 0, 8);
    return k.done((t) =>
      rings.forEach((r, i) =>
        r.rotation.set(t * (0.5 - i * 0.12), t * (0.3 + i * 0.1), 0),
      ),
    );
  },
  "act-in-love-v3": (k) => {
    k.box(5.4, 1.6, 2, "coral");
    k.box(4.6, 0.2, 0.7, "light", 0, 1.1, 1.1);
    [2.6, 3.6, 4.8, 5.6, 4.8, 3.6, 2.6].forEach((h, i) =>
      k.cyl(
        0.27,
        0.27,
        h,
        i % 2 ? "amber" : "cream",
        (i - 3) * 0.72,
        1.6,
        -0.3,
        10,
      ),
    );
    const s = new THREE.Shape();
    s.moveTo(0, -0.9);
    s.bezierCurveTo(-1.7, 0.2, -0.9, 1.3, 0, 0.5);
    s.bezierCurveTo(0.9, 1.3, 1.7, 0.2, 0, -0.9);
    const heart = k.add(
      new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false }),
      "light",
      0,
      8.6,
      -0.4,
    );
    return k.done((t) =>
      heart.scale.setScalar(1 + Math.max(0, Math.sin(t * 3.2)) * 0.14),
    );
  },
  "kam-tori": (k) => {
    k.cyl(2.4, 2.5, 2.4, "cream");
    k.box(5.1, 0.5, 0.9, "light", 0, 1);
    k.add(
      new THREE.SphereGeometry(2.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      "blue",
      0,
      2.4,
    );
    const scope = k.cyl(0.45, 0.6, 3.4, "ink", 0, 3, 0, 10);
    scope.rotation.x = 0.9;
    scope.position.z = 1.2;
    return k.done();
  },
  "kam-flow": (k) => {
    k.cyl(3.4, 3.6, 0.4, "ink", 0, 0, 0, 24);
    const swirl = new THREE.Group();
    k.group.add(swirl);
    for (let i = 1; i < 34; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt(i) * 0.54;
      const b = k.box(
        0.42,
        0.5 + (34 - i) * 0.1,
        0.42,
        i % 3 ? "teal" : "light",
        Math.cos(a) * r,
        0.4,
        Math.sin(a) * r,
        swirl,
      );
      b.rotation.y = -a;
    }
    return k.done((t) => (swirl.rotation.y = t * 0.15));
  },
  "free-energy-field": (k) => {
    for (let x = 0; x < 6; x++)
      for (let z = 0; z < 6; z++) {
        const up = Math.sin(x * 1.3) + Math.cos(z * 1.1 + x * 0.6) > 0;
        k.box(
          0.86,
          up ? 1.5 : 0.7,
          0.86,
          up ? "pink" : "light",
          x - 2.5,
          0,
          z - 2.5,
        );
      }
    return k.done();
  },
  "cellular-automata": (k) => {
    k.cyl(2.6, 2.9, 0.5, "stone", 0, 0, 0, 12);
    const cells: THREE.Mesh[] = [];
    for (let i = 0; i < 30; i++) {
      const y = 1 - (i / 29) * 1.6;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996;
      cells.push(
        k.ball(
          0.62,
          i % 4 ? "teal" : "light",
          Math.cos(a) * r * 2.1,
          2.2 + y * 2,
          Math.sin(a) * r * 2.1,
          1,
        ),
      );
    }
    return k.done((t) =>
      cells.forEach((c, i) =>
        c.scale.setScalar(1 + Math.sin(t * 1.6 + i) * 0.13),
      ),
    );
  },
  "causal-market-map": (k) => {
    [
      [-2.2, -1.2, "coral"],
      [2.2, -1.2, "amber"],
      [0, 1.8, "teal"],
    ].forEach(([x, z, c]) => {
      k.box(2.2, 1.3, 1.6, "cream", x as number, 0, z as number);
      k.box(1.7, 0.6, 1.7, "light", x as number, 0.4, z as number);
      const awning = k.cyl(
        0.5,
        1.8,
        0.9,
        c as Color,
        x as number,
        1.5,
        z as number,
        4,
      );
      awning.rotation.y = Math.PI / 4;
    });
    k.box(3.6, 0.14, 0.14, "ink", 0, 2.7, -1.2);
    for (const s of [-1, 1]) {
      const link = k.box(3.8, 0.14, 0.14, "ink", s * 1.1, 2.7, 0.3);
      link.rotation.y = s * 0.94;
    }
    return k.done();
  },
  "memory-1d": (k) => {
    k.box(8, 0.3, 1.8, "stone");
    for (let i = 0; i < 8; i++)
      k.box(
        0.8,
        0.8,
        0.8,
        [0, 2, 3, 6].includes(i) ? "light" : "ink",
        i - 3.5,
        0.5,
      );
    const head = new THREE.Group();
    k.group.add(head);
    for (const x of [-0.6, 0.6]) k.box(0.2, 2.6, 1.5, "coral", x, 0.3, 0, head);
    k.box(1.4, 0.3, 1.5, "coral", 0, 2.8, 0, head);
    return k.done((t) => (head.position.x = Math.sin(t * 0.5) * 3.5));
  },
  "twice-around": (k) => {
    k.box(1.1, 5.6, 1.1, "cream").rotation.y = Math.PI / 4;
    // A stair that needs two turns to come home.
    for (let i = 0; i < 24; i++) {
      const a = (i / 12) * Math.PI * 2;
      const step = k.box(
        1.9,
        0.24,
        0.95,
        i % 12 === 0 ? "light" : i < 12 ? "teal" : "coral",
        Math.cos(a) * 1.75,
        0.2 + i * 0.2,
        Math.sin(a) * 1.75,
      );
      step.rotation.y = -a;
    }
    const eye = k.ball(0.45, "light", 0, 6.4);
    return k.done((t) => (eye.position.y = 6.4 + Math.sin(t * 1.4) * 0.2));
  },
  foundry: (k) => {
    k.box(4.4, 2.6, 3, "ink", -0.8);
    k.box(3.2, 0.9, 0.1, "light", -0.8, 0.9, 1.5);
    for (const x of [-2.2, -0.8, 0.6])
      k.box(1, 0.9, 3, "coral", x, 2.6).rotation.x = 0.12;
    k.cyl(0.35, 0.5, 5.4, "stone", 2.2, 0, -0.9, 8);
    k.box(7, 0.35, 1, "stone", 0, 0.3, 2.7);
    const crates = (["amber", "pink", "blue"] as const).map((c, i) =>
      k.box(0.8, 0.8, 0.8, c, i * 2.3 - 3, 0.65, 2.7),
    );
    return k.done((t) =>
      crates.forEach((c, i) => {
        c.position.x = ((t * 0.7 + i * 2.2) % 6.4) - 3.2;
      }),
    );
  },
  "needs-as-control": (k) => {
    (["stone", "teal", "blue", "amber"] as const).forEach((c, i) => {
      const w = 5.6 - i * 1.3;
      k.box(w, 1.15, w, c, 0, i * 1.15);
    });
    k.box(0.9, 4.8, 0.3, "light", 0, 0, 2.7).rotation.x = -0.5;
    k.ball(0.6, "light", 0, 5.3);
    return k.done();
  },
  courses: (k) => {
    k.box(6, 0.6, 4.2, "stone");
    k.box(4.6, 2.8, 2.6, "light", 0, 0.6);
    for (let i = 0; i < 5; i++)
      for (const z of [-1.7, 1.7])
        k.cyl(0.24, 0.28, 2.9, "cream", (i - 2) * 1.25, 0.6, z, 8);
    k.box(6, 0.45, 4.2, "cream", 0, 3.5);
    const roof = k.cyl(3.6, 3.6, 5.8, "coral", 0, 0, 0, 3);
    roof.rotation.set(0, 0, Math.PI / 2);
    roof.rotation.order = "ZXY";
    roof.scale.set(0.42, 1, 0.62);
    roof.rotation.set(0, Math.PI / 2, Math.PI / 2);
    roof.position.set(0, 4.6, 0);
    return k.done();
  },
};

export function makeBuilding(slug: string): Building {
  const kit = new Kit();
  const building = MAKERS[slug]?.(kit);
  if (building) return building;
  // A new catalog entry still gets a home before anyone draws one for it.
  kit.tower(2.6, 4.5, "cream", 0, 0);
  return kit.done();
}

export function setLit(b: Building, lit: boolean) {
  b.light.emissiveIntensity = lit ? 1.7 : 0;
  b.light.color.set(lit ? "#ffb552" : "#5b6480");
}
