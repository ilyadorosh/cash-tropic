import { PAL, type Palette } from "../components/love-universe/palettes";

type StationType = "music" | "talk";

interface BaseStation {
  id: string;
  name: string;
  frequency: string;
  type: StationType;
}

export interface MusicRadioStation extends BaseStation {
  type: "music";
  paletteId: string;
  tempo?: number;
}

export interface TalkRadioStation extends BaseStation {
  type: "talk";
  voicePitch?: number;
  voiceRate?: number;
}

export type RadioStation = MusicRadioStation | TalkRadioStation;

export interface RadioSnapshot {
  station: RadioStation | null;
  playing: boolean;
  inVehicle: boolean;
}

type SnapshotListener = (snapshot: RadioSnapshot) => void;

type FeedEvent =
  | { type: "page_created"; from: string; to: string; ts: number }
  | { type: "response"; from: string; to: string; preview?: string; ts: number }
  | { type: "follow"; from: string; to: string; ts: number };

const STORAGE_KEY = "cash-tropic:radio-station";
const PALETTE_BY_ID = new Map(PAL.map((palette) => [palette.id, palette]));
const FALLBACK_PALETTE = PAL[0];

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: "lvo-92",
    name: "LOVE ORGAN FM",
    frequency: "92.4",
    type: "music",
    paletteId: "ninths",
    tempo: 102,
  },
  {
    id: "axis-88",
    name: "AXIS DRIVE",
    frequency: "88.8",
    type: "music",
    paletteId: "axis",
    tempo: 116,
  },
  {
    id: "smooth-101",
    name: "VELVET CHORDS",
    frequency: "101.3",
    type: "music",
    paletteId: "smooth-jazz",
    tempo: 96,
  },
  {
    id: "wctr-109",
    name: "CITY TALK",
    frequency: "109.1",
    type: "talk",
    voicePitch: 0.95,
    voiceRate: 1.02,
  },
  {
    id: "pulse-111",
    name: "STREAMWIRE",
    frequency: "111.4",
    type: "talk",
    voicePitch: 1.08,
    voiceRate: 1.12,
  },
];

