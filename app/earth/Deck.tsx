import { forwardRef, type ReactNode, useRef } from "react";
import { Pick, type Pull, Row, Shade } from "../components/shade/Shade";
import type { Kind } from "../engine/machines";
import type { Piece } from "../engine/matter";
import { Atlas, type Go } from "./Atlas";
import type { Grip } from "./build";
import { KINDS } from "./houses";
import { TRIPS } from "./lands";
import type { Page } from "./Sheets";
import {
  cubic,
  type Goal,
  HAND,
  MACHINES,
  machinesOf,
  type Site,
  type Talk,
} from "./site";
import { sides, thumb } from "./thumbs";
import { ALL_PIECES } from "./town";
import styles from "./deck.module.scss";

/** What comes out with every step that you pull. */
const WALK = ["", "Machines", "Hands", "Map"];
const BUILD = ["", "Undo", "Houses", "Map"];
/** So much of the land you see in the lens. */
const LENS = 60;

const Cube = ({ m }: { m: number }) => {
  const [top, left, right] = sides(m);
  return (
    <svg className={styles.cube} viewBox="0 0 24 26" aria-hidden="true">
      <path fill={top} d="M12 1 23 7 12 13 1 7Z" />
      <path fill={left} d="M1 7 12 13V25L1 19Z" />
      <path fill={right} d="M23 7 12 13V25L23 19Z" />
    </svg>
  );
};

/**
 * Everything you can do here, down where your thumb is: machines, then what is
 * in your hands, then the map. Nothing in here leads out of the city.
 */
export const Deck = forwardRef<
  Pull,
  {
    site: Site;
    touch: boolean;
    // How far it is out, and where the button is.
    step: number;
    set(step: number): void;
    rest: number;
    at: number;
    place(at: number): void;
    high(px: number): void;
    push(px: number, held: boolean): void;
    /** Nothing but the picture. A tap brings the rest back. */
    bare: boolean;
    clear(on: boolean): void;
    // What you are, and what you have in your hand.
    kind: Kind;
    choose(kind: Kind): void;
    block: number;
    lay(m: number): void;
    piece: string;
    mine: Piece | null;
    take(name: string, piece: Piece): void;
    razed: number;
    // The table you build on.
    grip: Grip;
    build(on: boolean): void;
    /** Names are for everybody there, so nobody can give one. */
    ours: boolean;
    // What you can do.
    ask(): void;
    copy(): void;
    tilt: "" | "lean" | "north";
    lean(how: "lean" | "north"): void;
    open(page: Page): void;
    // Where you can go.
    goal: Goal;
    go: Go;
    plan: Talk | null;
    /** What was said, the latest first. */
    log: string[];
  }
