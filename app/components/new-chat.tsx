import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Path } from "../constant";
import { BUILTIN_MASK_STORE } from "../masks";
import { useChatStore } from "../store";
import { useMaskStore } from "../store/mask";

/** Old links and shared characters (?mask=id) still land in a ready chat. */
export function NewChat() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const id = params.get("mask");
    const mask = id
      ? (useMaskStore.getState().get(id) ?? BUILTIN_MASK_STORE.get(id))
      : undefined;
    if (mask) useChatStore.getState().newSession(mask);
    else useChatStore.getState().freshSession();
    // A first sentence may travel along (?fill=…).
    const fill = params.get("fill");
    const search = fill ? `?${new URLSearchParams({ fill })}` : "";
    navigate({ pathname: Path.Chat, search }, { replace: true });
  }, [navigate, params]);

  return null;
}
