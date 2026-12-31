import { useMemo } from "react";
import Locale from "../../locales";
import {
  BOT_HELLO,
  type ChatMessage,
  createMessage,
  useAccessStore,
  useAppConfig,
  useChatStore,
} from "../../store";

export type RenderMessage = ChatMessage & { preview?: boolean };

function preview(role: "user" | "assistant", content: string): RenderMessage {
  return { ...createMessage({ role, content }), preview: true };
}

/**
 * All there is to show, in order: the character's own opening words (context),
 * the conversation, and previews of what is about to be said.
 */
export function useMessageList(typed: string, isLoading: boolean) {
  const session = useChatStore().currentSession();
  const config = useAppConfig();
  const accessStore = useAccessStore();

  const context: RenderMessage[] = useMemo(
    () => (session.mask.hideContext ? [] : session.mask.context.slice()),
    [session.mask.context, session.mask.hideContext],
  );
  // Someone has to speak first. This adds to the memoized copy, so once said
  // the hello stays for as long as the character does.
  if (
    context.length === 0 &&
    session.messages.at(0)?.content !== BOT_HELLO.content
  ) {
    context.push(
      accessStore.isAuthorized()
        ? { ...BOT_HELLO }
        : { ...BOT_HELLO, content: Locale.Error.Unauthorized },
    );
  }

  const all = useMemo(() => {
    const list = [...context, ...(session.messages as RenderMessage[])];
    if (isLoading) list.push(preview("assistant", "……"));
    if (typed.length > 0 && config.sendPreviewBubble)
      list.push(preview("user", typed));
    return list;
  }, [config.sendPreviewBubble, context, isLoading, session.messages, typed]);

  return { context, all };
}
