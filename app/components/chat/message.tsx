import dynamic from "next/dynamic";
import type { CSSProperties, MouseEvent, RefObject } from "react";
import LoadingIcon from "../../icons/three-dots.svg";
import Locale from "../../locales";
import { useAppConfig, useChatStore } from "../../store";
import { getMessageImages, getMessageTextContent } from "../../utils";
import styles from "../chat.module.scss";
import { Verbs } from "../chat-tools";
import { Avatar } from "../emoji";
import { MaskAvatar } from "../mask";
import type { RenderMessage } from "./use-message-list";

const Markdown = dynamic(async () => (await import("../markdown")).Markdown, {
  loading: () => <LoadingIcon />,
});

export type Verb = [name: string, run: () => void];

/** Whoever said it. */
function Face({ message }: { message: RenderMessage }) {
  const config = useAppConfig();
  const { mask } = useChatStore().currentSession();

  if (message.role === "user") return <Avatar avatar={config.avatar} />;
  if (message.role === "system") return <Avatar avatar="2699-fe0f" />;
  return (
    <MaskAvatar
      avatar={mask.avatar}
      model={message.model || mask.modelConfig.model}
    />
  );
}

/* eslint-disable @next/next/no-img-element -- people's own pictures, any host */
function MessagePictures({ images }: { images: string[] }) {
  if (images.length === 0) return null;
  if (images.length === 1)
    return (
      <img
        className={styles["chat-message-item-image"]}
        src={images[0]}
        alt=""
      />
    );
  return (
    <div
      className={styles["chat-message-item-images"]}
      style={{ "--image-count": images.length } as CSSProperties}
    >
      {images.map((image, i) => (
        <img
          key={i}
          className={styles["chat-message-item-image-multi"]}
          src={image}
          alt=""
        />
      ))}
    </div>
  );
}
/* eslint-enable @next/next/no-img-element */

/** One message: who, what, and what you can do with it. */
export function Message(props: {
  message: RenderMessage;
  /** Part of the character's opening, not of the conversation. */
  isContext: boolean;
  /** Draw it right away instead of when it scrolls into view. */
  drawNow: boolean;
  /** Empty for none. */
  verbs: Verb[];
  scrollRef: RefObject<HTMLDivElement>;
  onContextMenu(e: MouseEvent): void;
  onDoubleClick(): void;
}) {
  const { message, isContext, verbs } = props;
  const { fontSize } = useAppConfig();
  const isUser = message.role === "user";
  const isTyping = message.preview || message.streaming;

  return (
    <div
      className={isUser ? styles["chat-message-user"] : styles["chat-message"]}
    >
      <div className={styles["chat-message-container"]}>
        <div className={styles["chat-message-header"]}>
          <div className={styles["chat-message-avatar"]}>
            <Face message={message} />
          </div>
        </div>

        {isTyping && (
          <div className={styles["chat-message-status"]}>
            {Locale.Chat.Typing}
          </div>
        )}

        <div className={styles["chat-message-item"]}>
          <Markdown
            content={getMessageTextContent(message)}
            loading={isTyping && message.content.length === 0 && !isUser}
            onContextMenu={props.onContextMenu}
            onDoubleClickCapture={props.onDoubleClick}
            fontSize={fontSize}
            parentRef={props.scrollRef}
            defaultShow={props.drawNow}
          />
          <MessagePictures images={getMessageImages(message)} />
        </div>

        {verbs.length > 0 && (
          <div className={styles["chat-message-verbs"]}>
            <Verbs verbs={verbs} />
          </div>
        )}

        <div className={styles["chat-message-action-date"]}>
          {isContext
            ? Locale.Chat.IsContext
            : message.date.replace(/(\d:\d\d):\d\d/, "$1")}
        </div>
      </div>
    </div>
  );
}

/** Marks where its memory begins. Click to give the rest back. */
export function ClearContextDivider() {
  const chatStore = useChatStore();
  return (
    <div
      className={styles["clear-context"]}
      onClick={() =>
        chatStore.updateCurrentSession(
          (session) => (session.clearContextIndex = undefined),
        )
      }
    >
      <div className={styles["clear-context-tips"]}>{Locale.Context.Clear}</div>
      <div className={styles["clear-context-revert-btn"]}>
        {Locale.Context.Revert}
      </div>
    </div>
  );
}