>(function Deck(p, ref) {
  const { site, touch, step, kind, goal, grip } = p;
  const { build } = site;
  const key = (k: string) => (touch ? undefined : k);
  const trip = TRIPS.find((t) => t.id === goal.trip)!;
  const main = trip.levels.filter((l) => !l.side);
  const done = main.filter((l) => goal.done.includes(l.id));
  const chart = useRef<HTMLCanvasElement | null>(null);

  const foot = grip.on
    ? [
        <Pick
          key="undo"
          name="Undo"
          more={key("Ctrl+Z")}
          off={!grip.back}
          go={build.undo}
        >
          ↩
        </Pick>,
        <Pick
          key="turn"
          name="Turn it"
          more={key("R")}
          off={!grip.name || grip.road}
          go={() => build.turn()}
        >
          ⟳
        </Pick>,
        <Pick
          key="copy"
          name="Copy it"
          more={key("Ctrl+C")}
          off={!grip.name || grip.road}
          go={build.copy}
        >
          ⧉
        </Pick>,
        <Pick
          key="paste"
          name="Paste"
          more={key("Ctrl+V")}
          off={!grip.clip}
          go={build.paste}
        >
          📋
        </Pick>,
        <Pick
          key="remove"
          name="Remove it"
          more={key("Del")}
          off={!grip.name}
          go={build.remove}
        >
          🗑️
        </Pick>,
        <Pick
          key="tilt"
          name="Turn it with the phone"
          on={p.tilt === "lean"}
          off={!touch}
          go={() => p.lean("lean")}
        >
          📱
        </Pick>,
      ]
    : [
        <Pick
          key="build"
          name="Build: place, move, copy"
          more={key("B")}
          go={() => p.build(true)}
        >
          🏗️
        </Pick>,
        ...machinesOf(goal.trip).map((m) => (
          <Pick
            key={m.id}
            name={m.name}
            more={key(String(MACHINES.indexOf(m) + 1))}
            on={kind === m.id}
            go={() => p.choose(m.id)}
          >
            {m.icon}
          </Pick>
        )),
      ];

  const sized = !!grip.name && grip.own && !grip.worn;
  const size = (
    icon: string,
    name: string,
    off: boolean,
    go: () => void,
  ): ReactNode => (
    <Pick key={name} name={name} off={off} keep go={go}>
      {icon}
    </Pick>
  );

  return (
    <Shade
      ref={ref}
      icon={
        p.bare ? "⌃" : grip.on ? "✓" : MACHINES.find((m) => m.id === kind)!.icon
      }
      label={
        p.bare
          ? "Show the buttons"
          : grip.on
            ? "Done building"
            : "Machines, and what is in your hands. Pull it up for more"
      }
      part={main.length && !p.bare && !grip.on ? done.length / main.length : 0}
      names={grip.on ? BUILD : WALK}
      step={step}
      set={p.set}
      rest={p.rest}
      tap={1}
      at={p.at}
      place={p.place}
      press={
        p.bare
          ? () => p.clear(false)
          : grip.on
            ? () => p.build(false)
            : undefined
      }
      foot={foot}
      last={[
        <Pick key="settings" name="Settings" go={() => p.open("settings")}>
          Settings
        </Pick>,
        <Pick key="leave" name="Leave the game" go={() => p.open("leave")}>
          Leave the game
        </Pick>,
      ]}
      high={p.high}
      push={p.push}
      lens={(to, el) => {
        const { x, z } = el.dataset;
        const from = chart.current;
        if (!x || !from?.width) return false;
        const pen = to.getContext("2d")!;
        pen.imageSmoothingEnabled = false;
        pen.fillStyle = "#14161c";
        pen.fillRect(0, 0, to.width, to.height);
        pen.drawImage(
          from,
          Number(x) - LENS / 2,
          Number(z) - LENS / 2,
          LENS,
          LENS,
          0,
          0,
          to.width,
          to.height,
        );
        // Right there, and not on top of what you want to see.
        pen.lineWidth = 5;
        pen.strokeStyle = "#fff";
        pen.beginPath();
        pen.arc(to.width / 2, to.height / 2, 15, 0, 7);
        pen.stroke();
        return true;
      }}
    >
      {grip.on ? (
        <>
          <Row step={2} until={2} name="Size">
            {size("＋", "Bigger", !sized, () => build.size(1))}
            {size("－", "Smaller", !sized, () => build.size(-1))}
            {size("▲", "Higher", !sized, () => build.floors(1))}
            {size("▼", "Lower", !sized, () => build.floors(-1))}
            {size("🎨", "Another colour", !sized, () => build.colour())}
            {size("🤏", "Take less of it", !grip.name || grip.road, () =>
              build.grip(-1),
            )}
            {size(
              "🖐️",
              "Take more of it",
              !grip.name || grip.road || grip.own,
              () => build.grip(1),
            )}
            <Pick
              name="Give it a name"
              off={!(grip.own || grip.road) || p.ours}
              go={() => p.open("name")}
            >
              ✏️
            </Pick>
          </Row>
          <Row step={2} until={2} name="Add">
            <Pick
              name="Draw a road"
              on={grip.drawing}
              go={() => build.draw(!grip.drawing)}
            >
              🛣️
            </Pick>
            {KINDS.map((k) => (
              <Pick key={k.id} name={k.name} go={() => build.add(k.id)}>
                {k.icon}
              </Pick>
            ))}
          </Row>
        </>
      ) : (
        <>
          {kind === "foot" && (
            <Row step={2} until={2} name="Hold">
              {HAND.map((h) => (
                <Pick
                  key={h.m}
                  name={h.name}
                  on={p.block === h.m}
                  go={() => p.lay(h.m)}
                >
                  <Cube m={h.m} />
                </Pick>
              ))}
            </Row>
          )}
          {kind === "lifter" && (
            <Row step={2} until={2} name="Place">
              <Pick name="Turn it" more={key("Q")} keep go={() => site.turn()}>
                ⟳
              </Pick>
              {[
                ...(p.mine ? [{ name: "Your copy", piece: p.mine }] : []),
                ...ALL_PIECES,
              ].map((q) => (
                <Pick
                  key={q.name}
                  name={q.name}
                  on={p.piece === q.name}
                  go={() => p.take(q.name, q.piece)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={styles.thumb} src={thumb(q.piece)} alt="" />
                </Pick>
              ))}
            </Row>
          )}
          {kind === "dozer" && (
            <Row step={2} until={2} name="Load">
              <p className={styles.note}>
                {p.razed
                  ? `${cubic(p.razed)} knocked down`
                  : "Drive into a house. It gives way."}
              </p>
            </Row>
          )}
          <Row step={2} until={2} name="Do">
            <Pick name="Camera" more={key("V")} keep go={() => site.camera()}>
              🎥
            </Pick>
            <Pick name="Ask the neighbours" more={key("G")} go={p.ask}>
              📣
            </Pick>
            <Pick name="Copy what is here" more={key("C")} go={p.copy}>
              📋
            </Pick>
            <Pick name="Write a sign" more={key("T")} go={() => p.open("sign")}>
              ✍️
            </Pick>
          </Row>
        </>
      )}

      <Atlas
        site={site}
        goal={goal}
        plan={p.plan}
        log={p.log}
        on={step > 2}
        chart={chart}
        go={p.go}
      />
    </Shade>
  );
});
