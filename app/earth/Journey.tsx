import { type CSSProperties } from "react";
import type { Trip } from "./lands";
import styles from "./journey.module.scss";

/** Something to look at behind the window: one long picture, side by side. */
const strip = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
  )}")`;
const lit = (night: boolean) => (night ? "#ffc56b" : "#ffe7bd");

/** Hills far away, with a wood on top here and there. */
const hills = (ink: string) =>
  strip(
    900,
    160,
    `<path fill="${ink}" d="M0 160V96C90 60 150 54 230 78S380 112 460 74 640 30 730 66 850 112 900 96V160Z"/>`,
  );
/** The old town: gables, a castle, two church towers. */
const town = (ink: string, night: boolean) =>
  strip(
    900,
    190,
    `<g fill="${ink}"><path d="M0 190V150h40l22-26 22 26h20l18-22 18 22h34V70l12-22 12 22v80h16V66l12-22 12 22v84h40l26-30 26 30h30l16-20 16 20h28v-44h26V60h-6l20-20 20 20h-6v26h64V74l14-16 14 16v32h30v44h36l20-24 20 24h24l24-28 24 28h40V190Z"/></g>` +
      `<g fill="${lit(night)}">${[
        66, 130, 252, 340, 398, 470, 520, 566, 640, 700, 760, 826,
      ]
        .map(
          (x, i) =>
            `<rect x="${x}" y="${158 - (i % 3) * 7}" width="4" height="6"/>`,
        )
        .join("")}</g>`,
  );
/** Halls with roofs like saws, chimneys, a crane, a furnace. */
const works = (ink: string, night: boolean) =>
  strip(
    900,
    190,
    `<g fill="${ink}"><path d="M0 190V146l26-20v20l26-20v20l26-20v20l26-20v20l26-20v64Z"/><path d="M150 190l5-150h12l5 150ZM184 190l5-130h11l5 130Z"/><path d="M230 190v-40l12-20V88l14-20h26l14 20v42l12 20v40Z"/><path d="M340 190v-52h120v52ZM352 138v-14h20v14ZM400 138v-14h20v14Z"/><path d="M500 190V70h6v120ZM476 74h130v5H476ZM506 60l60 14h-60Z"/><path d="M630 190v-46l24-18v18l24-18v18l24-18v18l24-18v18l24-18v64Z"/><path d="M780 190l4-120h11l4 120Z"/><path d="M820 190v-60a30 30 0 0 1 60 0v60Z"/></g>` +
      `<g fill="${lit(night)}">${[12, 60, 106, 356, 390, 424, 644, 692, 740]
        .map((x) => `<rect x="${x}" y="160" width="12" height="8"/>`)
        .join(
          "",
        )}<rect x="256" y="168" width="24" height="7" fill="#ff8a3c"/></g>`,
  );
/** Whatever stands right next to the line: trees by day, lights by night. */
/** A city out of code: brackets as towers, and the houses between them. */
const code = (ink: string, night: boolean) =>
  strip(
    900,
    190,
    `<g fill="${ink}" font-family="ui-monospace,Menlo,Consolas,monospace" font-weight="700"><path d="M0 190v-28h70v-26l18-18 18 18v26h84v-40h34v40h96v-30l20-20 20 20v30h90v-52h30v52h110v-34l16-16 16 16v34h90v-44h40v44h148v28Z"/>${[
      ["{", 126, 150, 128],
      ["}", 262, 150, 128],
      ["&lt;/&gt;", 372, 158, 60],
      ["( )", 520, 152, 84],
      ["[", 668, 152, 116],
      ["]", 790, 152, 116],
      [";", 850, 158, 70],
    ]
      .map(
        ([text, x, y, size]) =>
          `<text x="${x}" y="${y}" font-size="${size}">${text}</text>`,
      )
      .join("")}</g>` +
      `<g fill="${lit(night)}">${[28, 52, 90, 206, 340, 452, 610, 712, 760]
        .map(
          (x, i) =>
            `<rect x="${x}" y="${170 - (i % 2) * 6}" width="4" height="6"/>`,
        )
        .join("")}</g>`,
  );
