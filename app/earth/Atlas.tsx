import { useEffect, useRef, useState } from "react";
import { Pick } from "../components/shade/Shade";
import { NX, NZ } from "../engine/matter";
import { LANDS, STATIONS, type Trip, TRIPS } from "./lands";
import { apart, lay } from "./labels";
import type { Level } from "./levels";
import { beyond, SIGHTS } from "./region";
import { Agree, Listen } from "./Sheets";
import type { Goal, Site, Talk } from "./site";
import { useSight } from "./useSight";
import styles from "./atlas.module.scss";

/** What you can do with the map: say where you want to go. */
export interface Go {
  /** An arrow and the small lights show the way. Once more, and they don't. */
  head(id: string, at?: { x: number; z: number }): void;
  /** This is what you want to do next. */
  aim(id: string): void;
  /** By S-Bahn, and that leaves from the platform. */
  ride(id: Trip["id"]): void;
  taxi(): void;
  /** At work now. The clock runs. */
  work(id: string): void;
}

/** How long a name is, more or less. */
const long = (name: string) => name.length * 5.5 + 4;
/** From further away than this there are only cities, and no doors. */
const CLOSE = 0.4;

/** The stories of a place, and what comes next in each of them. */
export function stories(goal: Goal) {
  const { land } = TRIPS.find((t) => t.id === goal.trip)!;
  return TRIPS.filter((t) => t.land === land && t.levels.length).map((t) => {
    const main = t.levels.filter((l) => !l.side);
    const left = main.filter((l) => !goal.done.includes(l.id));
    const now = t.id === goal.trip ? goal.level : null;
    return {
      trip: t,
      next: now ?? left[0] ?? null,
      on: !!now && !goal.want,
      done: main.length - left.length,
      all: main.length,
    };
  });
}

/**
 * What there is to do, and where it is. A tap on the map is where you want to
 * go, and then you go there: nothing in here carries you away.
 */
