/** Names on a map, so that none of them lies on another one. */
export interface Spot {
  /** In pixels, from the top left of the map. */
  x: number;
  y: number;
  /** How long its name is. Nothing: it only takes up room. */
  wide?: number;
}
export type Side = "right" | "left" | "below" | "above";
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const HIGH = 12;
const GAP = 6;
const SIDES: Side[] = ["right", "left", "below", "above"];
const where = ({ x, y, wide = 0 }: Spot, side: Side): Box => {
  const [x0, y0] = {
    right: [x + GAP, y - HIGH / 2],
    left: [x - GAP - wide, y - HIGH / 2],
    below: [x - wide / 2, y + GAP - 1],
    above: [x - wide / 2, y - GAP - HIGH + 1],
  }[side];
  return { x0, y0, x1: x0 + wide, y1: y0 + HIGH };
};
const meet = (a: Box, b: Box) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * On which side of its dot each name goes. The first ones choose first. Where
 * there is no room at all, there is no name: your finger still says it.
 */
export function lay(
  spots: Spot[],
  width: number,
  height: number,
  dot = 5,
): Array<Side | null> {
  const taken: Box[] = spots.map(({ x, y, wide }) => {
    // What has no name is a round sign, and a little larger.
    const r = wide ? dot / 2 : 10;
    return { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
  });
  return spots.map((s, i) => {
    if (!s.wide) return null;
    const side = SIDES.find((q) => {
      const b = where(s, q);
      return (
        b.x0 > 1 &&
        b.y0 > 1 &&
        b.x1 < width - 1 &&
        b.y1 < height - 1 &&
        !taken.some((t, k) => k !== i && meet(b, t))
      );
    });
    if (side) taken.push(where(s, side));
    return side ?? null;
  });
}

type Dot = readonly [x: number, y: number];
/**
 * Signs that would hide each other step aside, just as far as they have to. The
 * first ones, the firm ones, only look at each other. All after them also keep
 * off the places: whoever taps on one of those wants to go there.
 */
export function apart(
  spots: Dot[],
  gap: number,
  places: Dot[] = [],
  firm = 0,
): Array<[x: number, y: number]> {
  const out: Array<[number, number]> = [];
  const near = (x: number, y: number, list: readonly Dot[], far: number) =>
    list.some(([a, b]) => Math.hypot(a - x, b - y) < far);
  spots.forEach(([x, y], i) => {
    const off = i < firm ? [] : places;
    const free = (a: number, b: number) =>
      !near(a, b, out, gap) && !near(a, b, off, gap * 0.76);
    // Around where it belongs, a little further out each time.
    for (let n = 0; ; n++) {
      const turn = n * 2.4;
      const far = n ? 3 + Math.sqrt(n) * 4.4 : 0;
      const at: [number, number] = [
        x + Math.cos(turn) * far,
        y + Math.sin(turn) * far,
      ];
      if (n < 160 && !free(...at)) continue;
      return out.push(at);
    }
  });
  return out;
}
