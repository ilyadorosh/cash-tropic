import { useCommand } from "../../command";
import Locale from "../../locales";
import { useAccessStore } from "../../store";
import { showConfirm } from "../ui-lib";

/** Links that do something: ?fill= ?submit= ?code= ?settings= */
export function useUrlCommands(input: {
  fill(text: string): void;
  submit(text: string): void;
}) {
  const accessStore = useAccessStore();

  async function onCode(code: string) {
    if (accessStore.disableFastLink) return;
    console.log("[Command] got code from url: ", code);
    if (await showConfirm(Locale.URLCommand.Code + `code = ${code}`))
      accessStore.update((access) => (access.accessCode = code));
  }

  async function onSettings(text: string) {
    if (accessStore.disableFastLink) return;
    try {
      const payload = JSON.parse(text) as { key?: string; url?: string };
      console.log("[Command] got settings from url: ", payload);
      if (!payload.key && !payload.url) return;

      const shown = JSON.stringify(payload, null, 4);
      // The key and url themselves are not stored anywhere yet.
      if (await showConfirm(Locale.URLCommand.Settings + `\n${shown}`))
        accessStore.update((access) => (access.useCustomConfig = true));
    } catch {
      console.error("[Command] failed to get settings from url: ", text);
    }
  }

  useCommand({
    fill: input.fill,
    submit: input.submit,
    code: onCode,
    settings: onSettings,
  });
}
