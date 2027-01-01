"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./css.module.scss";
import { copy, read, TRICKS, type Trick, turn } from "./tricks";

const BASE = `html,body{height:100%}body{margin:0;display:grid;place-items:center;overflow:hidden}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01s!important;animation-iteration-count:1!important}}`;

const pageOf = (t: Trick) =>
  `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><style>${BASE}</style><style id="css">${t.css}</style><body>${t.html}`;

function Card({ trick }: { trick: Trick }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [css, setCss] = useState(trick.css);
  const [said, setSaid] = useState("");

  const dress = useCallback(() => {
    const style = frame.current?.contentDocument?.getElementById("css");
    if (style && style.textContent !== css) style.textContent = css;
  }, [css]);
  useEffect(dress, [dress]);

  const take = async (what: string, name: string) => {
    try {
      await navigator.clipboard.writeText(what);
      setSaid(`${name} copied`);
    } catch {
      setSaid("Copying is blocked here. Open the code and select it.");
    }
    setTimeout(() => setSaid(""), 2500);
  };

  return (
    <article id={trick.id} className={styles.card}>
      {/* No scripts inside: it is only HTML and CSS, whatever you type. */}
      <iframe
        ref={frame}
        title={trick.title}
        sandbox="allow-same-origin"
        srcDoc={pageOf(trick)}
        onLoad={dress}
      />
      <div className={styles.about}>
        <h2>{trick.title}</h2>
        <p>{trick.note}</p>
        {trick.by && (
          <p>
            Idea:{" "}
            <a href={trick.by.url} target="_blank" rel="noreferrer">
              {trick.by.name}
            </a>
          </p>
        )}
        <div className={styles.knobs}>
          {trick.knobs.map((k) => {
            const now = read(css, k.name);
            return (
              <label key={k.name}>
                <span>{k.label}</span>
                {"unit" in k ? (
                  <input
                    type="range"
                    min={k.min}
                    max={k.max}
                    step={k.max - k.min > 10 ? 1 : 0.01}
                    value={parseFloat(now) || 0}
                    aria-valuetext={now}
                    onChange={(e) =>
                      setCss(turn(css, k.name, e.target.value + k.unit))
                    }
                  />
                ) : (
                  <input
                    type="color"
                    value={/^#[\da-f]{6}$/i.test(now) ? now : "#000000"}
                    onChange={(e) => setCss(turn(css, k.name, e.target.value))}
                  />
                )}
              </label>
            );
          })}
        </div>
        <div className={styles.row}>
          <button
            type="button"
            className="ui-btn ui-go"
            onClick={() => take(copy(trick, css), "CSS")}
          >
            Copy CSS
          </button>
          <button
            type="button"
            className="ui-btn"
            onClick={() => take(trick.html, "HTML")}
          >
            Copy HTML
          </button>
          {css !== trick.css && (
            <button
              type="button"
              className="ui-btn"
              onClick={() => setCss(trick.css)}
            >
              Undo
            </button>
          )}
          <span role="status">{said}</span>
        </div>
        <details>
          <summary>Change the code</summary>
          <pre>{trick.html}</pre>
          <textarea
            aria-label={`CSS of ${trick.title}`}
            value={css}
            rows={14}
            spellCheck={false}
            autoCapitalize="off"
            onChange={(e) => setCss(e.target.value)}
          />
        </details>
      </div>
    </article>
  );
}

export function Gallery() {
  return (
    <div className={styles.grid}>
      {TRICKS.map((t) => (
        <Card key={t.id} trick={t} />
      ))}
    </div>
  );
}
