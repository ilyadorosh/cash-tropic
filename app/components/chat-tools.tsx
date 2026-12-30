import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import styles from "./chat-tools.module.scss";

/** Closes when you press elsewhere or hit Escape. */
function useAway(
  open: boolean,
  box: RefObject<HTMLElement>,
  close: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

export interface Tool {
  icon: string;
  name: string;
  /** What it does, or how things stand. */
  what: string;
  run(): void;
}

/** Everything you need now and then, in words. */
export function More({ tools }: { tools: Tool[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useAway(open, box, () => setOpen(false));
  return (
    <div className={styles.more} ref={box}>
      <button
        type="button"
        className={styles.quiet}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        More
      </button>
      {open && (
        <ul>
          {tools.map((t) => (
            <li key={t.name}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  t.run();
                }}
              >
                <span aria-hidden="true">{t.icon}</span>
                <b>{t.name}</b>
                <small>{t.what}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Who is listening. */
export function Who(props: {
  face: ReactNode;
  name: string;
  title: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      className={styles.who}
      title={props.title}
      aria-label={`Talking to ${props.name}. Change model.`}
      onClick={props.onClick}
    >
      {props.face}
      <b>{props.name}</b>
      <span aria-hidden="true">▾</span>
    </button>
  );
}

/** What you can do with one message. */
export function Verbs({
  verbs,
}: {
  verbs: Array<[name: string, run: () => void]>;
}) {
  return (
    <div className={styles.verbs}>
      {verbs.map(([name, run]) => (
        <button key={name} type="button" onClick={run}>
          {name}
        </button>
      ))}
    </div>
  );
}

export const barStyles = styles;
