export interface ViceRadioSnapshot {
  station: string;
  frequency: string;
  playing: boolean;
}

interface Station {
  name: string;
  frequency: string;
  bpm: number;
  bass: number[];
  lead: number[];
}

const STATIONS: Station[] = [
  {
    name: "NEON 86",
    frequency: "88.6",
    bpm: 112,
    bass: [38, 38, 41, 36],
    lead: [62, 65, 69, 72, 69, 65, 64, 67],
  },
  {
    name: "MITTE FM",
    frequency: "96.4",
    bpm: 98,
    bass: [33, 36, 38, 31],
    lead: [57, 60, 64, 67, 64, 60, 59, 62],
  },
  {
    name: "NACHTFAHRT",
    frequency: "103.8",
    bpm: 124,
    bass: [40, 43, 45, 38],
    lead: [64, 67, 71, 74, 71, 67, 66, 69],
  },
];

function midiFrequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

export class ViceRadio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private scheduler: number | null = null;
  private nextStepAt = 0;
  private step = 0;
  private stationIndex = 0;
  private enabled = true;
  private disposed = false;

  constructor(private listener: (snapshot: ViceRadioSnapshot) => void) {
    this.emit();
  }

  getSnapshot(): ViceRadioSnapshot {
    const station = STATIONS[this.stationIndex];
    return {
      station: this.enabled ? station.name : "RADIO OFF",
      frequency: this.enabled ? station.frequency : "--.-",
      playing: this.enabled && this.scheduler !== null,
    };
  }

  async start(): Promise<void> {
    if (this.disposed) return;
    this.ensureAudio();
    if (this.context?.state === "suspended") await this.context.resume();
    if (this.enabled) this.startScheduler();
    this.emit();
  }

  async cycle(): Promise<void> {
    if (this.disposed) return;
    this.stopScheduler();
    if (!this.enabled) {
      this.enabled = true;
      this.stationIndex = 0;
    } else if (this.stationIndex === STATIONS.length - 1) {
      this.enabled = false;
    } else {
      this.stationIndex += 1;
    }
    this.step = 0;
    if (this.enabled) await this.start();
    else this.emit();
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.stopScheduler();
    if (this.context && this.context.state !== "closed") {
      await this.context.close();
    }
    this.context = null;
    this.master = null;
  }

  private emit(): void {
    this.listener(this.getSnapshot());
  }

  private ensureAudio(): void {
    if (this.context) return;
    this.context = new AudioContext({ latencyHint: "playback" });
    this.master = this.context.createGain();
    this.master.gain.value = 0.42;
    this.master.connect(this.context.destination);
  }

  private startScheduler(): void {
    if (!this.context || this.scheduler !== null || !this.enabled) return;
    this.nextStepAt = this.context.currentTime + 0.05;
    this.scheduler = window.setInterval(() => this.scheduleAhead(), 80);
    this.scheduleAhead();
    this.emit();
  }

  private stopScheduler(): void {
    if (this.scheduler !== null) {
      window.clearInterval(this.scheduler);
      this.scheduler = null;
    }
  }

  private scheduleAhead(): void {
    const context = this.context;
    if (!context || !this.enabled || document.hidden) return;
    if (this.nextStepAt < context.currentTime - 0.5) {
      this.nextStepAt = context.currentTime + 0.05;
    }
    const station = STATIONS[this.stationIndex];
    const stepDuration = 60 / station.bpm / 2;
    let scheduled = 0;
    while (this.nextStepAt < context.currentTime + 0.2 && scheduled < 16) {
      this.scheduleStep(station, this.step, this.nextStepAt, stepDuration);
      this.nextStepAt += stepDuration;
      this.step += 1;
      scheduled += 1;
    }
  }

  private scheduleStep(
    station: Station,
    step: number,
    time: number,
    stepDuration: number,
  ): void {
    const chordIndex = Math.floor(step / 8) % station.bass.length;
    if (step % 2 === 0) {
      this.tone(
        midiFrequency(station.bass[chordIndex]),
        time,
        stepDuration * 1.7,
        "sawtooth",
        0.12,
        520,
      );
    }

    const leadNote = station.lead[step % station.lead.length];
    this.tone(
      midiFrequency(leadNote),
      time,
      stepDuration * 0.72,
      "square",
      0.025,
      2100,
    );
    this.tone(
      midiFrequency(leadNote) * 1.003,
      time,
      stepDuration * 0.72,
      "triangle",
      0.035,
      2600,
    );

    if (step % 4 === 0) this.kick(time);
    if (step % 2 === 1) {
      this.tone(5200, time, 0.035, "square", 0.012, 6000);
    }
    if (step % 8 === 4) {
      this.tone(170, time, 0.12, "triangle", 0.055, 900);
    }
  }

  private tone(
    frequency: number,
    time: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    cutoff: number,
  ): void {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, time);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.03);
  }

  private kick(time: number): void {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(130, time);
    oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.16);
    gain.gain.setValueAtTime(0.18, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(time);
    oscillator.stop(time + 0.22);
  }
}
