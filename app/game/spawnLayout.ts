import type { KenneyCarModel } from "./KenneyCarKit";

export type ParkedSpot = [number, number, number, KenneyCarModel];

export const OSM_SPAWN_POSITION = { x: 725, z: 495 } as const;
export const PLAYER_CAR_OFFSET = { x: 14, z: -6 } as const;

export const NEON_GRID_ORIGIN = { x: 710, z: 380 } as const;

export const OSM_PARKED_SPOTS: ParkedSpot[] = [
  [11.4, -20, 0x992222, "sedan"],
  [16.5, 10, 0x226644, "hatchback-sports"],
];

export const CURATED_PARKED_SPOTS: ParkedSpot[] = [
  [-5, -14, 0x992222, "sedan"],
  [-5, 0, 0x226644, "hatchback-sports"],
  [-5, 14, 0xb8a24a, "suv-luxury"],
];
