/** Something to turn. It changes one `--name: value;` in the CSS itself. */
export type Knob =
  | { name: string; label: string; unit: string; min: number; max: number }
  | { name: string; label: string };

export interface Trick {
  id: string;
  title: string;
  /** What to do with it, and why it works. */
  note: string;
  html: string;
  css: string;
  knobs: Knob[];
  /** Whose idea it is. Without this it was made here. The code always was. */
  by?: { name: string; url: string };
}

export const TRICKS: Trick[] = [
  {
    id: "gate",
    title: "Gate with lights",
    note: "Two elements. The door is two striped gradients that lean against each other, the lights are a dotted border.",
    html: `<div class="gate"><div class="door"></div></div>`,
    css: `.gate {
  --door: #9a3b30;
  --light: #ffbf57;
  --stripe: 20px;
  --twinkle: 2s;

  position: relative;
  box-sizing: border-box;
  width: 180px;
  height: 205px;
  padding: 24px 24px 0;
  border-radius: 90px 90px 0 0;
  background:
    repeating-conic-gradient(at 50% 100%, #b09a82 0 13deg, #6f5d4e 13deg 15deg)
      top / 100% 90px no-repeat,
    repeating-linear-gradient(#b09a82 0 23px, #6f5d4e 23px 25px);
}

.door {
  height: 100%;
  border-radius: inherit;
  background:
    linear-gradient(#2a1a14, #2a1a14) 50% / 2px 100% no-repeat,
    repeating-linear-gradient(
      45deg,
      var(--door) 0 var(--stripe),
      #f3ece0 0 calc(var(--stripe) * 2)
    ) left / 50% 100% no-repeat,
    repeating-linear-gradient(
      -45deg,
      var(--door) 0 var(--stripe),
      #f3ece0 0 calc(var(--stripe) * 2)
    ) right / 50% 100% no-repeat;
  box-shadow: inset 0 12px 18px #0008;
}

.gate::before,
.gate::after {
  content: "";
  position: absolute;
  inset: -12px -12px 0;
  border: 11px solid #24452c;
  border-bottom: 0;
  border-radius: 102px 102px 0 0;
}

.gate::after {
  inset: -9px -9px 0;
  border: 5px dotted var(--light);
  border-bottom: 0;
  filter: drop-shadow(0 0 5px var(--light));
  animation: twinkle var(--twinkle) ease-in-out infinite alternate;
}

@keyframes twinkle {
  from {
    opacity: 0.45;
  }
}

body {
  background: #3a3550;
}`,
    knobs: [
      { name: "door", label: "Door" },
      { name: "light", label: "Lights" },
      { name: "stripe", label: "Stripes", unit: "px", min: 8, max: 40 },
    ],
  },
  {
    id: "house",
    title: "A house from one element",
    note: "Touch a house. Roof and walls are a single conic gradient, and a clip path cuts the outline.",
    html: `<div class="street"><i></i><i></i><i></i><i></i></div>`,
    css: `.street {
  --roof: #e8836a;
  --grow: 60px;
  --w: 68px;

  display: flex;
  align-items: flex-end;
  height: 220px;
}

.street i {
  /* Three faces meet in the corner at the front of the roof. */
  --deep: calc(var(--w) / 2);
  width: var(--w);
  height: calc(var(--deep) + var(--tall, 50px));
  background: conic-gradient(
    at 50% var(--deep),
    var(--roof) 63.4deg,
    #cdb79b 0 180deg,
    #a08a72 0 296.6deg,
    var(--roof) 0
  );
  clip-path: polygon(
    50% 0,
    100% calc(var(--deep) / 2),
    100% calc(100% - var(--deep) / 2),
    50% 100%,
    0 calc(100% - var(--deep) / 2),
    0 calc(var(--deep) / 2)
  );
  transition: height 0.4s cubic-bezier(0.3, 1.8, 0.5, 1);
}

.street i:nth-child(2) {
  --tall: 95px;
}

.street i:nth-child(3) {
  --tall: 30px;
}

.street i:hover {
  height: calc(var(--deep) + var(--tall, 50px) + var(--grow));
}

body {
  background: #b9d3dd;
}`,
    knobs: [
      { name: "roof", label: "Roof" },
      { name: "w", label: "Width", unit: "px", min: 36, max: 76 },
      { name: "grow", label: "Growth", unit: "px", min: 0, max: 80 },
    ],
  },
  {
    id: "belt",
    title: "Conveyor belt",
    note: "The arrows are one small striped tile, repeated. Only its position moves, so it never ends.",
    html: `<div class="belt"><i></i><i></i><i></i></div>`,
    css: `.belt {
  --speed: 0.8s;
  --arrow: #f2b544;

  position: relative;
  overflow: hidden;
  width: 280px;
  height: 56px;
  border-block: 6px solid #59616e;
  background:
    linear-gradient(
      45deg,
      #2b3038 25%, var(--arrow) 0 30%, #2b3038 0 75%, var(--arrow) 0 80%, #2b3038 0
    ) 0 0 / 28px 28px repeat-x,
    linear-gradient(
      135deg,
      #2b3038 25%, var(--arrow) 0 30%, #2b3038 0 75%, var(--arrow) 0 80%, #2b3038 0
    ) 0 28px / 28px 28px repeat-x;
  animation: run var(--speed) linear infinite;
}

.belt i {
  position: absolute;
  top: 12px;
  left: -32px;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background: #7fd1c0;
  box-shadow: inset 0 0 0 4px #0003;
  /* 12 tiles in 12 beats: the crates stand still on the belt. */
  animation: ride calc(var(--speed) * 12) linear infinite;
}

.belt i:nth-child(2) {
  animation-delay: calc(var(--speed) * -4);
  background: #e8836a;
}

.belt i:nth-child(3) {
  animation-delay: calc(var(--speed) * -8);
  background: #b9a5ec;
}

@keyframes run {
  to {
    background-position: 28px 0, 28px 28px;
  }
}

@keyframes ride {
  to {
    translate: 336px;
  }
}

body {
  background: #d9dde3;
}`,
    knobs: [
      { name: "speed", label: "One beat", unit: "s", min: 0.2, max: 3 },
      { name: "arrow", label: "Arrows" },
    ],
  },
  {
    id: "jelly",
    title: "Jelly button",
    note: "Press it. A bright patch on top makes it wet, and a curve that overshoots makes it wobble.",
    html: `<button class="jelly">Press me</button>`,
    css: `.jelly {
  --color: #1f7ae0;
  --squeeze: 0.88;

  position: relative;
  padding: 16px 36px;
  border: 0;
  border-radius: 99px;
  background:
    radial-gradient(80% 60% at 50% 110%, #ffffffa0, transparent),
    var(--color);
  box-shadow:
    inset 0 -2px 6px #0004,
    0 10px 20px -8px var(--color);
  color: #fff;
  font: 600 18px system-ui;
  text-shadow: 0 1px 2px #0006;
  cursor: pointer;
  transition: scale 0.5s cubic-bezier(0.3, 2.6, 0.5, 1);
}

.jelly::before {
  content: "";
  position: absolute;
  inset: 3px 12px 52%;
  border-radius: 99px;
  background: linear-gradient(#ffffffd0, #ffffff20);
}

.jelly:active {
  scale: calc(2 - var(--squeeze)) var(--squeeze);
  transition-duration: 0.08s;
}

body {
  background: #eef2f6;
}`,
    knobs: [
      { name: "color", label: "Color" },
      { name: "squeeze", label: "Squeeze", unit: "", min: 0.6, max: 1 },
    ],
  },
  {
    id: "switch",
    title: "Light switch",
    note: "Flip it. With :has() the whole room knows what one small checkbox says.",
    html: `<label class="switch"><input type="checkbox" role="switch" aria-label="Light"></label>`,
    css: `.switch {
  --on: #f0a23a;
  --size: 44px;
}

.switch input {
  appearance: none;
  display: block;
  box-sizing: border-box;
  width: calc(var(--size) * 2);
  height: var(--size);
  margin: 0;
  padding: 4px;
  border-radius: 99px;
  background: #4a5168;
  cursor: pointer;
  transition: background 0.3s;
}

.switch input::before {
  content: "";
  display: block;
  height: 100%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #fff;
  transition: translate 0.3s;
}

.switch input:checked {
  background: var(--on);
}

.switch input:checked::before {
  translate: var(--size);
}

body {
  background: #1b2030;
  transition: background 0.5s;
}

body:has(.switch input:checked) {
  background: radial-gradient(circle, #fff3d6, #f6d9a2);
}`,
    knobs: [
      { name: "on", label: "Light" },
      { name: "size", label: "Size", unit: "px", min: 24, max: 80 },
    ],
  },
  {
    id: "border",
    title: "Running border",
    note: "Say that --angle is an angle, and the browser can animate it. The gradient behind the box turns.",
    by: {
      name: "Bramus Van Damme",
      url: "https://web.dev/articles/css-border-animations",
    },
    html: `<div class="run">Going round</div>`,
    css: `@property --angle {
  syntax: "<angle>";
  inherits: false;
  initial-value: 0deg;
}

.run {
  --glow: #57e6c4;
  --thick: 4px;
  --lap: 3s;

  padding: 30px 40px;
  border: var(--thick) solid transparent;
  border-radius: 20px;
  background:
    linear-gradient(#171a26, #171a26) padding-box,
    conic-gradient(from var(--angle), #343a52 60%, var(--glow), #343a52)
      border-box;
  color: #e8ecf6;
  font: 600 18px system-ui;
  animation: lap var(--lap) linear infinite;
}

@keyframes lap {
  to {
    --angle: 360deg;
  }
}

body {
  background: #10121b;
}`,
    knobs: [
      { name: "glow", label: "Glow" },
      { name: "thick", label: "Width", unit: "px", min: 1, max: 16 },
      { name: "lap", label: "One lap", unit: "s", min: 0.5, max: 8 },
    ],
  },
  {
    id: "unfold",
    title: "Unfold to any height",
    note: "Open it. A height can't glide to auto, but a grid row can glide from 0fr to 1fr.",
    by: {
      name: "Nelson Menezes",
      url: "https://keithjgrant.com/posts/2023/04/transitioning-to-height-auto/",
    },
    html: `<div class="fold">
  <label><input type="checkbox"> What is inside?</label>
  <div><p>As much as you like. Nobody had to measure how tall this text is.</p></div>
</div>`,
    css: `.fold {
  --time: 0.4s;
  --paper: #fffaf0;

  display: grid;
  grid-template-rows: auto 0fr;
  width: 240px;
  border-radius: 14px;
  background: var(--paper);
  box-shadow: 0 8px 24px #0002;
  color: #2c2620;
  font: 16px/1.4 system-ui;
  transition: grid-template-rows var(--time);
}

.fold:has(:checked) {
  grid-template-rows: auto 1fr;
}

.fold label {
  padding: 14px 16px;
  font-weight: 600;
  cursor: pointer;
}

.fold div {
  overflow: hidden;
  visibility: hidden;
  transition: visibility var(--time);
}

.fold:has(:checked) div {
  visibility: visible;
}

.fold p {
  margin: 0;
  padding: 0 16px 16px;
}

body {
  background: #d8c6a8;
}`,
    knobs: [
      { name: "time", label: "Time", unit: "s", min: 0, max: 2 },
      { name: "paper", label: "Paper" },
    ],
  },
  {
    id: "type",
    title: "Typewriter",
    note: "The line grows letter by letter: 1ch is the width of one letter, and steps() makes it jump.",
    by: {
      name: "Lea Verou",
      url: "https://lea.verou.me/blog/2012/02/simpler-css-typing-animation-with-the-ch-unit/",
    },
    html: `<p class="type">Act in love.</p>`,
    css: `.type {
  --ink: #7dffa8;
  --time: 2.5s;

  overflow: hidden;
  width: 12ch; /* as many letters as the text has */
  border-right: 0.5ch solid var(--ink);
  color: var(--ink);
  font: 26px ui-monospace, Menlo, Consolas, monospace;
  white-space: nowrap;
  animation:
    type var(--time) steps(12),
    blink 1s steps(1) infinite;
}

@keyframes type {
  from {
    width: 0;
  }
}

@keyframes blink {
  50% {
    border-color: transparent;
  }
}

body {
  background: #07130c;
}`,
    knobs: [
      { name: "ink", label: "Ink" },
      { name: "time", label: "Time", unit: "s", min: 0.5, max: 8 },
    ],
  },
  {
    id: "blueprint",
    title: "Blueprint paper",
    note: "Four gradients, no picture: two for the thin lines, two for the thick ones.",
    by: {
      name: "Lea Verou",
      url: "https://projects.verou.me/css3patterns/",
    },
    html: `<div class="plan"></div>`,
    css: `.plan {
  --paper: #1f5fa8;
  --cell: 16px;

  position: fixed;
  inset: 0;
  --big: calc(var(--cell) * 5);
  background:
    linear-gradient(#fff9 2px, transparent 0) 0 0 / var(--big) var(--big),
    linear-gradient(90deg, #fff9 2px, transparent 0) 0 0 / var(--big) var(--big),
    linear-gradient(#fff4 1px, transparent 0) 0 0 / var(--cell) var(--cell),
    linear-gradient(90deg, #fff4 1px, transparent 0) 0 0 / var(--cell) var(--cell),
    var(--paper);
}`,
    knobs: [
      { name: "paper", label: "Paper" },
      { name: "cell", label: "Cell", unit: "px", min: 6, max: 40 },
    ],
  },
  {
    id: "reel",
    title: "Film reel",
    note: "Push it sideways. Each picture turns by where it stands in the window; no script counts anything.",
    by: {
      name: "Bramus Van Damme",
      url: "https://web.dev/shows/http-203/Qf5wdXOxW3E",
    },
    html: `<div class="reel" tabindex="0" role="group" aria-label="Film reel">
  <i></i><i></i><i></i><i></i><i></i><i></i><i></i>
</div>`,
    css: `.reel {
  --turn: 55deg;
  --hue: 20;

  display: flex;
  gap: 10px;
  box-sizing: border-box;
  width: 100%;
  overflow-x: auto;
  padding: 24px calc(50% - 60px);
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.reel i {
  flex: none;
  width: 120px;
  height: 150px;
  border-radius: 4px;
  --holes: repeating-linear-gradient(90deg, #111 0 5px, #d8d2c4 0 10px, #111 0 15px);
  background:
    var(--holes) 0 4px / 100% 6px no-repeat,
    var(--holes) 0 calc(100% - 4px) / 100% 6px no-repeat,
    linear-gradient(
      hsl(calc(var(--hue) + var(--n, 0) * 45) 70% 70%),
      hsl(calc(var(--hue) + var(--n, 0) * 45 + 40) 60% 40%)
    ) 0 50% / 100% calc(100% - 28px) no-repeat,
    #111;
  scroll-snap-align: center;
}

.reel i:nth-child(2) { --n: 1; }
.reel i:nth-child(3) { --n: 2; }
.reel i:nth-child(4) { --n: 3; }
.reel i:nth-child(5) { --n: 4; }
.reel i:nth-child(6) { --n: 5; }
.reel i:nth-child(7) { --n: 6; }

/* Browsers that don't know this yet show a flat reel. */
@supports (animation-timeline: view()) {
  .reel i {
    animation: pass linear both;
    animation-timeline: view(inline);
  }
}

@keyframes pass {
  from {
    transform: perspective(500px) rotateY(calc(var(--turn) * -1)) scale(0.8);
  }
  50% {
    transform: perspective(500px);
  }
  to {
    transform: perspective(500px) rotateY(var(--turn)) scale(0.8);
  }
}

body {
  background: #26222e;
}`,
    knobs: [
      { name: "turn", label: "Turn", unit: "deg", min: 0, max: 85 },
      { name: "hue", label: "Color", unit: "", min: 0, max: 360 },
    ],
  },
  {
    id: "sys",
    title: "Panel from mc.sys",
    note: "From Illia's own Stylebook. A double border, and the title sits in a notch because it has the same background.",
    html: `<section class="box">
  <h2>┤ LOAD ├</h2>
  <p>██████████░░░░ 71%</p>
  <p>▁▂▃▅▇▆▄▂▃▅▇█</p>
  <p class="cursor">$ </p>
</section>`,
    css: `.box {
  --bg: #0000aa;
  --frame: #55ffff;
  --title: #ffff55;

  padding: 0 18px 10px;
  border: 3px double var(--frame);
  background: var(--bg);
  color: #c8c8c8;
  font: 15px/1.5 ui-monospace, Menlo, Consolas, monospace;
}

.box h2 {
  width: max-content;
  margin: -12px 0 0;
  padding: 0 6px;
  background: var(--bg);
  color: var(--title);
  font: inherit;
}

.box p {
  margin: 4px 0;
}

.cursor::after {
  content: "█";
  color: var(--frame);
  animation: blink 1s steps(1) infinite;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

body {
  background: #0000aa;
}`,
    knobs: [
      { name: "frame", label: "Frame" },
      { name: "title", label: "Title" },
    ],
  },
  {
    id: "glass",
    title: "Frosted glass",
    note: "The pane blurs what passes behind it. A thin bright edge makes it a thing you could hold.",
    html: `<div class="pane">Good morning</div><i></i><i></i>`,
    css: `.pane {
  --blur: 14px;
  --tint: 0.25;

  position: relative;
  z-index: 1;
  padding: 44px 48px;
  border: 1px solid #fff8;
  border-radius: 22px;
  background: rgb(255 255 255 / var(--tint));
  box-shadow: 0 12px 32px #0003;
  backdrop-filter: blur(var(--blur)) saturate(1.5);
  color: #14202b;
  font: 600 20px system-ui;
}

i {
  position: absolute;
  top: 22%;
  left: 18%;
  width: 90px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #ff8a5c;
  animation: drift 7s ease-in-out infinite alternate;
}

i + i {
  top: 48%;
  left: 52%;
  background: #7a6cf0;
  animation-direction: alternate-reverse;
}

@keyframes drift {
  to {
    translate: 90px 30px;
  }
}

body {
  background: linear-gradient(135deg, #a9dbe8, #f3d9c4);
}`,
    knobs: [
      { name: "blur", label: "Blur", unit: "px", min: 0, max: 30 },
      { name: "tint", label: "White", unit: "", min: 0, max: 1 },
    ],
  },
];

const spot = (name: string) => new RegExp(`(--${name}:\\s*)([^;]+)(;)`);

export const read = (css: string, name: string) =>
  css.match(spot(name))?.[2].trim() ?? "";

export const turn = (css: string, name: string, value: string) =>
  css.replace(spot(name), (_, a, __, z) => a + value + z);

/** What goes to the clipboard: the credit travels with the code. */
export const copy = (t: Trick, css: string) =>
  `/* ${t.title}${t.by ? `. Idea: ${t.by.name}, ${t.by.url}` : ""}. From actinlove.com/css#${t.id} */\n${css}\n`;
