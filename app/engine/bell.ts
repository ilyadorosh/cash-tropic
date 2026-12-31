let air: AudioContext | null = null;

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
