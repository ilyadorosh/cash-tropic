"use client";

/* SOUP. Thirty-six little ones are asleep: everything a body needs and cannot
   make. You wake them with real plants, and the numbers are real too. */

import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { AT, NEEDS, type Need, WALL, need } from "./body";
import { creatureSrc, guestsSrc, vegSrc } from "./draw";
import { Cell } from "./Cell";
import { Notes } from "./Notes";
import { HELPERS, PARTS, PLANTS, TONGUES, plant } from "./plants";
import { PotView } from "./Pot";
import { recipe } from "./recipe";
import {
  FEWEST,
  GOOD,
  type Help,
  type Pot,
  type Way,
  gives,
  read,
  sum,
  write,
} from "./sum";
import * as kept from "./kept";
import * as sound from "./sound";
import s from "./soup.module.scss";

type Pick = { plant: string } | { need: string } | { help: string } | null;
type Open = "plant" | "need" | "recipe" | "cell" | null;

const pct = (x: number) => `${Math.round(x * 100)} %`;
const nice = (n: number) =>
  n >= 100 ? Math.round(n).toLocaleString("en") : String(+n.toPrecision(2));

export function Soup({ back }: { back?: () => void }) {
  const [pot, setPot] = useState<Pot>({});
  const [help, setHelp] = useState<Help>({});
  const [way, setWay] = useState<Way>("soup");
  const [pick, setPick] = useState<Pick>(null);
  const [open, setOpen] = useState<Open>(null);
  const [mute, setMute] = useState(false);
  const [said, setSaid] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  const now = useMemo(() => sum(pot, help, way), [pot, help, way]);
  const count = Object.values(pot).reduce((a, b) => a + b, 0);

  // ── kept on this device, or brought along in the link ──
  useEffect(() => {
    let got = read(window.location.hash);
    const was = kept.look();
    if (was.mute) {
      setMute(true);
      sound.loud(false);
    }
    got ??= read(was.soup || "");
    if (got) {
      setPot(got.pot);
      setHelp(got.help);
      setWay(got.way);
    }
    // the next render is the one that came from here, not from a hand
    requestAnimationFrame(() => (loaded.current = true));
  }, []);
  useEffect(() => {
    if (loaded.current) kept.keep({ soup: write(pot, help, way), mute });
  }, [pot, help, way, mute]);

  // ── who has just woken up? ──
  const before = useRef<Sum>();
  useEffect(() => {
    const was = before.current;
    before.current = now.share;
    if (!was || !loaded.current) return;
    const woke = WALL.filter(
      (n) => was[AT[n.id]] < 1 && now.share[AT[n.id]] >= 1,
    );
    woke
      .slice(0, 8)
      .forEach((n, i) => sound.bell(WALL.indexOf(n), 0.3 + i * 0.07));
    if (woke.length && now.awake === WALL.length) sound.all();
  }, [now]);

  const fly = (id: string) => {
    const box = root.current;
    const from = box?.querySelector("canvas")?.getBoundingClientRect();
    if (!box || !from || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    WALL.map((n) => ({ n, g: gives(id, n.id, way) }))
      .filter(({ n, g }) => g > 0.04 && now.share[AT[n.id]] < 1)
      .sort((a, b) => b.g - a.g)
      .slice(0, 9)
      .forEach(({ n, g }, i) => {
        const to = box
          .querySelector(`[data-n="${n.id}"]`)
          ?.getBoundingClientRect();
        if (!to) return;
        const dot = document.createElement("i");
        dot.className = s.spark;
        const size = 9 + Math.min(1, g) * 12;
        dot.style.cssText = `width:${size}px;height:${size}px;background:${n.color}`;
        document.body.append(dot);
        const x0 = from.left + from.width / 2 + (Math.random() - 0.5) * 90,
          y0 = from.top + from.height * 0.5,
          x1 = to.left + to.width / 2,
          y1 = to.top + to.height * 0.4;
        dot
          .animate(
            [
              { transform: `translate(${x0}px,${y0}px) scale(.3)`, opacity: 0 },
              {
                transform: `translate(${x0 + (x1 - x0) * 0.35}px,${y0 + (y1 - y0) * 0.72}px) scale(1.15)`,
                opacity: 1,
                offset: 0.45,
              },
              { transform: `translate(${x1}px,${y1}px) scale(.5)`, opacity: 1 },
            ],
            {
              duration: 430 + i * 35,
              delay: 130,
              easing: "ease-in-out",
              fill: "both",
            },
          )
          .finished.finally(() => dot.remove());
      });
  };

  const shake = (id: string) =>
    root.current?.querySelector(`[data-p="${id}"]`)?.animate(
      [0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 260 },
    );

  const add = (id: string) => {
    const p = plant(id);
    setPick({ plant: id });
    setSaid("");
    if (way === "juice" && !p.press) {
      shake(id);
      setSaid(
        p.part === "seed" || p.part === "fungus" || id === "potato"
          ? `No press gets juice out of ${p.name.toLowerCase()}. They need the fire.`
          : `Nobody drinks ${p.name.toLowerCase()}. In a soup it is good.`,
      );
      return;
    }
    if ((pot[id] || 0) >= p.max) {
      shake(id);
      setSaid(`That is enough ${p.name.toLowerCase()} for one day.`);
      return;
    }
    fly(id);
    sound.plop(p.g);
    setPot({ ...pot, [id]: (pot[id] || 0) + 1 });
  };
  const take = useCallback((id: string) => {
    sound.lift();
    setSaid("");
    setPick({ plant: id });
    setPot((was) => {
      const next = { ...was, [id]: (was[id] || 0) - 1 };
      if (next[id] <= 0) delete next[id];
      return next;
    });
  }, []);
  const aid = (id: (typeof HELPERS)[number]["id"]) => {
    sound.click();
    setSaid("");
    setPick({ help: id });
    setHelp({ ...help, [id]: !help[id] });
  };

  const send = async () => {
    const url = `${window.location.origin}/soup#${write(pot, help, way)}`;
    const text = `My ${way} wakes ${now.awake} of 36.`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches)
        await navigator.share({ title: "Soup", text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setPick(null);
        setSaid("Copied. Send it to somebody who should eat something.");
      }
    } catch {}
  };

  const chosen = pick && "need" in pick ? need(pick.need) : null;
  const last4 = WALL.filter((n) => ["B12", "D", "Na", "I"].includes(n.id));
  const onlyLast =
    now.awake < WALL.length &&
    WALL.every((n) => now.share[AT[n.id]] >= 1 || last4.includes(n));

  // ── the one line that says what is next ──
  let strip: ReactNode;
  if (said)
    strip = (
      <p className={s.say} role="status">
        {said}
      </p>
    );
  else if (pick && "plant" in pick) {
    const p = plant(pick.plant);
    const n = pot[p.id] || 0;
    strip = (
      <>
        <button className={s.who} onClick={() => setOpen("plant")}>
          <img src={vegSrc(p.id)} alt="" />
          <span>
            <b>{p.name}</b> <i>{p.latin}</i>
            <small>
              {PARTS[p.part].split(":")[0]} · {p.one}, {p.g} g
            </small>
          </span>
          <em className={s.more}>more</em>
        </button>
        <span className={s.count}>
          <button
            onClick={() => take(p.id)}
            disabled={!n}
            aria-label={`Less ${p.name}`}
          >
            −
          </button>
          <output>{n}</output>
          <button
            onClick={() => add(p.id)}
            disabled={n >= p.max}
            aria-label={`More ${p.name}`}
          >
            +
          </button>
        </span>
      </>
    );
  } else if (chosen) {
    const x = now.share[AT[chosen.id]];
    strip = (
      <button className={s.who} onClick={() => setOpen("need")}>
        <img
          src={
            chosen.kind === "guest"
              ? guestsSrc(glad(x))
              : creatureSrc(chosen.id, x >= 1 ? "awake" : "asleep")
          }
          alt=""
        />
        <span>
          <b>{chosen.name}</b> <i>{pct(x)}</i>
          <small>{chosen.job}</small>
        </span>
        <em className={s.more}>more</em>
      </button>
    );
  } else if (pick && "help" in pick) {
    const h = HELPERS.find((x) => x.id === pick.help)!;
    strip = (
      <div className={s.who}>
        <img src={vegSrc(h.id)} alt="" />
        <span>
          <b>{h.name}</b>
          <small>{h.does}</small>
        </span>
      </div>
    );
  } else if (now.awake === WALL.length)
    strip = (
      <p className={s.say}>
        <b>All awake.</b>{" "}
        {now.kinds > FEWEST
          ? `You used ${now.kinds} plants. It also works with ${FEWEST}, and there is exactly one way.`
          : "With five plants! Of 42,504 ways to pick five, only this one works."}
      </p>
    );
  else if (!count)
    strip = (
      <p className={s.say}>
        <b>Tap a plant.</b> The ones up there sleep because your body cannot
        make them.{" "}
        <button
          className={s.link}
          onClick={() => {
            setPot(GOOD.pot);
            setHelp(GOOD.help);
            setWay("soup");
          }}
        >
          Show me one that works
        </button>
      </p>
    );
  else
    strip = (
      <p className={s.say}>
        <b>{WALL.length - now.awake} are still asleep.</b> Tap one of them, and
        the shelf shows you who feeds it.
      </p>
    );
  if (onlyLast && !said && !(pick && "help" in pick))
    strip = (
      <p className={s.say}>
        <b>{now.awake} of 36.</b> No plant has the rest. For that you need salt,
        sea, sun and bacteria: the four on the right.
      </p>
    );

  const Bar = (
    <div className={s.acts}>
      <button
        className={s.eat}
        disabled={!count}
        onClick={() => setOpen("cell")}
      >
        Eat it
      </button>
      <button disabled={!count} onClick={() => setOpen("recipe")}>
        Recipe
      </button>
      <button disabled={!count} onClick={send}>
        Send
      </button>
      <button
        disabled={!count && !Object.keys(help).length}
        onClick={() => {
          sound.lift();
          setPot({});
          setHelp({});
          setPick(null);
          setSaid("");
        }}
      >
        Empty
      </button>
    </div>
  );

  return (
    <div
      ref={root}
      className={s.game}
      data-all={now.awake === WALL.length || undefined}
    >
      <header className={s.head}>
        {back ? (
          <button aria-label="Back" className={s.home} onClick={back}>
            ←
          </button>
        ) : (
          <Link href="/" aria-label="Home" className={s.home}>
            ←
          </Link>
        )}
        <h1>
          SOUP<span>♥</span>
        </h1>
        <p className={s.score} role="status">
          <b>
            {now.awake}
            <small>/36</small>
          </b>
          <span>
            {now.kinds} plants<i> · {(now.grams / 1000).toFixed(1)} kg</i> ·{" "}
            {Math.round(now.kcal).toLocaleString("en")} kcal
          </span>
        </p>
        <button
          className={s.mute}
          aria-pressed={!mute}
          aria-label="Sound"
          onClick={() => {
            sound.loud(mute);
            setMute(!mute);
          }}
        >
          {mute ? "♪̸" : "♪"}
        </button>
      </header>

      <section className={s.wall} aria-label="What your body cannot make">
        {WALL.map((n) => (
          <One
            key={n.id}
            n={n}
            x={now.share[AT[n.id]]}
            on={chosen?.id === n.id}
            tap={() => {
              setSaid("");
              setPick(chosen?.id === n.id ? null : { need: n.id });
            }}
          />
        ))}
      </section>

      <section className={s.stage}>
        <div className={s.left}>
          <div className={s.way} role="group" aria-label="Soup or juice">
            {(["soup", "juice"] as const).map((w) => (
              <button
                key={w}
                aria-pressed={way === w}
                onClick={() => {
                  sound.click();
                  setWay(w);
                  setPick(null);
                  setSaid(
                    w === "juice"
                      ? "The press: vitamins into the glass, fibre stays behind. Watch your bacteria."
                      : "The fire: half of the vitamin C is lost, but beans and grain open up.",
                  );
                }}
              >
                <img src={vegSrc(w === "soup" ? "bowl" : "juice")} alt="" />
                {w === "soup" ? "Soup" : "Juice"}
              </button>
            ))}
          </div>
          <button
            className={s.guests}
            data-n="fib"
            aria-pressed={chosen?.id === "fib"}
            onClick={() => {
              setSaid("");
              setPick(chosen?.id === "fib" ? null : { need: "fib" });
            }}
          >
            <img src={guestsSrc(glad(now.share[AT.fib]))} alt="" />
            <span
              className={s.meter}
              style={{ "--p": Math.min(1, now.share[AT.fib]) } as CSSProperties}
            />
            your bacteria
          </button>
        </div>
        <div className={s.big} aria-hidden>
          {now.awake}
          <small>/36</small>
        </div>
        <PotView
          className={s.pot}
          pot={pot}
          way={way}
          grams={now.grams}
          onTake={take}
          label={
            count
              ? `The pot: ${PLANTS.filter((p) => pot[p.id])
                  .map((p) => `${pot[p.id]} × ${p.name}`)
                  .join(", ")}`
              : "An empty pot"
          }
        />
        <div className={s.right}>
          {HELPERS.map((h) => (
            <button
              key={h.id}
              aria-pressed={!!help[h.id]}
              aria-label={h.name}
              onClick={() => aid(h.id)}
            >
              <img src={vegSrc(h.id)} alt="" />
            </button>
          ))}
        </div>
      </section>

      <div className={s.strip}>{strip}</div>

      <section className={s.shelf} aria-label="Plants">
        {PLANTS.map((p) => {
          const n = pot[p.id] || 0;
          const g = chosen ? gives(p.id, chosen.id, way) : 0;
          return (
            <button
              key={p.id}
              data-p={p.id}
              className={s.veg}
              data-in={n || undefined}
              data-no={(way === "juice" && !p.press) || undefined}
              aria-label={`${p.name}, ${n} in the pot`}
              onClick={() => add(p.id)}
              style={
                chosen
                  ? ({
                      "--g": Math.min(1, g),
                      "--c": chosen.color,
                    } as CSSProperties)
                  : undefined
              }
            >
              {chosen && <i className={s.gain} />}
              <img src={vegSrc(p.id)} alt="" />
              <span>{p.name}</span>
              {n > 0 && <b>{n}</b>}
              {chosen && g >= 0.005 && <em>{pct(g)}</em>}
            </button>
          );
        })}
      </section>
      {Bar}

      <Notes />

      {open && (
        <Sheet
          wide={open === "cell"}
          close={() => setOpen(null)}
          title={
            open === "recipe"
              ? way === "soup"
                ? "Cook it"
                : "Press it"
              : open === "cell"
                ? "Now you are the cell"
                : undefined
          }
        >
          {open === "plant" && pick && "plant" in pick && (
            <PlantCard id={pick.plant} way={way} />
          )}
          {open === "need" && chosen && (
            <NeedCard n={chosen} x={now.share[AT[chosen.id]]} way={way} />
          )}
          {open === "recipe" && (
            <Recipe pot={pot} help={help} way={way} kcal={now.kcal} />
          )}
          {open === "cell" && <Cell share={now.share} />}
        </Sheet>
      )}
    </div>
  );
}

