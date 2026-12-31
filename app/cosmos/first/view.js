/* ============================================================================
   COSMOS VIEW: canvas, touch, sound and panels. Swap this file, keep the sim.
     const game = CosmosView.mount(element, {seed, config, storage, onEvent, lines, sound});
     game.pause(); game.resume(); game.destroy(); game.sim.w
   ========================================================================== */
import { Cosmos } from "./sim";

export const CosmosView = (() => {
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

  /* ---- palettes: each dimension is one field of colour ---- */
  const SKY = {
    home: {
      a: "#0d5058",
      b: "#062a33",
      far: "#125f66",
      dust: "#f6e6c4",
      line: "#3f9d9a",
    },
    heavy: {
      a: "#5f2536",
      b: "#33111d",
      far: "#733044",
      dust: "#ffdcb6",
      line: "#b05a66",
    },
    cold: {
      a: "#27468a",
      b: "#142650",
      far: "#32569f",
      dust: "#e3ecff",
      line: "#6d92dc",
    },
    gas: {
      a: "#6d3266",
      b: "#3a1838",
      far: "#824079",
      dust: "#ffe3d6",
      line: "#bf73b2",
    },
    quick: {
      a: "#1f6039",
      b: "#0e3420",
      far: "#2a7747",
      dust: "#f8f3c8",
      line: "#66b978",
    },
    quiet: {
      a: "#414c57",
      b: "#22292f",
      far: "#51606d",
      dust: "#f4f1e9",
      line: "#8f9eab",
    },
  };
  const FUR = [
    ["#ff8f78", "#d9604c"],
    ["#ffd166", "#d99b2b"],
    ["#93e3b4", "#4fb07c"],
    ["#93d0f7", "#4d93c9"],
    ["#ccb6f3", "#9079c9"],
    ["#ffbe9f", "#dc8560"],
  ];
  const HEAT = [
    [40, "#b4cdd9"],
    [225, "#d4edf4"],
    [262, "#86d3e8"],
    [290, "#45b8dc"],
    [330, "#5bbcc0"],
    [400, "#dba85f"],
    [650, "#d9562f"],
    [1000, "#ff7a35"],
  ];
  const STARC = [
    [30, "#ff8d52"],
    [50, "#ffc65c"],
    [75, "#fff0bd"],
    [110, "#e6f0ff"],
    [200, "#bcd8ff"],
  ];
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const ramp = (R, v) => {
    if (v <= R[0][0]) return R[0][1];
    for (let i = 1; i < R.length; i++)
      if (v <= R[i][0]) {
        const t = (v - R[i - 1][0]) / (R[i][0] - R[i - 1][0]),
          a = hex(R[i - 1][1]),
          b = hex(R[i][1]);
        return `rgb(${a.map((x, k) => round(mix(x, b[k], t))).join()})`;
      }
    return R[R.length - 1][1];
  };
  const INK = "#10333a",
    MINT = "#8fe8b4",
    BUTTER = "#ffd166",
    CORAL = "#ff6f59",
    LIGHT = "#fff3c4";

  const CSS = `
.cz{position:relative;width:100%;height:100%;overflow:hidden;background:#062a33;color:#fbfffe;font:500 15px/1.4 Fredoka,"Trebuchet MS",system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.cz *{box-sizing:border-box;min-width:0}
.cz canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;-webkit-touch-callout:none}
.cz button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
.cz button:focus-visible,.cz input:focus-visible{outline:3px solid ${BUTTER};outline-offset:2px}
.cz-hud{position:absolute;inset:0;pointer-events:none;padding:calc(10px + env(safe-area-inset-top,0px)) max(14px,env(safe-area-inset-right,0px)) calc(12px + env(safe-area-inset-bottom,0px)) max(14px,env(safe-area-inset-left,0px));display:flex;flex-direction:column}
.cz-hud button{pointer-events:auto}
.cz-arrow{position:relative;height:26px;margin:0 14px 0 6px}
.cz-arrow u{position:absolute;left:0;right:0;top:12px;height:3px;border-radius:2px;background:#ffffff33}
.cz-arrow i{position:absolute;left:0;top:12px;height:3px;border-radius:2px;background:${BUTTER};transition:width .5s}
.cz-arrow i::after{content:"";position:absolute;right:-9px;top:-5px;border-left:11px solid ${BUTTER};border-top:6.5px solid transparent;border-bottom:6.5px solid transparent}
.cz-arrow b{position:absolute;top:13.5px;width:9px;height:9px;margin:-4.5px;border-radius:50%;background:#ffffff66}
.cz-arrow b.on{background:${BUTTER}}
.cz-row{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-top:4px}
.cz-stat{display:grid;gap:3px}
.cz-stat strong{font:600 30px/1 Fredoka,"Trebuchet MS",sans-serif;font-variant-numeric:tabular-nums}
.cz-stat small{font-size:13px;opacity:.85;font-weight:500}
.cz-bar{width:104px;height:8px;border-radius:4px;background:#ffffff2e;overflow:hidden}
.cz-bar i{display:block;height:100%;border-radius:4px;background:${CORAL}}
.cz-btns{display:flex;gap:8px}
.cz-b{width:46px;height:46px;border-radius:50%;border:0;padding:0;background:#ffffff24;display:grid;place-items:center;position:relative}
.cz-b svg{width:24px;height:24px}
.cz-b[aria-pressed=true]{background:${BUTTER};color:${INK}}
.cz-b em{position:absolute;right:-3px;top:-3px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:${CORAL};color:#fff;font:600 12px/19px Fredoka,sans-serif}
.cz-bulb{background:conic-gradient(${BUTTER} var(--f,0%),#ffffff24 0)}
.cz-bulb::before{content:"";position:absolute;inset:4px;border-radius:50%;background:#0b4149}
.cz-bulb svg{position:relative}
.cz-toast{align-self:center;margin-top:10px;padding:6px 14px;border-radius:18px;background:#04222ab8;font-weight:500;text-align:center;opacity:0;transition:opacity .25s;max-width:92%}
.cz-toast.on{opacity:1}
.cz-foot{margin-top:auto;display:grid;justify-items:center;gap:8px;text-align:center}
.cz-act{border:0;border-radius:30px;padding:13px 28px;background:${BUTTER};color:${INK}!important;font:600 19px/1.2 Fredoka,sans-serif!important;box-shadow:0 4px 0 #0003}
.cz-act:active{transform:translateY(2px);box-shadow:0 2px 0 #0003}
.cz-hint{background:#fbfffe;color:${INK};border-radius:16px;padding:9px 16px;max-width:340px;font-size:16px}
.cz-goal{font-size:14px;max-width:320px;background:#04222a8c;border-radius:15px;padding:5px 14px 8px}
.cz-goal:has(span:empty){visibility:hidden}
.cz-goal i{display:block;height:5px;width:190px;margin:5px auto 0;border-radius:3px;background:linear-gradient(90deg,${MINT} var(--g,0%),#ffffff33 0)}
.cz .cz-slip{position:absolute;left:50%;top:calc(116px + env(safe-area-inset-top,0px));width:min(360px,calc(100% - 28px));transform:translate(-50%,-24px);opacity:0;transition:opacity .3s,transform .3s;background:#fbfffe;color:${INK};border-radius:18px;padding:10px 15px;pointer-events:none;text-align:left;border:0;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:5px 12px}
.cz .cz-slip .cz-law{font-size:19px;margin:0;white-space:nowrap}
.cz .cz-slip.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.cz-slip h4,.cz-note h4{margin:0;font:600 17px/1.2 Fredoka,sans-serif}
.cz-law{font:italic 500 21px/1.35 "STIX Two Text",Georgia,serif;margin:3px 0 4px}
.cz-io{display:flex;align-items:center;gap:7px;font-size:14px;flex-wrap:wrap}
.cz-io span{padding:2px 9px;border-radius:10px;background:#d8f0ee}
.cz-io span:last-child{background:#ffe9b8}
.cz-who{font-size:13px;color:#4c6f75}
.cz-sheet{position:absolute;inset:0;background:#03222ad9;overflow:auto;padding:calc(20px + env(safe-area-inset-top,0px)) 16px calc(20px + env(safe-area-inset-bottom,0px));display:grid;align-content:safe center;justify-items:center;-webkit-user-select:text;user-select:text;touch-action:pan-y}
.cz-sheet[hidden]{display:none}
.cz-in{width:min(560px,100%);display:grid;gap:12px}
.cz-in h2{margin:0;font:600 clamp(25px,7vw,34px)/1.1 Fredoka,sans-serif;text-wrap:balance}
.cz-in p{margin:0;font-size:16px;line-height:1.5}
.cz-pick{display:grid;grid-template-columns:52px minmax(0,1fr);gap:2px 14px;align-items:center;text-align:left;width:100%;border:0;border-radius:20px;padding:13px 16px;background:#fbfffe;color:${INK}!important}
.cz-pick>svg{grid-row:1/4;width:52px;height:52px;padding:11px;border-radius:16px;background:#d8f0ee;color:#0d5058}
.cz-pick b{font:600 19px/1.2 Fredoka,sans-serif}
.cz-pick span{font-size:15px;line-height:1.35}
.cz-pick .cz-law{font-size:18px;margin:0;color:#3a6068}
.cz-pick:hover,.cz-pick:focus-visible{background:#fff6dc}
.cz-nums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 12px}
.cz-nums div{font-size:13px;line-height:1.25;opacity:.95}
.cz-nums b{display:block;font:600 23px/1.15 Fredoka,sans-serif;font-variant-numeric:tabular-nums}
.cz-notes{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.cz-note{background:#fbfffe;color:${INK};border-radius:16px;padding:12px 14px}
.cz-note.no{background:#ffffff1c;color:#fbfffe}
.cz-note.no p{font-size:14px;opacity:.9}
.cz-line{display:flex;gap:10px;flex-wrap:wrap}
.cz-line button{border:0;border-radius:24px;padding:11px 19px;min-height:44px;background:#ffffff26;font-weight:600}
.cz-line button.main{background:${BUTTER};color:${INK}}
.cz-tune{display:grid;gap:10px}
.cz-tune label{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 10px;font-size:15px}
.cz-tune input{grid-column:1/3;width:100%;height:30px;accent-color:${BUTTER}}
.cz-tune output{font-variant-numeric:tabular-nums;color:${BUTTER}}
.cz textarea{width:100%;height:88px;border:0;border-radius:12px;padding:10px;background:#fbfffe;color:${INK};font:16px/1.4 ui-monospace,monospace}
.cz-title{position:absolute;left:0;right:0;top:19%;text-align:center;pointer-events:none;transition:opacity .5s;padding:0 16px}
.cz-title h1{margin:0;font:700 clamp(40px,13vw,76px)/.95 Fredoka,"Trebuchet MS",sans-serif}
.cz-title p{margin:12px auto 0;font-size:18px;max-width:320px}
.cz-title.off{opacity:0}
@media(min-width:760px){.cz-cards{grid-template-columns:repeat(3,minmax(0,1fr))!important}.cz-cards .cz-pick{grid-template-columns:1fr;align-content:start}.cz-cards .cz-pick>svg{grid-row:auto}.cz-in.wide{width:min(860px,100%)}}
@media(prefers-reduced-motion:reduce){.cz *{transition:none!important}}
`;

  /* ---- small line icons, one family ---- */
  const I = {
    ion: '<path d="M3 12h9M3 7h5M3 17h5"/><path d="M12 5l8 7-8 7z"/>',
    core: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    ocean: '<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0"/>',
    field:
      '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 3c-9 4-9 14 0 18M12 3c9 4 9 14 0 18"/>',
    moon: '<path d="M17 15A7.5 7.5 0 0 1 9 4a8.2 8.2 0 1 0 11 10c-1 .7-2 1-3 1z"/>',
    credit:
      '<circle cx="8" cy="8" r="4.5"/><circle cx="16" cy="16" r="4.5" fill="currentColor"/><path d="M14 5h5v5M10 19H5v-5"/>',
    disk: '<ellipse cx="12" cy="12" rx="10" ry="4"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
    sail: '<path d="M12 3v18M12 4c6 3 7 9 7 13h-7M12 8c-4 2-5 6-5 9h5"/>',
    pulse: '<path d="M2 13h4l3-8 4 14 3-9 2 3h4"/>',
    scope: '<path d="M4 14l12-7 3 5-12 7zM10 17l-2 5M12 16l3 6"/>',
    laser:
      '<path d="M3 12h11M18 12h.01M17 7l2-2M17 17l2 2M20 12h2"/><circle cx="16" cy="12" r="1.6" fill="currentColor"/>',
    chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    green: '<path d="M5 20C4 10 10 4 20 4c0 10-6 15-14 13M6 20c2-6 5-9 9-11"/>',
    slow: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    mirror: '<path d="M18 3c-5 5-5 13 0 18"/><path d="M3 12h9M9 8l4 4-4 4"/>',
    wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3"/>',
    spin: '<path d="M20 12a8 8 0 1 1-3-6.2M20 3v5h-5"/>',
    iron: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
    memory: '<path d="M5 4h11l3 3v13H5zM9 4v5h6V4M8 20v-7h8v7"/>',
    water: '<path d="M12 3c5 6 7 9 7 12a7 7 0 0 1-14 0c0-3 2-6 7-12z"/>',
    dim: '<path d="M4 8l8-5 8 5v8l-8 5-8-5zM4 8l8 5 8-5M12 13v8"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.200 1 2.100h5c0-.9.400-1.600 1-2.100A6 6 0 0 0 12 3z"/>',
    book: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 8h6M9 12h6"/>',
    menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  };
  const icon = (k) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || I.dim}</svg>`;

  /* ---- sound: a pad per stage, and your orbits play the tune ---- */
  function song() {
    let ac = null,
      bus,
      wet,
      pads = [],
      on = true,
      last = 0,
      slow = 1;
    const P = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24],
      hz = (n) => 440 * 2 ** ((n - 69) / 12);
    const CH = {
      planet: [45, 57, 64, 71],
      giant: [43, 55, 62, 69],
      star: [48, 60, 67, 76],
      hole: [38, 45, 53, 57],
      infall: [36, 43, 48, 55],
    };
    let ch = "planet";
    function boot() {
      if (ac) {
        if (ac.state !== "running") ac.resume();
        return;
      }
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {
        return;
      }
      bus = ac.createGain();
      bus.gain.value = on ? 0.6 : 0;
      const c = ac.createDynamicsCompressor();
      bus.connect(c);
      c.connect(ac.destination);
      wet = ac.createDelay(1);
      wet.delayTime.value = 0.34;
      const fb = ac.createGain();
      fb.gain.value = 0.38;
      const lp = ac.createBiquadFilter();
      lp.frequency.value = 1900;
      wet.connect(lp);
      lp.connect(fb);
      fb.connect(wet);
      lp.connect(bus);
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 620;
      f.connect(bus);
      pads = CH[ch].map((n, i) => {
        const o = ac.createOscillator(),
          g = ac.createGain();
        o.type = i ? "triangle" : "sine";
        o.frequency.value = hz(n);
        o.detune.value = (i - 1.5) * 5;
        g.gain.value = 0;
        g.gain.setTargetAtTime(i ? 0.045 : 0.09, ac.currentTime, 2.5);
        o.connect(g);
        g.connect(f);
        o.start();
        return o;
      });
    }
    function mood(k) {
      ch = CH[k] ? k : "planet";
      if (ac)
        pads.forEach((o, i) =>
          o.frequency.setTargetAtTime(
            hz(CH[ch][i]) * slow,
            ac.currentTime,
            1.1,
          ),
        );
    }
    function bend(s) {
      if (!(abs(s - slow) > 0.02)) return;
      slow = s;
      if (ac)
        pads.forEach((o, i) =>
          o.frequency.setTargetAtTime(
            hz(CH[ch][i]) * slow,
            ac.currentTime,
            0.12,
          ),
        );
    }
    function ping(
      n,
      v = 0.14,
      len = 0.5,
      type = "triangle",
      at = 0,
      echo = true,
    ) {
      if (!ac || !on) return;
      const t = ac.currentTime + at,
        o = ac.createOscillator(),
        g = ac.createGain();
      o.type = type;
      o.frequency.value = hz(n) * slow;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      o.connect(g);
      g.connect(bus);
      if (echo) g.connect(wet);
      o.start(t);
      o.stop(t + len + 0.05);
    }
    function boom(v = 0.3, a = 130, b = 34, len = 0.5) {
      if (!ac || !on) return;
      const t = ac.currentTime,
        o = ac.createOscillator(),
        g = ac.createGain();
      o.frequency.setValueAtTime(a, t);
      o.frequency.exponentialRampToValueAtTime(b, t + len);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g);
      g.connect(bus);
      o.start(t);
      o.stop(t + len);
    }
    const root = () => CH[ch][1];
    return {
      boot,
      mood,
      bend,
      boom,
      get on() {
        return on;
      },
      set on(v) {
        on = v;
        if (ac) bus.gain.setTargetAtTime(v ? 0.6 : 0, ac.currentTime, 0.05);
      },
      eat(combo) {
        const t = performance.now();
        if (t - last < 62) return;
        last = t;
        const i = combo % 20;
        ping(root() + 12 + P[i < 10 ? i : 20 - i], 0.085, 0.32);
      },
      beat(i, life) {
        ping(
          root() + 12 + P[(i * 2 + (i > 2 ? 1 : 0)) % 11],
          0.07 + 0.05 * life,
          1.1,
          "sine",
        );
      },
      run(a, v = 0.12, gap = 0.07) {
        a.forEach((n, i) => ping(root() + 12 + n, v, 0.6, "triangle", i * gap));
      },
      stop() {
        if (ac) {
          try {
            ac.close();
          } catch (e) {}
          ac = null;
        }
      },
      hush(h) {
        if (ac) h ? ac.suspend() : ac.resume();
      },
    };
  }
  const local = (key) => ({
    get() {
      try {
        return JSON.parse(localStorage.getItem(key) || "null");
      } catch (e) {
        return null;
      }
    },
    set(v) {
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch (e) {}
    },
  });
  /* ---- drawing kit: flat shapes, one light, a shadow plane and a bright edge ---- */
  function kit(g) {
    const disc = (x, y, r, c) => {
      if (!(r > 0)) return;
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    };
    const cache = {};
    function glow(c) {
      // cached soft sprite
      if (cache[c]) return cache[c];
      const s = document.createElement("canvas");
      s.width = s.height = 128;
      const k = s.getContext("2d"),
        m = c.match(/\d+/g),
        rgb = c[0] === "#" ? hex(c) : m.map(Number),
        q = k.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [a, b] of [
        [0, 0.95],
        [0.25, 0.5],
        [0.55, 0.16],
        [1, 0],
      ])
        q.addColorStop(a, `rgba(${rgb.join()},${b})`);
      k.fillStyle = q;
      k.fillRect(0, 0, 128, 128);
      return (cache[c] = s);
    }
    const halo = (x, y, r, c, a = 1) => {
      g.globalAlpha = a;
      g.drawImage(glow(c), x - r, y - r, r * 2, r * 2);
      g.globalAlpha = 1;
    };
    function face(x, y, r, mood, lx = 0, ly = 0, ink = INK, blink = false) {
      g.save();
      g.translate(x + lx * r * 0.13, y + ly * r * 0.1);
      g.scale(r, r);
      g.strokeStyle = g.fillStyle = ink;
      g.lineWidth = 0.085;
      g.lineCap = "round";
      g.lineJoin = "round";
      const L = (...p) => {
          g.beginPath();
          g.moveTo(p[0], p[1]);
          for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
          g.stroke();
        },
        arc = (X, Y, R, a, b) => {
          g.beginPath();
          g.arc(X, Y, R, a, b);
          g.stroke();
        };
      const eye = (X, w = 0.085, h = 0.135) => {
        g.beginPath();
        g.ellipse(X, -0.08, w, h, 0, 0, TAU);
        g.fill();
        g.fillStyle = ink === "#fff" ? "#10333a" : "#fff";
        g.beginPath();
        g.arc(X + 0.025, -0.135, 0.036, 0, TAU);
        g.fill();
        g.fillStyle = ink;
      };
      if (mood === "hurt") {
        L(-0.42, -0.2, -0.24, -0.08, -0.42, 0.04);
        L(0.42, -0.2, 0.24, -0.08, 0.42, 0.04);
        L(-0.14, 0.24, -0.05, 0.17, 0.05, 0.24, 0.14, 0.17);
      } else if (mood === "bliss") {
        arc(-0.3, -0.02, 0.12, PI * 1.1, PI * 1.9);
        arc(0.3, -0.02, 0.12, PI * 1.1, PI * 1.9);
        arc(0, 0.12, 0.17, 0.15 * PI, 0.85 * PI);
      } else if (mood === "sleep") {
        arc(-0.3, -0.12, 0.12, 0.1 * PI, 0.9 * PI);
        arc(0.3, -0.12, 0.12, 0.1 * PI, 0.9 * PI);
        g.beginPath();
        g.ellipse(0, 0.22, 0.05, 0.06, 0, 0, TAU);
        g.fill();
      } else if (mood === "scared") {
        for (const X of [-0.3, 0.3]) {
          g.fillStyle = ink === "#fff" ? "#10333a" : "#fff";
          g.beginPath();
          g.arc(X, -0.1, 0.17, 0, TAU);
          g.fill();
          g.stroke();
          g.fillStyle = ink;
          g.beginPath();
          g.arc(X + lx * 0.05, -0.1 + ly * 0.05, 0.06, 0, TAU);
          g.fill();
        }
        g.beginPath();
        g.ellipse(0, 0.25, 0.09, 0.12, 0, 0, TAU);
        g.fill();
      } else if (mood === "yum") {
        eye(-0.3);
        eye(0.3);
        g.beginPath();
        g.arc(0, 0.1, 0.2, 0, PI);
        g.closePath();
        g.fill();
        g.fillStyle = CORAL;
        g.beginPath();
        g.ellipse(0, 0.24, 0.1, 0.05, 0, 0, TAU);
        g.fill();
      } else if (mood === "hot") {
        eye(-0.3, 0.08, 0.09);
        eye(0.3, 0.08, 0.09);
        g.beginPath();
        g.moveTo(-0.18, 0.22);
        g.quadraticCurveTo(-0.09, 0.12, 0, 0.22);
        g.quadraticCurveTo(0.09, 0.32, 0.18, 0.22);
        g.stroke();
      } else if (mood === "focus") {
        eye(-0.28);
        eye(0.28);
        L(-0.44, -0.34, -0.18, -0.27);
        L(0.44, -0.34, 0.18, -0.27);
        L(-0.1, 0.2, 0.1, 0.2);
      } else {
        if (blink) {
          L(-0.38, -0.08, -0.22, -0.08);
          L(0.22, -0.08, 0.38, -0.08);
        } else {
          eye(-0.3);
          eye(0.3);
        }
        arc(0, 0.08, 0.17, 0.12 * PI, 0.88 * PI);
      }
      if (ink === INK && mood !== "scared") {
        g.fillStyle = "#ff7f6a66";
        for (const X of [-0.52, 0.52]) {
          g.beginPath();
          g.ellipse(X, 0.12, 0.12, 0.075, 0, 0, TAU);
          g.fill();
        }
      }
      g.restore();
    }
    // land seen from space: points on a turning ball
    function land(r, blobs, spin, c) {
      g.fillStyle = c;
      for (const [a, b, s] of blobs) {
        const q = a + spin,
          k = cos(q) * cos(b);
        if (k < 0.02) continue;
        g.beginPath();
        g.ellipse(
          sin(q) * cos(b) * r,
          sin(b) * r,
          max(0.5, s * r * max(0.18, k)),
          s * r * 0.8,
          0,
          0,
          TAU,
        );
        g.fill();
      }
    }
    function globe(x, y, r, o) {
      g.save();
      g.translate(x, y);
      if (o.outline) disc(0, 0, r + o.outline, "#fbfffe");
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.save();
      g.clip();
      g.fillStyle = o.sea;
      g.fillRect(-r, -r, r * 2, r * 2);
      if (o.bands) {
        g.fillStyle = o.band || "#ffffff2e";
        for (const [a, b] of [
          [-0.72, 0.18],
          [-0.28, 0.2],
          [0.2, 0.26],
          [0.68, 0.14],
        ])
          g.fillRect(-r, a * r, r * 2, b * r);
      }
      if (o.blobs) land(r, o.blobs, o.spin || 0, o.land);
      if (o.cells) {
        const { c, nx, ny } = o.cells,
          sp = o.spin || 0;
        for (let j = 0; j < ny; j++) {
          const b = ((j + 0.5) / ny - 0.5) * PI * 0.94,
            cb = cos(b),
            Y = sin(b) * r;
          for (let i = 0; i < nx; i++) {
            const v = c[j * nx + i];
            if (!v) continue;
            const q = (i / nx) * TAU + sp,
              k = cos(q) * cb;
            if (cos(q) < 0.04) continue;
            const X = sin(q) * cb * r;
            g.fillStyle =
              v < 5 ? "#a8e59a" : (i * 7 + j * 3) % 4 ? "#5ccb78" : "#3fae66";
            g.beginPath();
            g.ellipse(
              X,
              Y,
              max(0.4, r * 0.2 * max(0.2, cos(q))),
              r * 0.185,
              0,
              0,
              TAU,
            );
            g.fill();
            if (o.city && v > 30 && (i * 5 + j * 11) % 4 === 0) {
              g.fillStyle = "#fff0a8";
              g.fillRect(X - r * 0.035, Y - r * 0.035, r * 0.07, r * 0.07);
            }
          }
        }
      }
      // shadow plane, away from the light
      const lx = o.lx ?? -0.7,
        ly = o.ly ?? -0.7;
      g.fillStyle = o.shade || "#0b2f4033";
      g.beginPath();
      g.rect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
      g.arc(lx * r * 0.42, ly * r * 0.42, r * 1.08, 0, TAU, true);
      g.fill();
      g.strokeStyle = "#ffffff88";
      g.lineWidth = r * 0.09;
      const a = atan2(ly, lx);
      g.beginPath();
      g.arc(0, 0, r * 0.93, a - 0.75, a + 0.75);
      g.stroke();
      g.restore();
      g.restore();
    }
    function ring(x, y, r, c, front) {
      g.save();
      g.translate(x, y);
      g.rotate(-0.32);
      g.strokeStyle = c;
      g.lineWidth = r * 0.17;
      g.beginPath();
      g.ellipse(
        0,
        0,
        r * 1.62,
        r * 0.42,
        0,
        front ? 0.06 : PI + 0.06,
        front ? PI - 0.06 : TAU - 0.06,
      );
      g.stroke();
      g.restore();
    }
    function star(x, y, r, c, t, calm) {
      halo(x, y, r * 3.1, c, 0.75);
      g.fillStyle = c;
      g.beginPath();
      const n = 72;
      for (let i = 0; i <= n; i++) {
        const q = (i / n) * TAU,
          k =
            r *
            (1.03 +
              (calm
                ? 0
                : 0.045 * sin(q * 5 + t * 1.7) + 0.03 * sin(q * 9 - t * 2.3)));
        g.lineTo(x + cos(q) * k, y + sin(q) * k);
      }
      g.fill();
      disc(x - r * 0.16, y - r * 0.18, r * 0.72, "#ffffff3d");
      disc(x - r * 0.24, y - r * 0.27, r * 0.4, "#ffffff40");
    }
    function hole(x, y, r, t, big) {
      halo(x, y, r * (big ? 3.4 : 4.4), "#ff9a62", 0.55);
      g.save();
      g.translate(x, y);
      g.rotate(-0.3);
      g.lineCap = "round";
      for (const f of [0, 1]) {
        if (f) disc(0, 0, r * 1.08, "#04161b");
        for (let i = 0; i < 3; i++) {
          const a = t * (2.6 - i * 0.55) + i * 2.1;
          g.strokeStyle = ["#fff0c2", BUTTER, CORAL][i];
          g.lineWidth = r * (0.2 - 0.03 * i);
          g.beginPath();
          const s = f ? 0 : PI;
          g.ellipse(
            0,
            0,
            r * (1.55 + i * 0.34),
            r * (0.36 + i * 0.09),
            0,
            s + 0.05,
            s + PI - 0.05,
          );
          g.globalAlpha = 0.55 + 0.4 * sin(a);
          g.stroke();
          g.globalAlpha = 1;
        }
      }
      g.restore();
      g.strokeStyle = "#fff3cf";
      g.lineWidth = r * 0.07;
      g.beginPath();
      g.arc(x, y, r * 1.12, 0, TAU);
      g.stroke();
    }
    return { disc, halo, face, globe, ring, star, hole };
  }
  /* ---- the game on a page ---- */
  function mount(root, opt = {}) {
    const store = opt.storage || local("slingshot-cosmos"),
      saved = store.get() || {},
      say = opt.onEvent || (() => {});
    if (!document.getElementById("cz-css")) {
      const s = document.createElement("style");
      s.id = "cz-css";
      s.textContent = CSS;
      document.head.append(s);
    }
    const calmMotion = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const box = document.createElement("div");
    box.className = "cz";
    root.append(box);
    box.innerHTML = `<canvas aria-label="Slingshot cosmos. Hold to fly, pull your planet back to cast a black hole."></canvas>
 <div class="cz-title"><h1>Slingshot cosmos</h1><p>Hold anywhere to fly</p></div>
 <div class="cz-hud"><div class="cz-arrow" role="img" aria-label="Arrow of time: planet, giant, star, black hole, light"><u></u><i></i><b style="left:2%"></b><b style="left:25%"></b><b style="left:50%"></b><b style="left:75%"></b><b style="left:98%"></b></div>
 <div class="cz-row"><div class="cz-stat"><strong>3.0</strong><small></small><div class="cz-bar" hidden><i></i></div></div>
 <div class="cz-btns"><span class="cz-b cz-bulb" role="img" aria-label="Ideas toward the next invention">${icon("bulb")}</span><button class="cz-b" data-a="notes" aria-label="Notebook">${icon("book")}<em hidden></em></button><button class="cz-b" data-a="wide" aria-label="Zoom out to the big picture" aria-pressed="false">${icon("scope")}</button><button class="cz-b" data-a="menu" aria-label="Menu">${icon("menu")}</button></div></div>
 <div class="cz-toast" role="status"></div>
 <div class="cz-foot"><div class="cz-hint" hidden></div><button class="cz-act" data-a="act" hidden></button><div class="cz-goal"><span></span><i></i></div></div></div>
 <button class="cz-slip" data-a="slip" aria-label="Dismiss"></button><div class="cz-sheet" role="dialog" aria-modal="true" hidden></div>`;
    const $ = (q) => box.querySelector(q),
      cv = $("canvas"),
      g = cv.getContext("2d"),
      K = kit(g),
      ui = {
        title: $(".cz-title"),
        mass: $(".cz-stat strong"),
        sub: $(".cz-stat small"),
        bar: $(".cz-bar"),
        fill: $(".cz-bar i"),
        bulb: $(".cz-bulb"),
        em: $(".cz-b em"),
        wide: $("[data-a=wide]"),
        toast: $(".cz-toast"),
        hint: $(".cz-hint"),
        act: $(".cz-act"),
        goal: $(".cz-goal span"),
        gbar: $(".cz-goal i"),
        arrow: $(".cz-arrow i"),
        dots: [...box.querySelectorAll(".cz-arrow b")],
        slip: $(".cz-slip"),
        sheet: $(".cz-sheet"),
      };
    const sim = Cosmos.create({
      seed: opt.seed,
      lines: opt.lines,
      config: { ...(saved.tune || {}), ...(opt.config || {}) },
      found: saved.found,
      heritage: saved.heritage,
      past: saved.past,
      calm: saved.calm,
    });
    const w = sim.w;
    if (saved.lap) w.lap = saved.lap;
    const seen = saved.seen || {},
      S = song();
    S.on = opt.sound ?? saved.sound ?? true;
    const keep = () =>
      store.set({
        ...sim.save(),
        seen,
        calm: w.calm,
        sound: S.on,
        tune: tuned(),
      });
    const DEF = Cosmos.CFG,
      tuned = () => {
        const o = {};
        for (const k in DEF) if (sim.cfg[k] !== DEF[k]) o[k] = sim.cfg[k];
        return o;
      };
    let W = 0,
      H = 0,
      CY = 0,
      D = 1,
      z = 1,
      cam = { x: w.p.x, y: w.p.y },
      T = 0,
      raf = 0,
      dead = false,
      frozen = false,
      wide = false,
      shake = 0,
      flash = 0,
      mood = "happy",
      hurtT = 0,
      fresh = 0,
      slipQ = [],
      slipT = 0,
      toastT = 0,
      hintKey = "",
      eaten = 0,
      pend = 0;
    let fx = [],
      pops = [],
      beats = [],
      far = [],
      neb = [];
    const keys = {};
    const rnd = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < 130; i++)
      far.push([
        Math.random(),
        Math.random(),
        rnd(0.6, 1.9),
        i < 80 ? 0.05 : 0.13,
      ]);
    for (let i = 0; i < 7; i++)
      neb.push([
        Math.random(),
        Math.random(),
        rnd(0.24, 0.55),
        rnd(0.5, 1),
        rnd(0, 3),
      ]);
    function size() {
      const r = box.getBoundingClientRect();
      W = max(200, r.width);
      H = max(200, r.height);
      CY = H * 0.47;
      D = min(window.devicePixelRatio || 1, opt.maxDpr || 2);
      cv.width = round(W * D);
      cv.height = round(H * D);
    }
    const ro = new ResizeObserver(size);
    ro.observe(box);
    size();
    const goalZ = () => {
      const r = w.p.r,
        f = min(1.3, (20 + 0.25 * (r - 16)) / r);
      return hypot(W, H) / 2 / (465 / f);
    };
    z = goalZ();
    const toScreen = (x, y) => [(x - cam.x) * z + W / 2, (y - cam.y) * z + CY],
      toWorld = (x, y) => [(x - W / 2) / z + cam.x, (y - CY) / z + cam.y];

    /* ---- touch: hold space to fly, pull the planet back to cast ---- */
    let fly = null,
      aim = null;
    const at = (e) => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    cv.addEventListener("pointerdown", (e) => {
      try {
        cv.setPointerCapture(e.pointerId);
      } catch (_) {}
      S.boot();
      const [x, y] = at(e);
      if (w.mode === "title") {
        sim.start(w.calm);
        ui.title.classList.add("off");
        S.mood("planet");
      }
      const [px, py] = toScreen(w.p.x, w.p.y),
        near = hypot(x - px, y - py) < max(44, w.p.r * z * 1.5);
      if (near && !aim && w.mode === "play" && w.p.stage !== "hole")
        aim = { id: e.pointerId, x0: x, y0: y, x, y };
      else if (!fly) fly = { id: e.pointerId, x, y };
    });
    cv.addEventListener("pointermove", (e) => {
      const [x, y] = at(e);
      if (fly && fly.id === e.pointerId) {
        fly.x = x;
        fly.y = y;
      }
      if (aim && aim.id === e.pointerId) {
        aim.x = x;
        aim.y = y;
      }
    });
    const lift = (e) => {
      if (fly && fly.id === e.pointerId) fly = null;
      if (aim && aim.id === e.pointerId) {
        const a = aim;
        aim = null;
        if (e.type === "pointerup") {
          const v = pull(a);
          if (hypot(...v) >= 20) {
            const k = sim.plan(...v);
            if (k && !sim.cast(...v))
              toast(
                k.full
                  ? "All your black holes are still running"
                  : "Too light to lend that much",
              );
          } else {
            fresh = 1;
            S.run([7, 12], 0.1, 0.08);
          }
        }
      }
    };
    cv.addEventListener("pointerup", lift);
    cv.addEventListener("pointercancel", lift);
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const pull = (a) => {
      const k = (1.15 / hypot(W, H)) * 930;
      return [(a.x - a.x0) * k, (a.y - a.y0) * k];
    };
    const DIR = {
      ArrowLeft: [-1, 0],
      KeyA: [-1, 0],
      ArrowRight: [1, 0],
      KeyD: [1, 0],
      ArrowUp: [0, -1],
      KeyW: [0, -1],
      ArrowDown: [0, 1],
      KeyS: [0, 1],
    };
    const kd = (e) => {
        if (!ui.sheet.hidden) {
          if (e.key === "Escape" && closer) closer();
          return;
        }
        if (DIR[e.code]) {
          keys[e.code] = 1;
          S.boot();
          if (w.mode === "title") {
            sim.start(w.calm);
            ui.title.classList.add("off");
          }
          e.preventDefault();
        } else if (e.code === "Space") {
          sim.act();
          e.preventDefault();
        } else if (e.code === "KeyZ") setWide(!wide);
        else if (e.code === "KeyN") notes();
      },
      ku = (e) => {
        delete keys[e.code];
      };
    const area = opt.keys === false ? null : window;
    area &&
      (area.addEventListener("keydown", kd),
      area.addEventListener("keyup", ku));
    function input() {
      const p = w.p,
        o = { aim: !!aim && hypot(...pull(aim)) >= 20, wide };
      let x = 0,
        y = 0;
      for (const k in keys) {
        x += DIR[k][0];
        y += DIR[k][1];
      }
      if (x || y) {
        const l = hypot(x, y);
        o.fly = { x: x / l, y: y / l, s: 1 };
      } else if (fly) {
        const [px, py] = toScreen(p.x, p.y),
          dx = fly.x - px,
          dy = fly.y - py,
          l = hypot(dx, dy) || 1;
        o.fly = { x: dx / l, y: dy / l, s: cl(l / 110, 0.25, 1) };
      }
      return o;
    }

    /* ---- words ---- */
    function toast(t, ms = 2300) {
      ui.toast.textContent = t;
      ui.toast.classList.add("on");
      toastT = ms / 1000;
    }
    function pop(x, y, t, c = "#fff", big) {
      pops.push({ x, y, t, c, l: big ? 1.9 : 1.1, big });
    }
    const io = (n) =>
      `<div class="cz-io"><span>${n.i}</span>→<span>${n.o}</span></div>`;
    function slip(n) {
      slipQ.push(n);
    }
    function nextSlip() {
      const n = slipQ.shift();
      if (!n) return;
      ui.slip.innerHTML = `<h4>${n.name}</h4><div class="cz-law">${n.law}</div>${io(n)}<div class="cz-who">${n.who}</div>`;
      ui.slip.classList.add("on");
      slipT = 4.4;
      S.run([0, 4, 7, 12], 0.09, 0.08);
    }
    const HINTS = [
      [
        "fall",
        () => w.mode === "infall",
        "One dimension left. Hold to climb out, let go to fall through.",
      ],
      [
        "eat",
        () => w.mode === "play" && eaten < 10 && w.lapT > 3,
        "Specks of dust are food. Follow the rivers.",
      ],
      [
        "park",
        () =>
          w.mode === "play" &&
          w.p.stage !== "star" &&
          w.p.stage !== "hole" &&
          !w.found.orbit &&
          w.p.lit > 0.28 &&
          w.lapT > 9,
        "Let go inside the green ring. You will fall around the star.",
      ],
      [
        "cast",
        () =>
          w.mode === "play" &&
          !w.st.loans &&
          w.p.m > 4 &&
          w.p.stage !== "hole" &&
          w.lapT > 26,
        "Pull your planet back like a slingshot. It throws a black hole.",
      ],
      [
        "gas",
        () =>
          w.mode === "play" &&
          !w.found.chain &&
          (w.p.stage === "planet" || w.p.stage === "giant") &&
          w.gas.some((o) => hypot(o.x - w.p.x, o.y - w.p.y) < 190),
        "Pink gas burns in your exhaust. Fly away from it, close by.",
      ],
      [
        "star",
        () => w.p.stage === "star" && w.mode === "play" && !w.nova,
        "You are a star now. Gas is fuel, and worlds you catch come alive.",
      ],
      [
        "hole",
        () => w.p.stage === "hole" && w.mode === "play" && !w.nova,
        "Nothing comes out unless something goes in. Eat to fire your jets.",
      ],
    ];
    const BIRTH = {};
    function hints(dt) {
      let k = "",
        t = "";
      for (const [id, on, text] of HINTS) {
        if (seen[id] > 1 || !on()) continue;
        k = id;
        t = text;
        break;
      }
      if (k !== hintKey) {
        hintKey = k;
        ui.hint.hidden = !k;
        ui.hint.textContent = t;
      }
      if (k) {
        BIRTH[k] = (BIRTH[k] || 0) + dt;
        if (BIRTH[k] > (k === "fall" ? 6 : 9)) {
          seen[k] = (seen[k] || 0) + 2;
          keep();
        }
      }
    }

    /* ---- panels ---- */
    let closer = null;
    function sheet(html, wideIn, close) {
      ui.sheet.innerHTML = `<div class="cz-in${wideIn ? " wide" : ""}">${html}</div>`;
      ui.sheet.hidden = false;
      ui.sheet.scrollTop = 0;
      closer = close || null;
      fly = aim = null;
      pend = performance.now();
      const f = ui.sheet.querySelector("button");
      if (f && !matchMedia("(pointer:coarse)").matches)
        f.focus({ preventScroll: true });
    }
    function shut() {
      ui.sheet.hidden = true;
      closer = null;
      frozen = false;
    }
    const pickBtn = (o, i, ic, law) =>
      `<button class="cz-pick" data-p="${i}">${icon(ic)}<b>${o.name}</b><span>${o.does || o.what}</span>${law ? `<span class="cz-law">${law}</span>` : ""}</button>`;
    const mmss = (t) =>
        floor(t / 60) + ":" + String(floor(t % 60)).padStart(2, "0"),
      num = (n) => round(n).toLocaleString("en-US");
    function choose(c) {
      if (c.kind === "card")
        sheet(
          `<h2>Your ideas became an invention</h2><div class="cz-cards" style="display:grid;gap:10px">${c.options.map((o, i) => pickBtn(o, i, o.id, o.law)).join("")}</div>`,
          true,
        );
      if (c.kind === "dim")
        sheet(
          `<h2>You fell through</h2><p>Outside, ${num(c.years * 9)} years went by. The laws are different on the other side. Which space do you want to try?</p><div style="display:grid;gap:10px">${c.options.map((o, i) => pickBtn(o, i, "dim")).join("")}</div>`,
        );
      if (c.kind === "heritage") {
        const s = c.sum,
          roi = s.due > 0 ? round((s.back / s.due - 1) * 100) : 0,
          many = (n, a, b) => (n === 1 ? a : b);
        sheet(`<h2>${s.kind === "light" ? "You gave it all back as light" : "You faded into a quiet white dwarf"}</h2>
   <p>${s.kind === "light" ? "Everything you swallowed left as light." : `Small stars end gently. Reach mass ${sim.cfg.NOVA} before the fuel runs out and your next star explodes.`} Entropy went up by ${num(s.S)}, as it always does, and the universe now holds ${num(s.ideas)} ideas that did not exist when you started. You cannot stop the arrow of time. You can choose what it carries.</p>
   <div class="cz-nums"><div><b>${mmss(s.t)}</b>lap ${s.lap}</div><div><b>${s.made}</b>${many(s.made, "invention", "inventions")}</div><div><b>${s.notes}/${Cosmos.NOTES.length}</b>notebook</div><div><b>${s.due ? (roi >= 0 ? "+" : "−") + abs(roi) + "%" : "none"}</b>return on black holes</div><div><b>${s.chain || 0}</b>longest chain</div><div><b>${s.friends}</b>${many(s.friends, "world befriended", "worlds befriended")}</div></div>
   <h2 style="font-size:23px">What does the next lap inherit?</h2><div style="display:grid;gap:10px">${c.options.map((o, i) => pickBtn(o, i, o.id)).join("")}</div>`);
      }
    }
    function notes() {
      if (w.mode === "choice") return;
      frozen = true;
      fresh = 0;
      ui.em.hidden = true;
      pendNotes = 0;
      sheet(
        `<h2>Notebook</h2><p>You feel it first. Then you get the formula.</p><div class="cz-notes">${Cosmos.NOTES.map((n) => (w.found[n.id] ? `<div class="cz-note"><h4>${n.name}</h4><div class="cz-law">${n.law}</div>${io(n)}<div class="cz-who">${n.who}</div></div>` : `<div class="cz-note no"><h4>Not found yet</h4><p>${n.how}</p></div>`)).join("")}</div><div class="cz-line"><button class="main" data-a="close">Back to space</button></div>`,
        true,
        shut,
      );
    }
    const TUNE = [
      ["TIME", "Speed of everything", 0.5, 1.6, 0.05],
      ["ACC", "Flight power", 120, 520, 10],
      ["VE", "Fuel economy", 6000, 40000, 1000],
      ["G", "Gravity", 5e4, 4e5, 1e4],
      ["HOLE", "Pull of cast black holes", 0.6, 4, 0.1],
      ["TERM", "Loan length, seconds", 4, 18, 0.5],
      ["DMG", "Hit damage", 0, 3, 0.1],
      ["LIFE", "Spread of life", 0.3, 3, 0.1],
      ["IDEA", "Ideas per second", 0.1, 1.5, 0.05],
      ["MOTE", "Mass of dust", 0.003, 0.03, 0.001],
      ["DUST", "Amount of dust", 0.4, 2, 0.1],
      ["ROCKS", "Amount of rocks", 0, 3, 0.1],
      ["GAS", "Amount of gas", 0, 3, 0.1],
      ["FUEL", "Star lifetime, seconds", 50, 400, 10],
      ["NOVA", "Mass for a supernova", 40, 160, 5],
    ];
    const show = (v) => (v >= 1e4 ? num(v) : String(+(+v).toFixed(3)));
    function menu() {
      if (w.mode === "choice") return;
      frozen = true;
      sheet(
        `<h2>Paused</h2><div class="cz-line"><button class="main" data-a="close">Keep playing</button><button data-a="sound">${S.on ? "Sound off" : "Sound on"}</button><button data-a="calm">${w.calm ? "Calm mode is on" : "Calm mode"}</button><button data-a="fresh">New universe</button></div>
  <p>${w.calm ? "Calm mode: nothing can hurt you and time runs a little slower." : "Lap " + w.lap + " · " + w.dim.name + " · entropy " + num(w.S)}</p>
  <h2 style="font-size:23px">Tune the laws</h2><div class="cz-tune">${TUNE.map(([k, t, a, b, s]) => `<label for="cz-${k}">${t}<output data-o="${k}">${show(sim.cfg[k])}</output><input id="cz-${k}" type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${sim.cfg[k]}"></label>`).join("")}</div>
  <div class="cz-line"><button data-a="reset">Default laws</button><button data-a="export">Export settings</button></div><div data-x></div>`,
        false,
        shut,
      );
    }
    ui.sheet.addEventListener("input", (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      sim.cfg[k] = +e.target.value;
      ui.sheet.querySelector(`[data-o="${k}"]`).textContent = show(sim.cfg[k]);
    });
    let pendNotes = 0;
    function setWide(v) {
      wide = v;
      ui.wide.setAttribute("aria-pressed", v);
      if (v && !seen.wide) {
        seen.wide = 2;
        toast("Time slows. See where mass flows in and out.", 3600);
      }
    }
    box.addEventListener("click", (e) => {
      const p = e.target.closest("[data-p]"),
        b = e.target.closest("[data-a]");
      if (p) {
        if (performance.now() - pend < 380) return;
        const k = w.choice && w.choice.kind;
        shut();
        sim.pick(+p.dataset.p);
        S.run(k === "card" ? [0, 7, 12, 16] : [0, 5, 9, 12, 17], 0.11, 0.07);
        if (k === "heritage") {
          S.mood("planet");
          cam.x = w.p.x;
          cam.y = w.p.y;
          z = goalZ();
          fx = [];
          pops = [];
        }
        if (k === "dim") {
          cam.x = w.p.x;
          cam.y = w.p.y;
        }
        keep();
        return;
      }
      if (!b) return;
      const a = b.dataset.a;
      S.boot();
      if (a === "act") {
        sim.act();
        S.boom(0.2);
      }
      if (a === "notes") notes();
      if (a === "menu") menu();
      if (a === "wide") setWide(!wide);
      if (a === "slip") slipT = 0;
      if (a === "close") {
        shut();
        keep();
      }
      if (a === "sound") {
        S.on = !S.on;
        b.textContent = S.on ? "Sound off" : "Sound on";
        keep();
      }
      if (a === "calm") {
        w.calm = !w.calm;
        keep();
        menu();
      }
      if (a === "fresh") {
        if (b.dataset.sure) {
          w.found = {};
          w.past.length = 0;
          for (const k in seen) delete seen[k];
          sim.restart();
          shut();
          fx = [];
          cam.x = w.p.x;
          cam.y = w.p.y;
          S.mood("planet");
          keep();
        } else {
          b.dataset.sure = 1;
          b.textContent = "Erase notebook and laps?";
        }
      }
      if (a === "reset") {
        Object.assign(sim.cfg, DEF);
        keep();
        menu();
      }
      if (a === "export") {
        const x = ui.sheet.querySelector("[data-x]"),
          t = JSON.stringify(sim.cfg);
        x.innerHTML =
          '<textarea readonly aria-label="Settings"></textarea><p>Copy this and paste it into the chat or your project.</p>';
        const q = x.firstChild;
        q.value = t;
        q.focus();
        q.select();
        try {
          navigator.clipboard.writeText(t).catch(() => {});
        } catch (_) {}
      }
    });

    /* ---- the simulation speaks, the view answers ---- */
    const spark = (x, y, n, c, v = 90, r = 2.4, l = 0.6) => {
      for (let i = 0; i < n && fx.length < 360; i++) {
        const a = rnd(0, TAU),
          q = v * rnd(0.3, 1);
        fx.push({
          x,
          y,
          vx: cos(a) * q,
          vy: sin(a) * q,
          r: r * rnd(0.6, 1.2),
          c,
          l: l * rnd(0.6, 1.1),
          L: l,
        });
      }
    };
    const wave = (x, y, r, v, c, l = 0.6, k = 3) =>
      fx.push({ x, y, R: r, v, c, l, L: l, k });
    const plus = (m) => "+" + (m < 0.095 ? m.toFixed(2) : m.toFixed(1));
    const buzz = (p) => {
      try {
        navigator.vibrate && navigator.vibrate(p);
      } catch (_) {}
    };
    const BUZZ = {
      hit: 45,
      burn: 30,
      cast: 14,
      paid: 18,
      ready: 20,
      climb: 30,
      infall: [20, 40, 60],
      flash: [80, 40, 160],
      starmerge: 50,
      merge: 40,
    };
    function hear(e) {
      const p = w.p,
        x = e.x ?? p.x,
        y = e.y ?? p.y;
      say(e);
      if (BUZZ[e.type] && S.on) buzz(BUZZ[e.type]);
      switch (e.type) {
        case "eat":
          eaten++;
          S.eat(e.combo);
          if (e.kind === "rocks") {
            if (e.m >= 0.05) pop(x, y, plus(e.m), MINT);
            spark(x, y, 5, "#c5d8d3", 70);
          } else if (e.kind === "gold") spark(x, y, 4, "#ffc53d", 60);
          else if (e.kind === "gas") spark(x, y, 4, "#ff94b4", 50);
          if ([25, 50, 100, 200].includes(e.combo))
            pop(p.x, p.y - p.r * 1.6, `${e.combo} in a row`, BUTTER, true);
          break;
        case "bite":
          pop(x, y, "mined " + plus(e.m), MINT);
          S.run([0, 7], 0.09, 0.05);
          spark(x, y, 6, "#c5d8d3", 60);
          break;
        case "hit":
          hurtT = 1;
          shake = 1;
          pop(x, y, "−" + e.m.toFixed(1), CORAL, true);
          S.boom(0.32, 150, 45, 0.35);
          spark(x, y, 16, CORAL, 180);
          break;
        case "burn":
          hurtT = 0.7;
          shake = 0.6;
          pop(x, y, "too hot!", CORAL, true);
          S.boom(0.2, 220, 90, 0.25);
          break;
        case "shield":
          toast("Your magnetic field took the hit");
          wave(p.x, p.y, p.r, 240, "#9fe8ff", 0.5, 4);
          S.run([12, 7], 0.1, 0.05);
          break;
        case "found":
          slip(e.note);
          pendNotes++;
          ui.em.textContent = pendNotes;
          ui.em.hidden = false;
          break;
        case "offer":
        case "through":
        case "over":
          choose({ ...w.choice });
          if (e.type === "offer") S.run([0, 4, 7, 11, 14], 0.1, 0.08);
          keep();
          break;
        case "stage":
          S.mood(e.stage);
          wave(p.x, p.y, p.r, 420, "#fff", 0.9, 5);
          if (e.stage === "giant") {
            toast("You are a gas giant. You can hold three moons now.", 3200);
            S.run([0, 5, 9, 12], 0.13, 0.1);
          }
          if (e.stage === "star") {
            flash = 0.6;
            toast("Ignition! You shine by your own light.", 3200);
            S.run([0, 7, 12, 16, 19, 24], 0.14, 0.09);
          }
          if (e.stage === "hole") toast("You are a black hole.", 2600);
          break;
        case "ready":
          S.run([12, 16, 19], 0.12, 0.1);
          toast(
            e.a === "ignite"
              ? "Heavy enough to become a star"
              : "Heavy enough for a supernova",
            2600,
          );
          break;
        case "cast":
          S.boom(0.22, 300, 60, 0.5);
          wave(p.x, p.y, p.r, 260, "#fff", 0.35, 3);
          break;
        case "paid": {
          const k = round((e.back / e.lent - 1) * 100);
          pop(
            x,
            y,
            `${k >= 0 ? "+" : ""}${k}% back`,
            k >= 0 ? MINT : BUTTER,
            true,
          );
          wave(x, y, 8, 420, LIGHT, 0.6, 5);
          spark(x, y, 14, LIGHT, 190, 3, 0.8);
          S.run([0, 4, 7, 12, 16].slice(0, k > 40 ? 5 : 3), 0.12, 0.06);
          break;
        }
        case "merge":
          wave(x, y, 20, 520, "#fff", 1.1, 3);
          wave(x, y, 6, 420, "#fff", 1.2, 3);
          S.boom(0.35, 60, 210, 0.7);
          toast("Two black holes became one");
          break;
        case "boom":
          wave(x, y, e.r * 0.5, 230, "#ffd3df", 0.3, 4);
          spark(x, y, 5, "#ff94b4", 150, 3, 0.45);
          S.boom(0.13, 170 + e.n * 9, 60, 0.2);
          break;
        case "chain":
          pop(p.x, p.y - p.r * 1.8, `chain of ${e.n}`, "#ffb3c7", true);
          S.run(
            [0, 4, 7, 12, 16, 19].slice(0, cl(floor(e.n / 2), 2, 6)),
            0.11,
            0.05,
          );
          break;
        case "sling":
          pop(
            x,
            y,
            e.gain > 4 ? `slingshot +${round(e.gain)}` : "slingshot",
            BUTTER,
            true,
          );
          S.run([0, 2, 4, 7, 9, 12], 0.1, 0.035);
          break;
        case "park":
          toast("You are in orbit. Enjoy the view.");
          S.run([0, 7, 12], 0.1, 0.14);
          break;
        case "friend":
          toast(
            e.star
              ? `${e.name} is in orbit around you now`
              : `${e.name} became your moon`,
          );
          S.run([4, 7, 12], 0.12, 0.09);
          spark(x, y, 8, MINT, 90);
          break;
        case "trade":
          pop(x, y, "an idea, copied", MINT, true);
          S.run([7, 12], 0.1, 0.08);
          break;
        case "comet":
          toast("You caught a comet");
          S.run([12, 16, 19], 0.1, 0.06);
          break;
        case "beat":
          beats.push({ i: e.i, l: 0.6 });
          S.beat(e.i, e.life);
          break;
        case "shred":
          spark(x, y, 10, "#c5d8d3", 120);
          S.boom(0.08, 240, 110, 0.15);
          break;
        case "sizzle":
          spark(x, y, 9, BUTTER, 120);
          break;
        case "gulp":
          toast(`${e.name} fell in. You will give it back as light.`);
          break;
        case "stream": {
          const a = atan2(p.y - y, p.x - x) + rnd(-0.5, 0.5);
          fx.push({
            x,
            y,
            vx: cos(a) * 320,
            vy: sin(a) * 320,
            r: rnd(3, 6),
            c: rnd(0, 1) < 0.5 ? BUTTER : "#ffb070",
            l: 0.7,
            L: 0.7,
            pull: 1,
          });
          break;
        }
        case "stareaten":
          pop(p.x, p.y - p.r * 1.7, `star ${e.n} swallowed`, BUTTER, true);
          S.boom(0.3, 90, 30, 0.9);
          wave(p.x, p.y, p.r, 460, BUTTER, 0.8, 5);
          break;
        case "starmerge":
          flash = 0.45;
          toast("You merged with another star");
          S.boom(0.3, 90, 40, 0.8);
          break;
        case "low":
          toast("Your fuel runs low. Find gas.");
          S.run([7, 4], 0.12, 0.16);
          break;
        case "thin":
          toast("Almost nothing left. Dust still finds you.");
          break;
        case "collapse":
          S.boom(0.4, 190, 28, 1.6);
          toast("Iron. No energy left to hold you up…", 2200);
          break;
        case "flash":
          flash = 1;
          shake = 1.4;
          spark(x, y, 70, BUTTER, 520, 4, 1.5);
          spark(x, y, 40, "#fff", 360, 3, 1.2);
          wave(x, y, 20, 720, "#fff", 2, 8);
          S.boom(0.5, 120, 24, 2.2);
          S.run([0, 7, 12, 19, 24], 0.13, 0.12);
          break;
        case "infall":
          S.mood("infall");
          S.boom(0.3, 200, 40, 1);
          break;
        case "climb":
          S.mood(p.stage);
          S.bend(1);
          toast(
            `You climbed out. Outside, ${num(e.years * 9)} years went by.`,
            3400,
          );
          S.run([0, 7, 12, 16], 0.12, 0.06);
          wave(p.x, p.y, p.r, 420, "#fff", 0.7, 4);
          break;
        case "dim":
          S.mood(p.stage);
          S.bend(1);
          toast(e.dim.name, 2600);
          break;
        case "heart":
          toast("A galaxy turns around you", 3600);
          S.run([0, 7, 12, 16, 19, 24], 0.13, 0.14);
          break;
        case "fade":
          S.run(
            e.kind === "light" ? [24, 19, 16, 12, 7, 4, 0] : [12, 9, 7, 4, 0],
            0.11,
            0.3,
          );
          break;
        case "lap":
          toast(`Lap ${e.lap}. ${e.perk.name}.`, 2600);
          break;
      }
    }

    /* ---- paint ---- */
    const seenAt = (o, m) => {
      const [x, y] = toScreen(o.x, o.y);
      return x > -m && x < W + m && y > -m && y < H + m;
    };
    const sky = () => SKY[w.dim.id] || SKY.home;
    function world3() {
      g.setTransform(
        D * z,
        0,
        0,
        D * z,
        D * (W / 2 - cam.x * z),
        D * (CY - cam.y * z),
      );
    }
    function flat() {
      g.setTransform(D, 0, 0, D, 0, 0);
    }
    let skyKey = "",
      skyFill = null;
    function backdrop() {
      const c = sky(),
        k = w.dim.id + W + H;
      if (k !== skyKey) {
        skyKey = k;
        skyFill = g.createLinearGradient(0, 0, 0, H);
        skyFill.addColorStop(0, c.a);
        skyFill.addColorStop(1, c.b);
      }
      flat();
      g.fillStyle = skyFill;
      g.fillRect(0, 0, W, H);
      g.fillStyle = c.far;
      g.globalAlpha = 0.32;
      for (const [a, b, r, s, q] of neb) {
        const R = r * max(W, H),
          x =
            ((((a * 1.6 * W - cam.x * 0.03) % (W * 1.7)) + W * 1.7) %
              (W * 1.7)) -
            W * 0.35,
          y =
            ((((b * 1.6 * H - cam.y * 0.03) % (H * 1.7)) + H * 1.7) %
              (H * 1.7)) -
            H * 0.35;
        g.beginPath();
        g.ellipse(x, y, R, R * 0.34 * s, q, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      const lens = [];
      for (const o of w.holes)
        if (seenAt(o, 60)) {
          const [x, y] = toScreen(o.x, o.y);
          lens.push([x, y, (o.r * 2.3 * z) ** 2]);
        }
      if (w.p.stage === "hole") {
        const [x, y] = toScreen(w.p.x, w.p.y);
        lens.push([x, y, (w.p.r * 2 * z) ** 2]);
      }
      g.fillStyle = "#fff";
      for (const [a, b, r, par] of far) {
        let x = (((a * W - cam.x * par * z) % W) + W) % W,
          y = (((b * H - cam.y * par * z) % H) + H) % H;
        for (const [X, Y, E] of lens) {
          const dx = x - X,
            dy = y - Y,
            d = hypot(dx, dy) || 1,
            k = (d + sqrt(d * d + 4 * E)) / (2 * d);
          x = X + dx * k;
          y = Y + dy * k;
        }
        g.globalAlpha = 0.3 + r * 0.28;
        g.fillRect(x, y, r, r);
      }
      g.globalAlpha = 1;
    }
    function rivers() {
      const c = sky(),
        S0 = z > 0.85 ? 46 : z > 0.42 ? 92 : 184,
        [x0, y0] = toWorld(0, 0),
        [x1, y1] = toWorld(W, H);
      g.strokeStyle = c.line;
      g.lineCap = "round";
      g.lineWidth = (wide ? 2.6 : 2) / z;
      for (let i = floor(x0 / S0); i <= x1 / S0; i++)
        for (let j = floor(y0 / S0); j <= y1 / S0; j++) {
          const u = abs(sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1,
            x = (i + u) * S0,
            y = (j + ((u * 7.3) % 1)) * S0,
            q = abs(sim.psi(x, y));
          if (q > 0.3) continue;
          const [a, b] = sim.drift(x, y),
            l = hypot(a, b) || 1,
            t = (T * 0.22 + u * 5) % 1,
            k = (t - 0.5) * S0 * 0.9,
            L = (wide ? 11 : 7) / z;
          g.globalAlpha = (wide ? 0.95 : 0.6) * (1 - q / 0.3) * sin(t * PI);
          g.beginPath();
          g.moveTo(x + (a / l) * (k - L), y + (b / l) * (k - L));
          g.lineTo(x + (a / l) * (k + L), y + (b / l) * (k + L));
          g.stroke();
        }
      g.globalAlpha = 1;
    }
    function speech(o, r) {
      if (!(o.sayT > 0) || !seenAt(o, 20)) return;
      const [x, y] = toScreen(o.x, o.y);
      flat();
      g.font = '500 14px Fredoka,"Trebuchet MS",sans-serif';
      const words = o.say.split(" "),
        L = [""];
      for (const q of words) {
        const t = L[L.length - 1] + (L[L.length - 1] ? " " : "") + q;
        if (g.measureText(t).width > 150 && L[L.length - 1]) L.push(q);
        else L[L.length - 1] = t;
      }
      const bw = max(...L.map((t) => g.measureText(t).width)) + 20,
        bh = L.length * 18 + 11,
        bx = cl(x - bw / 2, 8, W - bw - 8),
        by = max(96, y - r * z - bh - 10);
      g.globalAlpha = min(1, o.sayT * 3);
      g.fillStyle = "#fbfffe";
      g.beginPath();
      g.roundRect(bx, by, bw, bh, 11);
      g.fill();
      if (by < y - r * z - bh) {
        g.beginPath();
        g.moveTo(x - 6, by + bh - 1);
        g.lineTo(x + 6, by + bh - 1);
        g.lineTo(x, by + bh + 7);
        g.fill();
      }
      g.fillStyle = INK;
      g.textAlign = "left";
      g.textBaseline = "alphabetic";
      L.forEach((t, i) => g.fillText(t, bx + 10, by + 20 + i * 18));
      g.globalAlpha = 1;
      world3();
    }
    const blink = (k) => (T * 0.9 + k * 1.7) % 4.2 < 0.13;
    const lightDir = (x, y) => {
      let b = null;
      for (const s of w.stars) {
        const d = hypot(s.x - x, s.y - y);
        if (!b || d < b.d) b = { d, x: (s.x - x) / d, y: (s.y - y) / d };
      }
      if (w.p.stage === "star") {
        const d = hypot(w.p.x - x, w.p.y - y);
        if (d > 1 && (!b || d < b.d))
          b = { d, x: (w.p.x - x) / d, y: (w.p.y - y) / d };
      }
      return b && b.d < 1500 ? [b.x, b.y] : [-0.7, -0.7];
    };
    function small(o, r, m) {
      const [a, b] = FUR[o.hue],
        [lx, ly] = lightDir(o.x, o.y);
      K.globe(o.x, o.y, r, {
        sea: a,
        land: o.life > 0.35 ? "#58c276" : b,
        blobs: o.blobs,
        spin: o.spin,
        lx,
        ly,
      });
      if (r * z > 7)
        K.face(o.x, o.y, r, m, lx * 0.3, ly * 0.2, INK, blink(o.hue));
    }
    function paint() {
      const p = w.p,
        rock = p.stage !== "hole",
        c = sky();
      backdrop();
      if (shake > 0 && !calmMotion) {
        cam.x += (rnd(-1, 1) * shake * 3) / z;
        cam.y += (rnd(-1, 1) * shake * 3) / z;
      }
      world3();
      rivers();
      // warm rings
      for (const o of w.stars) {
        if (rock && p.stage !== "star" && seenAt(o, o.hz * 1.3 * z)) {
          const a = o.hz * 0.762,
            b = o.hz * 1.208;
          g.strokeStyle = MINT;
          g.globalAlpha = 0.13;
          g.lineWidth = b - a;
          g.beginPath();
          g.arc(o.x, o.y, (a + b) / 2, 0, TAU);
          g.stroke();
          g.globalAlpha = 0.55;
          g.lineWidth = 1.6 / z;
          g.setLineDash([7 / z, 9 / z]);
          g.beginPath();
          g.arc(o.x, o.y, o.hz, T * 0.05, TAU + T * 0.05);
          g.stroke();
          g.setLineDash([]);
          g.globalAlpha = 1;
        }
      }
      // gas
      for (const o of w.gas) {
        if (!seenAt(o, 40)) continue;
        const q = o.fuse >= 0,
          k = 1 + 0.08 * sin(T * 1.8 + o.ph);
        K.halo(o.x, o.y, o.r * 2.1 * k, q ? "#fff0d0" : "#ff7fa6", 0.6);
        K.disc(o.x, o.y, o.r * 0.8 * k, q ? "#fff0d0" : "#ff94b4b8");
        K.disc(
          o.x - o.r * 0.2,
          o.y - o.r * 0.22,
          o.r * 0.38 * k,
          q ? "#fff" : "#ffd3dfd9",
        );
      }
      // dust in one path, light and gold as sparks
      g.fillStyle = c.dust;
      g.globalAlpha = 0.88;
      g.beginPath();
      for (const o of w.motes)
        if (!o.k) {
          const r = 1.25 + 0.9 * o.q + (z < 0.7 ? 0.7 : 0);
          g.moveTo(o.x + r, o.y);
          g.arc(o.x, o.y, r, 0, TAU);
        }
      g.fill();
      g.globalAlpha = 1;
      for (const o of w.motes)
        if (o.k) {
          if (!seenAt(o, 12)) continue;
          const r =
            ((o.k === 2 ? 4.6 : 3.8) * (1 + 0.25 * sin(T * 7 + o.q * 9))) /
            max(z, 0.55);
          if (o.k === 1) K.halo(o.x, o.y, r * 2.6, LIGHT, 0.5);
          g.fillStyle = o.k === 2 ? "#ffc53d" : "#fffbe6";
          g.globalAlpha = o.k === 1 ? min(1, o.ttl * 0.8) : 1;
          g.beginPath();
          g.moveTo(o.x, o.y - r);
          g.quadraticCurveTo(o.x, o.y, o.x + r, o.y);
          g.quadraticCurveTo(o.x, o.y, o.x, o.y + r);
          g.quadraticCurveTo(o.x, o.y, o.x - r, o.y);
          g.quadraticCurveTo(o.x, o.y, o.x, o.y - r);
          g.fill();
          g.globalAlpha = 1;
        }
      // rocks: the rim says eat, careful or danger
      for (const o of w.rocks) {
        if (!seenAt(o, o.r * z + 90)) continue;
        if (o.comet) {
          const v = hypot(o.vx, o.vy) || 1;
          for (let i = 1; i < 7; i++)
            K.disc(
              o.x - (o.vx / v) * i * o.r * 0.75,
              o.y - (o.vy / v) * i * o.r * 0.75,
              o.r * (1 - i * 0.13),
              `rgba(214,240,255,${0.3 - i * 0.04})`,
            );
        }
        g.save();
        g.translate(o.x, o.y);
        g.rotate(o.a);
        const poly = (k) => {
          g.beginPath();
          o.pts.forEach((q, i) => {
            const a = (i / o.pts.length) * TAU;
            g.lineTo(cos(a) * o.r * q * k, sin(a) * o.r * q * k);
          });
          g.closePath();
        };
        poly(1);
        g.fillStyle = o.comet ? "#dff3ff" : "#a9c0b9";
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = o.comet ? "#a9cfe6" : "#7e9b95";
        g.beginPath();
        g.arc(o.r * 0.55, o.r * 0.5, o.r * 1.02, 0, TAU);
        g.fill();
        g.restore();
        if (rock) {
          const v = hypot(o.vx - p.vx, o.vy - p.vy),
            e = o.r < p.r * 0.86;
          poly(1);
          g.strokeStyle = e ? MINT : v < sim.cfg.SAFE ? BUTTER : CORAL;
          g.lineWidth = (e ? 1.7 : 2.8) / max(z, 0.5);
          g.lineJoin = "round";
          g.stroke();
        }
        g.restore();
      }
      // stars
      for (const o of w.stars) {
        if (!seenAt(o, o.r * 3.4 * z)) continue;
        const col = ramp(STARC, o.M + 8);
        K.star(o.x, o.y, o.r, col, T + o.M, calmMotion);
        const d = hypot(p.x - o.x, p.y - o.y) || 1;
        K.face(
          o.x,
          o.y,
          o.r * 0.8,
          p.stage === "hole" && d < p.r * 5 + 200
            ? "scared"
            : d < o.hz * 1.4
              ? "bliss"
              : "happy",
          ((p.x - o.x) / d) * 0.5,
          ((p.y - o.y) / d) * 0.5,
          "#7a3b16",
          blink(o.M),
        );
      }
      for (const o of w.holes)
        if (seenAt(o, o.r * 5 * z)) {
          K.hole(o.x, o.y, o.r, T * (o.wild ? 1 : 1.7), o.wild);
          if (o.wild)
            K.face(
              o.x,
              o.y,
              o.r * 0.9,
              "happy",
              cos(T * 0.4) * 0.3,
              0,
              "#fff",
              blink(3),
            );
          else {
            g.strokeStyle = BUTTER;
            g.lineWidth = 2.4 / z;
            g.beginPath();
            g.arc(
              o.x,
              o.y,
              o.r * 2.5 + 6 / z,
              -PI / 2,
              -PI / 2 + (TAU * o.left) / sim.cfg.TERM,
            );
            g.stroke();
          }
        }
      for (const o of w.worlds)
        if (seenAt(o, o.r * z + 20)) {
          const f =
            w.holes.some((h) => hypot(h.x - o.x, h.y - o.y) < h.r * 4 + 150) ||
            (p.stage === "hole" && hypot(p.x - o.x, p.y - o.y) < p.r * 4 + 150);
          small(
            o,
            o.r,
            f
              ? "scared"
              : o.sayT > 0
                ? "yum"
                : o.life < 0.1
                  ? "sleep"
                  : "happy",
          );
        }
      // moons behind, you, moons in front
      const front = (q) => sin(q.ang) > 0;
      p.moons.forEach((q, i) => {
        if (q.D) {
          g.strokeStyle = "#fff";
          g.globalAlpha = 0.13;
          g.lineWidth = 1.3 / z;
          g.beginPath();
          g.arc(p.x, p.y, q.D, 0, TAU);
          g.stroke();
          g.globalAlpha = 1;
        }
      });
      const moon = (q) => {
        if (q.x === undefined) return;
        const r =
            Cosmos.sizeOf(q.m, "planet") * (p.stage === "star" ? 0.86 : 0.62),
          b = beats.find((b) => p.moons[b.i] === q);
        if (b) {
          g.strokeStyle = LIGHT;
          g.globalAlpha = b.l;
          g.lineWidth = 2 / z;
          g.beginPath();
          g.arc(q.x, q.y, r * (1.3 + (1 - b.l) * 1.8), 0, TAU);
          g.stroke();
          g.globalAlpha = 1;
        }
        small(q, r, q.hurt > 0 ? "hurt" : q.life > 0.4 ? "bliss" : "happy");
      };
      for (const q of p.moons) if (!front(q)) moon(q);
      you(p);
      for (const q of p.moons) if (front(q)) moon(q);
      // sparks and waves
      for (const o of fx) {
        g.globalAlpha = cl(o.l / o.L, 0, 1);
        if (o.R !== undefined) {
          g.strokeStyle = o.c;
          g.lineWidth = o.k / z;
          g.beginPath();
          g.arc(o.x, o.y, o.R, 0, TAU);
          g.stroke();
        } else {
          g.fillStyle = o.c;
          g.beginPath();
          g.arc(
            o.x,
            o.y,
            (o.r * (0.4 + (0.6 * o.l) / o.L)) / max(z, 0.6),
            0,
            TAU,
          );
          g.fill();
        }
      }
      g.globalAlpha = 1;
      for (const o of w.worlds) speech(o, o.r);
      if (w.mode === "play" && !w.nova && !w.fade) {
        route(p);
        if (aim) aiming(p);
      }
      flat();
      for (const o of pops) {
        const [x, y] = toScreen(o.x, o.y);
        g.globalAlpha = min(1, o.l * 2);
        g.font = `600 ${o.big ? 19 : 15}px Fredoka,"Trebuchet MS",sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const X = cl(x, 60, W - 60),
          Y = cl(y - (1.4 - o.l) * 26, 110, H - 110);
        g.lineWidth = 4;
        g.lineJoin = "round";
        g.strokeStyle = "#04222acc";
        g.strokeText(o.t, X, Y);
        g.fillStyle = o.c;
        g.fillText(o.t, X, Y);
      }
      g.globalAlpha = 1;
      if (w.mode === "play") {
        markers(p);
        if (wide) ledger();
      }
    }
    function you(p) {
      const [lx, ly] = lightDir(p.x, p.y),
        sp = hypot(p.vx, p.vy) || 1,
        tx = fly ? 0 : 0,
        look = aim ? [0, 0] : [p.vx / max(sp, 120), p.vy / max(sp, 120)],
        st = p.stage,
        flick = p.inv > 0 && p.inv < 1.5 && sin(T * 26) > 0.3 && hurtT > 0;
      if (flick) g.globalAlpha = 0.55;
      if (st === "hole") {
        K.hole(p.x, p.y, p.r, T, true);
        K.face(
          p.x,
          p.y,
          p.r * 0.92,
          w.fade ? "bliss" : mood,
          look[0],
          look[1],
          "#fff",
          blink(0),
        );
        if (p.disk > 0) {
          g.strokeStyle = CORAL;
          g.lineWidth = 3 / z;
          g.beginPath();
          g.arc(p.x, p.y, p.r * 2.35, -PI / 2, -PI / 2 + TAU * p.disk);
          g.stroke();
        }
      } else if (st === "star") {
        const c = ramp(STARC, p.m);
        K.star(p.x, p.y, p.r, c, T * (p.flying ? 2 : 1), calmMotion);
        g.strokeStyle = "#fbfffe";
        g.lineWidth = 2.4 / z;
        g.beginPath();
        g.arc(p.x, p.y, p.r * 1.07, 0, TAU);
        g.stroke();
        K.face(
          p.x,
          p.y,
          p.r * 0.86,
          w.nova ? "scared" : w.fade ? "sleep" : p.fuel < 0.2 ? "hot" : mood,
          look[0],
          look[1],
          "#6b3010",
          blink(0),
        );
      } else {
        const big = st === "giant",
          col = ramp(HEAT, p.T);
        if (big || p.life > 0.25)
          K.halo(p.x, p.y, p.r * 1.75, big ? "#ffd9a8" : "#9fe8d0", 0.34);
        if (big) K.ring(p.x, p.y, p.r, BUTTER, false);
        K.globe(p.x, p.y, p.r, {
          sea: col,
          cells: { c: p.cells, nx: Cosmos.NX, ny: Cosmos.NY },
          city: p.life > 0.45,
          spin: p.spin,
          bands: big,
          lx,
          ly,
          outline: 2.6 / z,
        });
        if (big) K.ring(p.x, p.y, p.r, BUTTER, true);
        K.face(p.x, p.y, p.r, mood, look[0], look[1], INK, blink(0));
        if (p.shield > 0) {
          g.strokeStyle = "#9fe8ff";
          g.globalAlpha = 0.6;
          g.lineWidth = 2 / z;
          for (let i = 0; i < p.shield; i++) {
            g.beginPath();
            g.arc(p.x, p.y, p.r * 1.32 + (i * 5) / z, T + i, T + i + PI * 1.5);
            g.stroke();
          }
          g.globalAlpha = 1;
        }
      }
      g.globalAlpha = 1;
    }
    function route(p) {
      const n = round(34 * w.mods.path * (wide ? 1.6 : 1)),
        q = sim.path(n, 0.075),
        v = hypot(p.vx, p.vy);
      if (v < 45 && !aim) return;
      g.fillStyle = "#fff";
      for (let i = 2; i < q.length; i += 4) {
        g.globalAlpha = 0.6 * (1 - i / q.length);
        g.beginPath();
        g.arc(q[i], q[i + 1], 2.1 / z, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    function aiming(p) {
      const v = pull(aim),
        L = hypot(...v);
      if (L < 8) return;
      const k = sim.plan(...v),
        bx = p.x + v[0] * 0.62,
        by = p.y + v[1] * 0.62;
      g.strokeStyle = "#fff";
      g.globalAlpha = 0.8;
      g.lineWidth = 3 / z;
      g.lineCap = "round";
      const nx = (-v[1] / L) * p.r * 0.9,
        ny = (v[0] / L) * p.r * 0.9;
      g.beginPath();
      g.moveTo(p.x + nx, p.y + ny);
      g.lineTo(bx, by);
      g.lineTo(p.x - nx, p.y - ny);
      g.stroke();
      g.globalAlpha = 1;
      K.disc(bx, by, 7 / z, "#04161b");
      if (!k) return;
      const gain = round(((k.M + k.catch) / k.cost - 1) * 100),
        c = !k.ok ? CORAL : gain >= 30 ? MINT : BUTTER;
      g.strokeStyle = c;
      g.lineWidth = 2.4 / z;
      g.setLineDash([8 / z, 8 / z]);
      g.beginPath();
      g.moveTo(k.x0, k.y0);
      g.lineTo(k.x, k.y);
      g.stroke();
      g.beginPath();
      g.arc(k.x, k.y, k.reach, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = c;
      g.globalAlpha = 0.1;
      g.fill();
      g.globalAlpha = 1;
      K.disc(k.x, k.y, 4 + 3.2 * cbrt(k.M), "#04161b");
      flat();
      const [X0, Y0] = toScreen(k.x, k.y),
        t1 = k.ok
          ? `lend ${k.cost.toFixed(1)}`
          : k.full
            ? "all holes are running"
            : "too light",
        t2 = k.ok ? `about ${gain >= 0 ? "+" : ""}${gain}%` : "";
      g.font = '600 16px Fredoka,"Trebuchet MS",sans-serif';
      const tw = max(g.measureText(t1).width, g.measureText(t2).width) + 22,
        X = cl(X0, tw / 2 + 8, W - tw / 2 - 8),
        Y = cl(Y0 - k.reach * z * 0.35 - 30, 120, H - 150);
      g.fillStyle = "#04222ad9";
      g.beginPath();
      g.roundRect(X - tw / 2, Y - 14, tw, t2 ? 45 : 28, 12);
      g.fill();
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#fff";
      g.fillText(t1, X, Y + 1);
      g.fillStyle = c;
      if (t2) g.fillText(t2, X, Y + 20);
      world3();
    }
    function markers(p) {
      const L = [];
      const cold = p.stage === "planet" || p.stage === "giant";
      w.stars
        .map((o) => ({ o, d: hypot(o.x - p.x, o.y - p.y) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2)
        .forEach(({ o, d }) =>
          L.push([o, ramp(STARC, o.M + 8), cold && p.T < sim.cfg.T0, o.r]),
        );
      w.holes
        .filter((o) => o.wild)
        .slice(0, 1)
        .forEach((o) => L.push([o, "#04161b", false, o.r]));
      w.rocks
        .filter((o) => o.comet)
        .slice(0, 2)
        .forEach((o) => L.push([o, "#d6f0ff", false, o.r]));
      for (const [o, c, glow, r] of L) {
        const [x, y] = toScreen(o.x, o.y),
          m = r * z * 0.6;
        if (x > -m && x < W + m && y > -m && y < H + m) continue;
        const a = atan2(y - CY, x - W / 2),
          mx = W / 2 - 24,
          my = y < CY ? CY - 112 : H - CY - 124,
          k = min(mx / abs(cos(a) || 1e-6), my / abs(sin(a) || 1e-6)),
          X = W / 2 + cos(a) * k,
          Y = CY + sin(a) * k;
        if (glow) {
          g.strokeStyle = MINT;
          g.lineWidth = 3;
          g.globalAlpha = 0.5 + 0.4 * sin(T * 4);
          g.beginPath();
          g.arc(X, Y, 15, 0, TAU);
          g.stroke();
          g.globalAlpha = 1;
        }
        K.disc(X, Y, 9, c);
        if (c === "#04161b") {
          g.strokeStyle = "#ffe0a0";
          g.lineWidth = 2;
          g.beginPath();
          g.arc(X, Y, 9, 0, TAU);
          g.stroke();
        }
        g.fillStyle = c === "#04161b" ? "#ffe0a0" : c;
        g.save();
        g.translate(X, Y);
        g.rotate(a);
        g.beginPath();
        g.moveTo(19, 0);
        g.lineTo(12, -6);
        g.lineTo(12, 6);
        g.fill();
        g.restore();
      }
    }
    // the big picture: what flowed in, what flowed out, what you kept
    const NAME = {
        dust: "dust",
        rocks: "rocks",
        gas: "gas",
        light: "light",
        gold: "gold",
        stars: "stars",
        burnt: "flight",
        lent: "lent",
        hits: "lost",
        shone: "shone",
      },
      TINT = {
        dust: "#f6e6c4",
        rocks: "#a9c0b9",
        gas: "#ff94b4",
        light: "#fff3c4",
        gold: "#ffc53d",
        stars: "#ffb45e",
        burnt: "#8fd3e6",
        lent: "#ccb6f3",
        hits: CORAL,
        shone: "#ffe08a",
      };
    function ledger() {
      const f = w.flow,
        A = Object.entries(f.in).filter((q) => q[1] > 0.02),
        B = Object.entries(f.out).filter((q) => q[1] > 0.02),
        ti = A.reduce((s, q) => s + q[1], 0) + 3,
        bw = min(W - 28, 520),
        bh = 128,
        x = (W - bw) / 2,
        y = H - bh - 92,
        h = bh - 30,
        c1 = x + 92,
        c2 = x + bw - 92,
        m1 = x + bw / 2 - 16,
        m2 = x + bw / 2 + 16;
      g.fillStyle = "#04222ad9";
      g.beginPath();
      g.roundRect(x, y, bw, bh, 18);
      g.fill();
      g.font = '500 13px Fredoka,"Trebuchet MS",sans-serif';
      g.textBaseline = "middle";
      const band = (xa, ya, ha, xb, yb, hb, c) => {
        const q = (xb - xa) / 2;
        g.fillStyle = c;
        g.globalAlpha = 0.85;
        g.beginPath();
        g.moveTo(xa, ya);
        g.bezierCurveTo(xa + q, ya, xb - q, yb, xb, yb);
        g.lineTo(xb, yb + hb);
        g.bezierCurveTo(xb - q, yb + hb, xa + q, ya + ha, xa, ya + ha);
        g.fill();
        g.globalAlpha = 1;
      };
      const side = (E, left) => {
        E = E.sort((a, b) => b[1] - a[1]).slice(0, 5);
        const gap = 16,
          need = E.length * gap;
        let ya = y + 16 + (h - need) / 2,
          yb = y + 14;
        for (const [k, v] of E) {
          const t = max(1.5, (v / ti) * (h * 0.86)),
            mid = ya + gap / 2,
            ta = min(t, 13);
          if (left) band(c1, mid - ta / 2, ta, m1, yb, t, TINT[k]);
          else band(m2, yb, t, c2, mid - ta / 2, ta, TINT[k]);
          g.fillStyle = "#fff";
          g.textAlign = left ? "right" : "left";
          g.fillText(
            `${NAME[k]} ${v < 10 ? v.toFixed(1) : round(v)}`,
            left ? c1 - 7 : c2 + 7,
            mid,
          );
          ya += gap;
          yb += t;
        }
      };
      side(
        [["start", 3], ...A].filter((q) => q[0] !== "start"),
        true,
      );
      side(B, false);
      g.fillStyle = "#fbfffe";
      g.beginPath();
      g.roundRect(m1, y + 12, m2 - m1, h * 0.88, 7);
      g.fill();
      g.fillStyle = "#fff";
      g.textAlign = "center";
      g.fillText(
        `you kept ${w.p.m < 10 ? w.p.m.toFixed(1) : round(w.p.m)}`,
        x + bw / 2,
        y + bh - 13,
      );
    }
    // inside a black hole there is one direction left
    function tunnel() {
      const f = w.infall,
        p = w.p;
      if (!f) return;
      const k = 1 - cl(f.slow, 0, 1),
        top = H * 0.2,
        bot = H * 0.8,
        Y = (u) => mix(bot, top, cl((u - 0.22) / 3.08, 0, 1)),
        x = W / 2;
      flat();
      g.fillStyle = `rgb(${round(mix(9, 58, k))},${round(mix(58, 10, k))},${round(mix(66, 20, k))})`;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "#fff";
      for (let i = 0; i < 70; i++) {
        const [a, b, r] = far[i],
          q = 2 * (a - 0.5),
          X = x + q * W * 0.5 * mix(1, 0.12, k),
          y = ((b * H + T * (40 + 90 * r) * (1 + k)) % (H + 80)) - 40,
          L = 8 + 70 * k * r;
        g.globalAlpha = 0.16 + 0.2 * r * (1 - k * 0.5);
        g.lineWidth = r;
        g.beginPath();
        g.moveTo(X, y);
        g.lineTo(X, y + L);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.lineCap = "round";
      g.strokeStyle = "#ffffff55";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x, top - 20);
      g.lineTo(x, bot);
      g.stroke();
      const mark = (u, c, t, dash) => {
        g.strokeStyle = c;
        g.lineWidth = 3;
        if (dash) g.setLineDash([8, 8]);
        g.beginPath();
        g.moveTo(x - W * 0.3, Y(u));
        g.lineTo(x + W * 0.3, Y(u));
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = c;
        g.font = '600 16px Fredoka,"Trebuchet MS",sans-serif';
        g.textAlign = "center";
        g.textBaseline = "alphabetic";
        g.fillText(t, x + W * 0.2, Y(u) - 8);
      };
      mark(3.3, MINT, "way out");
      mark(1, CORAL, "horizon", true);
      K.halo(x, bot + 34, 60, BUTTER, 0.7);
      K.disc(x, bot + 34, 17, "#04161b");
      g.strokeStyle = "#fff3cf";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(x, bot + 34, 18, 0, TAU);
      g.stroke();
      g.fillStyle = "#fff";
      g.fillText("other side", x, bot + 76);
      const s = 1 + k * 1.5,
        r = 26;
      g.save();
      g.translate(x, Y(f.u));
      g.scale(1 / sqrt(s), s ** 0.8);
      if (f.push) {
        for (let i = 0; i < 3; i++)
          K.disc(rnd(-6, 6), r + rnd(6, 26), rnd(3, 7), i ? BUTTER : "#fff");
      }
      K.globe(0, 0, r, {
        sea: p.stage === "star" ? ramp(STARC, p.m) : ramp(HEAT, p.T),
        cells:
          p.stage === "star"
            ? null
            : { c: p.cells, nx: Cosmos.NX, ny: Cosmos.NY },
        spin: p.spin,
        bands: p.stage === "giant",
        outline: 2.6,
      });
      K.face(
        0,
        0,
        r,
        f.in ? "bliss" : f.push ? "focus" : "scared",
        0,
        f.push ? -0.6 : 0.6,
      );
      g.restore();
      g.textAlign = "center";
      g.font = '600 22px Fredoka,"Trebuchet MS",sans-serif';
      g.fillStyle = "#fff";
      g.fillText(`${f.t.toFixed(1)} s`, W * 0.2, H * 0.44);
      g.fillText(num(f.out * 9), W * 0.8, H * 0.44);
      g.font = '500 14px Fredoka,"Trebuchet MS",sans-serif';
      g.fillText("your clock", W * 0.2, H * 0.44 + 20);
      g.fillText("years outside", W * 0.8, H * 0.44 + 20);
    }

    /* ---- once per frame ---- */
    let hudT = 0;
    function hud() {
      const p = w.p,
        st = p.stage,
        m = p.m;
      ui.mass.textContent = (m < 10 ? m.toFixed(1) : round(m)) + "";
      const Tc = String(round(p.T - 273)).replace("-", "−"),
        alive = p.life > 0.02 ? ` · life ${round(p.life * 100)}%` : "";
      ui.sub.textContent =
        st === "star"
          ? `mass · ${num(mix(3000, 14000, cl((m - 30) / 90, 0, 1)))} K`
          : st === "hole"
            ? "mass"
            : `mass · ${Tc} °C${alive}`;
      ui.bar.hidden = st === "planet" || st === "giant";
      if (st === "star") {
        ui.fill.style.width = p.fuel * 100 + "%";
        ui.fill.style.background = p.fuel < 0.22 ? CORAL : BUTTER;
      }
      if (st === "hole") {
        ui.fill.style.width = p.disk * 100 + "%";
        ui.fill.style.background = CORAL;
      }
      ui.bulb.style.setProperty("--f", cl(p.ideas / p.need, 0, 1) * 100 + "%");
      const k = w.fade ? 0.98 : max(p.peak, 0.02);
      ui.arrow.style.width = k * 100 + "%";
      ui.dots.forEach((d, i) =>
        d.classList.toggle("on", k * 100 + 0.5 >= [2, 25, 50, 75, 98][i]),
      );
      const a = sim.action();
      ui.act.hidden = !a || w.mode !== "play";
      if (a)
        ui.act.textContent = {
          ignite: "Ignite",
          collapse: "Go supernova",
          letgo: "Let go",
        }[a];
      const q = sim.goal(),
        on = w.mode === "play" && !wide;
      ui.goal.textContent = on ? q.text : "";
      ui.gbar.style.setProperty("--g", cl(q.f, 0, 1) * 100 + "%");
      ui.gbar.hidden = !on || !q.text;
    }
    function feel(dt) {
      const p = w.p,
        near = w.holes.some(
          (o) => o.wild && hypot(o.x - p.x, o.y - p.y) < o.r * 6 + 110,
        );
      hurtT -= dt;
      fresh -= dt;
      mood =
        hurtT > 0
          ? "hurt"
          : aim
            ? "focus"
            : near && p.stage !== "hole"
              ? "scared"
              : fresh > 0
                ? "yum"
                : p.T > 430 && p.stage[0] !== "s" && p.stage !== "hole"
                  ? "hot"
                  : p.combo > 7
                    ? "yum"
                    : p.park && p.T > 250
                      ? "bliss"
                      : p.T < 205 &&
                          !p.flying &&
                          p.stage === "planet" &&
                          w.lapT > 20
                        ? "sleep"
                        : "happy";
    }
    let slowN = 0;
    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      const ms = now - (frame.t || now);
      frame.t = now;
      const dt = cl(ms / 1000, 0, 0.05);
      if (ms > 27 && ms < 200) slowN++;
      else slowN = max(0, slowN - 0.5);
      if (slowN > 70 && D > 1) {
        D = max(1, D - 0.5);
        cv.width = round(W * D);
        cv.height = round(H * D);
        skyKey = "";
        slowN = 0;
      } // keep phones smooth
      if (!frozen) {
        T += dt;
        const o = input();
        let e = sim.step(dt, o);
        for (const q of e) hear(q);
        const p = w.p;
        if (p.flying && o.fly && !calmMotion) {
          const f = o.fly,
            c =
              p.stage === "hole"
                ? ["#9fe8ff", "#fff"]
                : p.stage === "star"
                  ? [BUTTER, "#fff"]
                  : ["#ffe2b0", "#fff"];
          for (let i = 0; i < 2; i++) {
            const s = rnd(120, 260);
            fx.push({
              x: p.x - f.x * p.r + rnd(-4, 4),
              y: p.y - f.y * p.r + rnd(-4, 4),
              vx: p.vx * 0.3 - f.x * s + rnd(-34, 34),
              vy: p.vy * 0.3 - f.y * s + rnd(-34, 34),
              r: rnd(1.5, 3.6),
              c: c[i],
              l: 0.45,
              L: 0.45,
            });
          }
        }
        for (const q of fx) {
          q.l -= dt;
          if (q.R !== undefined) q.R += q.v * dt;
          else {
            if (q.pull) {
              const dx = p.x - q.x,
                dy = p.y - q.y,
                d = hypot(dx, dy) || 1;
              q.vx += ((dx - dy * 0.7) / d) * 900 * dt;
              q.vy += ((dy + dx * 0.7) / d) * 900 * dt;
            }
            q.x += q.vx * dt;
            q.y += q.vy * dt;
          }
        }
        fx = fx.filter((q) => q.l > 0);
        for (const q of pops) q.l -= dt;
        pops = pops.filter((q) => q.l > 0);
        for (const q of beats) q.l -= dt;
        beats = beats.filter((q) => q.l > 0);
        shake = max(0, shake - dt * 2.4);
        flash = max(0, flash - dt * 0.8);
        feel(dt);
        hints(dt);
        if (toastT > 0 && (toastT -= dt) <= 0) ui.toast.classList.remove("on");
        if (slipT > 0 && ((slipT -= dt) <= 0 || aim || w.mode !== "play")) {
          slipT = 0;
          ui.slip.classList.remove("on");
        } else if (
          slipT <= 0 &&
          slipQ.length &&
          w.mode === "play" &&
          !aim &&
          !w.nova
        ) {
          slipT -= dt;
          if (slipT < -3.5) nextSlip();
        }
        const Z = goalZ() * (wide ? 0.4 : w.nova ? 0.62 : w.fade ? 0.7 : 1);
        z += (Z - z) * (1 - exp(-dt * (wide ? 4 : 1.8)));
        w.view = hypot(W, H) / 2 / goalZ();
        const lead = aim || p.park ? 0 : 0.16,
          cx = p.x + cl(p.vx * lead, -42 / z, 42 / z),
          cy = p.y + cl(p.vy * lead, -42 / z, 42 / z),
          q = 1 - exp(-dt * 7);
        cam.x += (cx - cam.x) * q;
        cam.y += (cy - cam.y) * q;
        if (hypot(p.x - cam.x, p.y - cam.y) > 1600) {
          cam.x = p.x;
          cam.y = p.y;
        }
        if (w.mode === "infall" && w.infall)
          S.bend(cl(0.35 + 0.65 * w.infall.slow, 0.35, 1));
        else {
          let s = 1;
          for (const h of w.holes)
            if (h.wild) {
              const d = hypot(h.x - p.x, h.y - p.y);
              s = min(s, sqrt(max(0.2, 1 - (h.r * 1.6) / max(d, h.r * 1.7))));
            }
          S.bend(s);
        }
      }
      if (w.choice && w.mode === "choice" && ui.sheet.hidden)
        choose({ ...w.choice });
      else if (!ui.sheet.hidden && !closer && w.mode !== "choice") shut();
      if (w.mode === "infall") tunnel();
      else paint();
      if (flash > 0) {
        flat();
        g.globalCompositeOperation = "lighter";
        g.fillStyle = `rgba(255,238,200,${min(0.8, flash * (calmMotion ? 0.3 : 0.8))})`;
        g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = "source-over";
      }
      if ((hudT -= dt) <= 0) {
        hudT = 0.09;
        hud();
      }
    }
    raf = requestAnimationFrame(frame);
    const vis = () => {
      S.hush(document.hidden);
      if (document.hidden) keep();
    };
    document.addEventListener("visibilitychange", vis);
    return {
      sim,
      el: box,
      pause() {
        frozen = true;
      },
      resume() {
        frozen = false;
      },
      wide: setWide,
      destroy() {
        dead = true;
        cancelAnimationFrame(raf);
        ro.disconnect();
        S.stop();
        document.removeEventListener("visibilitychange", vis);
        area &&
          (area.removeEventListener("keydown", kd),
          area.removeEventListener("keyup", ku));
        box.remove();
      },
    };
  }
  return { mount, SKY, icon };
})();
