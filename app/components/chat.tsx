import { Fragment, type MouseEvent, useMemo, useState } from "react";

import { ChatControllerPool } from "../client/controller";
import type { MultimodalContent } from "../client/api";
import Locale from "../locales";
import { type ChatMessage, useAccessStore, useChatStore } from "../store";
import {
  copyToClipboard,
  getMessageImages,
  getMessageTextContent,
  selectOrCopy,
  useMobileScreen,
} from "../utils";
import { useAllModels } from "../utils/hooks";

import styles from "./chat.module.scss";
import { ChatStart } from "./chat-start";
import { ExportMessageModal } from "./exporter";
import { showPrompt, showToast } from "./ui-lib";

import { findExchange } from "./chat/find-exchange";
import { ChatHeader } from "./chat/header";
import { InputPanel } from "./chat/input-panel";
import { ClearContextDivider, Message, type Verb } from "./chat/message";
import { EditMessageModal, SessionConfigModel } from "./chat/modals";
import { ModelPicker } from "./chat/model-picker";
import { speak } from "./chat/speech";
import { useComposer } from "./chat/use-composer";
import { type RenderMessage, useMessageList } from "./chat/use-message-list";
import { usePictures } from "./chat/use-pictures";
import { useScroll } from "./chat/use-scroll";
import { useTidySession } from "./chat/use-tidy-session";

/** What can be open on top of the chat. */
type Panel = "export" | "models" | "settings" | "edit";

/**
 * One conversation. This file says what happens; the parts live in ./chat:
 *
 *   use-composer       the box you type in, its hints and commands
 *   use-pictures       pictures waiting to be sent
 *   use-message-list   which messages there are
 *   use-scroll         which of them are drawn, and following the newest
 *   header, message, input-panel, modals, model-picker    what you see
 */
