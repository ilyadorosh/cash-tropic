export type LogisticsNodeId =
  | "depot"
  | "west"
  | "central"
  | "east"
  | "port"
  | "destination";

export type LogisticsStatus = "ready" | "running" | "paused" | "won" | "lost";

export interface LogisticsNode {
  id: LogisticsNodeId;
  label: string;
  x: number;
  y: number;
}

export interface LogisticsRoute {
  id: string;
  a: LogisticsNodeId;
  b: LogisticsNodeId;
}

export interface LogisticsPackage {
  id: number;
  path: LogisticsNodeId[] | null;
  routeIds: string[];
  segment: number;
  progress: number;
}

export interface LogisticsState {
  routes: LogisticsRoute[];
  packages: LogisticsPackage[];
  nextPackageId: number;
  spawnCredit: number;
  elapsed: number;
  delivered: number;
  score: number;
  temperature: number;
  stability: number;
  status: LogisticsStatus;
}

export interface LogisticsSettings {
  multiplier: number;
  cooling: number;
}

export interface LogisticsPath {
  nodes: LogisticsNodeId[];
  routes: string[];
  seconds: number;
}

export const LOGISTICS_WIDTH = 740;
export const LOGISTICS_HEIGHT = 420;
export const TARGET_DELIVERIES = 30;

export const LOGISTICS_NODES: readonly LogisticsNode[] = [
  { id: "depot", label: "DEPOT", x: 72, y: 238 },
  { id: "west", label: "WEST", x: 232, y: 102 },
  { id: "central", label: "CENTRAL", x: 250, y: 310 },
  { id: "east", label: "EAST", x: 452, y: 112 },
  { id: "port", label: "PORT", x: 462, y: 320 },
  { id: "destination", label: "DESTINATION", x: 666, y: 214 },
];

export const LOGISTICS_ROUTES: readonly LogisticsRoute[] = [
  { id: "depot-west", a: "depot", b: "west" },
  { id: "depot-central", a: "depot", b: "central" },
  { id: "west-central", a: "west", b: "central" },
  { id: "west-east", a: "west", b: "east" },
  { id: "central-east", a: "central", b: "east" },
  { id: "central-port", a: "central", b: "port" },
  { id: "east-port", a: "east", b: "port" },
  { id: "east-destination", a: "east", b: "destination" },
  { id: "port-destination", a: "port", b: "destination" },
];

export const INITIAL_ROUTE_IDS = [
  "depot-central",
  "central-port",
  "port-destination",
] as const;

export const DEFAULT_LOGISTICS_SETTINGS: LogisticsSettings = {
  multiplier: 1.4,
  cooling: 0.45,
};

const cloneRoute = (route: LogisticsRoute): LogisticsRoute => ({ ...route });

export function getLogisticsNode(id: LogisticsNodeId): LogisticsNode {
  const node = LOGISTICS_NODES.find((item) => item.id === id);
  if (!node) throw new Error(`Unknown logistics node: ${id}`);
  return node;
}

export function findLogisticsRoute(
  a: LogisticsNodeId,
  b: LogisticsNodeId,
): LogisticsRoute | null {
  return (
    LOGISTICS_ROUTES.find(
      (route) =>
        (route.a === a && route.b === b) || (route.a === b && route.b === a),
    ) ?? null
  );
}

export function logisticsRouteSeconds(route: LogisticsRoute): number {
  const a = getLogisticsNode(route.a);
  const b = getLogisticsNode(route.b);
  const distance = Math.hypot(a.x - b.x, a.y - b.y);
  return Math.max(1.25, distance / 145);
}

export function createLogisticsState(
  status: LogisticsStatus = "ready",
): LogisticsState {
  return {
    routes: INITIAL_ROUTE_IDS.map((id) => {
      const route = LOGISTICS_ROUTES.find((item) => item.id === id);
      if (!route) throw new Error(`Unknown initial route: ${id}`);
      return cloneRoute(route);
    }),
    packages: [],
    nextPackageId: 1,
    spawnCredit: 0,
    elapsed: 0,
    delivered: 0,
    score: 0,
    temperature: 42,
    stability: 100,
    status,
  };
}

