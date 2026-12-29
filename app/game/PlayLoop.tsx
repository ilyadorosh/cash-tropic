"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import LoveOrgan, { noteName } from "../components/love-organ";
import type { Chord } from "../components/love-universe/palettes";
import styles from "./playLoop.module.scss";
import {
  markPlayLoopStage,
  PLAY_LOOP_STAGES,
  PLAY_LOOP_STORAGE_KEY,
  readPlayLoopProgress,
  recordBlackHoleRun,
  recordKindNote,
  recordMusicChord,
  type PlayLoopStage,
} from "./playLoopModel";

const LOCAL_NOTES = [
  {
    author: "LOCAL EXAMPLE 01",
    text: "You do not have to earn your place here. Make something small, and let it be enough for this moment.",
  },
  {
    author: "LOCAL EXAMPLE 02",
    text: "The city is better when you leave a little kindness in it. A chord, a hello, a hand held out.",
  },
  {
    author: "LOCAL EXAMPLE 03",
    text: "Not every loop needs to be optimized. Some loops are for noticing that you are still here.",
  },
];

const NEXT_STAGE: Record<PlayLoopStage, PlayLoopStage> = {
  blackhole: "automata",
  automata: "music",
  music: "notes",
  notes: "blackhole",
};

export default function PlayLoop() {
  const [stage, setStage] = useState<PlayLoopStage>("blackhole");
  const [progress, setProgress] = useState(() => readPlayLoopProgress());
  const [currentChord, setCurrentChord] = useState<Chord | null>(null);
  const [generatedNote, setGeneratedNote] = useState("");
  const [noteStatus, setNoteStatus] = useState(
    "Local examples are shown below. Ask for a model note whenever you want.",
  );
  const [noteLoading, setNoteLoading] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageIndex = PLAY_LOOP_STAGES.findIndex((item) => item.id === stage);
  const currentStage = PLAY_LOOP_STAGES[stageIndex];
  const nextStage = PLAY_LOOP_STAGES.find(
    (item) => item.id === NEXT_STAGE[stage],
  )!;

  useEffect(() => {
    setProgress((current) => markPlayLoopStage(current, stage));
  }, [stage]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PLAY_LOOP_STORAGE_KEY,
        JSON.stringify(progress),
      );
    } catch {}
  }, [progress]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as {
        type?: string;
        score?: number;
        wave?: number;
      } | null;
      if (
        data?.type !== "cash-tropic:black-hole" ||
        typeof data.score !== "number" ||
        typeof data.wave !== "number"
      ) {
        return;
      }
      setProgress((current) =>
        recordBlackHoleRun(current, data.score!, data.wave!),
      );
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const handleChordChange = useCallback((chord: Chord | null) => {
    setCurrentChord(chord);
    if (chord) {
      setProgress((current) => recordMusicChord(current));
    }
  }, []);

  const requestNote = async () => {
    if (noteLoading) return;
    setNoteLoading(true);
    setNoteStatus("Asking the city for a kind note…");
    try {
      const response = await fetch("/api/characterThink", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          character: "CITY_NOTE",
          context: `Write a kind, grounded note for a player in the Action in Love play loop. Current stage: ${stage}. Best black-hole score: ${progress.bestScore}. Do not mention private data or make medical promises.`,
          systemPrompt:
            "You are a gentle game character. Write one short, specific, encouraging note in 1-2 sentences. Be warm without being saccharine.",
        }),
      });
      const data = (await response.json()) as { response?: unknown };
      if (!response.ok || typeof data.response !== "string") {
        throw new Error("Note unavailable");
      }
      setGeneratedNote(data.response.trim().slice(0, 320));
      setNoteStatus("A new note from the city model.");
      setProgress((current) => recordKindNote(current));
    } catch {
      const fallback = LOCAL_NOTES[progress.notesHeard % LOCAL_NOTES.length];
      setGeneratedNote(fallback.text);
      setNoteStatus("Model unavailable · a local note is shown instead.");
      setProgress((current) => recordKindNote(current));
    } finally {
      setNoteLoading(false);
    }
  };

  return (
    <div className={styles.root} data-stage={stage}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>ACTION IN LOVE · PLAY LOOP</p>
          <h1 className={styles.title}>{currentStage.label}</h1>
        </div>
        <div className={styles.progressSummary} aria-label="Loop progress">
          <span>★ {progress.bestScore}</span>
          <span>WAVE {progress.wave}</span>
          <span>NOTES {progress.notesHeard}</span>
        </div>
      </header>

      <nav className={styles.stageNav} aria-label="Play loop stages">
        {PLAY_LOOP_STAGES.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`${styles.stageButton} ${stage === item.id ? styles.active : ""} ${progress.visited[item.id] ? styles.visited : ""}`}
            aria-pressed={stage === item.id}
            onClick={() => setStage(item.id)}
          >
            <span className={styles.stageNumber}>0{index + 1}</span>
            <span>{item.label}</span>
            {progress.visited[item.id] ? (
              <span aria-hidden="true">✓</span>
            ) : null}
          </button>
        ))}
      </nav>

      <main className={styles.stage}>
        {stage === "blackhole" ? (
          <div className={styles.frameWrap}>
            <iframe
              ref={frameRef}
              className={styles.frame}
              src="/Black%20Hole%20Slingshot.html"
              title="Black Hole Slingshot — drag back and release"
              loading="eager"
            />
          </div>
        ) : null}

        {stage === "automata" ? (
          <div className={styles.frameWrap}>
            <iframe
              className={styles.frame}
              src="/nca?run=tiny-net-learns-to-breathe"
              title="Live neural cellular automaton — tiny net learns to breathe"
              loading="eager"
            />
          </div>
        ) : null}

        {stage === "music" ? (
          <div className={styles.musicScroll}>
            <div className={styles.musicInner}>
              <LoveOrgan onChordChange={handleChordChange} />
              <div className={styles.chordReadout} aria-live="polite">
                <span>NOW PLAYING · NOTES</span>
                <strong>{currentChord?.name ?? "Choose a pad"}</strong>
                <span>
                  {currentChord
                    ? currentChord.notes.map(noteName).join(" · ")
                    : "Tap a chord and watch the notes appear here."}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {stage === "notes" ? (
          <div className={styles.notesScroll}>
            <section className={styles.notesCard}>
              <p className={styles.eyebrow}>PEOPLE · KINDNESS · SMALL TEXT</p>
              <h2>Leave a little goodness in the loop.</h2>
              <p className={styles.notesIntro}>
                These are local examples, not live private messages. You can
                also ask the connected city model for a new note.
              </p>
              <div className={styles.noteList}>
                {LOCAL_NOTES.map((note) => (
                  <blockquote key={note.author} className={styles.note}>
                    <p>{note.text}</p>
                    <footer>{note.author}</footer>
                  </blockquote>
                ))}
              </div>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => void requestNote()}
                disabled={noteLoading}
              >
                {noteLoading ? "ASKING…" : "ASK THE CITY FOR A NOTE ✦"}
              </button>
              <p className={styles.noteStatus} aria-live="polite">
                {noteStatus}
              </p>
              {generatedNote ? (
                <blockquote className={styles.generatedNote}>
                  <p>{generatedNote}</p>
                  <footer>CITY NOTE · JUST FOR THIS LOOP</footer>
                </blockquote>
              ) : null}
            </section>
          </div>
        ) : null}
      </main>

      <footer className={styles.footer}>
        <span className={styles.footerText}>{currentStage.description}</span>
        <button
          type="button"
          className={styles.nextButton}
          onClick={() => setStage(nextStage.id)}
        >
          {stage === "notes" ? "REPLAY" : "NEXT"} · {nextStage.label} →
        </button>
      </footer>
    </div>
  );
}
