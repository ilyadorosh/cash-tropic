"use client";

import { type FormEvent, useState } from "react";
import type { SharedChat } from "../shared-chat";
import styles from "./share.module.scss";

/** Puts a copy among your own chats, then opens it and asks your question. */
async function carryOn(chat: SharedChat, question: string) {
  const { createMessage, useChatStore } = await import("@/app/store");
  const store = useChatStore.getState();
  store.freshSession();
  store.updateCurrentSession((session) => {
    session.topic = chat.title;
    session.messages = chat.lines.map((line) =>
      createMessage({ role: line.role, content: line.text }),
    );
  });
  const ask = question && `?submit=${encodeURIComponent(question)}`;
  window.location.assign(`/chat#/chat${ask}`);
}

export default function CarryOn({ chat }: { chat: SharedChat }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const go = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote("");
    try {
      await carryOn(chat, question.trim());
    } catch (error) {
      console.error("[share]", error);
      setNote("Couldn't open the chat. Try again.");
      setBusy(false);
    }
  };

  return (
    <form className={styles.carry} onSubmit={go}>
      <label htmlFor="question">What would you like to ask next?</label>
      <textarea
        id="question"
        rows={2}
        placeholder="Ask anything about this chat"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
      />
      <button type="submit" className="ui-btn ui-go" disabled={busy}>
        {busy ? "Opening…" : question.trim() ? "Ask" : "Carry on this chat"}
      </button>
      <p role="status">{note}</p>
    </form>
  );
}
