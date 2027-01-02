/**
 * SHA-256, from any text or data to 32 bytes. Change one bit, and about half of
 * them are different. Its numbers come from the first primes, so that nobody can
 * hide anything in them.
 */
const PRIMES = (() => {
  const all: number[] = [];
  for (let n = 2; all.length < 64; n++)
    if (all.every((p) => n % p)) all.push(n);
  return all;
})();
/** The first 32 bits behind the point. */
const behind = (v: number) => ((v - Math.floor(v)) * 2 ** 32) >>> 0;
const K = PRIMES.map((p) => behind(Math.cbrt(p)));
const START = PRIMES.slice(0, 8).map((p) => behind(Math.sqrt(p)));
const turn = (v: number, by: number) => (v >>> by) | (v << (32 - by));

export function sha256(data: Uint8Array): Uint8Array {
  const all = new Uint8Array((((data.length + 8) >> 6) + 1) * 64);
  all.set(data);
  all[data.length] = 0x80;
  const view = new DataView(all.buffer);
  view.setUint32(all.length - 4, data.length * 8);
  const sum = Uint32Array.from(START);
  const w = new Uint32Array(64);
  for (let at = 0; at < all.length; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4);
    for (let i = 16; i < 64; i++) {
      const [p, q] = [w[i - 15], w[i - 2]];
      const s0 = turn(p, 7) ^ turn(p, 18) ^ (p >>> 3);
      const s1 = turn(q, 17) ^ turn(q, 19) ^ (q >>> 10);
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    let [a, b, c, d, e, f, g, h] = Array.from(sum);
    for (let i = 0; i < 64; i++) {
      const s1 = turn(e, 6) ^ turn(e, 11) ^ turn(e, 25);
      const one = (h + s1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const s0 = turn(a, 2) ^ turn(a, 13) ^ turn(a, 22);
      const two = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [a, b, c, d, e, f, g, h] = [
        (one + two) | 0,
        a,
        b,
        c,
        (d + one) | 0,
        e,
        f,
        g,
      ];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => (sum[i] += v));
  }
  const out = new Uint8Array(32);
  const to = new DataView(out.buffer);
  sum.forEach((v, i) => to.setUint32(i * 4, v));
  return out;
}
export const hex = (data: Uint8Array) =>
  Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("");

/** Bitcoin does it twice. */
export const twice = (data: Uint8Array) => sha256(sha256(data));
/**
 * Two and two become one, until there is only the root. If one is left over, it
 * counts twice, as in Bitcoin. The first row is the root, the last are the leaves.
 */
export function hashTree(leaves: Uint8Array[]) {
  const rows = [leaves];
  while (rows[0].length > 1) {
    const row = rows[0];
    const next: Uint8Array[] = [];
    for (let i = 0; i < row.length; i += 2) {
      const both = new Uint8Array(64);
      both.set(row[i]);
      both.set(row[i + 1] ?? row[i], 32);
      next.push(twice(both));
    }
    rows.unshift(next);
  }
  return rows;
}
