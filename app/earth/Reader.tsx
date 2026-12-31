import dynamic from "next/dynamic";
import { Fragment, useEffect, useMemo, useState } from "react";
import { nameFrom, pageOf, pictureOf, textOf, ways } from "./github";
import {
  about,
  ask,
  calm,
  city,
  few,
  linesOf,
  nameOf,
  part,
  repo,
  type Sort,
  sortOf,
  SORTS,
  titleOf,
  trouble,
} from "./repo";
import earth from "./earth.module.scss";
import styles from "./reader.module.scss";

/** Only for pages of words, so only then it is fetched. */
const Paper = dynamic(() => import("./Paper"), {
  ssr: false,
  loading: () => <p>Unfolding it…</p>,
});
const weight = (bytes: number) =>
  bytes < 1000
    ? `${bytes} B`
    : bytes < 1e6
      ? `${(bytes / 1000).toFixed(bytes < 1e4 ? 1 : 0)} kB`
      : `${(bytes / 1e6).toFixed(1)} MB`;

/** One line for one file, and where it takes you. */
function Line({ path, go }: { path: string; go(path: string): void }) {
  const cut = path.lastIndexOf("/") + 1;
  const changed = repo().fresh[path];
  return (
    <button type="button" className={styles.line} onClick={() => go(path)}>
      <span aria-hidden="true">{SORTS[sortOf(path)].icon}</span>
      <span>
        <b>{path.slice(cut)}</b>
        <small>{path.slice(0, cut) || "at the station"}</small>
      </span>
      {changed && <em title="Changed lately">🚩</em>}
    </button>
  );
}

/**
 * The town hall: which repository this is, where its files live, what's new,
 * and the way to any other one.
 */
