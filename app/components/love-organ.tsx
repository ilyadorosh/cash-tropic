"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PAL, type Chord } from "./love-universe/palettes";
import styles from "./love-organ.module.scss";

const NOTE_NAMES = [
  "C",
  "C♯",
  "D",
  "E♭",
  "E",
  "F",
  "F♯",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];

export function noteName(note: number) {
  return `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}

type AudioEngine = {
  context: AudioContext;
  master: GainNode;
  voices: Set<OscillatorNode>;
};

function silence(engine: AudioEngine) {
  for (const voice of engine.voices) {
    voice.stop();
  }
  engine.voices.clear();
}

function soundChord(engine: AudioEngine, chord: Chord) {
  const { context, master, voices } = engine;
  const start = context.currentTime + 0.01;
  chord.notes.forEach((note, index) => {
    const time = start + index * 0.014;
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
    filter.type = "lowpass";
    filter.frequency.value = 2200;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.13 / chord.notes.length, time + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 2.8);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    voices.add(oscillator);
    oscillator.onended = () => {
      voices.delete(oscillator);
      oscillator.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(time + 2.9);
  });
}

interface LoveOrganProps {
  onChordChange?: (chord: Chord | null) => void;
}

export default function LoveOrgan({ onChordChange }: LoveOrganProps = {}) {
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [tempo, setTempo] = useState(76);
  const [volume, setVolume] = useState(60);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const engineRef = useRef<AudioEngine | null>(null);
  const mounted = useRef(true);
  const palette = PAL[paletteIndex];

  useEffect(() => {
    onChordChange?.(
      current === null ? null : (palette.chords[current] ?? null),
    );
  }, [current, onChordChange, palette]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const engine = engineRef.current;
      engineRef.current = null;
      if (engine) {
        silence(engine);
        void engine.context.close();
      }
    };
  }, []);

  const ensureAudio = useCallback(async () => {
    try {
      let engine = engineRef.current;
      if (!engine) {
        const AudioContextClass =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioContextClass)
          throw new Error("Audio is not supported in this browser.");
        const context = new AudioContextClass();
        const master = context.createGain();
        master.gain.value = volume / 100;
        master.connect(context.destination);
        engine = { context, master, voices: new Set() };
        engineRef.current = engine;
      }
      if (engine.context.state !== "running") await engine.context.resume();
      if (!mounted.current || engineRef.current !== engine) return null;
      if (engine.context.state !== "running")
        throw new Error("Audio could not start.");
      setError("");
      return engine;
    } catch (err) {
      if (mounted.current) {
        setError(err instanceof Error ? err.message : "Audio could not start.");
      }
      return null;
    }
  }, [volume]);

  useEffect(() => {
    if (engineRef.current) engineRef.current.master.gain.value = volume / 100;
  }, [volume]);

  useEffect(() => {
    if (!playing) return;
    let step = 0;
    const tick = () => {
      const engine = engineRef.current;
      if (!engine || engine.context.state !== "running") return;
      const index = step++ % palette.chords.length;
      soundChord(engine, palette.chords[index]);
      setCurrent(index);
    };
    tick();
    const timer = window.setInterval(tick, (60_000 / tempo) * 4);
    return () => window.clearInterval(timer);
  }, [playing, palette, tempo]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        setPlaying(false);
        setCurrent(null);
        if (engineRef.current) silence(engineRef.current);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  async function playPad(index: number) {
    const engine = await ensureAudio();
    if (!engine) return;
    soundChord(engine, palette.chords[index]);
    setCurrent(index);
  }

  async function togglePlayback() {
    if (playing) {
      setPlaying(false);
      setCurrent(null);
      if (engineRef.current) silence(engineRef.current);
      return;
    }
    if (await ensureAudio()) setPlaying(true);
  }

  return (
    <div className={styles.organ}>
      <div className={styles.top}>
        <div>
          <p className={styles.eyebrow}>A little instrument for everyone</p>
          <h3>
            The love organ <span aria-hidden="true">♪</span>
          </h3>
          <p>Find a feeling, play a chord, make something beautiful.</p>
        </div>
        <div className={styles.spark} aria-hidden="true">
          ✦
        </div>
      </div>

      <div className={styles.controls}>
        <label>
          Chord palette
          <select
            value={paletteIndex}
            onChange={(event) => {
              setPaletteIndex(Number(event.target.value));
              setCurrent(null);
            }}
          >
            {PAL.map((item, index) => (
              <option key={item.id} value={index}>
                {item.label} · {item.cr}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tempo <span>{tempo} BPM</span>
          <input
            type="range"
            min="50"
            max="160"
            value={tempo}
            onChange={(event) => setTempo(Number(event.target.value))}
          />
        </label>
        <label>
          Volume <span>{volume}%</span>
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
          />
        </label>
        <button
          className={styles.transport}
          type="button"
          onClick={togglePlayback}
          aria-pressed={playing}
        >
          {playing ? "■ Stop progression" : "▶ Play progression"}
        </button>
      </div>
      <p className={styles.instructions}>
        Tap a pad to play it. Each chord in the progression lasts four beats.
      </p>
      <div className={styles.pads}>
        {palette.chords.map((chord, index) => (
          <button
            key={`${palette.id}-${chord.name}`}
            type="button"
            className={`${styles.pad} ${current === index ? styles.active : ""}`}
            style={{ backgroundColor: chord.hue }}
            onClick={() => playPad(index)}
            aria-label={`Play ${chord.name}, ${chord.mood}. Notes ${chord.notes.map(noteName).join(", ")}`}
          >
            <span className={styles.mood}>{chord.mood}</span>
            <strong>{chord.name}</strong>
            <span className={styles.notes}>
              {chord.notes.map(noteName).join(" · ")}
            </span>
          </button>
        ))}
      </div>
      <p className={styles.status} aria-live="polite">
        {error ||
          (current === null
            ? "Choose a chord to begin."
            : `${palette.chords[current]?.name ?? ""} · ${palette.chords[current]?.mood ?? ""}`)}
      </p>
    </div>
  );
}
