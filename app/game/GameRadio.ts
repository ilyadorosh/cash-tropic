import {
  PAL,
  type Chord,
  type Palette,
} from "../components/love-universe/palettes";

type StationType = "music" | "talk";
type TalkSource = "messages" | "activity" | "courses" | "snippets";

interface BaseStation {
  id: string;
  name: string;
  frequency: string;
  type: StationType;
}

export interface MusicRadioStation extends BaseStation {
  type: "music";
  paletteId: string;
}

export interface TalkRadioStation extends BaseStation {
  type: "talk";
  source: TalkSource;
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

type ConversationPreview = {
  fromUsername?: string;
  toUsername?: string;
  latestResponse?: string;
};

const STORAGE_KEY = "cash-tropic:radio-station";
const PALETTE_BY_ID = new Map(PAL.map((palette) => [palette.id, palette]));
const FALLBACK_PALETTE = PAL[0];

const TALK_STATIONS: TalkRadioStation[] = [
  {
    id: "talk-messages",
    name: "HER MESSAGES",
    frequency: "104.5",
    type: "talk",
    source: "messages",
    voicePitch: 1.12,
    voiceRate: 0.96,
  },
  {
    id: "talk-activity",
    name: "CITYWIRE",
    frequency: "107.2",
    type: "talk",
    source: "activity",
    voicePitch: 0.92,
    voiceRate: 1.05,
  },
  {
    id: "talk-courses",
    name: "OPEN CAMPUS",
    frequency: "109.8",
    type: "talk",
    source: "courses",
    voicePitch: 1,
    voiceRate: 0.92,
  },
  {
    id: "talk-snippets",
    name: "CLIPBOARD AM",
    frequency: "112.4",
    type: "talk",
    source: "snippets",
    voicePitch: 0.84,
    voiceRate: 1,
  },
];

export const RADIO_STATIONS: RadioStation[] = [
  ...PAL.map((palette, index) => ({
    id: `organ-${palette.id}`,
    name: palette.label.toUpperCase(),
    frequency: (88 + index * 0.6).toFixed(1),
    type: "music" as const,
    paletteId: palette.id,
  })),
  ...TALK_STATIONS,
];

function midiFrequency(note: number) {
  return 440 * 2 ** ((note - 69) / 12);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function cleanLine(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 180);
}

export class GameRadio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private scheduler: number | null = null;
  private nextChordAt = 0;
  private chordStep = 0;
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
  private ownsSpeech = false;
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
    if (!this.inVehicle || this.off || this.ducked) return;
    const station = this.getActiveStation();
    if (!station) return;
    if (station.type === "music") {
      await this.ensureAudio();
      if (this.context?.state === "suspended") await this.context.resume();
      this.stopTalk(false);
      this.startScheduler();
      this.applyVolume();
    } else {
      this.stopScheduler();
      this.startTalk(station);
    }
    this.emit();
  }

  async cycle() {
    this.stopScheduler();
    this.stopTalk(true);
    if (this.off) {
      this.off = false;
      this.stationIndex = 0;
    } else if (this.stationIndex === RADIO_STATIONS.length - 1) {
      this.off = true;
    } else {
      this.stationIndex += 1;
    }
    this.chordStep = 0;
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
      this.stopTalk(true);
      this.applyVolume();
      this.emit();
    }
  }

  setDucked(ducked: boolean) {
    if (this.ducked === ducked) {
      this.applyVolume();
      return;
    }
    this.ducked = ducked;
    this.applyVolume();
    const station = this.getActiveStation();
    if (ducked) {
      this.stopScheduler();
      if (station?.type === "talk") this.pauseTalk();
      return;
    }
    if (this.inVehicle && !this.off && !document.hidden) {
      void this.activate();
    }
  }

  async dispose() {
    this.stopScheduler();
    this.stopTalk(this.ownsSpeech);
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
      this.stopTalk(this.ownsSpeech);
      void this.context?.suspend();
    } else if (this.inVehicle && !this.off && !this.ducked) {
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
      this.ducked ||
      !station ||
      station.type !== "music"
    ) {
      return;
    }
    this.nextChordAt = this.context.currentTime + 0.05;
    this.scheduler = window.setInterval(() => this.scheduleAhead(), 120);
    this.scheduleAhead();
  }

  private stopScheduler() {
    if (this.scheduler !== null) {
      window.clearInterval(this.scheduler);
      this.scheduler = null;
    }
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
      this.ducked ||
      document.hidden
    ) {
      return;
    }
    const palette = this.getPalette(station);
    const bar = (60 / (palette.bpm || 100)) * 4;
    const horizon = context.currentTime + 0.35;
    while (this.nextChordAt < horizon) {
      this.playOrganChord(
        palette.chords[this.chordStep % palette.chords.length],
        this.nextChordAt,
      );
      this.chordStep = (this.chordStep + 1) % palette.chords.length;
      this.nextChordAt += bar;
    }
  }

  private playOrganChord(chord: Chord, time: number) {
    if (!this.context || !this.master) return;
    const level = 0.11 / Math.max(1, chord.notes.length);
    chord.notes.forEach((note, index) => {
      const start = time + index * 0.014;
      const oscillator = this.context!.createOscillator();
      const filter = this.context!.createBiquadFilter();
      const gain = this.context!.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(midiFrequency(note), start);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2200, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(level, start + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.8);
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(this.master!);
      oscillator.start(start);
      oscillator.stop(start + 2.9);
    });
  }

  private startTalk(station: TalkRadioStation) {
    if (typeof window === "undefined" || !window.speechSynthesis || this.ducked)
      return;
    this.stopTalk(true);
    this.talkQueue = [];
    void this.populateTalkQueue(station);
    this.talkPoller = window.setInterval(() => {
      void this.populateTalkQueue(station);
    }, 30_000);
    this.queueNextTalk(station, 240);
  }

  private pauseTalk() {
    if (this.talkTimer !== null) {
      window.clearTimeout(this.talkTimer);
      this.talkTimer = null;
    }
    this.talkScheduled = false;
    if (this.ownsSpeech && window.speechSynthesis) {
      this.ownsSpeech = false;
      window.speechSynthesis.cancel();
    }
  }

  private stopTalk(cancelSpeech: boolean) {
    this.pauseTalk();
    if (this.talkPoller !== null) {
      window.clearInterval(this.talkPoller);
      this.talkPoller = null;
    }
    this.talkQueue = [];
    if (cancelSpeech && this.ownsSpeech && window.speechSynthesis) {
      this.ownsSpeech = false;
      window.speechSynthesis.cancel();
    }
  }

  private queueNextTalk(station: TalkRadioStation, delayMs: number) {
    if (
      this.talkScheduled ||
      this.off ||
      this.ducked ||
      !this.inVehicle ||
      document.hidden ||
      this.getActiveStation()?.id !== station.id
    ) {
      return;
    }
    this.talkScheduled = true;
    this.talkTimer = window.setTimeout(() => {
      this.talkScheduled = false;
      this.talkTimer = null;
      void this.speakNext(station);
    }, delayMs);
  }

  private async speakNext(station: TalkRadioStation) {
    if (
      this.off ||
      this.ducked ||
      !this.inVehicle ||
      document.hidden ||
      this.getActiveStation()?.id !== station.id
    ) {
      return;
    }
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (synth.speaking && !this.ownsSpeech) {
      this.queueNextTalk(station, 700);
      return;
    }
    if (!this.talkQueue.length) await this.populateTalkQueue(station);
    const line = this.talkQueue.shift() || this.fallbackLine(station);
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.pitch = clamp(station.voicePitch ?? 1, 0.5, 1.8);
    utterance.rate = clamp(station.voiceRate ?? 1, 0.7, 1.4);
    utterance.volume = 0.9;
    utterance.voice = this.pickVoice();
    this.ownsSpeech = true;
    utterance.onend = () => {
      this.ownsSpeech = false;
      this.queueNextTalk(station, 520);
    };
    utterance.onerror = () => {
      this.ownsSpeech = false;
      this.queueNextTalk(station, 900);
    };
    synth.speak(utterance);
  }

  private pickVoice() {
    if (this.speechVoice) return this.speechVoice;
    const voices = window.speechSynthesis?.getVoices?.() || [];
    this.speechVoice =
      voices.find((voice) => /en|de/i.test(voice.lang)) || voices[0] || null;
    return this.speechVoice;
  }

  private fallbackLine(station: TalkRadioStation) {
    if (station.source === "messages")
      return "No new messages on this stream. Stay tuned.";
    if (station.source === "courses")
      return "Campus is quiet. New lessons will be read as they arrive.";
    if (station.source === "snippets")
      return "Clipboard is empty. Pin a note and we will read it.";
    return "No live city traffic yet. We will keep watching the streams.";
  }

  private async populateTalkQueue(station: TalkRadioStation) {
    if (this.talkFetching || this.talkQueue.length > 8) return;
    this.talkFetching = true;
    try {
      const lines = await this.fetchTalkLines(station.source);
      const fresh = lines.filter((line) => !this.talkQueue.includes(line));
      this.talkQueue.push(...fresh.slice(0, 12));
    } catch (error) {
      console.error("Talk radio stream fetch failed", error);
    } finally {
      this.talkFetching = false;
    }
  }

  private async fetchTalkLines(source: TalkSource): Promise<string[]> {
    if (source === "messages") {
      const res = await fetch("/api/get-all-responses");
      if (!res.ok) return [];
      const data = (await res.json()) as {
        conversations?: ConversationPreview[];
      };
      return (data.conversations || [])
        .map((item) =>
          cleanLine(
            `${item.fromUsername || "Someone"} to ${item.toUsername || "you"}: ${item.latestResponse || ""}`,
          ),
        )
        .filter((line) => line.length > 8);
    }
    if (source === "courses") {
      const res = await fetch("/api/courses");
      if (!res.ok) return [];
      const courses = (await res.json()) as Array<{
        title?: string;
        description?: string;
      }>;
      return (Array.isArray(courses) ? courses : [])
        .map((course) =>
          cleanLine(`${course.title || "Course"}. ${course.description || ""}`),
        )
        .filter((line) => line.length > 8);
    }
    if (source === "snippets") {
      const res = await fetch("/api/snippets");
      if (!res.ok) return [];
      const snippets = (await res.json()) as Array<{
        title?: string;
        content?: string;
      }>;
      return (Array.isArray(snippets) ? snippets : [])
        .map((snippet) =>
          cleanLine(
            `${snippet.title ? `${snippet.title}. ` : ""}${snippet.content || ""}`,
          ),
        )
        .filter((line) => line.length > 8);
    }
    const [feedRes, trendingRes] = await Promise.allSettled([
      fetch("/api/social/feed?count=20"),
      fetch("/api/social/trending?limit=6"),
    ]);
    const lines: string[] = [];
    if (feedRes.status === "fulfilled" && feedRes.value.ok) {
      const data = (await feedRes.value.json()) as { events?: FeedEvent[] };
      for (const event of data.events || []) {
        if (event.type === "response") {
          lines.push(
            cleanLine(
              `${event.from} answered ${event.to}. ${event.preview || ""}`,
            ),
          );
        } else if (event.type === "page_created") {
          lines.push(cleanLine(`${event.from} opened a page for ${event.to}.`));
        } else {
          lines.push(cleanLine(`${event.from} followed ${event.to}.`));
        }
      }
    }
    if (trendingRes.status === "fulfilled" && trendingRes.value.ok) {
      const data = (await trendingRes.value.json()) as {
        profiles?: Array<{ username: string; score: number }>;
      };
      for (const profile of data.profiles || []) {
        lines.push(cleanLine(`${profile.username} is trending.`));
      }
    }
    return lines.filter((line) => line.length > 8);
  }

  private applyVolume() {
    if (!this.context || !this.master) return;
    const station = this.getActiveStation();
    const audible =
      station?.type === "music" &&
      this.inVehicle &&
      !this.off &&
      !this.ducked &&
      !document.hidden;
    const target = audible ? 0.7 : 0.0001;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setTargetAtTime(target, this.context.currentTime, 0.08);
  }

  private isPlaying() {
    const station = this.getActiveStation();
    if (!station || this.off || !this.inVehicle || this.ducked) return false;
    if (station.type === "music") {
      return Boolean(
        this.context &&
        this.context.state === "running" &&
        this.scheduler !== null,
      );
    }
    return Boolean(this.talkTimer !== null || this.ownsSpeech);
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
