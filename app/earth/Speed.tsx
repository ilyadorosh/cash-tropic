import { useEffect, useState } from "react";
import {
  BEAT,
  type Device,
  type Lap,
  type Meter,
  PARTS,
  report,
  verdict,
} from "../engine/profile";
import styles from "./work.module.scss";

const device = (): Device => {
  const n = navigator as Navigator & { deviceMemory?: number };
  const heap = (performance as any).memory?.usedJSHeapSize;
  return {
    cores: n.hardwareConcurrency,
    memory: n.deviceMemory,
    heap: heap && Math.round(heap / 1e6),
  };
};
/** Shows where the time goes on this very device. Nothing of it is sent. */
export function Speed({
  read,
  race,
}: {
  read(): Meter | undefined;
  race(): Promise<Lap[]> | undefined;
}) {
  const [m, setM] = useState(read);
  const [laps, setLaps] = useState<Lap[]>([]);
  const [going, setGoing] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setM(read()), 500);
    return () => clearInterval(t);
  }, [read]);
  if (!m) return null;
  const d = device();
  const most = Math.max(BEAT, ...m.ms.slice(1));
  const words = verdict(m, laps);
  return (
    <>
      <p className={styles.sum}>
        <b>{Math.round(1000 / m.ms[0])}</b>
        <span>pictures per second. 60 is smooth.</span>
      </p>
      <dl className={styles.bars}>
        {PARTS.map((p, k) => (
          <div key={p}>
            <dt>{p}</dt>
            <dd>{m.ms[k + 1].toFixed(1)} ms</dd>
            <i style={{ width: `${(m.ms[k + 1] / most) * 100}%` }} />
          </div>
        ))}
      </dl>
      <p className={styles.soft}>
        All of it together has 16.7 ms. What is left over is for the graphics
        chip, and that can only be measured by trying:
      </p>
      {laps.length > 0 && (
        <dl className={styles.bars}>
          {laps.map((l) => (
            <div key={l.pixels}>
              <dt>{Math.round(l.pixels / 1000)},000 pixels</dt>
              <dd>{Math.round(1000 / l.ms)} per second</dd>
              <i
                style={{ width: `${Math.min(100, (1000 / l.ms / 60) * 100)}%` }}
              />
            </div>
          ))}
        </dl>
      )}
      {words && <p role="status">{words}</p>}
      <p className={styles.soft}>
        {m.size.join(" × ")} pixels now, {(m.land / 1e6).toFixed(0)} MB of land
        {d.heap ? `, ${d.heap} MB for the whole page` : ""}
        {d.memory ? `, ${d.memory} GB in the device` : ""}.
      </p>
      <footer className={styles.two}>
        <button
          type="button"
          className={styles.go}
          disabled={going}
          onClick={async () => {
            setGoing(true);
            setLaps((await race()) ?? []);
            setGoing(false);
          }}
        >
          {going ? "Measuring …" : laps.length ? "Measure again" : "Measure"}
        </button>
        <button
          type="button"
          className={styles.later}
          onClick={() =>
            navigator.clipboard
              ?.writeText(report(m, laps, d))
              .then(() => setCopied(true))
              .catch(() => {})
          }
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </footer>
    </>
  );
}
