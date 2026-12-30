"use client";

import {
  type FormEvent,
  type MutableRefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { ask, type CityLink, type Turn } from "./ask";
import { badges, type Reason, Watcher } from "./levers";
import Postcard, { type Shot } from "@/app/looks/Postcard";
import styles from "./mind.module.scss";

const IDEAS = ["Snow at midnight", "What is entropy?", "I surrender"];
const WATCH = "city:notices";

interface Answer {
  asked: string;
  say: string;
  moved: string[];
  ms: number;
}

/** The same thought, somewhere you can keep it. */
const chatAbout = (asked: string, said: string) =>
  `/chat#/new-chat?${new URLSearchParams({
    fill: `I asked: "${asked}"\nThe city said: "${said}"\n\nTell me more. `,
  })}`;

/** Talk to the city. It answers by changing. */
export default function CityMind({
  link,
  quiet,
  onType,
}: {
  link: MutableRefObject<CityLink | null>;
  /** Someone else is talking, so the city holds its tongue. */
  quiet: boolean;
  /** Your hands left the wheel. */
  onType(): void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer>();
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const [notices, setNotices] = useState(true);
  const [shot, setShot] = useState<Shot>();
  const field = useRef<HTMLInputElement>(null);
  const talk = useRef<Turn[]>([]);
  const watcher = useRef(new Watcher());
  const calm = useRef(true);
  calm.current = !busy && !quiet && !text;

  const send = async (say: string, why?: Reason) => {
    const city = link.current;
    if (!city || busy) return;
    setBusy(true);
    setError("");
    const sight = city.sight();
    watcher.current.quiet(sight, performance.now() / 1000);
    try {
      const { ms, ...change } = await ask({
        say,
        why,
        talk: talk.current,
        sight,
        city: city.city(),
      });
      link.current?.change(change);
      const moved = badges(change);
      if (change.reset) setChanged(moved.length > 1);
      else if (moved.length) setChanged(true);
      setAnswer({ asked: say, say: change.say, moved, ms });
      talk.current = [
        ...talk.current,
        { me: true, text: say || `(${why})` },
        { me: false, text: change.say },
      ].slice(-8);
      setText("");
      // On a phone the panel hides the very thing you asked for.
      if (say && window.matchMedia("(max-width: 899px)").matches) {
        setOpen(false);
        field.current?.blur();
      }
    } catch (e) {
      // A remark nobody asked for may fail in silence.
      if (say) setError(e instanceof Error ? e.message : "No answer");
    }
    setBusy(false);
  };
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    try {
      setNotices(localStorage.getItem(WATCH) !== "off");
    } catch {
      // Private browsing: it notices, and forgets.
    }
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key.toLowerCase() !== "t" || e.ctrlKey || e.metaKey) return;
      if (el?.closest?.("input, textarea, select")) return;
      e.preventDefault();
      setOpen(true);
      field.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!notices) return;
    const id = window.setInterval(() => {
      if (document.hidden || !calm.current || !link.current) return;
      const why = watcher.current.look(
        link.current.sight(),
        performance.now() / 1000,
      );
      if (why) void sendRef.current("", why);
    }, 1000);
    return () => window.clearInterval(id);
  }, [notices, link]);

  // Words are for reading once. The change itself stays.
  useEffect(() => {
    if (!answer) return;
    // Long answers stay long enough to be read.
    const id = window.setTimeout(
      () => setFresh(false),
      9000 + answer.say.length * 55,
    );
    setFresh(true);
    return () => window.clearTimeout(id);
  }, [answer]);

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const say = text.trim();
    if (say) void send(say);
  };
  const back = () => {
    link.current?.change({ say: "", reset: true });
    setChanged(false);
    setAnswer(undefined);
  };
  const snap = () => {
    const picture = link.current?.picture();
    if (!picture || !answer) return;
    setShot({ picture, top: answer.asked, bottom: answer.say });
  };
  const toggle = () => {
    setNotices(!notices);
    try {
      localStorage.setItem(WATCH, notices ? "off" : "on");
    } catch {
      // Lasts for this visit.
    }
  };

  return (
    <section
      className={`ui ${styles.mind}`}
      data-open={open}
      data-quiet={quiet}
      aria-label="Talk to the city"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== "Escape") return;
        setOpen(false);
        field.current?.blur();
      }}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <div role="status" className={styles.voice}>
        {((answer && fresh) || error || busy) && (
          <div className={styles.bubble} data-busy={busy}>
            {error ? (
              <p>{error}.</p>
            ) : (
              <p>{answer?.say || (busy ? "…" : "Done.")}</p>
            )}
            {!error && answer && (
              <footer>
                {answer.moved.map((m) => (
                  <span key={m}>{m}</span>
                ))}
                <small>{(answer.ms / 1000).toFixed(1)} s</small>
                <nav>
                  <button type="button" className="ui-link" onClick={snap}>
                    📸 Postcard
                  </button>
                  {answer.asked && (
                    <a
                      className="ui-link"
                      target="_blank"
                      href={chatAbout(answer.asked, answer.say)}
                    >
                      💬 Go deeper in chat
                    </a>
                  )}
                </nav>
              </footer>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className={`ui-btn ui-go ${styles.call}`}
        onClick={() => setOpen(true)}
      >
        Talk to the city
      </button>

      <div className={styles.desk}>
        {!answer && !error && (
          <div className={styles.ideas}>
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                className="ui-btn"
                disabled={busy}
                onClick={() => void send(idea)}
              >
                {idea}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit}>
          <input
            ref={field}
            value={text}
            maxLength={400}
            onChange={(e) => setText(e.target.value)}
            onFocus={onType}
            placeholder="Tell the city, or ask what a word means"
            aria-label="Tell the city what should happen"
            autoComplete="off"
            enterKeyHint="send"
          />
          <button
            type="submit"
            className="ui-btn ui-go"
            disabled={busy || !text.trim()}
          >
            {busy ? "…" : "Say"}
          </button>
        </form>
        <div className={styles.foot}>
          <button
            type="button"
            className="ui-link"
            aria-pressed={notices}
            title="The model sees game facts only: speed, bumps, stars, place"
            onClick={toggle}
          >
            {notices ? "👁 It notices how you play" : "🙈 It isn't looking"}
          </button>
          {changed && (
            <button type="button" className="ui-link" onClick={back}>
              ↺ Put it back
            </button>
          )}
          <button
            type="button"
            className={`ui-link ${styles.close}`}
            onClick={() => setOpen(false)}
          >
            Close
          </button>
        </div>
      </div>
      {shot && <Postcard shot={shot} onClose={() => setShot(undefined)} />}
    </section>
  );
}
