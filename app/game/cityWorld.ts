import { parseFieldSample, type FieldSample } from "./fieldModel";
import { COM, GH, GW, IND, RES, ROAD, type Logistics } from "./Logistics";
import type { Building, GameMap, Position, Road, Zone } from "./types";

export const WORLD_PACKET_KEY = "cash-tropic:world-packet";
export const SIMCITY_CELL_SIZE = 40;
export const SIMCITY_ROAD_WIDTH = 26;

export interface CityWorld {
  version: 1;
  map: GameMap;
  buildings: Building[];
}

export interface WorldPacket {
  version: 1;
  city?: CityWorld;
  field?: FieldSample;
}

const cellCenter = (index: number): Position => ({
  x: ((index % GW) + 0.5) * SIMCITY_CELL_SIZE,
  y: (Math.floor(index / GW) + 0.5) * SIMCITY_CELL_SIZE,
});

const zoneForKind = (sim: Logistics, kind: number): Zone | null => {
  const indices: number[] = [];
  for (let index = 0; index < sim.tiles.length; index += 1) {
    if (sim.tiles[index] === kind) indices.push(index);
  }
  if (!indices.length) return null;

  const xs = indices.map((index) => index % GW);
  const ys = indices.map((index) => Math.floor(index / GW));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const content = {
    [RES]: {
      id: "zone-suedstadt",
      name: "Südstadt // Homes",
      type: "suedstadt",
      color: "#4cc38a",
      description: "Homes supply workers for the local economy.",
    },
    [COM]: {
      id: "zone-innenstadt",
      name: "Altstadt // Shops",
      type: "innenstadt",
      color: "#4aa3ff",
      description: "Shops create demand for factory deliveries.",
    },
    [IND]: {
      id: "zone-gostenhof",
      name: "Hafen // Industry",
      type: "gostenhof",
      color: "#f5c542",
      description: "Factories produce crates for connected shops.",
    },
  }[kind];

  if (!content) return null;
  return {
    ...content,
    type: content.type as Zone["type"],
    bounds: {
      minX: minX * SIMCITY_CELL_SIZE,
      minY: minY * SIMCITY_CELL_SIZE,
      maxX: (maxX + 1) * SIMCITY_CELL_SIZE,
      maxY: (maxY + 1) * SIMCITY_CELL_SIZE,
    },
  };
};

const buildRoads = (sim: Logistics): Road[] => {
  const roads: Road[] = [];

  for (let y = 0; y < GH; y += 1) {
    let x = 0;
    while (x < GW) {
      if (sim.tiles[y * GW + x] !== ROAD) {
        x += 1;
        continue;
      }
      const start = x;
      while (x + 1 < GW && sim.tiles[y * GW + x + 1] === ROAD) x += 1;
      const end = x;
      const centers = Array.from({ length: end - start + 1 }, (_, offset) =>
        cellCenter(y * GW + start + offset),
      );
      const points =
        centers.length === 1
          ? [
              { x: centers[0].x - SIMCITY_CELL_SIZE / 2, y: centers[0].y },
              centers[0],
              { x: centers[0].x + SIMCITY_CELL_SIZE / 2, y: centers[0].y },
            ]
          : centers;
      roads.push({
        id: `road-h-${y}-${start}`,
        type: "nebenstrasse",
        name: `East-west flow ${y + 1}:${start + 1}`,
        width: SIMCITY_ROAD_WIDTH,
        points,
      });
      x += 1;
    }
  }

  for (let x = 0; x < GW; x += 1) {
    let y = 0;
    while (y < GH) {
      if (sim.tiles[y * GW + x] !== ROAD) {
        y += 1;
        continue;
      }
      const start = y;
      while (y + 1 < GH && sim.tiles[(y + 1) * GW + x] === ROAD) y += 1;
      const end = y;
      const centers = Array.from({ length: end - start + 1 }, (_, offset) =>
        cellCenter((start + offset) * GW + x),
      );
      const points =
        centers.length === 1
          ? [
              { x: centers[0].x, y: centers[0].y - SIMCITY_CELL_SIZE / 2 },
              centers[0],
              { x: centers[0].x, y: centers[0].y + SIMCITY_CELL_SIZE / 2 },
            ]
          : centers;
      roads.push({
        id: `road-v-${x}-${start}`,
        type: "nebenstrasse",
        name: `North-south flow ${x + 1}:${start + 1}`,
        width: SIMCITY_ROAD_WIDTH,
        points,
      });
      y += 1;
    }
  }

  return roads;
};

