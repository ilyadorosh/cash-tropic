import { createBrain } from "./brain";

/**
 * The creature thinks here, on another core. The game never waits for it, and
 * while nobody watches, it sleeps.
 */
let brain: ReturnType<typeof createBrain> | null = null;
let awake = false;
let busy = false;

function go() {
  if (busy || !awake || !brain || brain.calm()) return;
  busy = true;
  if (brain.grow(Infinity)) postMessage(brain.want);
  // Slow enough to watch it grow.
  setTimeout(() => {
    busy = false;
    go();
  }, 30);
}
addEventListener("message", ({ data }) => {
  if (data.w) brain = createBrain(data.w);
  if (data.seed !== undefined) brain?.seed(data.seed);
  if (data.hurt) brain?.hurt(data.hurt);
  if (data.awake !== undefined) awake = data.awake;
  go();
});
