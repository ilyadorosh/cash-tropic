import type { Repo } from "./repo";

/**
 * Public repositories, straight from GitHub into this browser. No account, no
 * key, and nothing of it passes through our server. GitHub answers a visitor
 * sixty times an hour, and a city needs three of them.
 */
const API = "https://api.github.com/repos/";
const RAW = "https://raw.githubusercontent.com/";
/** How many of the latest changes put a flag on a roof. */
const LATELY = 10;

/** owner/name, out of whatever somebody pasted. */
export function nameFrom(text: string) {
  const [, name] =
    /^(?:.*github\.com[/:])?([\w-]{1,39}\/[\w.-]{1,100}?)(?:\.git)?(?:[/?#].*)?$/.exec(
      text.trim(),
    ) ?? [];
  return name ?? null;
}
const safe = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");
type Where = Pick<Repo, "name" | "sha" | "branch">;
export const pageOf = (
  { name, branch }: Where,
  path = "",
  what: "blob" | "tree" | "edit" = "blob",
) => `https://github.com/${name}${path && `/${what}/${branch}/${safe(path)}`}`;

/** The file as it was when this city was built. */
export const pictureOf = ({ name, sha }: Where, path: string) =>
  `${RAW}${name}/${sha}/${safe(path)}`;

async function ask(what: string, wait: number) {
  const r = await fetch(API + what, {
    headers: { Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(wait),
  }).catch(() => {
    throw new Error("GitHub can't be reached. Is this device online?");
  });
  if (r.ok) return r.json();
  if (r.status === 404)
    throw new Error("GitHub knows no public repository with this name.");
  if (r.status === 409) throw new Error("This repository is still empty.");
  const again = Number(r.headers.get("x-ratelimit-reset")) * 1000;
  if (r.headers.get("x-ratelimit-remaining") === "0" && again)
    throw new Error(
      `GitHub answers only 60 questions an hour. It goes on at ${new Date(again).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`,
    );
  throw new Error("GitHub doesn't answer right now. Try again in a minute.");
}

/** All files with their sizes, and what the latest changes touched. */
export async function fetchRepo(name: string): Promise<Repo> {
  const [tree, news, about] = await Promise.all([
    ask(`${name}/git/trees/HEAD?recursive=1`, 25_000),
    // The city also stands without these two, so they may fail or be late.
    ask(`${name}/compare/HEAD~${LATELY}...HEAD`, 8000).catch(() => null),
    ask(name, 8000).catch(() => null),
  ]);
  const list = <T>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
  return {
    name,
    sha: String(tree.sha ?? "HEAD"),
    branch: String(about?.default_branch ?? "HEAD"),
    about: String(about?.description ?? "").slice(0, 300),
    files: list<any>(tree.tree)
      .filter((f) => f.type === "blob")
      .map((f) => ({ path: String(f.path), bytes: Number(f.size) || 0 })),
    more: !!tree.truncated,
    fresh: Object.fromEntries(
      list<any>(news?.files).map((f) => [
        String(f.filename),
        [Number(f.additions) || 0, Number(f.deletions) || 0],
      ]),
    ),
    news: list<any>(news?.commits)
      .map((c) => ({
        title: String(c.commit?.message ?? "")
          .split("\n")[0]
          .slice(0, 120),
        when: String(c.commit?.committer?.date ?? ""),
      }))
      .reverse(),
  };
}

/** What is written in a file. Null if it is nothing to read. */
export async function textOf(from: Where, path: string) {
  const r = await fetch(pictureOf(from, path), {
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error("This file can't be fetched right now.");
  const text = await r.text();
  return text.slice(0, 2000).includes("\0") ? null : text;
}

const ENDS = ["", ".ts", ".tsx", ".d.ts", ".js", ".jsx", ".mjs", ".vue"];
ENDS.push(".svelte", ".scss", ".css", ".json", ".py", ".rb", ".php", ".dart");
const INSIDE = ["/index.ts", "/index.tsx", "/index.js", "/index.jsx"];
INSIDE.push("/mod.rs", "/__init__.py");
const up = (path: string) => path.split("/").slice(0, -1);
/** This place, seen from there: the file that is meant, if it is in here. */
function reach(from: string[], to: string, all: Set<string>) {
  const at = [...from];
  for (const part of to.split("/"))
    if (part === "..") at.pop();
    else if (part && part !== ".") at.push(part);
  const base = at.join("/");
  const end = [...ENDS, ...INSIDE].find((e) => all.has(base + e));
  return end === undefined ? null : base + end;
}
/** Where a signpost in this file leads. */
export function lead(path: string, to: string, all: Set<string>) {
  if (/^(\w+:|\/\/)/.test(to)) return null;
  if (to.startsWith(".")) return reach(up(path), to, all);
  // Short names for the top, as most projects have them.
  const short = /^[@~]\//.test(to);
  const rest = short ? to.slice(2) : to;
  return (
    (short ? null : reach(up(path), rest, all)) ??
    reach([], rest, all) ??
    reach(["src"], rest, all)
  );
}
const SAID =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire(?:_once|_relative)?\s*\(?\s*|\binclude\s*|@(?:use|import|forward)\s+|\bsrc=|\bhref=|\burl\(\s*|\]\()\s*["'<]?([\w@~./$-]+)["'>)]/g;
/** All files that this one points to. */
export function ways(path: string, text: string, all: Set<string>) {
  const out = Array.from(text.matchAll(SAID), ([, to]) => lead(path, to, all));
  if (path.endsWith(".py"))
    for (const [, dots, name] of Array.from(
      text.matchAll(/^\s*(?:from|import)\s+(\.*)([\w.]*)/gm),
    )) {
      const to = name.replace(/\./g, "/");
      const home = up(path);
      out.push(
        dots
          ? reach(home.slice(0, home.length + 1 - dots.length), to, all)
          : lead(path, to, all),
      );
    }
  return Array.from(new Set(out)).filter((to): to is string => {
    return !!to && to !== path;
  });
}
