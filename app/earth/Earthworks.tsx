"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  useCallback,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Pull } from "../components/shade/Shade";
import { bell } from "../engine/bell";
import { type Grip, NOTHING } from "./build";
import { visit } from "./city";
import { buzz, createFingers } from "../engine/fingers";
import { Hints, useSkills } from "./Hints";
import { RING } from "./land";
import { Credits } from "./Credits";
import { chats } from "./chats";
import type { Go } from "./Atlas";
import { Deck } from "./Deck";
import { Leave, type World } from "./Leave";
import { type Line, Lines } from "./Lines";
import { Journey } from "./Journey";
import { NoPicture } from "./NoPicture";
import { LANDS, STATIONS, type Trip, TRIPS } from "./lands";
import type { Level } from "./levels";
import { ahead, EMPTY, PARTS } from "./purse";
import { ask as askFor, nameOf, part, repo, signed } from "./repo";
import { trouble, wanted } from "./repo";
import { nameFrom } from "./github";
import { Reader, TownHall } from "./Reader";
import { Speed } from "./Speed";
import { Clock, Garage, Offer, Result } from "./Work";
import type { Kind } from "../engine/machines";
import { type Piece, STONE } from "../engine/matter";
import { Call, Card, type Page, Sheet, Talking, Write } from "./Sheets";
import {
  CALLS,
  type Chat,
  createSite,
  cubic,
  type Facts,
  type Goal,
  type Payday,
  HAND,
  MACHINES,
  steered,
  type Reading,
  type Site,
  type Talk,
} from "./site";
import { linkTo, placeOf } from "./places";
import { askTilt, compass, listen } from "../engine/tilt";
import { setSound, SOUND, sound } from "./voices";
import { wearing } from "../looks/Looks";
import styles from "./earth.module.scss";

/** Only whoever cooks needs a kitchen. */
const Kitchen = dynamic(() => import("../soup/Kitchen"), { ssr: false });
const Quarter = dynamic(() => import("./Quarter"), { ssr: false });

const KEYS: Record<string, string> = {
  w: "up",
  arrowup: "up",
  s: "down",
  arrowdown: "down",
  a: "left",
  arrowleft: "left",
  d: "right",
  arrowright: "right",
  " ": "dig",
  x: "dump",
  r: "rise",
  f: "sink",
};
/** On foot the hands do the digging, and Space is for jumping. */
const FEET: Record<string, string> = { ...KEYS, " ": "rise", f: "dig" };
/** What each machine can do, next to your thumb: what, name, key. */
const LEVERS: Record<Kind, Array<[string, string, string]>> = {
  foot: [],
  car: [],
  drone: [
    ["rise", "▲", "R"],
    ["sink", "▼", "F"],
  ],
  wheel: [
    ["dump", "Dump", "X"],
    ["rise", "▲", "R"],
    ["dig", "Dig", "Space"],
    ["sink", "▼", "F"],
  ],
  dozer: [
    ["dump", "Dump", "X"],
    ["dig", "Dig", "Space"],
  ],
  borer: [
    ["dump", "Dump", "X"],
    ["rise", "▲", "R"],
    ["dig", "Dig", "Space"],
    ["sink", "▼", "F"],
  ],
  lifter: [
    ["dig", "Dig", "Space"],
    ["rise", "▲", "R"],
    ["dump", "Place", "X"],
    ["sink", "▼", "F"],
  ],
  rover: [],
};
const SAID: Record<string, string> = { "▲": "Up", "▼": "Down" };
/** How much of the display you see. Everybody likes that differently. */
const SEEN = ["Faint", "Soft", "Clear"];
const SEEN_AT = "earth-seen";
/** No name to show. Otherwise the place, and the street in it. */
const NOWHERE = ["", ""];
/** Where the button is. */
const DECK_AT = "earth-deck";
/** What was said lately. */
const LOG_AT = "earth-log";
/** This far out it is the map, and the city waits. */
const OUT = 3;
const store = (at: string, what: unknown) => {
  try {
    localStorage.setItem(at, JSON.stringify(what));
  } catch {
    // Only for now, then.
  }
};

/** Whoever copies the address wants to share this very city. */
function address(id: Trip["id"]) {
  const code = id === "repo" && repo().name;
  const inside = part() && `&in=${encodeURIComponent(part())}`;
  history.replaceState(
    null,
    "",
    `/game?mode=earth${code ? `&repo=${code}${inside}` : ""}`,
  );
}

/** Pages of this site. They are not part of the game, so you leave it first. */
const PAGES: Array<[icon: string, name: string, what: string, to: string]> = [
  ["❤️", "Front page", "Where all of this begins", "/"],
  ["🥣", "Soup", "Five plants, a pot, and what a cell needs", "/soup"],
  ["💗", "One number", "A coin rolls around a coin, and draws a heart", "/t"],
  ["🦎", "Gecko", "It grows back when you hurt it", "/nca/player"],
  ["🏝️", "Island", "Everything here as a place", "/world"],
];

const landOf = (id: Trip["id"]) => TRIPS.find((t) => t.id === id)!.land;

