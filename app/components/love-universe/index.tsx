"use client";

/* ACT IN LOVE — the front page.
   Port of act-in-love v3.1: starfield, love organ, tamagotchi, and a page for
   somebody you love. Whatever else the site has follows below it. */

import {
  type FormEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import localFont from "next/font/local";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createPlayer,
  fetchWeights,
  type Player as NcaPlayer,
} from "@/app/nca/player/engine";
import styles from "./love-universe.module.scss";
import { Near } from "./Near";
import { PAL, type Chord } from "./palettes";

const Stove = dynamic(() => import("@/app/soup/Stove"), { ssr: false });

const syne = localFont({
  src: "../../../public/fonts/syne-latin-800-normal.woff2",
  weight: "800",
  display: "swap",
  variable: "--syne",
});

type Props = {
  /** What people wrote to each other. It comes right after the chords. */
  letters?: ReactNode;
  /** Everything else. */
  children?: ReactNode;
};

const LOCRIAN: Chord = {
  name: "E7♭9♭13",
  mood: "the abyss",
  notes: [40, 56, 62, 65, 72],
  hue: "#181410",
  bg: "var(--ink)",
};

const ACTS = [
  "Text someone: “thought of you today.” Nothing else.",
  "Pay for the coffee of whoever's behind you.",
  "Write one honest sentence of praise to a coworker.",
  "Call a grandparent. Let them talk too long.",
  "Leave a 20% bigger tip than usual, no reason.",
  "Forgive the small thing you've been holding onto.",
  "Compliment a stranger's something. Mean it.",
  "Let the other car merge. Wave like you meant it.",
  "Tell a friend the specific reason you're glad they exist.",
  "Give your full attention to one person for ten minutes.",
  "Send a thank-you to someone who'll never expect it.",
  "Check on the friend who went quiet.",
  "Learn “I love you” in their first language. Use it.",
  "Cook a big pot of soup. Take half of it next door.",
];

const FACES = [
  "ヾ(⌐■_■)ノ♪",
  "\\(🖤♪🖤)/",
  "(｡♥‿♥｡)♪",
  "(◕‿◕)♬",
  "ʕ•ᴥ•ʔ♪",
  "♪(´θ`)ノ",
  "\\(^ω^)/",
];

const MARQUEE = [
  "CALL YOUR MOM",
  "OUTACT THEM IN LOVE",
  "TIP DOUBLE",
  "WIN EUROVISION",
  "FORGIVE FAST",
  "我爱你 — SAY IT EVERYWHERE",
  "LISTEN LONGER",
  "TEXT FIRST",
  "SHARE THE LAST BITE",
  "SOUP FOR EVERYONE",
];

const STAR_COLS = [
  "#ff5e4d",
  "#2d6cf6",
  "#ffcb2e",
  "#34d6a0",
  "#ff90bd",
  "#9d86ff",
  "#181410",
];
const BITS = ["♥", "✶", "●", "▲", "■", "♪", "✦"];
const COLS = ["#ff5e4d", "#2d6cf6", "#ffcb2e", "#34d6a0", "#ff90bd", "#9d86ff"];

/* ================= audio engine (module-level, pure) ================= */

type Engine = {
  ac: AudioContext;
  master: GainNode;
  padBus: GainNode;
  dly: DelayNode;
  noiseBuf: AudioBuffer;
};

function midiF(m: number) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function createEngine(): Engine | null {
  let ac: AudioContext;
  try {
    ac = new (window.AudioContext || (window as any).webkitAudioContext)();
  } catch {
    return null;
  }
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 18;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;
  const master = ac.createGain();
  master.gain.value = 0.75;
  const padBus = ac.createGain();
  padBus.gain.value = 1;
  padBus.connect(master);
  const dly = ac.createDelay(1.5);
  dly.delayTime.value = 0.42;
  const fbk = ac.createGain();
  fbk.gain.value = 0.32;
  const dlp = ac.createBiquadFilter();
  dlp.type = "lowpass";
  dlp.frequency.value = 1700;
  const wetG = ac.createGain();
  wetG.gain.value = 0.22;
  dly.connect(dlp);
  dlp.connect(fbk);
  fbk.connect(dly);
  dlp.connect(wetG);
  master.connect(comp);
  wetG.connect(comp);
  comp.connect(ac.destination);
  const noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return { ac, master, padBus, dly, noiseBuf };
}

function toPad(e: Engine, node: AudioNode) {
  node.connect(e.padBus);
  node.connect(e.dly);
}

function duck(e: Engine, t: number) {
  e.padBus.gain.cancelScheduledValues(t);
  e.padBus.gain.setValueAtTime(0.33, t);
  e.padBus.gain.linearRampToValueAtTime(1, t + 0.27);
}

type ChordOpt = {
  vol?: number;
  dur?: number;
  attack?: number;
  type?: OscillatorType;
  strum?: number;
  bright?: number;
};

