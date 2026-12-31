import DeleteIcon from "../../icons/clear.svg";
import Locale from "../../locales";
import { useAppConfig } from "../../store";
import { useMobileScreen } from "../../utils";
import styles from "../chat.module.scss";
import { barStyles as tool } from "../chat-tools";
import { InputBar } from "./input-bar";
import { PromptHints } from "./prompt-hints";
import type { Composer } from "./use-composer";
import type { Pictures } from "./use-pictures";

function AttachedPictures({ pictures }: { pictures: Pictures }) {
  if (pictures.images.length === 0) return null;
  return (
    <div className={styles["attach-images"]}>
      {pictures.images.map((image, i) => (
        <div
          key={i}
          className={styles["attach-image"]}
          style={{ backgroundImage: `url("${image}")` }}
        >
          <div className={styles["attach-image-mask"]}>
            <div
              className={styles["delete-image"]}
              onClick={() => pictures.remove(i)}
            >
              <DeleteIcon />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The bottom of a chat: hints, the box you type in, and its buttons. */
export function InputPanel(props: {
  composer: Composer;
  pictures: Pictures;
  showToBottom: boolean;
  toBottom(): void;
  onSettings(): void;
  onModels(): void;
}) {
  const { composer, pictures, toBottom } = props;
  const { fontSize } = useAppConfig();
  const isMobileScreen = useMobileScreen();

  return (
    <div className={styles["chat-input-panel"]}>
      <PromptHints
        prompts={composer.hints}
        onPromptSelect={composer.pickHint}
      />

      {props.showToBottom && (
        <button type="button" className={tool.latest} onClick={toBottom}>
          ↓ {Locale.Chat.InputActions.ToBottom}
        </button>
      )}

      <div className={tool.box}>
        <textarea
          id="chat-input"
          ref={composer.inputRef}
          placeholder={
            isMobileScreen
              ? "Ask anything"
              : Locale.Chat.Input(composer.submitKey)
          }
          value={composer.text}
          rows={composer.rows}
          autoFocus={!isMobileScreen}
          // under 16px, phones zoom in when you tap the box
          style={{
            fontSize: isMobileScreen ? Math.max(16, fontSize) : fontSize,
          }}
          onInput={(e) => composer.type(e.currentTarget.value)}
          onKeyDown={composer.onKeyDown}
          onPaste={pictures.paste}
          onFocus={toBottom}
          onClick={toBottom}
        />
        <AttachedPictures pictures={pictures} />
        <InputBar
          pictures={pictures}
          canSend={composer.text.trim() !== "" || pictures.images.length > 0}
          send={() => composer.submit(composer.text)}
          showHints={composer.toggleHints}
          showSettings={props.onSettings}
          showModels={props.onModels}
        />
      </div>
    </div>
  );
}
