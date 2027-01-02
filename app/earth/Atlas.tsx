import { useEffect, useState } from "react";
import { Pick } from "../components/shade/Shade";
import { NX, NZ } from "../engine/matter";
import { LANDS, STATIONS, type Trip, TRIPS } from "./lands";
import { apart, lay } from "./labels";
import type { Level } from "./levels";
import { Agree, Listen } from "./Sheets";
import type { Goal, Site, Talk } from "./site";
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
const at = (x: number, z: number) => ({
  left: `${(x / NX) * 100}%`,
  top: `${(z / NZ) * 100}%`,
});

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
  chart,
  go,
}: {
  site: Site;
  goal: Goal;
  plan: Talk | null;
  /** What was said, the latest first. */
  log: string[];
  on: boolean;
  chart: { current: HTMLCanvasElement | null };
  go: Go;
}) {
  const trip = TRIPS.find((t) => t.id === goal.trip)!;
  const { stops } = LANDS[trip.land];
  const [who, setWho] = useState<ReturnType<Site["map"]>>([]);
  const [wide, setWide] = useState(0);
  useEffect(() => {
    const draw = () => {
      if (!chart.current) return;
      setWho(site.map(chart.current));
      setWide(chart.current.clientWidth);
    };
    draw();
    if (!on) return;
    const t = setInterval(draw, 300);
    return () => clearInterval(t);
  }, [site, on, chart, goal]);

  const gates = site.gates();
  const all = stories(goal);
  const others = all.filter((q) => !q.on && q.next);
  const todo = all.flatMap(({ next, trip: t }) => (next ? [{ next, t }] : []));
  const places = stops.map((s) => {
    const [x, z] = s.pin ?? [s.x, s.z];
    return { ...s, x, z };
  });
  const k = wide / NX;
  // What there is to do stays where it is, and the doors step aside.
  const pins = apart(
    [...todo.map(({ next: l }) => l.at), ...gates.map((g) => [g.x, g.z])].map(
      ([x, z]) => [x * k, z * k] as const,
    ),
    23,
    places.map(({ x, z }) => [x * k, z * k] as const),
    todo.length,
  );
  const pinned = (i: number) => ({ left: pins[i][0], top: pins[i][1] });
  const sides = lay(
    [
      ...places.map(({ x, z, name }) => ({
        x: x * k,
        y: z * k,
        wide: long(name),
      })),
      ...pins.map(([x, y]) => ({ x, y })),
    ],
    wide,
    NZ * k,
  );
  const { want, level } = goal;
  const aim = want ? ([want.x, want.z] as const) : level?.at;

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
              The arrow shows you the way.{" "}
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
        className={styles.map}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("[data-pick]")) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * NX;
          const z = ((e.clientY - r.top) / r.height) * NZ;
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
        {aim && (
          <i
            className={styles.aim}
            data-want={want ? "" : undefined}
            style={at(aim[0], aim[1])}
          />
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
