import type * as THREE from "three";

/**
 * A weak graphics chip gets fewer pixels, never fewer frames.
 * Call the result once per frame, before drawing.
 */
export function easePixels(renderer: THREE.WebGLRenderer, least = 0.6) {
  let ratio = renderer.getPixelRatio();
  let last = 0;
  let late = 0;
  return () => {
    const now = performance.now();
    const gap = now - last;
    last = now;
    // A long gap is a pause or something loading, not a slow chip.
    if (gap > 300) return;
    late = gap > 24 ? late + 1 : Math.max(0, late - 0.5);
    if (late < 25 || ratio <= least) return;
    late = 0;
    ratio = Math.max(least, ratio * 0.75);
    renderer.setPixelRatio(ratio);
  };
}
