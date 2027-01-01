import {
  type CSSProperties,
  forwardRef,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Pick, type Pull, Row, Shade } from "../components/shade/Shade";
import type { Kind } from "../engine/machines";
import { NX, NZ, type Piece } from "../engine/matter";
import type { Grip } from "./build";
import { KINDS } from "./houses";
import { LANDS, type Trip, TRIPS } from "./lands";
import type { Level } from "./levels";
import { Agree, Listen, type Page } from "./Sheets";
import {
  cubic,
  type Goal,
  HAND,
  MACHINES,
  machinesOf,
  type Site,
  steered,
  type Talk,
} from "./site";
import { sides, thumb } from "./thumbs";
import { ALL_PIECES } from "./town";
import styles from "./deck.module.scss";

/** Another world: one of the games, or a page. */
export interface World {
  icon: string;
  name: string;
  what: string;
  go(): void;
}
/** What comes out with every step that you pull. */
const WALK = [
  "",
  "Machines",
  "Material",
  "Map, levels",
  "Other worlds",
  "Brief",
];
const BUILD = ["", "Undo", "Houses", "Map, levels", "Other worlds", "Brief"];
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

/** Everything you can do here, down where your thumb is. */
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
    dusk(on: boolean): void;
    tilt: "" | "lean" | "north";
    lean(how: "lean" | "north"): void;
    open(page: Page): void;
    // Where you can go.
    goal: Goal;
    start(id: string): void;
    travel(id: string): void;
    leave(id: Trip["id"]): void;
    plan: Talk | null;
    worlds: World[];
    /** Your conversations. */
    chats: World[];
    // How it looks, and what is rare.
    extras: World[];
    /** What was said, the latest first. */
    log: string[];
  }
>(function Deck(p, ref) {
  const { site, touch, step, kind, goal, grip } = p;
  const { build } = site;
  const key = (k: string) => (touch ? undefined : k);
  const trip = TRIPS.find((t) => t.id === goal.trip)!;
  const main = trip.levels.filter((l) => !l.side);
  const done = (l: Level) => goal.done.includes(l.id);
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
            : "Map, levels and everything else. Pull it up for more"
      }
      part={
        main.length && !p.bare && !grip.on
          ? main.filter(done).length / main.length
          : 0
      }
      names={grip.on ? BUILD : WALK}
      step={step}
      set={p.set}
      rest={p.rest}
      tap={3}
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
          <Row step={2} name="Size">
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
          <Row step={2} name="Add">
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
            <Row step={2} name="Hold">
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
            <Row step={2} name="Place">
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
            <Row step={2} name="Load">
              <p className={styles.note}>
                {p.razed
                  ? `${cubic(p.razed)} knocked down`
                  : "Drive into a house. It gives way."}
              </p>
            </Row>
          )}
          <Row step={2} name="Do">
            <Pick name="Camera" more={key("V")} keep go={() => site.camera()}>
              🎥
            </Pick>
            <Pick
              name={goal.night ? "Day" : "Night"}
              go={() => p.dusk(!goal.night)}
            >
              {goal.night ? "☀️" : "🌙"}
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
            <Pick
              name="Garage"
              more={`${goal.purse.money.toLocaleString("en")} €`}
              go={() => p.open("garage")}
            >
              🔧
            </Pick>
            <Pick name="Dig together" go={() => p.open("friends")}>
              👥
            </Pick>
            {touch && (
              <Pick
                name={steered(kind) ? "Steer by tilting" : "Tilt to look"}
                on={p.tilt === "lean"}
                go={() => p.lean("lean")}
              >
                📱
              </Pick>
            )}
            {touch && (
              <Pick
                name="Compass"
                more="Hold it up like a window"
                on={p.tilt === "north"}
                go={() => p.lean("north")}
              >
                🧭
              </Pick>
            )}
            <Pick name="Only the picture" go={() => p.clear(true)}>
              🖼️
            </Pick>
          </Row>
        </>
      )}

      {trip.levels.length > 0 && (
        <Row
          step={3}
          name="Play"
          count={`${trip.levels.filter(done).length}/${trip.levels.length}`}
        >
          {trip.levels.map((l) => (
            <Pick
              key={l.id}
              name={l.title}
              more={[l.place, l.job?.pay && `${l.job.pay} €`, done(l) && "done"]
                .filter(Boolean)
                .join(" · ")}
              on={goal.level?.id === l.id}
              at={l.at}
              className={styles.level}
              go={() => p.start(l.id)}
            >
              <span data-done={done(l) || undefined}>{l.icon}</span>
            </Pick>
          ))}
        </Row>
      )}
      <Places
        site={site}
        goal={goal}
        on={step > 2}
        chart={chart}
        travel={p.travel}
        leave={p.leave}
      />

      <Row step={4} name="Chats">
        {p.chats.map(pick)}
      </Row>
      <div className={styles.worlds} data-step={4}>
        <Row step={4} name="Worlds">
          {p.worlds.slice(0, Math.ceil(p.worlds.length / 2)).map(pick)}
        </Row>
        <Row step={4} name="">
          {p.worlds.slice(Math.ceil(p.worlds.length / 2)).map(pick)}
        </Row>
      </div>
      <Row step={4} name="Set">
        {p.extras.map((w) => pick(w, 0, true))}
      </Row>
      <Brief {...p} />
    </Shade>
  );
});
const pick = (w: World, _: number, keep: unknown) => (
  <Pick
    key={w.name}
    name={w.name}
    more={w.what}
    keep={keep === true && !w.what}
    go={w.go}
  >
    {/^\p{L}$/u.test(w.icon) ? (
      <b className={styles.letter} style={hue(w.name)}>
        {w.icon}
      </b>
    ) : (
      w.icon
    )}
  </Pick>
);
/** The same name always has the same colour. */
const hue = (name: string) => {
  let n = 7;
  for (const c of name) n = (n * 31 + c.codePointAt(0)!) % 360;
  return { "--hue": n } as CSSProperties;
};

