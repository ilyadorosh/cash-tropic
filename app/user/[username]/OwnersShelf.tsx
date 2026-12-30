"use client";

import { useState } from "react";
import { adminFetch, askAdminCode, hasAdminCode } from "@/app/lib/admin-fetch";
import styles from "./user.module.scss";

type Line = { role?: string; text: string };

/** Chats kept under this name. Only the owner of the site can open them. */
export default function OwnersShelf({ name }: { name: string }) {
  const [chats, setChats] = useState<Line[][]>();
  const [note, setNote] = useState("");

  const open = async () => {
    if (!hasAdminCode() && !askAdminCode()) return;
    setNote("Opening…");
    try {
      const res = await adminFetch(
        `/api/user-chats?name=${encodeURIComponent(name)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setChats(data.chats);
      setNote(data.chats.length ? "" : "No chats are kept under this name.");
    } catch (e) {
      setNote(
        e instanceof Error && e.message
          ? e.message
          : "Couldn't open the chats. Try again.",
      );
    }
  };

  return (
    <section className={styles.shelf}>
      <p>
        🔒 Chats are private.{" "}
        {!chats && (
          <button type="button" className="ui-link" onClick={open}>
            I run this site
          </button>
        )}
      </p>
      <p role="status">{note}</p>
      {chats?.map((chat, i) => (
        <details key={i}>
          <summary>{chat[0]?.text.slice(0, 80) || "Empty chat"}</summary>
          {chat.map((line, k) => (
            <p key={k} data-role={line.role}>
              {line.text}
            </p>
          ))}
        </details>
      ))}
    </section>
  );
}
