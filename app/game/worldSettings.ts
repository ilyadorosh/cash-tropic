export const OSM_STORAGE_KEY = "cash-tropic:osm-enabled";

export interface WorldSettings {
  playerScale: number;
  pedestrianScale: number;
  vehicleScale: number;
  pedestrianCount: number;
  softTraffic: boolean;
  traffic: {
    maxVehicles: number;
    initialVehicles: number;
    populationBase: number;
    vehicleScale: number;
  };
}

export function parseOsmQuery(search: string): boolean | null {
  const value = new URLSearchParams(search).get("osm");
  if (value === "1") return true;
  if (value === "0") return false;
  return null;
}

export function readOsmPreference(
  search: string,
  storedValue: string | null,
): boolean {
  return parseOsmQuery(search) ?? storedValue === "1";
}

export function getWorldSettings(
  osmEnabled: boolean,
  lowPower: boolean,
): WorldSettings {
  if (osmEnabled) {
    return {
      playerScale: 1,
      pedestrianScale: 1,
      vehicleScale: 1,
      pedestrianCount: lowPower ? 22 : 36,
      softTraffic: false,
      traffic: {
        maxVehicles: 32,
        initialVehicles: 6,
        populationBase: 14,
        vehicleScale: 1,
      },
    };
  }

  return {
    playerScale: 0.72,
    pedestrianScale: 0.72,
    vehicleScale: 0.8,
    pedestrianCount: lowPower ? 34 : 54,
    softTraffic: true,
    traffic: {
      maxVehicles: lowPower ? 36 : 48,
      initialVehicles: lowPower ? 10 : 14,
      populationBase: lowPower ? 18 : 24,
      vehicleScale: 0.8,
    },
  };
}

export interface MapWorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const OSM_MAP_WORLD: MapWorldBounds = {
  minX: -2400,
  maxX: 3200,
  minZ: -4200,
  maxZ: 800,
};

export const CURATED_MAP_WORLD: MapWorldBounds = {
  minX: -340,
  maxX: 400,
  minZ: -380,
  maxZ: 380,
};

export function getMapWorld(
  osmEnabled: boolean,
  fullRegion: boolean,
  spawn: { x: number; z: number },
): MapWorldBounds {
  if (!osmEnabled) return CURATED_MAP_WORLD;
  if (fullRegion) return OSM_MAP_WORLD;
  const radius = 160;
  return {
    minX: spawn.x - radius,
    maxX: spawn.x + radius,
    minZ: spawn.z - radius,
    maxZ: spawn.z + radius,
  };
}
