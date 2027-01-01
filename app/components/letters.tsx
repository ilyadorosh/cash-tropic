"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./front-page.module.scss";

type Conversation = {
  id: string;
  fromUsername: string;
  toUsername: string;
  latestResponse: string;
  lastResponseDate: string;
};

/** Her messages: the newest answers people left on each other's pages. */
export default function Letters() {
  const [list, setList] = useState<Conversation[] | null>(null);

  useEffect(() => {
    let gone = false;
    fetch("/api/get-all-responses")
      .then((r) => r.json())
      .then((data) => {
        if (!gone)
          setList(
            data?.success && Array.isArray(data.conversations)
              ? data.conversations.slice(0, 6)
              : [],
          );
      })
      .catch((error) => {
        console.error("Could not load front-page messages", error);
        if (!gone) setList([]);
      });
    return () => {
      gone = true;
    };
  }, []);

  return (
    <section className={styles.messagesBlock}>
      <div className={styles.messagesHeader}>
        <h3>Her messages</h3>
        <Link href="/conversations">See all</Link>
      </div>
      {!list ? (
        <p className={styles.messagesState}>Loading messages…</p>
      ) : list.length === 0 ? (
        <p className={styles.messagesState}>No messages yet.</p>
      ) : (
        <div className={styles.messagesList}>
          {list.map((c) => (
            <Link
              key={c.id}
              href={`/from/${encodeURIComponent(c.fromUsername)}/to/${encodeURIComponent(c.toUsername)}`}
              className={styles.messageCard}
            >
              <div className={styles.messageMeta}>
                {c.fromUsername} → {c.toUsername}
              </div>
              <p>{c.latestResponse}</p>
              <div className={styles.messageTime}>
                {new Date(c.lastResponseDate).toLocaleString()}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
