"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import styles from "./logistics.module.scss";
import {
  createLogisticsState,
  DEFAULT_LOGISTICS_SETTINGS,
  findLogisticsRoute,
  getLogisticsNode,
  getLogisticsPackagePosition,
  getLogisticsRouteLoads,
  LOGISTICS_HEIGHT,
  LOGISTICS_NODES,
  LOGISTICS_ROUTES,
  LOGISTICS_WIDTH,
  stepLogistics,
  TARGET_DELIVERIES,
  toggleLogisticsRoute,
  type LogisticsNodeId,
  type LogisticsSettings,
  type LogisticsState,
} from "./logisticsModel";

const statusLabels = {
  ready: "READY",
  running: "LIVE",
  paused: "PAUSED",
  won: "CITY STABLE",
  lost: "THERMAL RUNAWAY",
};

function drawGame(
  canvas: HTMLCanvasElement,
  state: LogisticsState,
  selectedNode: LogisticsNodeId | null,
) {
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
    canvas.width / LOGISTICS_WIDTH,
    0,
    0,
    canvas.height / LOGISTICS_HEIGHT,
    0,
    0,
  );
  context.clearRect(0, 0, LOGISTICS_WIDTH, LOGISTICS_HEIGHT);

  const background = context.createLinearGradient(0, 0, 740, 420);
  background.addColorStop(0, "#080d18");
  background.addColorStop(1, "#11102a");
  context.fillStyle = background;
  context.fillRect(0, 0, LOGISTICS_WIDTH, LOGISTICS_HEIGHT);

  context.strokeStyle = "rgba(127, 156, 190, 0.07)";
  context.lineWidth = 1;
  for (let x = 0; x <= LOGISTICS_WIDTH; x += 37) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, LOGISTICS_HEIGHT);
    context.stroke();
  }
  for (let y = 0; y <= LOGISTICS_HEIGHT; y += 35) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(LOGISTICS_WIDTH, y);
    context.stroke();
  }

  const activeRoutes = new Set(state.routes.map((route) => route.id));
  const loads = getLogisticsRouteLoads(state.packages);

  for (const route of LOGISTICS_ROUTES) {
    if (activeRoutes.has(route.id)) continue;
    const a = getLogisticsNode(route.a);
    const b = getLogisticsNode(route.b);
    context.beginPath();
    context.setLineDash([5, 9]);
    context.strokeStyle = "rgba(133, 158, 190, 0.16)";
    context.lineWidth = 2;
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
  }
  context.setLineDash([]);

  for (const route of state.routes) {
    const a = getLogisticsNode(route.a);
    const b = getLogisticsNode(route.b);
    const load = loads[route.id] ?? 0;
    const hot = state.temperature > 88;
    context.beginPath();
    context.strokeStyle = hot
      ? "rgba(255, 94, 125, 0.88)"
      : load > 5
        ? "rgba(255, 184, 107, 0.9)"
        : "rgba(84, 242, 194, 0.82)";
    context.lineWidth = 4 + Math.min(8, load * 1.2);
    context.shadowColor = context.strokeStyle;
    context.shadowBlur = 12;
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
    context.shadowBlur = 0;
  }

  for (const item of state.packages) {
    const position = getLogisticsPackagePosition(item);
    context.beginPath();
    context.fillStyle = item.path ? "#ffd166" : "#ff8c69";
    context.shadowColor = context.fillStyle;
    context.shadowBlur = 9;
    context.arc(position.x, position.y, 4, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
  }

  for (const node of LOGISTICS_NODES) {
    const selected = selectedNode === node.id;
    const destination = node.id === "destination";
    const depot = node.id === "depot";

    if (selected) {
      context.beginPath();
      context.strokeStyle = "#ffffff";
      context.lineWidth = 2;
      context.arc(node.x, node.y, 23, 0, Math.PI * 2);
      context.stroke();
    }

    context.beginPath();
    context.fillStyle = destination ? "#b388ff" : depot ? "#ffd166" : "#101c2d";
    context.strokeStyle = destination
      ? "#d7c2ff"
      : depot
        ? "#fff0b3"
        : "#54f2c2";
    context.lineWidth = 3;
    context.shadowColor = context.strokeStyle;
    context.shadowBlur = selected ? 22 : 12;
    context.arc(node.x, node.y, destination ? 15 : 13, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.shadowBlur = 0;

    context.fillStyle = "#dce8f5";
    context.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    context.textAlign = "center";
    context.fillText(node.label, node.x, node.y + 31);
  }

  context.fillStyle = "rgba(220, 232, 245, 0.58)";
  context.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  context.textAlign = "left";
  context.fillText(
    `${state.packages.length} ACTIVE PACKAGES // ${state.routes.length} ROUTES`,
    18,
    25,
  );
}

export default function LogisticsGame() {
  const [game, setGame] = useState<LogisticsState>(() =>
    createLogisticsState(),
  );
  const [settings, setSettings] = useState<LogisticsSettings>({
    ...DEFAULT_LOGISTICS_SETTINGS,
  });
  const [selectedNode, setSelectedNode] = useState<LogisticsNodeId | null>(
    null,
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef(game);
  const settingsRef = useRef(settings);
  const selectedNodeRef = useRef(selectedNode);

  settingsRef.current = settings;
  selectedNodeRef.current = selectedNode;

  const updateGame = (next: LogisticsState) => {
    gameRef.current = next;
    setGame(next);
  };

  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    let accumulator = 0;

    const animate = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - previous) / 1000));
      previous = now;

      if (gameRef.current.status === "running") {
        accumulator += dt;
        if (accumulator >= 0.05) {
          const next = stepLogistics(
            gameRef.current,
            settingsRef.current,
            accumulator,
          );
          accumulator = 0;
          gameRef.current = next;
          setGame(next);
        }
      } else {
        accumulator = 0;
      }

      if (canvasRef.current) {
        drawGame(canvasRef.current, gameRef.current, selectedNodeRef.current);
      }
      frame = requestAnimationFrame(animate);
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);

  const toggleNodes = (a: LogisticsNodeId, b: LogisticsNodeId) => {
    updateGame(toggleLogisticsRoute(gameRef.current, a, b));
    setSelectedNode(null);
  };

  const handleCanvasClick = (event: ReactMouseEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * LOGISTICS_WIDTH;
    const y = ((event.clientY - bounds.top) / bounds.height) * LOGISTICS_HEIGHT;
    const node = LOGISTICS_NODES.find(
      (item) => Math.hypot(item.x - x, item.y - y) <= 30,
    );

    if (!node) {
      setSelectedNode(null);
      return;
    }
    if (!selectedNode) {
      setSelectedNode(node.id);
      return;
    }
    if (selectedNode === node.id) {
      setSelectedNode(null);
      return;
    }

    const route = findLogisticsRoute(selectedNode, node.id);
    if (!route) {
      setSelectedNode(node.id);
      return;
    }
    toggleNodes(selectedNode, node.id);
  };

  const toggleRunning = () => {
    const current = gameRef.current;
    if (current.status === "won" || current.status === "lost") return;
    updateGame({
      ...current,
      status: current.status === "running" ? "paused" : "running",
    });
  };

  const reset = () => {
    const next = createLogisticsState("running");
    settingsRef.current = { ...DEFAULT_LOGISTICS_SETTINGS };
    setSettings({ ...DEFAULT_LOGISTICS_SETTINGS });
    setSelectedNode(null);
    updateGame(next);
  };

  const updateSettings = (next: LogisticsSettings) => {
    settingsRef.current = next;
    setSettings(next);
  };

  const activeRoutes = new Set(game.routes.map((route) => route.id));
  const loads = getLogisticsRouteLoads(game.packages);
  const throughput = game.elapsed > 0 ? game.delivered / game.elapsed : 0;
  const finished = game.status === "won" || game.status === "lost";
  const runLabel =
    game.status === "running"
      ? "PAUSE"
      : game.status === "paused"
        ? "RESUME"
        : "START RUN";

  return (
    <section className={styles.root}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>LOGISTICS // OVERCLOCK LAB</div>
          <h1>OVERCLOCKED CITY</h1>
          <p>Route the flow. Push the clock. Keep the city stable.</p>
        </div>
        <div
          className={`${styles.status} ${styles[game.status]}`}
          aria-live="polite"
        >
          <span />
          {statusLabels[game.status]}
        </div>
      </header>

      <div className={styles.metrics}>
        <div className={styles.metric}>
          <span>CLOCK</span>
          <strong>{settings.multiplier.toFixed(1)}×</strong>
        </div>
        <div className={styles.metric}>
          <span>THROUGHPUT</span>
          <strong>{throughput.toFixed(2)}</strong>
          <small>pkg/s</small>
        </div>
        <div
          className={`${styles.metric} ${game.temperature > 88 ? styles.hot : ""}`}
        >
          <span>TEMPERATURE</span>
          <strong>{Math.round(game.temperature)}°</strong>
        </div>
        <div className={styles.metric}>
          <span>STABILITY</span>
          <strong>{Math.round(game.stability)}%</strong>
        </div>
        <div className={styles.metric}>
          <span>DELIVERED</span>
          <strong>
            {game.delivered}/{TARGET_DELIVERIES}
          </strong>
        </div>
        <div className={styles.metric}>
          <span>SCORE</span>
          <strong>{game.score.toLocaleString("en-US")}</strong>
        </div>
      </div>

      <div className={styles.layout}>
        <div
          className={`${styles.canvasFrame} ${game.temperature > 88 ? styles.danger : ""}`}
        >
          <canvas
            ref={canvasRef}
            className={styles.canvas}
            aria-label="Interactive logistics map. Tap two nodes to toggle a route, or use the route buttons."
            onClick={handleCanvasClick}
          />
          <div className={styles.canvasHint}>
            {selectedNode
              ? `${getLogisticsNode(selectedNode).label} SELECTED // TAP A CONNECTED NODE`
              : "TAP TWO NODES TO TOGGLE A ROUTE"}
          </div>
          {finished ? (
            <div className={styles.overlay} role="status">
              <div className={styles.resultCard}>
                <span>
                  {game.status === "won" ? "RUN COMPLETE" : "SYSTEM FAILURE"}
                </span>
                <h2>
                  {game.status === "won" ? "FLOW OPTIMIZED" : "THERMAL RUNAWAY"}
                </h2>
                <p>
                  {game.delivered} deliveries //{" "}
                  {game.score.toLocaleString("en-US")} points
                </p>
                <button type="button" onClick={reset}>
                  RUN IT AGAIN
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <aside className={styles.controls}>
          <div className={styles.runButtons}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={toggleRunning}
              disabled={finished}
            >
              {runLabel}
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={reset}
            >
              RESET
            </button>
          </div>

          <label className={styles.sliderLabel}>
            <span>
              OVERCLOCK <output>{settings.multiplier.toFixed(1)}×</output>
            </span>
            <input
              aria-label="Overclock multiplier"
              type="range"
              min="1"
              max="3"
              step="0.1"
              value={settings.multiplier}
              onChange={(event) =>
                updateSettings({
                  ...settings,
                  multiplier: Number(event.target.value),
                })
              }
            />
            <small>Higher throughput. Higher heat. Higher score.</small>
          </label>

          <label className={styles.sliderLabel}>
            <span>
              COOLING <output>{Math.round(settings.cooling * 100)}%</output>
            </span>
            <input
              aria-label="Cooling power"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.cooling}
              onChange={(event) =>
                updateSettings({
                  ...settings,
                  cooling: Number(event.target.value),
                })
              }
            />
            <small>More stability, but a small score penalty.</small>
          </label>

          <div className={styles.meterBlock}>
            <span>STABILITY</span>
            <div className={styles.meter}>
              <i style={{ width: `${game.stability}%` }} />
            </div>
          </div>

          <div className={styles.routeHeading}>
            <span>ROUTE MATRIX</span>
            <small>Tap to add / remove</small>
          </div>
          <div className={styles.routeGrid}>
            {LOGISTICS_ROUTES.map((route) => {
              const active = activeRoutes.has(route.id);
              return (
                <button
                  key={route.id}
                  type="button"
                  className={`${styles.routeButton} ${active ? styles.activeRoute : ""}`}
                  aria-pressed={active}
                  onClick={() => toggleNodes(route.a, route.b)}
                >
                  <span>
                    {getLogisticsNode(route.a).label} ↔{" "}
                    {getLogisticsNode(route.b).label}
                  </span>
                  <small>
                    {active ? `${loads[route.id] ?? 0} LOAD` : "OFFLINE"}
                  </small>
                </button>
              );
            })}
          </div>

          <p className={styles.instructions}>
            Deliver {TARGET_DELIVERIES} packages. Editing routes reroutes active
            packages. Above 88°, stability starts falling.
          </p>
        </aside>
      </div>
    </section>
  );
}
