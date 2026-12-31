/* ============================================================================
   COSMOS SIM: the rules, with no DOM. Runs in a browser, in Node or on a server.
   Everything has inputs and outputs:
     in   sim.step(dt, {fly:{x,y,s}|null, aim:bool, wide:bool}), sim.cast(ax,ay), sim.act(), sim.pick(i)
     out  the array of events that step() returns, plus the readable world in sim.w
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
      exp,
      floor,
      round,
      PI,
    } = Math,
    TAU = PI * 2;
  const cl = (v, a, b) => max(a, min(b, v)),
    mix = (a, b, t) => a + (b - a) * t;

  /* ---- 1. balance numbers ---- */
  const CFG = {
    TIME: 1, // whole-game speed
    G: 1.5e5, // gravity: a = G·M / (r − rs)²
    ACC: 270, // flight acceleration, px/s²
    VE: 18000, // exhaust speed: Δv = VE · ln(m0/m1)
    DRAG: 0.12, // slow loss of speed (not real, keeps things steerable)
    ASSIST: 1.8, // bleeds sideways drift while you fly
    VFLY: 320, // flying alone tops out here; slingshots and chain reactions go beyond
    VMAX: 640,
    SAFE: 150, // touch something bigger slower than this and you mine it
    DMG: 1, // how much a hard hit strips away
    T0: 262,
    T1: 330, // kelvin range where life grows
    LAG: 7, // seconds for your temperature to follow the starlight
    LIFE: 1, // how fast life spreads
    IDEA: 0.5, // ideas per second from a fully living planet
    NEED: 8,
    NEEDUP: 1.2, // ideas for the first invention, and growth per level
    GIANT: 10,
    STAR: 30,
    NOVA: 76,
    HEART: 220, // mass milestones
    FUEL: 220, // seconds that a star burns at ignition mass
    BURN: 1.1, // heavier stars burn faster: rate ∝ m^BURN
    TERM: 9, // seconds a loan (cast black hole) runs
    HOLE: 2.2, // holes pull this many times their mass
    MOTE: 0.009,
    PUFF: 0.035,
    RUBBLE: 0.5,
    GROW: 1.2, // mass of a speck, a puff, a rock; GROW is how that scales with the view
    DUST: 1,
    ROCKS: 1,
    GAS: 1,
    WORLDS: 1, // how full space is
  };

  /* ---- 2. content ---- */
  // on: stages where the card can appear (p planet, g giant, s star, h black hole)
  const CARDS = [
    {
      id: "ion",
      on: "pg",
      max: 3,
      name: "Ion drive",
      does: "Flying costs a third less mass.",
      law: "Δv = vₑ ln(m₀ / m₁)",
      fx: (m) => {
        m.ve *= 1.5;
      },
    },
    {
      id: "core",
      on: "pgsh",
      max: 3,
      name: "Dense core",
      does: "Dust falls to you from 40% further away.",
      law: "a = GM / r²",
      fx: (m) => {
        m.pull *= 1.4;
      },
    },
    {
      id: "ocean",
      on: "pg",
      max: 2,
      name: "Oceans",
      does: "Your temperature changes slowly, and life survives wider swings.",
      law: "Q = m c ΔT",
      fx: (m) => {
        m.lag *= 1.6;
        m.band += 16;
      },
    },
    {
      id: "field",
      on: "pgs",
      max: 3,
      name: "Magnetic field",
      does: "Blocks a hard hit, then recharges.",
      law: "F = q v × B",
      fx: (m) => {
        m.shield += 1;
      },
    },
    {
      id: "moon",
      on: "pg",
      max: 2,
      name: "New moon",
      does: "A moon sweeps up dust and adds a note to your song.",
      law: "T² ∝ a³",
      fx: (m, w) => {
        m.moons += 1;
        w.newMoon = true;
      },
    },
    {
      id: "credit",
      on: "pgs",
      max: 2,
      name: "Good credit",
      does: "Run one more black hole at once, each 10% cheaper.",
      law: "t ∝ M³",
      fx: (m) => {
        m.loan *= 0.9;
        m.lines += 1;
      },
    },
    {
      id: "disk",
      on: "pgs",
      max: 2,
      name: "Accretion disk",
      does: "Your black holes pull 60% harder and catch more.",
      law: "r = R (2M / m)^⅓",
      fx: (m) => {
        m.hole *= 1.6;
      },
    },
    {
      id: "sail",
      on: "pg",
      max: 1,
      name: "Solar sail",
      does: "Near a star, flying is almost free.",
      law: "p = E / c",
      fx: (m) => {
        m.sail = 1;
      },
    },
    {
      id: "pulse",
      on: "pg",
      max: 2,
      name: "Pulse drive",
      does: "Chain reactions push you harder and heat you less.",
      law: "N = kⁿ",
      fx: (m) => {
        m.chain *= 1.6;
        m.burn *= 0.4;
      },
    },
    {
      id: "scope",
      on: "pgsh",
      max: 1,
      name: "Telescope",
      does: "See twice as far along your path, and think 15% faster.",
      law: "θ ≈ 1.22 λ / D",
      fx: (m) => {
        m.path *= 2;
        m.idea *= 1.15;
      },
    },
    {
      id: "laser",
      on: "pgs",
      max: 1,
      name: "Laser",
      does: "Cools you faster. Colder ideas cost less energy.",
      law: "E ≥ k T ln 2",
      fx: (m) => {
        m.cool *= 1.8;
        m.idea *= 1.3;
      },
    },
    {
      id: "chip",
      on: "pgs",
      max: 3,
      name: "Computer",
      does: "Ideas come 40% faster.",
      law: "H = −Σ p log₂ p",
      fx: (m) => {
        m.idea *= 1.4;
      },
    },
    {
      id: "green",
      on: "pg",
      max: 2,
      name: "Green cells",
      does: "Life spreads almost twice as fast.",
      law: "ΔS = Q / T",
      fx: (m) => {
        m.life *= 1.8;
      },
    },
    {
      id: "slow",
      on: "s",
      max: 2,
      name: "Slow burn",
      does: "Your fuel lasts 40% longer.",
      law: "t ∝ M⁻²·⁵",
      fx: (m) => {
        m.fuel *= 1.4;
      },
    },
    {
      id: "mirror",
      on: "s",
      max: 1,
      name: "Star mirror",
      does: "Living worlds help you steer, so flying costs little fuel.",
      law: "F ∝ L / c",
      fx: (m) => {
        m.mirror = 1;
      },
    },
    {
      id: "wind",
      on: "s",
      max: 1,
      name: "Stellar wind",
      does: "Pushes rocks away from your worlds.",
      law: "P = ρ v²",
      fx: (m) => {
        m.wind = 1;
      },
    },
    {
      id: "spin",
      on: "h",
      max: 2,
      name: "Fast spin",
      does: "Your jets last almost twice as long.",
      law: "E ≤ 0.29 Mc²",
      fx: (m) => {
        m.jet *= 1.8;
      },
    },
  ];
  // the notebook: you feel it first, then you get the formula
  const NOTES = [
    {
      id: "push",
      name: "Push off",
      i: "mass",
      o: "speed",
      law: "Δv = vₑ ln(m₀ / m₁)",
      who: "Tsiolkovsky, 1903",
      how: "Hold anywhere to fly.",
    },
    {
      id: "grow",
      name: "Gravity gathers",
      i: "dust",
      o: "mass and heat",
      law: "F = G m₁ m₂ / r²",
      who: "Newton, 1687",
      how: "Eat some dust.",
    },
    {
      id: "warm",
      name: "Balance",
      i: "sharp starlight",
      o: "soft heat",
      law: "P = σ A T⁴",
      who: "Stefan, 1879",
      how: "Warm up beside a star.",
    },
    {
      id: "orbit",
      name: "Falling sideways",
      i: "a fall",
      o: "a circle",
      law: "v = √(GM / r)",
      who: "Newton, 1687",
      how: "Let go inside a green ring.",
    },
    {
      id: "life",
      name: "Life",
      i: "1 bright photon",
      o: "order, and 20 faint ones",
      law: "ΔS = Q / T",
      who: "Clausius, 1865 · Schrödinger, 1944",
      how: "Stay warm for a while.",
    },
    {
      id: "idea",
      name: "An idea",
      i: "energy",
      o: "one bit",
      law: "E ≥ k T ln 2",
      who: "Landauer, 1961",
      how: "Let your planet think.",
    },
    {
      id: "trade",
      name: "Ideas copy",
      i: "one idea",
      o: "two of them",
      law: "H = −Σ p log₂ p",
      who: "Shannon, 1948",
      how: "Touch another world gently.",
    },
    {
      id: "sling",
      name: "Slingshot",
      i: "a star’s motion",
      o: "your speed",
      law: "v′ ≤ v + 2U",
      who: "Minovitch, 1961",
      how: "Swing past a star without stopping.",
    },
    {
      id: "loan",
      name: "Holes give back",
      i: "anything",
      o: "light, later",
      law: "T = ħc³ / 8πGMk",
      who: "Hawking, 1974",
      how: "Cast a black hole and wait.",
    },
    {
      id: "chain",
      name: "Chain reaction",
      i: "one spark",
      o: "many",
      law: "N = kⁿ",
      who: "Szilard, 1933",
      how: "Fly away from a gas cloud, close by.",
    },
    {
      id: "clock",
      name: "Slow clocks",
      i: "depth",
      o: "the future",
      law: "dτ = dt √(1 − rₛ/r)",
      who: "Schwarzschild, 1916",
      how: "Fall toward a wild black hole.",
    },
    {
      id: "fire",
      name: "Ignition",
      i: "hydrogen",
      o: "light and helium",
      law: "E = mc²",
      who: "Einstein, 1905 · Eddington, 1920",
      how: "Reach mass 30 and ignite.",
    },
    {
      id: "nova",
      name: "Supernova",
      i: "an iron core",
      o: "gold and new worlds",
      law: "Fe: no energy left",
      who: "Burbidge et al., 1957",
      how: "Collapse a heavy star.",
    },
    {
      id: "edge",
      name: "Horizon",
      i: "everything",
      o: "nothing, yet",
      law: "rₛ = 2GM / c²",
      who: "Schwarzschild, 1916",
      how: "Become a black hole.",
    },
    {
      id: "merge",
      name: "Merger",
      i: "two holes",
      o: "one, and waves",
      law: "A ≥ A₁ + A₂",
      who: "Hawking, 1971",
      how: "Bring two black holes together.",
    },
    {
      id: "arrow",
      name: "Arrow of time",
      i: "order",
      o: "disorder, and a story",
      law: "S = k ln W",
      who: "Boltzmann, 1877",
      how: "Finish a lap.",
    },
  ];
  // falling through a black hole: constants become levels
  const DIMS = [
    { id: "home", name: "Home space", what: "The constants you know." },
    {
      id: "heavy",
      name: "Heavy space",
      what: "What if gravity were 1.5 times stronger?",
      G: 1.5,
    },
    {
      id: "cold",
      name: "Cold space",
      what: "What if stars were dimmer and ideas cheaper?",
      L: 0.55,
      idea: 1.6,
    },
    {
      id: "gas",
      name: "Gas sea",
      what: "What if hydrogen were everywhere?",
      gas: 2.6,
    },
    {
      id: "quick",
      name: "Fast rivers",
      what: "What if the dust rivers ran twice as fast?",
      flow: 2.4,
      dust: 1.35,
    },
    {
      id: "quiet",
      name: "Quiet space",
      what: "What if almost nothing could hit you?",
      rock: 0.3,
      worlds: 2,
    },
  ].map((d) => ({
    G: 1,
    L: 1,
    dust: 1,
    gas: 1,
    rock: 1,
    worlds: 1,
    idea: 1,
    flow: 1,
    ...d,
  }));
  const HERITAGE = [
    { id: "iron", name: "Iron core", does: "Start every lap 3 mass heavier." },
    {
      id: "memory",
      name: "Memory",
      does: "Start with one invention you already had.",
    },
    {
      id: "water",
      name: "Old oceans",
      does: "Life spreads 40% faster from now on.",
    },
  ];
  const NAMES =
    "Pip Mo Tavi Ola Nim Bo Kiri Lumo Zuz Fen Ari Dot Wim Sol Pax Uma Rio Ivo Bee Taro".split(
      " ",
    );
  const LINES = {
    hi: [
      "Hello, round friend.",
      "I was a supernova once.",
      "Nice orbit.",
      "Follow the river.",
      "I’m mostly iron.",
      "Slow is fine.",
      "Got any water?",
      "You are made of stardust. Literally.",
      "One more lap?",
      "I count in moons.",
    ],
    trade: [
      "Ideas copy. Take one.",
      "I know this one!",
      "Now we both know it.",
      "Keep it, I still have mine.",
    ],
    friend: ["Can I orbit you?", "I’ll bring music.", "Room for one more?"],
    oof: ["Oof!", "Hey, gently!", "Ow. Newton says you felt that too."],
    eek: ["Nope nope nope.", "That is a black hole!", "I’ll just… go."],
  };
  const NX = 20,
    NY = 9; // the living surface is a small cellular automaton

  const rsOf = (M) => 8 + 0.42 * M;
  const sizeOf = (m, st) =>
    st === "hole"
      ? rsOf(m)
      : st === "star"
        ? 13.5 * cbrt(m)
        : st === "giant"
          ? 10 * cbrt(m) + 4
          : 9.5 * cbrt(m) + 3;
  const rockR = (m) => 18 * cbrt(m) + 2; // rubble is light for its size
  const MODS = () => ({
    ve: 1,
    pull: 1,
    lag: 1,
    band: 0,
    cool: 1,
    life: 1,
    idea: 1,
    loan: 1,
    hole: 1,
    chain: 1,
    burn: 1,
    path: 1,
    fuel: 1,
    jet: 1,
    lines: 3,
    shield: 0,
    moons: 0,
    sail: 0,
    mirror: 0,
    wind: 0,
  });

  function create(opt = {}) {
    const cfg = { ...CFG, ...(opt.config || {}) };
    let s = (opt.seed ?? floor(Math.random() * 2 ** 32)) >>> 0;
    const rnd = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const R = (a, b) => a + rnd() * (b - a),
      any = (a) => a[floor(rnd() * a.length)];
    let ev = [];
    const out = (type, d) => {
      ev.push({ type, ...d });
    };
    /** @type {any} */
    const w = {
      mode: "title",
      t: 0,
      lap: 1,
      calm: !!opt.calm,
      view: 380,
      found: { ...(opt.found || {}) },
      heritage: { iron: 0, memory: 0, water: 0, ...(opt.heritage || {}) },
      past: opt.past || [],
    };
    let dim = DIMS[0],
      mods = MODS();

    /* ---- 3. a new lap ---- */
    function lap(first) {
      mods = MODS();
      mods.life *= 1.4 ** w.heritage.water;
      dim = DIMS[0];
      Object.assign(w, {
        dim,
        mods,
        salt: floor(rnd() * 1e6),
        motes: [],
        rocks: [],
        gas: [],
        worlds: [],
        stars: [],
        holes: [],
        owned: {},
        eaten: {},
        spawnT: 0,
        shock: null,
        nova: null,
        fade: null,
        infall: null,
        choice: null,
        sling: null,
        chain: null,
        newMoon: false,
        S: 0,
        lapT: 0,
        flow: {
          in: { dust: 0, rocks: 0, gas: 0, light: 0, gold: 0, stars: 0 },
          out: { burnt: 0, lent: 0, hits: 0, shone: 0 },
        },
        st: {
          ideas: 0,
          made: 0,
          loans: 0,
          lent: 0,
          due: 0,
          back: 0,
          chain: 0,
          vmax: 0,
          slings: 0,
          hits: 0,
          friends: 0,
          trades: 0,
          falls: 0,
          stars: 0,
        },
      });
      w.p = {
        x: 750,
        y: 750,
        vx: 0,
        vy: -20,
        m: 3 + 3 * w.heritage.iron,
        r: 16,
        stage: "planet",
        T: 150,
        life: 0,
        cells: new Uint8Array(NX * NY),
        cellT: 0,
        ideas: 0,
        level: 0,
        need: cfg.NEED,
        fuel: 1,
        disk: 0,
        moons: [],
        shield: 0,
        shieldT: 0,
        inv: 1.5,
        combo: 0,
        comboT: 0,
        coast: 0,
        park: null,
        spin: 0,
        peak: 0,
        flying: false,
      };
      if (!first && w.heritage.memory && w.past.length)
        for (let k = 0; k < w.heritage.memory; k++) {
          const c = CARDS.find((c) => c.id === any(w.past));
          if (c && c.on.includes("p") && (w.owned[c.id] || 0) < c.max) own(c);
        }
      resize();
      populate(true);
      if (first) {
        const g = world(w.p.x + 104, w.p.y + 168, 0.8, { life: 0.4 });
        g.head = -2;
        g.say = "Hello, round friend.";
        g.sayT = 7;
      } // your first neighbour, small enough to become your moon
    }
    const own = (c) => {
      w.owned[c.id] = (w.owned[c.id] || 0) + 1;
      c.fx(mods, w);
      if (!w.past.includes(c.id)) w.past.push(c.id);
    };
    const resize = () => {
      w.p.r = sizeOf(w.p.m, w.p.stage);
    };
    function find(id) {
      if (w.found[id]) return;
      w.found[id] = 1;
      think(1.5);
      out("found", { note: NOTES.find((n) => n.id === id) });
    }
    function think(n) {
      w.p.ideas += n;
      w.st.ideas += n;
    }

    /* ---- 4. space: rivers, stars from a hash grid, everything else fades in off screen ---- */
    const psi = (x, y) => {
      const u = x * 0.0036 + w.salt * 0.013,
        v = y * 0.0036 - w.salt * 0.007;
      return (
        sin(u + 1.7 * sin(v * 0.7 + 1)) + sin(v * 1.1 + 1.3 * sin(u * 0.8 + 2))
      );
    };
    const drift = (x, y) => {
      const e = 6,
        a = psi(x, y + e) - psi(x, y - e),
        b = psi(x + e, y) - psi(x - e, y),
        l = hypot(a, b) || 1,
        k = 26 * dim.flow;
      return [(a / l) * k, (-b / l) * k];
    };
    const h2 = (x, y, k) => {
      let n =
        Math.imul(x, 374761393) ^
        Math.imul(y, 668265263) ^
        Math.imul(k + w.salt, 1274126177);
      n = Math.imul(n ^ (n >>> 13), 1103515245);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const CELL = 1500;
    function spot(a, b, river) {
      let x = 0,
        y = 0;
      for (let t = 0; t < (river ? 7 : 1); t++) {
        const q = rnd() * TAU,
          r = sqrt(mix(a * a, b * b, rnd()));
        x = w.p.x + cos(q) * r;
        y = w.p.y + sin(q) * r;
        if (!river || abs(psi(x, y)) < 0.27) break;
      }
      return [x, y];
    }
    const scale = () => max(1, w.view / 380);
    function mote(x, y, m, k, v = 0, own = false) {
      const a = rnd() * TAU,
        o = {
          x,
          y,
          vx: cos(a) * v,
          vy: sin(a) * v,
          m,
          k,
          q: rnd(),
          fx: 0,
          fy: 0,
          own,
          ttl: k === 1 ? 11 : 1e9,
        };
      if (!k) (([o.fx, o.fy] = drift(x, y)), (o.vx += o.fx), (o.vy += o.fy));
      w.motes.push(o);
      return o;
    }
    function world(x, y, m, o = {}) {
      const g = {
        x,
        y,
        vx: 0,
        vy: 0,
        m,
        r: sizeOf(m, "planet"),
        hue: floor(rnd() * 6),
        name: any(NAMES),
        life: rnd() < 0.5 ? R(0.2, 1) : 0,
        head: rnd() * TAU,
        say: "",
        sayT: 0,
        cd: 0,
        spin: rnd() * TAU,
        blobs: Array.from({ length: 4 }, () => [
          rnd() * TAU,
          R(-0.9, 0.9),
          R(0.22, 0.5),
        ]),
        host: null,
        ...o,
      };
      w.worlds.push(g);
      return g;
    }
    function populate(first) {
      const p = w.p,
        V = w.view,
        A = V * 1.5 + 140,
        sc = scale(),
        lo = first ? p.r + 34 : V * 1.06,
        area = PI * (A * A - (first ? 0 : V * V)),
        far = (A + 110) ** 2;
      const near = (o) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < far,
        ring = (o) => first || (o.x - p.x) ** 2 + (o.y - p.y) ** 2 > V * V;
      w.motes = w.motes.filter((o) => o.own || near(o));
      w.rocks = w.rocks.filter(near);
      w.gas = w.gas.filter(near);
      w.worlds = w.worlds.filter((o) =>
        o.host ? w.stars.includes(o.host) : near(o),
      );
      w.holes = w.holes.filter((o) => o.wild || near(o));
      const gx = floor(p.x / CELL),
        gy = floor(p.y / CELL),
        need = A + 420;
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const X = gx + i,
            Y = gy + j,
            id = X + "," + Y;
          if (
            w.eaten[id] ||
            w.stars.some((o) => o.id === id) ||
            w.holes.some((o) => o.id === id)
          )
            continue;
          const home = !X && !Y,
            u = home ? 0 : h2(X, Y, 1),
            x = home ? 1310 : (X + 0.2 + 0.6 * h2(X, Y, 2)) * CELL,
            y = home ? 130 : (Y + 0.2 + 0.6 * h2(X, Y, 3)) * CELL;
          if (hypot(x - p.x, y - p.y) > need) continue;
          if (u < 0.76) {
            const M = home ? 40 : mix(33, 64, h2(X, Y, 4) ** 1.4),
              L = (M / 40) ** 1.5 * dim.L,
              a = h2(X, Y, 5) * TAU,
              v = home ? 0 : 12 + 12 * h2(X, Y, 6);
            const o = {
              id,
              x,
              y,
              vx: cos(a) * v,
              vy: sin(a) * v,
              M,
              m0: M,
              r: 13.5 * cbrt(M),
              L,
              hz: 320 * sqrt(L),
            };
            w.stars.push(o);
            const n = home ? 1 : floor(h2(X, Y, 7) * 2.6);
            for (let k = 0; k < n; k++) {
              const g = world(0, 0, R(1.4, 4) * sc, {
                host: o,
                ang: rnd() * TAU,
                R: o.hz * (k ? 1.3 : 0.76),
                life: R(0.5, 1),
              });
              g.dir = rnd() < 0.5 ? -1 : 1;
            }
          } else if (u < 0.9)
            w.holes.push({
              id,
              x,
              y,
              vx: 0,
              vy: 0,
              M: mix(20, 32, h2(X, Y, 4)),
              wild: true,
              age: 9,
              left: 1e9,
              ate: 0,
              lent: 0,
              paid: 0,
              acc: 0,
              q: 1,
              r: 0,
            });
        }
      w.stars = w.stars.filter((o) => hypot(o.x - p.x, o.y - p.y) < need + 320);
      w.holes = w.holes.filter(
        (o) => !o.wild || hypot(o.x - p.x, o.y - p.y) < need + 320,
      );
      let n = 0;
      for (const o of w.motes) if (!o.k && ring(o)) n++;
      let want = min(
        first ? 700 : 70,
        floor((area * 2.2e-4 * cfg.DUST * dim.dust) / sc ** 1.7) - n,
      );
      while (want-- > 0) {
        const [x, y] = spot(lo, A, rnd() < 0.78);
        mote(x, y, cfg.MOTE * sc ** cfg.GROW * R(0.6, 1.5), 0);
      }
      n = 0;
      for (const o of w.rocks) if (ring(o)) n++;
      want = min(
        8,
        floor(
          (area * 1.35e-5 * cfg.ROCKS * dim.rock) / sc ** 2 +
            (first ? -3 : rnd()),
        ) - n,
      );
      while (want-- > 0) {
        const [x, y] = spot(first ? lo + 130 : lo, A, false),
          big = p.stage === "star" || p.stage === "hole",
          u = rnd(),
          comet = !first && rnd() < 0.07;
        const m =
            cfg.RUBBLE *
            p.m *
            (big
              ? R(0.004, 0.035)
              : comet
                ? R(0.03, 0.06)
                : u < 0.46
                  ? R(0.006, 0.03)
                  : u < 0.6
                    ? R(0.03, 0.08)
                    : R(0.13, 0.24)),
          a = comet ? atan2(p.y - y, p.x - x) + R(-0.35, 0.35) : rnd() * TAU,
          v = comet ? R(270, 340) : R(18, 62);
        w.rocks.push({
          x,
          y,
          vx: cos(a) * v,
          vy: sin(a) * v,
          m,
          r: rockR(m),
          a: rnd() * TAU,
          s: R(-1, 1),
          comet,
          cd: 0,
          pts: Array.from({ length: 9 }, () => R(0.78, 1.14)),
        });
      }
      const cl0 = ceilDiv(w.gas.length, 8);
      if (
        cl0 <
        (area * 1.05e-6 * cfg.GAS * dim.gas) / sc ** 2 + (first ? 0.2 : 0)
      ) {
        const [x, y] = spot(first ? 230 : lo + 50, A, rnd() < 0.5);
        cloud(x, y, sc);
      }
      n = 0;
      for (const o of w.worlds) if (!o.host) n++;
      if (n < 4 * cfg.WORLDS * dim.worlds && (first || rnd() < 0.4)) {
        const [x, y] = spot(first ? 240 : lo + 30, A, false),
          big = p.stage === "star" || p.stage === "hole";
        world(
          x,
          y,
          p.m *
            (big ? R(0.03, 0.14) : rnd() < 0.62 ? R(0.22, 0.62) : R(0.9, 2.2)),
        );
      }
    }
    const ceilDiv = (a, b) => Math.ceil(a / b);
    function cloud(x, y, sc) {
      const n = round(R(7, 13)),
        q = sqrt(sc);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU,
          d = 62 * q * sqrt(rnd());
        w.gas.push({
          x: x + cos(a) * d * 1.5,
          y: y + sin(a) * d,
          vx: R(-5, 5),
          vy: R(-5, 5),
          m: cfg.PUFF * sc ** cfg.GROW * R(0.7, 1.3),
          r: R(12, 19) * q,
          fuse: -1,
          hot: 0,
          ph: rnd() * TAU,
        });
      }
    }

    /* ---- 5. feed(): one interface for every stage. Something goes in, something else comes out ---- */
    function feed(kind, m, x, y, quiet) {
      const p = w.p;
      let gain = m;
      if (kind === "dust" || kind === "light" || kind === "gold") {
        p.combo++;
        p.comboT = 1.3;
        gain *= 1 + min(0.5, p.combo * 0.008);
      } else if (kind === "rocks") {
        p.combo += 2;
        p.comboT = 1.6;
      }
      p.m += gain;
      w.flow.in[kind] += gain;
      w.S += gain * 12;
      if (p.stage === "star" && kind === "gas")
        p.fuel = min(1, p.fuel + (gain / p.m) * 2.2);
      if (p.stage === "hole") p.disk = min(1, p.disk + (gain / p.m) * 3.5);
      if (p.stage === "planet" || p.stage === "giant")
        p.T += min(
          26,
          (gain / p.m) * (kind === "rocks" ? 130 : kind === "light" ? 60 : 26),
        );
      if (kind === "gold") think(0.4);
      if (!quiet) out("eat", { kind, x, y, m: gain, combo: p.combo });
      if (kind === "dust" && p.combo > 3) find("grow");
    }
    function light(x, y, m, v, own) {
      const o = mote(x, y, m, 1, v, own);
      o.vx *= 1;
      return o;
    }
    function lose(frac, x, y, spill = 0.8) {
      const p = w.p,
        m = p.m * frac;
      p.m -= m;
      w.flow.out.hits += m;
      const n = 10;
      for (let i = 0; i < n; i++) {
        const o = mote(p.x, p.y, (m * spill) / n, 0, R(130, 250));
        o.fresh = 0.7;
      }
      return m;
    }

    /* ---- 6. verbs ---- */
    function plan(ax, ay) {
      // a pull-back vector in world px: what would this loan do?
      const p = w.p,
        L = hypot(ax, ay);
      if (L < 20 || p.stage === "hole" || w.mode !== "play") return null;
      const q = cl((L - 20) / 130, 0, 1),
        sc = scale(),
        M = max(0.6, p.m * mix(0.12, 0.34, q)),
        cost = M * mods.loan,
        v = mix(130, 290, q) * sqrt(sc),
        ux = -ax / L,
        uy = -ay / L;
      const vx = p.vx * 0.3 + ux * v,
        vy = p.vy * 0.3 + uy * v,
        x0 = p.x + ux * (p.r + 10),
        y0 = p.y + uy * (p.r + 10),
        x = x0 + vx / 1.6,
        y = y0 + vy / 1.6;
      const t = cfg.TERM * 0.5,
        reach = cbrt(
          cfg.G * dim.G * cfg.HOLE * mods.hole * M * (t / 1.11) ** 2,
        );
      let c = 0;
      const near = (o) => (o.x - x) ** 2 + (o.y - y) ** 2 < reach * reach;
      for (const o of w.motes) if (o.k !== 1 && near(o)) c += o.m;
      for (const o of w.rocks) if (near(o) && o.m < M * 3) c += o.m;
      for (const o of w.gas) if (near(o)) c += o.m;
      const own = w.holes.filter((h) => !h.wild).length;
      return {
        q,
        M,
        cost,
        x,
        y,
        x0,
        y0,
        vx,
        vy,
        ux,
        uy,
        v,
        reach,
        catch: c,
        ok: p.m - cost >= 0.9 && own < mods.lines,
        full: own >= mods.lines,
      };
    }
    function cast(ax, ay) {
      const a = plan(ax, ay),
        p = w.p;
      if (!a || !a.ok) return false;
      p.m -= a.cost;
      w.flow.out.lent += a.cost;
      w.st.loans++;
      w.st.lent += a.cost;
      p.park = null;
      w.holes.push({
        x: a.x0,
        y: a.y0,
        vx: a.vx,
        vy: a.vy,
        M: a.M,
        left: cfg.TERM,
        wild: false,
        age: 0,
        ate: 0,
        lent: a.cost,
        paid: 0,
        acc: 0,
        q: max(0.07, a.M / 34),
        r: rsOf(a.M),
      });
      const k = min(330, ((a.v * a.M) / p.m) * 1.1);
      p.vx -= a.ux * k;
      p.vy -= a.uy * k; // momentum: a heavy cast slings you the other way
      resize();
      out("cast", { M: a.M, cost: a.cost, q: a.q });
      return true;
    }
    const action = () => {
      const p = w.p;
      if (w.mode !== "play" || w.nova || w.fade) return null;
      if (p.stage === "giant" && p.m >= cfg.STAR) return "ignite";
      if (p.stage === "star" && p.m >= cfg.NOVA) return "collapse";
      if (p.stage === "hole" && (p.holeT > 25 || w.st.stars > p.stars0))
        return "letgo";
      return null;
    };
    function act() {
      const a = action();
      if (a === "ignite") ignite();
      else if (a === "collapse") w.nova = { t: 0 };
      else if (a === "letgo") w.fade = { t: 0, kind: "light", m: w.p.m };
      if (a) out("act", { a });
      return a;
    }
    function ignite() {
      const p = w.p;
      p.stage = "star";
      p.fuel = 1;
      p.park = null;
      resize();
      w.shock = { x: p.x, y: p.y, r: p.r, max: 520, v: 620, kind: "fire" };
      w.S += 300;
      find("fire");
      out("stage", { stage: "star" });
    }
    function offer() {
      const p = w.p,
        l = p.stage[0] === "h" ? "h" : p.stage[0],
        pool = CARDS.filter(
          (c) => c.on.includes(l) && (w.owned[c.id] || 0) < c.max,
        ),
        pick = [];
      while (pick.length < 3 && pool.length) {
        const i = floor(rnd() * pool.length);
        pick.push(pool.splice(i, 1)[0]);
      }
      if (!pick.length) return false;
      p.ideas -= p.need;
      p.level++;
      p.need = round(cfg.NEED * cfg.NEEDUP ** p.level);
      w.choice = { kind: "card", options: pick };
      w.mode = "choice";
      out("offer", w.choice);
      return true;
    }
    function pick(i) {
      const c = w.choice;
      if (!c) return;
      const o = c.options[i];
      if (!o) return;
      w.choice = null;
      w.mode = "play";
      if (c.kind === "card") {
        own(o);
        w.st.made++;
        w.p.inv = max(w.p.inv, 1);
        if (w.newMoon) {
          w.newMoon = false;
          addMoon({
            m: w.p.m * 0.12,
            hue: floor(rnd() * 6),
            name: any(NAMES),
            life: 0,
          });
        }
        out("own", { card: o });
      } else if (c.kind === "dim") {
        dim = w.dim = o;
        w.salt = floor(rnd() * 1e6);
        Object.assign(w, {
          motes: [],
          rocks: [],
          gas: [],
          worlds: [],
          stars: [],
          holes: [],
          eaten: {},
          sling: null,
        });
        const p = w.p;
        p.x = p.y = 750;
        p.vx = 0;
        p.vy = -60;
        p.inv = 2.5;
        p.park = null;
        resize();
        populate(true);
        out("dim", { dim: o });
      } else if (c.kind === "heritage") {
        w.heritage[o.id]++;
        w.lap++;
        lap(false);
        w.mode = "play";
        out("lap", { lap: w.lap, perk: o });
      }
    }

    /* ---- 7. moons and worlds ---- */
    const reach = () => (w.p.r * 4 + 46) * mods.pull; // how far dust feels you
    const slots = () => {
      const st = w.p.stage;
      return (st === "planet" ? 1 : st === "giant" ? 3 : 5) + mods.moons;
    };
    const moonR = (i) => {
      const p = w.p;
      return p.stage === "star"
        ? p.r * 2 + i * p.r * 0.72 + 14
        : p.r * 1.75 + i * p.r * 0.75 + 12;
    };
    function addMoon(g) {
      const p = w.p;
      p.moons.push({
        m: g.m,
        hue: g.hue,
        name: g.name,
        life: g.life || 0,
        ang: rnd() * TAU,
        hurt: 0,
        blobs:
          g.blobs ||
          Array.from({ length: 4 }, () => [
            rnd() * TAU,
            R(-0.9, 0.9),
            R(0.22, 0.5),
          ]),
        spin: 0,
      });
      w.st.friends++;
    }
    const lines = { ...LINES, ...(opt.lines || {}) };
    function speak(g, kind) {
      g.say = any(lines[kind]);
      g.sayT = 3.2;
    }
    function tell(text) {
      let b = null;
      for (const g of w.worlds) {
        const d = hypot(g.x - w.p.x, g.y - w.p.y);
        if (!b || d < b.d) b = { g, d };
      }
      if (b) {
        b.g.say = String(text).slice(0, 120);
        b.g.sayT = 5;
      }
      return !!b;
    } // let a person or a language model speak through the nearest planet

    /* ---- 8. one small step of time ---- */
    function tick(h, inp) {
      const p = w.p,
        GG = cfg.G * dim.G,
        big = p.stage === "star",
        hole = p.stage === "hole",
        sc = scale(),
        busy = w.nova || w.fade;
      w.t += h;
      w.lapT += h;
      if ((w.spawnT -= h) <= 0) {
        w.spawnT = 0.2;
        populate(false);
      }
      p.inv -= h;
      p.spin += h * 0.35;
      if ((p.comboT -= h) <= 0) p.combo = 0;
      if (mods.shield && p.shield < mods.shield && (p.shieldT -= h) <= 0) {
        p.shield++;
        p.shieldT = 13;
      }

      // stars drift
      for (const o of w.stars) {
        o.x += o.vx * h;
        o.y += o.vy * h;
      }
      // holes: pull each other, evaporate (M³ falls steadily), pay back as light
      for (let i = w.holes.length - 1; i >= 0; i--) {
        const o = w.holes[i];
        o.age += h;
        if (!o.wild) {
          for (const b of w.holes)
            if (b !== o) {
              const dx = b.x - o.x,
                dy = b.y - o.y,
                d = hypot(dx, dy) || 1,
                a = (GG * cfg.HOLE * b.M) / max(d, 34) ** 2;
              o.vx += (dx / d) * a * h;
              o.vy += (dy / d) * a * h;
            }
          const l = o.left;
          o.left -= h;
          if (o.left <= 0.1) {
            flash(o);
            w.holes.splice(i, 1);
            continue;
          }
          const dm = o.M * (1 - cbrt(o.left / l));
          o.M -= dm;
          o.acc += dm;
          while (o.acc >= o.q) {
            o.acc -= o.q;
            o.paid += o.q;
            light(o.x, o.y, o.q, R(60, 130), true);
          }
          const k = exp(-1.6 * h);
          o.vx *= k;
          o.vy *= k;
          o.x += o.vx * h;
          o.y += o.vy * h;
        }
        o.r = o.wild ? rsOf(o.M) : 4 + 3.2 * cbrt(o.M) + 0.35 * o.M;
        for (let j = 0; j < i; j++) {
          const b = w.holes[j];
          if (hypot(b.x - o.x, b.y - o.y) < b.r + o.r + 5) {
            const t = b.M + o.M;
            b.x = (b.x * b.M + o.x * o.M) / t;
            b.y = (b.y * b.M + o.y * o.M) / t;
            b.M = 0.95 * t;
            b.lent += o.lent;
            b.paid += o.paid;
            b.ate += o.ate;
            if (!b.wild) b.left = max(b.left, o.left) + 2;
            w.holes.splice(i, 1);
            w.S += 200;
            out("merge", { x: b.x, y: b.y, M: b.M });
            find("merge");
            break;
          }
        }
      }
      // shock wave from an ignition or a supernova
      if (w.shock) {
        const k = w.shock,
          a = k.r;
        k.r += k.v * h;
        const hitBy = (o) => {
          const d = hypot(o.x - k.x, o.y - k.y);
          return d >= a && d < k.r ? d : 0;
        };
        for (const g of w.gas) {
          if (hitBy(g) && g.fuse < 0) g.fuse = R(0, 0.12);
        }
        for (let i = w.rocks.length - 1; i >= 0; i--) {
          const o = w.rocks[i],
            d = hitBy(o);
          if (d) {
            if (k.kind === "nova" || o.m < p.m * 0.05) {
              for (let j = 0; j < 4; j++) {
                const q = mote(
                  o.x,
                  o.y,
                  o.m / 4,
                  k.kind === "nova" && rnd() < 0.35 ? 2 : 0,
                  R(20, 90),
                );
                q.vx += ((o.x - k.x) / d) * 90;
                q.vy += ((o.y - k.y) / d) * 90;
              }
              w.rocks.splice(i, 1);
            } else {
              o.vx += ((o.x - k.x) / d) * 150;
              o.vy += ((o.y - k.y) / d) * 150;
            }
          }
        }
        for (const o of w.worlds)
          if (!o.host) {
            const d = hitBy(o);
            if (d) {
              o.vx += ((o.x - k.x) / d) * 140;
              o.vy += ((o.y - k.y) / d) * 140;
              speak(o, "oof");
            }
          }
        if (k.r > k.max) w.shock = null;
      }
      gasTick(h, GG, sc, hole);
      motesTick(h, GG);
      rocksTick(h, GG, sc);
      worldsTick(h, GG, sc);
      if (w.mode !== "play") return;
      if (!busy) drive(h, inp, GG, sc);
      else {
        p.vx *= exp(-1.5 * h);
        p.vy *= exp(-1.5 * h);
        p.flying = false;
      }
      p.x += p.park ? 0 : p.vx * h;
      p.y += p.park ? 0 : p.vy * h;
      w.st.vmax = max(w.st.vmax, hypot(p.vx, p.vy));
      moonsTick(h, GG);
      stageTick(h, sc);
    }
    function flash(o) {
      // the end of a hole: everything it ate comes out
      const p = w.p,
        m = o.M + o.acc,
        n = cl(round(m / o.q), 6, 16),
        D = 170 * sqrt(scale());
      for (let i = 0; i < n; i++) light(o.x, o.y, m / n, R(120, 230), true);
      for (const g of w.gas)
        if (g.fuse < 0 && hypot(g.x - o.x, g.y - o.y) < D)
          g.fuse = R(0.02, 0.12);
      for (const g of w.rocks) {
        const d = hypot(g.x - o.x, g.y - o.y) || 1;
        if (d < D) {
          g.vx += ((g.x - o.x) / d) * 120;
          g.vy += ((g.y - o.y) / d) * 120;
        }
      }
      const back = o.paid + m;
      w.st.back += back;
      w.st.due += o.lent;
      w.S += back * 30;
      out("paid", { x: o.x, y: o.y, lent: o.lent, back });
      find("loan");
    }
    function gasTick(h, GG, sc, hole) {
      const p = w.p,
        D = 235 * sqrt(sc);
      let live = 0;
      for (let i = w.gas.length - 1; i >= 0; i--) {
        const g = w.gas[i],
          dx = p.x - g.x,
          dy = p.y - g.y,
          d = hypot(dx, dy) || 1;
        if (g.fuse >= 0) {
          live++;
          g.fuse -= h;
          if (g.fuse < 0) {
            w.gas.splice(i, 1);
            const c = w.chain || (w.chain = { n: 0, idle: 0 });
            c.n++;
            c.idle = 0;
            w.S += 6;
            for (let j = 0; j < 2; j++)
              light(g.x, g.y, g.m * 0.36, R(60, 170), d < 420 * sc);
            for (const b of w.gas)
              if (b.fuse < 0 && hypot(b.x - g.x, b.y - g.y) < 78 * sqrt(sc))
                b.fuse = R(0.05, 0.15);
            for (const b of w.rocks) {
              const q = hypot(b.x - g.x, b.y - g.y);
              if (q < 110 * sc) {
                b.vx += ((b.x - g.x) / q) * 60;
                b.vy += ((b.y - g.y) / q) * 60;
              }
            }
            if (d < D && !hole) {
              const f = 1 - d / D,
                k = 62 * f * mods.chain * (p.stage === "star" ? 0.4 : 1);
              p.vx += (dx / d) * k;
              p.vy += (dy / d) * k;
              p.park = null;
              if (p.stage !== "star") p.T += 19 * f * mods.burn;
            }
            out("boom", { x: g.x, y: g.y, n: c.n, r: g.r });
            continue;
          }
        }
        const a = d < reach() ? (GG * p.m * 0.4) / (d * d + 900) : 0;
        g.vx += (dx / d) * a * h;
        g.vy += (dy / d) * a * h;
        for (const o of w.holes) {
          const ex = o.x - g.x,
            ey = o.y - g.y,
            q = hypot(ex, ey) || 1;
          if (q < o.r + g.r * 0.5) {
            o.M += g.m;
            o.ate += g.m;
            w.gas.splice(i, 1);
            g.gone = true;
            break;
          }
          const b = (GG * cfg.HOLE * mods.hole * o.M) / max(q - o.r, 16) ** 2;
          g.vx += (ex / q) * b * h;
          g.vy += (ey / q) * b * h;
        }
        if (g.gone) continue;
        const k = exp(-0.7 * h);
        g.vx *= k;
        g.vy *= k;
        g.x += g.vx * h;
        g.y += g.vy * h;
        if (d < p.r + g.r * 0.55 && g.fuse < 0) {
          feed("gas", g.m, g.x, g.y);
          w.gas.splice(i, 1);
        }
      }
      if (w.chain && !live && (w.chain.idle += h) > 0.45) {
        const n = w.chain.n;
        w.chain = null;
        if (n > 2) {
          w.st.chain = max(w.st.chain, n);
          think(n * 0.22);
          out("chain", { n });
          if (n > 3) find("chain");
        }
      }
    }
    let turn = 0;
    function motesTick(h, GG) {
      const p = w.p,
        L = w.motes,
        GM = GG * p.m,
        cut = reach(),
        near2 = (p.r * 2.5 + 16) ** 2,
        eat2 = (p.r + 5) ** 2;
      turn = (turn + 1) % 40;
      for (let i = L.length - 1; i >= 0; i--) {
        const o = L[i];
        if (o.k === 1 && (o.ttl -= h) <= 0) {
          L[i] = L[L.length - 1];
          L.pop();
          continue;
        }
        if (o.fresh > 0) {
          o.fresh -= h;
        }
        const dx = p.x - o.x,
          dy = p.y - o.y,
          d2 = dx * dx + dy * dy;
        if (!(o.fresh > 0)) {
          if (d2 < eat2) {
            L[i] = L[L.length - 1];
            L.pop();
            feed(
              o.k === 1 ? "light" : o.k === 2 ? "gold" : "dust",
              o.m,
              o.x,
              o.y,
            );
            continue;
          }
          const d = sqrt(d2),
            a =
              d < cut || o.k
                ? (GM / (d2 + 500)) * (o.k ? 1 : 1 - d / cut) * 1.6
                : 0;
          o.vx += (dx / d) * a * h;
          o.vy += (dy / d) * a * h;
          if (d2 < near2) {
            const k = min(1, 5 * h);
            o.vx += (p.vx + dx * 3.2 - o.vx) * k;
            o.vy += (p.vy + dy * 3.2 - o.vy) * k;
          } else if (
            o.own &&
            d2 < (460 * max(1, w.view / 380)) ** 2 &&
            o.ttl < 10.3
          ) {
            const v = 300 + 140 * max(1, w.view / 380),
              k = min(1, 2.6 * h);
            o.vx += (p.vx + (dx / d) * v - o.vx) * k;
            o.vy += (p.vy + (dy / d) * v - o.vy) * k;
          }
        }
        if (o.k !== 1) {
          let gone = false;
          for (const g of w.holes) {
            const ex = g.x - o.x,
              ey = g.y - o.y,
              q = hypot(ex, ey) || 1;
            if (q < g.r + 3) {
              g.M += o.m;
              g.ate += o.m;
              gone = true;
              break;
            }
            if (q < 700) {
              const b =
                (GG * cfg.HOLE * mods.hole * g.M) / max(q - g.r * 0.6, 12) ** 2;
              o.vx += ((ex - ey * 0.35) / q) * b * h;
              o.vy += ((ey + ex * 0.35) / q) * b * h;
            }
          }
          if (gone) {
            L[i] = L[L.length - 1];
            L.pop();
            continue;
          }
          if (i % 40 === turn) [o.fx, o.fy] = o.k ? [0, 0] : drift(o.x, o.y);
          const k = min(1, 0.55 * h);
          o.vx += (o.fx - o.vx) * k;
          o.vy += (o.fy - o.vy) * k;
        } else {
          const k = exp(-0.9 * h);
          o.vx *= k;
          o.vy *= k;
        }
        const v = hypot(o.vx, o.vy);
        if (v > 620) {
          o.vx *= 620 / v;
          o.vy *= 620 / v;
        }
        o.x += o.vx * h;
        o.y += o.vy * h;
      }
    }
    function rocksTick(h, GG, sc) {
      const p = w.p;
      for (let i = w.rocks.length - 1; i >= 0; i--) {
        const o = w.rocks[i];
        o.a += o.s * h;
        o.cd -= h;
        let gone = false;
        const dx = p.x - o.x,
          dy = p.y - o.y,
          d = hypot(dx, dy) || 1;
        if (d < reach() * 1.25) {
          const a = (GG * p.m * 0.5) / (d * d + 900);
          o.vx += (dx / d) * a * h;
          o.vy += (dy / d) * a * h;
        }
        for (const g of w.holes) {
          const ex = g.x - o.x,
            ey = g.y - o.y,
            q = hypot(ex, ey) || 1;
          if (q < g.r + 16 * cbrt(g.M) + o.r * 0.6 && o.m < g.M * 4) {
            const n = cl(round(o.m / (0.06 * sc * sc)), 3, 9);
            for (let j = 0; j < n; j++) {
              const m = mote(
                o.x + R(-6, 6),
                o.y + R(-6, 6),
                o.m / n,
                0,
                R(5, 40),
              );
              m.vx += o.vx - (ey / q) * 70;
              m.vy += o.vy + (ex / q) * 70;
            }
            out("shred", { x: o.x, y: o.y, r: o.r });
            gone = true;
            break;
          }
          if (q < 800) {
            const b = (GG * cfg.HOLE * mods.hole * g.M) / max(q - g.r, 20) ** 2;
            o.vx += (ex / q) * b * h;
            o.vy += (ey / q) * b * h;
          }
        }
        if (!gone)
          for (const g of w.stars) {
            const ex = g.x - o.x,
              ey = g.y - o.y,
              q = hypot(ex, ey) || 1;
            if (q < g.r + o.r * 0.4) {
              out("sizzle", { x: o.x, y: o.y });
              gone = true;
              break;
            }
            if (q < 620) {
              const b = (GG * g.M * 0.45) / (q * q);
              o.vx += (ex / q) * b * h;
              o.vy += (ey / q) * b * h;
            }
          }
        if (!gone && p.stage === "star") {
          if (d < p.r * 1.45 + o.r && o.r < p.r * 0.8) {
            const n = 5;
            for (let j = 0; j < n; j++) mote(o.x, o.y, o.m / n, 0, R(10, 60));
            out("sizzle", { x: o.x, y: o.y });
            gone = true;
          } else if (mods.wind && d < moonR(4) * 1.5) {
            o.vx -= (dx / d) * 150 * h;
            o.vy -= (dy / d) * 150 * h;
          }
        }
        if (!gone)
          for (let k = 0; k < p.moons.length; k++) {
            const q = p.moons[k];
            if (q.x === undefined || q.hurt > 0) continue;
            if (
              hypot(q.x - o.x, q.y - o.y) <
              o.r + sizeOf(q.m, "planet") * 0.8
            ) {
              q.hurt = 1.2;
              q.life = max(0, q.life - 0.3);
              for (let j = 0; j < 4; j++) mote(o.x, o.y, o.m / 4, 0, R(20, 80));
              out("sizzle", { x: o.x, y: o.y, moon: true });
              gone = true;
              break;
            }
          }
        if (!gone && d < o.r * 0.9 + p.r && !w.nova && !w.fade) {
          const rx = o.vx - p.vx,
            ry = o.vy - p.vy,
            v = hypot(rx, ry),
            nx = -dx / d,
            ny = -dy / d;
          if (p.stage === "hole" || o.r < p.r * 0.86) {
            const t = p.m + o.m;
            p.vx = (p.vx * p.m + o.vx * o.m) / t;
            p.vy = (p.vy * p.m + o.vy * o.m) / t;
            feed("rocks", o.m * 0.95, o.x, o.y);
            if (o.comet) {
              think(2);
              out("comet", {});
            }
            gone = true;
          } else if (o.cd <= 0) {
            o.cd = 0.45;
            if (v < cfg.SAFE) {
              const b = min(o.m * 0.3, p.m * 0.1 + 0.08);
              o.m -= b;
              o.r = rockR(o.m);
              feed("rocks", b, o.x, o.y, true);
              out("bite", {
                x: mix(p.x, o.x, 0.5),
                y: mix(p.y, o.y, 0.5),
                m: b,
              });
            } else
              hurt(
                cl(cfg.DMG * (v / 800) * (o.m / (o.m + p.m)) * 1.1, 0.05, 0.26),
                nx,
                ny,
              );
            const k = v < cfg.SAFE ? 70 : 190;
            o.vx = p.vx + nx * k;
            o.vy = p.vy + ny * k;
            p.vx -= (nx * k * 0.5 * o.m) / (o.m + p.m);
            p.vy -= (ny * k * 0.5 * o.m) / (o.m + p.m);
          }
        }
        if (gone) {
          w.rocks.splice(i, 1);
          continue;
        }
        const v = hypot(o.vx, o.vy),
          lim = o.comet ? 360 : 230;
        if (v > lim) {
          const k = exp(-1.2 * h);
          o.vx *= k;
          o.vy *= k;
        }
        o.x += o.vx * h;
        o.y += o.vy * h;
      }
    }
    function hurt(f, nx, ny) {
      const p = w.p;
      if (p.inv > 0) return;
      if (p.shield > 0) {
        p.shield--;
        p.shieldT = 13;
        p.inv = 0.8;
        out("shield", {});
        return;
      }
      if (w.calm) {
        p.inv = 0.5;
        out("bump", {});
        return;
      }
      p.inv = 1.6;
      p.combo = 0;
      p.park = null;
      w.st.hits++;
      w.S += 40;
      const m = lose(f);
      p.vx -= nx * 120;
      p.vy -= ny * 120;
      resize();
      out("hit", { m, x: p.x, y: p.y });
    }
    function worldsTick(h, GG, sc) {
      const p = w.p,
        dark = w.holes.concat(
          p.stage === "hole" ? [{ x: p.x, y: p.y, r: p.r, M: p.m }] : [],
        );
      for (let i = w.worlds.length - 1; i >= 0; i--) {
        const o = w.worlds[i];
        o.sayT -= h;
        o.cd -= h;
        o.spin += h * 0.4;
        if (o.host) {
          const s = o.host,
            om = (sqrt((GG * s.M) / o.R) / o.R) * o.dir;
          o.ang += om * h;
          const x = s.x + cos(o.ang) * o.R,
            y = s.y + sin(o.ang) * o.R;
          o.vx = (x - o.x) / h;
          o.vy = (y - o.y) / h;
          if (abs(o.vx) > 900 || abs(o.vy) > 900) o.vx = o.vy = 0;
          o.x = x;
          o.y = y;
          o.life = min(1, o.life + 0.01 * h);
          if (s.gone) {
            o.host = null;
            o.vx = cos(o.ang + 1.57) * 60;
            o.vy = sin(o.ang + 1.57) * 60;
          }
        } else {
          o.head += R(-1, 1) * h;
          let ax = cos(o.head) * 9,
            ay = sin(o.head) * 9;
          for (const g of dark) {
            const ex = o.x - g.x,
              ey = o.y - g.y,
              q = hypot(ex, ey) || 1,
              rad = g.r * 4 + 150;
            if (q < rad) {
              ax += (ex / q) * 260 * (1 - q / rad);
              ay += (ey / q) * 260 * (1 - q / rad);
              if (o.cd <= 0) {
                speak(o, "eek");
                o.cd = 5;
              }
            }
          }
          for (const g of w.stars) {
            const ex = o.x - g.x,
              ey = o.y - g.y,
              q = hypot(ex, ey) || 1;
            if (q < g.r + 110) {
              ax += (ex / q) * 130;
              ay += (ey / q) * 130;
            }
          }
          o.vx += ax * h;
          o.vy += ay * h;
          const k = exp(-0.35 * h);
          o.vx *= k;
          o.vy *= k;
          o.x += o.vx * h;
          o.y += o.vy * h;
        }
        const dx = p.x - o.x,
          dy = p.y - o.y,
          d = hypot(dx, dy) || 1;
        // a star draws wandering worlds into orbit
        if (
          p.stage === "star" &&
          !o.host &&
          !w.nova &&
          !w.fade &&
          p.moons.length < slots() &&
          d < moonR(5) * 1.25
        ) {
          addMoon(o);
          speak(o, "friend");
          out("friend", { name: o.name, x: o.x, y: o.y, star: true });
          w.worlds.splice(i, 1);
          continue;
        }
        if (d < p.r + o.r && !w.nova && !w.fade) {
          if (p.stage === "hole") {
            feed("rocks", o.m, o.x, o.y);
            out("gulp", { name: o.name });
            w.worlds.splice(i, 1);
            continue;
          }
          const nx = -dx / d,
            ny = -dy / d,
            v = hypot(o.vx - p.vx, o.vy - p.vy);
          if (
            !o.host &&
            o.m < p.m * 0.75 &&
            p.moons.length < slots() &&
            v < cfg.SAFE * 2.4
          ) {
            addMoon(o);
            out("friend", { name: o.name, x: o.x, y: o.y });
            w.worlds.splice(i, 1);
            continue;
          }
          if (o.cd <= 0) {
            if (v > cfg.SAFE * 1.7 && o.m > p.m * 0.6) {
              speak(o, "oof");
              o.cd = 1.2;
              hurt(0.07, nx, ny);
            } else {
              o.cd = 16;
              o.life = min(1, o.life + 0.25);
              think(1.5);
              w.st.trades++;
              speak(o, "trade");
              out("trade", { x: o.x, y: o.y, name: o.name });
              find("trade");
            }
          }
          const push = p.r + o.r - d + 0.5;
          if (!p.park) {
            p.x -= nx * push * 0.6;
            p.y -= ny * push * 0.6;
          }
          if (!o.host) {
            o.x += nx * push * 0.6;
            o.y += ny * push * 0.6;
            o.vx += nx * 60;
            o.vy += ny * 60;
          }
          if (!p.park) {
            p.vx -= nx * 36;
            p.vy -= ny * 36;
          }
        } else if (d < 230 * sc && o.sayT < -6 && rnd() < h * 0.25)
          speak(o, "hi");
      }
    }
    function drive(h, inp, GG, sc) {
      const p = w.p,
        st = p.stage,
        f = inp.fly;
      let ax = 0,
        ay = 0,
        lit = 0;
      // gravity
      const parked = p.park && !f;
      for (const g of w.stars) {
        const dx = g.x - p.x,
          dy = g.y - p.y,
          d = hypot(dx, dy) || 1;
        lit += g.L * (320 / d) ** 2;
        if (!parked && d < 900) {
          const a =
            st === "hole"
              ? ((GG * g.M) / (d * d)) * 0.3
              : min(215 * sqrt(sc), (GG * g.M) / (d * d)) *
                (st === "star" ? 0.5 : 1);
          ax += (dx / d) * a;
          ay += (dy / d) * a;
        }
        if (d < g.r + p.r * 0.75) starTouch(g, dx / d, dy / d, h);
        else if (st === "hole" && d < p.r * 1.7 + g.r * 1.5) shredStar(g, h, d);
      }
      for (const g of w.holes) {
        const dx = g.x - p.x,
          dy = g.y - p.y,
          d = hypot(dx, dy) || 1;
        if (g.rest > 0) {
          g.rest -= h;
          continue;
        } // just climbed out: it lets you go
        if (g.wild || g.age > 0.7) {
          const a = min(
            560,
            (GG * cfg.HOLE * (g.wild ? 0.7 : 0.8) * g.M) /
              max(d - g.r, 26) ** 2,
          );
          if (!parked || (g.wild && a > 25)) {
            ax += (dx / d) * a;
            ay += (dy / d) * a;
          }
        }
        if (st === "hole") {
          if (d < p.r + g.r + 4) {
            const M = g.M * 0.95;
            p.m += M;
            w.flow.in.stars += M;
            p.disk = 1;
            g.gone = true;
            if (g.id) w.eaten[g.id] = 1;
            w.S += 300;
            out("merge", { x: g.x, y: g.y, M: p.m });
            find("merge");
          }
        } else if (g.wild && d < g.r * 2 + p.r * 0.4 && p.inv <= 0) {
          fallIn(g);
          return;
        }
      }
      w.holes = w.holes.filter((g) => !g.gone);
      for (const g of w.worlds)
        if (g.m > p.m * 1.6) {
          const dx = g.x - p.x,
            dy = g.y - p.y,
            d = hypot(dx, dy) || 1;
          if (d < 420) {
            const a = (GG * g.m * 0.8) / max(d, g.r) ** 2;
            if (!parked) {
              ax += (dx / d) * a;
              ay += (dy / d) * a;
            }
          }
        }
      p.lit = lit;
      // flight: throw mass backwards. Each stage pays with something else
      p.flying = false;
      if (f) {
        let a = cfg.ACC * (0.45 + 0.55 * f.s) * sqrt(sc),
          pay = true;
        if (st === "hole") {
          if (p.disk <= 0) pay = false;
          else {
            p.disk = max(0, p.disk - (h * 0.15) / mods.jet);
            a *= 1.1;
          }
        } else if (st === "star") {
          const help = mods.mirror
            ? 1 + p.moons.filter((q) => q.life > 0.4).length
            : 1;
          p.fuel -= (h * 0.014) / help;
          p.m -= p.m * h * 0.004;
        } else {
          const dm =
            ((p.m * a) / sqrt(sc) / (cfg.VE * mods.ve)) *
            h *
            (mods.sail && lit > 0.25 ? 0.2 : 1);
          if (p.m > 1.6) {
            p.m -= dm;
            w.flow.out.burnt += dm;
            w.S += dm * 40;
          }
        }
        if (pay) {
          p.flying = true;
          p.coast = 0;
          p.park = null;
          if (w.t > 0.4) find("push");
          const along = p.vx * f.x + p.vy * f.y,
            q = exp(-cfg.ASSIST * h),
            sx = (p.vx - along * f.x) * q,
            sy = (p.vy - along * f.y) * q,
            b =
              along < 0
                ? 1.7
                : max(0, 1 - (along / (cfg.VFLY * sqrt(sc))) ** 2);
          p.vx = along * f.x + sx;
          p.vy = along * f.y + sy;
          ax += f.x * a * b;
          ay += f.y * a * b;
          for (const g of w.gas) {
            if (g.fuse >= 0) continue;
            const dx = g.x - p.x,
              dy = g.y - p.y,
              d = hypot(dx, dy) || 1;
            if (d < p.r + 105 * sqrt(sc) && -(dx * f.x + dy * f.y) / d > 0.7) {
              g.hot += h;
              if (g.hot > 0.1) g.fuse = R(0.02, 0.08);
            }
          }
        }
      } else p.coast += h;
      // parking: let go inside a star's warm ring and you fall around it
      if (!f && (st === "planet" || st === "giant")) {
        if (!p.park && p.coast > 0.3)
          for (const g of w.stars) {
            const dx = p.x - g.x,
              dy = p.y - g.y,
              d = hypot(dx, dy) || 1;
            if (d > g.hz * 0.7 && d < g.hz * 1.27) {
              const rx = p.vx - g.vx,
                ry = p.vy - g.vy,
                vc = sqrt((GG * g.M) / d);
              if (hypot(rx, ry) < vc * 1.75) {
                const tan = (dx * ry - dy * rx) / d;
                p.park = {
                  g,
                  sg: tan >= 0 ? 1 : -1,
                  vt: abs(tan),
                  vr: (dx * rx + dy * ry) / d,
                  t: 0,
                };
                w.sling = null;
                break;
              }
            }
          }
        if (p.park) {
          const k = p.park,
            g = k.g,
            dx = p.x - g.x,
            dy = p.y - g.y;
          let d = hypot(dx, dy) || 1,
            q = atan2(dy, dx);
          const vc = sqrt((GG * g.M) / d),
            e = 1 - exp(-2.2 * h);
          k.t += h;
          k.vr += ((g.hz - d) * 0.55 - k.vr) * e;
          k.vt += (vc - k.vt) * e;
          d += k.vr * h;
          q += ((k.sg * k.vt) / d) * h;
          const x = g.x + cos(q) * d,
            y = g.y + sin(q) * d;
          p.vx = (x - p.x) / h;
          p.vy = (y - p.y) / h;
          p.x = x;
          p.y = y;
          if (k.t > 1 && !k.said) {
            k.said = true;
            out("park", {});
            find("orbit");
          }
          if (g.gone) p.park = null;
        }
      } else p.park = null;
      if (!p.park) {
        p.vx += ax * h;
        p.vy += ay * h;
        const q = exp(-cfg.DRAG * h);
        p.vx *= q;
        p.vy *= q;
        const v = hypot(p.vx, p.vy),
          lim = cfg.VMAX * sqrt(sc);
        if (v > lim) {
          const k = mix(1, lim / v, min(1, 4 * h));
          p.vx *= k;
          p.vy *= k;
        }
      }
      slingTick();
      // temperature: starlight in, soft heat out. T⁴ follows the light
      if (st === "planet" || st === "giant") {
        const want = max(42, 288 * (lit * 1) ** 0.25),
          lag = (cfg.LAG * mods.lag) / (want < p.T ? mods.cool : 1);
        p.T += (want - p.T) * (1 - exp(-h / lag));
        if (p.T > 240) find("warm");
        if (p.T > 620) {
          const dm = p.m * 0.012 * h;
          p.m -= dm;
          w.flow.out.hits += dm;
        }
        if ((p.cellT -= h) <= 0) {
          p.cellT = 0.25;
          grow();
        }
        if (p.life > 0.02) {
          const k =
            cfg.IDEA *
            p.life *
            mods.idea *
            dim.idea *
            cl(288 / p.T, 0.6, 1.3) *
            h;
          think(k);
          w.S += p.life * h * 2;
          if (p.life > 0.3) find("life");
          if (p.life > 0.45) find("idea");
        }
      }
    }
    function grow() {
      // life: a cellular automaton that spreads only while it is warm
      const p = w.p,
        c = p.cells,
        ok = p.T > cfg.T0 - mods.band && p.T < cfg.T1 + mods.band,
        n0 = c.slice();
      let n = 0;
      const born = ok ? 0.075 * cfg.LIFE * mods.life : 0,
        die = ok
          ? 0.003
          : p.T >= cfg.T1
            ? cl(0.03 + (p.T - cfg.T1) * 0.0012, 0, 0.3) / (1 + mods.band / 16)
            : 0.008;
      for (let j = 0; j < NY; j++)
        for (let i = 0; i < NX; i++) {
          const k = j * NX + i,
            v = n0[k];
          if (v) {
            if (rnd() < die) c[k] = 0;
            else {
              n++;
              if (v < 40) c[k] = v + 1;
            }
          } else if (born) {
            let q = 0;
            for (let y = max(0, j - 1); y <= min(NY - 1, j + 1); y++)
              for (let x = -1; x <= 1; x++)
                if (n0[y * NX + ((i + x + NX) % NX)]) q++;
            if (q && rnd() < q * born) {
              c[k] = 1;
              n++;
            }
          }
        }
      if (ok && n < 3) {
        c[floor(rnd() * NX * NY)] = 1;
      }
      p.life = n / (NX * NY);
    }
    function slingTick() {
      const p = w.p,
        sc = scale();
      if (p.stage === "hole" || p.park) {
        w.sling = null;
        return;
      }
      const v = hypot(p.vx, p.vy);
      if (!w.sling) {
        for (const g of w.stars.concat(w.holes.filter((o) => o.wild))) {
          const d = hypot(g.x - p.x, g.y - p.y),
            R0 = (g.M && g.r) * (g.wild ? 9 : 5);
          if (d < R0 && v > 90) {
            w.sling = {
              g,
              R0,
              a: atan2(p.vy, p.vx),
              v,
              turn: 0,
              last: atan2(p.vy, p.vx),
              t: 0,
            };
            break;
          }
        }
        return;
      }
      const s = w.sling,
        a = atan2(p.vy, p.vx);
      let da = a - s.last;
      da = atan2(sin(da), cos(da));
      s.turn += da;
      s.last = a;
      if (hypot(s.g.x - p.x, s.g.y - p.y) > s.R0 * 1.08 || s.g.gone) {
        w.sling = null;
        const q = abs(s.turn);
        if (q > 0.75 && v > 125) {
          const k = 1 + 0.24 * min(1, q / 1.8);
          p.vx *= k;
          p.vy *= k;
          w.st.slings++;
          think(1);
          out("sling", { gain: v * k - s.v, turn: q, x: p.x, y: p.y });
          find("sling");
        }
      }
    }
    function starTouch(g, nx, ny, h) {
      const p = w.p;
      if (p.stage === "hole") return;
      if (p.stage === "star") {
        if (p.m > g.M * 1.05 && !g.gone) {
          g.gone = true;
          w.eaten[g.id] = 1;
          p.m += g.M * 0.3;
          w.flow.in.stars += g.M * 0.3;
          p.fuel = min(1, p.fuel + 0.35);
          w.st.stars++;
          w.shock = { x: g.x, y: g.y, r: 20, max: 480, v: 600, kind: "fire" };
          out("starmerge", { x: g.x, y: g.y });
        } else {
          p.vx -= nx * 700 * h;
          p.vy -= ny * 700 * h;
        }
        w.stars = w.stars.filter((o) => !o.gone);
        return;
      }
      p.park = null;
      p.T = max(p.T, 900);
      {
        const v = p.vx * nx + p.vy * ny,
          k = v + 300;
        if (k > 0) {
          p.vx -= nx * k;
          p.vy -= ny * k;
        }
      } // starlight throws you off
      if (p.inv <= 0 && !w.calm) {
        p.inv = 0.9;
        const m = lose(0.05);
        out("burn", { m, x: p.x, y: p.y });
      }
    }
    function shredStar(g, h, d) {
      const p = w.p,
        dm = min(g.M, 20 * h);
      g.M -= dm;
      g.r = 13.5 * cbrt(max(1, g.M));
      p.m += dm * 0.8;
      w.flow.in.stars += dm * 0.8;
      p.disk = min(1, p.disk + h * 0.9);
      w.S += dm * 20;
      const a = (GGm() * p.m) / (d * d);
      g.vx += ((p.x - g.x) / d) * a * h * 0.7;
      g.vy += ((p.y - g.y) / d) * a * h * 0.7;
      if (rnd() < h * 26) out("stream", { x: g.x, y: g.y });
      if (rnd() < h * 3) light(g.x, g.y, 0.25, R(60, 160), true);
      if (g.M < 3) {
        g.gone = true;
        w.eaten[g.id] = 1;
        w.st.stars++;
        think(3);
        out("stareaten", { x: g.x, y: g.y, n: w.st.stars });
        w.stars = w.stars.filter((o) => !o.gone);
      }
    }
    const GGm = () => cfg.G * dim.G;
    function moonsTick(h) {
      const p = w.p,
        big = p.stage === "star";
      p.moons.forEach((q, i) => {
        const D = moonR(i),
          om = cl(sqrt((GGm() * p.m) / D) / D, 0.55, 2.3);
        const a0 = q.ang;
        q.ang += om * h;
        q.hurt -= h;
        q.spin += h * 0.5;
        q.x = p.x + cos(q.ang) * D;
        q.y = p.y + sin(q.ang) * D;
        q.D = D;
        if (floor((a0 + PI / 2) / TAU) !== floor((q.ang + PI / 2) / TAU))
          out("beat", { i, x: q.x, y: q.y, life: q.life }); // each orbit plays one note
        if (big) {
          q.life = min(1, q.life + 0.045 * mods.life * h);
          const k = 0.16 * q.life * mods.idea * dim.idea * h;
          think(k);
        } else if (p.life > 0.5) q.life = min(0.6, q.life + 0.01 * h);
        const rr = (sizeOf(q.m, "planet") * 0.7 + 17) ** 2;
        for (let j = w.motes.length - 1; j >= 0; j--) {
          const o = w.motes[j];
          if ((o.x - q.x) ** 2 + (o.y - q.y) ** 2 < rr && !(o.fresh > 0)) {
            w.motes[j] = w.motes[w.motes.length - 1];
            w.motes.pop();
            feed(
              o.k === 1 ? "light" : o.k === 2 ? "gold" : "dust",
              o.m,
              o.x,
              o.y,
            );
          }
        }
      });
    }
    function stageTick(h, sc) {
      const p = w.p;
      if (p.stage === "planet" && p.m >= cfg.GIANT) {
        p.stage = "giant";
        out("stage", { stage: "giant" });
      }
      if (p.stage === "giant" && p.m >= cfg.STAR && !p.ready) {
        p.ready = true;
        out("ready", { a: "ignite" });
      }
      if (p.stage === "star" && !w.nova && !w.fade) {
        // your first star burns a little slower
        const k = (p.m / cfg.STAR) ** cfg.BURN * (w.lap === 1 ? 0.85 : 1);
        p.fuel -= (h * k) / (cfg.FUEL * mods.fuel);
        w.flow.out.shone += h * k * 0.02;
        w.S += h * k * 7;
        if (p.m >= cfg.NOVA && !p.ready2) {
          p.ready2 = true;
          out("ready", { a: "collapse" });
        }
        if (p.fuel < 0.22 && !p.low) {
          p.low = true;
          out("low", {});
        }
        if (p.fuel > 0.3) p.low = false;
        if (p.fuel <= 0) {
          p.fuel = 0;
          if (p.m >= cfg.NOVA) w.nova = { t: 0 };
          else {
            w.fade = { t: 0, kind: "dwarf", m: p.m };
            out("fade", { kind: "dwarf" });
          }
        }
      }
      if (w.nova) {
        const n = w.nova;
        const a = n.t;
        n.t += h;
        if (a === 0) out("collapse", {});
        if (a < 1.5 && n.t >= 1.5) {
          const m = p.m;
          p.stage = "hole";
          p.m = m * 0.5;
          p.disk = 1;
          p.holeT = 0;
          p.stars0 = w.st.stars;
          p.ready = p.ready2 = false;
          w.S += 2500;
          w.shock = { x: p.x, y: p.y, r: 20, max: 1500, v: 720, kind: "nova" };
          for (let i = 0; i < 34; i++) {
            const q = mote(
              p.x,
              p.y,
              (m * 0.32) / 34,
              i % 3 ? 0 : 2,
              R(170, 520),
            );
            q.fresh = 1.4;
          }
          for (const q of p.moons) {
            const g = world(q.x, q.y, q.m, {
              life: q.life * 0.6,
              hue: q.hue,
              name: q.name,
            });
            g.vx = (q.x - p.x) * 1.4;
            g.vy = (q.y - p.y) * 1.4;
            speak(g, "oof");
          }
          p.moons = [];
          resize();
          out("flash", { x: p.x, y: p.y });
          out("stage", { stage: "hole" });
          find("nova");
          find("edge");
        }
        if (n.t > 3.2) w.nova = null;
      }
      if (p.stage === "hole" && !w.fade) {
        p.holeT += h;
        p.disk = min(1, p.disk + h * 0.025);
        if (p.m >= cfg.HEART && !p.ready) {
          p.ready = true;
          think(6);
          out("heart", {});
        }
      }
      if (w.fade) {
        const f = w.fade;
        if (f.t === 0 && f.kind === "light") out("fade", { kind: "light" });
        f.t += h;
        const T = 4.6;
        if (f.kind === "light") {
          const q = cbrt(max(0, 1 - f.t / T)),
            m = f.m * q;
          const dm = p.m - m;
          if (dm > 0) {
            p.m = max(0.01, m);
            f.acc = (f.acc || 0) + dm;
            const u = f.m / 70;
            while (f.acc > u) {
              f.acc -= u;
              const o = mote(p.x, p.y, u, 1, R(140, 420), false);
              o.ttl = 6;
              o.fresh = 9;
            }
          }
        } else p.m = f.m * mix(1, 0.5, min(1, f.t / T));
        if (f.t > T) {
          finish(f.kind);
        }
      }
      if (p.m < 1.05 && !w.fade) {
        p.m = 1.05;
        if (!p.dust) {
          p.dust = true;
          out("thin", {});
        }
      } else if (p.m > 1.6) p.dust = false;
      const m = p.m;
      resize();
      if (w.nova && w.nova.t < 1.5) p.r *= 1 - 0.62 * (w.nova.t / 1.5) ** 2;
      if (w.fade && w.fade.kind === "dwarf")
        p.r *= mix(1, 0.3, min(1, w.fade.t / 4.6));
      p.peak = max(p.peak, progress());
      if (p.ideas >= p.need && !w.nova && !w.fade && !w.infall && p.inv < 1.2)
        offer();
    }
    const progress = () => {
      const p = w.p,
        m = p.m;
      return p.stage === "planet"
        ? 0.02 + 0.23 * cl((m - 1) / (cfg.GIANT - 1), 0, 1)
        : p.stage === "giant"
          ? 0.25 + 0.25 * cl((m - cfg.GIANT) / (cfg.STAR - cfg.GIANT), 0, 1)
          : p.stage === "star"
            ? 0.5 + 0.22 * cl((m - cfg.STAR) / (cfg.NOVA - cfg.STAR), 0, 1)
            : 0.75 + 0.22 * cl((m - 40) / (cfg.HEART - 40), 0, 1);
    };
    function finish(kind) {
      w.S += 1500;
      w.mode = "choice";
      find("arrow");
      const s = w.st,
        sum = {
          kind,
          lap: w.lap,
          t: w.lapT,
          S: w.S,
          ...s,
          notes: Object.keys(w.found).length,
          living: w.p.moons.filter((q) => q.life > 0.4).length,
          inventions: Object.entries(w.owned).map(([k, n]) => ({
            name: CARDS.find((c) => c.id === k).name,
            n,
          })),
        };
      w.choice = { kind: "heritage", options: HERITAGE, sum };
      out("over", w.choice);
    }

    /* ---- 9. inside a black hole: one dimension left. Hold to climb, let go to fall through ---- */
    function fallIn(g) {
      const p = w.p;
      w.mode = "infall";
      w.st.falls++;
      w.infall = {
        g,
        u: 2.5,
        v: -0.35,
        t: 0,
        out: 0,
        in: false,
        slow: 0.77,
        m0: p.m,
      };
      p.park = null;
      w.sling = null;
      out("infall", { M: g.M });
      find("clock");
    }
    function infall(dt, inp) {
      const f = w.infall,
        p = w.p,
        h = dt * 0.8;
      f.t += h;
      const slow = sqrt(max(0.004, 1 - 1 / max(f.u, 1.004)));
      f.out += h / slow;
      f.slow = slow;
      let a = -0.78 / max(f.u - 0.45, 0.35) ** 2;
      f.push = !!inp.fly && !f.in;
      if (f.push && p.m > 1.3) {
        a += 1.15 * (0.35 + 0.65 * slow);
        p.m -= p.m * 0.03 * h;
        w.flow.out.burnt += p.m * 0.03 * h;
      }
      f.v += a * h;
      f.v *= exp(-0.25 * h);
      f.v = max(f.v, -1.5);
      f.u += f.v * h;
      if (f.u < 1) f.in = true;
      if (f.in && f.v > -0.35) f.v = -0.35;
      const g = f.g,
        d = hypot(p.x - g.x, p.y - g.y) || 1,
        nx = (p.x - g.x) / d,
        ny = (p.y - g.y) / d;
      if (f.u > 3.3) {
        w.mode = "play";
        w.infall = null;
        p.x = g.x + nx * (g.r * 5 + p.r);
        p.y = g.y + ny * (g.r * 5 + p.r);
        p.vx = nx * 480;
        p.vy = ny * 480;
        p.inv = 2.2;
        g.rest = 4.5;
        think(3);
        out("climb", { years: f.out });
        resize();
        return;
      }
      if (f.u < 0.22) {
        w.infall = null;
        p.m *= 0.88;
        p.T = max(150, p.T * 0.8);
        think(4);
        const o = DIMS.filter((d) => d !== dim),
          opts = [];
        while (opts.length < 2)
          opts.push(o.splice(floor(rnd() * o.length), 1)[0]);
        w.choice = { kind: "dim", options: opts, years: f.out };
        w.mode = "choice";
        out("through", w.choice);
      }
    }

    /* ---- 10. the public face ---- */
    function step(dt, inp = {}) {
      if (w.mode === "infall") infall(min(dt, 0.05) * cfg.TIME, inp);
      else if (w.mode === "title") {
        for (const o of w.motes) {
          o.x += o.fx * dt;
          o.y += o.fy * dt;
        }
      } else if (w.mode === "play") {
        let left =
          min(dt, 0.05) *
          cfg.TIME *
          (w.calm ? 0.85 : 1) *
          (inp.aim ? 0.22 : 1) *
          (inp.wide ? 0.4 : 1) *
          (w.nova && w.nova.t < 1.5 ? 0.75 : 1);
        while (left > 1e-6) {
          const h = min(left, 1 / 90);
          tick(h, inp);
          left -= h;
          if (w.mode !== "play") break;
        }
      }
      const e = ev;
      ev = [];
      return e;
    }
    function path(n, dt) {
      // where you are heading: the same gravity, run ahead
      const p = w.p,
        GG = GGm(),
        q = [];
      if (p.park || w.mode !== "play") return q;
      let x = p.x,
        y = p.y,
        vx = p.vx,
        vy = p.vy;
      const src = w.stars
        .map((o) => ({
          o,
          GM: GG * o.M * (p.stage === "star" ? 0.5 : 1),
          r: o.r * 0.8,
          s: 0,
          cap: 215 * sqrt(scale()),
        }))
        .concat(
          w.holes.map((o) => ({
            o,
            GM: o.rest > 0 ? 0 : GG * cfg.HOLE * o.M * (o.wild ? 0.7 : 0.8),
            r: 26,
            s: o.r,
          })),
        );
      for (let i = 0; i < n; i++) {
        for (const g of src) {
          const dx = g.o.x + g.o.vx * i * dt - x,
            dy = g.o.y + g.o.vy * i * dt - y,
            d = hypot(dx, dy) || 1,
            a = min(g.cap || 560, g.GM / max(d - g.s, g.r) ** 2);
          vx += (dx / d) * a * dt;
          vy += (dy / d) * a * dt;
          if (d < g.o.r + p.r * 0.6) return q;
        }
        const k = exp(-cfg.DRAG * dt);
        vx *= k;
        vy *= k;
        x += vx * dt;
        y += vy * dt;
        q.push(x, y);
      }
      return q;
    }
    function goal() {
      const p = w.p,
        c = cfg;
      if (w.nova || w.fade) return { text: "", f: 1 };
      if (p.stage === "planet")
        return p.level < 1 && p.life < 0.1 && p.m > 5
          ? { text: "Let go inside a green ring to grow life", f: p.life / 0.1 }
          : { text: `Grow to mass ${c.GIANT}`, f: p.m / c.GIANT };
      if (p.stage === "giant")
        return p.m < c.STAR
          ? { text: `Grow to mass ${c.STAR} to become a star`, f: p.m / c.STAR }
          : {
              text: "Ignite now for a long life, or grow for a bright one",
              f: 1,
            };
      if (p.stage === "star")
        return p.m < c.NOVA
          ? {
              text: `Feed on gas. Mass ${c.NOVA} ends in a supernova`,
              f: p.m / c.NOVA,
            }
          : { text: "Heavy enough. Collapse whenever you like", f: 1 };
      return p.m < c.HEART
        ? {
            text: `Swallow stars. Mass ${c.HEART} holds a galaxy`,
            f: p.m / c.HEART,
          }
        : { text: "You hold a galaxy. Let go when you are ready", f: 1 };
    }
    function start(calm) {
      w.calm = !!calm;
      if (w.mode === "title") {
        w.mode = "play";
        w.p.inv = 2;
      }
    }
    lap(true);
    return {
      w,
      cfg,
      step,
      cast,
      plan,
      act,
      action,
      pick,
      path,
      goal,
      start,
      tell,
      progress,
      moonR,
      psi,
      drift,
      slots,
      reach,
      restart() {
        w.lap = 1;
        w.heritage = { iron: 0, memory: 0, water: 0 };
        lap(true);
        w.mode = "play";
      },
      save: () => ({
        found: w.found,
        heritage: w.heritage,
        past: w.past,
        lap: w.lap,
      }),
    };
  }
  return {
    create,
    CFG,
    CARDS,
    NOTES,
    DIMS,
    HERITAGE,
    NX,
    NY,
    sizeOf,
    rsOf,
    rockR,
  };
})();
