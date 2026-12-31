/* ============================================================================
   COSMOS: the rules, with no DOM. Runs in a browser, in Node or on a server.
     in   sim.step(dt, {dents:[{id,x,y,vx,vy}], scale})   fingers pressing spacetime, in world px
     out  the array of events that step() returns, plus the readable world in sim.w
   Nothing is pushed. A finger bends spacetime and everything falls along it.

   Units: px and seconds, mass 1 = you at the start. The speed of light is C px/s, slow enough to watch.
   Motion  geodesics of ds² = −α²c²dt² + ψ⁴dx², ψ = 1 + U/2, α = (2 − ψ)/ψ, U = Σ GM/(c²r).
           For one mass this is Schwarzschild in isotropic coordinates, exactly.
   Impacts Genda et al. 2012 (merge or graze), Leinhardt & Stewart 2012 (how much survives).
   ========================================================================== */
export const Cosmos = (() => {
  "use strict";
  const {
      hypot,
      sqrt,
      cbrt,
      min,
      max,
      abs,
      cos,
      sin,
      atan2,
      asin,
      exp,
      log,
      floor,
      round,
      ceil,
      PI,
    } = Math,
    TAU = PI * 2;
  const cl = (v, a, b) => max(a, min(b, v)),
    mix = (a, b, t) => a + (b - a) * t,
    sgn = Math.sign,
    ss = (a, b, v) => {
      const t = cl((v - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };

  /* ---- 1. numbers to play with ---- */
  const CFG = {
    TIME: 1, // speed of everything
    G: 128000, // gravity
    C: 1000, // speed of light
    PRESS: 205, // how hard a finger bends: the orbital speed around the dark halo it drops
    SOFT: 46, // its soft core
    REACH: 440, // where its pull ends
    DRAG: 0.45, // friction inside that halo. It is measured against the disc, which circles the star, so a press also rounds your orbit
    BUBBLE: 1150, // every mass sits in its own vacuole (Einstein & Straus 1945), so systems do not tug at each other
    CP: 9, // heat capacity: energy per mass and kelvin
    RAD: 2, // how fast surfaces radiate
    LIFE: 1, // how fast life spreads
    GIANT: 10, // from this mass on you can hold hydrogen
    STAR: 30, // ignition
    NOVA: 70, // heavy enough for a supernova
    CRUNCH: 400, // heavy enough to close space around you
    BURN: 34, // seconds a star of mass 60 burns; light ones last longer
    HAWK: 3500, // evaporation: dM/dt = -HAWK/M^2
    DUST: 0.0016,
    GAS: 0.05, // mass of one grain, one puff
    ROCKS: 1,
    WORLDS: 1, // how full space is
  };

  /* ---- 2. the geodesic Earth: 720 faces, drawn as a 180-face dome ---- */
  const GEO = (() => {
    const n = 6,
      P = [
        [0, 0, 1],
        [0, 0, -1],
      ],
      la = Math.atan(0.5),
      F = [],
      e2 = [];
    for (let k = 0; k < 5; k++)
      P.push([
        cos(la) * cos((k * TAU) / 5),
        cos(la) * sin((k * TAU) / 5),
        sin(la),
      ]);
    for (let k = 0; k < 5; k++)
      P.push([
        cos(la) * cos(((k + 0.5) * TAU) / 5),
        cos(la) * sin(((k + 0.5) * TAU) / 5),
        -sin(la),
      ]);
    for (let k = 0; k < 5; k++) {
      const a = 2 + k,
        b = 2 + ((k + 1) % 5),
        c = 7 + k,
        d = 7 + ((k + 1) % 5);
      F.push([0, a, b], [a, c, b], [c, d, b], [1, d, c]);
    }
    const tri = [],
      flag = [],
      mid = [];
    for (const f of F) {
      const [A, B, C] = f.map((i) => P[i]),
        at = (i, j) => {
          const v = [0, 1, 2].map(
              (k) => A[k] + ((B[k] - A[k]) * i) / n + ((C[k] - A[k]) * j) / n,
            ),
            l = hypot(...v);
          return v.map((x) => x / l);
        };
      const add = (a, b, c) => {
        // an edge is drawn only where it lies on the coarse dome
        const e = (p, q) =>
          (p[0] === q[0]
            ? p[0] % 2
            : p[1] === q[1]
              ? p[1] % 2
              : (p[0] + p[1]) % 2) === 0
            ? 0
            : 1;
        flag.push(e(b, c), e(a, c), e(a, b));
        const g = (p, q) =>
          +(p[0] === q[0]
            ? p[0] % 3 === 0
            : p[1] === q[1]
              ? p[1] % 3 === 0
              : (p[0] + p[1]) % 3 === 0);
        e2.push(g(b, c), g(a, c), g(a, b));
        const V = [at(...a), at(...b), at(...c)];
        tri.push(...V.flat());
        const m = [0, 1, 2].map((k) => V[0][k] + V[1][k] + V[2][k]),
          l = hypot(...m);
        mid.push(...m.map((x) => x / l));
      };
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n - i; j++) {
          add([i, j], [i + 1, j], [i, j + 1]);
          if (i + j < n - 1) add([i + 1, j], [i + 1, j + 1], [i, j + 1]);
        }
    }
    const N = flag.length / 3,
      key = (k) => [0, 1, 2].map((i) => round(tri[k * 3 + i] * 1e4)).join(),
      E = new Map(),
      nb = new Int16Array(N * 3);
    for (let f = 0; f < N; f++)
      for (let e = 0; e < 3; e++) {
        const a = key(f * 3 + ((e + 1) % 3)),
          b = key(f * 3 + ((e + 2) % 3)),
          q = a < b ? a + b : b + a;
        if (E.has(q)) {
          const o = E.get(q);
          nb[f * 3 + e] = floor(o / 3);
          nb[o] = f;
        } else E.set(q, f * 3 + e);
      }
    return {
      N,
      tri: new Float32Array(tri),
      flag: new Float32Array(flag),
      flag2: new Float32Array(e2),
      mid: new Float32Array(mid),
      nb,
    };
  })();
  const LAND =
    "0feff7fc5ffffcf9cc602010000f018000001f4fcfffffe0702040401e0e100f000104081c0c08000000000000000000000c010000003bcfffe100600600000101e3ffea00000c1040bc0410000601018801e03067fe01000002"; // coastlines sampled at the 720 face centres (Natural Earth 1:110m)
  const isLand = (f) =>
    (parseInt(LAND[f >> 2] || "0", 16) >> (3 - (f & 3))) & 1;

  /* ---- 3. sizes and light ---- */
  const rad = (m, k) =>
    k === "star"
      ? 5.8 * sqrt(m)
      : k === "hole"
        ? (0.933 * m) / 3
        : m < 10
          ? 22 * m ** 0.28
          : 41.9 * (m / 10) ** 0.06; // hole: its photon sphere
  const starT = (m) => 5772 * (m / 60) ** 0.55,
    starHz = (m) => 250 * (m / 60);
  const HUE = [
    "#8fa9b5",
    "#c08a63",
    "#b9a06a",
    "#7f9ec4",
    "#a78fb8",
    "#8fb09a",
  ];
  const NP = 4600; // particles: 0 dust, 1 hydrogen, 2 hot spray, 3 light, 4 comet tail

  function create(opt = {}) {
    const cfg = { ...CFG, ...(opt.config || {}) };
    let sd = (opt.seed ?? floor(Math.random() * 2 ** 32)) >>> 0;
    const rnd = () => {
      sd = (sd + 0x6d2b79f5) >>> 0;
      let t = sd;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const R = (a, b) => a + rnd() * (b - a),
      gs = () => sqrt(-2 * log(1 - rnd())) * cos(TAU * rnd());
    let ev = [];
    const out = (type, d) => {
      ev.push({ type, ...d });
    };
    const F32 = (n) => new Float32Array(n);
    const P = {
      n: 0,
      x: F32(NP),
      y: F32(NP),
      u: F32(NP),
      v: F32(NP),
      g: F32(NP),
      m: F32(NP),
      t: F32(NP),
      a: F32(NP),
      k: new Uint8Array(NP),
    }; // g glow in kK, t time left, a age
    const w = {
      mode: "play",
      t: 0,
      tau: 0,
      aeon: opt.aeon || 1,
      space: { G: 1, C: 1, H: 1, id: 0 },
      big: [],
      rocks: [],
      P,
      dents: [],
      cells: new Map(),
      spent: {},
      scale: 1,
      gw: null,
      hist: [],
      you: null,
      quake: 0,
    };
    const you = (w.you = {
      k: "planet",
      you: true,
      x: 0,
      y: 250,
      ux: 0,
      uy: 0,
      vx: 0,
      vy: 0,
      m: 1,
      r: 22,
      rc: 13,
      gm: cfg.G,
      a: 0,
      w: 0.55,
      Ti: 300,
      S: [0, 0, 0],
      Sv: [0, 0, 0],
      p3: 0,
      v3: 0,
      ax3: 0,
      ox: 0,
      oy: 0,
      U: 0,
      tide: 0,
      life: 0,
      fuel: 1,
      T: F32(GEO.N),
      L: new Uint8Array(GEO.N),
      Tn: F32(GEO.N),
      caT: 0,
      shed: 0,
      grace: 0,
      nova: 0,
    });
    const G = () => cfg.G * w.space.G,
      c = () => cfg.C * w.space.C;
    const size = (b) => {
      b.r = b.k === "hole" ? (0.933 * 2 * G() * b.m) / c() ** 2 : rad(b.m, b.k);
      b.gm = G() * b.m;
      b.rc = b.k === "hole" ? b.r * 0.27 : b.r * 0.6;
      return b;
    };

    /* ---- 4. gravity ---- */
    let fx = 0,
      fy = 0,
      fU = 0,
      fk = 0,
      fp = 0,
      fq = 0;
    const bub = (r) => {
      const a = cfg.BUBBLE * 0.62;
      if (r < a) return 1;
      const t = (r - a) / (cfg.BUBBLE - a);
      return t >= 1 ? 0 : 1 - t * t * (3 - 2 * t);
    }; // exactly 1/r^2 inside the vacuole, nothing beyond it
    function halo(x, y) {
      // the finger: a smooth blob of dark matter. It touches nothing, it only bends
      for (const d of w.dents) {
        const dx = d.x - x,
          dy = d.y - y,
          q = dx * dx + dy * dy;
        if (q >= d.L2) continue;
        const V = d.V2 * d.k,
          s = 1 / (d.L2 + d.e2),
          f = V * (1 / (q + d.e2) - s);
        fx += dx * f;
        fy += dy * f;
        fU += 0.5 * V * (log((d.L2 + d.e2) / (q + d.e2)) - (d.L2 - q) * s);
        const k = d.k * (cfg.DRAG * (1 - q / d.L2) + (2.2 * d.e2) / (q + d.e2));
        let u = d.vx,
          v = d.vy;
        if (d.s) {
          const X = x - d.s.x,
            Y = y - d.s.y,
            r = sqrt(X * X + Y * Y) + 20,
            o =
              (sqrt(d.s.gm / r) / r) *
              d.turn *
              ss(cfg.BUBBLE * 0.75, cfg.BUBBLE * 0.45, r);
          u -= Y * o;
          v += X * o;
        }
        fk += k;
        fp += k * u;
        fq += k * v;
      }
    }
    function field(x, y, skip) {
      fx = fy = fU = fk = fp = fq = 0;
      for (const o of w.big) {
        if (o === skip) continue;
        const dx = o.x - x,
          dy = o.y - y,
          q = dx * dx + dy * dy,
          r = sqrt(q),
          z = bub(r);
        if (!z) continue;
        const g = o.gm * z,
          k = r < o.rc ? g / o.rc ** 3 : g / (q * r);
        fx += dx * k;
        fy += dy * k;
        fU += r < o.rc ? (g * (1.5 - (0.5 * q) / o.rc ** 2)) / o.rc : g / r;
      }
      halo(x, y);
      fU /= c() ** 2;
    }
    // implicit midpoint: time-reversible and symplectic, so orbits neither gain nor lose energy
    function fall(h) {
      const B = w.big,
        n = B.length,
        c2 = c() ** 2;
      let tm = 1e9;
      w.gw = null;
      for (const b of B) {
        b.xm = b.x + b.vx * h * 0.5;
        b.ym = b.y + b.vy * h * 0.5;
        b.um = b.ux;
        b.wm = b.uy;
      }
      for (let s = 0; s < 3; s++) {
        for (let i = 0; i < n; i++) {
          const b = B[i];
          fx = fy = fU = fk = fp = fq = 0;
          for (let j = 0; j < n; j++) {
            if (j === i) continue;
            const o = B[j],
              dx = o.xm - b.xm,
              dy = o.ym - b.ym,
              q = dx * dx + dy * dy,
              r = sqrt(q),
              e = o.rc + b.rc,
              z = bub(r);
            if (!z) continue;
            const g = o.gm * z;
            let k;
            if (r < e) {
              k = g / (e * e * e);
              fU += (g * (1.5 - (0.5 * q) / (e * e))) / e;
            } else {
              k = g / (q * r);
              fU += g / r;
            }
            fx += dx * k;
            fy += dy * k;
            if (!s && j > i) {
              const t = (q * max(r, e)) / (o.gm + b.gm);
              if (t < tm) tm = t;
            }
          }
          halo(b.xm, b.ym);
          if (b.pin) {
            const p = b.pin,
              k = p.mate ? 0.5 : 1,
              X = (p.mate ? (b.xm + p.mate.xm) * k : b.xm) - p.x,
              Y = (p.mate ? (b.ym + p.mate.ym) * k : b.ym) - p.y,
              u = p.mate ? (b.um + p.mate.um) * k : b.um,
              v = p.mate ? (b.wm + p.mate.wm) * k : b.wm;
            fx -= 36 * X + 7 * u;
            fy -= 36 * Y + 7 * v;
          } // a star rests in its own dark halo
          const U = min(1.9, fU / c2),
            ps = 1 + U / 2,
            p2 = ps * ps,
            p4 = p2 * p2,
            al = (2 - ps) / ps,
            u2 = b.um * b.um + b.wm * b.wm,
            E = sqrt(1 + u2 / (c2 * p4)),
            f = E / p2 + (al * u2) / (c2 * p4 * ps * E);
          b.ax = fx * f - fk * b.um + fp;
          b.ay = fy * f - fk * b.wm + fq;
          b.V = al / (p4 * E);
          b.F = al / p4;
          b.p4 = p4;
          b.U = U;
          b.rate = al / E;
        }
        waves(h);
        for (const b of B) {
          b.um = b.ux + b.ax * h * 0.5;
          b.wm = b.uy + b.ay * h * 0.5;
          b.xm = b.x + b.um * b.V * h * 0.5;
          b.ym = b.y + b.wm * b.V * h * 0.5;
        }
      }
      const top = 16 * c2;
      for (const b of B) {
        b.ux = 2 * b.um - b.ux;
        b.uy = 2 * b.wm - b.uy;
        const uu = b.ux * b.ux + b.uy * b.uy;
        if (uu > top) {
          const k = sqrt(top / uu);
          b.ux *= k;
          b.uy *= k;
        } // 0.97 c is fast enough
        b.x = 2 * b.xm - b.x;
        b.y = 2 * b.ym - b.y;
        b.vx = b.ux * b.V;
        b.vy = b.uy * b.V;
      }
      w.tdyn = sqrt(tm);
    }
    function waves(h) {
      // two heavy compact bodies lose orbital energy to gravitational waves (Peters 1964)
      const B = w.big,
        c5 = c() ** 5;
      for (let i = 0; i < B.length; i++) {
        const a = B[i];
        if (a.m < 8) continue;
        for (let j = i + 1; j < B.length; j++) {
          const b = B[j];
          if (b.m < 8 || (a.pin && b.pin)) continue;
          const dx = b.xm - a.xm,
            dy = b.ym - a.ym,
            r = hypot(dx, dy),
            M = a.gm + b.gm;
          if (M / (c() ** 2 * r) < 0.025) continue;
          const eta = (a.m * b.m) / (a.m + b.m) ** 2,
            k = min(3, (6.4 * eta * M ** 3) / (c5 * r ** 4)),
            u = (b.um - a.um) * k,
            v = (b.wm - a.wm) * k,
            fa = b.m / (a.m + b.m),
            fb = 1 - fa;
          a.ax += u * fa;
          a.ay += v * fa;
          b.ax -= u * fb;
          b.ay -= v * fb;
          const om = ((b.wm - a.wm) * dx - (b.um - a.um) * dy) / (r * r),
            A = (eta * M * M) / (r * c() ** 4);
          if (!w.gw || A > w.gw.A)
            w.gw = {
              x: (a.xm * a.m + b.xm * b.m) / (a.m + b.m),
              y: (a.ym * a.m + b.ym * b.m) / (a.m + b.m),
              A,
              om,
              ph: 2 * atan2(dy, dx),
            };
        }
      }
    }

    /* ---- 5. impacts: momentum and spin are kept, energy becomes heat, spray and ringing ---- */
    function outcome(ma, mb, ra, rb, nx, ny, vx, vy, k) {
      const M = ma + mb,
        bg = max(ma, mb),
        sm = min(ma, mb),
        Rb = ma >= mb ? ra : rb,
        rs = ma >= mb ? rb : ra,
        v = hypot(vx, vy) || 1e-6,
        sn = min(1, abs(vx * ny - vy * nx) / v),
        vm = sqrt((2 * G() * M) / (ra + rb)),
        g = ((bg - sm) / M) ** 2,
        th = (1 - sn) ** 2.5,
        vcr = vm * (2.43 * g * th - 0.0408 * g + 1.86 * th + 1.08),
        mu = (ma * mb) / M,
        l = (Rb + rs) * (1 - sn),
        al = l >= 2 * rs ? 1 : (3 * rs * l * l - l ** 3) / (4 * rs ** 3),
        mi = max(1e-6, al * sm),
        ma2 = (mi * bg) / (mi + bg),
        q = sm / bg,
        Q = (0.5 * mu * v * v) / M,
        Qs =
          ((3 * G() * M) / rad(M, k)) *
          ((q + 1) ** 2 / (4 * q)) ** 0.802 *
          (mu / ma2) ** 1.445,
        x = Q / Qs;
      return {
        v,
        vm,
        vcr,
        sn,
        x,
        M,
        mu,
        graze: v > vcr && sn > Rb / (Rb + rs),
        f: x < 1.8 ? 1 - 0.5 * x : 0.1 * (x / 1.8) ** -1.5,
      };
    }
    function heat(b, E, nx, ny, E0 = E) {
      // E joules spread through the body, the skin under the impact takes the first blow
      const d = E / (b.m * cfg.CP);
      b.Ti = min(b.you ? 6000 : 3800, (b.Ti || 300) + d);
      if (b.you && b.k === "planet") {
        const n = toBody(nx, ny),
          pw = min(5200, (E0 / (b.m * cfg.CP)) * 22),
          wd = mix(0.93, 0.55, cl(E0 / (b.m * 2500), 0, 1));
        for (let f = 0; f < GEO.N; f++) {
          const q =
            GEO.mid[f * 3] * n[0] +
            GEO.mid[f * 3 + 1] * n[1] +
            GEO.mid[f * 3 + 2] * n[2];
          if (q > wd) b.T[f] = min(6500, b.T[f] + (pw * (q - wd)) / (1 - wd));
        }
      }
    }
    const TILT = 0.41; // 23.4°, leaning away from the viewer
    function toBody(nx, ny) {
      const y = ny * cos(TILT),
        z = -ny * sin(TILT),
        ca = cos(-you.a),
        sa = sin(-you.a);
      return [nx * ca - y * sa, nx * sa + y * ca, z];
    }
    function spray(x, y, ux, uy, m, k, T, ttl = 1e9) {
      if (P.n >= NP) return false;
      const i = P.n++;
      P.x[i] = x;
      P.y[i] = y;
      P.u[i] = ux;
      P.v[i] = uy;
      P.m[i] = m;
      P.k[i] = k;
      P.g[i] = T / 1000;
      P.t[i] = ttl;
      P.a[i] = 0;
      return true;
    }
    function impact(a, b) {
      // a stays, b is gone (or both bounce off when it is a fast graze)
      if (b.k === "rock") {
        const k = toU(a, b.ux, b.uy);
        b.ux *= k;
        b.uy *= k;
      }
      const dx = b.x - a.x,
        dy = b.y - a.y,
        d = hypot(dx, dy) || 1,
        nx = dx / d,
        ny = dy / d,
        vx = b.ux - a.ux,
        vy = b.uy - a.uy,
        k = a.k === "star" || b.k === "star" ? "star" : "planet",
        o = outcome(a.m, b.m, a.r, b.r, nx, ny, vx, vy, k),
        M = o.M,
        mu = o.mu;
      const Ia = 0.4 * a.m * a.r ** 2,
        Ib = 0.4 * b.m * b.r ** 2,
        vn = vx * nx + vy * ny,
        tx = -ny,
        ty = nx,
        vt = vx * tx + vy * ty;
      if (o.graze && vn < 0) {
        // hit and run
        const jn = -mu * vn,
          jt = -mu * vt * 0.18, // nothing bounces: what they had along the line of centres becomes heat, and they drag on each other as they slide past
          ix = nx * jn + tx * jt,
          iy = ny * jn + ty * jt;
        a.ux -= ix / a.m;
        a.uy -= iy / a.m;
        b.ux += ix / b.m;
        b.uy += iy / b.m;
        a.w -= (jt * a.r) / Ia;
        b.w -= (jt * b.r) / Ib;
        const E = 0.5 * mu * (o.v ** 2 - (vt * 0.82) ** 2),
          p = a.r + b.r - d + 1;
        a.x -= (nx * p * b.m) / M;
        a.y -= (ny * p * b.m) / M;
        b.x += (nx * p * a.m) / M;
        b.y += (ny * p * a.m) / M;
        heat(a, (E * b.m) / M, nx, ny);
        heat(b, (E * a.m) / M, -nx, -ny);
        bend(a, nx, ny, -0.12, 0.05);
        if (b.k === "rock") {
          const k = toV(a, b.ux, b.uy);
          b.ux *= k;
          b.uy *= k;
        }
        out("graze", {
          x: a.x + nx * a.r,
          y: a.y + ny * a.r,
          E,
          m: min(a.m, b.m),
          you: !!a.you || !!b.you,
          r: a.r,
        });
        return false;
      }
      const m1 = max(0.15, M * o.f),
        me = M - m1,
        X = (a.x * a.m + b.x * b.m) / M,
        Y = (a.y * a.m + b.y * b.m) / M,
        px = a.ux * a.m + b.ux * b.m,
        py = a.uy * a.m + b.uy * b.m;
      let Lz = mu * (dx * vy - dy * vx) + Ia * a.w + Ib * (b.w || 0);
      const bind =
          0.6 * G() * ((M * M) / rad(M, k) - a.m ** 2 / a.r - b.m ** 2 / b.r) -
          (G() * a.m * b.m) / (a.r + b.r),
        Lb = (a.m / M) * d + b.r,
        La = (b.m / M) * d + a.r;
      let ex = 0,
        ey = 0,
        Ke = 0,
        used = 0,
        sx = 0,
        sy = 0;
      const K = me > 1e-4 ? cl(round(me / 0.03), 5, 70) : 0,
        r1 = rad(m1, k),
        ve = sqrt((2 * G() * m1) / r1),
        cx = px / M,
        cy = py / M,
        q = me / max(1, K),
        sg = vt >= 0 ? 1 : -1;
      const fling = (th, rr, u, v, q, kind, T) => {
        const k1 = toV(a, cx + u, cy + v);
        if (
          !spray(
            X + cos(th) * rr,
            Y + sin(th) * rr,
            (cx + u) * k1,
            (cy + v) * k1,
            q,
            kind,
            T,
          )
        )
          return false;
        ex += q * (cx + u);
        ey += q * (cy + v);
        Ke += 0.5 * q * (u * u + v * v);
        used += q;
        sx += q * cos(th) * rr;
        sy += q * sin(th) * rr;
        Lz -= q * rr * (cos(th) * v - sin(th) * u);
        return true;
      };
      for (let i = 0; i < K; i++) {
        const th = atan2(ny, nx) + gs() * 1.05 + sg * 0.35,
          s = ve * (1.01 + 0.45 * rnd() * min(2, o.v / o.vm));
        if (
          !fling(
            th,
            r1 + 5,
            cos(th) * s,
            sin(th) * s,
            q,
            k === "star" ? 1 : 2,
            k === "star" ? 0 : R(1.6, 3.4) * 1000,
          )
        )
          break;
      }
      const wb = sqrt((G() * (M - used)) / r1 ** 3) * 0.7,
        Im = 0.4 * (M - used) * r1 ** 2,
        over = abs(Lz) - Im * wb; // too much spin to hold together: the rest goes into a ring, the way the Moon began
      if (over > 0) {
        const s = sgn(Lz),
          rr = r1 * 2,
          vo = sqrt((G() * (M - used)) / rr),
          mr = min((M - used) * 0.08, over / (rr * vo)),
          n = cl(round(mr * 120), 4, 60);
        for (let i = 0; i < n; i++) {
          const th = (TAU * (i + rnd())) / n,
            r = r1 * R(1.6, 2.5),
            v = sqrt((G() * (M - used)) / r) * s;
          if (
            !fling(
              th,
              r,
              -sin(th) * v,
              cos(th) * v,
              mr / n,
              k === "star" ? 1 : 2,
              1500,
            )
          )
            break;
        }
      }
      const kept = M - used,
        mb = b.m,
        E0 = 0.5 * mu * o.v ** 2,
        X1 = X - sx / kept,
        Y1 = Y - sy / kept,
        ox = a.x - X1,
        oy = a.y - Y1; // the centre of mass stays put too
      Lz -=
        kept *
        (((X1 - X) * (used * cy - ey)) / kept -
          ((Y1 - Y) * (used * cx - ex)) / kept);
      a.x = X1;
      a.y = Y1;
      a.m = kept;
      a.ux = (px - ex) / kept;
      a.uy = (py - ey) / kept;
      const born = k === "star" && a.you && a.k !== "star";
      if (k === "star") a.k = "star";
      if (b.Ti > a.Ti) a.Ti = mix(a.Ti, b.Ti, mb / M);
      size(a);
      const I = 0.4 * a.m * a.r ** 2;
      a.w = Lz / I;
      const E = max(0, E0 + max(0, bind) - Ke - 0.5 * I * a.w ** 2);
      heat(a, E, nx, ny, E0);
      bend(
        a,
        nx,
        ny,
        (La + Lb) / 2 / a.r - 1,
        (Lb - La) / 2 / a.r,
        ((-vn / a.r) * mb) / M,
      );
      a.ox = ox;
      a.oy = oy;
      out("merge", {
        x: X + nx * a.r * 0.6,
        y: Y + ny * a.r * 0.6,
        E,
        m: mb,
        f: o.f,
        x0: o.x,
        v: o.v,
        you: !!a.you,
        r: a.r,
        k,
        nx,
        ny,
        M: a.m,
      });
      if (born) {
        you.fuel = 1;
        gust(a.x, a.y, 260, 300);
        out("stage", { s: "star", x: a.x, y: a.y });
      } else if (k === "star" && a.you) you.fuel = min(1, you.fuel + mb / a.m);
      return true;
    }
    function bend(b, nx, ny, A, B, v = 0) {
      if (!b.S) return;
      const S = b.S,
        V = b.Sv,
        A2 = min(A, 0.8),
        v2 = -min(6, abs(v)) * 1.4;
      S[0] += A2 * (1.5 * nx * nx - 0.5);
      S[1] += A2 * 1.5 * nx * ny;
      S[2] += A2 * (1.5 * ny * ny - 0.5);
      V[0] += v2 * (1.5 * nx * nx - 0.5);
      V[1] += v2 * 1.5 * nx * ny;
      V[2] += v2 * (1.5 * ny * ny - 0.5);
      b.ax3 = atan2(ny, nx);
      b.p3 = cl(B, -0.45, 0.45);
      b.v3 = 0;
    } // it starts as long as the two bodies were, then rings down

    /* ---- 6. what touches what ---- */
    const kill = (b) => {
      b.gone = true;
    };
    function contacts() {
      const B = w.big;
      let dead = false;
      for (let i = 0; i < B.length; i++)
        for (let j = i + 1; j < B.length; j++) {
          let a = B[i],
            b = B[j];
          if (a.gone || b.gone) continue;
          if (b.you || (!a.you && b.m > a.m)) [a, b] = [b, a];
          const dx = b.x - a.x,
            dy = b.y - a.y,
            q = dx * dx + dy * dy,
            s = a.r + b.r;
          if (
            b.k === "star" &&
            a.k === "hole" &&
            q < (b.r * cbrt(a.m / b.m) * 1.05 + a.r) ** 2
          ) {
            tear(b, a);
            dead = true;
            continue;
          } // tides win before they touch
          if (q >= s * s) continue;
          if (a.k === "hole" || b.k === "hole") {
            if (a.you && a.k !== "hole") {
              fallThrough(b);
              return;
            }
            if (b.k === "hole" && a.k !== "hole") [a, b] = [b, a];
            if (q > (a.r + b.r * (b.k === "hole" ? 1 : 0.2)) ** 2) continue;
            const M = a.m + b.m,
              loss = b.k === "hole" ? (0.2 * a.m * b.m) / (M * M) : 0,
              m = M * (1 - loss);
            a.x = (a.x * a.m + b.x * b.m) / M;
            a.y = (a.y * a.m + b.y * b.m) / M;
            a.ux = (a.ux * a.m + b.ux * b.m) / M;
            a.uy = (a.uy * a.m + b.uy * b.m) / M;
            a.m = m;
            size(a);
            kill(b);
            dead = true;
            if (b.cell && b.host === undefined) w.spent[b.cell] = 1;
            out("swallow", {
              x: a.x,
              y: a.y,
              m: b.m,
              you: !!a.you,
              hole: b.k === "hole",
              E: M * loss,
              r: a.r,
            });
            continue;
          }
          if (a.you && a.k === "planet" && b.k === "star") {
            if (a.m < b.m * 0.5) {
              undo(b);
              return;
            }
          }
          if (
            (b.k === "star" && a.k === "planet" && !a.you) ||
            (a.k === "star" && b.k === "planet" && !a.you)
          ) {
            const st = a.k === "star" ? a : b,
              pl = st === a ? b : a;
            {
              const M = st.m + pl.m;
              st.ux = (st.ux * st.m + pl.ux * pl.m) / M;
              st.uy = (st.uy * st.m + pl.uy * pl.m) / M;
              st.m = M;
              size(st);
            }
            kill(pl);
            dead = true;
            for (let n = 0; n < 14; n++) {
              const t = atan2(pl.y - st.y, pl.x - st.x) + gs() * 0.4;
              spray(
                st.x + cos(t) * (st.r + 3),
                st.y + sin(t) * (st.r + 3),
                cos(t) * R(200, 430),
                sin(t) * R(200, 430),
                pl.m * 0.01,
                2,
                4200,
              );
            }
            out("plunge", { x: pl.x, y: pl.y, m: pl.m });
            continue;
          }
          if (impact(a, b)) {
            kill(b);
            dead = true;
            if (b.k === "star" && b.cell) w.spent[b.cell] = 1;
          }
        }
      for (const o of w.rocks) {
        if (o.gone) continue;
        for (const b of B) {
          if (b.gone) continue;
          const dx = o.x - b.x,
            dy = o.y - b.y,
            q = dx * dx + dy * dy;
          if (
            b.k !== "planet" &&
            q < (b.r + 34 * cbrt(b.m) * 0.5) ** 2 &&
            b.k === "hole"
          ) {
            shred(o, b);
            break;
          } // inside the Roche limit
          if (q < (b.r + o.r) ** 2) {
            if (b.k === "star" || b.k === "hole") {
              kill(o);
              if (b.you) gain(b, o.m, o.ux, o.uy);
              for (let n = 0; n < 7; n++) {
                const t = atan2(dy, dx) + gs() * 0.5;
                spray(
                  b.x + cos(t) * (b.r + 2),
                  b.y + sin(t) * (b.r + 2),
                  cos(t) * R(120, 300) + b.vx,
                  sin(t) * R(120, 300) + b.vy,
                  1e-4,
                  2,
                  3800,
                  1.4,
                );
              }
              out("plunge", { x: o.x, y: o.y, m: o.m });
            } else if (impact(b, o)) kill(o);
            break;
          }
        }
      }
      if (dead) w.big = B.filter((b) => !b.gone);
      w.rocks = w.rocks.filter((o) => !o.gone);
    }
    // two ways to say how fast something moves: dx/dt (grains, rocks) and momentum per mass (bodies). Both conversions use the metric where b is
    const toU = (b, vx, vy) => {
        const F = b.F || 1,
          p4 = b.p4 || 1,
          q = ((vx * vx + vy * vy) * p4) / (F * F * p4 * p4 * c() ** 2);
        return 1 / (F * sqrt(1 - min(0.94, q)));
      },
      toV = (b, ux, uy) =>
        (b.F || 1) / sqrt(1 + (ux * ux + uy * uy) / (c() ** 2 * (b.p4 || 1)));
    function gain(b, m, vx, vy) {
      const M = b.m + m,
        k = toU(b, vx, vy),
        ux = vx * k,
        uy = vy * k;
      b.ux = (b.ux * b.m + ux * m) / M;
      b.uy = (b.uy * b.m + uy * m) / M;
      b.m = M;
      size(b);
    }
    function shred(o, b) {
      kill(o);
      const n = cl(round(o.m * 160), 6, 26);
      for (let i = 0; i < n; i++) {
        const s = (i / n - 0.5) * 2,
          dx = b.x - o.x,
          dy = b.y - o.y,
          d = hypot(dx, dy);
        spray(
          o.x + (dx / d) * s * o.r,
          o.y + (dy / d) * s * o.r,
          o.ux + (dx / d) * s * 26 + gs() * 6,
          o.uy + (dy / d) * s * 26 + gs() * 6,
          o.m / n,
          2,
          1500,
        );
      }
      out("tear", { x: o.x, y: o.y, m: o.m });
    }
    function tear(s, h) {
      // a star torn into a stream: half falls in, half escapes
      kill(s);
      if (s.cell && !s.host) w.spent[s.cell] = 1;
      const n = min(260, NP - P.n);
      for (let i = 0; i < n; i++) {
        const t = TAU * rnd(),
          q = s.r * sqrt(rnd()),
          dx = cos(t) * q,
          dy = sin(t) * q;
        spray(
          s.x + dx,
          s.y + dy,
          s.vx + gs() * 14 - dy * 0.5,
          s.vy + gs() * 14 + dx * 0.5,
          s.m / n,
          1,
          3000,
        );
      }
      out("disrupt", { x: s.x, y: s.y, m: s.m, you: !!h.you });
    }

    /* ---- 7. the swarm: dust, hydrogen, spray, light ---- */
    const SX = F32(40),
      SY = F32(40),
      SG = F32(40),
      SR = F32(40),
      SL = F32(40),
      QX = F32(40),
      QY = F32(40),
      SK = [];
    function drop(i) {
      const n = --P.n;
      if (i !== n)
        for (const k of ["x", "y", "u", "v", "g", "m", "t", "a", "k"])
          P[k][i] = P[k][n];
    }
    function swarm(h) {
      let ns = 0;
      const c1 = c(),
        c2 = c1 * c1,
        L2 = cfg.BUBBLE ** 2,
        A2 = L2 * 0.62 ** 2;
      for (const b of w.big) {
        if (
          (b.m < 0.25 && !b.you) ||
          ns >= 40 ||
          abs(b.x - you.x) > 1900 ||
          abs(b.y - you.y) > 1900
        )
          continue;
        SX[ns] = b.x;
        SY[ns] = b.y;
        SG[ns] = b.gm;
        SR[ns] = b.r;
        SL[ns] = min(L2, b.gm / 0.35);
        QX[ns] = QY[ns] = 0;
        SK[ns++] = b;
      } // beyond SL its pull is under a third of a pixel per second squared
      const nd = w.dents.length,
        far = 2300 ** 2,
        h1 = h,
        odd = (w.tick = (w.tick || 0) + 1),
        holds = you.m >= cfg.GIANT || you.k !== "planet",
        push = you.k === "star" ? you.gm * 0.22 : 0;
      let boilX = 0;
      for (let i = P.n - 1; i >= 0; i--) {
        const k = P.k[i];
        let x = P.x[i],
          y = P.y[i];
        h = h1;
        if (abs(x - you.x) > 760 || abs(y - you.y) > 900) {
          if ((i + odd) & 1) continue;
          h *= 2;
        }
        P.a[i] += h;
        if ((P.t[i] -= h) <= 0) {
          drop(i);
          continue;
        }
        if (k === 4) {
          P.x[i] = x + P.u[i] * h;
          P.y[i] = y + P.v[i] * h;
          continue;
        }
        let gx = 0,
          gy = 0,
          U = 0,
          hit = -1;
        for (let j = 0; j < ns; j++) {
          const dx = SX[j] - x,
            dy = SY[j] - y,
            q = dx * dx + dy * dy;
          if (q > SL[j]) continue;
          const r = SR[j];
          if (
            q < r * r &&
            (k !== 1 || SK[j].k !== "planet" || SK[j].m >= cfg.GIANT)
          ) {
            hit = j;
            break;
          }
          let f = SG[j] / ((q + 20) * sqrt(q + 20));
          if (q > A2) f *= bub(sqrt(q));
          gx += dx * f;
          gy += dy * f;
          U += f * q;
          if (k !== 3 && q < SR[j] * SR[j] * 25) {
            const m = P.m[i] * f;
            QX[j] += m * dx;
            QY[j] += m * dy;
          } // close by, the grain pulls back
          if (k !== 3 && SK[j].k === "hole" && q < r * r * 130) {
            const d = sqrt(q),
              vc = sqrt(SG[j] / d),
              sx = P.u[i] - SK[j].vx,
              sy = P.v[i] - SK[j].vy,
              sg = -dx * sy + dy * sx > 0 ? -1 : 1,
              e = h * min(1.1, (2.2 * r) / d);
            P.u[i] += (SK[j].vx - (dy / d) * vc * sg * 0.985 - P.u[i]) * e;
            P.v[i] += (SK[j].vy + (dx / d) * vc * sg * 0.985 - P.v[i]) * e;
            P.g[i] = max(P.g[i], min(11, 9.5 * ((r * 2.2) / d) ** 0.75));
          } // viscosity feeds the disc; it glows as r^-3/4
        }
        if (hit >= 0) {
          const b = SK[hit];
          if (b.you && k !== 3) eat(i);
          else if (k === 3 && b.you && b.k === "planet")
            you.Ti = min(6000, you.Ti + 2);
          else if (b.k === "planet" && k !== 3) {
            const m = P.m[i];
            gain(b, m, P.u[i], P.v[i]);
          }
          drop(i);
          continue;
        }
        for (let j = 0; j < nd; j++) {
          const d = w.dents[j],
            dx = d.x - x,
            dy = d.y - y,
            q = dx * dx + dy * dy;
          if (q < d.L2) {
            const f = d.V2 * d.k * (1 / (q + d.e2) - 1 / (d.L2 + d.e2));
            gx += dx * f;
            gy += dy * f;
            if (k === 1) {
              const e = (d.k * 1.6 * d.e2) / (q + d.e2);
              gx += e * (d.vx - P.u[i]);
              gy += e * (d.vy - P.v[i]);
            }
          }
        } // gas shocks and settles, dust streams through itself
        U /= c2;
        if (k === 3) {
          // Space around one mass acts on light like glass of index n = ψ³/φ. Exact, also close by.
          const ps = 1 + U / 2,
            ph = max(0.02, 1 - U / 2),
            n = min(20, ps ** 3 / ph);
          let a = P.u[i],
            b = P.v[i];
          const g = gx * a + gy * b,
            s = ((h / c1) * (1.5 / ps + 0.5 / ph)) / n;
          a += (gx - g * a) * s;
          b += (gy - g * b) * s;
          const l = hypot(a, b) || 1,
            v = c1 / n;
          P.u[i] = a / l;
          P.v[i] = b / l;
          P.x[i] = x + (a / l) * v * h;
          P.y[i] = y + (b / l) * v * h;
        } // light bends twice as much, and slows
        else {
          const f = 1 / (1 + U / 2) ** 6;
          let u = P.u[i] + gx * f * h,
            v = P.v[i] + gy * f * h;
          if (k === 1 && push) {
            const dx = x - you.x,
              dy = y - you.y,
              q = dx * dx + dy * dy;
            if (q < 9e4 && q > 1) {
              const s = (push / (q * sqrt(q))) * h;
              u += dx * s;
              v += dy * s;
            }
          }
          P.u[i] = u;
          P.v[i] = v;
          P.x[i] = x + u * h;
          P.y[i] = y + v * h;
          if (k === 2 || P.g[i] > 0.5) {
            P.g[i] *= exp(-h * 0.55);
            if (k === 2 && P.g[i] < 0.6) P.k[i] = 0;
          }
        }
        const dx = x - you.x,
          dy = y - you.y;
        if (dx * dx + dy * dy > far) drop(i);
      }
      h = h1;
      for (let j = 0; j < ns; j++) {
        const b = SK[j];
        b.ux -= (QX[j] * h) / b.m;
        b.uy -= (QY[j] * h) / b.m;
      }
      if (you.k === "hole" || you.m < 4) return;
      // ring particles collide with each other, so a ring settles around you
      const r0 = you.r * 1.2,
        r1 = you.r * 3.4;
      for (let i = 0; i < P.n; i++) {
        if (P.k[i] === 3) continue;
        const dx = P.x[i] - you.x,
          dy = P.y[i] - you.y,
          q = dx * dx + dy * dy;
        if (q > r1 * r1 || q < r0 * r0) continue;
        const d = sqrt(q),
          vc = sqrt(you.gm / d),
          sx = P.u[i] - you.vx,
          sy = P.v[i] - you.vy,
          sg = dx * sy - dy * sx > 0 ? 1 : -1,
          e = h * 0.55;
        P.u[i] += (you.vx - (dy / d) * vc * sg - P.u[i]) * e;
        P.v[i] += (you.vy + (dx / d) * vc * sg - P.v[i]) * e;
      }
    }
    function eat(i) {
      const m = P.m[i],
        k = P.k[i],
        dx = P.x[i] - you.x,
        dy = P.y[i] - you.y,
        d = hypot(dx, dy) || 1,
        ru = P.u[i] - you.vx,
        rv = P.v[i] - you.vy,
        E = 0.5 * m * (ru * ru + rv * rv);
      you.w += ((m * (dx * rv - dy * ru)) / (0.4 * you.m * you.r ** 2)) * 0.6;
      gain(you, m, P.u[i], P.v[i]);
      if (you.k === "planet") heat(you, E * 0.55, dx / d, dy / d, E * 1.5);
      if (you.k === "star" && k === 1)
        you.fuel = min(1, you.fuel + (m / you.m) * 2.6);
      w.fed = (w.fed || 0) + m;
      out("eat", { k, m, x: P.x[i], y: P.y[i], E });
    }

    /* ---- 8. you: shape, heat, life, and what you turn into ---- */
    function body(h) {
      const y = you,
        N = GEO.N,
        c2 = c() ** 2;
      y.a += y.w * h;
      y.grace -= h;
      {
        const k = exp(-h * 9);
        y.ox *= k;
        y.oy *= k;
      }
      w.tau += h * (y.rate || 1);
      // tides stretch you along the line to the mass, by the tidal tensor; the shape rings at Kelvin's frequency
      let xx = 0,
        xy = 0,
        yy = 0,
        td = 0,
        near = null,
        lit = 0;
      const fl = y.k === "planet" ? ss(4, cfg.GIANT, y.m) : 1,
        K = (mix(0.3, 0.9, fl) * y.r ** 3) / y.gm; // rock is stiff (Earth's Love number is 0.6), gas is not
      for (const b of w.big) {
        if (b === y) continue;
        const dx = b.x - y.x,
          dy = b.y - y.y,
          q = dx * dx + dy * dy,
          r = sqrt(q),
          e = b.gm / (q * r);
        xx += e * ((3 * dx * dx) / q - 1);
        xy += (e * 3 * dx * dy) / q;
        yy += e * ((3 * dy * dy) / q - 1);
        const t = (b.gm / y.gm) * (y.r / r) ** 3;
        if (t > td) {
          td = t;
          near = b;
        }
        if (b.k === "star") lit += (starHz(b.m) / r) ** 2;
      }
      y.tide = td;
      const S = y.S,
        V = y.Sv,
        om = (mix(2.455, 0.8, fl) * y.gm) / y.r ** 3, // rock rings the way Earth does (0S2: 53.9 minutes), gas at Kelvin's frequency
        eq = [xx * K, xy * K, yy * K];
      let pw = 0;
      for (let i = 0; i < 3; i++) {
        const e = cl(eq[i], -0.75, 0.95);
        V[i] += (-om * (S[i] - e) - 1.3 * V[i]) * h;
        S[i] = cl(S[i] + V[i] * h, -0.8, 1);
        pw += V[i] * V[i];
      }
      y.v3 += (-om * 2.3 * y.p3 - 2 * y.v3) * h;
      y.p3 += y.v3 * h;
      if (y.k !== "hole")
        y.Ti = min(6500, y.Ti + ((0.05 * pw * y.r ** 2) / cfg.CP) * h);
      if (td > 0.33 && y.k !== "hole" && near && y.m > 0.4) {
        // your surface reaches beyond your own Hill sphere: you come apart at both ends
        y.shed += min(0.4, (td / 0.33 - 1) * 0.14) * y.m * h;
        const q = max(0.008, y.m * 0.006);
        while (y.shed > q) {
          y.shed -= q;
          const s = rnd() < 0.5 ? 1 : -1,
            dx = near.x - y.x,
            dy = near.y - y.y,
            d = hypot(dx, dy) || 1,
            e =
              y.r *
                (1 +
                  0.9 *
                    max(
                      0,
                      (S[0] * dx * dx) / d / d +
                        (2 * S[1] * dx * dy) / d / d +
                        (S[2] * dy * dy) / d / d,
                    )) +
              3;
          if (
            spray(
              y.x + (dx / d) * e * s + gs() * 2,
              y.y + (dy / d) * e * s + gs() * 2,
              y.vx + (dx / d) * s * 30 + gs() * 8,
              y.vy + (dy / d) * s * 30 + gs() * 8,
              q,
              y.m >= cfg.GIANT ? 1 : 2,
              1300,
            )
          ) {
            y.m -= q;
            size(y);
          }
        }
        if (!w.tearing) {
          w.tearing = true;
          out("roche", {});
        }
      } else w.tearing = false;
      if (y.k === "planet") surface(h, lit);
      w.lit = lit;
      // stages
      if (y.k === "planet") {
        if (y.m >= cfg.GIANT && !y.gas) {
          y.gas = true;
          out("stage", { s: "giant" });
        }
        if (y.m < cfg.GIANT * 0.8) y.gas = false;
        if (y.m >= cfg.STAR) {
          y.k = "star";
          y.fuel = 1;
          size(y);
          gust(y.x, y.y, 260, 300);
          w.quake = 1;
          out("stage", { s: "star", x: y.x, y: y.y });
        }
      } else if (y.k === "star") {
        if (y.nova) {
          y.nova += h;
          if (y.nova > 1.1) bang();
        } else {
          y.fuel -= h / (cfg.BURN * (60 / y.m) ** 1.4);
          if (y.fuel <= 0) {
            y.fuel = 0;
            if (y.m >= cfg.NOVA) {
              y.nova = 1e-3;
              out("collapse", {});
            } else puff();
          }
        }
      } else {
        const q = (cfg.HAWK / (y.m * y.m)) * h;
        y.m -= q;
        y.acc = (y.acc || 0) + q;
        const e = max(0.05, y.m * 0.004);
        let g = 0;
        while (y.acc > e && g++ < 8) {
          y.acc -= e;
          const t = TAU * rnd();
          spray(
            y.x + cos(t) * (y.r + 4),
            y.y + sin(t) * (y.r + 4),
            cos(t),
            sin(t),
            0,
            3,
            cl(260 / y.m, 2, 14) * 1000,
            2.4,
          );
        }
        size(y);
        if (y.m < 5) evaporate();
        else if (y.m >= cfg.CRUNCH) through(true);
      }
    }
    let faceT = 0;
    function surface(h, lit) {
      const y = you,
        N = GEO.N,
        T = y.T,
        Tn = y.Tn,
        L = y.L,
        nb = GEO.nb,
        mid = GEO.mid;
      if ((faceT += h) < 1 / 40) return;
      const dt = min(0.05, faceT);
      faceT = 0;
      let s = null,
        best = 0;
      for (const b of w.big)
        if (b.k === "star") {
          const d = hypot(b.x - y.x, b.y - y.y),
            f = (starHz(b.m) / d) ** 2;
          if (f > best) {
            best = f;
            s = toBody((b.x - y.x) / d, (b.y - y.y) / d);
          }
        }
      const F = 288 ** 4 * lit,
        melt = ss(950, 2100, y.Ti),
        ki = mix(0.03, 4.5, melt),
        kr = (cfg.RAD / (288 ** 3 * 9)) * (1 + 1.2 * y.life),
        D = min(0.3, 5 * dt);
      let sum = 0,
        n = 0,
        hot = 0;
      for (let f = 0; f < N; f++) {
        const mu = s
            ? max(
                0,
                mid[f * 3] * s[0] +
                  mid[f * 3 + 1] * s[1] +
                  mid[f * 3 + 2] * s[2],
              )
            : 0,
          e = F * (0.45 + 2.2 * mu) + 45 ** 4,
          t = T[f],
          lap = (T[nb[f * 3]] + T[nb[f * 3 + 1]] + T[nb[f * 3 + 2]]) / 3 - t;
        let v = t + D * lap + ki * (y.Ti - t) * dt;
        const hot4 = v > 700,
          v4 = hot4 ? 700 ** 3 * v : v ** 4,
          q = kr * (hot4 ? 700 ** 3 : 4 * v ** 3) * dt;
        v -= (kr * (v4 - e) * dt) / (1 + q); // above 700 K a steam atmosphere throttles the heat loss
        Tn[f] = max(40, v);
        sum += v;
        if (v > 2300) hot++;
      }
      y.T = Tn;
      y.Tn = T;
      const mean = sum / N;
      y.Tm = mean;
      y.Ti += (-(ki * (y.Ti - mean)) / 3 - (y.Ti - max(260, mean)) * 0.02) * dt;
      if (hot > N * 0.04) {
        const m = y.m * 0.028 * (hot / N) * dt;
        y.boil = (y.boil || 0) + m;
        const q = max(0.006, y.m * 0.003);
        while (y.boil > q && y.m > 0.3) {
          y.boil -= q;
          const t = TAU * rnd(),
            v = sqrt((2 * y.gm) / y.r) * R(0.95, 1.25);
          if (
            !spray(
              y.x + cos(t) * (y.r + 3),
              y.y + sin(t) * (y.r + 3),
              y.vx + cos(t) * v,
              y.vy + sin(t) * v,
              q,
              2,
              2600,
            )
          )
            break;
          y.m -= q;
          size(y);
        }
      }
      if ((y.caT += dt) > 0.2) {
        y.caT = 0;
        const Q = y.T;
        for (let f = 0; f < N; f++) {
          const t = Q[f],
            ok = t > 258 && t < 328;
          if (L[f]) {
            if (!ok && rnd() < (t > 360 || t < 225 ? 0.6 : 0.05)) L[f] = 0;
            else {
              n++;
              if (L[f] < 250) L[f]++;
            }
          } else if (ok) {
            let c = 0;
            for (let e = 0; e < 3; e++) if (L[nb[f * 3 + e]]) c++;
            if (
              rnd() <
              (c * 0.13 * (isLand(f) ? 1 : 0.42) + 0.00012) * cfg.LIFE
            )
              L[f] = 1;
          }
        }
        y.life = n / N;
      }
    }
    function gust(x, y, r, v) {
      for (let i = 0; i < P.n; i++) {
        if (P.k[i] === 3) continue;
        const dx = P.x[i] - x,
          dy = P.y[i] - y,
          d = hypot(dx, dy) || 1;
        if (d < r) {
          const s = v * (1 - d / r);
          P.u[i] += (dx / d) * s;
          P.v[i] += (dy / d) * s;
          P.g[i] = max(P.g[i], 2.4 * (1 - d / r));
        }
      }
      for (const o of w.rocks) {
        const dx = o.x - x,
          dy = o.y - y,
          d = hypot(dx, dy) || 1;
        if (d < r) {
          o.ux += (dx / d) * v * 0.6 * (1 - d / r);
          o.uy += (dy / d) * v * 0.6 * (1 - d / r);
        }
      }
    }
    function puff() {
      const y = you,
        m = y.m * 0.42,
        n = 150;
      for (let i = 0; i < n; i++) {
        const t = (TAU * i) / n + gs() * 0.02,
          v = 170 + gs() * 16;
        spray(
          y.x + cos(t) * y.r,
          y.y + sin(t) * y.r,
          y.vx + cos(t) * v,
          y.vy + sin(t) * v,
          m / n,
          1,
          5200,
        );
      }
      y.m -= m;
      y.k = "planet";
      y.gas = true;
      y.Ti = 5200;
      y.T.fill(5200);
      y.fuel = 1;
      size(y);
      w.quake = 0.7;
      out("stage", { s: "dwarf", x: y.x, y: y.y });
    }
    function bang() {
      const y = you,
        m = y.m * 0.3,
        n = 320;
      gust(y.x, y.y, 900, 620);
      for (let i = 0; i < n; i++) {
        const t = TAU * rnd(),
          v = 300 + 420 * sqrt(rnd());
        spray(
          y.x + cos(t) * y.r * 0.4,
          y.y + sin(t) * y.r * 0.4,
          y.vx + cos(t) * v,
          y.vy + sin(t) * v,
          m / n,
          i % 3 ? 2 : 1,
          R(5000, 11000),
        );
      }
      light(y.x, y.y, 90);
      y.m -= m;
      y.k = "hole";
      y.nova = 0;
      y.S.fill(0);
      y.Sv.fill(0);
      size(y);
      y.grace = 2;
      w.quake = 2.4;
      out("stage", { s: "hole", x: y.x, y: y.y });
    }
    function light(x, y, n) {
      for (let i = 0; i < n; i++) {
        const t = (TAU * (i + rnd())) / n;
        spray(x + cos(t) * 6, y + sin(t) * 6, cos(t), sin(t), 0, 3, 7000, 2.6);
      }
    }
    function evaporate() {
      light(you.x, you.y, 220);
      w.mode = "fade";
      w.ft = 0;
      w.quake = 1.6;
      out("evaporate", { x: you.x, y: you.y });
    }
    function fallThrough(b) {
      w.mode = "throat";
      w.ft = 0;
      w.th = { x: b.x, y: b.y, m: b.m, crunch: false };
      out("throat", {});
    }
    function through(crunch) {
      w.mode = "throat";
      w.ft = 0;
      w.th = { x: you.x, y: you.y, m: you.m, crunch };
      out("throat", { crunch });
    }

    /* ---- 9. space: star systems in resonant chains, binaries, clouds, wild holes ---- */
    const CELL = 1750,
      h2 = (x, y, k) => {
        let n =
          Math.imul(x, 374761393) ^
          Math.imul(y, 668265263) ^
          Math.imul(k + w.salt, 1274126177);
        n = Math.imul(n ^ (n >>> 13), 1103515245);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
      };
    const HZ = 250,
      vcirc = (gm, r) => sqrt(gm / r) / (1 + gm / (2 * c() ** 2 * r)) ** 3; // exact circular speed in these coordinates
    const ucirc = (gm, r) => {
      const U = gm / (c() ** 2 * r),
        ps = 1 + U / 2,
        al = (2 - ps) / ps;
      return c() * sqrt((U * ps * ps) / (al * (1 - U / ps) - U / (ps * ps)));
    }; // the same orbit as momentum per mass
    const sys = (X, Y) => [
      X * CELL + (X || Y ? (h2(X, Y, 2) - 0.5) * CELL * 0.3 : 0),
      Y * CELL + (X || Y ? (h2(X, Y, 3) - 0.5) * CELL * 0.3 : 0),
    ];
    function add(b) {
      b.a = b.a ?? rnd() * TAU;
      b.w = b.w ?? R(-0.8, 0.8);
      b.vx = b.ux;
      b.vy = b.uy;
      b.Ti = b.Ti || 280;
      size(b);
      w.big.push(b);
      return b;
    }
    function planet(s, r, m, ang, dir, cell) {
      const v = ucirc(s.gm + G() * m, r) * dir;
      return add({
        k: "planet",
        x: s.x + cos(ang) * r,
        y: s.y + sin(ang) * r,
        ux: s.ux - sin(ang) * v,
        uy: s.uy + cos(ang) * v,
        m,
        host: s,
        cell,
        hue: floor(rnd() * HUE.length),
      });
    }
    function rock(s, r, m, ang, dir, e = 0, ice) {
      const v = vcirc(s.gm, r) * dir * (1 - e),
        o = {
          k: "rock",
          x: s.x + cos(ang) * r,
          y: s.y + sin(ang) * r,
          ux: s.ux - sin(ang) * v,
          uy: s.uy + cos(ang) * v,
          m,
          r: max(4, 22 * m ** 0.28),
          a: rnd() * 7,
          w: R(-2, 2),
          Ti: 200,
          ice,
          sh: [R(0.75, 1.2), R(0.75, 1.2), R(0.7, 1.1)],
        };
      w.rocks.push(o);
      return o;
    }
    function disc(s, a, b, n, dir, k = 0, gaps = []) {
      for (let i = 0; i < n; i++) {
        let r,
          g = 0;
        do r = sqrt(mix(a * a, b * b, rnd()));
        while (g++ < 30 && gaps.some(([p, w]) => abs(r - p) < w));
        const t = TAU * rnd(),
          v = vcirc(s.gm, r) * dir;
        if (
          !spray(
            s.x + cos(t) * r,
            s.y + sin(t) * r,
            s.ux - sin(t) * v + gs() * 2.5,
            s.uy + cos(t) * v + gs() * 2.5,
            (k ? cfg.GAS : cfg.DUST) * R(0.6, 1.5) * w.rich,
            k,
            0,
          )
        )
          break;
      }
    }
    const RATIO = [1.5, 1.5, 1.3333, 1.5, 1.6667, 1.6]; // period ratios of the TRAPPIST-1 chain
    function cell(X, Y) {
      const id = X + "," + Y,
        home = !X && !Y,
        [x, y] = sys(X, Y),
        u = home
          ? 0
          : X === 1 && !Y
            ? 0.7
            : !X && Y === -1
              ? 0.55
              : X === -1 && !Y
                ? 0.95
                : !X && Y === 1
                  ? 0.1
                  : h2(X, Y, 1),
        far = home ? 1 : 0.62;
      w.cells.set(id, { x, y, u });
      const star = (M, o = {}) =>
        add({ k: "star", x, y, ux: 0, uy: 0, m: M, cell: id, ...o });
      if (w.spent[id]) {
        return;
      }
      if (u < 0.5) {
        const M = home ? 60 : mix(42, 82, h2(X, Y, 4)),
          s = star(M);
        s.pin = { x, y };
        const dir = h2(X, Y, 5) < 0.5 || home ? 1 : -1,
          hz = starHz(M);
        const gaps = home ? [[HZ, 66]] : [],
          t0 = rnd() * TAU,
          off = floor(h2(X, Y, 7) * 6);
        if (home)
          [
            [0.5, 0.1, 2.3],
            [2, 0.22, 3.9],
            [3, 0.4, 1.2],
            [4, 0.9, 5.4],
          ]
            .slice(0, round(4 * cfg.WORLDS))
            .forEach(([P, m, a]) => {
              const r = hz * P ** (2 / 3);
              gaps.push([r, 10 + r * 0.3 * cbrt(m / 300) * 2]);
              planet(s, r, m, PI / 2 + a, dir, id);
            });
        // periods 1:2 (you):4:6:8
        else {
          let r = hz * 0.5 ** (2 / 3) * 1.1;
          const n = round((5 + floor(h2(X, Y, 6) * 3)) * cfg.WORLDS);
          for (let i = 0; i < n && r < 650; i++) {
            const m = R(0.15, 0.34) * 1.46 ** i * w.rich;
            gaps.push([r, 8 + r * 0.3 * cbrt(m / 300) * 2]);
            planet(s, r, m, t0 + i * 2.4, dir, id);
            r *= RATIO[(i + off) % 6] ** (2 / 3);
          }
        }
        disc(
          s,
          max(s.r * 1.7, hz * 0.6),
          min(600, hz * 2.15),
          round(1250 * far),
          dir,
          0,
          gaps,
        );
        disc(
          s,
          min(560, hz * 2.2),
          min(720, hz * 2.9),
          round(210 * far),
          dir,
          1,
          gaps,
        );
        for (let i = 0; i < round(24 * cfg.ROCKS); i++)
          rock(
            s,
            min(600, hz * (i % 4 ? R(1.74, 2.02) : R(1.62, 1.7))),
            R(0.03, 0.14) * w.rich,
            rnd() * TAU,
            dir,
            R(0, 0.05),
          );
        for (let i = 0; i < 2; i++)
          rock(s, hz * R(2.5, 3), 0.03, rnd() * TAU, dir, R(0.42, 0.6), true);
      } else if (u < 0.66) {
        const M = mix(30, 40, h2(X, Y, 4)),
          d = 230,
          t = rnd() * TAU,
          v = sqrt((G() * M * 2) / d) / 2,
          mk = (q) =>
            star(M * q, {
              x: x + ((cos(t) * d) / 2) * (q > 1 ? -1 : 1),
              y: y + ((sin(t) * d) / 2) * (q > 1 ? -1 : 1),
              ux: -sin(t) * v * (q > 1 ? -1 : 1),
              uy: cos(t) * v * (q > 1 ? -1 : 1),
            });
        const a = mk(1),
          b = mk(1.0001);
        a.pin = { x, y, mate: b };
        b.pin = { x, y, mate: a };
        const s = { x, y, ux: 0, uy: 0, gm: a.gm * 2 };
        disc(s, 430, 690, round(700), 1, 0, [
          [480, 34],
          [629, 40],
        ]);
        for (let i = 0; i < 2; i++)
          planet(
            s,
            480 * 1.31 ** i,
            R(0.4, 1.4) * w.rich,
            rnd() * TAU,
            1,
            id,
          ).host = null;
        for (let i = 0; i < 6; i++)
          rock(s, R(520, 680), R(0.03, 0.12), rnd() * TAU, 1);
      } else if (u < 0.84) {
        const n = round(430 * w.space.H);
        for (let i = 0; i < n; i++)
          if (
            !spray(
              x + gs() * 210,
              y + gs() * 170,
              gs() * 7,
              gs() * 7,
              cfg.GAS * R(0.6, 1.5) * w.rich,
              1,
              0,
            )
          )
            break;
        for (let i = 0; i < 3; i++)
          add({
            k: "planet",
            x: x + R(-190, 190),
            y: y + R(-190, 190),
            ux: gs() * 8,
            uy: gs() * 8,
            m: R(0.6, 2.4) * w.rich,
            cell: id,
            hue: floor(rnd() * 6),
          });
      } else {
        const M = mix(150, 190, h2(X, Y, 4)),
          s = add({
            k: "hole",
            x,
            y,
            ux: 0,
            uy: 0,
            m: M,
            cell: id,
            pin: { x, y },
          });
        disc(s, s.r * 2.7, s.r * 6.5, 640, 1);
        const m = 32,
          r = 520,
          t = rnd() * TAU,
          v = ucirc(s.gm + G() * m, r);
        add({
          k: "star",
          x: x + cos(t) * r,
          y: y + sin(t) * r,
          ux: -sin(t) * v,
          uy: cos(t) * v,
          m,
          host: s,
          cell: id,
        });
      }
    }
    let cellT = 0;
    function cells(h, all) {
      if (cfg.EMPTY || ((cellT -= h) > 0 && !all)) return;
      cellT = 0.3;
      const X = round(you.x / CELL),
        Y = round(you.y / CELL);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const a = X + i,
            b = Y + j,
            id = a + "," + b,
            [x, y] = sys(a, b);
          if (!w.cells.has(id) && hypot(x - you.x, y - you.y) < 1850)
            cell(a, b);
        }
      for (const [id, q] of w.cells)
        if (hypot(q.x - you.x, q.y - you.y) > 2700) {
          w.cells.delete(id);
          w.big = w.big.filter((b) => b.cell !== id || b.you);
        }
      w.big = w.big.filter(
        (b) => b.you || hypot(b.x - you.x, b.y - you.y) < 2900,
      );
      w.rocks = w.rocks.filter((b) => hypot(b.x - you.x, b.y - you.y) < 2300);
    }
    function begin(m = 1) {
      Object.assign(w, {
        mode: "play",
        salt: floor(rnd() * 1e6),
        big: [],
        rocks: [],
        dents: [],
        spent: {},
        gw: null,
        hist: [],
        ft: 0,
        rich: 1 + min(1, (w.aeon - 1) * 0.15),
      });
      w.cells.clear();
      P.n = 0;
      cellT = 0;
      Object.assign(you, {
        k: "planet",
        gas: false,
        m,
        x: 0,
        y: 250,
        ux: 0,
        uy: 0,
        Ti: 300,
        w: 0.55,
        life: 0,
        fuel: 1,
        tide: 0,
        nova: 0,
        p3: 0,
        v3: 0,
        shed: 0,
        acc: 0,
        boil: 0,
        Tm: 280,
      });
      you.S.fill(0);
      you.Sv.fill(0);
      you.T.fill(280);
      you.L.fill(0);
      size(you);
      w.big.push(you);
      cells(0, true);
      const s = w.big.find((b) => b.k === "star" && b.cell === "0,0");
      if (s) {
        you.ux = -ucirc(s.gm + you.gm, HZ);
        you.vx = -vcirc(s.gm + you.gm, HZ);
        you.vy = 0;
      }
      for (let f = 0; f < GEO.N; f++)
        if (isLand(f) && rnd() < 0.12) you.L[f] = 30;
    }
    // through a wild hole: the same you, other constants
    const SPACES = [
      { G: 1, C: 1, H: 1 },
      { G: 1.45, C: 1, H: 1 },
      { G: 1, C: 0.68, H: 1 },
      { G: 1, C: 1, H: 2.4 },
      { G: 0.7, C: 1.2, H: 1.3 },
    ];
    function arrive() {
      const keep = w.th.crunch;
      if (keep) {
        w.aeon++;
        w.space = { ...SPACES[0], id: 0 };
        begin(1);
        out("aeon", { n: w.aeon });
        return;
      }
      let i;
      do i = floor(rnd() * SPACES.length);
      while (i === w.space.id);
      w.space = { ...SPACES[i], id: i };
      Object.assign(w, {
        mode: "play",
        salt: floor(rnd() * 1e6),
        big: [you],
        rocks: [],
        dents: [],
        spent: {},
        hist: [],
      });
      w.cells.clear();
      P.n = 0;
      cellT = 0;
      you.m *= 0.9;
      size(you);
      you.x = -300;
      you.y = 330;
      you.S = [0.8, 0, -0.5];
      you.Sv = [0, 0, 0];
      you.Ti = min(4000, you.Ti + 700);
      you.grace = 1.5;
      cells(0, true);
      {
        const s = w.big.find((b) => b.k === "star" && b.cell === "0,0"),
          r = hypot(you.x, you.y),
          v = s ? ucirc(s.gm + you.gm, r) * 1.06 : 150;
        you.ux = (-you.y / r) * v;
        you.uy = (you.x / r) * v;
        you.vx = you.ux * 0.95;
        you.vy = you.uy * 0.95;
      } // you come out on an open orbit
      out("arrive", { space: w.space });
    }

    /* ---- 10. falling into a star is undone: time runs back along your worldline ---- */
    const KEEP = [
      "x",
      "y",
      "ux",
      "uy",
      "vx",
      "vy",
      "m",
      "a",
      "w",
      "Ti",
      "k",
      "fuel",
    ];
    let snapT = 0;
    function snap(h) {
      if ((snapT -= h) > 0) return;
      snapT = 0.05;
      const n = P.n,
        s = w.hist.length >= 150 ? w.hist.shift() : { p: {} };
      s.t = w.t;
      s.n = n;
      for (const k of ["x", "y", "u", "v", "g", "m", "t", "a", "k"]) {
        if (!s.p[k] || s.p[k].length < n) s.p[k] = new P[k].constructor(NP);
        s.p[k].set(P[k].subarray(0, n));
      }
      s.b = w.big.map((b) => [b, KEEP.map((k) => b[k])]);
      s.r = w.rocks.map((b) => [b, KEEP.map((k) => b[k])]);
      w.hist.push(s);
    }
    const peri = (x, y, u, v, s) => {
      const dx = x - s.x,
        dy = y - s.y,
        r = hypot(dx, dy),
        gm = s.gm / (1 + s.gm / (2 * c() ** 2 * r)) ** 6,
        L = dx * v - dy * u,
        E = 0.5 * (u * u + v * v) - gm / r,
        e = sqrt(max(0, 1 + (2 * E * L * L) / (gm * gm)));
      return (L * L) / gm / (1 + e);
    }; // closest approach of the orbit you are on
    const pair = (s) =>
      s && s.pin && s.pin.mate
        ? {
            x: s.pin.x,
            y: s.pin.y,
            vx: 0,
            vy: 0,
            gm: s.gm * 2,
            r: 290,
            k: s.k,
            two: true,
          }
        : s; // from outside, two stars pull like one
    function undo(hit) {
      // back to the last moment when you were not going to hit it
      const st = pair(hit),
        H = w.hist,
        safe = st.two
          ? 430
          : max(st.r * 1.5 + you.r, you.r * cbrt(hit.m / you.m / 0.33) * 0.95);
      let n = 0;
      for (let i = H.length - 1; i >= 0; i--) {
        n++;
        const v = H[i].b.find((q) => q[0] === you)[1];
        if (n > 16 && peri(v[0], v[1], v[4], v[5], st) > safe * 1.15) break;
      }
      w.hard = w.t - (w.last || -99) < 7;
      w.last = w.t;
      w.safe = safe;
      w.dents = [];
      w.mode = "rewind";
      w.back = n;
      w.from = hit;
      out("rewind", { x: hit.x, y: hit.y });
    }
    function restore(s) {
      P.n = s.n;
      for (const k in s.p) P[k].set(s.p[k].subarray(0, s.n));
      const put = (l) =>
        l.map(([b, v]) => {
          KEEP.forEach((k, i) => (b[k] = v[i]));
          b.gone = false;
          return b;
        });
      w.big = put(s.b);
      w.rocks = put(s.r);
      for (const b of w.big) size(b);
      w.t = s.t;
    }

    /* ---- 11. one frame ---- */
    function dents(h, inp) {
      const s = inp.scale || 1;
      w.scale = s;
      const seen = new Set();
      for (const f of inp.dents || []) {
        let d = w.dents.find((d) => d.id === f.id && !d.free);
        if (!d) w.dents.push((d = { id: f.id, k: 0 }));
        seen.add(d);
        d.x = f.x;
        d.y = f.y;
        d.vx = f.vx || 0;
        d.vy = f.vy || 0;
        d.k = min(1, d.k + h * 15);
      }
      for (const d of w.dents) {
        if (!seen.has(d)) {
          if (!d.free) {
            d.free = true;
            {
              const v = hypot(d.vx, d.vy),
                m = min(1, (0.6 * c()) / (v || 1));
              d.fly = v > 260 * s;
              d.vx *= m;
              d.vy *= m;
            } // not even a flick outruns light
            d.t = d.fly ? 1.5 : 0.14;
            d.t0 = d.t;
            d.k0 = d.k;
          }
          d.t -= h;
          d.k = d.k0 * max(0, d.t / d.t0);
          if (d.fly) {
            d.x += d.vx * h;
            d.y += d.vy * h;
          }
        } // a flick throws the dent across space
        d.s = null;
        let f = 0;
        for (const b of w.big)
          if (!b.you && b.k !== "planet") {
            const q = hypot(b.x - you.x, b.y - you.y),
              g = b.gm / (q * q);
            if (q < cfg.BUBBLE * 0.75 && g > f) {
              f = g;
              d.s = b;
            }
          }
        d.s = pair(d.s);
        if (d.s)
          d.turn =
            (you.x - d.s.x) * (you.vy - d.s.vy) -
              (you.y - d.s.y) * (you.vx - d.s.vx) <
            0
              ? -1
              : 1;
        d.V2 = (cfg.PRESS * s) ** 2 * (d.fly ? 1.6 : 1);
        d.e2 = (cfg.SOFT * s) ** 2;
        d.L2 = (cfg.REACH * s) ** 2;
      }
      w.dents = w.dents.filter((d) => !d.free || d.t > 0);
    }
    function rocksFall(h) {
      for (const o of w.rocks) {
        field(o.x, o.y, null);
        const f = 1 / (1 + fU / 2) ** 6;
        o.ux += fx * f * h;
        o.uy += fy * f * h;
        o.x += o.ux * h;
        o.y += o.uy * h;
        o.a += o.w * h;
        o.Ti += (260 - o.Ti) * h * (0.2 + 0.9 * (o.Ti / 2200) ** 2);
        if (o.ice) {
          let s = null,
            d = 1e9;
          for (const b of w.big)
            if (b.k === "star") {
              const q = hypot(b.x - o.x, b.y - o.y);
              if (q < d) {
                d = q;
                s = b;
              }
            }
          if (s && d < starHz(s.m) * 1.7 && rnd() < h * 46) {
            const e = (o.x - s.x) / d,
              g = (o.y - s.y) / d,
              v = R(230, 330);
            spray(
              o.x,
              o.y,
              o.ux * 0.6 + e * v + gs() * 9,
              o.uy * 0.6 + g * v + gs() * 9,
              0,
              4,
              0,
              R(0.5, 1.2),
            );
          }
        }
      }
    } // a tail always points away from its star
    const beatOf = new WeakMap();
    function beats() {
      for (const b of w.big) {
        const s = b.host;
        if (!s || s.gone || (b.you && 0)) continue;
        const a = atan2(b.y - s.y, b.x - s.x) + PI / 2,
          q = atan2(sin(a), cos(a)),
          p = beatOf.get(b);
        if (p !== undefined && abs(q - p) < 1 && p * q < 0) {
          const r = hypot(b.x - s.x, b.y - s.y);
          out("beat", {
            b,
            x: b.x,
            y: b.y,
            om: sqrt(s.gm / r ** 3),
            m: b.m,
            r,
          });
        }
        beatOf.set(b, q);
      }
    }
    function step(dt, inp = {}) {
      dt = min(dt, 0.05);
      w.quake = max(0, w.quake - dt * 1.6);
      if (w.mode === "rewind") {
        const n = max(1, round(dt * 52));
        for (let i = 0; i < n && w.back > 0; i++, w.back--) {
          const s = w.hist.pop();
          if (!s) {
            w.back = 0;
            break;
          }
          w.cur = s;
          restore(s);
        }
        if (w.back <= 0) {
          w.mode = "play";
          w.slow = 1.4;
          w.dents = [];
          const s = pair(w.from),
            q = w.big.includes(w.from) && hypot(you.x - s.x, you.y - s.y);
          if (q && (w.hard || peri(you.x, you.y, you.vx, you.vy, s) < w.safe)) {
            const r = max(q, w.safe * (s.two ? 1.2 : 1.5)),
              k = r / q,
              L = (you.x - s.x) * you.vy - (you.y - s.y) * you.vx > 0 ? 1 : -1,
              v = ucirc(s.gm + you.gm, r) * L;
            you.x = s.x + (you.x - s.x) * k;
            you.y = s.y + (you.y - s.y) * k;
            you.ux = (-(you.y - s.y) / r) * v;
            you.uy = ((you.x - s.x) / r) * v;
            you.vx = you.ux * 0.9;
            you.vy = you.uy * 0.9;
          } // no safe moment left, or twice in a row: a round orbit
          out("resume", {});
        }
      } else if (w.mode === "throat") {
        w.ft += dt;
        if (w.ft > 2.3) arrive();
      } else if (w.mode === "fade") {
        w.ft += dt;
        swarm(dt);
        if (w.ft > 3.4) {
          w.aeon++;
          w.space = { ...SPACES[0], id: 0 };
          begin(1);
          out("aeon", { n: w.aeon });
        }
      } else {
        let T = dt * cfg.TIME;
        if (w.slow > 0) {
          w.slow -= dt;
          T *= 0.35;
        }
        if (you.nova) T *= 0.6;
        dents(T, inp);
        const n = max(1, ceil(T * 120 - 1e-6)),
          h = T / n;
        for (let i = 0; i < n && w.mode === "play"; i++) {
          w.t += h;
          const s = cl(ceil(h / (0.05 * (w.tdyn || 1))), 1, 14);
          for (let j = 0; j < s; j++) fall(h / s);
          for (const b of w.big)
            if (!(abs(b.x) + abs(b.y) + abs(b.ux) + abs(b.uy) + b.m < 1e9)) {
              if (b.you && w.hist.length) restore(w.hist.pop());
              else b.gone = true;
            }
          contacts();
          if (w.mode === "play") body(h);
        }
        if (w.mode === "play") {
          rocksFall(T);
          swarm(T);
          beats();
          cells(T);
          snap(T);
          for (const b of w.big)
            if (!b.you && b.k === "planet") {
              b.Ti += (290 - b.Ti) * T * (0.1 + 0.45 * (b.Ti / 2200) ** 2);
              b.a += b.w * T;
            }
        }
      }
      const e = ev;
      ev = [];
      return e;
    }

    /* ---- 12. looking ahead ---- */
    const FN = 600;
    let src = [];
    function future(T = 4.6, h = 1 / 60) {
      // where you go if you let go now, and how you would arrive
      const n = min(FN, round(T / h)),
        c2 = c() ** 2,
        X = F32(n),
        Y = F32(n),
        L2 = cfg.BUBBLE ** 2;
      let x = you.x,
        y = you.y,
        u = you.ux,
        v = you.uy,
        hit = null,
        m = 0,
        g = 0,
        k = 0,
        W = 0;
      const S = [];
      for (const b of w.big)
        if (!b.you && b.m > 0.02 && hypot(b.x - you.x, b.y - you.y) < 1300)
          S.push({
            b,
            x: b.x,
            y: b.y,
            u: b.vx,
            v: b.vy,
            gm: b.gm,
            rc: b.rc,
            r: b.r,
            fix: !!b.pin && !b.pin.mate,
            X: F32(n),
            Y: F32(n),
          });
      const me = { x, y, gm: you.gm, rc: you.rc },
        heavy = S.filter((o) => o.gm > 1.2e5);
      if (you.gm > 1.2e5) heavy.push(me);
      const pull = (px, py, l, skip, rc) => {
        g = k = W = 0;
        for (const o of l) {
          if (o === skip) continue;
          const dx = o.x - px,
            dy = o.y - py,
            q = dx * dx + dy * dy;
          if (q > L2) continue;
          const r = max(sqrt(q), rc + o.rc),
            z = o.gm * bub(r),
            f = z / (r * r * r);
          g += dx * f;
          k += dy * f;
          W += z / r;
        }
        W /= c2;
      };
      for (let i = 0; i < n; i++) {
        const h2 = i ? h : h / 2; // kick and drift, half a step apart
        for (const a of S) {
          if (!a.fix) {
            pull(a.x, a.y, heavy, a, a.rc);
            const f = h2 / (1 + W / 2) ** 6;
            a.u += g * f;
            a.v += k * f;
          }
        }
        pull(x, y, S, null, you.rc);
        const U = min(1.9, W),
          ps = 1 + U / 2,
          p2 = ps * ps,
          p4 = p2 * p2,
          al = (2 - ps) / ps,
          u2 = u * u + v * v,
          E = sqrt(1 + u2 / (c2 * p4)),
          f = (E / p2 + (al * u2) / (c2 * p4 * ps * E)) * h2;
        u += g * f;
        v += k * f;
        const V = (al / (p4 * sqrt(1 + (u * u + v * v) / (c2 * p4)))) * h;
        x += u * V;
        y += v * V;
        me.x = x;
        me.y = y;
        for (const a of S) {
          if (!a.fix) {
            a.x += a.u * h;
            a.y += a.v * h;
          }
          a.X[i] = a.x;
          a.Y[i] = a.y;
        }
        X[i] = x;
        Y[i] = y;
        m = i + 1;
        for (const o of S) {
          const dx = o.x - x,
            dy = o.y - y,
            q = dx * dx + dy * dy;
          if (q < (o.r + you.r) ** 2) {
            const d = sqrt(q) || 1;
            hit = {
              b: o.b,
              x: x + (dx / d) * you.r,
              y: y + (dy / d) * you.r,
              t: i * h,
              ...(o.b.k === "planet" && you.k === "planet"
                ? outcome(
                    you.m,
                    o.b.m,
                    you.r,
                    o.r,
                    dx / d,
                    dy / d,
                    o.u - u,
                    o.v - v,
                    "planet",
                  )
                : { x: 0 }),
            };
            hit.px = x + (dx / d) * you.r;
            hit.py = y + (dy / d) * you.r;
            break;
          }
        }
        if (hit) break;
      }
      src = S;
      w.fh = h;
      return { x: X, y: Y, n: m, h, hit, others: S };
    }
    function fan(k = 96, dv = 90, T = 4) {
      // many futures at once: one for each direction you could have been nudged
      const h0 = w.fh || 1 / 60,
        st = max(1, round(0.05 / h0)),
        h = st * h0,
        n = min(floor(FN / st), round(T / h)),
        X = F32(k * n),
        Y = F32(k * n),
        M = new Int16Array(k),
        A = F32(k),
        c2 = c() ** 2;
      for (let s = 0; s < k; s++) {
        const t = (TAU * s) / k;
        let x = you.x,
          y = you.y,
          u = you.ux + cos(t) * dv,
          v = you.uy + sin(t) * dv,
          act = 0,
          i = 0;
        for (; i < n; i++) {
          let gx = 0,
            gy = 0,
            U = 0,
            end = false;
          const q0 = i * st;
          for (const o of src) {
            if (o.gm < 3e3) continue;
            const dx = (o.X[q0] || o.x) - x,
              dy = (o.Y[q0] || o.y) - y,
              q = dx * dx + dy * dy;
            if (q > 1.3e6) continue;
            if (q < o.r * o.r) end = true;
            const r = max(sqrt(q), o.rc),
              f = o.gm / (r * r * r);
            gx += dx * f;
            gy += dy * f;
            U += o.gm / r;
          }
          if (end) break;
          const f = 1 / (1 + U / (2 * c2)) ** 6;
          u += gx * f * h;
          v += gy * f * h;
          x += u * h;
          y += v * h;
          act += (0.5 * (u * u + v * v) + U) * h;
          X[s * n + i] = x;
          Y[s * n + i] = y;
        }
        M[s] = i;
        A[s] = act;
      }
      return { k, n, h, x: X, y: Y, m: M, a: A };
    }
    const potential = (x, y) => {
      field(x, y, null);
      return fU;
    };
    begin(opt.m || 1);
    return {
      w,
      cfg,
      step,
      future,
      fan,
      potential,
      outcome,
      begin,
      size,
      GEO,
      tell(text) {
        let b = null;
        for (const g of w.big)
          if (!g.you && g.k === "planet") {
            const d = hypot(g.x - you.x, g.y - you.y);
            if (!b || d < b.d) b = { g, d };
          }
        out("signal", {
          text: String(text).slice(0, 160),
          x: b ? b.g.x : you.x,
          y: b ? b.g.y : you.y,
          d: b ? b.d : 0,
        });
        return !!b;
      }, // news travels at the speed of light
      energy() {
        const c2 = c() ** 2;
        let U = 0;
        for (const b of w.big)
          if (!b.you) U += b.gm / hypot(b.x - you.x, b.y - you.y) / c2;
        const ps = 1 + U / 2;
        return (
          ((2 - ps) / ps) *
          sqrt(1 + (you.ux ** 2 + you.uy ** 2) / (c2 * ps ** 4))
        );
      },
      save: () => ({ aeon: w.aeon }),
      _: {
        toU,
        impact,
        spray,
        add,
        size,
        fall,
        swarm,
        G,
        c,
        vcirc,
        ucirc,
        field: (x, y, s) => {
          field(x, y, s);
          return [fx, fy, fU];
        },
      },
    };
  }
  return { create, CFG, GEO, isLand, rad, starT, starHz, HUE, NP };
})();