type Sum = number[];
const glad = (x: number) => (x >= 1 ? 3 : x > 0.66 ? 2 : x > 0.33 ? 1 : 0);

function One({
  n,
  x,
  on,
  tap,
}: {
  n: Need;
  x: number;
  on: boolean;
  tap: () => void;
}) {
  const up = x >= 1;
  return (
    <button
      data-n={n.id}
      className={s.one}
      data-kind={n.kind}
      data-up={up || undefined}
      aria-pressed={on}
      aria-label={`${n.name}, ${pct(x)}`}
      onClick={tap}
      style={{ "--p": Math.min(1, x) } as CSSProperties}
    >
      <img src={creatureSrc(n.id, "grey")} alt="" />
      <img
        className={s.full}
        src={creatureSrc(n.id, up ? "awake" : "asleep")}
        alt=""
      />
      <span>{n.sign}</span>
    </button>
  );
}

function Sheet({
  title,
  close,
  children,
  wide,
}: {
  title?: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`${s.sheet} ${wide ? s.wide : ""}`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className={s.page}>
        <button className={s.close} onClick={close} aria-label="Close">
          ✕
        </button>
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </dialog>
  );
}

function PlantCard({ id, way }: { id: string; way: Way }) {
  const p = plant(id);
  const best = WALL.map((n) => ({ n, g: gives(id, n.id, way) }))
    .sort((a, b) => b.g - a.g)
    .slice(0, 9);
  const say = (text: string, lang: string) => {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.85;
    speechSynthesis.speak(u);
  };
  return (
    <>
      <div className={s.top}>
        <img src={vegSrc(id)} alt="" />
        <div>
          <h2>{p.name}</h2>
          <p>
            <i>{p.latin}</i>, {p.family}
          </p>
          <p>You eat {PARTS[p.part]}.</p>
        </div>
      </div>
      <p>{p.fact}</p>
      <div className={s.said}>
        {TONGUES.map(([code, lang, tongue], i) => (
          <button
            key={code}
            lang={code}
            title={tongue}
            onClick={() => say(p.said[i], lang)}
          >
            <small>{code}</small>
            {p.said[i]}
          </button>
        ))}
      </div>
      <h3>
        {p.one}, {p.g} g, brings this much of a day
      </h3>
      <ul className={s.bars}>
        {best.map(({ n, g }) => (
          <li key={n.id}>
            <img src={creatureSrc(n.id, "awake")} alt="" />
            <span>{n.name.split(",")[0]}</span>
            <i style={{ "--g": Math.min(1, g) } as CSSProperties} />
            <b>{pct(g)}</b>
          </li>
        ))}
      </ul>
      <p className={s.src}>
        Look it up: USDA “{p.usda}”, IFCT 2017 {p.ifct}.
      </p>
    </>
  );
}

