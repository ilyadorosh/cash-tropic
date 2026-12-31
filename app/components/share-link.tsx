import { useState } from "react";
import CopyIcon from "../icons/copy.svg";
import ShareIcon from "../icons/share.svg";
import type { Line } from "../share/shared-chat";
import { type ChatMessage, useChatStore } from "../store";
import {
  copyToClipboard,
  getMessageImages,
  getMessageTextContent,
} from "../utils";
import {
  addressOf,
  endLink,
  makeLink,
  type SharedLink,
  sharedLinks,
} from "../utils/shared-links";
import { IconButton } from "./button";
import styles from "./share-link.module.scss";
import { showToast } from "./ui-lib";

const isLine = (line: { role: string; text: string }): line is Line =>
  (line.role === "user" || line.role === "assistant") && line.text !== "";

/** Shows exactly what others will see, then makes the link. */
export function ShareLink({ messages }: { messages: ChatMessage[] }) {
  const session = useChatStore().currentSession();
  const [links, setLinks] = useState<SharedLink[]>(sharedLinks);
  const [busy, setBusy] = useState(false);

  const here = links.filter((link) => link.session === session.id);
  const lines = messages
    .map((m) => ({ role: m.role, text: getMessageTextContent(m).trim() }))
    .filter(isLine);
  const hasPictures = messages.some((m) => getMessageImages(m).length > 0);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      showToast((error as Error).message);
    }
    setLinks(sharedLinks());
    setBusy(false);
  }

  async function send(link: SharedLink) {
    const url = addressOf(link);
    if (!navigator.share) return copyToClipboard(url);
    // Closing the phone's share sheet is no mistake.
    await navigator.share({ title: session.topic, url }).catch(() => {});
  }

  return (
    <div className={styles.share}>
      {here.map((link) => (
        <div key={link.id} className={styles.link}>
          <a href={addressOf(link)} target="_blank" rel="noreferrer">
            {addressOf(link)}
          </a>
          <small>
            Shows {link.count} {link.count === 1 ? "message" : "messages"}. What
            you write later stays private.
          </small>
          <div className={styles.row}>
            <IconButton
              bordered
              icon={<ShareIcon />}
              text="Send"
              onClick={() => void send(link)}
            />
            <IconButton
              bordered
              icon={<CopyIcon />}
              text="Copy"
              onClick={() => void copyToClipboard(addressOf(link))}
            />
            <IconButton
              bordered
              type="danger"
              text="Stop sharing"
              disabled={busy}
              onClick={() => void run(() => endLink(link))}
            />
          </div>
        </div>
      ))}

      <p>
        Anyone with the link can read this and carry it on in their own copy.
        {hasPictures && " Pictures are left out."}
      </p>
      <IconButton
        type="primary"
        text={
          busy
            ? "One moment…"
            : here.length
              ? "Make another link"
              : "Make the link"
        }
        disabled={busy || lines.length === 0}
        onClick={() =>
          void run(() => makeLink(session.id, { title: session.topic, lines }))
        }
      />

      <h3>{session.topic}</h3>
      <ol>
        {lines.map((line, i) => (
          <li key={i} data-role={line.role}>
            {line.text}
          </li>
        ))}
      </ol>
    </div>
  );
}
