import { CATALOG, type CatalogItem } from "../play/catalog";

export interface Place extends CatalogItem {
  slug: string;
  district: string;
  /** Position on the island, in metres. */
  x: number;
  z: number;
}

export function slugify(title: string) {
  return title
    .toLowerCase()
    .replace(/→/g, "to")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const SPACING = 11.5;

/** Each catalog section becomes a district: two rows on its own quarter. */
export const PLACES: Place[] = CATALOG.flatMap((section, s) => {
  const angle = -Math.PI / 4 + (s * Math.PI * 2) / CATALOG.length;
  const n = section.items.length;
  // The inner row is short. More than five would lean on the neighbours.
  const front = Math.min(5, Math.ceil(n / 2));
  return section.items.map((item, i) => {
    const row = i < front ? 0 : 1;
    const inRow = row === 0 ? front : n - front;
    const col = (row === 0 ? i : i - front) - (inRow - 1) / 2;
    const radius = 30 + row * 14;
    const a = angle + (col * SPACING) / radius;
    return {
      ...item,
      slug: slugify(item.title),
      district: section.title,
      x: Math.cos(a) * radius,
      z: Math.sin(a) * radius,
    };
  });
});

export const placeBySlug = (slug: string | null) =>
  PLACES.find((p) => p.slug === slug);

const KEY = "world:lit";

export function loadLit(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(
      Array.isArray(saved) ? saved.filter((s) => placeBySlug(s)) : [],
    );
  } catch {
    return new Set();
  }
}

export function saveLit(lit: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(Array.from(lit)));
  } catch {
    // Private browsing: the lights just last for this visit.
  }
}