export function getLogisticsRouteLoads(
  packages: readonly LogisticsPackage[],
): Record<string, number> {
  const loads: Record<string, number> = {};
  for (const item of packages) {
    if (!item.path) continue;
    const routeId = item.routeIds[item.segment];
    if (!routeId) continue;
    loads[routeId] = (loads[routeId] ?? 0) + 1;
  }
  return loads;
}

export function findLogisticsPath(
  routes: readonly LogisticsRoute[],
  loads: Record<string, number> = {},
  start: LogisticsNodeId = "depot",
  end: LogisticsNodeId = "destination",
): LogisticsPath | null {
  const distances = new Map<LogisticsNodeId, number>([[start, 0]]);
  const previous = new Map<
    LogisticsNodeId,
    { node: LogisticsNodeId; route: LogisticsRoute }
  >();
  const visited = new Set<LogisticsNodeId>();

  while (visited.size < LOGISTICS_NODES.length) {
    let current: LogisticsNodeId | null = null;
    let currentDistance = Number.POSITIVE_INFINITY;

    for (const [node, distance] of distances) {
      if (!visited.has(node) && distance < currentDistance) {
        current = node;
        currentDistance = distance;
      }
    }

    if (!current) break;
    if (current === end) break;
    visited.add(current);

    for (const route of routes) {
      const neighbor =
        route.a === current ? route.b : route.b === current ? route.a : null;
      if (!neighbor || visited.has(neighbor)) continue;

      const congestion = Math.min(2, (loads[route.id] ?? 0) * 0.12);
      const candidate =
        currentDistance + logisticsRouteSeconds(route) * (1 + congestion);
      if (candidate >= (distances.get(neighbor) ?? Number.POSITIVE_INFINITY)) {
        continue;
      }

      distances.set(neighbor, candidate);
      previous.set(neighbor, { node: current, route });
    }
  }

  const seconds = distances.get(end);
  if (seconds === undefined) return null;

  const nodes: LogisticsNodeId[] = [end];
  const routeIds: string[] = [];
  let cursor = end;

  while (cursor !== start) {
    const step = previous.get(cursor);
    if (!step) return null;
    routeIds.unshift(step.route.id);
    nodes.unshift(step.node);
    cursor = step.node;
  }

  return { nodes, routes: routeIds, seconds };
}

function reroutePackages(state: LogisticsState): LogisticsPackage[] {
  const loads = getLogisticsRouteLoads(state.packages);

  return state.packages.map((item) => {
    const start = item.path?.[item.segment] ?? "depot";
    const path = findLogisticsPath(state.routes, loads, start);
    if (!path) {
      return { ...item, path: null, routeIds: [], segment: 0, progress: 0 };
    }
    return {
      ...item,
      path: path.nodes,
      routeIds: path.routes,
      segment: 0,
      progress: 0,
    };
  });
}

export function toggleLogisticsRoute(
  state: LogisticsState,
  a: LogisticsNodeId,
  b: LogisticsNodeId,
): LogisticsState {
  const route = findLogisticsRoute(a, b);
  if (!route || a === b) return state;

  const exists = state.routes.some((item) => item.id === route.id);
  const next: LogisticsState = {
    ...state,
    routes: exists
      ? state.routes.filter((item) => item.id !== route.id)
      : [...state.routes, cloneRoute(route)],
  };

  return { ...next, packages: reroutePackages(next) };
}

