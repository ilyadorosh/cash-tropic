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

/** Somebody in a car is in a hurry. Two tones, and not for long. */
export function horn(loud = 0.06, high = 1, long = 0.28) {
  try {
    air ??= new AudioContext();
    if (air.state !== "running") return void air.resume();
    const t = air.currentTime;
    const soft = air.createBiquadFilter();
    const fade = air.createGain();
    soft.type = "lowpass";
    soft.frequency.value = 1500;
    fade.gain.setValueAtTime(0, t);
    fade.gain.linearRampToValueAtTime(loud, t + 0.02);
    fade.gain.setValueAtTime(loud, t + long);
    fade.gain.exponentialRampToValueAtTime(0.0001, t + long + 0.09);
    soft.connect(fade).connect(air.destination);
    for (const f of [392, 494]) {
      const tone = air.createOscillator();
      tone.type = "sawtooth";
      tone.frequency.value = f * high;
      tone.connect(soft);
      tone.start(t);
      tone.stop(t + long + 0.1);
    }
  } catch {
    // Then they only look angry.
  }
}
/** Metal on metal, or a boot against a door. */
export function thud(loud = 0.12) {
  try {
    air ??= new AudioContext();
    if (air.state !== "running") return void air.resume();
    const n = Math.floor(air.sampleRate * 0.16);
    const noise = air.createBuffer(1, n, air.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < n; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const from = air.createBufferSource();
    const soft = air.createBiquadFilter();
    const fade = air.createGain();
    from.buffer = noise;
    soft.type = "lowpass";
    soft.frequency.value = 620;
    fade.gain.value = loud * 2.4;
    from.connect(soft).connect(fade).connect(air.destination);
    from.start();
  } catch {
    // You can still feel it.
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