export function TownHall({
  go,
  visit,
  say,
}: {
  go(path: string): void;
  visit(): void;
  say(text: string): void;
}) {
  const { name, about: what, files, fresh, news, more } = repo();
  const [text, setText] = useState("");
  const [sort, setSort] = useState<Sort | "">("");
  const [lost] = useState(trouble);
  const [other, setOther] = useState(lost?.name ?? "");
  const [bad, setBad] = useState(false);
  // Said once. Next time this page is about the city around it again.
  useEffect(() => calm, []);
  const all = useMemo(() => {
    const sums: Partial<Record<Sort, number>> = {};
    for (const f of files) {
      const s = sortOf(f.path);
      sums[s] = (sums[s] ?? 0) + 1;
    }
    return sums;
  }, [files]);
  const found = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length && !sort) return [];
    return files
      .filter(({ path }) => {
        const low = path.toLowerCase();
        return (
          (!sort || sortOf(path) === sort) &&
          words.every((w) => low.includes(w))
        );
      })
      .sort((a, b) => {
        // What the file is called counts more than where it lies.
        const own = (p: string) =>
          words.length && nameOf(p).toLowerCase().includes(words[0]) ? 1 : 0;
        return own(b.path) - own(a.path) || b.bytes - a.bytes;
      })
      .slice(0, 30);
  }, [files, sort, text]);
  const link = async () => {
    const inside = part() && `?in=${encodeURIComponent(part())}`;
    const url = `${location.origin}/repo/${name}${inside}`;
    try {
      await navigator.clipboard.writeText(url);
      say("Copied. Whoever opens it walks through this city.");
    } catch {
      say(url);
    }
  };
  const lines = files.reduce((n, f) => n + linesOf(f), 0);
  return (
    <>
      {lost && (
        <p role="alert" className={styles.lost}>
          <b>{lost.name}</b>
          {lost.why}
        </p>
      )}
      {!!files.length && (
        <>
          {part() ? (
            <div className={earth.row}>
              <button
                type="button"
                className="ui-btn"
                onClick={() => {
                  ask(name);
                  visit();
                }}
              >
                🚆 To the whole repository
              </button>
            </div>
          ) : (
            what && <p className={styles.what}>{what}</p>
          )}
          <p>
            {few(files.length)} files, about {about(lines)} lines. Every house
            is a file, and every folder stands a step higher.
            {more && " There are even more than GitHub tells at once."}
          </p>
          <input
            type="search"
            className={earth.link}
            value={text}
            placeholder="Find a file"
            aria-label="Find a file"
            onChange={(e) => setText(e.target.value)}
          />
          <div
            className={styles.sorts}
            role="group"
            aria-label="Kinds of houses"
          >
            {(Object.keys(SORTS) as Sort[])
              .filter((s) => all[s])
              .map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={sort === s}
                  title={SORTS[s].why}
                  onClick={() => setSort(sort === s ? "" : s)}
                >
                  <span aria-hidden="true">{SORTS[s].icon}</span>
                  {SORTS[s].name}
                  <small>{few(all[s]!)}</small>
                </button>
              ))}
          </div>
          {!!found.length && (
            <div className={styles.found}>
              {found.map((f) => (
                <Line key={f.path} path={f.path} go={go} />
              ))}
            </div>
          )}
          {!found.length && (text || sort) && <p>No file with this name.</p>}
          {!text && !sort && !!news.length && (
            <>
              <h3>🚩 What is new</h3>
              <ul className={styles.news}>
                {news.slice(0, 5).map((n) => (
                  <li key={n.when + n.title}>
                    {n.title}
                    <small>
                      {n.when &&
                        new Date(n.when).toLocaleDateString([], {
                          day: "numeric",
                          month: "short",
                        })}
                    </small>
                  </li>
                ))}
              </ul>
              <p className={earth.small}>
                {few(Object.keys(fresh).length)} houses have a flag because of
                these.
              </p>
            </>
          )}
        </>
      )}
      <h3>🐙 Another repository</h3>
      <form
        className={styles.other}
        onSubmit={(e) => {
          e.preventDefault();
          const next = nameFrom(other);
          setBad(!next);
          if (!next) return;
          ask(next);
          visit();
        }}
      >
        <input
          className={earth.link}
          value={other}
          placeholder="owner/name, or a link"
          aria-label="Another repository"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => {
            setOther(e.target.value);
            setBad(false);
          }}
        />
        <button type="submit" className="ui-btn ui-go" disabled={!other.trim()}>
          Go there
        </button>
      </form>
      {bad && <p role="alert">That needs an owner and a name: owner/name.</p>}
      <div className={earth.row}>
        {["mrdoob/three.js", "Ardour/ardour", "torvalds/linux"].map((n) => (
          <button
            key={n}
            type="button"
            className="ui-btn"
            onClick={() => {
              ask(n);
              visit();
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <p className={earth.small}>
        Your browser asks GitHub directly. No account, and only public ones.
      </p>
      {!!files.length && (
        <div className={earth.row}>
          <button type="button" className="ui-btn" onClick={() => void link()}>
            🔗 Copy the link to this city
          </button>
          <a
            className="ui-btn"
            href={pageOf(repo())}
            target="_blank"
            rel="noreferrer"
          >
            On GitHub
          </a>
        </div>
      )}
    </>
  );
}

const WORDS =
  "abstract|and|as|async|await|break|case|catch|class|const|continue|def|default|defer|del|do|elif|else|end|enum|except|export|extends|extern|final|finally|fn|for|from|func|function|go|if|impl|implements|import|in|include|instanceof|interface|is|lambda|let|loop|match|mod|module|mut|namespace|new|not|of|or|package|pass|private|protected|pub|public|raise|readonly|return|self|static|struct|super|switch|this|throw|trait|try|type|typeof|union|unless|use|using|var|virtual|void|when|where|while|with|yield|true|false|null|None|True|False|undefined|nil";
const HASH =
  /\.(py|rb|sh|bash|zsh|ya?ml|toml|r|pl|mk|conf|nix|ex|exs)$|(^|\/)(\.|make|docker)[^/]*$/i;
/** Comments, texts, numbers and small words. That is enough to read by. */
function colour(text: string, path: string) {
  const note = HASH.test(path)
    ? "#.*"
    : "\\/\\/.*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)|<!--[\\s\\S]*?(?:-->|$)";
  const parts = new RegExp(
    `(${note})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(0x[\\da-f]+|\\d[\\d_.]*)\\b|\\b(${WORDS})\\b`,
    "gi",
  );
  const out: Array<[what: string, text: string]> = [];
  let last = 0;
  for (const m of Array.from(text.matchAll(parts))) {
    const at = m.index ?? 0;
    // Small words are only small if they are written like that.
    const what = m[1] ? "note" : m[2] ? "text" : m[3] ? "number" : "word";
    if (
      what === "word" &&
      /[A-Z]/.test(m[0][0]) &&
      !/^(None|True|False)$/.test(m[0])
    )
      continue;
    if (at > last) out.push(["", text.slice(last, at)]);
    out.push([what, m[0]]);
    last = at + m[0].length;
  }
  out.push(["", text.slice(last)]);
  return out;
}
const FIRST = 300;

const PAPER = /\.(md|markdown|mdx)$/i;
const SIGNS = 8;
const MANY = 60;

/** What is behind a door: the file, and where its signposts point. */
export function Reader({
  path,
  go,
  visit,
}: {
  path: string;
  go(path: string): void;
  visit(): void;
}) {
  const { name, files, fresh } = repo();
  const house = city().houses.find((h) => h.file.path === path);
  const own = files.find((f) => f.path === path);
  const [text, setText] = useState<string | null | undefined>();
  const [why, setWhy] = useState("");
  const [whole, setWhole] = useState(false);
  const [every, setEvery] = useState(false);
  const picture = /\.(png|jpe?g|gif|webp|avif|svg|ico)$/i.test(path);
  useEffect(() => {
    setText(undefined);
    setWhy("");
    setWhole(false);
    setEvery(false);
    if (!own || picture) return;
    let here = true;
    textOf(repo(), path)
      .then((t) => here && setText(t))
      .catch(
        (e) => here && setWhy(e instanceof Error ? e.message : "Try again."),
      );
    return () => {
      here = false;
    };
  }, [name, own, path, picture]);
  const all = useMemo(() => new Set(files.map((f) => f.path)), [files]);
  const to = useMemo(
    () => (text ? ways(path, text, all) : []),
    [all, path, text],
  );
  const lines = useMemo(() => text?.split("\n") ?? [], [text]);
  const part = useMemo(
    () => (whole ? lines : lines.slice(0, FIRST)),
    [lines, whole],
  );
  const shown = useMemo(
    () => (PAPER.test(path) ? [] : colour(part.join("\n"), path)),
    [part, path],
  );

  const inside = house?.file.inside;
  if (inside)
    return (
      <>
        <p>
          {few(inside.length)} files live here together
          {inside.length > MANY && `. These are the first ${MANY}`}.
        </p>
        {path.endsWith("/") && (
          <div className={earth.row}>
            <button
              type="button"
              className="ui-btn ui-go"
              onClick={() => {
                ask(name, path.slice(0, -1));
                visit();
              }}
            >
              🚆 As a city of its own
            </button>
          </div>
        )}
        {path.endsWith("*") ? (
          <div className={styles.wall}>
            {inside
              .filter((p) => /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(p))
              .slice(0, 36)
              .map((p) => (
                <button key={p} type="button" title={p} onClick={() => go(p)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pictureOf(repo(), p)}
                    alt={nameOf(p)}
                    loading="lazy"
                  />
                </button>
              ))}
          </div>
        ) : null}
        <div className={styles.found}>
          {inside.slice(0, MANY).map((p) => (
            <Line key={p} path={p} go={go} />
          ))}
        </div>
      </>
    );
  if (!own) return <p>Nobody lives here any more.</p>;
  const [came, went] = fresh[path] ?? [0, 0];
  const { icon, name: kind, why: reason } = SORTS[sortOf(path)];
  return (
    <>
      <p className={styles.about}>
        <span title={reason}>
          {icon} {kind}
        </span>
        <span>{weight(own.bytes)}</span>
        {text && <span>{few(lines.length)} lines</span>}
        {came + went > 0 && (
          <span className={styles.changed}>
            🚩 <b>+{few(came)}</b> <i>−{few(went)}</i>
          </span>
        )}
      </p>
      <p className={earth.small}>{path}</p>
      {!!to.length && (
        <div className={styles.ways} role="group" aria-label="What it uses">
          <span>Leads to</span>
          {(every ? to : to.slice(0, SIGNS)).map((p) => (
            <button key={p} type="button" title={p} onClick={() => go(p)}>
              {SORTS[sortOf(p)].icon} {titleOf({ path: p, bytes: 0 })}
            </button>
          ))}
          {!every && to.length > SIGNS && (
            <button type="button" onClick={() => setEvery(true)}>
              {to.length - SIGNS} more
            </button>
          )}
        </div>
      )}
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={styles.picture}
          src={pictureOf(repo(), path)}
          alt={nameOf(path)}
        />
      ) : why ? (
        <p role="alert">{why}</p>
      ) : text === undefined ? (
        <p>Somebody is opening the door…</p>
      ) : text === null ? (
        <p>Nothing to read in here: this file isn&apos;t text.</p>
      ) : PAPER.test(path) ? (
        <Paper path={path} text={part.join("\n")} all={all} go={go} />
      ) : (
        <pre className={styles.code}>
          <i aria-hidden="true">{part.map((_, i) => i + 1).join("\n")}</i>
          <code>
            {shown.map(([what, t], i) =>
              what ? (
                <span key={i} className={styles[what]}>
                  {t}
                </span>
              ) : (
                <Fragment key={i}>{t}</Fragment>
              ),
            )}
          </code>
        </pre>
      )}
      <div className={earth.row}>
        {!whole && lines.length > FIRST && (
          <button
            type="button"
            className="ui-btn"
            onClick={() => setWhole(true)}
          >
            All {few(lines.length)} lines
          </button>
        )}
        <a
          className="ui-btn"
          href={pageOf(repo(), path)}
          target="_blank"
          rel="noreferrer"
        >
          On GitHub
        </a>
        {text && (
          <a
            className="ui-btn"
            href={pageOf(repo(), path, "edit")}
            target="_blank"
            rel="noreferrer"
          >
            ✏️ Suggest a change
          </a>
        )}
      </div>
    </>
  );
}
