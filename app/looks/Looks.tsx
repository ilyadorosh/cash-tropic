"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import "./looks.scss";

export const LOOKS = [
  { id: "aqua", name: "Aqua" },
  { id: "aero", name: "Aero" },
  { id: "ubuntu", name: "Ubuntu" },
  { id: "next", name: "NeXT" },
  { id: "sys", name: "mc.sys" },
  { id: "vapor", name: "Vapor" },
  { id: "matrix", name: "Matrix" },
  { id: "agent", name: "Agent" },
] as const;
type Look = (typeof LOOKS)[number]["id"];

const KEY = "look";
const root = () => document.documentElement;

// Runs while the page is still arriving, so the saved look never flashes in.
const EARLY = `try{var l=localStorage.getItem("${KEY}");if(l)document.documentElement.dataset.look=l}catch(e){}`;

/** What the site wears now, or the next thing in the wardrobe. */
export function wearing(next?: "next") {
  const i = LOOKS.findIndex((l) => l.id === root().dataset.look);
  const look = LOOKS[(Math.max(0, i) + (next ? 1 : 0)) % LOOKS.length];
  if (next) {
    root().dataset.look = look.id;
    try {
      localStorage.setItem(KEY, look.id);
    } catch {
      // Private browsing: it lasts for this visit.
    }
  }
  return look.name;
}

/** The button that dresses the whole site. */
export function Looks({ onWear }: { onWear?(): void }) {
  const [look, setLook] = useState<Look>("aqua");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const read = () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(KEY);
      } catch {
        // Private browsing: the first look.
      }
      const known = LOOKS.find((l) => l.id === saved)?.id ?? "aqua";
      root().dataset.look = known;
      setLook(known);
    };
    read();
    // Another tab, or the island around this page, changed the look.
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);

  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const wear = (id: Look) => {
    root().dataset.look = id;
    setLook(id);
    onWear?.();
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // Private browsing: it lasts for this visit.
    }
  };

  return (
    <div className="ui-looks" ref={box}>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Look
      </button>
      {open && (
        <div role="group" aria-label="Look">
          {LOOKS.map((l) => (
            <button
              key={l.id}
              type="button"
              className="ui-thumb"
              data-look={l.id}
              aria-pressed={look === l.id}
              onClick={() => wear(l.id)}
            >
              <span>
                <span />
              </span>
              <b>{l.name}</b>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A window that folds into its title bar. */
export function Win({
  title,
  className = "",
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const [folded, setFolded] = useState(false);
  const fold = () => setFolded((f) => !f);
  return (
    <section className={`ui-win ${className}`} data-folded={folded}>
      <header onDoubleClick={fold}>
        <button
          type="button"
          className="ui-fold"
          aria-expanded={!folded}
          aria-label={`${folded ? "Unfold" : "Fold"} ${title}`}
          title={folded ? "Unfold" : "Fold"}
          onClick={fold}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <i />
          <i />
          <i />
        </button>
        <h2>{title}</h2>
      </header>
      <div className="ui-body" hidden={folded}>
        {children}
      </div>
    </section>
  );
}
