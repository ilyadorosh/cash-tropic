"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import NcaRunCanvas from "./NcaRunCanvas";
import styles from "./nca.module.scss";
import {
  filterRuns,
  formatViews,
  getRunById,
  NCA_CATEGORIES,
  NCA_RUNS,
  type NcaCategoryFilter,
  type NcaRun,
} from "./runs";

const VIEW_STORAGE_KEY = "nca-tv:local-views";

function runStyle(run: NcaRun): CSSProperties {
  return {
    "--accent": run.accent,
    "--run-background": run.background,
  } as CSSProperties;
}

function isModifiedClick(event: ReactMouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0
  );
}

function readLocalViews(): Record<string, number> {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(VIEW_STORAGE_KEY) ?? "{}",
    ) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && Number.isFinite(entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

function ThumbnailPlaceholder({
  run,
  index,
  compact = false,
}: {
  run: NcaRun;
  index: number;
  compact?: boolean;
}) {
  const cells = compact ? 24 : 72;
  return (
    <div
      className={`${styles.placeholder} ${compact ? styles.placeholderCompact : ""}`}
      style={runStyle(run)}
      aria-hidden="true"
    >
      <div className={styles.placeholderGrid}>
        {Array.from({ length: cells }, (_, cell) => {
          const wave = (cell * 7 + index * 13) % 17;
          return (
            <i
              key={cell}
              style={
                {
                  animationDelay: `${(cell % 12) * -0.17}s`,
                  "--cell-opacity": 0.18 + (wave / 17) * 0.72,
                  "--cell-scale": 0.72 + (wave % 5) * 0.09,
                } as CSSProperties
              }
            />
          );
        })}
      </div>
      <span className={styles.placeholderOrb} />
    </div>
  );
}

function RunCard({
  run,
  index,
  views,
  onOpen,
}: {
  run: NcaRun;
  index: number;
  views: number;
  onOpen: (run: NcaRun) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const href = `/nca?run=${encodeURIComponent(run.id)}`;
  const open = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    onOpen(run);
  };
  const wake = () => {
    setMounted(true);
    setHovered(true);
  };

  return (
    <article className={styles.runCard} style={runStyle(run)}>
      <Link
        href={href}
        className={styles.thumbnail}
        onClick={open}
        onMouseEnter={wake}
        onMouseLeave={() => setHovered(false)}
        onFocus={wake}
        onBlur={() => setHovered(false)}
        aria-label={`Watch ${run.title}`}
      >
        {mounted ? (
          <NcaRunCanvas run={run} playing={hovered} compact />
        ) : (
          <ThumbnailPlaceholder run={run} index={index} />
        )}
        <span className={styles.durationBadge}>LIVE</span>
        <span className={styles.previewBadge}>
          {mounted
            ? hovered
              ? "LIVE PREVIEW"
              : "PREVIEW PAUSED"
            : "HOVER TO WAKE"}
        </span>
      </Link>
      <div className={styles.cardInfo}>
        <span className={styles.channelAvatar} aria-hidden="true">
          {run.channel.slice(0, 2).toUpperCase()}
        </span>
        <div className={styles.cardCopy}>
          <h3>
            <Link href={href} onClick={open}>
              {run.title}
            </Link>
          </h3>
          <p className={styles.channelName}>{run.channel}</p>
          <p className={styles.cardMeta}>
            {formatViews(views)} views · {run.age}
          </p>
        </div>
      </div>
    </article>
  );
}

function CompactRunRow({
  run,
  index,
  views,
  onOpen,
}: {
  run: NcaRun;
  index: number;
  views: number;
  onOpen: (run: NcaRun) => void;
}) {
  const open = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    onOpen(run);
  };
  return (
    <Link
      href={`/nca?run=${encodeURIComponent(run.id)}`}
      className={styles.compactRun}
      style={runStyle(run)}
      onClick={open}
    >
      <div className={styles.compactThumbnail}>
        <ThumbnailPlaceholder run={run} index={index} compact />
        <span>LIVE</span>
      </div>
      <div>
        <h3>{run.title}</h3>
        <p>{run.channel}</p>
        <small>
          {formatViews(views)} views · {run.age}
        </small>
      </div>
    </Link>
  );
}