/** Furniture, as you see it when you are one centimetre high. */
const den = (ink: string, night: boolean) =>
  strip(
    900,
    190,
    `<g fill="${ink}"><path d="M0 190V96h10v52h112V78h10v112h-10v-22H10v22Z"/><path d="M10 148v-14q28-12 56-4t56 0v18Z"/><path d="M170 190V20h84v170h-6v-46h-72v46ZM176 26v32h72V26ZM176 64v34h72V64ZM176 104v34h72v-34Z"/><path d="M184 58V40h8v18ZM196 58V34h9v24ZM210 58a10 10 0 0 1 20 0ZM188 98V80l12-8 12 8v18ZM222 98V74h16v24Z"/><path d="M300 190V104h170v86h-7v-78H307v78Z"/><path d="M322 104v-6h18v-8h-22V58h52v32h-24v8h18v6ZM392 104v-8h14l-4-46 26-16 14 14-8 8-10-9-20 11 4 38h12v8Z"/><path d="M520 190v-60q0-10 10-10h40q10 0 10 10v60h-8v-40h-44v40ZM526 122V62q0-8 24-8t24 8v60Z"/><path d="M640 190v-10q40-34 86-20t70 30Z"/><path d="M820 190v-44h34v44ZM854 154h12v24h-12v-6h6v-12h-6Z"/></g>` +
      `<g fill="${lit(night)}"><circle cx="438" cy="60" r="7"/><rect x="326" y="66" width="36" height="3"/><rect x="326" y="73" width="22" height="3"/><rect x="326" y="80" width="30" height="3"/></g>`,
  );
const VIEWS = { town, works, repo: code, city: town, room: den };
const close = (night: boolean) =>
  strip(
    1400,
    120,
    night
      ? [60, 210, 480, 640, 700, 1010, 1240]
          .map(
            (x, i) =>
              `<path stroke="#2b3350" stroke-width="3" d="M${x} 120V${40 + (i % 3) * 12}"/><circle cx="${x}" cy="${38 + (i % 3) * 12}" r="26" fill="#ffb45e" opacity=".16"/><circle cx="${x}" cy="${38 + (i % 3) * 12}" r="5" fill="#ffd79a"/>`,
          )
          .join("")
      : [40, 118, 420, 560, 610, 900, 1180, 1250]
          .map(
            (x, i) =>
              `<path stroke="#4a3527" stroke-width="7" d="M${x} 120V70"/><ellipse cx="${x}" cy="${58 - (i % 2) * 8}" rx="${34 + (i % 3) * 7}" ry="${30 + (i % 2) * 10}" fill="${i % 2 ? "#4c6a35" : "#5d7a3a"}"/>`,
          )
          .join(""),
  );
const wires = (ink: string) =>
  strip(
    520,
    300,
    `<g stroke="${ink}" fill="none"><path stroke-width="7" d="M40 300V28"/><path stroke-width="4" d="M40 52h74M40 84l66-30"/><path stroke-width="2" d="M0 66Q260 96 520 66M0 34Q260 78 520 34"/></g>`,
  );

/**
 * You sit in the S-Bahn and look out, while the land you left is put away and
 * the next one takes its place. It moves without the page having to do
 * anything, so it never stutters, however much there is to build.
 */
export function Journey({ to, there }: { to: Trip; there: boolean }) {
  const { night } = to;
  const far = VIEWS[to.land];
  const [back, front] = night ? ["#26345e", "#0c1224"] : ["#a8899a", "#5b4a5c"];
  const layer = (image: string, wide: number, time: number): CSSProperties => ({
    backgroundImage: image,
    ["--wide" as string]: `${wide}px`,
    ["--time" as string]: `${time}s`,
  });
  return (
    <div
      className={styles.journey}
      data-night={night || undefined}
      data-there={there || undefined}
      role="status"
      aria-label={`On the way to ${to.name}`}
    >
      <div className={styles.window}>
        <i className={styles.sun} />
        <i className={styles.hills} style={layer(hills(back), 900, 26)} />
        <i
          className={styles.skyline}
          style={layer(far(front, night), 900, 13)}
        />
        <i className={styles.fields} />
        <i className={styles.close} style={layer(close(night), 1400, 3.4)} />
        <i className={styles.wires} style={layer(wires(front), 520, 0.85)} />
        <i className={styles.glare} />
      </div>
      <p className={styles.sign}>
        <span aria-hidden="true">🚆</span>
        <b lang="de">{to.de}</b>
      </p>
      <h2>{to.name}</h2>
      <p>{to.line}</p>
    </div>
  );
}