export default function Earthworks({ worlds = [] }: { worlds?: World[] }) {
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const deck = useRef<Pull>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const site = useRef<Site | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState("");
  const [kind, setKind] = useState<Kind>("foot");
  const [chosen, setChosen] = useState("Floor");
  const [mine, setMine] = useState<Piece | null>(null);
  const [block, setBlock] = useState(STONE);
  /** The code from a friend's link, until you go there or stay home. */
  const [invited, setInvited] = useState("");
  const [going, setGoing] = useState("");
  const [link, setLink] = useState("");
  const [page, setPage] = useState<Page | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [chat, setChat] = useState<Chat | null>(null);
  /** The door where you knocked: a file, if the city is made of files. */
  const [door, setDoor] = useState("");
  const [voice, setVoice] = useState(0);
  const [plan, setPlan] = useState<Talk | null>(null);
  const [goal, setGoal] = useState<Goal>({
    level: null,
    done: [],
    step: 0,
    trip: "town",
    night: false,
    busy: false,
    purse: EMPTY,
    want: null,
  });
  /** How the last job went, until you have read it. */
  const [payday, setPayday] = useState<Payday | null>(null);
  /** The job you don't want right now. */
  const [later, setLater] = useState("");
  /** You sit in the train. there: the doors open. */
  const [journey, setJourney] = useState<{ to: Trip; there: boolean } | null>(
    null,
  );
  /** The names roll, and the camera flies over the old town. */
  const [credits, setCredits] = useState(false);
  const [won, setWon] = useState<Level | null>(null);
  const [said, setSaid] = useState("");
  const [touch, setTouch] = useState(false);
  /** The name of the place you just came to. */
  const [here, setHere] = useState(NOWHERE);
  /** Nothing new for a while: the display steps back. */
  const [quiet, setQuiet] = useState(false);
  const [seen, setSeen] = useState(1);
  /** Nothing but the picture. */
  const [bare, setBare] = useState(false);
  /** How far the deck is out. Nothing of it, unless you want something. */
  const [step, setStep] = useState(0);
  const [spot, setSpot] = useState(0.5);
  /** You are in bed, and the clock runs on. */
  const [asleep, setAsleep] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [talks, setTalks] = useState<World[]>([]);
  const [look, setLook] = useState("");
  const { can, learn, pass } = useSkills();
  const [facts, setFacts] = useState<Facts>({
    load: 0,
    razed: 0,
    parts: 0,
    closed: false,
    under: false,
    near: "",
    others: 0,
    role: "alone",
    left: -1,
    cargo: 0,
  });
  /** The table for building, and what you hold there. */
  const [grip, setGrip] = useState<Grip>(NOTHING);
  const [kept, setKept] = useState<"" | "there" | "here">("");
  /** What the phone does when you move it: steer and look, or show the way. */
  const [tilt, setTilt] = useState<"" | "lean" | "north">("");
  const building = grip.on;
  // Whoever builds needs the houses all the time.
  const back = building ? 2 : 0;
  const out = step >= OUT;
  const open = !!(page || reading || chat || door || out);
  /** The same, for handlers that were made long ago. */
  const opened = useRef({ open, out, back });
  opened.current = { open, out, back };

  function shut() {
    setPage(null);
    setDoor("");
    setStep((old) => Math.min(old, opened.current.back));
    site.current?.close();
    site.current?.bye();
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
  function show(next: Page) {
    document.exitPointerLock?.();
    site.current?.close();
    site.current?.bye();
    setDoor("");
    setStep((old) => Math.min(old, opened.current.back));
    setPage(next);
  }
  /** As far as you pulled it. The first two steps don't cover anything. */
  function pull(to: number) {
    setStep(to);
    learn("pull");
    if (to >= OUT) document.exitPointerLock?.();
  }
  function unfold(to = OUT) {
    shut();
    setStep(to);
    document.exitPointerLock?.();
  }
  /** Along the signpost, or straight there from the list. */
  function visitFile(path: string) {
    site.current?.travel(path);
    setKind(site.current?.mode() ?? "foot");
    setPage(null);
    setDoor(path);
  }

  // There can be many of them, so they wait until the city stands.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setTalks(chats(router.push)), 600);
    return () => clearTimeout(t);
  }, [ready, router]);

  useEffect(() => {
    setTouch(matchMedia("(pointer: coarse)").matches);
    setLook(wearing());
    try {
      setSeen(Number(localStorage.getItem(SEEN_AT) ?? 1));
      setVoice(sound());
      setLog(JSON.parse(localStorage.getItem(LOG_AT) ?? "[]"));
      const was = JSON.parse(localStorage.getItem(DECK_AT) ?? "{}");
      if (was.spot >= 0) setSpot(was.spot);
    } catch {
      // Then it stays in the middle.
    }
    setInvited(new URLSearchParams(location.search).get("with") ?? "");
    let s: Site;
    try {
      s = createSite(canvas.current!, over.current!, {
        facts: (f) =>
          setFacts((old) =>
            (Object.keys(f) as Array<keyof Facts>).every((k) => old[k] === f[k])
              ? old
              : f,
          ),
        say: setSaid,
        plan: setPlan,
        goal: setGoal,
        won: (l) => {
          setWon(l);
          bell(784, 0.05);
          buzz([12, 50, 24]);
        },
        payday: (p) => {
          setPayday(p);
          setLater("");
          if (p.why) return;
          bell(784, 0.05);
          bell(1047, 0.05, 0.12);
        },
        read: (sign) => {
          setReading(sign);
          // There are links to click on.
          if (!sign) return;
          setPage(null);
          setChat(null);
          document.exitPointerLock?.();
        },
        chat: (c) => {
          setChat(c);
          if (!c) return;
          setPage(null);
          document.exitPointerLock?.();
        },
        place: (name, street = "") => setHere([name, street]),
        door: (id) => {
          setPage(null);
          setDoor(id);
          document.exitPointerLock?.();
        },
        build: setGrip,
        kept: setKept,
        enter: show,
        kind: (k) => {
          setKind(k);
          if (k !== "foot") document.exitPointerLock?.();
        },
        broken: (why) => {
          setReady(false);
          setBroken(why || "It can't be drawn here.");
        },
      });
    } catch (e) {
      setBroken(e instanceof Error ? e.message : "It can't be drawn here.");
      return;
    }
    site.current = s;
    if (process.env.NODE_ENV !== "production") (window as any).__site = s;
    // A link can lead straight to a place, and to what there is to do.
    const asked = new URLSearchParams(location.search);
    const own = asked.get("city");
    const code = nameFrom(asked.get("repo") ?? "");
    const to = placeOf(asked.get("to") ?? "");
    const at = own ? "city" : code ? "repo" : to ? "town" : asked.get("at");
    if (code) askFor(code, asked.get("in") ?? "");
    if (own) visit(own);
    const trip = TRIPS.find(
      (t) =>
        t.id === at ||
        t.levels.some((l) => l.id === at) ||
        LANDS[t.land].stops.some((q) => q.id === at),
    );
    void s
      .open(at === "credits" ? "town" : trip?.id, to ?? undefined)
      .then((k) => {
        if (!k) return;
        setKind(k);
        setReady(true);
        try {
          // Whoever has been here before can't know that there is more now. But
          // whoever came for one place wants to see that place.
          if (!at && localStorage.getItem("earth-new") !== "field") {
            if (localStorage["earth-can"])
              setSaid(
                "New: 🥕 vegetables as tall as houses, on the map at the river.",
              );
            localStorage.setItem("earth-new", "field");
          }
        } catch {
          // Then they find it on their own.
        }
        if (at === "credits") {
          s.fly(true);
          setCredits(true);
          // Afterwards a reload brings you to the city, not to the cinema.
          history.replaceState(null, "", "/game?mode=earth");
        }
        if (to) {
          address("town");
          const exact = /^-?\d/.test(to.id);
          void s.visitSpot(to.x, to.z, exact).then(() => {
            setKind(s.mode() ?? "foot");
            if (!exact) setSaid(`📍 ${to.name}`);
          });
          return;
        }
        if (!at || !trip) return;
        if (trip.levels.some((l) => l.id === at)) s.start(at);
        else s.travel(at);
        setKind(s.mode() ?? "foot");
        const file = trip.id === "repo" && asked.get("file");
        if (trip.id === "repo" && trouble()) show("repo");
        else if (file && s.travel(file)) setDoor(file);
        else if (file) setSaid(`${nameOf(file)} isn't in here any more.`);
        address(trip.id);
      });
    const letGo = createFingers(
      canvas.current!,
      ring.current!,
      () => site.current,
      {
        away() {
          const was = opened.current.open;
          if (was) shut();
          return was;
        },
        // Your own back is where your pockets are.
        you: () => unfold(2),
        can: learn,
      },
    );
    const typing = (e: KeyboardEvent) =>
      (e.target as HTMLElement).closest?.("input, textarea, select");
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape") return shut();
      if (typing(e)) return;
      const key = e.key.toLowerCase();
      // While it is open, the keys go through it, and not through the city.
      if (opened.current.out) {
        const way = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[
          KEYS[key]
        ];
        if (way) {
          e.preventDefault();
          return deck.current?.move(way[0], way[1]);
        }
        if (key === " " || key === "enter") return;
      }
      if (s.build.on && !e.altKey) {
        const far = e.metaKey || e.ctrlKey;
        const does = {
          c: far && s.build.copy,
          v: far && s.build.paste,
          z: far && s.build.undo,
          r: !far && (() => s.build.turn()),
          q: !far && (() => s.look(60, 0)),
          e: !far && (() => s.look(-60, 0)),
          b: !far && (() => s.building(false)),
          "+": !far && (() => s.build.size(1)),
          "-": !far && (() => s.build.size(-1)),
          delete: s.build.remove,
          backspace: s.build.remove,
        }[key];
        if (does) {
          e.preventDefault();
          return does();
        }
        if (!far && KEYS[key]) s.hold(KEYS[key], true);
        if (KEYS[key]) e.preventDefault();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const what = (s.mode() === "foot" ? FEET : KEYS)[key];
      if (what) {
        // Space would also press the button you clicked last.
        e.preventDefault();
        if (e.repeat) return;
        s.hold(what, true);
        if (s.mode() !== "foot") learn("drive");
        else learn(what === "dig" || what === "dump" ? "dig" : "walk");
      } else if (/^[1-8]$/.test(key)) choose(MACHINES[Number(key) - 1].id);
      else if (key === "e") {
        s.act();
        learn("tap");
      } else if (key === "tab" || key === "m") {
        e.preventDefault();
        learn("pull");
        if (opened.current.open) shut();
        else unfold();
      } else if (key === "b") {
        shut();
        document.exitPointerLock?.();
        s.building(true);
      } else if (key === "g") ask();
      else if (key === "t") {
        e.preventDefault();
        show("sign");
      } else if (key === "q") {
        if (s.mode() !== "foot") s.turn();
        else another();
      } else if (key === "c") copy();
      else if (key === "v") s.camera();
    };
    const up = (e: KeyboardEvent) => {
      // It may have been pressed on foot and let go in a machine.
      const key = e.key.toLowerCase();
      if (KEYS[key]) s.hold(KEYS[key], false);
      if (FEET[key]) s.hold(FEET[key], false);
    };
    // With the mouse caught, it looks around by itself, and its buttons work.
    const caught = () => {
      if (document.pointerLockElement === canvas.current) learn("look");
      else ["dig", "dump"].forEach((w) => s.hold(w, false));
    };
    const free = (e: MouseEvent) => {
      if (document.pointerLockElement === canvas.current)
        s.look(e.movementX * 0.45, e.movementY * 0.45);
    };
    const click = (on: boolean) => (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas.current) return;
      if (e.button === 0) s.hold("dig", on);
      if (e.button === 2) s.hold("dump", on);
    };
    const press = click(true);
    const release = click(false);
    // The keyboard of a phone lies on top of the page. The sheet goes above it.
    const eye = window.visualViewport;
    const keyboard = () => {
      const covered = eye ? innerHeight - eye.height - eye.offsetTop : 0;
      root.current?.style.setProperty("--kb", `${Math.max(0, covered)}px`);
    };
    eye?.addEventListener("resize", keyboard);
    eye?.addEventListener("scroll", keyboard);
    document.addEventListener("pointerlockchange", caught);
    document.addEventListener("mousemove", free);
    document.addEventListener("mousedown", press);
    document.addEventListener("mouseup", release);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      letGo();
      eye?.removeEventListener("resize", keyboard);
      eye?.removeEventListener("scroll", keyboard);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      document.removeEventListener("pointerlockchange", caught);
      document.removeEventListener("mousemove", free);
      document.removeEventListener("mousedown", press);
      document.removeEventListener("mouseup", release);
      s.free();
      site.current = null;
    };
    // The handlers only touch refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Turning the phone: with something in your hand it turns that, otherwise
  // it turns what you see.
  useEffect(() => {
    if (!tilt) return;
    if (tilt === "north")
      return compass(
        (yaw, nod) => site.current?.gaze(yaw, nod),
        () => {
          setTilt("");
          setSaid("🧭 No compass here, or the browser keeps it to itself.");
        },
      );
    /** How you held the phone when you took the wheel. That is straight on. */
    let straight: number | null = null;
    const stop = listen(
      (yaw, nod, roll) => {
        const s = site.current;
        if (!s) return;
        if (s.build.on && s.build.lifting) s.build.twist(-roll);
        else if (s.build.on || !steered(s.mode())) s.lean(yaw, nod);
      },
      (right) => {
        const s = site.current;
        if (!s || s.build.on || !steered(s.mode())) {
          straight = null;
          return s?.helm(null);
        }
        straight ??= right;
        s.helm(right - straight);
      },
      () => {
        setTilt("");
        setSaid("📱 This device doesn't tell the browser how it is turned.");
      },
    );
    return () => {
      stop();
      site.current?.helm(null);
    };
  }, [tilt]);
  async function lean(how: "lean" | "north" = "lean") {
    if (tilt === how) return setTilt("");
    if (!(await askTilt()))
      return setSaid("Your phone said no. You can allow it in its settings.");
    setTilt(how);
    setSaid(
      how === "north"
        ? "🧭 Hold it up like a window. North here is north outside."
        : building
          ? "📱 Take hold of something and turn the phone."
          : steered(kind)
            ? "📱 Lean it like a steering wheel. Your left thumb is the pedal."
            : "📱 Turn the phone to look around.",
    );
  }
  function table() {
    shut();
    site.current?.building(true);
  }

  // Somebody came: the sheet makes room for them.
  const company = facts.others > 0;
  useEffect(() => {
    if (company) setPage((p) => (p === "friends" ? null : p));
  }, [company]);
  useEffect(() => site.current?.wait(!!page || out), [page, out]);
  /** You can read it again in the Brief. */
  const note = useCallback((text: string) => {
    setLog((old) => {
      if (old[0] === text) return old;
      const now = [text, ...old].slice(0, 40);
      store(LOG_AT, now);
      return now;
    });
  }, []);
  useEffect(() => {
    if (!said) return;
    note(said);
    const t = setTimeout(() => setSaid(""), 4000 + said.length * 20);
    return () => clearTimeout(t);
  }, [said, note]);
  useEffect(() => {
    if (here === NOWHERE) return;
    const t = setTimeout(() => setHere(NOWHERE), 3600);
    return () => clearTimeout(t);
  }, [here]);
  useEffect(() => {
    if (!won) return;
    note(`✓ ${won.title}: ${won.after}`);
    const t = setTimeout(() => setWon(null), 5000);
    return () => clearTimeout(t);
  }, [won, note]);

  const meter = useCallback(() => site.current?.meter(), []);
  const race = useCallback(() => site.current?.race(), []);
  function work(id: string) {
    setPayday(null);
    setLater("");
    site.current?.start(id);
    setKind(site.current?.mode() ?? "foot");
  }
  /** By S-Bahn. The ride is as long as it takes, and never too short to see. */
  async function rideTo(id: Trip["id"], again = false) {
    const trip = TRIPS.find((t) => t.id === id)!;
    const code = id === "repo";
    const to = code ? { ...trip, name: wanted() } : trip;
    if (facts.role !== "alone") {
      shut();
      return setSaid("You are together here. Go home first, then travel.");
    }
    if (journey || (trip.land === landOf(goal.trip) && !again))
      return code && !journey ? show("repo") : shut();
    shut();
    setHere(NOWHERE);
    setWon(null);
    setPayday(null);
    setLater("");
    setJourney({ to, there: false });
    bell(523, 0.04);
    bell(392, 0.04, 0.22);
    const least = new Promise((done) => setTimeout(done, 3200));
    await new Promise((done) => setTimeout(done, 480));
    await site.current?.go(id);
    await least;
    setJourney({ to, there: true });
    setHere([(code && signed()) || trip.name, ""]);
    address(id);
    setTimeout(() => {
      setJourney(null);
      if (code && trouble()) show("repo");
    }, 620);
  }
  /** On the map you say where you want to go. Then you go there. */
  const go: Go = {
    head(id, at) {
      // The same place once more: never mind.
      const same = id !== "mark" && goal.want?.id === id;
      site.current?.head(same ? "" : id, at);
      if (!same) shut();
    },
    aim(id) {
      setLater("");
      setPayday(null);
      site.current?.aim(id);
      shut();
    },
    ride(id) {
      const land = landOf(id);
      if (land === landOf(goal.trip)) return shut();
      if ((site.current?.to("train") ?? 99) < 7) return void rideTo(id);
      site.current?.head("train");
      shut();
      const to = TRIPS.find((t) => t.id === id)!;
      setSaid(
        `🚆 ${to.name}: the S-Bahn goes there. This way to the platform.`,
      );
    },
    taxi() {
      site.current?.taxi();
      setKind(site.current?.mode() ?? "foot");
      shut();
    },
    work(id) {
      setWon(null);
      shut();
      work(id);
    },
  };
  /** Whoever sleeps wakes up when the light has changed. */
  function sleep() {
    shut();
    setAsleep(true);
    setTimeout(() => site.current?.dusk(!goal.night), 700);
    setTimeout(() => setAsleep(false), 3200);
  }
  function clear(on: boolean) {
    setBare(on);
    // An iPhone can't do this. There the buttons are gone all the same.
    if (on) void root.current?.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
  }
  useEffect(() => {
    // Whoever leaves the full screen with Escape wants the buttons back.
    const left = () => {
      if (!document.fullscreenElement) setBare(false);
    };
    document.addEventListener("fullscreenchange", left);
    return () => document.removeEventListener("fullscreenchange", left);
  }, []);
  useEffect(() => {
    setStep(opened.current.back);
  }, [building]);
  function choose(next: Kind) {
    site.current?.use(next);
    setKind(next);
    shut();
  }
  function lay(m: number) {
    setBlock(m);
    site.current?.block(m);
  }
  /** The next thing to build with. */
  function another() {
    setBlock((old) => {
      const i = HAND.findIndex((h) => h.m === old);
      const next = HAND[(i + 1) % HAND.length].m;
      site.current?.block(next);
      return next;
    });
  }
  function ask() {
    shut();
    site.current?.ask();
  }
  function copy() {
    const s = site.current;
    if (!s) return;
    const got = s.copy();
    if (!got) return setSaid("There is nothing to copy here.");
    choose("lifter");
    setMine(got);
    setChosen("Your copy");
    setSaid(`Copied ${cubic(got.cost)}. Fly on and place it anywhere.`);
  }
  /** The same city on the phone and on the computer. */
  const carry = async () => {
    const url = site.current!.link();
    shut();
    try {
      await navigator.clipboard.writeText(url);
      setSaid(
        site.current!.whose() === "ours"
          ? "Link copied. Whoever opens it builds in the same city."
          : "Link copied. Whoever has it can change your city, too.",
      );
    } catch {
      setSaid(url);
    }
  };
  const share = async () => {
    setGoing("Opening your land…");
    try {
      const room = await site.current!.invite();
      setLink(`${location.origin}/game?mode=earth&with=${room}`);
      setGoing("");
    } catch (e) {
      setGoing(e instanceof Error ? e.message : "That didn't work.");
    }
  };
  const send = async () => {
    try {
      if (touch && navigator.share)
        await navigator.share({ title: "Dig with me", url: link });
      else {
        await navigator.clipboard.writeText(link);
        setSaid("Copied. Send it to a friend.");
      }
    } catch {
      // They changed their mind, or the link has to be copied by hand.
    }
  };
  /** The code leaves the address bar, so a reload brings you home. */
  const home = () => {
    setInvited("");
    setGoing("");
    history.replaceState(null, "", "/game?mode=earth");
  };
  const join = async () => {
    setGoing("Knocking…");
    try {
      await site.current!.visit(invited, (part) =>
        setGoing(
          part < 0
            ? "The land arrived damaged. Try again."
            : `Bringing the land over: ${Math.round(part * 100)}%`,
        ),
      );
      home();
      setSaid("You are on your friend's land. Dig!");
    } catch (e) {
      setGoing(e instanceof Error ? e.message : "That didn't work.");
    }
  };

  // A mouse looks around while it drags. Fingers have their own rules.
  const mouse = (go: (e: PointerEvent) => void) => (e: PointerEvent) => {
    if (e.pointerType === "mouse" && !document.pointerLockElement) go(e);
  };
  const onTable = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return [e.pointerId, e.clientX - box.left, e.clientY - box.top] as const;
  };
  const press = mouse((e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (building) {
      if (open) shut();
      return site.current?.build.down(...onTable(e), e.button === 2);
    }
    drag.current = { x: e.clientX, y: e.clientY };
  });
  const slide = mouse((e) => {
    if (building) return site.current?.build.move(...onTable(e));
    const was = drag.current;
    if (!was) return;
    site.current?.look(e.clientX - was.x, e.clientY - was.y);
    drag.current = { x: e.clientX, y: e.clientY };
  });
  const lift = (e: PointerEvent) => {
    drag.current = null;
    if (building && e.pointerType === "mouse")
      site.current?.build.up(...onTable(e), e.type === "pointerup");
  };
  const grab = () => {
    if (touch || building) return;
    if (open) return shut();
    if (kind !== "foot" || document.pointerLockElement) return;
    // Some browsers say no, or answer later. Dragging works either way.
    const asked: unknown = canvas.current?.requestPointerLock?.();
    if (asked instanceof Promise) asked.catch(() => {});
  };

  const foot = kind === "foot";
  const heard = plan?.all.filter((w) => w.heard).length ?? 0;
  const glad = plan?.all.filter((w) => w.happy).length ?? 0;
  /** A city of files, and nobody has said yet which ones. */
  const bareRepo = goal.trip === "repo" && !repo().files.length;
  // One line at the top: what just worked, or what there is to do.
  const now = won
    ? { icon: "✓", text: won.after }
    : goal.want && !building
      ? { icon: goal.want.icon, text: goal.want.name }
      : building
        ? {
            icon: grip.icon || "🏗️",
            text: grip.name
              ? [grip.name, grip.text].filter(Boolean).join(" · ")
              : touch
                ? "Add something, or touch a house and pull"
                : "Add something, or drag a house",
          }
        : plan
          ? {
              icon: "📣",
              text:
                heard < plan.all.length
                  ? `Listen to everybody: ${heard} of ${plan.all.length}`
                  : `${glad} of ${plan.all.length} have their wish`,
            }
          : kind === "borer" && !facts.closed
            ? {
                icon: "🌀",
                text: facts.parts
                  ? `The ring is ${Math.floor((facts.parts / RING.parts) * 100)}% dug`
                  : "Dive to the lights, and follow them",
              }
            : goal.level
              ? {
                  icon: goal.level.icon,
                  text:
                    goal.step && goal.level.points
                      ? `${goal.level.title} · ${goal.step}/${goal.level.points.length}`
                      : goal.level.title,
                }
              : bareRepo
                ? { icon: "🐙", text: "Choose a repository" }
                : { icon: "🚆", text: "Everything done here. Where to next?" };
  useEffect(() => {
    setQuiet(false);
    const t = setTimeout(() => setQuiet(true), 5000);
    return () => clearTimeout(t);
  }, [now.text, kind, open]);
  const away = !!journey || credits || page === "leave" || page === "heart";
  /** Somebody has work for you, or says how it went. */
  const asked =
    !!goal.level?.job &&
    !building &&
    (!!payday || (!goal.busy && later !== goal.level.id));
  const roll = () => {
    shut();
    // The flight goes over the old town, and that isn't in every world.
    if (site.current?.fly(true)) setCredits(true);
    else location.assign("/game?mode=earth&at=credits");
  };
  const act = foot ? facts.near : kind === "drone" ? "Land" : "Get out";
  const copyLink = async () => {
    const s = site.current!;
    const [stop, me, o] = [s.nearest(), s.spot(), s.corner()];
    // In the open world this very spot, and elsewhere the nearest stop.
    const here = s.world()
      ? {
          name: "where you stand",
          to: linkTo({
            id: `${Math.round(me.x + o.x)},${Math.round(me.z + o.z)}`,
          }),
        }
      : { name: stop.name, to: `/game?mode=earth&at=${stop.id}` };
    const url = location.origin + here.to;
    try {
      await navigator.clipboard.writeText(url);
      setSaid(`Copied: a link straight to ${here.name}.`);
    } catch {
      setSaid(url);
    }
  };
  const whose =
    goal.trip === "city" && facts.role === "alone"
      ? site.current?.whose()
      : undefined;
  const belong = (to: "ours" | "mine") => {
    shut();
    setSaid(
      to === "ours"
        ? "🌍 Everybody's city. What you change here stays, for everybody."
        : "👤 Only yours. Nobody else can change this one.",
    );
    setKind("foot");
    void site.current?.choose(to);
  };
  const again = () => {
    if (
      !window.confirm(
        goal.trip === "city"
          ? "Load the map from /editor again? What you built here is gone then."
          : "Start over with fresh land? This one is gone then.",
      )
    )
      return;
    shut();
    void site.current?.again();
    setMine(null);
  };
  const turn = (on: boolean) => (on ? "On" : "Off");
  /** What you rarely need, and how it all looks. */
  const settings: Line[] = [
    {
      icon: goal.night ? "🌙" : "☀️",
      name: "Time of day",
      value: goal.night ? "Night" : "Day",
      go: () => site.current?.dusk(!goal.night),
    },
    {
      icon: ["🗣️", "💬", "🤫"][voice],
      name: "Voices",
      value: SOUND[voice],
      go() {
        const next = (voice + 1) % SOUND.length;
        setVoice(next);
        setSound(next);
      },
    },
    {
      icon: "👔",
      name: "Look",
      value: look,
      go: () => setLook(wearing("next")),
    },
    {
      icon: "🪟",
      name: "Glass",
      value: SEEN[seen],
      go() {
        const next = (seen + 1) % SEEN.length;
        setSeen(next);
        store(SEEN_AT, next);
      },
    },
    ...(touch
      ? [
          {
            icon: "📱",
            name: steered(kind) ? "Steer by tilting" : "Tilt to look",
            value: turn(tilt === "lean"),
            go: () => void lean("lean"),
          },
          {
            icon: "🧭",
            name: "Compass",
            what: "Hold it up like a window",
            value: turn(tilt === "north"),
            go: () => void lean("north"),
          },
        ]
      : []),
    {
      icon: "🖼️",
      name: "Only the picture",
      what: "No buttons. Tap ⌃ to get them back",
      go() {
        shut();
        clear(true);
      },
    },
    {
      icon: "🔧",
      name: "Garage",
      what: "Better parts for your machines",
      value: `${goal.purse.money.toLocaleString("en")} €`,
      go: () => show("garage"),
    },
    {
      icon: "👥",
      name: "Dig together",
      what: "Friends come to your land",
      go: () => show("friends"),
    },
    ...(goal.trip === "repo"
      ? [
          {
            icon: "🐙",
            name: "Town hall",
            what: "Any other repository",
            go: () => show("repo"),
          },
        ]
      : []),
    ...(whose
      ? [
          {
            icon: whose === "ours" ? "👤" : "🌍",
            name: whose === "ours" ? "To my own city" : "To everybody's city",
            what:
              whose === "ours"
                ? "Nobody else can change it"
                : "What you build there stays, for everybody",
            go: () => belong(whose === "ours" ? "mine" : "ours"),
          },
          {
            icon: "🔗",
            name: whose === "ours" ? "Link to this city" : "On another device",
            what: "Copies a link",
            go: () => void carry(),
          },
        ]
      : []),
    {
      icon: "📍",
      name: "Link to this place",
      what: "Copies it",
      go() {
        shut();
        void copyLink();
      },
    },
    {
      icon: "📊",
      name: "Speed",
      what: "What slows this device down",
      go: () => show("speed"),
    },
    ...(goal.busy
      ? []
      : [
          {
            icon: "🎬",
            name: "Credits",
            what: "Everybody this stands on",
            go: roll,
          },
        ]),
    ...(facts.role === "alone" && whose !== "ours"
      ? [
          {
            icon: "🌱",
            name: goal.trip === "city" ? "Load the map again" : "New land",
            what:
              goal.trip === "city" ? "The one from /editor" : "From the start",
            go: again,
          },
        ]
      : []),
  ];
  /** Behind your own front door. */
  const rooms: Line[] = [
    {
      icon: "🛏️",
      name: goal.night ? "Sleep until morning" : "Sleep until evening",
      what: goal.night ? "The bakery opens early" : "Then the lanterns are out",
      go: sleep,
    },
    ...settings.filter((l) => /^(Garage|Dig together|Look)$/.test(l.name)),
    {
      icon: "🎛️",
      name: "Everything else",
      what: "Voices, glass, speed, a new land",
      go: () => show("settings"),
    },
  ];
  /** What leaves from this platform. */
  const trains: Line[] = STATIONS.map((t) => {
    const here = t.land === landOf(goal.trip);
    const main = TRIPS.filter((q) => q.land === t.land)
      .flatMap((q) => q.levels)
      .filter((l) => !l.side);
    const done = main.filter((l) => goal.done.includes(l.id)).length;
    return {
      icon: t.icon,
      name: t.name,
      what: t.line,
      value: here
        ? "You are here"
        : main.length
          ? `${done}/${main.length}`
          : "",
      on: here,
      go: () =>
        here ? (t.id === "repo" ? show("repo") : shut()) : void rideTo(t.id),
    };
  });

  const sheet = door ? (
    <Sheet
      title={/[*…/]$/.test(door) ? "Many files, one house" : nameOf(door)}
      close={shut}
      size="tall"
      key={`door${door}`}
    >
      <Reader
        path={door}
        go={visitFile}
        visit={() => void rideTo("repo", true)}
      />
    </Sheet>
  ) : page === "repo" ? (
    <Sheet
      title={signed() || "Code as a city"}
      close={shut}
      size="tall"
      key="repo"
    >
      <TownHall
        go={visitFile}
        visit={() => void rideTo("repo", true)}
        say={setSaid}
      />
    </Sheet>
  ) : reading ? (
    <Sheet title={reading.title} close={shut} key="reading">
      <Card
        sign={reading}
        erase={() => site.current?.erase(reading)}
        picked={(kinds) => site.current?.picked(kinds)}
        cook={() => show("soup")}
      />
    </Sheet>
  ) : chat ? (
    <Sheet title={chat.name} close={shut} size="talk" key={`chat${chat.who}`}>
      <Talking chat={chat} site={site.current!} />
    </Sheet>
  ) : page === "speed" ? (
    <Sheet title="Speed" close={shut} key="speed">
      <Speed read={meter} race={race} />
    </Sheet>
  ) : page === "train" ? (
    <Sheet title="🚆 S-Bahn" close={shut} size="tall" key="train">
      <Lines name="Where it goes" all={trains} />
    </Sheet>
  ) : page === "home" ? (
    <Sheet title="🏠 Home" close={shut} key="home">
      <p>Saved. It all stays the way you leave it.</p>
      <Lines name="At home" all={rooms} />
    </Sheet>
  ) : page === "settings" ? (
    <Sheet title="Settings" close={shut} size="tall" key="settings">
      <Lines name="Settings" all={settings} />
    </Sheet>
  ) : page === "garage" ? (
    <Sheet title="Garage" close={shut} key="garage">
      <Garage purse={goal.purse} buy={(id) => void site.current?.buy(id)} />
    </Sheet>
  ) : page === "name" ? (
    <Sheet title="What is it called?" close={shut} key="name">
      <Call
        grip={grip}
        save={(name, text) => {
          site.current?.build.call(name, text);
          shut();
        }}
      />
    </Sheet>
  ) : page === "sign" ? (
    <Sheet title="Write a sign" close={shut} key="sign">
      <Write
        save={(title, text) => {
          site.current?.write(title, text);
          shut();
          setSaid("Your sign stands. Everybody here can read it.");
        }}
      />
    </Sheet>
  ) : page === "friends" ? (
    <Sheet title="Dig together" close={shut} key="friends">
      {facts.role === "guest" ? (
        <>
          <p>This is your friend&apos;s land. Yours is safe at home.</p>
          <button
            type="button"
            className="ui-btn ui-go"
            onClick={() => {
              shut();
              void site.current?.goHome();
            }}
          >
            Go home
          </button>
        </>
      ) : link ? (
        <>
          <p>
            Your land is open as long as this page is. Up to five friends can
            come.
          </p>
          <input
            className={styles.link}
            readOnly
            value={link}
            aria-label="Link to your land"
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className={styles.row}>
            <button
              type="button"
              className="ui-btn ui-go"
              onClick={() => void send()}
            >
              {touch ? "Send link" : "Copy link"}
            </button>
            <button
              type="button"
              className="ui-btn"
              onClick={() => {
                site.current?.closeUp();
                setLink("");
              }}
            >
              Close my land
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Friends with your link dig on this land with you. Your browsers talk
            to each other directly, so you can see each other&apos;s internet
            address. Only send it to people you trust.
          </p>
          <button
            type="button"
            className="ui-btn ui-go"
            onClick={() => void share()}
          >
            Open my land
          </button>
          {going && <p role="status">{going}</p>}
        </>
      )}
    </Sheet>
  ) : null;

  return (
    <div
      ref={root}
      className={`ui ${styles.root}`}
      data-busy={goal.busy || undefined}
      data-open={sheet ? "" : undefined}
      data-touch={touch || undefined}
      data-seen={SEEN[seen]?.toLowerCase()}
      data-out={out || undefined}
      data-gone={page === "leave" || undefined}
      data-bare={bare || undefined}
      data-asked={asked || undefined}
      data-knob={spot > 0.62 ? "right" : undefined}
    >
      <div ref={scene} className={styles.scene}>
        <canvas
          ref={canvas}
          className={styles.world}
          onClick={grab}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={press}
          onPointerMove={slide}
          onPointerUp={lift}
          onPointerCancel={lift}
          onWheel={(e) => site.current?.zoom(Math.exp(e.deltaY * 0.001))}
          aria-label="Old towns, a campus and factories you can walk, drive, dig and build in"
        />
        <canvas ref={over} className={styles.over} />
        <div ref={ring} className={styles.stick} aria-hidden="true">
          <i />
        </div>
      </div>
      {page === "soup" && <Kitchen back={shut} />}
      {page === "heart" && ready && (
        <Quarter
          site={site.current!}
          push={(x, y) => {
            if (scene.current)
              scene.current.style.transform =
                x || y ? `translate(${-x}px, ${-y}px)` : "";
          }}
          back={shut}
        />
      )}
      {page === "leave" && (
        <Leave
          back={shut}
          groups={[
            [
              "Pages",
              PAGES.map(([icon, name, what, to]) => ({
                icon,
                name,
                what,
                go: () => router.push(to),
              })),
            ],
            ["Chats", talks],
            ["Games", worlds],
          ]}
        />
      )}
      {asleep && <i className={styles.asleep} aria-hidden="true" />}
      {!ready && !broken && <p className={styles.wait}>Shaping the land…</p>}
      {broken && <NoPicture why={broken} />}
      {ready && !sheet && !away && (
        <Deck
          ref={deck}
          site={site.current!}
          touch={touch}
          step={bare ? 0 : step}
          set={pull}
          rest={bare ? 0 : back}
          at={spot}
          place={(at) => {
            setSpot(at);
            store(DECK_AT, { spot: at });
          }}
          high={(px) => root.current?.style.setProperty("--bar", `${px}px`)}
          push={(px, held) => {
            if (!scene.current) return;
            // The city makes room, and comes along with your finger. On a wide
            // screen the map stands next to you, and nothing has to move.
            if (innerWidth >= 700) px = 0;
            const { style } = scene.current;
            style.transition = held ? "none" : "";
            style.transform = px ? `translateY(${-px * 0.3}px)` : "";
            root.current?.toggleAttribute("data-held", held);
          }}
          bare={bare}
          clear={clear}
          kind={kind}
          choose={choose}
          block={block}
          lay={lay}
          piece={chosen}
          mine={mine}
          take={(name, p) => {
            site.current?.piece(p);
            setChosen(name);
          }}
          razed={facts.razed}
          grip={grip}
          build={(on) => (on ? table() : site.current?.building(false))}
          ours={whose === "ours"}
          ask={ask}
          copy={copy}
          tilt={tilt}
          lean={(how) => void lean(how)}
          open={show}
          goal={goal}
          go={go}
          plan={plan}
          log={log}
        />
      )}
      {ready && !sheet && !away && !bare && (
        <>
          <div className={styles.top} data-quiet={quiet || undefined}>
            <button
              type="button"
              className={styles.radar}
              data-far={!foot || undefined}
              aria-label="Open the map"
              onClick={() => (out ? shut() : unfold())}
            >
              <canvas ref={(c) => site.current?.radar(c)} />
            </button>
            <button
              type="button"
              className={styles.goal}
              data-won={!!won || undefined}
              aria-label={`${now.text}. Open the map`}
              onClick={() => (bareRepo ? show("repo") : unfold())}
            >
              <span aria-hidden="true">{now.icon}</span>
              <b key={now.text}>{now.text}</b>
              {building && goal.trip === "city" && (
                <small data-kept={kept || undefined}>
                  {kept === "there"
                    ? whose === "ours"
                      ? "Saved, everybody sees it"
                      : "Saved in the database"
                    : kept === "here"
                      ? "Saved on this device only"
                      : "Saves by itself"}
                </small>
              )}
            </button>
            {facts.role !== "alone" && (
              <button
                type="button"
                className={styles.dot}
                aria-label={`${facts.others + 1} here together`}
                onClick={() => show("friends")}
              >
                👥 {facts.others + 1}
              </button>
            )}
          </div>
          {here !== NOWHERE && !out && (
            <p className={styles.here} key={here.join()} aria-live="polite">
              {here[0]}
              {here[1] && <small>{here[1]}</small>}
            </p>
          )}
          {!building && !out && (
            <Hints
              can={can}
              pass={pass}
              touch={touch}
              kind={kind}
              spot={spot}
            />
          )}
          {!building && !out && (
            <div className={styles.side}>
              <div className={styles.act}>
                {act && (
                  <button
                    type="button"
                    onClick={() => {
                      site.current?.act();
                      learn("tap");
                    }}
                  >
                    {act}
                    {!touch && <kbd>E</kbd>}
                  </button>
                )}
              </div>
              <div className={styles.levers} data-many={LEVERS[kind].length}>
                {facts.others > 0 &&
                  foot &&
                  CALLS.map((c, i) => (
                    <button
                      key={c}
                      type="button"
                      className={styles.call}
                      aria-label={`Call ${c}`}
                      onClick={() => site.current?.call(i)}
                    >
                      {c}
                    </button>
                  ))}
                {foot && facts.load > 0 && (
                  <button
                    type="button"
                    className={styles.hand}
                    title="Another material (Q)"
                    onClick={another}
                  >
                    {HAND.find((h) => h.m === block)!.name}
                    <small>{cubic(facts.load)}</small>
                  </button>
                )}
                {foot && touch && (
                  <button
                    type="button"
                    aria-label="Jump"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      site.current?.hold("rise", true);
                    }}
                    onPointerUp={() => site.current?.hold("rise", false)}
                    onPointerCancel={() => site.current?.hold("rise", false)}
                    onLostPointerCapture={() =>
                      site.current?.hold("rise", false)
                    }
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 14l7-7 7 7" />
                    </svg>
                  </button>
                )}
                {LEVERS[kind].map(([what, name, key]) => (
                  <button
                    key={what}
                    type="button"
                    aria-label={SAID[name] ?? name}
                    title={`${SAID[name] ?? name} (${key})`}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      site.current?.hold(what, true);
                    }}
                    onPointerUp={() => site.current?.hold(what, false)}
                    onPointerCancel={() => site.current?.hold(what, false)}
                    onLostPointerCapture={() => site.current?.hold(what, false)}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      {ready && !sheet && !away && !building && !out && goal.level?.job && (
        <>
          {goal.busy && facts.left >= 0 && (
            <Clock
              facts={facts}
              job={goal.level.job}
              quit={() => site.current?.quit()}
            />
          )}
          {payday ? (
            <Result
              day={payday}
              next={() => {
                if (payday.why) setLater(goal.level!.id);
                setPayday(null);
              }}
              again={() => work(goal.level!.id)}
              garage={
                PARTS.some((p) => {
                  const step = ahead(goal.purse, p);
                  return step && step.price <= goal.purse.money;
                })
                  ? () => {
                      setPayday(null);
                      show("garage");
                    }
                  : undefined
              }
            />
          ) : (
            !goal.busy &&
            later !== goal.level.id && (
              <Offer
                key={goal.level.id}
                level={goal.level}
                money={goal.purse.money}
                start={() => work(goal.level!.id)}
                later={() => setLater(goal.level!.id)}
              />
            )
          )}
        </>
      )}
      {sheet}
      {journey && <Journey {...journey} />}
      {credits && ready && (
        <Credits
          close={() => {
            site.current?.fly(false);
            setCredits(false);
          }}
        />
      )}
      {ready && invited && (
        <div className={styles.invited}>
          <div className="ui-win">
            <h2>A friend invites you to dig</h2>
            <p>
              You go to their land, and yours stays safe at home. Your browsers
              talk to each other directly, so you can see each other&apos;s
              internet address.
            </p>
            {going && <p role="status">{going}</p>}
            <div className={styles.row}>
              <button
                type="button"
                className="ui-btn ui-go"
                disabled={/…$|%$/.test(going)}
                onClick={() => void join()}
              >
                Go there
              </button>
              <button type="button" className="ui-btn" onClick={home}>
                Stay home
              </button>
            </div>
          </div>
        </div>
      )}
      <p className={styles.said} role="status" data-on={!!said || undefined}>
        {said}
      </p>
    </div>
  );
}
