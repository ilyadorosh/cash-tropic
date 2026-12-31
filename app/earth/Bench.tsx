import { type CSSProperties, useState } from "react";
import type { Grip } from "./build";
import { KINDS } from "./houses";
import type { Site } from "./site";
import styles from "./earth.module.scss";

/** What you build with: always there, right where your fingers are. */
export function Bench({
  site,
  grip,
  tilt,
  lean,
  kept,
  mapped,
  ours,
  touch,
}: {
  site: Site;
  grip: Grip;
  /** Does turning the phone do something? */
  tilt: boolean;
  lean(): void;
  kept: "" | "there" | "here";
  mapped: boolean;
  /** Everybody's city. Names would be open to everybody, too. */
  ours: boolean;
  touch: boolean;
}) {
  const { build } = site;
  const [naming, setNaming] = useState(false);
  const something = !!grip.name;
  const tool = (
    icon: string,
    name: string,
    go: () => void,
    more: { off?: boolean; on?: boolean; key?: string } = {},
  ) => (
    <button
      key={name}
      type="button"
      disabled={more.off}
      aria-pressed={more.on}
      title={more.key && !touch ? `${name} (${more.key})` : name}
      onClick={go}
    >
      <span aria-hidden="true">{icon}</span>
      {name}
    </button>
  );
  const sized = grip.own && !grip.worn;
  return (
    <div className={styles.bench}>
      {something && (
        <>
          <p className={styles.held}>
            <span aria-hidden="true">{grip.icon}</span> <b>{grip.name}</b>
            {grip.text && <small>{grip.text}</small>}
          </p>
          {naming ? (
            <form
              className={styles.naming}
              onSubmit={(e) => {
                e.preventDefault();
                const all = new FormData(e.currentTarget);
                build.call(
                  String(all.get("name")).trim().slice(0, 60) || grip.name,
                  String(all.get("text") ?? "")
                    .trim()
                    .slice(0, 200),
                );
                setNaming(false);
              }}
            >
              <input
                name="name"
                aria-label="Name"
                maxLength={60}
                defaultValue={grip.name}
                autoFocus
              />
              {grip.own && (
                <input
                  name="text"
                  aria-label="What is it?"
                  placeholder="What is it?"
                  maxLength={200}
                  defaultValue={grip.text}
                />
              )}
              <button type="submit">Save</button>
            </form>
          ) : (
            <div
              className={styles.tray}
              role="group"
              aria-label="What you hold"
            >
              {!grip.road && [
                tool("⟳", "Turn", () => build.turn(), { key: "R" }),
                tool("⧉", "Copy", () => build.copy(), { key: "Ctrl+C" }),
              ]}
              {sized && [
                tool("＋", "Bigger", () => build.size(1)),
                tool("－", "Smaller", () => build.size(-1)),
                tool("▲", "Higher", () => build.floors(1)),
                tool("▼", "Lower", () => build.floors(-1)),
                tool("🎨", "Colour", () => build.colour()),
              ]}
              {!grip.road && [
                tool("🤏", "Less of it", () => build.grip(-1)),
                !grip.own && tool("🖐️", "More of it", () => build.grip(1)),
              ]}
              {(grip.own || grip.road) &&
                !ours &&
                tool("✏️", "Name", () => setNaming(true))}
              {tool("🗑️", "Remove", () => build.remove(), { key: "Del" })}
            </div>
          )}
        </>
      )}
      <div
        className={styles.tray}
        data-kinds=""
        role="group"
        aria-label="Build"
      >
        {tool("🛣️", "Road", () => build.draw(!grip.drawing), {
          on: grip.drawing,
        })}
        {KINDS.map((k) =>
          tool(k.icon, k.name.replace(" Transformer Factory", ""), () =>
            build.add(k.id),
          ),
        )}
      </div>
      <div className={styles.desk}>
        {tool("↩", "Undo", () => build.undo(), {
          off: !grip.back,
          key: "Ctrl+Z",
        })}
        {tool("📋", "Paste", () => build.paste(), {
          off: !grip.clip,
          key: "Ctrl+V",
        })}
        {touch && tool("📱", "Tilt", lean, { on: tilt })}
        <button
          type="button"
          className={styles.done}
          onClick={() => site.building(false)}
        >
          Done
        </button>
      </div>
      {mapped && (
        <p
          className={styles.kept}
          style={
            {
              "--dot": kept === "there" ? "#4cd07d" : "#ffb35c",
            } as CSSProperties
          }
        >
          {kept === "there"
            ? ours
              ? "🌍 Saved, everybody sees it"
              : "Saved in the database"
            : kept === "here"
              ? "Saved on this device only"
              : "Saves by itself"}
        </p>
      )}
    </div>
  );
}
