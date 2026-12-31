import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { getClientConfig } from "../../config/client";
import { Path } from "../../constant";
import BrainIcon from "../../icons/brain.svg";
import MaxIcon from "../../icons/max.svg";
import MinIcon from "../../icons/min.svg";
import ReturnIcon from "../../icons/return.svg";
import ExportIcon from "../../icons/share.svg";
import Locale from "../../locales";
import { Looks } from "../../looks/Looks";
import { DEFAULT_TOPIC, Theme, useAppConfig, useChatStore } from "../../store";
import { useMobileScreen } from "../../utils";
import { IconButton } from "../button";
import styles from "../chat.module.scss";

/** The top of a chat: its name, its looks, and ways out. */
export function ChatHeader(props: {
  /** Say how many prompts this chat starts with. */
  showContextCount: boolean;
  onRename(): void;
  onExport(): void;
  onSettings(): void;
}) {
  const session = useChatStore().currentSession();
  const config = useAppConfig();
  const navigate = useNavigate();
  const isMobileScreen = useMobileScreen();
  const isApp = useMemo(() => getClientConfig()?.isApp, []);
  const canMaximize = !isMobileScreen && !isApp;

  return (
    <div className="window-header" data-tauri-drag-region>
      {isMobileScreen && (
        <div className="window-actions">
          <div className="window-action-button">
            <IconButton
              icon={<ReturnIcon />}
              bordered
              title={Locale.Chat.Actions.ChatList}
              onClick={() => navigate(Path.Home)}
            />
          </div>
        </div>
      )}

      <button
        type="button"
        className={`window-header-title ${styles["chat-body-title"]}`}
        title={Locale.Chat.Rename}
        onClick={props.onRename}
      >
        <span className="window-header-main-title">
          {session.topic || DEFAULT_TOPIC}
        </span>
        <span className="window-header-sub-title">
          {Locale.Chat.SubTitle(session.messages.length)}
        </span>
      </button>

      <div className="window-actions">
        <Looks onWear={() => config.update((c) => (c.theme = Theme.Auto))} />
        <div className="window-action-button">
          <IconButton
            icon={<ExportIcon />}
            bordered
            title={Locale.Chat.Actions.Export}
            onClick={props.onExport}
          />
        </div>
        {canMaximize && (
          <div className="window-action-button">
            <IconButton
              icon={config.tightBorder ? <MinIcon /> : <MaxIcon />}
              bordered
              onClick={() =>
                config.update((c) => (c.tightBorder = !c.tightBorder))
              }
            />
          </div>
        )}
      </div>

      <div className={styles["prompt-toast"]}>
        {props.showContextCount && (
          <div
            className={styles["prompt-toast-inner"] + " clickable"}
            role="button"
            onClick={props.onSettings}
          >
            <BrainIcon />
            <span className={styles["prompt-toast-content"]}>
              {Locale.Context.Toast(session.mask.context.length)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
