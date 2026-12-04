// Client-side persistence for Kaivos progress.
//
// Completion always lives in localStorage so the game works offline and
// without an account. If the player gives a pilot name, completions are
// also mirrored into the course system (Redis behind /api/courses). All
// network calls are best-effort: a failure leaves local progress intact.

import { KAIVOS_COURSE_ID, lessonRefForLevel } from "./KaivosCourse";
import { LEVELS } from "./Progression4D";

export const USERNAME_KEY = "course-username";
export const COMPLETED_KEY = "kaivos-completed";
export const LEVEL_KEY = "kaivos-level";

export type SyncState = "off" | "syncing" | "synced" | "offline";

function store(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

// ---------- pilot name ----------

export function sanitizeUsername(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 32);
}

export function getStoredUsername(): string {
  return sanitizeUsername(store()?.getItem(USERNAME_KEY) ?? "");
}

export function setStoredUsername(raw: string): string {
  const name = sanitizeUsername(raw);
  const s = store();
  if (!s) return name;
  if (name) s.setItem(USERNAME_KEY, name);
  else s.removeItem(USERNAME_KEY);
  return name;
}

// ---------- local completion ----------

const KNOWN_IDS = new Set(LEVELS.map((l) => l.id));

export function loadCompleted(): string[] {
  const raw = store()?.getItem(COMPLETED_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (id): id is string => typeof id === "string" && KNOWN_IDS.has(id),
    );
  } catch {
    return [];
  }
}

export function saveCompleted(ids: readonly string[]): void {
  try {
    store()?.setItem(
      COMPLETED_KEY,
      JSON.stringify(LEVELS.map((l) => l.id).filter((id) => ids.includes(id))),
    );
  } catch {
    // Storage full or blocked: progress just won't persist.
  }
}

export function loadLastLevel(): string | null {
  const id = store()?.getItem(LEVEL_KEY);
  return id && KNOWN_IDS.has(id) ? id : null;
}

export function saveLastLevel(id: string): void {
  try {
    store()?.setItem(LEVEL_KEY, id);
  } catch {
    // ignore
  }
}

// ---------- server sync (best-effort) ----------

const TIMEOUT_MS = 6000;

async function request(
  url: string,
  init?: RequestInit,
): Promise<Response | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    return res.ok ? res : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface ServerProgress {
  modulesProgress?: Record<
    string,
    { lessonsProgress?: Record<string, { completed?: boolean }> }
  >;
}

/** Lesson ids marked completed in a course progress record. */
export function completedLessonIds(progress: ServerProgress | null): string[] {
  const ids: string[] = [];
  for (const mod of Object.values(progress?.modulesProgress ?? {})) {
    for (const [id, lesson] of Object.entries(mod.lessonsProgress ?? {})) {
      if (lesson.completed) ids.push(id);
    }
  }
  return ids;
}

const progressUrl = (courseId: string) =>
  `/api/courses/${encodeURIComponent(courseId)}/progress`;

/** Completed lesson ids for any course, or null if the server is unreachable. */
export async function fetchCourseCompleted(
  courseId: string,
  username: string,
): Promise<string[] | null> {
  const res = await request(
    `${progressUrl(courseId)}?username=${encodeURIComponent(username)}`,
  );
  if (!res) return null;
  try {
    const data = (await res.json()) as { progress: ServerProgress | null };
    return completedLessonIds(data.progress);
  } catch {
    return null;
  }
}

export function fetchServerCompleted(
  username: string,
): Promise<string[] | null> {
  return fetchCourseCompleted(KAIVOS_COURSE_ID, username);
}

const postJson = (url: string, body: unknown) =>
  request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** Enroll (idempotent) and mark one level complete. */
export async function pushCompletion(
  username: string,
  levelId: string,
): Promise<boolean> {
  const ref = lessonRefForLevel(levelId);
  if (!ref) return false;
  const url = progressUrl(KAIVOS_COURSE_ID);
  if (!(await postJson(url, { username, action: "enroll" }))) return false;
  const res = await postJson(url, {
    username,
    moduleId: ref.moduleId,
    lessonId: ref.lessonId,
    completed: true,
  });
  return res !== null;
}

/**
 * Merge local and server completion and push whatever the server lacks.
 * Returns the merged list, or null if the server could not be reached.
 */
export async function syncCompleted(
  username: string,
  local: readonly string[],
): Promise<{ merged: string[]; pushedAll: boolean } | null> {
  const server = await fetchServerCompleted(username);
  if (server === null) return null;
  const merged = Array.from(new Set([...local, ...server]));
  const missing = merged.filter((id) => !server.includes(id));
  let pushedAll = true;
  for (const id of missing) {
    if (!(await pushCompletion(username, id))) {
      pushedAll = false;
      break;
    }
  }
  return { merged, pushedAll };
}
