"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import styles from "./fieldLab.module.scss";
import {
  mergeWorldPacket,
  parseWorldPacket,
  WORLD_PACKET_KEY,
} from "./cityWorld";
import {
  FIELD_SAMPLE_KEY,
  FieldSimulation,
  type FieldMetrics,
} from "./fieldModel";

const CANVAS_SIZE = 480;

type FieldTool = "dig" | "positive" | "negative";

function drawField(canvas: HTMLCanvasElement, sim: FieldSimulation) {
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(bounds.width * ratio);
  const height = Math.round(bounds.height * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(
    canvas.width / CANVAS_SIZE,
    0,
    0,
    canvas.height / CANVAS_SIZE,
    0,
    0,
  );

  context.fillStyle = "#040711";
  context.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  const cell = CANVAS_SIZE / sim.size;

  for (let index = 0; index < sim.spins.length; index += 1) {
    const x = (index % sim.size) * cell;
    const y = Math.floor(index / sim.size) * cell;
    const spin = sim.spins[index];
    context.fillStyle =
      spin === 1 ? "#1fe3d2" : spin === -1 ? "#7a284e" : "#050811";
    context.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
  }

  context.beginPath();
  context.strokeStyle = "rgba(210, 230, 255, 0.055)";
  context.lineWidth = 0.5;
  for (let index = 0; index <= sim.size; index += 1) {
    const position = index * cell;
    context.moveTo(position, 0);
    context.lineTo(position, CANVAS_SIZE);
    context.moveTo(0, position);
    context.lineTo(CANVAS_SIZE, position);
  }
  context.stroke();

  context.strokeStyle = "rgba(255, 212, 121, 0.35)";
  context.lineWidth = 1;
  for (let index = 0; index < sim.spins.length; index += 1) {
    if (sim.spins[index] !== 0) continue;
    const x = (index % sim.size) * cell;
    const y = Math.floor(index / sim.size) * cell;
    context.beginPath();
    context.moveTo(x + cell * 0.25, y + cell * 0.25);
    context.lineTo(x + cell * 0.75, y + cell * 0.75);
    context.moveTo(x + cell * 0.75, y + cell * 0.25);
    context.lineTo(x + cell * 0.25, y + cell * 0.75);
    context.stroke();
  }
}

export default function FieldLabGame() {
  const simRef = useRef<FieldSimulation | null>(null);
  if (!simRef.current) simRef.current = new FieldSimulation(48, 1337);
  const sim = simRef.current;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastCell = useRef(-1);
  const [hud, setHud] = useState<FieldMetrics>({ ...sim.metrics });
  const [temperature, setTemperature] = useState(sim.temperature);
  const [excavated, setExcavated] = useState(sim.excavated);
  const [score, setScore] = useState(sim.score);
  const [flow, setFlow] = useState(sim.flow);
  const [heat, setHeat] = useState(sim.heat);
  const [running, setRunning] = useState(true);
  const [sweeps, setSweeps] = useState(2);
  const [tool, setTool] = useState<FieldTool>("dig");

  const refresh = useCallback(() => {
    setHud({ ...sim.metrics });
    setTemperature(sim.temperature);
    setExcavated(sim.excavated);
    setScore(sim.score);
    setFlow(sim.flow);
    setHeat(sim.heat);
  }, [sim]);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      if (canvasRef.current) drawField(canvasRef.current, sim);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [sim]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      sim.step(sweeps);
      refresh();
    }, 160);
    return () => window.clearInterval(interval);
  }, [refresh, running, sim, sweeps]);

  const cellAt = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.floor(
      ((event.clientX - bounds.left) / bounds.width) * sim.size,
    );
    const y = Math.floor(
      ((event.clientY - bounds.top) / bounds.height) * sim.size,
    );
    return x < 0 || y < 0 || x >= sim.size || y >= sim.size
      ? -1
      : y * sim.size + x;
  };

  const paint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const index = cellAt(event);
    if (index < 0 || index === lastCell.current) return;
    const from = lastCell.current < 0 ? index : lastCell.current;
    lastCell.current = index;

    const x0 = from % sim.size;
    const y0 = Math.floor(from / sim.size);
    const x1 = index % sim.size;
    const y1 = Math.floor(index / sim.size);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);

    for (let step = 0; step <= steps; step += 1) {
      const x = Math.round(x0 + ((x1 - x0) * step) / steps);
      const y = Math.round(y0 + ((y1 - y0) * step) / steps);
      const cell = y * sim.size + x;
      if (tool === "dig") sim.dig(cell);
      else sim.seedCell(cell, tool === "positive" ? 1 : -1);
    }
    refresh();
  };

  const saveSample = () => {
    const current = parseWorldPacket(
      window.localStorage.getItem(WORLD_PACKET_KEY),
    );
    const packet = mergeWorldPacket(current, { field: sim.snapshot() });
    window.localStorage.setItem(WORLD_PACKET_KEY, JSON.stringify(packet));
    window.localStorage.removeItem(FIELD_SAMPLE_KEY);
  };

  const lesson =
    hud.phase === "excavated"
      ? "You removed most of the lattice. Excavation deletes bonds, so the remaining field carries a different energy landscape."
      : hud.phase === "ordered"
        ? "Cooling favors aligned neighbors. Domains coarsen and the field settles into lower-energy order."
        : hud.phase === "disordered"
          ? "Thermal fluctuations overcome coupling. Spin order breaks down and entropy dominates the field."
          : "Near the critical temperature, domains appear at many scales. Small changes can reorganize the whole field.";

  return (
    <section className={styles.root}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>DIG LAB // FREE ENERGY FIELD</div>
          <h1>EXCAVATE THE INVISIBLE</h1>
          <p>
            Dig spins. Measure the field. Send a core sample into the main 3D
            city.
          </p>
        </div>
        <div className={`${styles.phase} ${styles[hud.phase]}`}>
          {hud.phase.toUpperCase()}
        </div>
      </header>

      <div
        className={styles.formula}
        aria-label="Free energy equals energy minus temperature times entropy"
      >
        <strong>F</strong> = <strong>U</strong> − <strong>T</strong>·
        <strong>S</strong>
        <span>energy − temperature × entropy</span>
      </div>

      <div className={styles.metrics}>
        <div>
          <span>FREE ENERGY</span>
          <strong>{hud.freeEnergy.toFixed(3)}</strong>
        </div>
        <div>
          <span>ENERGY U</span>
          <strong>{hud.energy.toFixed(3)}</strong>
        </div>
        <div>
          <span>ENTROPY S</span>
          <strong>{hud.entropy.toFixed(3)}</strong>
        </div>
        <div>
          <span>MAGNETIZATION</span>
          <strong>{hud.magnetization.toFixed(3)}</strong>
        </div>
        <div>
          <span>EXCAVATED</span>
          <strong>{excavated}</strong>
        </div>
        <div>
          <span>FLOW SCORE</span>
          <strong>{score}</strong>
        </div>
      </div>

      <div className={styles.layout}>
        <div className={styles.canvasFrame}>
          <canvas
            ref={canvasRef}
            className={styles.canvas}
            aria-label="Excavatable cellular automata field. Drag to dig or seed spins."
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              lastCell.current = -1;
              paint(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons & 1 || event.pointerType === "touch")
                paint(event);
            }}
            onPointerUp={() => {
              lastCell.current = -1;
            }}
            onPointerCancel={() => {
              lastCell.current = -1;
            }}
          />
          <div className={styles.canvasCaption}>
            CYAN +1 // MAGENTA −1 // CROSS = EXCAVATED
          </div>
        </div>

        <aside className={styles.controls}>
          <div className={styles.toolGrid}>
            {(["dig", "positive", "negative"] as FieldTool[]).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={tool === item}
                className={tool === item ? styles.activeTool : ""}
                onClick={() => setTool(item)}
              >
                {item === "dig"
                  ? "DIG"
                  : item === "positive"
                    ? "SEED +1"
                    : "SEED −1"}
              </button>
            ))}
          </div>

          <div className={styles.runRow}>
            <button type="button" onClick={() => setRunning(!running)}>
              {running ? "PAUSE FIELD" : "RUN FIELD"}
            </button>
            <button
              type="button"
              onClick={() => {
                sim.randomize();
                refresh();
              }}
            >
              RANDOMIZE
            </button>
          </div>

          <label className={styles.slider}>
            <span>
              TEMPERATURE <output>{temperature.toFixed(2)}</output>
            </span>
            <input
              aria-label="Field temperature"
              type="range"
              min="0.2"
              max="5"
              step="0.01"
              value={temperature}
              onChange={(event) => {
                sim.setTemperature(Number(event.target.value));
                refresh();
              }}
            />
          </label>

          <label className={styles.slider}>
            <span>
              SWEEPS / TICK <output>{sweeps}</output>
            </span>
            <input
              aria-label="Simulation sweeps per tick"
              type="range"
              min="1"
              max="6"
              step="1"
              value={sweeps}
              onChange={(event) => setSweeps(Number(event.target.value))}
            />
          </label>

          <div className={styles.shockRow}>
            <button
              type="button"
              onClick={() => {
                sim.quench();
                refresh();
              }}
            >
              ❄ QUENCH
            </button>
            <button
              type="button"
              onClick={() => {
                sim.heatShock();
                refresh();
              }}
            >
              🔥 HEAT SHOCK
            </button>
          </div>

          <div className={styles.meterBlock}>
            <span>FLOW ×{(1 + Math.floor(flow * 7)).toFixed(0)}</span>
            <div className={styles.meter}>
              <i style={{ width: `${flow * 100}%` }} />
            </div>
          </div>
          <div className={styles.meterBlock}>
            <span>HEAT / ENTROPY {Math.round(heat * 100)}%</span>
            <div className={`${styles.meter} ${styles.heatMeter}`}>
              <i style={{ width: `${heat * 100}%` }} />
            </div>
          </div>

          <p className={styles.lesson}>{lesson}</p>

          <Link
            href="/game?mode=3d"
            className={styles.sampleButton}
            onClick={saveSample}
          >
            SEND CORE SAMPLE TO MAIN 3D →
          </Link>

          <div className={styles.labLinks}>
            <a href="/free_energy_field.html" target="_blank" rel="noreferrer">
              STANDALONE ISING FIELD ↗
            </a>
            <a href="/kam_flow.html" target="_blank" rel="noreferrer">
              KAM FLOW STATE ↗
            </a>
            <a
              href="/Black%20Hole%20Slingshot.html"
              target="_blank"
              rel="noreferrer"
            >
              BLACK HOLE SLINGSHOT ↗
            </a>
          </div>
        </aside>
      </div>
    </section>
  );
}
