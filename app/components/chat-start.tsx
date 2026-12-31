import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Path, ServiceProvider } from "../constant";
import { type ModelType, useAppConfig, useChatStore } from "../store";
import type { Mask } from "../store/mask";
import { useAllMasks } from "../utils/hooks";
import { MaskAvatar } from "./mask";
import { TEMPLATES } from "./chat-templates";
import styles from "./chat-start.module.scss";

/** What the everyday models are good at, in words rather than numbers. */
export const KNOWN: Record<string, { icon: string; name: string }> = {
  "openai/gpt-oss-120b": { icon: "🧠", name: "Thorough" },
  "openai/gpt-oss-20b": { icon: "⚡", name: "Quick" },
  "groq/compound": { icon: "🌍", name: "Searches the web" },
};
/** Built-in characters that are a job, not a person. */
const HELPERS = ["Prompt Improvement", "Expert", "GitHub Copilot"];

type Model = { name: string; provider?: { providerName: string } };

/** The empty chat: pick a start if you like, or just type. */
export function ChatStart(props: {
  models: Model[];
  onTemplate(text: string): void;
  onMoreModels(): void;
}) {
  const chat = useChatStore();
  const navigate = useNavigate();
  const masks = useAllMasks();
  const { mask } = chat.currentSession();
  const { model, providerName } = mask.modelConfig;

  const isCurrent = (m: Model) =>
    m.name === model &&
    (m.provider?.providerName ?? ServiceProvider.Groq) ===
      (providerName ?? ServiceProvider.Groq);
  const shown = useMemo(
    () =>
      props.models.filter(
        (m) =>
          m.provider?.providerName === ServiceProvider.Groq && KNOWN[m.name],
      ),
    [props.models],
  );
  const other = shown.some(isCurrent) ? undefined : model;
  const cast = useMemo(
    () => [
      ...masks.filter((m) => !m.builtin).slice(0, 6),
      ...masks.filter((m) => m.builtin && HELPERS.includes(m.name)),
    ],
    [masks],
  );

  const use = (m: Model) =>
    chat.updateCurrentSession((session) => {
      session.mask.modelConfig.model = m.name as ModelType;
      session.mask.modelConfig.providerName = m.provider
        ?.providerName as ServiceProvider;
      session.mask.syncGlobalConfig = false;
    });
  const become = (m: Mask) =>
    chat.updateCurrentSession((session) => {
      session.mask = {
        ...m,
        modelConfig: {
          ...useAppConfig.getState().modelConfig,
          ...m.modelConfig,
        },
      };
      session.topic = m.name;
    });

  return (
    <div className={styles.start}>
      <h2>What&apos;s on your mind?</h2>
      <div className={styles.templates}>
        {TEMPLATES.map((t) => (
          <button
            key={t.name}
            type="button"
            onClick={() => props.onTemplate(t.text)}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.name}
          </button>
        ))}
      </div>

      <h3 id="start-model">Model</h3>
      <div role="group" aria-labelledby="start-model" className={styles.row}>
        {shown.map((m) => (
          <button
            key={m.name}
            type="button"
            title={m.name}
            aria-pressed={isCurrent(m)}
            onClick={() => use(m)}
          >
            <span aria-hidden="true">{KNOWN[m.name].icon}</span>
            {KNOWN[m.name].name}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={Boolean(other)}
          onClick={props.onMoreModels}
        >
          {other ?? "More models"}
        </button>
      </div>

      <h3 id="start-cast">Character</h3>
      <div role="group" aria-labelledby="start-cast" className={styles.row}>
        {cast.map((m) => (
          <button key={m.id} type="button" onClick={() => become(m)}>
            <MaskAvatar avatar={m.avatar} model={m.modelConfig.model} />
            {m.name}
          </button>
        ))}
        <button type="button" onClick={() => navigate(Path.Masks)}>
          All characters
        </button>
      </div>
    </div>
  );
}
