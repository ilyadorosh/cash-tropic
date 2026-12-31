import { ServiceProvider } from "../../constant";
import { type ModelType, useChatStore } from "../../store";
import type { useAllModels } from "../../utils/hooks";
import { Selector, showToast } from "../ui-lib";

type Model = ReturnType<typeof useAllModels>[number];

/** Choose who this chat talks to. */
export function ModelPicker(props: { models: Model[]; onClose(): void }) {
  const chatStore = useChatStore();
  const { model, providerName } = chatStore.currentSession().mask.modelConfig;

  function choose(value: string) {
    const [name, provider] = value.split("@");
    chatStore.updateCurrentSession((session) => {
      session.mask.modelConfig.model = name as ModelType;
      session.mask.modelConfig.providerName = provider as ServiceProvider;
      session.mask.syncGlobalConfig = false;
    });
    showToast(name);
  }

  return (
    <Selector
      defaultSelectedValue={`${model}@${providerName || ServiceProvider.Groq}`}
      items={props.models.map((m) => {
        const provider = m.provider?.providerName;
        return {
          title: provider ? `${m.displayName}(${provider})` : m.displayName!,
          value: `${m.name}@${provider}`,
        };
      })}
      onClose={props.onClose}
      onSelection={([value]) => value && choose(value)}
    />
  );
}
