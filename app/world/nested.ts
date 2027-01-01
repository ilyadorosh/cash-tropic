/** A place inside the island asks to be left. */
export const LEAVE = "island:leave";

/** Does this page stand in a frame of our own site? */
export const isNested = () => {
  try {
    return (
      window.parent !== window &&
      window.parent.location.origin === window.location.origin
    );
  } catch {
    return false;
  }
};

export const stepOut = () =>
  window.parent.postMessage(LEAVE, window.location.origin);