function midiFrequency(note: number) {
  return 440 * 2 ** ((note - 69) / 12);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export class GameRadio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private scheduler: number | null = null;
  private nextStepAt = 0;
  private step = 0;
  private stationIndex = 0;
  private off = false;
  private inVehicle = true;
  private ducked = false;
  private listener: SnapshotListener;

  private talkQueue: string[] = [];
  private talkTimer: number | null = null;
  private talkPoller: number | null = null;
  private talkFetching = false;
  private talkScheduled = false;
  private speechVoice: SpeechSynthesisVoice | null = null;

  constructor(listener: SnapshotListener) {
    this.listener = listener;
    if (typeof window !== "undefined") {
      const saved = Number.parseInt(
        localStorage.getItem(STORAGE_KEY) || "0",
        10,
      );
      if (saved >= 0 && saved <= RADIO_STATIONS.length) {
        this.off = saved === RADIO_STATIONS.length;
        this.stationIndex = this.off ? 0 : saved;
      }
      document.addEventListener("visibilitychange", this.handleVisibility);
    }
    this.emit();
  }

  getSnapshot(): RadioSnapshot {
    return {
      station: this.off ? null : RADIO_STATIONS[this.stationIndex],
      playing: this.isPlaying(),
      inVehicle: this.inVehicle,
    };
  }

  async activate() {
    if (!this.inVehicle || this.off) return;
    const station = this.getActiveStation();
    if (!station) return;
    if (station.type === "music") {
      await this.ensureAudio();
      if (this.context?.state === "suspended") await this.context.resume();
      this.stopTalkStation();
      this.startScheduler();
      this.applyVolume();
    } else {
      this.stopScheduler();
      this.startTalkStation(station);
    }
    this.emit();
  }

  async cycle() {
    this.stopScheduler();
    this.stopTalkStation();
    if (this.off) {
      this.off = false;
      this.stationIndex = 0;
    } else if (this.stationIndex === RADIO_STATIONS.length - 1) {
      this.off = true;
    } else {
      this.stationIndex += 1;
      this.resetSequence();
    }
    this.persist();
    if (!this.off) await this.activate();
    this.applyVolume();
    this.emit();
  }

  async setInVehicle(inVehicle: boolean) {
    this.inVehicle = inVehicle;
    if (inVehicle) {
      await this.activate();
    } else {
      this.stopScheduler();
      this.stopTalkStation();
      this.applyVolume();
      this.emit();
    }
  }

  setDucked(ducked: boolean) {
    this.ducked = ducked;
    this.applyVolume();
  }

  async dispose() {
    this.stopScheduler();
    this.stopTalkStation();
    document.removeEventListener("visibilitychange", this.handleVisibility);
    if (this.context && this.context.state !== "closed") {
      await this.context.close();
    }
    this.context = null;
    this.master = null;
  }

  private handleVisibility = () => {
    if (document.hidden) {
      this.stopScheduler();
      this.stopTalkStation();
      void this.context?.suspend();
    } else if (this.inVehicle && !this.off) {
      void this.activate();
    }
  };

  private getActiveStation() {
    if (this.off) return null;
    return RADIO_STATIONS[this.stationIndex] || null;
  }

  private getPalette(station: MusicRadioStation): Palette {
    return PALETTE_BY_ID.get(station.paletteId) || FALLBACK_PALETTE;
  }

  private async ensureAudio() {
    if (this.context) return;
    this.context = new AudioContext({ latencyHint: "playback" });
    this.master = this.context.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.context.destination);
  }

  private startScheduler() {
    const station = this.getActiveStation();
    if (
      !this.context ||
      this.scheduler !== null ||
      this.off ||
      !this.inVehicle ||
      !station ||
      station.type !== "music"
    ) {
      return;
    }
    this.nextStepAt = this.context.currentTime + 0.06;
    this.scheduler = window.setInterval(() => this.scheduleAhead(), 100);
    this.scheduleAhead();
  }

  private stopScheduler() {
    if (this.scheduler !== null) {
      window.clearInterval(this.scheduler);
      this.scheduler = null;
    }
  }

  private resetSequence() {
    this.step = 0;
    if (this.context) this.nextStepAt = this.context.currentTime + 0.06;
  }

  private scheduleAhead() {
    const context = this.context;
    const station = this.getActiveStation();
    if (
      !context ||
      !station ||
      station.type !== "music" ||
      this.off ||
      !this.inVehicle ||
      document.hidden
    ) {
      return;
    }
    const palette = this.getPalette(station);
    const stepDuration = 60 / (station.tempo || palette.bpm || 100) / 4;
    const horizon = context.currentTime + 0.45;
    const cycleSteps = Math.max(4, palette.chords.length * 4);

    while (this.nextStepAt < horizon) {
      this.scheduleMusicStep(
        station,
        palette,
        this.step,
        this.nextStepAt,
        stepDuration,
      );
      this.step = (this.step + 1) % cycleSteps;
      this.nextStepAt += stepDuration;
    }
  }

  private scheduleMusicStep(
    station: MusicRadioStation,
    palette: Palette,
    step: number,
    time: number,
    stepDuration: number,
  ) {
    const chordIndex = Math.floor(step / 4) % palette.chords.length;
    const chord = palette.chords[chordIndex].notes;
    const bass = chord[0] - 12;
    const lead = chord[(step + chordIndex) % chord.length] + 12;

    this.playNote(bass, time, stepDuration * 1.65, "sine", 0.05);
    if (step % 2 === 0) {
      this.playNote(
        lead,
        time,
        stepDuration * 0.9,
        chordIndex % 2 === 0 ? "triangle" : "sawtooth",
        0.03,
      );
    }
    if (step % 4 === 0) {
      chord.forEach((note, idx) => {
        this.playNote(
          note + (idx % 2 === 0 ? 0 : 12),
          time + idx * 0.008,
          stepDuration * 3.4,
          "triangle",
          0.017,
        );
      });
      this.playKick(time, stepDuration * 0.9);
    }
    if (station.id === "axis-88" && step % 8 === 4) {
      this.playNote(lead + 7, time, stepDuration * 0.65, "square", 0.022);
    }
  }

  private startTalkStation(station: TalkRadioStation) {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    this.stopTalkStation();
    this.talkQueue.length = 0;
    void this.populateTalkQueue();
    this.talkPoller = window.setInterval(() => {
      void this.populateTalkQueue();
    }, 28_000);
    this.queueNextTalk(station, 220);
  }

  private stopTalkStation() {
    if (this.talkTimer !== null) {
      window.clearTimeout(this.talkTimer);
      this.talkTimer = null;
    }
    if (this.talkPoller !== null) {
      window.clearInterval(this.talkPoller);
      this.talkPoller = null;
    }
    this.talkScheduled = false;
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  private queueNextTalk(station: TalkRadioStation, delayMs: number) {
    if (this.talkScheduled || this.off || !this.inVehicle || document.hidden)
      return;
    this.talkScheduled = true;
    this.talkTimer = window.setTimeout(() => {
      this.talkScheduled = false;
      this.talkTimer = null;
      void this.speakNextTalkLine(station);
    }, delayMs);
  }

  private async speakNextTalkLine(station: TalkRadioStation) {
    if (
      this.off ||
      !this.inVehicle ||
      document.hidden ||
      this.getActiveStation()?.id !== station.id
    ) {
      return;
    }
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (synth.speaking) {
      this.queueNextTalk(station, 700);
      return;
    }
    if (!this.talkQueue.length) {
      await this.populateTalkQueue();
    }
    const line =
      this.talkQueue.shift() ||
      "Live traffic update: city calm, keep rolling and watch the intersections.";
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.pitch = clamp(station.voicePitch ?? 1, 0.5, 1.8);
    utterance.rate = clamp(station.voiceRate ?? 1.02, 0.7, 1.5);
    utterance.volume = this.ducked ? 0.36 : 0.86;
    utterance.voice = this.pickTalkVoice();
    utterance.onend = () => this.queueNextTalk(station, 460);
    utterance.onerror = () => this.queueNextTalk(station, 820);
    synth.speak(utterance);
  }

  private pickTalkVoice() {
    if (this.speechVoice) return this.speechVoice;
    const voices = window.speechSynthesis?.getVoices?.() || [];
    this.speechVoice =
      voices.find(
        (voice) =>
          /en|de/i.test(voice.lang) &&
          /male|guy|david|mark|thomas|daniel|alex/i.test(voice.name),
      ) ||
      voices.find((voice) => /en|de/i.test(voice.lang)) ||
      voices[0] ||
      null;
    return this.speechVoice;
  }

  private async populateTalkQueue() {
    if (this.talkFetching || this.talkQueue.length > 10) return;
    this.talkFetching = true;
    try {
      const [feedRes, trendingRes] = await Promise.allSettled([
        fetch("/api/social/feed?count=24"),
        fetch("/api/social/trending?limit=8"),
      ]);
      const lines: string[] = [];

      if (feedRes.status === "fulfilled" && feedRes.value.ok) {
        const data = (await feedRes.value.json()) as { events?: FeedEvent[] };
        for (const event of data.events || []) {
          if (event.type === "response") {
            lines.push(
              `${event.from} responded to ${event.to}. ${event.preview || "Community chatter is heating up."}`,
            );
          } else if (event.type === "page_created") {
            lines.push(`${event.from} opened a new page for ${event.to}.`);
          } else if (event.type === "follow") {
            lines.push(`${event.from} just followed ${event.to}.`);
          }
        }
      }

      if (trendingRes.status === "fulfilled" && trendingRes.value.ok) {
        const data = (await trendingRes.value.json()) as {
          pages?: Array<{ from: string; to: string; score: number }>;
          profiles?: Array<{ username: string; score: number }>;
        };
        for (const page of data.pages || []) {
          lines.push(
            `Trending now: ${page.from} to ${page.to}, score ${page.score.toFixed(1)}.`,
          );
        }
        for (const profile of data.profiles || []) {
          lines.push(
            `${profile.username} is trending with score ${profile.score.toFixed(1)}.`,
          );
        }
      }

      const deduped = Array.from(
        new Set(
          lines
            .map((line) => line.replace(/\s+/g, " ").trim())
            .filter(Boolean)
            .map((line) => line.slice(0, 170)),
        ),
      );
      if (!deduped.length) {
        deduped.push(
          "No major headlines yet. Stay tuned for more city activity updates.",
          "Road report: traffic is moderate and business districts are active.",
          "Community bulletin: keep your momentum and watch your corners.",
        );
      }
      this.talkQueue.push(...deduped.slice(0, 16));
    } catch (error) {
      console.error("Talk radio stream fetch failed", error);
    } finally {
      this.talkFetching = false;
    }
  }

  private playNote(
    note: number,
    time: number,
    duration: number,
    wave: OscillatorType,
    volume: number,
  ) {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(midiFrequency(note), time);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.03);
  }

  private playKick(time: number, duration: number) {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(92, time);
    oscillator.frequency.exponentialRampToValueAtTime(44, time + duration);
    envelope.gain.setValueAtTime(0.08, time);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.03);
  }

  private applyVolume() {
    if (!this.context || !this.master) return;
    const station = this.getActiveStation();
    const musicActive =
      station?.type === "music" &&
      this.inVehicle &&
      !this.off &&
      !document.hidden;
    const target = musicActive ? (this.ducked ? 0.24 : 0.74) : 0.0001;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setTargetAtTime(target, this.context.currentTime, 0.08);
  }

  private isPlaying() {
    const station = this.getActiveStation();
    if (!station || this.off || !this.inVehicle) return false;
    if (station.type === "music") {
      return Boolean(
        this.context &&
        this.context.state === "running" &&
        this.scheduler !== null &&
        !document.hidden,
      );
    }
    return Boolean(this.talkTimer !== null || window.speechSynthesis?.speaking);
  }

  private persist() {
    localStorage.setItem(
      STORAGE_KEY,
      String(this.off ? RADIO_STATIONS.length : this.stationIndex),
    );
  }

  private emit() {
    this.listener(this.getSnapshot());
  }
}
