"use client";

/* The pot from the kitchen, small, for the front page. Slide along the plants
   and let go: it falls in. Whatever is in here is in the kitchen too. */

import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { type Spot, swell, under } from "../components/shade/pull";
import { AT, WALL } from "./body";
import { vegSrc } from "./draw";
import * as kept from "./kept";
import { PLANTS, plant } from "./plants";
import { PotView } from "./Pot";
import * as sound from "./sound";
import { gives, type Help, type Pot, read, sum, type Way, write } from "./sum";
import s from "./stove.module.scss";

/** Nobody has cooked here yet: these three go first. */
const START: Pot = { onion: 1, carrot: 2, potato: 1 };

export default function Stove() {
  const [pot, setPot] = useState<Pot>({});
  const [help, setHelp] = useState<Help>({});
  const [way, setWay] = useState<Way>("soup");
  const [on, setOn] = useState<string | null>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const was = kept.look();
    sound.loud(!was.mute);
    const got = read(was.soup || "");
    if (!got || !Object.keys(got.pot).length) return setPot(START);
    setPot(got.pot);
    setHelp(got.help);
    setWay(got.way);
  }, []);

  const now = useMemo(() => sum(pot, help, way), [pot, help, way]);
  const change = (id: string, by: number) => {
    const p = plant(id);
    const n = (pot[id] || 0) + by;
    if (n > p.max || n < 0 || (by > 0 && way === "juice" && !p.press)) {
      shelf.current?.querySelector(`[data-p="${id}"]`)?.animate(
        [0, -4, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 240 },
      );
      return;
    }
    if (by > 0) sound.plop(p.g);
    else sound.lift();
    const next = { ...pot, [id]: n };
    if (!n) delete next[id];
    setPot(next);
    kept.keep({ soup: write(next, help, way) });
  };

  // ── sliding along the shelf ──
  const all = useRef<{ els: HTMLElement[]; spots: Spot[] } | null>(null);
  const look = () => {
    const els = Array.from(
      shelf.current!.querySelectorAll<HTMLElement>("[data-p]"),
    );
    all.current = {
      els,
      spots: els.map((e) => {
        const r = e.getBoundingClientRect();
        return {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          w: r.width,
          h: r.height,
        };
      }),
    };
  };
  const near = (x: number, y: number, finger: boolean) => {
    if (!all.current) look();
    const { els, spots } = all.current!;
    spots.forEach((p, i) => {
      const far = Math.hypot(x - p.x, y - p.y);
      els[i].style.setProperty("--k", far < 70 ? swell(far).toFixed(3) : "1");
    });
    const i = under(spots, x, y, finger ? 16 : 2);
    const id = els[i]?.dataset.p ?? null;
    setOn(id);
    const box = shelf.current!.getBoundingClientRect();
    if (i >= 0)
      tip.current!.style.setProperty(
        "--x",
        `${Math.max(74, Math.min(box.width - 74, spots[i].x - box.left))}px`,
      );
    if (i >= 0)
      tip.current!.style.setProperty(
        "--y",
        `${spots[i].y - box.top - spots[i].h / 2 - (finger ? 30 : 6)}px`,
      );
    return id;
  };
  const calm = () => {
    all.current?.els.forEach((e) => e.style.removeProperty("--k"));
    all.current = null;
    setOn(null);
  };
  const held = useRef(false);

  const chosen = on ? plant(on) : null;
  const best = useMemo(() => {
    if (!on) return "";
    const top = WALL.map((n) => ({ n, g: gives(on, n.id, way) }))
      .filter(({ n, g }) => g > 0.05 && now.share[AT[n.id]] < 1)
      .sort((a, b) => b.g - a.g)
      .slice(0, 2)
      .map(({ n }) => n.name.split(",")[0]);
    return top.join(" · ") || "You have enough of what is in it";
    // While a finger rests on it, the words stay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, way]);

  return (
    <section className={s.stove} aria-label="A pot of soup">
      <header>
        <h2>soup for everyone</h2>
        <p>
          <b>{now.awake}</b> of 36 needs
        </p>
      </header>
      <div className={s.card}>
        <PotView
          pot={pot}
          way={way}
          grams={now.grams}
          onTake={(id) => change(id, -1)}
          className={s.pot}
          label={`A pot with ${now.kinds} kinds of plants in it`}
        />
        <Link
          href="/soup"
          className={s.bars}
          aria-label={`What a body needs in a day and cannot make: ${now.awake} of 36 are there. Into the kitchen.`}
        >
          {WALL.map((n) => (
            <i
              key={n.id}
              data-full={now.share[AT[n.id]] >= 1 || undefined}
              style={
                {
                  "--c": n.color,
                  "--h": Math.min(1, now.share[AT[n.id]]),
                } as CSSProperties
              }
            />
          ))}
        </Link>
        <div
          className={s.shelf}
          ref={shelf}
          data-on={on ? "" : undefined}
          onPointerDown={(e) => {
            held.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            look();
            near(e.clientX, e.clientY, e.pointerType !== "mouse");
          }}
          onPointerMove={(e) => {
            const mouse = e.pointerType === "mouse";
            if (held.current || mouse) near(e.clientX, e.clientY, !mouse);
          }}
          onPointerUp={(e) => {
            const mouse = e.pointerType === "mouse";
            const id = held.current && near(e.clientX, e.clientY, !mouse);
            held.current = false;
            if (!mouse) calm();
            if (id) change(id, 1);
          }}
          onPointerCancel={() => {
            held.current = false;
            calm();
          }}
          onPointerLeave={() => !held.current && calm()}
        >
          {PLANTS.map((p) => (
            <button
              key={p.id}
              type="button"
              data-p={p.id}
              data-in={pot[p.id] || undefined}
              data-no={(way === "juice" && !p.press) || undefined}
              aria-label={`${p.name}, ${pot[p.id] || 0} in the pot`}
              // The finger is done above. This is for the keyboard.
              onClick={(e) => e.detail === 0 && change(p.id, 1)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={vegSrc(p.id)} alt="" draggable={false} />
            </button>
          ))}
          <div
            className={s.tip}
            ref={tip}
            data-on={on ? "" : undefined}
            aria-hidden="true"
          >
            <b>
              {chosen?.name} <i>{chosen?.said[0]}</i>
            </b>
            {best}
          </div>
        </div>
        <footer>
          <span>Tap in the pot to take one out.</span>
          <Link href="/soup">Into the kitchen →</Link>
        </footer>
      </div>
    </section>
  );
}