function makePackage(
  id: number,
  routes: readonly LogisticsRoute[],
  loads: Record<string, number>,
): LogisticsPackage {
  const path = findLogisticsPath(routes, loads);
  return {
    id,
    path: path?.nodes ?? null,
    routeIds: path?.routes ?? [],
    segment: 0,
    progress: 0,
  };
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function stepLogistics(
  state: LogisticsState,
  settings: LogisticsSettings,
  dt: number,
): LogisticsState {
  if (state.status !== "running" || dt <= 0) return state;

  const delta = Math.min(dt, 0.25);
  const multiplier = clamp(settings.multiplier, 1, 3);
  const cooling = clamp(settings.cooling, 0, 1);
  const packages = state.packages.map((item) => ({ ...item }));
  const loads = getLogisticsRouteLoads(packages);
  let nextPackageId = state.nextPackageId;
  let spawnCredit = state.spawnCredit + delta * (0.45 + multiplier * 0.65);

  while (spawnCredit >= 1 && packages.length < 30) {
    spawnCredit -= 1;
    const item = makePackage(nextPackageId, state.routes, loads);
    nextPackageId += 1;
    packages.push(item);
    if (item.routeIds[0]) {
      loads[item.routeIds[0]] = (loads[item.routeIds[0]] ?? 0) + 1;
    }
  }

  let delivered = state.delivered;
  let score = state.score;
  const moving: LogisticsPackage[] = [];

  for (const item of packages) {
    if (!item.path) {
      const path = findLogisticsPath(state.routes, loads);
      if (!path) {
        moving.push(item);
        continue;
      }
      item.path = path.nodes;
      item.routeIds = path.routes;
      item.segment = 0;
      item.progress = 0;
    }

    let travel = delta * multiplier;
    let arrived = false;

    while (item.path && item.segment < item.routeIds.length) {
      const routeId = item.routeIds[item.segment];
      const route = state.routes.find((candidate) => candidate.id === routeId);
      if (!route) {
        item.path = null;
        item.routeIds = [];
        item.segment = 0;
        item.progress = 0;
        break;
      }

      const congestion = Math.min(0.75, (loads[routeId] ?? 0) * 0.055);
      travel *= 1 - congestion;
      const required = logisticsRouteSeconds(route) - item.progress;

      if (travel < required) {
        item.progress += travel;
        travel = 0;
        break;
      }

      travel -= required;
      item.progress = 0;
      item.segment += 1;

      if (item.segment >= item.routeIds.length) {
        delivered += 1;
        score += Math.round(100 * multiplier * (1 - cooling * 0.35));
        arrived = true;
        break;
      }

      travel /= 1 - congestion;
    }

    if (!arrived) moving.push(item);
  }

  const totalLoad = Object.values(getLogisticsRouteLoads(moving)).reduce(
    (sum, load) => sum + load,
    0,
  );
  const targetTemperature =
    32 + multiplier * multiplier * 18 + totalLoad * 2.8 - cooling * 38;
  const temperature = clamp(
    state.temperature +
      (targetTemperature - state.temperature) * Math.min(1, delta * 0.35),
    20,
    240,
  );

  let stability = state.stability;
  if (temperature > 88) {
    stability -= (temperature - 88) * 0.12 * multiplier * delta;
  } else {
    stability += 2.5 * delta;
  }
  stability = clamp(stability, 0, 100);

  const status: LogisticsStatus =
    stability <= 0
      ? "lost"
      : delivered >= TARGET_DELIVERIES
        ? "won"
        : "running";

  return {
    ...state,
    packages: moving,
    nextPackageId,
    spawnCredit,
    elapsed: state.elapsed + delta,
    delivered,
    score,
    temperature,
    stability,
    status,
  };
}

export function getLogisticsPackagePosition(item: LogisticsPackage): {
  x: number;
  y: number;
} {
  if (!item.path) {
    const depot = getLogisticsNode("depot");
    return {
      x: depot.x - 18 - (item.id % 4) * 7,
      y: depot.y + 22 + (Math.floor(item.id / 4) % 3) * 7,
    };
  }

  const routeId = item.routeIds[item.segment];
  const route = LOGISTICS_ROUTES.find((candidate) => candidate.id === routeId);
  if (!route) return getLogisticsNode(item.path[item.segment] ?? "depot");

  const from = getLogisticsNode(item.path[item.segment]);
  const to = getLogisticsNode(item.path[item.segment + 1]);
  const progress = clamp(item.progress / logisticsRouteSeconds(route), 0, 1);

  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
  };
}
