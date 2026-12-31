import { type CSSProperties } from "react";
import { type Job, WHO, WHY } from "./jobs";
import type { Level } from "./levels";
import { ahead, PARTS, type Part, type Purse } from "./purse";
import { Listen } from "./Sheets";
import type { Facts, Payday } from "./site";
import styles from "./work.module.scss";

const euro = (n: number) => `${n.toLocaleString("en")} €`;
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** What is left of the time, and of what you carry. */
export function Clock({
  facts,
  job,
  quit,
}: {
  facts: Facts;
  job: Job;
  quit(): void;
}) {
  const left = Math.max(0, facts.left);
  return (
    <button
      type="button"
      className={styles.clock}
      data-late={left < 9 || undefined}
      style={{ "--left": left / job.limit } as CSSProperties}
      aria-label={`${left} seconds left. Stop working`}
      title="Stop working"
      onClick={quit}
    >
      <b>{clock(left)}</b>
      {job.load && (
        <span key={facts.cargo} aria-hidden="true">
          {job.load.icon.repeat(Math.max(0, facts.cargo))}
        </span>
      )}
    </button>
  );
}

/** Somebody asks you for something. */
export function Offer({
  level,
  money,
  start,
  later,
}: {
  level: Level;
  money: number;
  start(): void;
  later(): void;
}) {
  const job = level.job!;
  const who = WHO[job.who];
  return (
    <section className={styles.card} aria-label={level.title}>
      <header>
        <span aria-hidden="true">{who.icon}</span>
        <p>
          <b>{who.name}</b>
          <small>{who.what}</small>
        </p>
        <em aria-label={`You have ${euro(money)}`}>{euro(money)}</em>
      </header>
      <blockquote lang="de">
        {job.says[0]} <Listen text={job.says[0]} />
      </blockquote>
      <p className={styles.soft}>{job.says[1]}</p>
      <p className={styles.what}>
        <b>
          {level.icon} {level.title}
        </b>
        {level.how}
      </p>
      <footer>
        <button type="button" className={styles.go} onClick={start}>
          Start
          <small>
            {clock(job.limit)}
            {job.pay > 0 && ` · ${euro(job.pay)}`}
          </small>
        </button>
        <button type="button" className={styles.later} onClick={later}>
          Not now
        </button>
      </footer>
    </section>
  );
}

/** How it went. */
export function Result({
  day,
  next,
  again,
  garage,
}: {
  day: Payday;
  next(): void;
  again(): void;
  garage?: () => void;
}) {
  const job = day.level.job!;
  const who = WHO[job.who];
  if (day.why)
    return (
      <section className={styles.card} data-lost="" role="alertdialog">
        <h2>{WHY[day.why].title}</h2>
        <p>{day.why === "gone" ? job.load?.gone : WHY[day.why].text}</p>
        {day.pay < 0 && <p className={styles.soft}>{euro(day.pay)}</p>}
        <footer>
          <button type="button" className={styles.go} onClick={again}>
            Again
          </button>
          <button type="button" className={styles.later} onClick={next}>
            Not now
          </button>
        </footer>
      </section>
    );
  return (
    <section className={styles.card} data-won="" role="alertdialog">
      <header>
        <span aria-hidden="true">{who.icon}</span>
        <p>
          <b>{who.name}</b>
          <small>{who.what}</small>
        </p>
        <em>{euro(day.money)}</em>
      </header>
      <blockquote lang="de">
        {job.thanks[0]} <Listen text={job.thanks[0]} />
      </blockquote>
      <p className={styles.soft}>{job.thanks[1]}</p>
      {job.pay > 0 && (
        <p className={styles.sum}>
          <b>+{euro(day.pay)}</b>
          {day.tip > 0 && <span>and {euro(day.tip)} tip</span>}
        </p>
      )}
      <p>{day.level.after}</p>
      <footer>
        <button type="button" className={styles.go} onClick={next}>
          Go on
        </button>
        {garage && (
          <button type="button" className={styles.later} onClick={garage}>
            🔧 Garage
          </button>
        )}
      </footer>
    </section>
  );
}

/** What you can build into your machines. */
export function Garage({
  purse,
  buy,
}: {
  purse: Purse;
  buy(id: Part["id"]): void;
}) {
  return (
    <>
      <p className={styles.sum}>
        <b>{euro(purse.money)}</b>
        <span>
          {purse.jobs === 1 ? "1 job done" : `${purse.jobs} jobs done`}
          {purse.best > 1 && `, ${purse.best} in a row`}
        </span>
      </p>
      <ul className={styles.parts}>
        {PARTS.map((p) => {
          const step = ahead(purse, p);
          const has = purse.parts[p.id] ?? 0;
          return (
            <li key={p.id}>
              <span aria-hidden="true">{p.icon}</span>
              <p>
                <b>{step ? step.name : p.steps[has - 1].name}</b>
                <small>{step ? step.does : "It doesn't get better"}</small>
                <i
                  role="img"
                  aria-label={`${p.name}: ${has} of ${p.steps.length}`}
                >
                  {p.steps.map((_, k) => (
                    <u key={k} data-on={k < has || undefined} />
                  ))}
                </i>
              </p>
              {step ? (
                <button
                  type="button"
                  disabled={step.price > purse.money}
                  onClick={() => buy(p.id)}
                >
                  {euro(step.price)}
                </button>
              ) : (
                <em>✓</em>
              )}
            </li>
          );
        })}
      </ul>
      {!purse.money && !purse.jobs && (
        <p className={styles.soft}>
          Take the S-Bahn to 🏨 Day one. There is work.
        </p>
      )}
    </>
  );
}
