import { NX, NZ } from "../engine/matter";
import { STOPS } from "./signs";
import { along, createNet, type Net } from "./streets";
import { DISTRICTS, HOMES, VILLAGES } from "./world";

/** Somewhere a link can lead to. Cells from the corner of the world. */
export interface Spotted {
  id: string;
  name: string;
  kind: "city" | "village" | "sight";
  x: number;
  z: number;
}
/** Only the big roads are known here. The streets come with their city. */
let net: Net | undefined;
const roads = () => (net ??= createNet());

export const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ue/g, "u")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

let all: Spotted[] | undefined;
export function everywhere(): Spotted[] {
  if (all) return all;
  const { town, works } = HOMES;
  const list: Array<Omit<Spotted, "id"> & { id?: string }> = [
    { id: "town", name: "Nuremberg", kind: "city", x: 304, z: 189 },
    {
      id: "industry",
      name: "Industrial Bavaria",
      kind: "city",
      x: works.c * NX + 300,
      z: works.r * NZ + 388,
    },
    ...DISTRICTS.map(({ name, at: [x, z] }) => ({
      // The one of the map, and not the small one next to the village.
      name,
      kind: "city" as const,
      x,
      z,
    })),
    ...VILLAGES.flatMap((v) => {
      const path = [...roads().all()].find((p) => p.name === v.way);
      if (!path) return [];
      const { x, z } = along(path, v.from + v.long / 2);
      return [{ name: v.name, kind: "village" as const, x, z }];
    }),
    ...STOPS.map(({ id, name, x, z }) => ({
      id: `town-${id}`,
      name: `${name}, in the small Nuremberg`,
      kind: "sight" as const,
      x: town.c * NX + x,
      z: town.r * NZ + z,
    })),
  ];
  return (all = list.map((p) => ({
    ...p,
    id: p.id ?? plain(p.name),
    x: Math.round(p.x),
    z: Math.round(p.z),
  })));
}

/** As far out as a link may lead. The land goes on, but nothing new comes. */
const FAR = 12_000;
/** "erlangen", "Fürth" or "1470,-1600". */
export function placeOf(text: string): Spotted | null {
  const at = /^\s*(-?\d{1,6})\s*,\s*(-?\d{1,6})\s*$/.exec(text);
  if (at) {
    const [x, z] = [Number(at[1]), Number(at[2])];
    if (Math.max(Math.abs(x), Math.abs(z)) > FAR) return null;
    return { id: `${x},${z}`, name: "A place", kind: "sight", x, z };
  }
  const want = plain(text);
  if (!want) return null;
  const list = everywhere();
  return (
    list.find((p) => plain(p.id) === want || plain(p.name) === want) ??
    list.find((p) => want.length > 2 && plain(p.name).startsWith(want)) ??
    null
  );
}
export const linkTo = (p: Pick<Spotted, "id">) => `/game?mode=earth&to=${p.id}`;

/** How far it is by road, and over which roads. */
export function between(a: Spotted, b: Spotted) {
  const way = roads().way(a.x, a.z, b.x, b.z);
  if (!way) return null;
  const metres = way.reduce((n, l) => n + Math.abs(l.to - l.from) * 2, 0);
  const names = way.map((l) => l.path.name).filter(Boolean);
  return {
    km: Math.round(metres / 100) / 10,
    roads: names.filter((n, i) => n !== names[i - 1]),
  };
}
