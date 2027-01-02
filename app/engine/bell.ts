let air: AudioContext | null = null;
/** Where all sounds go. It wakes up with the first tap, and not before. */
export function ear() {
  try {
    air ??= new AudioContext();
    if (air.state !== "running") void air.resume();
    return air;
  } catch {
    return null;
  }
}

/** A bell, out of nothing but five tones that fade. Only after a tap. */
export function bell(low: number, loud = 0.1, after = 0) {
  try {
    air ??= new AudioContext();
    void air.resume();
    const t = air.currentTime + after;
    [0.5, 1, 1.19, 1.5, 2, 2.74].forEach((k, i) => {
      const tone = air!.createOscillator();
      const fade = air!.createGain();
      tone.frequency.value = low * k * 2;
      fade.gain.setValueAtTime(0, t);
      fade.gain.linearRampToValueAtTime(loud / (i + 1.5), t + 0.006);
      fade.gain.exponentialRampToValueAtTime(0.0001, t + 3.2 / (1 + i * 0.6));
      tone.connect(fade).connect(air!.destination);
      tone.start(t);
      tone.stop(t + 3.3);
    });
  } catch {
    // No sound here. The picture is enough.
  }
}

let before = 0;
/** The small click of a wheel, every time it goes one further. */
export function tick(high = 1) {
  const now = performance.now();
  if (now - before < 24) return;
  before = now;
  try {
    air ??= new AudioContext();
    if (air.state !== "running") return void air.resume();
    const t = air.currentTime;
    const tone = air.createOscillator();
    const fade = air.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(2600 * high, t);
    tone.frequency.exponentialRampToValueAtTime(520 * high, t + 0.014);
    fade.gain.setValueAtTime(0.035, t);
    fade.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
    tone.connect(fade).connect(air.destination);
    tone.start(t);
    tone.stop(t + 0.03);
  } catch {
    // You can still see it.
  }
}
