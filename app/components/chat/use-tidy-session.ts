import { useEffect } from "react";
import { REQUEST_TIMEOUT_MS } from "../../constant";
import { useAppConfig, useChatStore } from "../../store";
import { prettyObject } from "../../utils/format";

/** On opening a chat, ends answers that never finished and syncs settings. */
export function useTidySession() {
  const chatStore = useChatStore();
  const config = useAppConfig();

  useEffect(() => {
    chatStore.updateCurrentSession((session) => {
      const tooOld = Date.now() - REQUEST_TIMEOUT_MS;
      session.messages.forEach((m) => {
        const isOver = m.isError || new Date(m.date).getTime() < tooOld;
        if (!isOver) return;
        if (m.streaming) m.streaming = false;
        if (m.content.length === 0) {
          m.isError = true;
          m.content = prettyObject({ error: true, message: "empty response" });
        }
      });

      if (session.mask.syncGlobalConfig) {
        console.log("[Mask] syncing from global, name = ", session.mask.name);
        session.mask.modelConfig = { ...config.modelConfig };
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
