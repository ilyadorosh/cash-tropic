/* Every picture of the soup, as little SVGs. They are strings and not JSX, so
   that the same drawing works on a button, in the pot and in the cell. */

import { NEEDS, type Need } from "./body";

const INK = "#181410";

const svg = (w: number, h: number, body: string, box = `0 0 ${w} ${h}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w * 3}" height="${h * 3}" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const url = (s: string) => "data:image/svg+xml," + encodeURIComponent(s);

/** A coloured line with an ink edge: stems, stalks, tails. */
const line = (d: string, c: string, w = 4) =>
  `<path d="${d}" stroke-width="${w + 4.5}"/><path d="${d}" stroke="${c}" stroke-width="${w}"/>`;
const shape = (d: string, c: string, more = "") =>
  `<path d="${d}" fill="${c}"${more}/>`;
const dot = (x: number, y: number, r: number, c: string, more = "") =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"${more}/>`;
/** Thin lines inside a shape. */
const thin = (d: string, c = INK, w = 1.8, o = 0.55) =>
  `<path d="${d}" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
const shine = (d: string, w = 3) =>
  `<path d="${d}" stroke="#fff" stroke-width="${w}" opacity=".6"/>`;
const NO = ' stroke="none"';

// ───────────────────────────── plants ─────────────────────────────

const VEG: Record<string, string> = {
  carrot:
    line(
      "M33 21Q24 14 21 5M33 21Q33 11 34 3M33 21Q43 14 47 7",
      "#4fa83d",
      3.6,
    ) +
    shape("M21 25Q33 15 45 25Q44 45 33 61Q22 45 21 25Z", "#ff8a24") +
    thin("M22 32h8M36 38h7M25 44h7M34 50h4") +
    shine("M27 27Q27 34 29 39", 2.6),
  beet:
    line("M31 22Q25 14 17 9M33 22Q34 12 34 4M35 22Q42 14 50 10", "#c2305c", 3) +
    shape("M17 9Q7 6 8 15Q14 18 20 12Z", "#3f9a45") +
    shape("M34 4Q26 5 29 13Q36 15 38 8Q38 4 34 4Z", "#4cab50") +
    shape("M50 10Q59 7 57 16Q51 19 46 13Z", "#3f9a45") +
    shape(
      "M33 20C50 19 56 33 47 44Q39 52 34 62Q28 52 19 45C9 34 16 20 33 20Z",
      "#a8164a",
    ) +
    thin("M17 37Q32 45 49 36M22 46Q33 51 43 46", "#ffb3cc", 1.8, 0.6) +
    shine("M22 27Q18 31 19 36"),
  potato:
    shape(
      "M9 36C7 19 24 13 38 17C53 19 60 31 54 45C48 58 24 57 15 49Q10 44 9 36Z",
      "#d6a25c",
    ) +
    thin(
      "M20 31q3-3 6 0M38 28q3-3 6 0M30 43q3-3 6 0M45 42q2-2 4 0",
      INK,
      2.2,
      0.7,
    ) +
    dot(16, 40, 1.4, INK, NO) +
    dot(30, 24, 1.3, INK, NO) +
    dot(24, 50, 1.3, INK, NO) +
    shine("M19 23Q24 20 30 20"),
  onion:
    line("M32 14Q31 8 27 4M32 14Q33 8 37 5", "#c9a25a", 2) +
    shape(
      "M32 12Q36 22 45 27C59 35 53 55 32 55C11 55 5 35 19 27Q28 22 32 12Z",
      "#dd9440",
    ) +
    thin("M32 16Q19 33 25 54M32 16Q45 33 39 54M32 18V54", INK, 1.8, 0.4) +
    `<path d="M26 56l-3 5M32 56v6M38 56l3 5" stroke-width="2.2"/>` +
    shine("M15 37Q14 44 19 48"),
  garlic:
    shape(
      "M29 5Q31 5 34 6Q34 18 42 25C57 34 52 56 32 56C12 56 7 34 22 25Q30 18 29 5Z",
      "#fbf4ea",
    ) +
    thin("M31 22Q20 38 26 55M33 22Q44 38 38 55", "#8a4a86", 2.2, 0.9) +
    thin("M16 38Q17 46 21 51M48 38Q47 46 43 51", "#b98ab5", 2, 0.9) +
    `<path d="M27 57l-2 4M32 57v5M37 57l2 4" stroke-width="2"/>`,
  kohlrabi:
    line(
      "M22 29Q18 18 10 12M32 25Q32 14 31 6M42 29Q47 18 54 13",
      "#9fce62",
      3.4,
    ) +
    shape("M10 13Q1 11 4 3Q13 2 14 10Z", "#3f9a45") +
    shape("M31 8Q23 6 27-1Q37-2 37 5Q35 9 31 8Z", "#4cab50") +
    shape("M54 13Q50 6 58 3Q65 8 61 14Z", "#3f9a45") +
    dot(32, 42, 18, "#c4e38c") +
    thin("M18 38q5 3 9 0M37 32q5 2 8-1M34 52q5 2 9-2", "#5f8f3a", 2.2, 0.9) +
    shine("M19 35Q22 29 28 28"),
  celery:
    line("M24 58Q21 36 17 20M32 59V16M40 58Q43 36 48 20", "#b6dc78", 7) +
    thin("M24 54Q21 38 18 24M32 55V22M40 54Q43 38 46 24", "#5f8f3a", 1.6, 0.8) +
    shape(
      "M17 22Q6 21 8 12Q12 9 15 12Q15 4 22 5Q27 10 22 15Q24 21 17 22Z",
      "#55ad45",
    ) +
    shape("M32 18Q23 15 27 8Q29 1 35 3Q41 7 38 13Q37 18 32 18Z", "#67bd52") +
    shape(
      "M48 22Q40 21 42 14Q39 7 46 6Q50 5 51 12Q57 10 58 15Q56 22 48 22Z",
      "#55ad45",
    ),
  cabbage:
    dot(32, 33, 25, "#bfe08a") +
    shape("M32 58C12 58 5 40 10 25Q16 34 26 35Q33 42 32 58Z", "#9ccf66") +
    shape("M32 58C52 58 59 40 54 25Q48 34 38 35Q31 42 32 58Z", "#a8d872") +
    thin(
      "M32 57Q22 50 13 33M25 51Q19 50 14 46M22 45Q19 41 19 37",
      "#f4ffe0",
      2,
      0.95,
    ) +
    thin(
      "M32 57Q42 50 51 33M39 51Q45 50 50 46M42 45Q45 41 45 37",
      "#f4ffe0",
      2,
      0.95,
    ) +
    thin("M20 17Q31 24 44 17M32 21V34", "#5f8f3a", 2, 0.7),
  kale:
    shape(
      "M32 50Q25 53 21 48Q14 49 14 42Q7 39 11 32Q5 27 11 22Q8 14 16 13Q17 5 25 8Q32 1 39 8Q47 5 48 13Q56 14 53 22Q59 27 53 32Q57 39 50 42Q50 49 43 48Q39 53 32 50Z",
      "#2f7d4c",
    ) +
    line("M32 61V20", "#cfe8a8", 2.6) +
    thin(
      "M32 40Q23 37 18 30M32 40Q41 37 46 30M32 29Q25 26 21 19M32 29Q39 26 43 19",
      "#cfe8a8",
      2.2,
      0.95,
    ),
  spinach:
    line("M24 60Q24 46 21 32M40 60Q40 46 44 30", "#9fd070", 2.6) +
    shape("M20 42C6 38 6 18 20 6C34 18 34 38 20 42Z", "#3f9a45") +
    shape("M44 42C31 38 31 20 45 10C58 20 58 38 44 42Z", "#52b352") +
    thin(
      "M20 38V14M20 30l-6-5M20 30l6-5M20 22l-4-4M20 22l4-4",
      "#d8f3b4",
      2,
      0.95,
    ) +
    thin("M44 38L45 18M44 31l-6-5M44 31l6-5", "#d8f3b4", 2, 0.95),
  parsley:
    line("M32 61V38M32 50Q24 44 17 36M32 50Q40 44 47 36", "#8ccb58", 2.6) +
    shape(
      "M17 38Q12 40 11 35Q4 35 7 28Q3 22 10 21Q12 14 18 18Q25 17 24 24Q30 28 25 32Q24 39 17 38Z",
      "#4cab3f",
    ) +
    shape(
      "M47 38Q52 40 53 35Q60 35 57 28Q61 22 54 21Q52 14 46 18Q39 17 40 24Q34 28 39 32Q40 39 47 38Z",
      "#4cab3f",
    ) +
    shape(
      "M32 26Q27 30 24 25Q17 24 20 17Q16 10 23 9Q25 2 32 5Q39 2 41 9Q48 10 44 17Q47 24 40 25Q37 30 32 26Z",
      "#60c04d",
    ) +
    thin("M32 38V12M17 36V25M47 36V25", "#d8f3b4", 1.8, 0.9),
  broccoli:
    shape("M25 37L22 55Q32 62 42 55L39 37Z", "#b4dd84") +
    thin("M29 42l-1 13M35 42l1 13", "#5f8f3a", 1.8, 0.8) +
    shape(
      "M14 41Q4 40 6 30Q3 21 13 19Q14 9 25 11Q32 3 41 10Q52 9 52 20Q61 23 58 32Q60 41 49 41Q41 46 32 41Q23 46 14 41Z",
      "#3c9a4d",
    ) +
    thin(
      "M15 30q3-4 7-1M28 21q4-4 8 0M43 29q3-4 7-1M29 33q3-3 6 0M19 20q2-2 4-1",
      "#c9efb0",
      2.2,
      0.85,
    ),
  tomato:
    shape(
      "M32 18C52 11 60 27 56 40C52 54 42 58 32 57C22 58 12 54 8 40C4 27 12 11 32 18Z",
      "#ec3f2b",
    ) +
    line("M32 17Q32 11 35 7", "#55ad45", 2.6) +
    shape(
      "M32 17L21 13L26 20L19 27L30 23L33 31L36 22L46 25L39 18L44 12Z",
      "#55ad45",
      ' stroke-width="2.4"',
    ) +
    shine("M14 32Q14 41 20 47"),
  pepper:
    line("M33 18Q33 9 41 6", "#55ad45", 4) +
    shape(
      "M33 19Q43 11 52 19C60 30 50 54 42 58Q36 60 32 57Q28 60 22 57C12 52 5 29 14 19Q24 12 33 19Z",
      "#e2382c",
    ) +
    thin("M26 20Q21 38 29 55M41 20Q46 38 37 55", INK, 2, 0.4) +
    shape(
      "M23 19Q33 12 43 19Q38 24 33 21Q28 24 23 19Z",
      "#55ad45",
      ' stroke-width="2.4"',
    ) +
    shine("M15 27Q14 37 19 46"),
  pumpkin:
    line("M32 19Q31 11 38 7", "#7a9a3c", 4) +
    `<ellipse cx="17" cy="38" rx="12" ry="17" fill="#f58a1f"/><ellipse cx="47" cy="38" rx="12" ry="17" fill="#f58a1f"/><ellipse cx="25" cy="38" rx="12" ry="19" fill="#ff9c2f"/><ellipse cx="39" cy="38" rx="12" ry="19" fill="#ff9c2f"/><ellipse cx="32" cy="38" rx="9" ry="20" fill="#ffad46"/>` +
    shine("M11 33Q10 39 12 44"),
  apple:
    line("M32 20Q31 12 35 6", "#7a5230", 2.6) +
    shape("M35 13Q40 3 52 6Q48 17 35 13Z", "#55ad45") +
    shape(
      "M32 20Q42 13 51 20C61 30 52 54 41 58Q36 59 32 56Q28 59 23 58C12 54 3 30 13 20Q22 13 32 20Z",
      "#f4c63d",
    ) +
    `<path d="M51 20C61 30 52 54 41 58Q36 59 34 57Q50 44 46 17Q49 18 51 20Z" fill="#e8553a" stroke="none" opacity=".85"/>` +
    `<path d="M32 20Q42 13 51 20C61 30 52 54 41 58Q36 59 32 56"/>` +
    shine("M14 28Q13 37 18 46"),
  pea:
    shape("M5 21Q17 11 35 22Q54 34 59 53Q41 59 22 46Q5 34 5 21Z", "#55ad45") +
    shape(
      "M10 23Q20 17 34 27Q48 36 54 49Q40 51 26 42Q12 33 10 23Z",
      "#3a8536",
      ' stroke-width="2"',
    ) +
    dot(19, 27, 6, "#a8e25f", ' stroke-width="2.4"') +
    dot(29, 34, 7, "#a8e25f", ' stroke-width="2.4"') +
    dot(40, 42, 6.4, "#a8e25f", ' stroke-width="2.4"') +
    line("M6 20Q3 15 7 9", "#55ad45", 2.4),
  lentil:
    `<ellipse cx="20" cy="45" rx="13" ry="9" fill="#c98b45"/><ellipse cx="45" cy="46" rx="13" ry="9" fill="#a8b04a"/><ellipse cx="32" cy="51" rx="13" ry="9" fill="#d99a50"/><ellipse cx="22" cy="31" rx="13" ry="9" fill="#a8b04a"/><ellipse cx="43" cy="31" rx="13" ry="9" fill="#dca05a"/><ellipse cx="33" cy="19" rx="13" ry="9" fill="#c98b45"/>` +
    thin(
      "M27 17q6-4 12 0M16 29q6-4 12 0M37 29q6-4 12 0M26 49q6-4 12 0",
      "#fff3d6",
      2,
      0.8,
    ),
  bean:
    shape(
      "M10 25C7 13 21 8 27 15Q31 20 37 18C48 15 52 29 41 33C28 38 12 36 10 25Z",
      "#fbf3df",
    ) +
    shape(
      "M17 46C13 36 24 30 31 36Q36 41 43 38C54 35 59 48 48 54C36 60 20 57 17 46Z",
      "#f3e6c6",
    ) +
    thin("M26 16Q29 22 36 20M31 38Q35 43 42 41", "#a88b52", 2.4, 0.9) +
    shine("M15 22Q15 17 20 16M23 44Q22 40 26 39", 2.4),
  barley:
    `<path d="M32 26Q28 12 20 3M32 24Q31 10 30 1M32 24Q35 12 42 3M26 32Q17 20 10 14M38 32Q47 20 54 14" stroke="${INK}" stroke-width="4"/><path d="M32 26Q28 12 20 3M32 24Q31 10 30 1M32 24Q35 12 42 3M26 32Q17 20 10 14M38 32Q47 20 54 14" stroke="#e9c256" stroke-width="1.8"/>` +
    line("M32 62V30", "#d3b04c", 2.6) +
    `<g fill="#f0c95a" stroke-width="2.4"><ellipse cx="25" cy="48" rx="5" ry="8" transform="rotate(-28 25 48)"/><ellipse cx="39" cy="48" rx="5" ry="8" transform="rotate(28 39 48)"/><ellipse cx="25" cy="37" rx="5" ry="8" transform="rotate(-28 25 37)"/><ellipse cx="39" cy="37" rx="5" ry="8" transform="rotate(28 39 37)"/><ellipse cx="32" cy="27" rx="5" ry="8.5"/></g>`,
  sunflower:
    `<g fill="#ffc926" stroke-width="2.6">${Array.from({ length: 12 }, (_, i) => `<ellipse cx="32" cy="11" rx="6" ry="9.5" transform="rotate(${i * 30} 32 32)"/>`).join("")}</g>` +
    dot(32, 32, 14, "#6b4020") +
    Array.from({ length: 21 }, (_, i) => {
      const a = i * 2.39996,
        r = 2.5 * Math.sqrt(i + 0.3);
      return dot(
        +(32 + r * Math.cos(a)).toFixed(1),
        +(32 + r * Math.sin(a)).toFixed(1),
        1.3,
        "#f0c27a",
        NO,
      );
    }).join(""),
  flax:
    line("M32 40V26", "#6aa84f", 2.6) +
    `<g fill="#7fa6ff" stroke-width="2.6">${[0, 72, 144, 216, 288].map((a) => `<path d="M32 21Q22 14 26 4Q32 0 38 4Q42 14 32 21Z" transform="rotate(${a} 32 21)"/>`).join("")}</g>` +
    dot(32, 21, 4, "#ffe27a", ' stroke-width="2.2"') +
    `<g fill="#a8672f" stroke-width="2.4"><ellipse cx="18" cy="52" rx="8.5" ry="5" transform="rotate(-18 18 52)"/><ellipse cx="46" cy="52" rx="8.5" ry="5" transform="rotate(18 46 52)"/><ellipse cx="32" cy="57" rx="8.5" ry="4.6"/><ellipse cx="32" cy="47" rx="8.5" ry="4.8" transform="rotate(8 32 47)"/></g>` +
    shine("M15 50l4-1M29 46l4 0", 1.8),
  walnut:
    dot(32, 33, 26, "#b98049") +
    dot(32, 33, 20, "#f0d3a2", ' stroke-width="2.4"') +
    `<path d="M32 14V52M31 20Q20 17 18 27Q24 29 31 27M31 33Q18 31 15 38Q22 42 31 39M31 45Q24 44 22 49M33 20Q44 17 46 27Q40 29 33 27M33 33Q46 31 49 38Q42 42 33 39M33 45Q40 44 42 49" stroke="#8a5526" stroke-width="2.3"/>`,
  mushroom:
    shape("M24 36Q26 48 21 56Q32 61 43 56Q38 48 40 36Z", "#fbf4ea") +
    shape("M6 36C6 6 58 6 58 36Q45 42 32 41Q19 42 6 36Z", "#efe0cc") +
    thin("M15 38q4 2 7 2M28 41h8M42 40q4 0 7-2", "#8a6a4a", 2.2, 0.8) +
    shine("M14 28Q17 19 26 16"),

  // helpers
  salt:
    shape("M20 24H44L49 55Q50 60 45 60H19Q14 60 15 55Z", "#dff1ff") +
    shape("M17 24Q17 9 32 9Q47 9 47 24Z", "#9db4c8") +
    dot(25, 17, 1.8, INK, NO) +
    dot(32, 15, 1.8, INK, NO) +
    dot(39, 17, 1.8, INK, NO) +
    shape("M17 40H47L49 55Q50 60 45 60H19Q14 60 15 55Z", "#ffffff") +
    `<text x="32" y="54.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="14" fill="#8a4fd0" stroke="none">I</text>`,
  nori:
    shape("M9 12H55V54H9Z", "#1f4a3a") +
    thin(
      "M15 19h12M33 18h16M14 27h20M40 28h10M16 36h9M31 36h19M14 45h16M36 46h13",
      "#6fb08c",
      2.2,
      0.75,
    ) +
    `<path d="M4 60q7-7 14 0t14 0t14 0t14 0" stroke="#2d6cf6" stroke-width="4"/>`,
  sun:
    `<g stroke="${INK}" stroke-width="7"><path d="M32 4v6M32 54v6M4 32h6M54 32h6M12 12l4 4M48 48l4 4M52 12l-4 4M16 48l-4 4"/></g><g stroke="#ffb31f" stroke-width="3"><path d="M32 4v6M32 54v6M4 32h6M54 32h6M12 12l4 4M48 48l4 4M52 12l-4 4M16 48l-4 4"/></g>` +
    dot(32, 32, 15, "#ffcb2e") +
    `<circle cx="27" cy="31" r="2" fill="${INK}" stroke="none"/><circle cx="37" cy="31" r="2" fill="${INK}" stroke="none"/><path d="M27 36q5 4 10 0" stroke-width="2.4"/>`,
  b12:
    line("M11 41Q3 46 7 54M53 41Q61 46 57 54M32 50V60", "#f2668b", 2) +
    `<rect x="8" y="17" width="48" height="31" rx="15.5" fill="#ff8fae"/>` +
    dot(32, 32, 8.5, "#e0345f", ' stroke-width="2.4"') +
    `<text x="32" y="35.6" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="9.5" fill="#fff" stroke="none">Co</text>` +
    `<circle cx="16" cy="29" r="1.9" fill="${INK}" stroke="none"/><circle cx="48" cy="29" r="1.9" fill="${INK}" stroke="none"/>`,
  juice:
    shape("M17 16H47L43 58H21Z", "#fff8ea") +
    shape("M18.5 28H45.5L43 58H21Z", "#ffa43a") +
    line("M36 30L42 4L51 2", "#ff5e4d", 3),
  bowl:
    shape("M5 29H59Q58 50 42 56H22Q6 50 5 29Z", "#ff5e4d") +
    `<ellipse cx="32" cy="29" rx="27" ry="8" fill="#ffb54a"/>` +
    `<path d="M22 16q-4-4 0-8M32 15q-4-4 0-8M42 16q-4-4 0-8" stroke-width="2.8"/>`,
};

