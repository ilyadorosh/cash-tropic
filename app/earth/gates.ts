import type { Box } from "../engine/machines";
import { POT } from "./field";
import type { Land } from "./lands";
import { QUARTER, WHEEL } from "./quarter";

/**
 * What you can go into has a yellow arrow over its door, and you walk in, the
 * way you walk into the safe house in Vice City. What there is to do has a pink
 * one. So you find things by going there, and not by reading a menu.
 */
export interface Gate {
  id: "train" | "home" | "soup" | "heart";
  icon: string;
  name: string;
  x: number;
  z: number;
  /** How high above the ground the arrow points down from. */
  up: number;
  /** Where you are when you come out, or when a taxi drops you. */
  out: { x: number; z: number; yaw: number };
}

/** The first house on the road from the station. Its front looks north. */
export const HOME = { x: 270.5, z: 229, yaw: Math.PI };

/** So close, and you are in. And so far away it lets go of you again. */
export const IN = 1.35;
export const OUT = 3.2;

export function gatesOf(land: Land): Gate[] {
  const { station: s, arrive } = land;
  const all: Gate[] = [
    {
      id: "train",
      icon: "🚆",
      name: "S-Bahn",
      x: s.x,
      z: s.z,
      up: 4.3,
      out: arrive,
    },
  ];
  if (land.id === "town")
    all.push(
      {
        id: "home",
        icon: "🏠",
        name: "Home",
        x: HOME.x,
        z: HOME.z - 1.5,
        up: 2.3,
        out: { x: HOME.x, z: HOME.z - 5.5, yaw: 0 },
      },
      {
        id: "soup",
        icon: "🥣",
        name: "The soup pot",
        x: POT.x + 0.5,
        z: POT.z - 6.5,
        up: 2.3,
        out: { x: POT.x + 0.5, z: POT.z - 11, yaw: 0 },
      },
      {
        id: "heart",
        icon: "💗",
        name: "One number",
        ...WHEEL,
        up: 3,
        out: { x: WHEEL.x + 3.6, z: WHEEL.z + 2.4, yaw: AHEAD },
      },
    );
  return all;
}

/** From the wheel you look at the middle of what it turns. */
const AHEAD = Math.atan2(QUARTER.x - WHEEL.x, QUARTER.z - WHEEL.z);
/** A wheel like on the first iPod, as high as you are. It turns with yours. */
export function bigWheel(turn: number): Box[] {
  const { y } = QUARTER;
  const [s, c] = [Math.sin(AHEAD), Math.cos(AHEAD)];
  const [x, z] = [WHEEL.x + s * 2.1, WHEEL.z + c * 2.1];
  // A wheel rolls to the front. This one shows you its side.
  const flat = AHEAD - Math.PI / 2;
  const disc = (near: number, r: number, wide: number, ink: number[]) =>
    [
      ...[x - s * near, y + 1.5, z - c * near, wide, r, -60, flat, turn],
      ...ink,
    ] as unknown as Box;
  const mark = [Math.cos(turn) * 0.82, Math.sin(turn) * 0.82];
  return [
    [
      x + s * 0.1,
      y + 0.6,
      z + c * 0.1,
      0.1,
      0.6,
      0.1,
      AHEAD,
      0,
      0.2,
      0.21,
      0.24,
      0,
    ],
    [x, y + 0.06, z, 0.6, 0.06, 0.4, AHEAD, 0, 0.2, 0.21, 0.24, 0],
    disc(0, 1.02, 0.1, [0.93, 0.92, 0.9, 0.06]),
    disc(0.06, 0.4, 0.1, [0.72, 0.72, 0.73, 0.02]),
    [
      ...[
        x - s * 0.13 + c * mark[1],
        y + 1.5 + mark[0],
        z - c * 0.13 - s * mark[1],
      ],
      ...[0.07, 0.07, 0.03, AHEAD, 0, 0.92, 0.2, 0.16, 0.5],
    ] as unknown as Box,
  ];
}

/** Yellow: you can go in there. Pink: there is something to do. Violet: you
 * said on the map that you want to go there. */
export const INKS = {
  gate: [1, 0.72, 0.05],
  todo: [1, 0.16, 0.42],
  place: [0.5, 0.3, 1],
} as const;
export type Ink = keyof typeof INKS;

/** It points down, turns, and hops a little. Far away it gets larger. */
export function arrow(
  x: number,
  y: number,
  z: number,
  far: number,
  time: number,
  ink: Ink,
): Box[] {
  const k = Math.min(7, Math.max(1, far / 26));
  const turn = time * 1.9;
  const low = y + (0.16 + 0.16 * Math.sin(time * 3.1)) * k;
  const [r, g, b] = INKS[ink];
  const part = (wide: number, at: number, high: number): Box =>
    [
      ...[x, low + at * k, z, wide * k, high * k, 0.13 * k, turn, 0],
      ...[r, g, b, 0.5],
    ] as unknown as Box;
  return [
    // The tip, four steps, like everything here.
    ...[0, 1, 2, 3].map((i) => part(0.09 + i * 0.13, 0.09 + i * 0.18, 0.09)),
    part(0.17, 1.06, 0.34),
  ];
}

/** A ring on the ground, around the place where there is something to do. */
export const circle = (
  x: number,
  y: number,
  z: number,
  time: number,
  ink: Ink,
): Box[] => {
  const [r, g, b] = INKS[ink];
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + time * 0.7;
    return [
      ...[x + Math.sin(a) * 1.5, y + 0.05, z + Math.cos(a) * 1.5],
      ...[0.3, 0.05, 0.07, a, 0, r, g, b, 0.6],
    ] as unknown as Box;
  });
};

const WOOD = [0.2, 0.33, 0.3] as const;
const PALE = [0.86, 0.82, 0.74] as const;
/** Your own front door: a frame, a handle, a step, and a lamp over it. */
export function frontDoor(y: number, night: number): Box[] {
  const { x, z } = HOME;
  const [r, g, b] = WOOD;
  const [f, h, k] = PALE;
  const brass = [0.9, 0.62, 0.18];
  return [
    [x, y + 0.95, z - 0.04, 0.44, 0.95, 0.05, 0, 0, r, g, b, 0],
    [x - 0.5, y + 1, z - 0.06, 0.07, 1, 0.08, 0, 0, f, h, k, 0],
    [x + 0.5, y + 1, z - 0.06, 0.07, 1, 0.08, 0, 0, f, h, k, 0],
    [x, y + 1.98, z - 0.06, 0.6, 0.07, 0.1, 0, 0, f, h, k, 0],
    [x, y + 1.5, z - 0.1, 0.22, 0.2, 0.02, 0, 0, 1, 0.74, 0.4, 0.1 + night],
    [x + 0.3, y + 0.92, z - 0.12, 0.05, 0.05, 0.05, 0, 0].concat(
      brass,
      0.1,
    ) as unknown as Box,
    [x, y + 0.03, z - 0.5, 0.7, 0.05, 0.4, 0, 0, 0.5, 0.48, 0.46, 0],
    [x + 0.9, y + 1.75, z - 0.14, 0.12, 0.16, 0.12, 0, 0, 1, 0.7, 0.35].concat(
      0.2 + night * 2,
    ) as unknown as Box,
    // A letter box, because somebody lives here.
    [x - 0.95, y + 1.05, z - 0.1, 0.2, 0.15, 0.08, 0, 0, 0.95, 0.72, 0.08, 0],
  ] as Box[];
}