export function Atlas({
  site,
  goal,
  plan,
  log,
  on,
  go,
}: {
  site: Site;
  goal: Goal;
  plan: Talk | null;
  /** What was said, the latest first. */
  log: string[];
  on: boolean;
  go: Go;
}) {
  const trip = TRIPS.find((t) => t.id === goal.trip)!;
  const { stops } = LANDS[trip.land];
  const [who, setWho] = useState<ReturnType<Site["map"]>>([]);
  const chart = useRef<HTMLCanvasElement>(null);
  const world = site.world();
  const { box, size, sight, put, fly, on: fingers } = useSight(world);
  const { w, h } = size;
  const o = site.corner();
  /** What is around you, or all of the land if you are in the middle of it. */
  const home = () => {
    const [me] = who;
    const inside =
      !world || !me || (me.x >= 0 && me.z >= 0 && me.x < NX && me.z < NZ);
    return {
      x: o.x + (inside ? NX / 2 : me.x),
      z: o.z + (inside ? NZ / 2 : me.z),
      k: w / NX,
    };
  };
  const begin = useRef(home);
  begin.current = home;
  // Every time you open it, it is where you are.
  useEffect(() => {
    if (w) put(begin.current());
  }, [w, on, put, goal.trip]);
  useEffect(() => {
    const draw = () => {
      if (chart.current && sight) setWho(site.map(chart.current, sight));
    };
    draw();
    if (!on) return;
    const t = setInterval(draw, 300);
    return () => clearInterval(t);
  }, [site, on, goal, sight]);

  const k = sight?.k ?? 0;
  /** From your land to the picture, in pixels. */
  const px = (x: number) => (x + o.x - (sight?.x ?? 0)) * k + w / 2;
  const py = (z: number) => (z + o.z - (sight?.z ?? 0)) * k + h / 2;
  const at = (x: number, z: number) => ({ left: px(x), top: py(z) });
  const seen = (x: number, z: number, edge = 8) =>
    px(x) > edge && py(z) > edge && px(x) < w - edge && py(z) < h - edge;
  const close = k >= CLOSE;

  const gates = site.gates().filter((g) => close && seen(g.x, g.z));
  const all = stories(goal);
  const others = all.filter((q) => !q.on && q.next);
  const todo = all
    .flatMap(({ next, trip: t }) => (next ? [{ next, t }] : []))
    .filter(({ next: l }) => close && seen(l.at[0], l.at[1]));
  const places = stops
    .map((s) => {
      const [x, z] = s.pin ?? [s.x, s.z];
      return { ...s, x, z };
    })
    .filter((s) => close && seen(s.x, s.z));
  // What there is to do stays where it is, and the doors step aside.
  const pins = apart(
    [...todo.map(({ next: l }) => l.at), ...gates.map((g) => [g.x, g.z])].map(
      ([x, z]) => [px(x), py(z)] as const,
    ),
    23,
    places.map(({ x, z }) => [px(x), py(z)] as const),
    todo.length,
  );
  const pinned = (i: number) => ({ left: pins[i][0], top: pins[i][1] });
  const sides = lay(
    [
      ...places.map(({ x, z, name }) => ({
        x: px(x),
        y: py(z),
        wide: long(name),
      })),
      ...pins.map(([x, y]) => ({ x, y })),
    ],
    w,
    h,
  );
  const { want, level } = goal;
  const aim = want ? ([want.x, want.z] as const) : level?.at;
  const me = who[0];

  return (
    <div className={styles.atlas} data-step={3}>
      <div className={styles.brief} data-read="">
        {plan ? (
          <Agree plan={plan} drop={() => site.drop()} />
        ) : want ? (
          <section>
            <button type="button" onClick={go.taxi}>
              🚕 Taxi
            </button>
            <h2>
              {want.icon} {want.name}
            </h2>
            <p>
              The arrow shows you the way{far(site)}.{" "}
              <button
                type="button"
                className={styles.word}
                onClick={() => go.head(want.id)}
              >
                Forget it
              </button>
            </p>
          </section>
        ) : level ? (
          <section>
            {level.job ? (
              <button type="button" onClick={() => go.work(level.id)}>
                Start · {level.job.pay} €
              </button>
            ) : (
              <button type="button" onClick={go.taxi}>
                🚕 Taxi
              </button>
            )}
            <h2>
              {level.icon} {level.title}
            </h2>
            <p lang="de">
              {level.de} <Listen text={level.de} />
            </p>
            <p>{level.how}</p>
          </section>
        ) : (
          <p>Everything is done here. The S-Bahn goes on.</p>
        )}
        {others.length > 0 && (
          <ul className={styles.stories} aria-label="What else there is to do">
            {others.map(({ trip: t, next, done, all }) => (
              <li key={t.id}>
                <button type="button" onClick={() => go.aim(next!.id)}>
                  <span>{next!.icon}</span>
                  <b>{next!.title}</b>
                  <small>
                    {t.short} {done}/{all}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Checklist goal={goal} go={go} />
        {log.length > 0 && (
          <ol aria-label="What was said">
            {log.map((text, i) => (
              <li key={log.length - i}>{text}</li>
            ))}
          </ol>
        )}
      </div>

      <div
        ref={box}
        className={styles.map}
        data-own=""
        {...fingers}
        onClick={(e) => {
          if (!sight || (e.target as HTMLElement).closest("button")) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = sight.x + (e.clientX - r.left - w / 2) / k - o.x;
          const z = sight.z + (e.clientY - r.top - h / 2) / k - o.z;
          go.head("mark", { x, z });
        }}
      >
        <canvas ref={chart} />
        {places.map((s, i) => (
          <Pick
            key={s.id}
            name={s.name}
            at={[s.x, s.z]}
            className={`${styles.place} ${styles[sides[i] ?? "none"] ?? ""}`}
            style={at(s.x, s.z)}
            go={() => go.head(s.id)}
          >
            <i />
            {sides[i] && <span>{s.name}</span>}
          </Pick>
        ))}
        {gates.map((g, i) => (
          <Pick
            key={g.id}
            name={g.name}
            more="You can go in"
            at={[g.x, g.z]}
            className={`${styles.pin} ${styles.gate}`}
            style={pinned(todo.length + i)}
            go={() => go.head(g.id)}
          >
            {g.icon}
          </Pick>
        ))}
        {todo.map(({ next: l, t }, i) => (
          <Pick
            key={t.id}
            name={l.title}
            more={[l.place, l.job?.pay && `${l.job.pay} €`]
              .filter(Boolean)
              .join(" · ")}
            on={level?.id === l.id && !want}
            at={l.at}
            className={`${styles.pin} ${styles.todo}`}
            style={pinned(i)}
            go={() => go.aim(l.id)}
          >
            {l.icon}
          </Pick>
        ))}
        {world &&
          sight &&
          beyond(sight, w, h).map((s) => (
            <button
              key={s.id}
              type="button"
              className={styles.beyond}
              style={{ left: s.x, top: s.y }}
              onClick={() => {
                const { x, z } = SIGHTS.find((q) => q.id === s.id)!;
                fly({ x, z });
              }}
            >
              {Math.cos(s.turn) < -0.3 && (
                <i style={{ transform: `rotate(${s.turn}rad)` }}>➤</i>
              )}
              {s.name}
              {Math.cos(s.turn) >= -0.3 && (
                <i style={{ transform: `rotate(${s.turn}rad)` }}>➤</i>
              )}
            </button>
          ))}
        {me && !seen(me.x, me.z, 0) && (
          <button
            type="button"
            className={styles.back}
            aria-label="Back to where you are"
            onClick={() => fly(home())}
          >
            ◎
          </button>
        )}
        {aim && seen(aim[0], aim[1], 0) && (
          <i
            className={styles.aim}
            data-want={want ? "" : undefined}
            style={at(aim[0], aim[1])}
          />
        )}
        {who.map((q, i) => (
          <i
            key={i}
            className={styles.who}
            data-you={q.you || undefined}
            style={{
              ...at(q.x, q.z),
              transform: `translate(-50%, -50%) rotate(${Math.PI - q.yaw}rad)`,
            }}
          />
        ))}
      </div>

      <div className={styles.train} role="group" aria-label="S-Bahn">
        {STATIONS.map((t) => (
          <Pick
            key={t.id}
            name={t.name}
            more={t.land === trip.land ? "You are here" : t.line}
            className={styles.stop}
            go={() => go.ride(t.id)}
          >
            <i data-here={t.land === trip.land || undefined} />
            <span>{t.short}</span>
          </Pick>
        ))}
      </div>
    </div>
  );
}

/** How far it is by road, if it is worth a word. */
function far(site: Site) {
  const m = site.far();
  return m > 900 ? `, ${(m / 1000).toFixed(1)} km by road` : "";
}

/** All there is to do in this place, to do it once more or before its time. */
function Checklist({ goal, go }: { goal: Goal; go: Go }) {
  const all = stories(goal).flatMap(({ trip }) => trip.levels);
  const done = (l: Level) => goal.done.includes(l.id);
  if (!all.length) return null;
  return (
    <details className={styles.check}>
      <summary>
        All {all.length}, {all.filter(done).length} done
      </summary>
      <ul>
        {all.map((l) => (
          <li key={l.id}>
            <button type="button" onClick={() => go.aim(l.id)}>
              <span>{done(l) ? "✓" : l.icon}</span> {l.title}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