const cache = new Map<string, string>();
const keep = (key: string, make: () => string) => {
  let s = cache.get(key);
  if (!s) cache.set(key, (s = url(make())));
  return s;
};

export const vegSrc = (id: string) =>
  keep("v" + id, () => svg(64, 64, VEG[id], "-3 -4 70 70"));
export const DRAWN = Object.keys(VEG);

// ──────────────────────────── creatures ────────────────────────────

export type Mood = "grey" | "asleep" | "awake";

/* The hair of the nine amino acids is their real side chain: where it branches,
   where the rings sit, which atom is at the tip (yellow: sulfur, red: oxygen,
   blue: nitrogen). */
const ring = (n: number, x: number, y: number, r: number, turn = 0) =>
  "M" +
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2 + turn;
    return `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
  }).join("L") +
  "Z";
const bond = (d: string) => `<path d="${d}" stroke-width="2.8"/>`;
const O = (x: number, y: number) =>
  dot(x, y, 3.2, "#ff4d3d", ' stroke-width="2"');
const N = (x: number, y: number) =>
  dot(x, y, 3.2, "#3f6bff", ' stroke-width="2"');
const SU = (x: number, y: number) =>
  dot(x, y, 3.8, "#ffd21f", ' stroke-width="2"');

const HAIR: Record<string, string> = {
  His:
    bond("M32 20V16") +
    shape(ring(5, 32, 9, 7.5, Math.PI), "#fff", ' stroke-width="2.8"') +
    N(25, 11) +
    N(36.4, 3.4),
  Ile: bond("M32 20V13L24 8M32 13L39 7L46 11"),
  Leu: bond("M32 20V13L38 8L33 2M38 8L46 8"),
  Lys: bond("M32 20V14L25 10L31 5L39 6L45 2") + N(46, 3),
  Met: bond("M32 20V14L25 9L33 5L42 9") + SU(33, 5),
  Phe:
    bond("M32 20V17") +
    shape(ring(6, 32, 9, 8), "#fff", ' stroke-width="2.8"') +
    dot(32, 9, 3, "none", ' stroke-width="1.8"'),
  Thr: bond("M32 20V12L24 7M32 12L40 7") + O(41, 6),
  Trp:
    bond("M28 20L26 17") +
    shape(
      "M29.500 6.600L34.300 1.800L41.300 3L43.500 9.600L38.700 14.900L31.700 13.400Z",
      "#fff",
      ' stroke-width="2.6"',
    ) +
    shape(
      "M26 17.500L20.300 13.400L22.500 6.600L29.500 6.600L31.700 13.400Z",
      "#fff",
      ' stroke-width="2.6"',
    ) +
    N(22.5, 6.6),
  Val: bond("M32 20V12L24 5M32 12L40 5"),
};

/** What a creature wears: for the vitamins it is their job. */
const WEAR: Record<string, string> = {
  // big glasses, it is the one for seeing
  A: `<g stroke-width="2.6"><circle cx="24" cy="31" r="8.5"/><circle cx="40" cy="31" r="8.5"/><path d="M15 29l-5-3M49 29l5-3"/></g>`,
  // a flame: sugar becomes energy
  B1: shape(
    "M32 1Q41 8 37 14Q35 17 32 17Q27 17 26 12Q26 8 29 8Q30 5 32 1Z",
    "#ffcb2e",
    ' stroke-width="2.4"',
  ),
  // it glows
  B2: `<g stroke-width="2.6"><path d="M32 8V2M18 12l-4-5M46 12l4-5M9 24l-6-2M55 24l6-2"/></g>`,
  // two electrons go round it
  B3:
    `<g stroke-width="2.2"><ellipse cx="32" cy="30" rx="30" ry="8" transform="rotate(-20 32 30)" stroke-dasharray="26 6"/></g>` +
    dot(5, 38, 3, "#fff", ' stroke-width="2"') +
    dot(59, 21, 3, "#fff", ' stroke-width="2"'),
  // a handle to be held by
  B5: `<path d="M21 14Q21 2 32 2Q43 2 43 14" stroke-width="7.5"/><path d="M21 14Q21 2 32 2Q43 2 43 14" stroke="#fff" stroke-width="3"/>`,
  // carries a nitrogen from one hand to the other
  B6:
    N(9, 15) +
    `<path d="M15 9Q32-3 49 9" stroke-width="2.4"/><path d="M49 9l-1-6M49 9l-6 0" stroke-width="2.4"/>`,
  // a bubble of CO2
  B7:
    dot(46, 9, 8, "#fff", ' stroke-width="2.4"') +
    `<text x="46" y="12" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="7.5" fill="${INK}" stroke="none">CO₂</text>`,
  // folium, the leaf
  B9:
    bond("M32 15V10") +
    shape("M32 11Q20 9 22 0Q31-1 32 11Z", "#3f9a45", ' stroke-width="2.4"') +
    shape("M32 11Q44 9 42 0Q33-1 32 11Z", "#67c04f", ' stroke-width="2.4"'),
  // a crown, for the biggest and the only one with a metal
  B12:
    shape(
      "M19 14L17 2L26 8L32 0L38 8L47 2L45 14Z",
      "#ffcb2e",
      ' stroke-width="2.6"',
    ) + dot(32, 9, 2.6, "#3f6bff", ' stroke-width="1.8"'),
  // a plaster: it mends
  C: `<g transform="rotate(-18 45 15)"><rect x="35" y="11" width="21" height="9" rx="4.5" fill="#ffd9b8" stroke-width="2.4"/><path d="M42 11v9M49 11v9" stroke-width="1.6"/></g>`,
  // rays
  D: `<g stroke-width="3"><path d="M32 9V3M16 14l-4-5M48 14l4-5M7 28H1M57 28h6M11 42l-5 3M53 42l5 3"/></g>`,
  // an umbrella against going rancid
  E: shape(
    "M12 13Q14-1 32 0Q50-1 52 13Q46 9 42 13Q37 9 32 13Q27 9 22 13Q18 9 12 13Z",
    "#ff90bd",
    ' stroke-width="2.6"',
  ),
  // a drop that holds
  K: shape(
    "M32 0Q41 9 37 14Q32 18 27 14Q23 9 32 0Z",
    "#e0345f",
    ' stroke-width="2.6"',
  ),
};

const limbs = (c: string) =>
  line("M25 50V56M39 50V56", c, 2.6) +
  line("M14 38Q8 40 7 45M50 38Q56 40 57 45", c, 2.6);

const face = (mood: Mood, y: number) =>
  mood === "awake"
    ? `<g stroke-width="2"><circle cx="24" cy="${y}" r="5.4" fill="#fff"/><circle cx="40" cy="${y}" r="5.4" fill="#fff"/></g><circle cx="25" cy="${y + 0.4}" r="2.9" fill="${INK}" stroke="none"/><circle cx="39" cy="${y + 0.4}" r="2.9" fill="${INK}" stroke="none"/><circle cx="26" cy="${y - 0.9}" r="1" fill="#fff" stroke="none"/><circle cx="40" cy="${y - 0.9}" r="1" fill="#fff" stroke="none"/><path d="M26.500 ${y + 8.5}Q32 ${y + 15} 37.500 ${y + 8.5}Z" fill="#a3203d" stroke-width="2.2"/>`
    : `<path d="M19 ${y}q5 4.500 10 0M35 ${y}q5 4.500 10 0" stroke-width="2.8"/><path d="M30 ${y + 9}h4" stroke-width="2.6"/>`;

/* The bodies of the minerals are the crystals they really grow in: salt is a
   cube, calcite a leaning box, molybdenite a flat six-sided plate… */
const CRYSTAL: Record<string, [string, string]> = {
  cube: ["M32 7L54 17V43L32 54L10 43V17Z", "M10 17L32 26L54 17M32 26V19"],
  box: ["M19 10H58L46 52H7Z", "M19 10L27 17H56M27 17L25 22"],
  prism: ["M32 5L50 15V45L32 55L14 45V15Z", "M14 15L26 20H38L50 15"],
  octa: [
    "M32 3L56 30L32 57L8 30Z",
    "M8 30L24 22M56 30L40 22M32 3L26 20M32 3L38 20",
  ],
  tetra: ["M32 3L59 52H5Z", "M32 3L27 21M32 3L37 21"],
  plate: ["M18 11H46L60 31L46 51H18L4 31Z", "M18 11L23 18H41L46 11"],
  needle: [
    "M17 54L13 20L21 8L29 14L33 4L41 12L49 9L52 22L47 54Z",
    "M29 14L30 21M41 12L40 20",
  ],
  flat: ["M32 4L59 30L32 56L5 30Z", "M32 4L46 17H18Z"],
};
const GROWS: Record<string, keyof typeof CRYSTAL> = {
  Ca: "box", // calcite
  P: "prism", // apatite
  Mg: "plate", // brucite
  "K+": "cube", // sylvite
  Na: "cube", // rock salt
  Fe: "cube", // pyrite
  Zn: "tetra", // sphalerite
  Cu: "octa", // cuprite
  Mn: "box", // rhodochrosite
  Se: "needle",
  I: "flat",
  Mo: "plate", // molybdenite
};

const pale = (c: string, mood: Mood) => (mood === "grey" ? "#d9d0c0" : c);

export function creature(n: Need, mood: Mood): string {
  const c = pale(n.color, mood);
  let b = "";
  if (n.kind === "amino") {
    // the arms reach out to the neighbours: nine beads, one chain
    b =
      line("M2 36H16M48 36H62", c, 3.4) +
      line("M26 52V57M38 52V57", c, 2.6) +
      dot(32, 36, 17.5, c) +
      (HAIR[n.id] ?? "") +
      face(mood, 34);
  } else if (n.kind === "vitamin") {
    b =
      limbs(c) +
      shape(
        "M32 14C46 13 52 23 51 34C51 47 44 52 32 52C20 52 13 47 13 34C12 23 18 13 32 14Z",
        c,
      ) +
      (n.id === "A" ? "" : (WEAR[n.id] ?? "")) +
      face(mood, 31) +
      (n.id === "A" ? WEAR.A : "");
  } else if (n.kind === "fat") {
    // the kinks are its double bonds: two for omega-6, three for omega-3
    const tail =
      n.id === "LA"
        ? "M43 45Q50 56 54 46Q57 38 61 47"
        : "M43 45Q47 56 50.500 47Q53 39 56 47Q58.500 54 62 45";
    b =
      line(tail, c, 3) +
      line("M24 51V57M36 52V57", c, 2.6) +
      shape(
        "M30 3Q49 22 49 35C49 47 41 53 30 53C19 53 11 47 11 35Q11 22 30 3Z",
        c,
      ) +
      `<g transform="translate(-2 2)">${face(mood, 33)}</g>`;
  } else {
    const [hull, edges] = CRYSTAL[GROWS[n.id] ?? "cube"];
    b =
      line("M25 52V58M39 52V58", c, 2.6) +
      shape(hull, c) +
      thin(
        edges,
        mood === "grey" ? INK : "#fff",
        2.2,
        mood === "grey" ? 0.3 : 0.8,
      ) +
      thin(edges, INK, 1.2, 0.35) +
      face(mood, GROWS[n.id] === "tetra" ? 36 : 32);
  }
  return svg(64, 60, b, n.kind === "fat" ? "2 0 64 60" : undefined);
}

export const creatureSrc = (id: string, mood: Mood) =>
  keep("c" + mood + id, () => creature(NEEDS.find((n) => n.id === id)!, mood));

/** The guests. `fed` from 0 to 1. */
const germ = (x: number, y: number, t: number, c: string, glad: boolean) =>
  `<g transform="translate(${x} ${y}) rotate(${t})"><path d="M-13 2q-8 3-6 9M13 2q8 3 6 9M-5 7v8M5 7v8" stroke-width="2.2"/><rect x="-15" y="-9" width="30" height="18" rx="9" fill="${c}" stroke-width="2.6"/>${
    glad
      ? `<circle cx="-5" cy="-1.500" r="1.900" fill="${INK}" stroke="none"/><circle cx="5" cy="-1.500" r="1.900" fill="${INK}" stroke="none"/><path d="M-3.500 2.500q3.500 3.600 7 0" stroke-width="2"/>`
      : `<path d="M-8-1h5M3-1h5M-3 4.500q3-2.600 6 0" stroke-width="2"/>`
  }</g>`;
export const guestsSrc = (glad: number) =>
  keep("g" + glad, () =>
    svg(
      64,
      64,
      germ(19, 15, -14, glad > 0 ? "#9ad18b" : "#d9d0c0", glad > 0) +
        germ(45, 30, 12, glad > 1 ? "#ffb14e" : "#d9d0c0", glad > 1) +
        germ(21, 46, -8, glad > 2 ? "#b79cff" : "#d9d0c0", glad > 2),
    ),
  );