/**
 * The land from above, with everything that has a name, and the S-Bahn that
 * leaves it: a green line from the platform to all of the other places.
 */
function Places({
  site,
  goal,
  on,
  chart,
  travel,
  leave,
}: {
  site: Site;
  goal: Goal;
  on: boolean;
  chart: { current: HTMLCanvasElement | null };
  travel(id: string): void;
  leave(id: Trip["id"]): void;
}) {
  const trip = TRIPS.find((t) => t.id === goal.trip)!;
  const { stops, station } = LANDS[trip.land];
  const [who, setWho] = useState<ReturnType<Site["map"]>>([]);
  useEffect(() => {
    const draw = () => chart.current && setWho(site.map(chart.current));
    draw();
    if (!on) return;
    const t = setInterval(draw, 400);
    return () => clearInterval(t);
  }, [site, on, chart, goal.trip]);
  const at = (x: number, z: number) => ({
    left: `${(x / NX) * 100}%`,
    top: `${(z / NZ) * 100}%`,
  });
  /** There is something to do that you have not done yet. */
  const fresh = new Set(
    trip.levels.filter((l) => !goal.done.includes(l.id)).map((l) => l.start),
  );
  return (
    <div className={styles.places} data-step={3}>
      <div className={styles.map}>
        <canvas ref={chart} />
        <i className={styles.way} style={at(station.x, station.z)} />
        {stops.map((s) => {
          const [x, z] = s.pin ?? [s.x, s.z];
          return (
            <Pick
              key={s.id}
              name={s.name}
              more={fresh.has(s.id) ? "Something to do" : undefined}
              at={[x, z]}
              className={styles.pin}
              style={at(x, z)}
              go={() => travel(s.id)}
            >
              <span data-fresh={fresh.has(s.id) || undefined}>{s.icon}</span>
            </Pick>
          );
        })}
        {goal.level && (
          <i className={styles.aim} style={at(...goal.level.at)} />
        )}
        {who.map((w, i) => (
          <i
            key={i}
            className={styles.who}
            data-you={w.you || undefined}
            style={{
              ...at(w.x, w.z),
              transform: `translate(-50%, -50%) rotate(${Math.PI - w.yaw}rad)`,
            }}
          />
        ))}
      </div>
      <div className={styles.train} role="group" aria-label="S-Bahn">
        {TRIPS.map((t) => {
          const main = t.levels.filter((l) => !l.side);
          const done = main.filter((l) => goal.done.includes(l.id)).length;
          const here = goal.trip === t.id;
          return (
            <Pick
              key={t.id}
              name={t.name}
              more={here && t.id !== "repo" ? "You are here" : t.line}
              className={styles.stop}
              go={() => leave(t.id)}
            >
              <i data-here={here || undefined} />
              <span>{t.icon}</span>
              <b>{t.short}</b>
              {!!main.length && (
                <small>
                  {done === main.length ? "✓" : `${done}/${main.length}`}
                </small>
              )}
            </Pick>
          );
        })}
      </div>
    </div>
  );
}

/** What there is to do, and everything that was said, to read it again. */
function Brief({
  goal,
  plan,
  log,
  start,
  site,
}: {
  goal: Goal;
  plan: Talk | null;
  log: string[];
  start(id: string): void;
  site: Site;
}) {
  const now = goal.level;
  return (
    <div className={styles.brief} data-step={5} data-read="">
      {plan ? (
        <Agree plan={plan} drop={() => site.drop()} />
      ) : now ? (
        <section>
          <button type="button" onClick={() => start(now.id)}>
            {now.job ? `Start · ${now.job.pay} €` : "Take me there"}
          </button>
          <h2>
            {now.icon} {now.title}
          </h2>
          <p lang="de">
            {now.de} <Listen text={now.de} />
          </p>
          <p>{now.how}</p>
        </section>
      ) : (
        <p>Everything is done here. The green line goes on.</p>
      )}
      <ol aria-label="What was said">
        {log.length ? (
          log.map((text, i) => <li key={log.length - i}>{text}</li>)
        ) : (
          <li>
            Pull the button up for more, or slide from it to what you want and
            let go. Hold it, and you can carry it to where your thumb is.
          </li>
        )}
      </ol>
    </div>
  );
}