export function simCityToWorld(sim: Logistics): CityWorld {
  const buildings: Building[] = [];

  for (let index = 0; index < sim.tiles.length; index += 1) {
    const kind = sim.tiles[index];
    if (kind !== RES && kind !== COM && kind !== IND) continue;

    const level = sim.level[index];
    const footprint = 26 + level * 4;
    const center = cellCenter(index);
    const x = index % GW;
    const y = Math.floor(index / GW);
    const type = kind === RES ? "house" : kind === COM ? "shop" : "factory";
    const color =
      kind === RES ? "#4cc38a" : kind === COM ? "#4aa3ff" : "#f5c542";
    const label = kind === RES ? "Homes" : kind === COM ? "Shops" : "Factory";

    buildings.push({
      id: `simcity-${x}-${y}`,
      type,
      name: `${label} ${x + 1}:${y + 1} · L${level}`,
      description:
        level === 0
          ? "Zoned and awaiting development."
          : `Level ${level} ${label.toLowerCase()} with ${sim.access(index) ? "road access" : "no road access"}.`,
      position: {
        x: center.x - footprint / 2,
        y: center.y - footprint / 2,
      },
      width: footprint,
      height: footprint,
      color,
      interactable: true,
    });
  }

  const firstRoad = sim.tiles.findIndex((tile) => tile === ROAD);
  const spawnPosition =
    firstRoad >= 0
      ? cellCenter(firstRoad)
      : {
          x: (GW * SIMCITY_CELL_SIZE) / 2,
          y: (GH * SIMCITY_CELL_SIZE) / 2,
        };
  const zones = [
    zoneForKind(sim, RES),
    zoneForKind(sim, COM),
    zoneForKind(sim, IND),
  ];

  return {
    version: 1,
    map: {
      id: "simcity-local-world",
      name: "My SimCity // Playable 3D",
      width: GW * SIMCITY_CELL_SIZE,
      height: GH * SIMCITY_CELL_SIZE,
      zones: zones.filter((zone): zone is Zone => zone !== null),
      roads: buildRoads(sim),
      spawnPosition,
      createdAt: 0,
      updatedAt: sim.t,
    },
    buildings,
  };
}

const validPosition = (value: unknown): value is Position => {
  if (!value || typeof value !== "object") return false;
  const position = value as Partial<Position>;
  return (
    typeof position.x === "number" &&
    Number.isFinite(position.x) &&
    typeof position.y === "number" &&
    Number.isFinite(position.y)
  );
};

export function parseCityWorld(value: string | null): CityWorld | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<CityWorld>;
    const map = parsed.map;
    const buildings = parsed.buildings;
    if (
      parsed.version !== 1 ||
      !map ||
      typeof map.id !== "string" ||
      typeof map.name !== "string" ||
      typeof map.width !== "number" ||
      !Number.isFinite(map.width) ||
      map.width <= 0 ||
      map.width > 10000 ||
      typeof map.height !== "number" ||
      !Number.isFinite(map.height) ||
      map.height <= 0 ||
      map.height > 10000 ||
      !Array.isArray(map.zones) ||
      !Array.isArray(map.roads) ||
      map.roads.length > 5000 ||
      !validPosition(map.spawnPosition) ||
      !Array.isArray(buildings) ||
      buildings.length > 5000
    ) {
      return null;
    }

    for (const road of map.roads) {
      if (
        !road ||
        typeof road.id !== "string" ||
        typeof road.width !== "number" ||
        !Number.isFinite(road.width) ||
        road.width <= 0 ||
        !Array.isArray(road.points) ||
        road.points.length < 2 ||
        road.points.length > 1000 ||
        !road.points.every(validPosition)
      ) {
        return null;
      }
    }

    for (const building of buildings) {
      if (
        !building ||
        typeof building.id !== "string" ||
        typeof building.type !== "string" ||
        !validPosition(building.position) ||
        typeof building.width !== "number" ||
        !Number.isFinite(building.width) ||
        building.width <= 0 ||
        typeof building.height !== "number" ||
        !Number.isFinite(building.height) ||
        building.height <= 0
      ) {
        return null;
      }
    }

    return parsed as CityWorld;
  } catch {
    return null;
  }
}

export function parseWorldPacket(value: string | null): WorldPacket | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<WorldPacket>;
    if (parsed.version !== 1 || !parsed || typeof parsed !== "object") {
      return null;
    }

    const packet: WorldPacket = { version: 1 };
    if (parsed.city !== undefined) {
      const city = parseCityWorld(JSON.stringify(parsed.city));
      if (!city) return null;
      packet.city = city;
    }
    if (parsed.field !== undefined) {
      const field = parseFieldSample(JSON.stringify(parsed.field));
      if (!field) return null;
      packet.field = field;
    }

    return packet.city || packet.field ? packet : null;
  } catch {
    return null;
  }
}

export function mergeWorldPacket(
  current: WorldPacket | null,
  update: Partial<Omit<WorldPacket, "version">>,
): WorldPacket {
  return { version: 1, ...(current ?? {}), ...update };
}
