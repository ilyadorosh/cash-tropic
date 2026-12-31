import {
  AIR,
  CONCRETE,
  GLASS,
  type Piece,
  piece,
  ROOF,
  STEEL,
  WOOD,
} from "../engine/matter";

/** What the lifter can carry in from the start. */
export const PIECES: Array<{ name: string; piece: Piece }> = [
  {
    name: "Floor",
    // One storey with glass all around. Put them on top of each other.
    piece: piece(14, 6, 14, (x, y, z) => {
      const edge = x === 0 || z === 0 || x === 13 || z === 13;
      if (y === 5) return CONCRETE;
      const post =
        (x % 13 === 0 || x === 6 || x === 7) &&
        (z % 13 === 0 || z === 6 || z === 7);
      if (post) return STEEL;
      return edge ? GLASS : AIR;
    }),
  },
  {
    name: "Bridge",
    piece: piece(48, 7, 10, (x, y, z) => {
      if (y === 3) return CONCRETE;
      const rail = z === 0 || z === 9;
      if (rail && y === 6) return STEEL;
      if (rail && y > 3) return x % 6 === 0 ? STEEL : AIR;
      // An arch below, so it looks as if it carried something.
      if (rail && y < 3)
        return Math.abs(x - 23.5) > 23 - (3 - y) * 5 ? STEEL : AIR;
      return AIR;
    }),
  },
  {
    name: "Wall",
    piece: piece(32, 14, 5, (_, y, z) =>
      z >= 2 - (13 - y) / 5 ? CONCRETE : AIR,
    ),
  },
  {
    name: "House",
    piece: piece(9, 10, 11, (x, y, z) => {
      const roof = y - 5;
      if (roof >= 0) return x >= roof && x <= 8 - roof ? ROOF : AIR;
      const edge = x === 0 || x === 8 || z === 0 || z === 10;
      if (!edge) return y === 0 ? WOOD : AIR;
      return y > 1 && y < 4 && (x + z) % 3 === 0 ? GLASS : CONCRETE;
    }),
  },
];
