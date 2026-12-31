import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { CHAT_PAGE_SIZE } from "../../constant";
import { useMobileScreen } from "../../utils";

/** Follows the newest words, until you scroll up. */
function useFollow(scrollRef: RefObject<HTMLDivElement>, rest: boolean) {
  const [following, setFollowing] = useState(true);

  // Text, code and pictures arrive at different moments, so this watches the
  // page itself.
  useEffect(() => {
    const dom = scrollRef.current;
    if (!dom || !following || rest) return;
    const follow = () => dom.scrollTo(0, dom.scrollHeight);
    follow();
    const watch = new MutationObserver(follow);
    watch.observe(dom, { childList: true, subtree: true, characterData: true });
    dom.addEventListener("load", follow, true);
    return () => {
      watch.disconnect();
      dom.removeEventListener("load", follow, true);
    };
  }, [following, rest, scrollRef]);

  function jumpToEnd() {
    const dom = scrollRef.current;
    if (!dom || rest) return;
    requestAnimationFrame(() => {
      setFollowing(true);
      dom.scrollTo(0, dom.scrollHeight);
    });
  }

  return { setFollowing, jumpToEnd };
}

/**
 * Scrolling a long chat. Only three pages of messages are drawn at a time, and
 * that window moves when you come near its edge.
 */
export function useScroll<M>(all: M[], options: { rest: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isMobileScreen = useMobileScreen();
  const { setFollowing, jumpToEnd } = useFollow(scrollRef, options.rest);
  const [atBottom, setAtBottom] = useState(true);

  const lastPage = Math.max(0, all.length - CHAT_PAGE_SIZE);
  const [first, setFirst] = useState(lastPage);
  const moveTo = (index: number) =>
    setFirst(Math.max(0, Math.min(lastPage, index)));
  const shown = useMemo(
    () => all.slice(first, first + 3 * CHAT_PAGE_SIZE),
    [first, all],
  );

  const last = useRef({ top: 0, height: 0 });
  function onScroll(e: HTMLElement) {
    const { scrollTop: top, scrollHeight: height, clientHeight: view } = e;
    const bottom = top + view;
    const nearTop = top <= view;
    const nearBottom = bottom >= height - view;
    const hitBottom = bottom >= height - (isMobileScreen ? 4 : 10);

    if (nearBottom) moveTo(first + CHAT_PAGE_SIZE);
    else if (nearTop) moveTo(first - CHAT_PAGE_SIZE);

    setAtBottom(hitBottom);
    // Only you can stop it, by scrolling up. A message that grew can't.
    if (top < last.current.top && height === last.current.height)
      setFollowing(false);
    else if (hitBottom) setFollowing(true);
    last.current = { top, height };
  }

  function toBottom() {
    moveTo(lastPage);
    jumpToEnd();
  }

  return {
    scrollRef,
    shown,
    first,
    atBottom,
    onScroll,
    toBottom,
    setFollowing,
  };
}
