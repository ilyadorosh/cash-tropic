"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminFetch, askAdminCode, hasAdminCode } from "@/app/lib/admin-fetch";

type Line = { role?: string; text: string };

/** One kept chat. Nobody but the owner of the site may read it. */
export default function KeptChat({ params }: { params: { range: string } }) {
  const at = Math.max(0, Math.floor(Number(params.range)) || 0);
  const [lines, setLines] = useState<Line[]>([]);
  const [said, setSaid] = useState("This chat is private.");

  const read = useCallback(async () => {
    setSaid("Opening…");
    try {
      const res = await adminFetch(`/api/user-chats?at=${at}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const chat: Line[] = data.chats[0] ?? [];
      setLines(chat);
      setSaid(chat.length ? "" : "There is no chat here.");
    } catch (e) {
      setSaid(e instanceof Error ? e.message : "That didn't work.");
    }
  }, [at]);

  useEffect(() => {
    if (hasAdminCode()) void read();
  }, [read]);

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24 }}>
      <h1>Chat {at}</h1>
      {said && <p role="status">{said}</p>}
      {!lines.length && (
        <button
          type="button"
          onClick={() => (hasAdminCode() || askAdminCode()) && void read()}
        >
          Open with the admin code
        </button>
      )}
      {lines.map((line, i) => (
        <p key={i} style={{ whiteSpace: "pre-wrap" }}>
          <b>{line.role}</b>
          <br />
          {line.text}
        </p>
      ))}
      <p>
        <Link href={`/messages/${at + 1}`}>Next</Link>
      </p>
    </main>
  );
}
