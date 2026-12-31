import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChatControllerPool } from "../../client/controller";
import { Path, ServiceProvider } from "../../constant";
import Locale from "../../locales";
import { useChatStore } from "../../store";
import { isVisionModel } from "../../utils";
import { useAllModels } from "../../utils/hooks";
import { KNOWN } from "../chat-start";
import { barStyles as tool, More, type Tool, Who } from "../chat-tools";
import { MaskAvatar } from "../mask";
import { showToast } from "../ui-lib";
import type { Pictures } from "./use-pictures";

// lazy: the plaza costs zero bytes until someone opens it
const GameChatNav = dynamic(
  async () => (await import("../game-chat-nav")).GameChatNav,
  { loading: () => null },
);

/** The models you can talk to, the default one first. */
function useAvailableModels() {
  const allModels = useAllModels();
  return useMemo(() => {
    const available = allModels.filter((m) => m.available);
    const first = available.find((m) => m.isDefault);
    return first ? [first, ...available.filter((m) => m !== first)] : available;
  }, [allModels]);
}

/** The buttons under the box: who listens, pictures, more, send. */
export function InputBar(props: {
  pictures: Pictures;
  canSend: boolean;
  send(): void;
  showHints(): void;
  showSettings(): void;
  showModels(): void;
}) {
  const { pictures } = props;
  const navigate = useNavigate();
  const chatStore = useChatStore();
  const session = chatStore.currentSession();
  const { mask } = session;
  const { model } = mask.modelConfig;
  const providerName = mask.modelConfig.providerName || ServiceProvider.Groq;
  const models = useAvailableModels();
  const canSeePictures = isVisionModel(model);

  const [showPlaza, setShowPlaza] = useState(false);
  // the sidebar mini-plaza's "⚡ plaza" door opens the big one from here
  useEffect(() => {
    const open = () => setShowPlaza(true);
    window.addEventListener("open-plaza", open);
    return () => window.removeEventListener("open-plaza", open);
  }, []);

  useEffect(() => {
    if (!canSeePictures) pictures.clear();

    // a model that is gone hands over to the first one that isn't
    if (models.length === 0 || models.some((m) => m.name === model)) return;
    const next = models[0];
    chatStore.updateCurrentSession((session) => {
      session.mask.modelConfig.model = next.name;
      session.mask.modelConfig.providerName = next.provider
        ?.providerName as ServiceProvider;
    });
    // Only news in a chat that has already begun.
    if (chatStore.currentSession().messages.length > 0)
      showToast(
        next.provider?.providerName === "ByteDance"
          ? next.displayName
          : next.name,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatStore, model, models]);

  const from = session.clearContextIndex ?? 0;
  const forgot = from > 0 && from === session.messages.length;
  function rememberFrom(index: number | undefined) {
    chatStore.updateCurrentSession((session) => {
      session.clearContextIndex = index;
      if (index !== undefined) session.memoryPrompt = "";
    });
  }

  const tools: Tool[] = [
    {
      icon: "📝",
      name: "Start from a prompt",
      what: "Or type / at any time",
      run: props.showHints,
    },
    {
      icon: "🎭",
      name: "Another character",
      what: `Now: ${mask.name}`,
      run: () => navigate(Path.Masks),
    },
    {
      icon: "🚶",
      name: "Meet the models",
      what: "Walk around the plaza and talk to one",
      run: () => setShowPlaza(true),
    },
    forgot
      ? {
          icon: "🧠",
          name: "Remember it again",
          what: "Takes back the forgetting",
          run: () => rememberFrom(undefined),
        }
      : {
          icon: "🧹",
          name: "Forget what came before",
          what: `It sees the last ${mask.modelConfig.historyMessageCount} messages and a summary`,
          run: () => rememberFrom(session.messages.length),
        },
    {
      icon: "🎚️",
      name: "This chat's settings",
      what: `Creativity ${mask.modelConfig.temperature}, answers up to ${mask.modelConfig.max_tokens} tokens`,
      run: props.showSettings,
    },
  ];

  const known = KNOWN[model];
  const displayName = models.find(
    (m) => m.name === model && m.provider?.providerName === providerName,
  )?.displayName;

  return (
    <div className={tool.bar}>
      <Who
        face={
          known ? (
            <span aria-hidden="true">{known.icon}</span>
          ) : (
            <MaskAvatar avatar={mask.avatar} model={model} />
          )
        }
        name={known?.name ?? (displayName || model)}
        title={model}
        onClick={props.showModels}
      />
      {canSeePictures && (
        <button
          type="button"
          className={tool.quiet}
          disabled={pictures.uploading}
          onClick={pictures.pick}
        >
          {pictures.uploading ? "Loading…" : "Picture"}
        </button>
      )}
      <More tools={tools} />
      {ChatControllerPool.hasPending() ? (
        <button
          type="button"
          className={tool.send}
          onClick={() => ChatControllerPool.stopAll()}
        >
          {Locale.Chat.InputActions.Stop}
        </button>
      ) : (
        <button
          type="button"
          className={tool.send}
          disabled={!props.canSend}
          onClick={props.send}
        >
          {Locale.Chat.Send}
        </button>
      )}

      {showPlaza && (
        <GameChatNav
          onClose={() => setShowPlaza(false)}
          onOpenList={() => {
            setShowPlaza(false);
            props.showModels();
          }}
        />
      )}
    </div>
  );
}
