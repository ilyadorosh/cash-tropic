"use client";

import Link from "next/link";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { Looks, Win } from "@/app/looks/Looks";
import type { CV } from "./parse";
import styles from "./cv.module.scss";

/** These sit beside the story instead of in it. */
const ASIDE = /skill|interest|link/i;
const FORMULAS = /equation/i;

const QUESTIONS = [
  {
    label: "Why 1/137?",
    ask: "The fine structure constant α = e²/(4πε₀ℏc) ≈ 1/137 - why this specific value?",
  },
  {
    label: "What does forgetting cost?",
    ask: "Szilard's insight and Landauer's principle: erasing one bit costs at least kT ln 2",
  },
  {
    label: "Can gravity be entropy?",
    ask: "Entropic gravity: gravity as emergent from information and entropy gradients",
  },
  {
    label: "What happens near c?",
    ask: "The Lorentz factor γ = 1/√(1-v²/c²) and relativistic effects near the speed of light",
  },
];

const Text = ({ children }: { children: string }) => (
  <ReactMarkdown
    remarkPlugins={[remarkGfm, remarkMath]}
    rehypePlugins={[rehypeKatex]}
  >
    {children}
  </ReactMarkdown>
);

export default function InteractiveCV({ cv }: { cv: CV }) {
  const [asked, setAsked] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");

  const explain = async (concept: string) => {
    setAsked(concept);
    setAnswer("");
    setBusy(true);
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ concept, context: "From a physics CV" }),
      });
      const data = await res.json();
      setAnswer(data.explanation || "No answer this time. Try again.");
    } catch {
      setAnswer("No answer this time. Try again.");
    }
    setBusy(false);
  };

  const download = () => {
    const url = URL.createObjectURL(
      new Blob([cv.latex], { type: "text/x-tex" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "illia-dorosh-cv.tex";
    a.click();
    URL.revokeObjectURL(url);
  };

  const story = cv.sections.filter(
    (s) => !ASIDE.test(s.title) && !FORMULAS.test(s.title),
  );
  const aside = cv.sections.filter((s) => ASIDE.test(s.title));
  const formulas = cv.sections.filter((s) => FORMULAS.test(s.title));

  return (
    <div className={`ui ${styles.root}`}>
      <nav className="ui-bar">
        <Link href="/world">Island</Link>
        <Link href="/dashboard">Desk</Link>
        <Looks />
      </nav>
      <main className={styles.page}>
        <header className={styles.head}>
          <h1>{cv.name}</h1>
          <p>{cv.tagline.join(", ")}</p>
          <div>
            <button
              type="button"
              className="ui-btn ui-go"
              onClick={() => window.print()}
            >
              Print or save as PDF
            </button>
            <button type="button" className="ui-btn" onClick={download}>
              LaTeX
            </button>
          </div>
        </header>
        <div className={styles.story}>
          {story.map((s) => (
            <Win key={s.title} title={s.title}>
              <Text>{s.text}</Text>
            </Win>
          ))}
        </div>
        <div className={styles.aside}>
          {aside.map((s) => (
            <Win key={s.title} title={s.title}>
              <Text>{s.text}</Text>
            </Win>
          ))}
        </div>
        {formulas.map((s) => (
          <Win key={s.title} title={s.title} className={styles.formulas}>
            <div className={styles.ask}>
              {QUESTIONS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  className="ui-btn"
                  aria-pressed={asked === q.ask}
                  disabled={busy}
                  onClick={() => void explain(q.ask)}
                >
                  {q.label}
                </button>
              ))}
            </div>
            <div role="status">
              {(busy || answer) && (
                <div className={styles.answer}>
                  {busy ? "Thinking…" : <Text>{answer}</Text>}
                </div>
              )}
            </div>
            <Text>{s.text}</Text>
          </Win>
        ))}
      </main>
    </div>
  );
}
