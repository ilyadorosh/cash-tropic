"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./nca.module.scss";
import {
  createPlayer,
  fetchWeights,
  type Player,
  type WeightsJson,
} from "./player/engine";
import type { NcaRun } from "./runs";

let sharedWeights: Promise<WeightsJson | null> | null = null;

function loadSharedWeights(): Promise<WeightsJson | null> {
  if (!sharedWeights) sharedWeights = fetchWeights();
  return sharedWeights;
}

interface NcaRunCanvasProps {
  run: NcaRun;
  playing: boolean;
  onPlayingChange?: (playing: boolean) => void;
  controls?: boolean;
  interactive?: boolean;
  compact?: boolean;
  className?: string;
}

export default function NcaRunCanvas({
  run,
  playing,
  onPlayingChange,
  controls = false,
  interactive = false,
  compact = false,
  className = "",
}: NcaRunCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<Player | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [stat, setStat] = useState("");
  const [speed, setSpeed] = useState(run.speed);
  const [morph, setMorph] = useState(run.morph);
  const [fire, setFire] = useState(run.fire);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setReady(false);
    setError("");
    const player = createPlayer(
      canvas,
      setError,
      controls ? setStat : () => {},
    );
    if (!player) return;
    playerRef.current = player;

    void loadSharedWeights().then((data) => {
      if (cancelled) return;
      if (!data) {
        setError("The NCA weights could not be loaded.");
        return;
      }
      const targetPixels = compact ? 320 : 720;
      const meta = player.loadModel(data, {
        gridSize: run.gridSize,
        seeds: run.seeds,
        background: run.background,
        canvasScale: Math.max(2, Math.floor(targetPixels / run.gridSize)),
      });
      if (!meta) {
        setError("This run could not be initialized on your GPU.");
        return;
      }
      player.params.A = run.A;
      player.params.B = run.B;
      player.params.t = run.morph;
      player.params.fire = run.fire;
      player.params.speed = run.speed;
      player.params.stepEvery = run.stepEvery;
      setReady(true);
    });

    return () => {
      cancelled = true;
      player.destroy();
      if (playerRef.current === player) playerRef.current = null;
    };
  }, [run, compact, controls]);

  useEffect(() => {
    if (ready) playerRef.current?.setPlaying(playing);
  }, [playing, ready]);

  useEffect(() => {
    if (ready && playerRef.current) playerRef.current.params.speed = speed;
  }, [speed, ready]);

  useEffect(() => {
    if (ready && playerRef.current) playerRef.current.params.t = morph;
  }, [morph, ready]);

  useEffect(() => {
    if (ready && playerRef.current) playerRef.current.params.fire = fire;
  }, [fire, ready]);

  useEffect(() => {
    if (!ready || !playing || !run.autoDamage) return;
    let tick = 0;
    const timer = window.setInterval(() => {
      if (document.hidden || !playerRef.current) return;
      const grid = run.gridSize;
      const x = (Math.floor(grid * 0.27) + tick * 17) % grid;
      const y = (Math.floor(grid * 0.61) + tick * 11) % grid;
      playerRef.current.damageAtCell(x, y, Math.max(2, grid * 0.08));
      tick += 1;
    }, 2400);
    return () => window.clearInterval(timer);
  }, [ready, playing, run]);

  return (
    <div className={`${styles.player} ${className}`}>
      <div
        className={`${styles.canvasFrame} ${compact ? styles.compactFrame : ""}`}
        style={{ background: run.background }}
      >
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          role="img"
          aria-label={`${run.title}. ${interactive ? "Click to damage the organism." : "Live neural cellular automaton preview."}`}
          onPointerDown={(event) => {
            if (!interactive || !ready) return;
            event.preventDefault();
            playerRef.current?.poke(event.clientX, event.clientY);
          }}
        />
        {!ready && !error && (
          <div className={styles.playerState}>Waking neural net…</div>
        )}
        {error && (
          <div className={styles.playerError} role="alert">
            {error}
          </div>
        )}
        <span className={styles.liveBadge}>● LIVE NCA</span>
      </div>
      {controls && (
        <div className={styles.playerControls}>
          <div className={styles.controlButtons}>
            <button
              type="button"
              className={styles.primaryControl}
              disabled={!ready || !onPlayingChange}
              onClick={() => onPlayingChange?.(!playing)}
            >
              {playing ? "❚❚ Pause" : "▶ Play"}
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() => playerRef.current?.seed()}
            >
              ↻ Reseed
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() => playerRef.current?.damageCenter()}
            >
              ✦ Damage
            </button>
          </div>
          <div className={styles.sliders}>
            <label>
              <span>Speed · {speed}×</span>
              <input
                type="range"
                min="1"
                max="8"
                step="1"
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
              />
            </label>
            {run.A !== run.B ? (
              <label>
                <span>Morph · {Math.round(morph * 100)}%</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(morph * 100)}
                  onChange={(event) =>
                    setMorph(Number(event.target.value) / 100)
                  }
                />
              </label>
            ) : (
              <label>
                <span>Fire · {fire.toFixed(2)}</span>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={Math.round(fire * 100)}
                  onChange={(event) =>
                    setFire(Number(event.target.value) / 100)
                  }
                />
              </label>
            )}
          </div>
          <div className={styles.playerFootnote}>
            <span>
              {interactive
                ? "Click the organism to wound it. It can heal."
                : "Computed live on your GPU."}
            </span>
            <span>{stat}</span>
          </div>
        </div>
      )}
    </div>
  );
}