function NeedCard({ n, x, way }: { n: Need; x: number; way: Way }) {
  const best = PLANTS.map((p) => ({ p, g: gives(p.id, n.id, way) }))
    .filter(({ g }) => g > 0.004)
    .sort((a, b) => b.g - a.g)
    .slice(0, 7);
  const help = HELPERS.find(
    (h) => h.gives[n.id] || (n.id === "D" && h.id === "sun"),
  );
  return (
    <>
      <div className={s.top}>
        <img
          src={
            n.kind === "guest"
              ? guestsSrc(glad(x))
              : creatureSrc(n.id, x >= 1 ? "awake" : "asleep")
          }
          alt=""
        />
        <div>
          <h2>{n.name}</h2>
          <p>
            {nice(x * n.day)} of {nice(n.day)} {n.unit} a day
          </p>
        </div>
      </div>
      <p>{n.job}</p>
      <p>
        <b>Its door.</b> {n.door} {n.choice}
      </p>
      {best.length > 0 && (
        <>
          <h3>One portion brings this much of a day</h3>
          <ul className={s.bars}>
            {best.map(({ p, g }) => (
              <li key={p.id}>
                <img src={vegSrc(p.id)} alt="" />
                <span>{p.name}</span>
                <i style={{ "--g": Math.min(1, g) } as CSSProperties} />
                <b>{pct(g)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      {help && (
        <p className={s.aid}>
          <img src={vegSrc(help.id)} alt="" /> {help.does}
        </p>
      )}
    </>
  );
}

function Recipe({
  pot,
  help,
  way,
  kcal,
}: {
  pot: Pot;
  help: Help;
  way: Way;
  kcal: number;
}) {
  const [people, setPeople] = useState(1);
  const r = recipe(pot, help, way, people);
  return (
    <>
      <div className={s.people} role="group" aria-label="For how many">
        {[1, 2, 4, 8].map((n) => (
          <button
            key={n}
            aria-pressed={people === n}
            onClick={() => setPeople(n)}
          >
            {n === 1 ? "for me" : `for ${n}`}
          </button>
        ))}
      </div>
      <ul className={s.things}>
        {r.things.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <ol className={s.steps}>
        {r.steps.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      {r.bowls > 0 && (
        <p>
          <b>
            About {r.bowls} {r.bowls > 1 ? "bowls" : "bowl"}
          </b>
          , for one day and {people === 1 ? "one person" : `${people} people`}.{" "}
          {kcal < 1700 &&
            `It has only ${Math.round(kcal)} kcal a person, so there is room for bread. `}
          {people > 1 && "Take half of it next door."}
        </p>
      )}
    </>
  );
}
