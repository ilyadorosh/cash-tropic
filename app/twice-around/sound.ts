/** A few synthesised sounds, so nothing is downloaded. */
export class Sound {
  private ctx?: AudioContext;
  private out?: GainNode;
  private hum?: GainNode;
  private muted = false;

  /** Browsers only allow sound after a tap or key, so this waits for one. */
  start() {
    if (this.ctx) return void this.ctx.resume();
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    this.out = this.ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.5;
    this.out.connect(this.ctx.destination);
    this.hum = this.ctx.createGain();
    this.hum.gain.value = 0;
    this.hum.connect(this.out);
    for (const f of [46, 46.7, 93.5]) {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      const low = this.ctx.createBiquadFilter();
      low.frequency.value = 180;
      o.connect(low).connect(this.hum);
      o.start();
    }
  }

  mute(on: boolean) {
    this.muted = on;
    if (this.out) this.out.gain.value = on ? 0 : 0.5;
  }

  /** The hunter hums, louder the fewer steps away it is. */
  near(gap: number) {
    if (this.ctx)
      this.hum!.gain.setTargetAtTime(
        Math.max(0, 1 - gap / 14) ** 2 * 0.5,
        this.ctx.currentTime,
        0.2,
      );
  }

  notes(list: number[], gap = 0.09, long = 0.5, type: OscillatorType = "sine") {
    if (!this.ctx) return;
    list.forEach((f, i) => {
      const at = this.ctx!.currentTime + i * gap;
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.22, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, at + long);
      o.connect(g).connect(this.out!);
      o.start(at);
      o.stop(at + long);
    });
  }

  step() {
    this.notes([70 + Math.random() * 14], 0, 0.07, "triangle");
  }

  pause() {
    void this.ctx?.suspend();
  }

  dispose() {
    void this.ctx?.close();
  }
}
