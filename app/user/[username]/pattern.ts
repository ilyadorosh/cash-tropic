/**
 * Every name grows its own cloth: the letters pick a rule and a first row, and
 * a one-dimensional cellular automaton weaves the rest. The same name always
 * gives the same cloth, so nobody has to upload a face.
 */
const RULES = [18, 22, 26, 60, 90, 105, 126, 146, 150, 182];

const seed = (name: string) => {
  let h = 2166136261;
  for (const c of name.normalize("NFC").toLowerCase())
    h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
};

export function weave(name: string, size = 25) {
  const h = seed(name);
  const rule = RULES[h % RULES.length];
  const half = Math.floor(size / 2);
  let row = Array.from({ length: size }, (_, x) =>
    Number(x === half || ((h >>> (8 + (Math.abs(x - half) % 11))) & 1) === 1),
  );
  const rows = [row];
  while (rows.length < size) {
    const was = row;
    const next = was.map((c, x) => {
      const l = was[(x + size - 1) % size];
      const r = was[(x + 1) % size];
      return (rule >> (l * 4 + c * 2 + r)) & 1;
    });
    // An empty row would stay empty for ever, so a new thread is pulled in.
    if (!next.some(Boolean)) next[half] = 1;
    row = next;
    rows.push(row);
  }
  return { rows, hue: h % 360 };
}