function playChord(e: Engine, t: number, ch: Chord, opt: ChordOpt = {}) {
  const vol = opt.vol || 0.13,
    dur = opt.dur || 2.6,
    atk = opt.attack != null ? opt.attack : 0.05,
    type = opt.type || "sawtooth",
    strum = opt.strum != null ? opt.strum : 0.014,
    bright = opt.bright || 2300;
  const n = ch.notes.length;
  ch.notes.forEach((m, i) => {
    const tt = t + i * strum,
      f = midiF(m);
    const o1 = e.ac.createOscillator(),
      o2 = e.ac.createOscillator();
    o1.type = type;
    o2.type = type === "sawtooth" ? "triangle" : type;
    o1.frequency.value = f;
    o2.frequency.value = f;
    o1.detune.value = -6;
    o2.detune.value = 7;
    const flt = e.ac.createBiquadFilter();
    flt.type = "lowpass";
    flt.Q.value = 0.8;
    flt.frequency.setValueAtTime(650, tt);
    flt.frequency.exponentialRampToValueAtTime(bright, tt + atk + 0.12);
    flt.frequency.exponentialRampToValueAtTime(550, tt + dur);
    const g = e.ac.createGain();
    g.gain.setValueAtTime(0, tt);
    g.gain.linearRampToValueAtTime(vol, tt + atk);
    g.gain.setTargetAtTime(0.0001, tt + dur * 0.45, dur * 0.3);
    o1.connect(flt);
    o2.connect(flt);
    flt.connect(g);
    let last: AudioNode = g;
    if (e.ac.createStereoPanner) {
      const p = e.ac.createStereoPanner();
      p.pan.value = n > 1 ? (i / (n - 1) - 0.5) * 0.85 : 0;
      g.connect(p);
      last = p;
    }
    toPad(e, last);
    o1.start(tt);
    o2.start(tt);
    o1.stop(tt + dur + 2.5);
    o2.stop(tt + dur + 2.5);
  });
}

function ping(e: Engine, m: number, t: number, vol = 0.11) {
  const o = e.ac.createOscillator();
  o.type = "sine";
  o.frequency.value = midiF(m);
  const g = e.ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  o.connect(g);
  toPad(e, g);
  o.start(t);
  o.stop(t + 0.9);
}

function bassPad(e: Engine, t: number, m: number, dur: number) {
  const o = e.ac.createOscillator();
  o.type = "sine";
  o.frequency.value = midiF(m);
  const o2 = e.ac.createOscillator();
  o2.type = "triangle";
  o2.frequency.value = midiF(m);
  o2.detune.value = 4;
  const lp = e.ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 320;
  const g = e.ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.2, t + 0.03);
  g.gain.setTargetAtTime(0.0001, t + dur * 0.6, 0.22);
  o.connect(lp);
  o2.connect(lp);
  lp.connect(g);
  g.connect(e.padBus);
  o.start(t);
  o2.start(t);
  o.stop(t + dur + 1);
  o2.stop(t + dur + 1);
}

function bassPluck(e: Engine, t: number, m: number, len = 0.22, vol = 0.22) {
  const o = e.ac.createOscillator();
  o.type = "sawtooth";
  o.frequency.value = midiF(m);
  const lp = e.ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 2;
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.exponentialRampToValueAtTime(180, t + len);
  const g = e.ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(lp);
  lp.connect(g);
  g.connect(e.padBus);
  o.start(t);
  o.stop(t + len + 0.1);
}

function kick(e: Engine, t: number, v = 1) {
  const o = e.ac.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.15);
  const g = e.ac.createGain();
  g.gain.setValueAtTime(0.52 * v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(g);
  g.connect(e.master);
  o.start(t);
  o.stop(t + 0.42);
}

function hat(e: Engine, t: number, v: number, hp = 7500, dec = 0.05) {
  const s = e.ac.createBufferSource();
  s.buffer = e.noiseBuf;
  const f = e.ac.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = hp;
  const g = e.ac.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
  s.connect(f);
  f.connect(g);
  g.connect(e.master);
  s.start(t);
  s.stop(t + dec + 0.05);
}

function openHat(e: Engine, t: number) {
  hat(e, t, 0.12, 6200, 0.22);
}

function clap(e: Engine, t: number) {
  const s = e.ac.createBufferSource();
  s.buffer = e.noiseBuf;
  const bp = e.ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1900;
  bp.Q.value = 0.9;
  const g = e.ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.15, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
  s.connect(bp);
  bp.connect(g);
  g.connect(e.master);
  g.connect(e.dly);
  s.start(t);
  s.stop(t + 0.25);
}

/* ================= dom FX (module-level) ================= */

function fxRipple(
  host: HTMLElement,
  x: number,
  y: number,
  color: string | null,
  big: boolean,
) {
  const r = document.createElement("div");
  r.className = styles.ripple;
  if (color) r.style.borderColor = color;
  r.style.left = x + "px";
  r.style.top = y + "px";
  host.appendChild(r);
  r.animate(
    [
      { transform: "translate(-50%,-50%) scale(1)", opacity: 0.9 },
      { transform: `translate(-50%,-50%) scale(${big ? 22 : 11})`, opacity: 0 },
    ],
    { duration: big ? 850 : 600, easing: "cubic-bezier(.2,.6,.3,1)" },
  ).onfinish = () => r.remove();
}