export default function NcaGallery({
  initialRunId,
}: {
  initialRunId?: string;
}) {
  const [selectedId, setSelectedId] = useState(initialRunId ?? null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<NcaCategoryFilter>("All");
  const [localViews, setLocalViews] = useState<Record<string, number>>({});
  const [playing, setPlaying] = useState(true);
  const [heroPlaying, setHeroPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const selected = getRunById(selectedId);
  const featured = NCA_RUNS[0];
  const filteredRuns = useMemo(
    () => filterRuns(NCA_RUNS, query, category),
    [query, category],
  );

  useEffect(() => {
    setLocalViews(readLocalViews());
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReducedMotion(media.matches);
      if (media.matches) {
        setPlaying(false);
        setHeroPlaying(false);
      }
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const syncFromUrl = () => {
      const id = new URLSearchParams(window.location.search).get("run");
      setSelectedId(getRunById(id)?.id ?? null);
      setPlaying(!reducedMotion);
    };
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [reducedMotion]);

  const registerView = useCallback((id: string) => {
    setLocalViews((current) => {
      const next = { ...current, [id]: (current[id] ?? 0) + 1 };
      try {
        window.localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const viewsFor = useCallback(
    (run: NcaRun) => run.views + (localViews[run.id] ?? 0),
    [localViews],
  );

  const openRun = useCallback(
    (run: NcaRun) => {
      registerView(run.id);
      setSelectedId(run.id);
      setPlaying(!reducedMotion);
      window.history.pushState(
        null,
        "",
        `/nca?run=${encodeURIComponent(run.id)}`,
      );
      window.scrollTo({
        top: 0,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [registerView, reducedMotion],
  );

  const closeGallery = useCallback(() => {
    setSelectedId(null);
    window.history.pushState(null, "", "/nca");
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [reducedMotion]);

  return (
    <div className={styles.root}>
      <header className={styles.masthead}>
        <Link
          href="/nca"
          className={styles.brand}
          onClick={(event) => {
            if (!selected || isModifiedClick(event)) return;
            event.preventDefault();
            closeGallery();
          }}
          aria-label="NCA TV home"
        >
          <span className={styles.brandMark}>▶</span>
          <span>
            NCA<em>TV</em>
          </span>
        </Link>
        {!selected && (
          <label className={styles.searchBox}>
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              placeholder="Search neural runs"
              aria-label="Search neural runs"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        )}
        <Link href="/nca/player" className={styles.labLink}>
          Full lab <span aria-hidden="true">↗</span>
        </Link>
      </header>

      {selected ? (
        <main className={styles.watchPage}>
          <Link
            href="/nca"
            className={styles.backLink}
            onClick={(event) => {
              if (isModifiedClick(event)) return;
              event.preventDefault();
              closeGallery();
            }}
          >
            ← All neural runs
          </Link>
          <div className={styles.watchLayout}>
            <article className={styles.watchMain} style={runStyle(selected)}>
              <NcaRunCanvas
                key={selected.id}
                run={selected}
                playing={playing}
                onPlayingChange={setPlaying}
                controls
                interactive
              />
              <div className={styles.watchHeading}>
                <p>
                  {selected.category} · {selected.channel}
                </p>
                <h1>{selected.title}</h1>
              </div>
              <div className={styles.watchMeta}>
                <strong>{formatViews(viewsFor(selected))} views</strong>
                <span>{selected.age}</span>
                <span className={styles.computingBadge}>● Computing live</span>
              </div>
              <p className={styles.watchDescription}>{selected.description}</p>
              <div className={styles.watchActions}>
                <Link href="/nca/player" className={styles.labButton}>
                  Open full NCA lab <span aria-hidden="true">↗</span>
                </Link>
                <span>Same weights. Your inputs change the run.</span>
              </div>
              <div className={styles.tags}>
                <span>#NeuralCellularAutomata</span>
                <span>#GenerativeSystems</span>
                <span>#{selected.category}</span>
              </div>
            </article>
            <aside className={styles.upNext} aria-label="More neural runs">
              <div className={styles.upNextHeading}>
                <h2>Up next</h2>
                <span>Click to switch</span>
              </div>
              <div className={styles.upNextList}>
                {NCA_RUNS.map((run, index) =>
                  run.id === selected.id ? null : (
                    <CompactRunRow
                      key={run.id}
                      run={run}
                      index={index}
                      views={viewsFor(run)}
                      onOpen={openRun}
                    />
                  ),
                )}
              </div>
            </aside>
          </div>
        </main>
      ) : (
        <main>
          <section className={styles.hero} style={runStyle(featured)}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>NEURAL RUNS · COMPUTED LIVE</p>
              <h1>
                Small rules.
                <br />
                <em>Strange worlds.</em>
              </h1>
              <p className={styles.heroDescription}>
                A living channel of neural cellular automata. Every thumbnail
                wakes on hover; every click opens a run you can perturb,
                reshape, and reseed.
              </p>
              <div className={styles.heroActions}>
                <Link
                  href={`/nca?run=${encodeURIComponent(featured.id)}`}
                  className={styles.watchButton}
                  onClick={(event) => {
                    if (isModifiedClick(event)) return;
                    event.preventDefault();
                    openRun(featured);
                  }}
                >
                  ▶ Watch featured run
                </Link>
                <button
                  type="button"
                  className={styles.pauseButton}
                  onClick={() => setHeroPlaying((value) => !value)}
                >
                  {heroPlaying ? "Pause preview" : "Play preview"}
                </button>
              </div>
              <div className={styles.heroStats}>
                <span>
                  <strong>16</strong> channels
                </span>
                <span>
                  <strong>3</strong> classes
                </span>
                <span>
                  <strong>∞</strong> emergence
                </span>
              </div>
            </div>
            <div className={styles.heroPlayer}>
              <NcaRunCanvas
                run={featured}
                playing={heroPlaying}
                className={styles.heroCanvas}
              />
              <div className={styles.nowPlaying}>
                <span>FEATURED LIVE RUN</span>
                <strong>{featured.title}</strong>
                <small>{formatViews(viewsFor(featured))} views</small>
              </div>
            </div>
          </section>

          <section className={styles.runsSection} id="runs">
            <div className={styles.categoryBar}>
              <div
                className={styles.categories}
                aria-label="Filter runs by category"
              >
                {NCA_CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={category === item}
                    className={category === item ? styles.categoryActive : ""}
                    onClick={() => setCategory(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <span>{filteredRuns.length} runs</span>
            </div>
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.eyebrow}>THE LIVE INDEX</p>
                <h2>Fresh from the substrate</h2>
              </div>
              <p>Hover to wake a preview. Click to enter the run.</p>
            </div>
            {filteredRuns.length > 0 ? (
              <div className={styles.runGrid}>
                {filteredRuns.map((run) => (
                  <RunCard
                    key={run.id}
                    run={run}
                    index={NCA_RUNS.indexOf(run)}
                    views={viewsFor(run)}
                    onOpen={openRun}
                  />
                ))}
              </div>
            ) : (
              <div className={styles.emptyState}>
                <span aria-hidden="true">∅</span>
                <h3>No runs in this corner of the substrate.</h3>
                <p>Try another search or bring every category back.</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCategory("All");
                  }}
                >
                  Reset the index
                </button>
              </div>
            )}
          </section>
        </main>
      )}

      <footer className={styles.footer}>
        <span>NCA·TV</span>
        <p>
          Not recordings. Live neural computations in your browser. View counts
          include openings on this device.
        </p>
        <Link href="/nca/player">Open the full laboratory ↗</Link>
      </footer>
    </div>
  );
}
