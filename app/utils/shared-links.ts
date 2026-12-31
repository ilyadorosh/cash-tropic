import type { SharedChat } from "../share/shared-chat";

/** The links made in this browser. Only here is the key to end them. */
export interface SharedLink {
  id: string;
  key: string;
  /** The chat it was copied from. */
  session: string;
  /** How many messages it shows. */
  count: number;
}

const STORE = "shared-links";

export function sharedLinks(): SharedLink[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "[]");
  } catch {
    return [];
  }
}

const keep = (links: SharedLink[]) =>
  localStorage.setItem(STORE, JSON.stringify(links));

export const addressOf = (link: SharedLink) =>
  `${window.location.origin}/share/${link.id}`;

async function call(method: "POST" | "DELETE", body: unknown) {
  const res = await fetch("/api/share", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "That didn't work. Try again.");
  return data;
}

export async function makeLink(session: string, chat: SharedChat) {
  const { id, key } = await call("POST", chat);
  const link: SharedLink = { id, key, session, count: chat.lines.length };
  keep([link, ...sharedLinks()]);
  return link;
}

export async function endLink({ id, key }: SharedLink) {
  await call("DELETE", { id, key });
  keep(sharedLinks().filter((link) => link.id !== id));
}