function fxBurst(host: HTMLElement, x: number, y: number, n = 18) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement("div");
    s.className = styles.heart;
    s.textContent = BITS[Math.floor(Math.random() * BITS.length)];
    s.style.color = COLS[Math.floor(Math.random() * COLS.length)];
    s.style.left = x + "px";
    s.style.top = y + "px";
    s.style.fontSize = 14 + Math.random() * 18 + "px";
    host.appendChild(s);
    const ang = Math.random() * Math.PI * 2,
      vel = 60 + Math.random() * 150;
    const dx = Math.cos(ang) * vel,
      dy = Math.sin(ang) * vel - 80,
      rot = Math.random() * 720 - 360;
    s.animate(
      [
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        {
          transform: `translate(${dx}px,${dy + 200}px) rotate(${rot}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 900 + Math.random() * 500,
        easing: "cubic-bezier(.2,.6,.3,1)",
      },
    ).onfinish = () => s.remove();
  }
}

/* ================= component ================= */

export default function LoveUniverse({ letters, children }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  /* UI state */
  const [soundOn, setSoundOn] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [styleMode, setStyleMode] = useState<"chill" | "house">("chill");
  const [swing, setSwing] = useState(false);
  const [streaks, setStreaks] = useState(false);
  const [curPal, setCurPal] = useState(0);
  const [now, setNow] = useState("—");
  const [goText, setGoText] = useState("GIVE ME ONE TO DO →");
  const [goSmall, setGoSmall] = useState(false);
  const [face, setFace] = useState(FACES[0]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [say, setSay] = useState("");
  const [showSay, setShowSay] = useState(false);
  /** The chord that sounds right now. */
  const [lit, setLit] = useState(-1);
  const [ncaAlive, setNcaAlive] = useState(false);

  /* refs */
  const rootRef = useRef<HTMLDivElement>(null);
  const tamaCvRef = useRef<HTMLCanvasElement>(null);
  const tamaNcaRef = useRef<NcaPlayer | null>(null);
  const tamaWake = useRef<(() => void) | null>(null);
  const wordRef = useRef<HTMLHeadingElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const starsRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const energyRef = useRef(0);
  const lookTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const trailLast = useRef(0);
  const unlit = useRef<ReturnType<typeof setTimeout>>();

  /* live mirror of state for the 25ms scheduler + global key handler */
  const live = useRef({
    style: "chill" as "chill" | "house",
    swing: false,
    streaks: false,
    curPal: 0,
    soundOn: true,
    playing: false,
    progIdx: 0,
    stepIdx: 0,
    nextTime: 0,
  });

  const ensure = useCallback((): Engine | null => {
    if (engineRef.current) {
      if (engineRef.current.ac.state === "suspended")
        engineRef.current.ac.resume();
      return engineRef.current;
    }
    engineRef.current = createEngine();
    if (engineRef.current) {
      engineRef.current.master.gain.value = live.current.soundOn ? 0.75 : 0;
    }
    return engineRef.current;
  }, []);

  const setAccent = useCallback((ch: Chord) => {
    rootRef.current?.style.setProperty("--acc", ch.hue);
    setNow(`${ch.name} · ${ch.mood}`);
  }, []);

  const pulse = useCallback((big: boolean) => {
    const w = wordRef.current;
    if (!w) return;
    w.classList.add(big ? styles.pulse : styles.kick);
    setTimeout(
      () => {
        w.classList.remove(styles.pulse);
        w.classList.remove(styles.kick);
      },
      big ? 140 : 90,
    );
  }, []);

  const strike = useCallback(
    (idx: number, x?: number, y?: number) => {
      const e = ensure();
      if (!e) return;
      const ch = PAL[live.current.curPal].chords[idx];
      if (!ch) return;
      if (live.current.soundOn)
        playChord(e, e.ac.currentTime + 0.02, ch, { vol: 0.14, dur: 2.8 });
      setAccent(ch);
      setLit(idx);
      clearTimeout(unlit.current);
      if (!live.current.playing)
        unlit.current = setTimeout(() => setLit(-1), 420);
      pulse(true);
      energyRef.current = Math.min(1, energyRef.current + 0.6);
      if (fxRef.current) {
        fxRipple(
          fxRef.current,
          x != null ? x : innerWidth / 2,
          y != null ? y : innerHeight * 0.36,
          ch.hue,
          true,
        );
      }
    },
    [ensure, setAccent, pulse],
  );

  /* ---------- sequencer ---------- */

  const bpmOf = useCallback(() => {
    return live.current.style === "house"
      ? PAL[live.current.curPal].bpm || 122
      : 76;
  }, []);

  const scheduler = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    const BEAT = 60 / bpmOf();
    const C =
      live.current.style === "house"
        ? { spb: 16, sd: BEAT / 4, BEAT }
        : { spb: 8, sd: BEAT / 2, BEAT };

    const vis = (t: number, ch: Chord, big: boolean) => {
      const ms = Math.max(0, (t - e.ac.currentTime) * 1000);
      setTimeout(() => {
        pulse(big);
        energyRef.current = Math.min(
          1,
          energyRef.current + (big ? 0.85 : 0.35),
        );
        if (!live.current.playing) return;
        if (big) {
          setAccent(ch);
          setLit(PAL[live.current.curPal].chords.indexOf(ch));
          if (fxRef.current)
            fxRipple(
              fxRef.current,
              innerWidth / 2,
              innerHeight * 0.34,
              ch.hue,
              true,
            );
        }
      }, ms);
    };

    const roll = (t: number, sd: number) => {
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 1; k <= n; k++)
        hat(e, t + (sd * k) / (n + 1), 0.04 + 0.02 * k, 6000 + 1200 * k, 0.035);
    };

    while (live.current.nextTime < e.ac.currentTime + 0.16) {
      const s = live.current.stepIdx % C.spb;
      const bar = Math.floor(live.current.stepIdx / C.spb);
      const chords = PAL[live.current.curPal].chords;
      const ch = chords[bar % chords.length];
      let t = live.current.nextTime;
      if (live.current.swing && s % 2 === 1) t += C.sd * 0.3;

      if (live.current.style === "house") {
        if (live.current.soundOn) {
          if (s % 4 === 0) {
            kick(e, t);
            duck(e, t);
          }
          if (s === 0)
            playChord(e, t, ch, {
              vol: 0.085,
              dur: C.BEAT * 3.8,
              attack: 0.22,
              strum: 0.012,
              bright: 2000,
            });
          if (s === 4 || s === 12) clap(e, t);
          if (s % 4 === 2) {
            openHat(e, t);
            bassPluck(e, t, ch.notes[0] - 12, 0.2, 0.2);
          }
          if (s === 0)
            bassPluck(
              e,
              t,
              ch.notes[0] - 24 < 24 ? ch.notes[0] - 12 : ch.notes[0] - 24,
              0.3,
              0.18,
            );
          if (s % 2 === 0 && s % 4 !== 2) hat(e, t, s % 4 === 0 ? 0.03 : 0.06);
          if (live.current.streaks) {
            if (s % 2 === 1 && Math.random() < 0.22) roll(t, C.sd);
            if (s === 15 && bar % 2 === 1) roll(t, C.sd * 2);
          } else if (s % 2 === 1) hat(e, t, 0.045);
        }
        if (s === 0) vis(t, ch, true);
        else if (s % 4 === 0) vis(t, ch, false);
      } else {
        if (live.current.soundOn) {
          if (s === 0) {
            playChord(e, t, ch, {
              vol: 0.095,
              dur: C.BEAT * 3.7,
              attack: 0.4,
              strum: 0.02,
              bright: 1800,
            });
            bassPad(e, t, ch.notes[0] - 12, C.BEAT * 1.7);
            kick(e, t);
          }
          if (s === 3) kick(e, t, 0.55);
          if (s === 4) {
            clap(e, t);
            bassPad(e, t, ch.notes[0] - 12, C.BEAT * 1.5);
          }
          if (s === 6 && bar % 2 === 1) kick(e, t, 0.45);
          hat(e, t, s % 2 ? 0.045 : 0.085);
          if (live.current.streaks && s % 2 === 1 && Math.random() < 0.3)
            roll(t, C.sd);
        }
        if (s === 0) vis(t, ch, true);
        else if (s === 4) vis(t, ch, false);
      }
      live.current.nextTime += C.sd;
      live.current.stepIdx++;
    }
  }, [bpmOf, pulse, setAccent]);

  const startStop = useCallback(
    (force?: boolean) => {
      const e = ensure();
      if (!e) return;
      const want = force != null ? force : !live.current.playing;
      if (lookTimer.current) clearInterval(lookTimer.current);
      if (!want) {
        live.current.playing = false;
        setPlaying(false);
        setLit(-1);
      } else {
        live.current.playing = true;
        live.current.stepIdx = 0;
        live.current.nextTime = e.ac.currentTime + 0.08;
        lookTimer.current = setInterval(scheduler, 25);
        setPlaying(true);
        setFace(live.current.style === "house" ? "ヾ(⌐■_■)ノ♪" : "\\(♥▿♥)♪");
      }
    },
    [ensure, scheduler],
  );

  const restartIfPlaying = useCallback(() => {
    if (live.current.playing) {
      startStop(false);
      startStop(true);
    }
  }, [startStop]);

  /* ---------- the abyss ---------- */

  const locrian = useCallback(() => {
    const e = ensure();
    if (!e) return;
    if (live.current.soundOn) {
      playChord(e, e.ac.currentTime + 0.02, LOCRIAN, {
        vol: 0.15,
        dur: 3,
        attack: 0.012,
        type: "square",
        bright: 3000,
        strum: 0.035,
      });
    }
    rootRef.current?.classList.add(styles.glitch);
    setFace("(☉︵☉)");
    setNow(`${LOCRIAN.name} · ${LOCRIAN.mood}`);
    energyRef.current = 1;
    if (fxRef.current)
      fxBurst(fxRef.current, innerWidth / 2, innerHeight * 0.4, 26);
    setTimeout(() => {
      rootRef.current?.classList.remove(styles.glitch);
      setFace("ヾ(⌐■_■)ノ♪");
    }, 950);
  }, [ensure]);

  /* ---------- state setters that keep the live mirror in sync ---------- */

  const applyStyle = useCallback(
    (v: "chill" | "house") => {
      live.current.style = v;
      setStyleMode(v);
      restartIfPlaying();
    },
    [restartIfPlaying],
  );

  const applySwing = useCallback((v: boolean) => {
    live.current.swing = v;
    setSwing(v);
  }, []);

  const applyStreaks = useCallback((v: boolean) => {
    live.current.streaks = v;
    setStreaks(v);
  }, []);

  const applyPal = useCallback(
    (i: number) => {
      live.current.curPal = i;
      live.current.progIdx = 0;
      setCurPal(i);
      setAccent(PAL[i].chords[0]);
    },
    [setAccent],
  );

  const applySound = useCallback(() => {
    const v = !live.current.soundOn;
    live.current.soundOn = v;
    setSoundOn(v);
    if (engineRef.current) engineRef.current.master.gain.value = v ? 0.75 : 0;
  }, []);

  /* ---------- one-shot helpers ---------- */

  const softPing = useCallback(
    (m: number, vol = 0.09) => {
      const e = ensure();
      if (!e || !live.current.soundOn) return;
      ping(e, m, e.ac.currentTime + 0.01, vol);
    },
    [ensure],
  );

  const giveAct = useCallback(
    (ev: MouseEvent) => {
      setGoText(ACTS[Math.floor(Math.random() * ACTS.length)]);
      setGoSmall(true);
      const chords = PAL[live.current.curPal].chords;
      strike(live.current.progIdx % chords.length, ev.clientX, ev.clientY);
      live.current.progIdx++;
      if (fxRef.current) fxBurst(fxRef.current, ev.clientX, ev.clientY, 14);
    },
    [strike],
  );

  const tamaBoop = useCallback(
    (ev: MouseEvent) => {
      const e = ensure();
      if (!e) return;
      if (live.current.soundOn) {
        [69, 72, 76, 79, 84].forEach((m, i) =>
          ping(e, m, e.ac.currentTime + 0.02 + i * 0.085, 0.1),
        );
      }
      const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
      if (fxRef.current)
        fxBurst(fxRef.current, r.left + r.width / 2, r.top + r.height / 2, 16);
      energyRef.current = 1;
      setFace("\\(♥▽♥)/♪");
      // poke the creature — it heals, that's the whole point
      tamaNcaRef.current?.damageCenter();
      tamaWake.current?.();
    },
    [ensure],
  );

  /* the tama IS a neural cellular automaton, if weights are shipped.
     It comes when you come close, and then in idle time: fetching weights and
     compiling the shader must never delay the first paint of the homepage.
     It lives while it grows, changes or heals. When it is done, it sleeps. */
  useEffect(() => {
    const cv = tamaCvRef.current;
    if (!cv) return;
    let cancelled = false;
    let cycle: ReturnType<typeof setInterval> | null = null;
    let rest: ReturnType<typeof setTimeout> | undefined;
    let seen: IntersectionObserver | undefined;
    let idleId: number | undefined;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const boot = () => {
      fetchWeights()
        .then((data) => {
          if (cancelled || !data) return;
          const player = createPlayer(
            cv,
            () => {},
            () => {},
          );
          if (!player) return;
          // the green of its little screen
          const m = player.loadModel(data, { background: "#d8f3c0" });
          // Without any graphics chip it takes 200 ms, and the page is still
          // smooth. Whoever is twice as slow keeps the face instead.
          if (!m || player.stepTime() > 400) return player.destroy();
          tamaNcaRef.current = player;
          player.params.speed = 1;
          player.params.stepEvery = 2;
          setNcaAlive(true);
          let inView = false;
          // Long enough to grow or to heal.
          const wake = (tamaWake.current = () => {
            clearTimeout(rest);
            player.setPlaying(inView);
            rest = setTimeout(() => player.setPlaying(false), 9_000);
          });
          seen = new IntersectionObserver((e) => {
            inView = e[e.length - 1].isIntersecting;
            if (inView) wake();
            else player.setPlaying(false);
          });
          seen.observe(cv);
          // slow wander through its learned classes
          cycle = setInterval(() => {
            if (!inView) return;
            player.params.A = (player.params.A + 1) % m.N;
            wake();
          }, 24_000);
        })
        .catch(() => {});
    };

    const near = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        near.disconnect();
        if ("requestIdleCallback" in window) {
          idleId = (window as any).requestIdleCallback(boot, { timeout: 6000 });
        } else {
          timerId = setTimeout(boot, 2500);
        }
      },
      { rootMargin: "900px" },
    );
    near.observe(cv.parentElement!);

    return () => {
      cancelled = true;
      near.disconnect();
      seen?.disconnect();
      clearTimeout(rest);
      tamaWake.current = null;
      if (idleId !== undefined) (window as any).cancelIdleCallback?.(idleId);
      if (timerId !== undefined) clearTimeout(timerId);
      if (cycle) clearInterval(cycle);
      tamaNcaRef.current?.destroy();
      tamaNcaRef.current = null;
    };
  }, []);

  /* ---------- the social heart: connect ---------- */

  const handleConnect = useCallback(
    (ev: FormEvent) => {
      ev.preventDefault();
      const f = from.trim();
      const t = to.trim();
      if (!f || !t) return;
      try {
        localStorage.setItem("ail:name", f);
      } catch {}
      const e = ensure();
      if (e && live.current.soundOn) {
        playChord(
          e,
          e.ac.currentTime + 0.02,
          PAL[live.current.curPal].chords[0],
          { vol: 0.13, dur: 2.4 },
        );
      }
      if (fxRef.current)
        fxBurst(fxRef.current, innerWidth / 2, innerHeight * 0.4, 20);
      const s = say.trim();
      const path = s
        ? `/from/${f}/to/${t}/say/${encodeURIComponent(s)}`
        : `/from/${f}/to/${t}`;
      startTransition(() => router.push(path));
    },
    [from, to, say, ensure, router],
  );

  const swapNames = useCallback(() => {
    setFrom(to);
    setTo(from);
  }, [from, to]);

  /* ---------- starfield ---------- */

  useEffect(() => {
    const cv = starsRef.current;
    if (!cv) return;
    const cx = cv.getContext("2d");
    if (!cx) return;
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    let CW = 0,
      CH = 0,
      raf = 0;
    type Star = { x: number; y: number; c: string; s: number; tw: number };
    let stars: Star[] = [];

    const spawn = (near: boolean): Star => {
      const a = Math.random() * Math.PI * 2;
      const r = near
        ? Math.random() * 40 + 5
        : Math.random() * Math.max(CW, CH) * 0.5;
      return {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        c: STAR_COLS[Math.floor(Math.random() * STAR_COLS.length)],
        s: 0.8 + Math.random() * 1.8,
        tw: Math.random() * Math.PI * 2,
      };
    };

    const size = () => {
      CW = innerWidth;
      CH = innerHeight;
      cv.width = CW * DPR;
      cv.height = CH * DPR;
      cv.style.width = CW + "px";
      cv.style.height = CH + "px";
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };

    size();
    stars = Array.from({ length: 150 }, () => spawn(false));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const loop = () => {
      cx.clearRect(0, 0, CW, CH);
      const H0 = 0.0022 * (1 + 2.6 * energyRef.current); // Hubble-ish: v ∝ distance
      const ox = CW / 2,
        oy = CH * 0.42;
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        st.x += st.x * H0;
        st.y += st.y * H0;
        st.tw += 0.06;
        if (Math.abs(st.x) > CW * 0.62 || Math.abs(st.y) > CH * 0.62)
          stars[i] = spawn(true);
        const al = 0.32 + 0.18 * Math.sin(st.tw) + 0.25 * energyRef.current;
        cx.globalAlpha = Math.max(0.08, Math.min(0.75, al));
        cx.fillStyle = st.c;
        cx.beginPath();
        cx.arc(
          ox + st.x,
          oy + st.y,
          st.s * (1 + 0.6 * energyRef.current),
          0,
          6.2832,
        );
        cx.fill();
      }
      cx.globalAlpha = 1;
      energyRef.current *= 0.965;
      if (!still) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const resized = () => {
      size();
      if (still) loop();
    };
    window.addEventListener("resize", resized);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resized);
    };
  }, []);

  /* ---------- keyboard ---------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (
        el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.isContentEditable
      )
        return;
      const k = e.key.toLowerCase();
      if (k >= "1" && k <= "5") strike(parseInt(k, 10) - 1);
      else if (k === "g") startStop();
      else if (k === "s")
        applyStyle(live.current.style === "chill" ? "house" : "chill");
      else if (k === "w") applySwing(!live.current.swing);
      else if (k === "h") applyStreaks(!live.current.streaks);
      else if (k === "l") locrian();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [strike, startStop, applyStyle, applySwing, applyStreaks, locrian]);

  /* legacy NextChat deep links are hash-routed (/#/chat, /#/settings…) —
     forward them to /chat so nobody's bookmark breaks */
  useEffect(() => {
    if (window.location.hash.startsWith("#/")) {
      window.location.replace("/chat" + window.location.hash);
    }
  }, []);

  /* set the opening chord's color as the world's accent */
  useEffect(() => {
    setAccent(PAL[0].chords[0]);
  }, [setAccent]);

  /* ---------- tamagotchi faces ---------- */

  useEffect(() => {
    let fi = 0;
    const id = setInterval(() => {
      fi = (fi + 1) % FACES.length;
      setFace(FACES[fi]);
    }, 2600);
    return () => clearInterval(id);
  }, []);

  /* whoever made a page before finds their own name already there */
  useEffect(() => {
    try {
      const name = localStorage.getItem("ail:name");
      if (name) setFrom((v) => v || name);
    } catch {}
  }, []);

  /* ---------- teardown ---------- */

  useEffect(() => {
    return () => {
      if (lookTimer.current) clearInterval(lookTimer.current);
      clearTimeout(unlit.current);
      engineRef.current?.ac.close().catch(() => {});
    };
  }, []);

  /* ---------- ambient pointer FX ---------- */

  const onRootPointerMove = useCallback((e: PointerEvent) => {
    if (!matchMedia("(pointer:fine)").matches) return;
    const nowT = performance.now();
    if (nowT - trailLast.current < 36) return;
    trailLast.current = nowT;
    const host = fxRef.current;
    if (!host) return;
    const d = document.createElement("div");
    d.className = styles.trail;
    d.style.left = e.clientX + "px";
    d.style.top = e.clientY + "px";
    d.style.background = COLS[Math.floor(Math.random() * COLS.length)];
    host.appendChild(d);
    d.animate(
      [
        { opacity: 0.8, transform: "translate(-50%,-50%) scale(1)" },
        {
          opacity: 0,
          transform: "translate(-50%,-50%) scale(.2) translateY(10px)",
        },
      ],
      { duration: 520, easing: "ease-out" },
    ).onfinish = () => d.remove();
  }, []);

  const onRootClick = useCallback(
    (e: MouseEvent) => {
      ensure();
      if (
        (e.target as HTMLElement).closest("a,button,input,textarea,[data-fx]")
      )
        return;
      if (fxRef.current) fxBurst(fxRef.current, e.clientX, e.clientY, 6);
      softPing(76 + Math.floor(Math.random() * 7), 0.05);
    },
    [ensure, softPing],
  );

  /* ---------- the pads: tap one, or slide over them ---------- */

  const last = useRef({ i: -1, t: 0 });
  const pad = useCallback(
    (i: number, e: PointerEvent<HTMLButtonElement>) => {
      const now = performance.now();
      if (last.current.i === i && now - last.current.t < 90) return;
      last.current = { i, t: now };
      strike(i, e.clientX, e.clientY);
    },
    [strike],
  );

  /* ---------- render ---------- */

  const pal = PAL[curPal];
  const bpmLabel = `${styleMode === "house" ? pal.bpm || 122 : 76} BPM${swing ? " · swung" : ""}`;
  const marqueeRow = MARQUEE.map((m, i) => (
    <span key={i}>
      {m}
      <i>{i % 3 === 2 ? "♥" : "♪"}</i>
    </span>
  ));
  const letter = (note: number) => ({
    onPointerEnter: () => softPing(note),
    onPointerDown: (e: PointerEvent) => {
      softPing(note + 12, 0.1);
      if (fxRef.current)
        fxRipple(fxRef.current, e.clientX, e.clientY, null, false);
    },
  });

  return (
    <div
      ref={rootRef}
      className={`${styles.root} ${syne.variable}`}
      onPointerMove={onRootPointerMove}
      onClick={onRootClick}
    >
      <canvas ref={starsRef} className={styles.stars} />
      <div className={styles.gridBg} />
      <div className={styles.aura} />
      <div ref={fxRef} aria-hidden="true" />

      {/* floating shapes */}
      <div
        className={`${styles.shape} ${styles.float}`}
        style={{ top: 118, left: "4%", ["--r" as any]: "-6deg" }}
      >
        <div className={styles.bCircle} />
      </div>
      <div
        className={`${styles.shape} ${styles.float} ${styles.d3}`}
        style={{ top: 420, right: "3%", ["--r" as any]: "8deg" }}
      >
        <div className={styles.bHalf} />
      </div>
      <div
        className={`${styles.shape} ${styles.spin}`}
        style={{ top: 560, left: "3%" }}
      >
        <div className={styles.bDots} />
      </div>
      <div
        className={`${styles.shape} ${styles.float} ${styles.d2}`}
        style={{ top: 96, right: "6%", ["--r" as any]: "4deg" }}
      >
        <div className={styles.bPill} />
      </div>
      <button
        type="button"
        className={`${styles.shape} ${styles.wig} ${styles.shapeClick}`}
        style={{ top: 300, right: "2.5%" }}
        title="???"
        aria-label="The abyss"
        onClick={locrian}
      >
        <span className={styles.bX}>✕</span>
      </button>

      <div className={styles.stage}>
        <header className={styles.top}>
          <div className={styles.logo}>
            <span className="dot" />
            ACT&nbsp;IN&nbsp;LOVE
          </div>
          <nav className={styles.nav}>
            <Link href="/chat" className={`${styles.chip} ${styles.chipMint}`}>
              💬 Chat
            </Link>
            <Link href="/game?mode=earth" className={styles.chip}>
              🏙️ City
            </Link>
            <Link href="/soup" className={styles.chip}>
              🥣 Soup
            </Link>
            <Link
              href="/world"
              className={`${styles.chip} ${styles.chipExtra}`}
            >
              🏝️ Island
            </Link>
            <Link href="/t" className={`${styles.chip} ${styles.chipExtra}`}>
              💗 One number
            </Link>
            <Link href="/cv" className={`${styles.chip} ${styles.chipExtra}`}>
              📄 CV
            </Link>
            <button
              type="button"
              className={`${styles.chip} ${soundOn ? "" : styles.chipOn}`}
              aria-pressed={soundOn}
              onClick={applySound}
            >
              ♪ {soundOn ? "on" : "off"}
            </button>
          </nav>
        </header>

        <section className={styles.hero}>
          <h1 className={styles.word} ref={wordRef} data-fx>
            <b className={`w1 ${styles.pop}`} {...letter(69)}>
              ACT
            </b>
            <b
              className={`w2 ${styles.pop}`}
              style={{ animationDelay: ".06s" }}
              {...letter(76)}
            >
              IN
            </b>
            <b
              className={`w3 ${styles.pop}`}
              style={{ animationDelay: ".12s" }}
              {...letter(81)}
            >
              LO<span>♥</span>E
            </b>
          </h1>
          <p className={styles.tag}>
            The universe expands.{" "}
            <mark>Love is how we catch the escaping stars.</mark>
          </p>

          {/* the love organ */}
          <div className={styles.organ} data-fx>
            <div className={styles.organH}>
              <div className="t">the love organ ♪</div>
              <div className={styles.now}>
                <span>now: </span>
                <b>{now}</b>
              </div>
            </div>
            <div className={styles.pads}>
              {pal.chords.map((ch, i) => (
                <button
                  key={`${pal.id}-${i}`}
                  type="button"
                  className={`${styles.pad} ${lit === i ? styles.lit : ""} ${
                    ch.bg === "var(--ink)" ? styles.night : ""
                  }`}
                  style={{ background: ch.bg }}
                  onPointerDown={(e) => pad(i, e)}
                  // A finger belongs to what it came down on, until we let go.
                  onGotPointerCapture={(e) =>
                    (e.target as Element).releasePointerCapture(e.pointerId)
                  }
                  onPointerEnter={(e) => e.buttons > 0 && pad(i, e)}
                  onClick={(e) => e.detail === 0 && strike(i)}
                >
                  <span className="key">{i + 1}</span>
                  <span className="mood">{ch.mood}</span>
                  <span className="ch">{ch.name}</span>
                </button>
              ))}
              <button
                type="button"
                className={`${styles.pad} ${styles.padPlay} ${playing ? "on" : ""}`}
                aria-pressed={playing}
                onClick={() => startStop()}
              >
                <span className="mood">
                  <span className="eq">
                    <i />
                    <i />
                    <i />
                  </span>
                  {playing ? "STOP" : "PLAY"}
                </span>
                <span className="ch">{bpmLabel}</span>
              </button>
            </div>
            <div className={styles.transport}>
              <div className={styles.seg}>
                <button
                  type="button"
                  className={styleMode === "chill" ? "on" : ""}
                  onClick={() => applyStyle("chill")}
                >
                  CHILL
                </button>
                <button
                  type="button"
                  className={styleMode === "house" ? "on" : ""}
                  onClick={() => applyStyle("house")}
                >
                  HOUSE
                </button>
              </div>
              <button
                type="button"
                aria-pressed={swing}
                className={`${styles.chip} ${swing ? styles.chipOn : ""}`}
                onClick={() => applySwing(!swing)}
              >
                swing
              </button>
              <button
                type="button"
                aria-pressed={streaks}
                className={`${styles.chip} ${streaks ? styles.chipOn : ""}`}
                onClick={() => applyStreaks(!streaks)}
              >
                hats
              </button>
              <button
                type="button"
                className={styles.abyss}
                title="???"
                aria-label="The abyss"
                onClick={locrian}
              >
                ✕
              </button>
            </div>
            <div className={styles.palettes}>
              {PAL.map((pl, i) => (
                <button
                  key={pl.id}
                  type="button"
                  aria-pressed={i === curPal}
                  className={`${styles.pal} ${i === curPal ? "on" : ""}`}
                  onClick={(e) => {
                    applyPal(i);
                    e.currentTarget.scrollIntoView({
                      behavior: "smooth",
                      inline: "center",
                      block: "nearest",
                    });
                  }}
                >
                  {pl.label}
                  <span className="cr">{pl.cr}</span>
                </button>
              ))}
            </div>
            <div className={styles.hint}>
              <kbd>1</kbd>–<kbd>5</kbd> chords · <kbd>G</kbd> play ·{" "}
              <kbd>S</kbd> chill/house · <kbd>W</kbd> swing · <kbd>H</kbd> hat
              streaks · the <b>✕</b> hides the abyss (<kbd>L</kbd>)
            </div>
          </div>

          <div className={styles.ctaRow}>
            <button
              type="button"
              className={`${styles.btn} ${goSmall ? styles.btnSaid : ""}`}
              onClick={giveAct}
            >
              {goText}
            </button>
          </div>
        </section>

        {letters}

        <Near high={355}>{() => <Stove />}</Near>

        <div className={styles.worldDoors} aria-label="Ways in">
          <Link
            href="/game?mode=earth"
            className={`${styles.worldDoor} ${styles.worldGame}`}
          >
            <span className={styles.worldIcon}>🏙️</span>
            <span>
              <strong>Play the city</strong>
              <em>An old town made of blocks. Drive it, dig it, rebuild it.</em>
            </span>
          </Link>
          <Link
            href="/nca/player"
            className={`${styles.worldDoor} ${styles.worldNca}`}
          >
            <span className={styles.worldIcon}>🦠</span>
            <span>
              <strong>Hurt it, it heals</strong>
              <em>A small neural network that regrows in your browser.</em>
            </span>
          </Link>
          <Link
            href="/world"
            className={`${styles.worldDoor} ${styles.worldLearn}`}
          >
            <span className={styles.worldIcon}>🏝️</span>
            <span>
              <strong>The Island</strong>
              <em>Every game and idea in one small world.</em>
            </span>
          </Link>
        </div>

        {/* the social heart */}
        <div className={styles.connect}>
          <form className={styles.connectCard} onSubmit={handleConnect}>
            <span className={styles.connectLabel}>make someone a page</span>
            <div className={styles.connectRow}>
              <input
                className={styles.nameInput}
                aria-label="Your name"
                placeholder="from (you)"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                className={styles.swapBtn}
                onClick={swapNames}
                title="Swap the names"
                aria-label="Swap the names"
              >
                ⇄
              </button>
              <input
                className={styles.nameInput}
                aria-label="Their name"
                placeholder="to (them)"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            {showSay && (
              <input
                className={`${styles.nameInput} ${styles.sayInput}`}
                aria-label="What you want to say"
                placeholder="say something special…"
                value={say}
                onChange={(e) => setSay(e.target.value)}
              />
            )}
            <div className={styles.connectActions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnGhost}`}
                onClick={() => setShowSay((v) => !v)}
              >
                {showSay ? "✕ SAY" : "+ SAY SOMETHING"}
              </button>
              <button
                type="submit"
                className={styles.btn}
                disabled={isPending || !from.trim() || !to.trim()}
              >
                {isPending ? "SUMMONING…" : "MAKE THEIR PAGE →"}
              </button>
              <span className={styles.connectHint}>
                An AI writes it. Everybody with the link can read it.
              </span>
            </div>
          </form>
        </div>
      </div>

      <div className={styles.marquee} aria-hidden="true">
        <div className={styles.mqTrack}>
          {marqueeRow}
          {marqueeRow}
        </div>
      </div>

      <div className={styles.stage}>
        {children}

        {/* ── the idea ── */}
        <section className={styles.acts}>
          <article
            className={`${styles.card} k1`}
            onPointerEnter={() => softPing(84, 0.05)}
          >
            <div className="num">01</div>
            <div className="ic">✋</div>
            <h3>Small &gt; grand</h3>
            <p>
              You don&apos;t need a gesture. You need a Tuesday. A text, a seat
              given up, a name remembered. Love compounds in tiny deposits.
            </p>
          </article>
          <article
            className={`${styles.card} k2`}
            onPointerEnter={() => softPing(88, 0.05)}
          >
            <div className="num">02</div>
            <div className="ic">⚡</div>
            <h3>On purpose</h3>
            <p>
              Accidental kindness is nice. Deliberate kindness is a practice.
              Pick one human today and aim at them gently.
            </p>
          </article>
          <article
            className={`${styles.card} k3`}
            onPointerEnter={() => softPing(91, 0.05)}
          >
            <div className="num">03</div>
            <div className="ic">↻</div>
            <h3>Pass it loud</h3>
            <p>
              An act seen is an act multiplied. Be unembarrassed about it. Soft
              heart, big volume — that&apos;s the whole brand.
            </p>
          </article>
        </section>

        <div className={styles.foot} data-fx>
          <div>
            <b>Credits, with love.</b>
            <div className="small">
              Harmonic DNA borrowed from the greats — the dreamers, the
              gone-too-soon, the ones still glowing. Progressions can&apos;t be
              owned; devotion can&apos;t either.{" "}
              <Link href="/credits">Everybody else is here.</Link>
            </div>
          </div>
          <button
            type="button"
            className={styles.chip}
            style={{ background: "var(--cream2)" }}
            onClick={() => {
              strike(
                Math.floor(
                  Math.random() * PAL[live.current.curPal].chords.length,
                ),
              );
              if (fxRef.current)
                fxBurst(fxRef.current, innerWidth / 2, innerHeight * 0.5, 28);
            }}
          >
            make a little noise ♥
          </button>
        </div>

        <div className={styles.stamp}>
          tuned by <b>BLØB.haus</b> ✦ every connection matters
        </div>

        <div
          className={styles.tama}
          title="boop me — i drop now"
          data-fx
          onClick={tamaBoop}
        >
          <div className="egg">
            <div className="screen">
              <canvas
                ref={tamaCvRef}
                style={{
                  display: ncaAlive ? "block" : "none",
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  imageRendering: "pixelated",
                }}
              />
              {!ncaAlive && face}
            </div>
            <div className="btns">
              <span className="pb" />
              <span className="pb" style={{ background: "var(--yellow)" }} />
              <span className="pb" />
            </div>
            <Link
              href="/nca/player"
              className="name"
              style={{ display: "block", textDecoration: "none" }}
              onClick={(e) => e.stopPropagation()}
              title="meet the real one — a living neural cellular automaton"
            >
              BLØB.haus →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
