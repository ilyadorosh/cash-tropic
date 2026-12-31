import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDebouncedCallback } from "use-debounce";
import { ChatCommandPrefix, useChatCommand } from "../../command";
import { LAST_INPUT_KEY, Path, UNFINISHED_INPUT } from "../../constant";
import { useAppConfig, useChatStore } from "../../store";
import { usePromptStore } from "../../store/prompt";
import { autoGrowTextArea, useMobileScreen } from "../../utils";
import { BLANK } from "../chat-templates";
import type { RenderPrompt } from "./prompt-hints";
import { useSubmitKey } from "./use-submit-key";
import { useUrlCommands } from "./use-url-commands";

/** Longer than this and you are writing, not searching. */
const SEARCH_TEXT_LIMIT = 30;
const MAX_ROWS = 20;

export type Composer = ReturnType<typeof useComposer>;

/** Everything about the box you type in: the text, its hints, its commands. */
export function useComposer({ onSend }: { onSend(text: string): void }) {
  const chatStore = useChatStore();
  const session = chatStore.currentSession();
  const config = useAppConfig();
  const promptStore = usePromptStore();
  const navigate = useNavigate();
  const isMobileScreen = useMobileScreen();
  const { submitKey, shouldSubmit } = useSubmitKey();

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [hints, setHints] = useState<RenderPrompt[]>([]);
  const focus = () => inputRef.current?.focus();

  const searchPrompts = useDebouncedCallback(
    (query: string) => setHints(promptStore.search(query)),
    100,
    { leading: true, trailing: true },
  );

  // the box grows with what you write
  const minRows = isMobileScreen ? 2 : 3;
  const [rows, setRows] = useState(2);
  const measure = useDebouncedCallback(
    () => {
      const needed = inputRef.current ? autoGrowTextArea(inputRef.current) : 1;
      setRows(Math.min(MAX_ROWS, Math.max(minRows, needed)));
    },
    100,
    { leading: true, trailing: true },
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(measure, [text]);

  const commands = useChatCommand({
    new: () => chatStore.newSession(),
    newm: () => navigate(Path.Masks),
    prev: () => chatStore.nextSession(-1),
    next: () => chatStore.nextSession(1),
    clear: () =>
      chatStore.updateCurrentSession(
        (session) => (session.clearContextIndex = session.messages.length),
      ),
    del: () => chatStore.deleteSession(chatStore.currentSessionIndex),
  });

  function type(value: string) {
    setText(value);
    const length = value.trim().length;

    if (length === 0) {
      setHints([]);
    } else if (value.startsWith(ChatCommandPrefix)) {
      setHints(commands.search(value));
    } else if (
      value.startsWith("/") &&
      length < SEARCH_TEXT_LIMIT &&
      !config.disablePromptHint
    ) {
      searchPrompts(value.slice(1));
    }
  }

  function submit(value: string) {
    if (value.trim() === "") return;

    const command = commands.match(value);
    if (command.matched) {
      setText("");
      setHints([]);
      command.invoke();
      return;
    }

    onSend(value);
    localStorage.setItem(LAST_INPUT_KEY, value);
    setText("");
    setHints([]);
    if (!isMobileScreen) focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    const modified = e.metaKey || e.altKey || e.ctrlKey;
    if (e.key === "ArrowUp" && text.length === 0 && !modified) {
      setText(localStorage.getItem(LAST_INPUT_KEY) ?? "");
      e.preventDefault();
      return;
    }
    // with hints open, Enter picks one instead
    if (shouldSubmit(e) && hints.length === 0) {
      submit(text);
      e.preventDefault();
    }
  }

  function pickHint(hint: RenderPrompt) {
    setTimeout(() => {
      setHints([]);
      const command = commands.match(hint.content);
      if (command.matched) {
        command.invoke();
        setText("");
      } else {
        setText(hint.content);
      }
      focus();
    }, 30);
  }

  function toggleHints() {
    if (hints.length > 0) {
      setHints([]);
      return;
    }
    focus();
    setText("/");
    searchPrompts("");
  }

  /** Puts a template in the box with its blank selected, ready to replace. */
  function fillTemplate(template: string) {
    setText(template);
    requestAnimationFrame(() => {
      const box = inputRef.current;
      if (!box) return;
      const at = template.indexOf(BLANK);
      box.focus();
      box.setSelectionRange(at, at + BLANK.length);
    });
  }

  useUrlCommands({ fill: setText, submit });

  // Keep what you didn't send. Runs after the links above, so a draft wins.
  useEffect(() => {
    const key = UNFINISHED_INPUT(session.id);
    const draft = localStorage.getItem(key);
    if (draft && text.length === 0) {
      setText(draft);
      localStorage.removeItem(key);
    }

    const dom = inputRef.current;
    return () => {
      localStorage.setItem(key, dom?.value ?? "");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    inputRef,
    text,
    setText,
    rows,
    hints,
    submitKey,
    focus,
    type,
    submit,
    onKeyDown,
    pickHint,
    toggleHints,
    fillTemplate,
  };
}