function ChatInner() {
  const chatStore = useChatStore();
  const session = chatStore.currentSession();
  const accessStore = useAccessStore();
  const isMobileScreen = useMobileScreen();

  const allModels = useAllModels();
  const models = useMemo(
    () => allModels.filter((m) => m.available),
    [allModels],
  );

  const [panel, setPanel] = useState<Panel>();
  const closePanel = () => setPanel(undefined);

  const [isLoading, setIsLoading] = useState(false);
  const pictures = usePictures();
  const composer = useComposer({
    onSend(text) {
      ask(text, pictures.images);
      pictures.clear();
      scroll.setFollowing(true);
    },
  });
  const { context, all } = useMessageList(composer.text, isLoading);
  const scroll = useScroll(all, { rest: session.messages.length === 0 });
  useTidySession();

  // Nothing said yet, and no character that opens with words of its own.
  const isFresh =
    session.messages.length === 0 &&
    session.mask.context.length === 0 &&
    accessStore.isAuthorized();

  function ask(text: string, images: string[]) {
    setIsLoading(true);
    chatStore.onUserInput(text, images).then(() => setIsLoading(false));
  }

  function deleteMessage(id: string) {
    chatStore.updateCurrentSession((session) => {
      session.messages = session.messages.filter((m) => m.id !== id);
    });
  }

  /** Takes back the question and its answer, then asks again. */
  function retry(message: ChatMessage) {
    const { question, answer } = findExchange(session.messages, message);
    if (!question) {
      console.error("[Chat] failed to resend", message);
      return;
    }
    deleteMessage(question.id);
    if (answer) deleteMessage(answer.id);
    ask(getMessageTextContent(question), getMessageImages(question));
    composer.focus();
  }

  /** Keeps a message in view of the model for the whole chat. */
  function pin(message: ChatMessage) {
    chatStore.updateCurrentSession((session) =>
      session.mask.context.push(message),
    );
    showToast(Locale.Chat.Actions.PinToastContent, {
      text: Locale.Chat.Actions.PinToastAction,
      onClick: () => setPanel("settings"),
    });
  }

  async function edit(message: ChatMessage) {
    const text = await showPrompt(
      Locale.Chat.Actions.Edit,
      getMessageTextContent(message),
      10,
    );
    const images = getMessageImages(message).map(
      (url): MultimodalContent => ({ type: "image_url", image_url: { url } }),
    );
    chatStore.updateCurrentSession((session) => {
      const found = [...session.mask.context, ...session.messages].find(
        (m) => m.id === message.id,
      );
      if (found)
        found.content = images.length
          ? [{ type: "text", text }, ...images]
          : text;
    });
  }

  function verbsFor(message: RenderMessage): Verb[] {
    const { Actions } = Locale.Chat;
    if (message.streaming)
      return [
        [Actions.Stop, () => ChatControllerPool.stop(session.id, message.id)],
      ];
    const text = getMessageTextContent(message);
    return [
      [Actions.Copy, () => copyToClipboard(text)],
      ["Read aloud", () => speak(text)],
      [Actions.Retry, () => retry(message)],
      [Actions.Pin, () => pin(message)],
      [Actions.Edit, () => edit(message)],
      [Actions.Delete, () => deleteMessage(message.id)],
    ];
  }

  /** Right click copies, and quotes into an empty box. */
  function onContextMenu(e: MouseEvent, message: ChatMessage) {
    const text = getMessageTextContent(message);
    if (!selectOrCopy(e.currentTarget as HTMLElement, text)) return;
    if (composer.text.length === 0) composer.setText(text);
    e.preventDefault();
  }

  // The divider sits under the last message it forgot.
  const dividerAt =
    session.clearContextIndex === undefined
      ? -1
      : session.clearContextIndex + context.length - scroll.first - 1;

  return (
    <div className={styles.chat} key={session.id}>
      <ChatHeader
        showContextCount={!scroll.atBottom}
        onRename={() => setPanel("edit")}
        onExport={() => setPanel("export")}
        onSettings={() => setPanel("settings")}
      />

      <div
        className={styles["chat-body"]}
        ref={scroll.scrollRef}
        onScroll={(e) => scroll.onScroll(e.currentTarget)}
        onMouseDown={() => composer.inputRef.current?.blur()}
        onTouchStart={() => {
          composer.inputRef.current?.blur();
          scroll.setFollowing(false);
        }}
      >
        {isFresh ? (
          <ChatStart
            models={models}
            onTemplate={composer.fillTemplate}
            onMoreModels={() => setPanel("models")}
          />
        ) : (
          scroll.shown.map((message, i) => {
            const isContext = i < context.length;
            const isSaid = !message.preview && message.content.length > 0;
            return (
              <Fragment key={message.id}>
                <Message
                  message={message}
                  isContext={isContext}
                  drawNow={i >= scroll.shown.length - 6}
                  verbs={i > 0 && isSaid && !isContext ? verbsFor(message) : []}
                  scrollRef={scroll.scrollRef}
                  onContextMenu={(e) => onContextMenu(e, message)}
                  onDoubleClick={() => {
                    if (isMobileScreen)
                      composer.setText(getMessageTextContent(message));
                  }}
                />
                {i === dividerAt && <ClearContextDivider />}
              </Fragment>
            );
          })
        )}
      </div>

      <InputPanel
        composer={composer}
        pictures={pictures}
        showToBottom={!scroll.atBottom && !isFresh}
        toBottom={scroll.toBottom}
        onSettings={() => setPanel("settings")}
        onModels={() => setPanel("models")}
      />

      {panel === "models" && (
        <ModelPicker models={models} onClose={closePanel} />
      )}
      {panel === "settings" && <SessionConfigModel onClose={closePanel} />}
      {panel === "export" && <ExportMessageModal onClose={closePanel} />}
      {panel === "edit" && <EditMessageModal onClose={closePanel} />}
    </div>
  );
}

/** A fresh start for every chat you open. */
export function Chat() {
  const { currentSessionIndex } = useChatStore();
  return <ChatInner key={currentSessionIndex} />;
}
