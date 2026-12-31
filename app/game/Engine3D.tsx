"use client";

import { FOUND, TRAVEL } from "../cave/found";
import { AIRPORT, AIRPORT_ROADS, ARRIVALS, createAirport } from "./airport";
import { drive, glance, type Motion } from "./drive";
import { easePixels } from "./ease";
import { NO_STATS, type OwnStats, playerId, stepAlong, turnTo } from "./player";
import React, { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { initWorld, MAP_LAYOUT } from "./World";
import { GameStats, Dialogue, DialogueOption } from "./types";
import {
  PLAYER_SPAWN,
  CURATED_SPAWN,
  ROADS,
  LOCATIONS,
  ZONES,
  NO_BUILD_ZONES,
  isInNoBuildZone,
} from "./NuernbergMap";

import {
  CHARACTERS,
  THIEF_MISSION_DIALOGUE,
  MARIA_DIALOGUE,
  POLICE_DIALOGUE,
  EDUCATIONAL_NPCS,
} from "./Characters";
import { AIAgentSystem } from "./AIAgentSystem";
import {
  createPlayer as createNcaPlayer,
  fetchWeights as fetchNcaWeights,
  type Player as NcaPlayer,
} from "@/app/nca/player/engine";
import { PoliceSystem } from "./PoliceSystem";
import { MissionSystem } from "./MissionSystem";
import { ProceduralCity, Building } from "./ProceduralCity";
// Add imports at top:
import {
  NUERNBERG_STREETS,
  generateCityBlocks,
  CityBlock,
  BuildingPlot,
} from "./CityLayout";
import { CityDatabase } from "./CityDatabase";
import { TrafficSystem, VEHICLE_STATS } from "./TrafficSystem";
import { disposeKenneyCar, mountKenneyCar } from "./KenneyCarKit";
import { GameRadio, RADIO_STATIONS, type RadioSnapshot } from "./GameRadio";
// Add import
import { InteriorSystem } from "./InteriorSystem";
// Add to Engine.tsx imports:
import { GameManager } from "./GameManager";
import { getAllLessons, getNextLesson, Lesson } from "./LearningJourney";
// Add these imports
import MobileControls from "./MobileControls";
import MissionOverview from "./MissionOverviewClean";
import { PrayerModal } from "./PrayerModal";
import CityMind from "./mind/CityMind";
import { keepPicture } from "../looks/card";
import { ask, type CityLink } from "./mind/ask";
import { Garden } from "./mind/garden";
import {
  apply as applyChange,
  type Change,
  type CityWeather,
  NATURAL,
} from "./mind/levers";
import styles from "./city.module.scss";
import { NeuralCity } from "./NeuralCity";
import { ServiceProvider } from "@/app/constant";
import { ModelType, useAppConfig } from "@/app/store/config";
import { useChatStore } from "@/app/store/chat";
// real cities from OpenStreetMap + the physics exhibits that live in them
import {
  DISTRICTS,
  loadDistrict,
  buildConnectors,
  connectorRoads,
  createEntangledPortals,
  createDoubleSlit,
  type PortalPair,
  type DoubleSlit,
  type BuiltDistrict,
} from "./RealDistricts";
import { parseWorldPacket, WORLD_PACKET_KEY } from "./cityWorld";
import { NeonGridWorld } from "./NeonGridWorld";
import {
  createInitialNeonGridHudSnapshot,
  NEON_GRID_TARGET_LABELS,
  type NeonGridHudSnapshot,
} from "./neonGridModel";
import {
  getMapWorld,
  getWorldSettings,
  OSM_STORAGE_KEY,
  readOsmPreference,
} from "./worldSettings";
import {
  CURATED_PARKED_SPOTS,
  OSM_PARKED_SPOTS,
  PLAYER_CAR_OFFSET,
} from "./spawnLayout";
// the city remembers: per-NPC episodic memory across sessions
import {
  loadNpcMemory,
  recordMeeting,
  recordTopic,
  greetingFor,
  stageBadge,
} from "./NpcMemory";

// scratch vector for the traffic spawn view-cone check (no per-frame alloc)
const _trafficViewDir = new THREE.Vector3();

type ModelWeather = CityWeather;

type GameModelSnapshot = {
  model: string;
  providerName: string;
  temperature: number;
  weather: ModelWeather;
};

type ConversationTurn = {
  role: "player" | "npc";
  text: string;
};

type ActiveConversation = {
  name: string;
  systemPrompt: string;
  turns: ConversationTurn[];
};

type ModelZoneDefinition = {
  id: string;
  label: string;
  model: ModelType;
  providerName: ServiceProvider;
  temperature: number;
  position: [number, number, number];
  color: number;
  subtitle: string;
};

type HudNotificationType =
  | "location"
  | "business"
  | "zone"
  | "money"
  | "mission"
  | "hint";

type HudNotification = {
  id: string;
  type: HudNotificationType;
  title: string;
  subtitle?: string;
  opacity: number;
};

const MODEL_ZONES: ModelZoneDefinition[] = [
  {
    id: "scout",
    label: "GPT-OSS 20B",
    model: "openai/gpt-oss-20b" as ModelType,
    providerName: ServiceProvider.Groq,
    temperature: 0.2,
    position: [-18, 0, 185],
    color: 0x46e0ff,
    subtitle: "low temp, direct answers",
  },
  {
    id: "compound",
    label: "Compound",
    model: "groq/compound" as ModelType,
    providerName: ServiceProvider.Groq,
    temperature: 0.55,
    position: [-18, 0, 160],
    color: 0xffcc33,
    subtitle: "mixed tool routing",
  },
  {
    id: "versatile",
    label: "GPT-OSS 120B",
    model: "openai/gpt-oss-120b" as ModelType,
    providerName: ServiceProvider.Groq,
    temperature: 0.9,
    position: [-18, 0, 135],
    color: 0xff6aa3,
    subtitle: "hotter exploration",
  },
];

function compactModelName(model: string) {
  return model
    .replace(/^meta-llama\//, "")
    .replace(/^openai\//, "")
    .replace(/-instruct$/i, "")
    .replace(/-17b-16e/i, "")
    .replace(/llama-3\.3-/i, "llama ")
    .slice(0, 34);
}

function weatherForModel(model: string, temperature = 0.2): ModelWeather {
  const normalized = model.toLowerCase();
  if (normalized.includes("compound")) return "fog";
  if (temperature >= 0.75) return "rain";
  if (temperature >= 0.4) return "fog";
  return "clear";
}

function weatherIcon(weather: ModelWeather, dayPhase: number) {
  if (weather === "rain") return "rain";
  if (weather === "fog" || weather === "snow") return weather;
  return dayPhase < 0.23 || dayPhase > 0.77 ? "night" : "clear";
}

function readActiveGameModelConfig() {
  const appModelConfig = useAppConfig.getState().modelConfig;
  try {
    return (
      useChatStore.getState().currentSession()?.mask?.modelConfig ??
      appModelConfig
    );
  } catch {
    return appModelConfig;
  }
}

function makeGameModelSnapshot(): GameModelSnapshot {
  const config = readActiveGameModelConfig();
  const temperature =
    typeof config.temperature === "number" ? config.temperature : 0.2;
  return {
    model: config.model,
    providerName: String(config.providerName || ServiceProvider.Groq),
    temperature,
    weather: weatherForModel(config.model, temperature),
  };
}

function sameModelSnapshot(a: GameModelSnapshot, b: GameModelSnapshot) {
  return (
    a.model === b.model &&
    a.providerName === b.providerName &&
    Math.abs(a.temperature - b.temperature) < 0.001 &&
    a.weather === b.weather
  );
}

// === AUDIO UTILITIES ===
const speak = (text: string, pitch = 1, rate = 1) => {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.pitch = pitch;
  u.rate = rate;
  u.lang = "de-DE"; // German!

  // Try to get a German voice
  const voices = window.speechSynthesis.getVoices();
  const germanVoice = voices.find((v) => v.lang.startsWith("de"));
  if (germanVoice) {
    u.voice = germanVoice;
  }

  window.speechSynthesis.speak(u);
};

const audioCtx =
  typeof window !== "undefined"
    ? new (window.AudioContext || (window as any).webkitAudioContext)()
    : null;
let sirenOsc: OscillatorNode | null = null;
let sirenGain: GainNode | null = null;

const toggleSiren = (active: boolean) => {
  if (!audioCtx) return;
  if (active && !sirenOsc) {
    sirenOsc = audioCtx.createOscillator();
    sirenGain = audioCtx.createGain();
    sirenOsc.type = "sawtooth";
    sirenOsc.frequency.value = 600;
    sirenOsc.connect(sirenGain);
    sirenGain.connect(audioCtx.destination);
    sirenGain.gain.value = 0.1;
    sirenOsc.start();
  } else if (!active && sirenOsc) {
    sirenOsc.stop();
    sirenOsc.disconnect();
    sirenOsc = null;
  }
};

// === LLM INTEGRATION ===
// Connect to your cash-tropic backend or use local fallback
const LLM_ENDPOINT =
  process.env.NEXT_PUBLIC_LLM_ENDPOINT || "/api/characterThink";

async function callLLM(
  character: string,
  context: string,
  systemPrompt: string,
): Promise<string> {
  try {
    const res = await fetch(LLM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ character, context, systemPrompt }),
    });
    if (!res.ok) throw new Error(`characterThink returned ${res.status}`);
    const data = await res.json();
    return data.response || data.text || "... ";
  } catch (e) {
    console.error("LLM call failed:", e);
    // Fallback to character's default lines
    const char =
      CHARACTERS[character] ||
      Object.values(CHARACTERS).find((entry) => entry.name === character);
    if (char?.defaultLines) {
      return char.defaultLines[
        Math.floor(Math.random() * char.defaultLines.length)
      ];
    }
    return "...";
  }
}

const UPWARDS = new THREE.Vector3(0, 1, 0);

export default function GTAEngine3D() {
  const [osmEnabled, setOsmEnabled] = useState(false);
  const [showFullRegion, setShowFullRegion] = useState(false);
  const worldSpawn = osmEnabled ? PLAYER_SPAWN : CURATED_SPAWN;
  const mapWorld = getMapWorld(osmEnabled, showFullRegion, worldSpawn.position);
  const mountRef = useRef<HTMLDivElement>(null);
  // the living terrain: a neural cellular automaton rising out of the city
  const ncaLifeRef = useRef<NcaPlayer | null>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const cityRef = useRef<ProceduralCity | null>(null);
  const neonGridRef = useRef<NeonGridWorld | null>(null);
  const [neonGridHud, setNeonGridHud] = useState<NeonGridHudSnapshot>(() =>
    createInitialNeonGridHudSnapshot(),
  );

  useEffect(() => {
    let storedValue: string | null = null;
    try {
      storedValue = window.localStorage.getItem(OSM_STORAGE_KEY);
    } catch {}
    setOsmEnabled(readOsmPreference(window.location.search, storedValue));
  }, []);

  const toggleOsm = () => {
    const next = !osmEnabled;
    setOsmEnabled(next);
    setNeonGridHud(createInitialNeonGridHudSnapshot());
    try {
      window.localStorage.setItem(OSM_STORAGE_KEY, next ? "1" : "0");
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.set("osm", next ? "1" : "0");
    window.history.replaceState(null, "", url);
  };

  const [stats, setStats] = useState<GameStats>({
    speed: "0",
    health: 100,
    mission: 0,
    money: 500,
    wanted: 0,
    isCutscene: false,
    respect: 0,
    relationship: 50,
    gamma: 1,
  });
  const [own, setOwn] = useState<OwnStats>(NO_STATS);
  const [saved, setSaved] = useState(false);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [activeConversation, setActiveConversation] =
    useState<ActiveConversation | null>(null);
  const [conversationInput, setConversationInput] = useState("");
  const [conversationSending, setConversationSending] = useState(false);
  const [radioHud, setRadioHud] = useState<RadioSnapshot>({
    station: RADIO_STATIONS[0],
    playing: false,
    inVehicle: true,
  });
  const [onFoot, setOnFoot] = useState(false);
  const [showSurrenderPrompt, setShowSurrenderPrompt] = useState(false);
  const [modelHud, setModelHud] = useState<GameModelSnapshot>(() =>
    makeGameModelSnapshot(),
  );

  // Add refs:
  const cityDbRef = useRef<CityDatabase | null>(null);
  const trafficRef = useRef<TrafficSystem | null>(null);
  const radioRef = useRef<GameRadio | null>(null);
  const cityBlocksRef = useRef<CityBlock[]>([]);
  const moneyRef = useRef(500);

  // === REGION MAP (M / ESC / minimap click) ===
  const [showMap, setShowMap] = useState(false);
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);
  // live player state for the map, written by the animate loop
  const playerMarkerRef = useRef({ x: 0, z: 200, heading: 0 });
  // loaded districts + portal anchors, written by the async district loader
  const regionDataRef = useRef<{
    districts: BuiltDistrict[];
    portals: {
      a: { x: number; z: number };
      b: { x: number; z: number };
    } | null;
    // your characters (from /api/game/npcs) — known = you've met before
    people: Array<{ name: string; x: number; z: number; known: boolean }>;
  }>({ districts: [], portals: null, people: [] });
  // set-waypoint function installed by the engine effect (moves the beacon)
  const setWaypointFnRef = useRef<((x: number, z: number) => void) | null>(
    null,
  );
  const waypointRef = useRef<{ x: number; z: number } | null>(null);
  // current map projection (world→screen), for the click→waypoint inverse
  const mapProjRef = useRef({ s: 1, ox: 0, oz: 0 });

  // draw the region map while it's open (repaints for the moving player dot)
  useEffect(() => {
    if (!showMap) return;
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const s = Math.min(
        cw / (mapWorld.maxX - mapWorld.minX),
        ch / (mapWorld.maxZ - mapWorld.minZ),
      );
      const ox = (cw - (mapWorld.maxX - mapWorld.minX) * s) / 2;
      const oz = (ch - (mapWorld.maxZ - mapWorld.minZ) * s) / 2;
      mapProjRef.current = { s, ox, oz };
      const X = (wx: number) => ox + (wx - mapWorld.minX) * s;
      const Z = (wz: number) => oz + (wz - mapWorld.minZ) * s;
      const localOsm = osmEnabled && !showFullRegion;
      const inMap = (x: number, z: number) =>
        x >= mapWorld.minX &&
        x <= mapWorld.maxX &&
        z >= mapWorld.minZ &&
        z <= mapWorld.maxZ;

      // grass night
      ctx.fillStyle = "#0b1409";
      ctx.fillRect(0, 0, cw, ch);

      // autobahn connectors (drawn first, under everything)
      ctx.strokeStyle = "#6a6a6a";
      ctx.lineWidth = 3;
      if (osmEnabled && showFullRegion) {
        for (const road of connectorRoads()) {
          ctx.beginPath();
          road.pts.forEach(([x, z], i) =>
            i === 0 ? ctx.moveTo(X(x), Z(z)) : ctx.lineTo(X(x), Z(z)),
          );
          ctx.stroke();
          const mid = road.pts[Math.floor(road.pts.length / 2)];
          ctx.fillStyle = "#8fb7d6";
          ctx.font = "10px monospace";
          ctx.textAlign = "center";
          ctx.fillText(road.name, X(mid[0]), Z(mid[1]) - 4);
        }
      }

      // core city streets
      if (!localOsm) {
        ctx.strokeStyle = "rgba(220,220,220,0.75)";
        ctx.lineWidth = 1;
        for (const st of [...NUERNBERG_STREETS, ...AIRPORT_ROADS]) {
          ctx.beginPath();
          ctx.moveTo(X(st.start.x), Z(st.start.z));
          ctx.lineTo(X(st.end.x), Z(st.end.z));
          ctx.stroke();
        }
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("NÜRNBERG — deine Stadt", X(0), Z(320));
        ctx.fillText("✈️ Airport", X(AIRPORT.x), Z(AIRPORT.z) - 6);
      }

      // real OSM districts
      for (const d of regionDataRef.current.districts) {
        if (localOsm && !inMap(d.def.offset.x, d.def.offset.z)) continue;
        const hex = "#" + d.def.accent.toString(16).padStart(6, "0");
        for (const st of d.json.streets) {
          ctx.strokeStyle = localOsm
            ? st.t === "main"
              ? "#d7e3ea"
              : st.t === "side"
                ? "#9fb3c8"
                : "#64748b"
            : "rgba(200,210,220,0.6)";
          ctx.lineWidth = localOsm
            ? st.t === "main"
              ? 2.4
              : st.t === "side"
                ? 1.5
                : 0.9
            : 0.8;
          ctx.beginPath();
          st.pts.forEach(([x, z], i) => {
            const wx = d.def.offset.x + x;
            const wz = d.def.offset.z + z;
            i === 0 ? ctx.moveTo(X(wx), Z(wz)) : ctx.lineTo(X(wx), Z(wz));
          });
          ctx.stroke();
        }
        // landmarks as gold dots, with fewer labels in the local view
        d.landmarks
          .filter((landmark) => !localOsm || inMap(landmark.x, landmark.z))
          .slice(0, localOsm ? 6 : 12)
          .forEach((l, i) => {
            ctx.beginPath();
            ctx.arc(X(l.x), Z(l.z), 2, 0, Math.PI * 2);
            ctx.fillStyle = "#ffd54a";
            ctx.fill();
            if (i < (localOsm ? 1 : 2)) {
              ctx.fillStyle = "rgba(255,213,74,0.9)";
              ctx.font = "9px system-ui, sans-serif";
              ctx.fillText(
                l.name.length > 34 ? l.name.slice(0, 33) + "…" : l.name,
                X(l.x),
                Z(l.z) - 5,
              );
            }
          });
        if (!localOsm) {
          ctx.fillStyle = hex;
          ctx.font = "700 13px system-ui, sans-serif";
          ctx.fillText(
            d.def.name.toUpperCase(),
            X(d.def.offset.x),
            Z(d.def.offset.z - d.json.sizeMeters / 2 - 40),
          );
        }
      }

      // entangled portals: violet pair joined by a dashed thread
      const portals = regionDataRef.current.portals;
      if (portals && showFullRegion) {
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = "#b46bff";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(X(portals.a.x), Z(portals.a.z));
        ctx.lineTo(X(portals.b.x), Z(portals.b.z));
        ctx.stroke();
        ctx.setLineDash([]);
        for (const p of [portals.a, portals.b]) {
          ctx.beginPath();
          ctx.arc(X(p.x), Z(p.z), 4, 0, Math.PI * 2);
          ctx.strokeStyle = "#b46bff";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // your people — gold with names once you've met, cyan dots before.
      // the map literally shows who in the city remembers you
      for (const p of regionDataRef.current.people) {
        if (localOsm && !inMap(p.x, p.z)) continue;
        ctx.beginPath();
        ctx.arc(X(p.x), Z(p.z), p.known ? 3 : 2, 0, Math.PI * 2);
        ctx.fillStyle = p.known ? "#ffd54a" : "#7fd4e8";
        ctx.fill();
        if (p.known) {
          ctx.font = "9px system-ui, sans-serif";
          ctx.fillStyle = "rgba(255,213,74,0.95)";
          ctx.textAlign = "center";
          ctx.fillText(p.name, X(p.x), Z(p.z) - 5);
        }
      }

      // spawn — home
      ctx.beginPath();
      ctx.arc(
        X(worldSpawn.position.x),
        Z(worldSpawn.position.z),
        4,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = "#39d353";
      ctx.fill();
      ctx.fillStyle = "#39d353";
      ctx.font = "10px system-ui, sans-serif";
      ctx.fillText(
        "HOME",
        X(worldSpawn.position.x),
        Z(worldSpawn.position.z) + 14,
      );

      // waypoint
      const wp = waypointRef.current;
      if (wp) {
        ctx.strokeStyle = "#ffd54a";
        ctx.lineWidth = 2;
        const wx = X(wp.x);
        const wz = Z(wp.z);
        ctx.beginPath();
        ctx.moveTo(wx - 5, wz - 5);
        ctx.lineTo(wx + 5, wz + 5);
        ctx.moveTo(wx + 5, wz - 5);
        ctx.lineTo(wx - 5, wz + 5);
        ctx.stroke();
      }

      // player — red arrow with heading (forward = (sin h, cos h) in x/z)
      const pm = playerMarkerRef.current;
      ctx.save();
      ctx.translate(X(pm.x), Z(pm.z));
      ctx.rotate(Math.atan2(Math.cos(pm.heading), Math.sin(pm.heading)));
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-5, -4.5);
      ctx.lineTo(-5, 4.5);
      ctx.closePath();
      ctx.fillStyle = "#ff5252";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    };

    draw();
    const iv = setInterval(draw, 300);
    return () => clearInterval(iv);
  }, [showMap, worldSpawn, mapWorld, osmEnabled, showFullRegion]);

  const onMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { s, ox, oz } = mapProjRef.current;
    const wx = mapWorld.minX + (e.clientX - rect.left - ox) / s;
    const wz = mapWorld.minZ + (e.clientY - rect.top - oz) / s;
    setWaypointFnRef.current?.(wx, wz);
  };

  const closeDialogue = () => {
    activeConversationRef.current = null;
    dialogueOpenRef.current = null;
    setActiveConversation(null);
    setDialogue(null);
  };

  // What the language model may see and move (see ./mind).
  const cityLinkRef = useRef<CityLink | null>(null);
  const letGoOfKeys = useCallback(() => {
    for (const key of Object.keys(keysRef.current))
      keysRef.current[key] = false;
  }, []);

  // Add ref
  const interiorRef = useRef<InteriorSystem | null>(null);

  const [notifications, setNotifications] = useState<HudNotification[]>([]);
  const notificationQueueRef = useRef<
    Array<{
      id: string;
      type: HudNotificationType;
      title: string;
      subtitle?: string;
      duration: number;
    }>
  >([]);
  const notificationFadeTimerRef = useRef<number | null>(null);
  const notificationRemoveTimerRef = useRef<number | null>(null);
  const notificationPlayingRef = useRef(false);

  // Systems refs (persist across renders)
  const aiSystemRef = useRef<AIAgentSystem | null>(null);
  const policeSystemRef = useRef<PoliceSystem | null>(null);
  const missionSystemRef = useRef<MissionSystem | null>(null);

  // Add ref:
  const gameManagerRef = useRef<GameManager | null>(null);
  // Add state for mobile and mission overview
  const [isMobile, setIsMobile] = useState(false);
  const [showMissions, setShowMissions] = useState(false);
  const [radioBanner, setRadioBanner] = useState<{
    title: string;
    subtitle: string;
    visible: boolean;
  }>({ title: "", subtitle: "", visible: false });
  const radioBannerTimerRef = useRef<number | null>(null);
  const lastRadioStationRef = useRef<string>("");

  // === ADD THESE REFS AT THE TOP OF THE COMPONENT (outside useEffect) ===
  const keysRef = useRef<Record<string, boolean>>({});
  // analog joystick axes: x right+, y DOWN+ (screen space), range -1..1
  const moveAxisRef = useRef({ x: 0, y: 0 });
  // touch/wheel camera orbit: yaw (rad), height multiplier, zoom multiplier
  const camCtlRef = useRef({ yaw: 0, pitch: 1, zoom: 1, lastTouch: 0 });
  const onKeyDownRef = useRef<((e: KeyboardEvent) => void) | null>(null);

  // Add ref
  const neuralCityRef = useRef<NeuralCity | null>(null);

  // Add state
  const [showPrayerModal, setShowPrayerModal] = useState(false);

  // key handlers live in a once-registered closure — they need a ref,
  // not React state, to know whether a dialogue is open (stale-closure fix:
  // Space-to-skip never worked because `dialogue` was frozen at null)
  const dialogueOpenRef = useRef<Dialogue | null>(null);
  const activeConversationRef = useRef<ActiveConversation | null>(null);
  useEffect(() => {
    dialogueOpenRef.current = dialogue;
  }, [dialogue]);
  useEffect(() => {
    activeConversationRef.current = activeConversation;
  }, [activeConversation]);
  useEffect(() => {
    radioRef.current?.setDucked(Boolean(dialogue || activeConversation));
  }, [activeConversation, dialogue]);

  const clearNotificationTimers = useCallback(() => {
    if (notificationFadeTimerRef.current !== null) {
      window.clearTimeout(notificationFadeTimerRef.current);
      notificationFadeTimerRef.current = null;
    }
    if (notificationRemoveTimerRef.current !== null) {
      window.clearTimeout(notificationRemoveTimerRef.current);
      notificationRemoveTimerRef.current = null;
    }
  }, []);

  const playNextNotification = useCallback(() => {
    if (notificationPlayingRef.current) return;
    const next = notificationQueueRef.current.shift();
    if (!next) return;

    notificationPlayingRef.current = true;
    setNotifications([{ ...next, opacity: 1 }]);

    const duration = Math.max(1300, next.duration);
    notificationFadeTimerRef.current = window.setTimeout(() => {
      setNotifications((prev) =>
        prev.length ? [{ ...prev[0], opacity: 0 }] : prev,
      );
    }, duration - 500);

    notificationRemoveTimerRef.current = window.setTimeout(() => {
      setNotifications([]);
      notificationPlayingRef.current = false;
      playNextNotification();
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      clearNotificationTimers();
      notificationQueueRef.current = [];
    };
  }, [clearNotificationTimers]);

  useEffect(() => {
    if (!radioHud.inVehicle) {
      if (radioBannerTimerRef.current !== null) {
        window.clearTimeout(radioBannerTimerRef.current);
        radioBannerTimerRef.current = null;
      }
      setRadioBanner((prev) => ({ ...prev, visible: false }));
      return;
    }

    const token = radioHud.station ? radioHud.station.id : "radio-off";
    if (token === lastRadioStationRef.current) return;
    lastRadioStationRef.current = token;

    if (radioBannerTimerRef.current !== null) {
      window.clearTimeout(radioBannerTimerRef.current);
    }
    setRadioBanner({
      visible: true,
      title: radioHud.station?.name || "RADIO OFF",
      subtitle: radioHud.station
        ? radioHud.station.type === "talk"
          ? `${radioHud.station.frequency}  ·  TALK`
          : radioHud.station.frequency
        : "OFF",
    });
    radioBannerTimerRef.current = window.setTimeout(() => {
      setRadioBanner((prev) => ({ ...prev, visible: false }));
      radioBannerTimerRef.current = null;
    }, 2800);
  }, [radioHud.inVehicle, radioHud.station]);

  useEffect(() => {
    return () => {
      if (radioBannerTimerRef.current !== null) {
        window.clearTimeout(radioBannerTimerRef.current);
      }
    };
  }, []);

  // Dialogue handler with options support
  const handleDialogue = useCallback((d: Dialogue) => {
    radioRef.current?.setDucked(true);
    dialogueOpenRef.current = d;
    setDialogue(d);
    if (d.text) {
      const char = Object.values(CHARACTERS).find((c) => c.name === d.title);
      speak(d.text, char?.voicePitch || 1, char?.voiceRate || 1);
    }
  }, []);

  const beginConversation = useCallback(
    (name: string, systemPrompt: string, opening: string) => {
      const next: ActiveConversation = {
        name,
        systemPrompt,
        turns: opening ? [{ role: "npc", text: opening }] : [],
      };
      activeConversationRef.current = next;
      setActiveConversation(next);
      setConversationInput("");
      handleDialogue({ title: name, text: opening || "..." });
    },
    [handleDialogue],
  );

  const submitConversation = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      const current = activeConversationRef.current;
      const message = conversationInput.trim();
      if (!current || !message || conversationSending) return;

      const withPlayer: ActiveConversation = {
        ...current,
        turns: [...current.turns, { role: "player", text: message }],
      };
      activeConversationRef.current = withPlayer;
      setActiveConversation(withPlayer);
      setConversationInput("");
      setConversationSending(true);

      const city = cityLinkRef.current;
      let response = "";
      try {
        if (!city) throw new Error("The city isn't ready");
        const change = await ask({
          say: message,
          who: { name: current.name, persona: current.systemPrompt },
          talk: current.turns.map((turn) => ({
            me: turn.role === "player",
            text: turn.text,
          })),
          sight: city.sight(),
          city: city.city(),
        });
        response = change.say || "…";
        cityLinkRef.current?.change(change);
      } catch {
        // No model: they still have their own lines.
        const own = Object.values(CHARACTERS).find(
          (c) => c.name === current.name,
        )?.defaultLines;
        response = own?.length
          ? own[Math.floor(Math.random() * own.length)]
          : "…";
      }
      const latest = activeConversationRef.current;
      if (latest?.name === current.name) {
        const answered: ActiveConversation = {
          ...latest,
          turns: [...latest.turns, { role: "npc", text: response }],
        };
        activeConversationRef.current = answered;
        setActiveConversation(answered);
        dialogueOpenRef.current = { title: current.name, text: response };
        setDialogue({ title: current.name, text: response });
      }
      setConversationSending(false);
    },
    [conversationInput, conversationSending],
  );

  const handleReward = useCallback((money: number, respect: number) => {
    moneyRef.current += money;
    setStats((s) => ({
      ...s,
      money: moneyRef.current,
      respect: s.respect + respect,
    }));
  }, []);

  // Add this helper function inside the component (before useEffect):
  const showNotification = useCallback(
    (
      type: HudNotificationType,
      title: string,
      subtitle?: string,
      duration: number = 6000,
    ) => {
      notificationQueueRef.current.push({
        id: `notif_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
        type,
        title,
        subtitle,
        duration,
      });
      playNextNotification();
    },
    [playNextNotification],
  );

  const hintedRef = useRef(false);
  useEffect(() => {
    if (hintedRef.current) return;
    hintedRef.current = true;
    // A phone has buttons with words on them instead.
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const hints: Array<[string, string]> = [
      ["W A S D", "Move"],
      ["E", "Get out, get in, use things"],
      ["T", "Talk to the city"],
      ["M", "Map"],
    ];
    hints.forEach(([title, subtitle]) =>
      showNotification("hint", title, subtitle, 2200),
    );
  }, [showNotification]);

  // === MOBILE HANDLERS - OUTSIDE useEffect, use refs ===
  const handleMobileMove = useCallback(({ x, y }: { x: number; y: number }) => {
    // Analog with deadzone + soft curve. Screen y is DOWN-positive, so
    // pushing the stick UP (y<0) must drive FORWARD (this was inverted).
    const shape = (v: number) => {
      const dz = 0.12;
      const a = Math.abs(v);
      if (a < dz) return 0;
      return Math.sign(v) * Math.pow((a - dz) / (1 - dz), 1.25);
    };
    moveAxisRef.current.x = shape(x);
    moveAxisRef.current.y = shape(y);
    keysRef.current["w"] = false;
    keysRef.current["s"] = false;
    keysRef.current["a"] = false;
    keysRef.current["d"] = false;
  }, []);

  const handleMobileAction = useCallback(
    (action: "interact" | "attack" | "mission" | "brake") => {
      switch (action) {
        case "interact":
          if (onKeyDownRef.current) {
            onKeyDownRef.current(new KeyboardEvent("keydown", { key: "e" }));
          }
          break;
        case "attack":
          if (onKeyDownRef.current) {
            onKeyDownRef.current(new KeyboardEvent("keydown", { key: "f" }));
          }
          break;
        case "mission":
          // M on mobile = the region map (same as the M key on desktop)
          setShowMap((v) => !v);
          break;
        case "brake":
          if (onKeyDownRef.current) {
            onKeyDownRef.current(
              new KeyboardEvent("keydown", { key: " ", code: "Space" }),
            );
          }
          break;
      }
    },
    [],
  );

  // Detect mobile
  useEffect(() => {
    const checkMobile = () =>
      setIsMobile(
        "ontouchstart" in window ||
          navigator.maxTouchPoints > 0 ||
          window.innerWidth < 900,
      );
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    // === GAME STATE ===
    // Use the ref instead of local variable
    const keys = keysRef.current;
    let playerState: "driving" | "walking" = "driving";
    let speed = 0;
    const motion: Motion = { speed: 0, slip: 0, turn: 0 };
    let lastVehicleExit = 0;
    // On foot the camera has its own heading, and you walk where it looks.
    let view = 0;
    let wasOnFoot = false;
    let tally: OwnStats = { ...NO_STATS };
    const count = (kind: keyof OwnStats, by: number) => {
      tally = { ...tally, [kind]: tally[kind] + by };
      setOwn(tally);
    };
    let health = 100;
    let wantedLevel = 0;
    let missionIndex = 0;
    let cameraMode: "follow" | "cutscene" = "follow";
    let cutsceneTarget = new THREE.Vector3();
    let cutsceneCamPos = new THREE.Vector3();
    let currentDialogLine = 0;
    let laserTimer = 0;
    let thiefFollowing = false;
    let currentDialogueOptions: DialogueOption[] | null = null;

    const handleBuildingInteraction = async (building: Building) => {
      const response = await callLLM(
        "SHOPKEEPER",
        `Player entered ${building.name}. ${building.description}`,
        `You are a shopkeeper at ${building.name}. Greet the customer briefly in character.  One or two sentences max.`,
      );
      handleDialogue({
        title: building.name,
        text: response,
      });
      setTimeout(() => setDialogue(null), 4000);
    };
    // Capture ref values at effect start
    const mountElement = mountRef.current;
    const minimapElement = minimapRef.current;

    if (!mountElement) return;
    const lowPower =
      /Mobi|Android/i.test(navigator.userAgent) ||
      (navigator as any).deviceMemory <= 4;
    const worldSettings = getWorldSettings(osmEnabled, lowPower);
    let stopped = false;
    let animationFrameId = 0;
    let editorCityKeyHandler: ((event: KeyboardEvent) => void) | null = null;

    const radio = new GameRadio(setRadioHud);
    radioRef.current = radio;

    // ...  all your existing code ...

    if (!mountRef.current) return;

    // === INITIALIZE SYSTEMS ===
    aiSystemRef.current = new AIAgentSystem(LLM_ENDPOINT);

    policeSystemRef.current = new PoliceSystem(
      (text, title) => handleDialogue({ title, text }),
      speak,
    );

    missionSystemRef.current = new MissionSystem(
      handleDialogue,
      speak,
      handleReward,
    );

    // === THREE.JS SETUP ===
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    // fog and far plane sized for the real-world districts: Fürth, Erlangen
    // and Berlin sit 1200–3400 units out and must be visible on the horizon
    scene.fog = new THREE.Fog(0x87ceeb, 50, 2600);

    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      8000,
    );
    // MSAA + capped DPR: crisp edges are most of what separates "clean
    // low-poly" from "unfinished" — and this scene is cheap enough to afford
    // both (same 1.5 DPR cap the Plaza uses).
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountRef.current.appendChild(renderer.domElement);

    // === ATMOSPHERE — day/night cycle + weather. Cheap on purpose:
    // color lerps, one directional sun, one Points cloud for rain.
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    // THE one sun. World.tsx no longer adds its own static light — that one
    // washed out the day/night cycle and cast shadows only near the origin.
    // This sun follows the player (position AND shadow frustum), so shadows
    // exist everywhere in the 9000×9000 world, not just downtown.
    const sun = new THREE.DirectionalLight(0xfff3e0, 1.6);
    sun.position.set(60, 80, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.left = -170;
    sun.shadow.camera.right = 170;
    sun.shadow.camera.top = 170;
    sun.shadow.camera.bottom = -170;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 600;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(sun.target);
    // Keep street-level faces readable even when the moving sun is behind
    // them. The old ambient-only fill crushed whole façades to black.
    const skylight = new THREE.HemisphereLight(0xd3e8f5, 0x6f7f60, 1.6);
    scene.add(skylight);
    // Snow lies ankle deep: one sheet a little above the streets.
    const snowfield = new THREE.Mesh(
      new THREE.PlaneGeometry(9000, 9000, 48, 48),
      new THREE.MeshLambertMaterial({
        color: 0xf6faff,
        transparent: true,
        opacity: 0,
      }),
    );
    snowfield.rotation.x = -Math.PI / 2;
    snowfield.position.y = 0.3;
    snowfield.receiveShadow = true;
    snowfield.visible = false;
    scene.add(snowfield);
    const flake = document.createElement("canvas");
    flake.width = flake.height = 32;
    const flakeCtx = flake.getContext("2d")!;
    flakeCtx.fillStyle = "#fff";
    flakeCtx.arc(16, 16, 14, 0, Math.PI * 2);
    flakeCtx.fill();

    // Gradient sky dome — the flat background color read as "programmer art".
    // Zenith and horizon are driven by the same palette as fog, so the ground
    // line dissolves into haze instead of a hard seam.
    const skyUniforms = {
      topColor: { value: new THREE.Color(0x87ceeb) },
      bottomColor: { value: new THREE.Color(0x9fc4e0) },
    };
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(6200, 24, 12),
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          varying vec3 vPos;
          void main() {
            float h = clamp(normalize(vPos).y, 0.0, 1.0);
            gl_FragColor = vec4(mix(bottomColor, topColor, pow(h, 0.55)), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    skyDome.frustumCulled = false;
    scene.add(skyDome);

    // Visible sun disc riding the dome — golden hour needs a light source
    // you can actually look at.
    const sunDiscCanvas = document.createElement("canvas");
    sunDiscCanvas.width = 128;
    sunDiscCanvas.height = 128;
    const sdc = sunDiscCanvas.getContext("2d")!;
    const sunGrad = sdc.createRadialGradient(64, 64, 6, 64, 64, 64);
    sunGrad.addColorStop(0, "rgba(255,252,240,1)");
    sunGrad.addColorStop(0.25, "rgba(255,236,190,0.9)");
    sunGrad.addColorStop(0.6, "rgba(255,205,130,0.25)");
    sunGrad.addColorStop(1, "rgba(255,190,110,0)");
    sdc.fillStyle = sunGrad;
    sdc.fillRect(0, 0, 128, 128);
    const sunDisc = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(sunDiscCanvas),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
    sunDisc.scale.setScalar(900);
    scene.add(sunDisc);
    // t, sky, fog, sun intensity, exposure
    const atmoStops: [number, number, number, number, number][] = [
      [0.0, 0x101c3d, 0x1b2a4d, 0.05, 0.62],
      [0.2, 0x182650, 0x33406b, 0.07, 0.65],
      [0.26, 0x7b8fc9, 0xffb98a, 0.4, 0.92],
      [0.33, 0x5fb4ee, 0xd6ecf7, 0.68, 1.05],
      [0.5, 0x3fa2ec, 0xc9e7f8, 0.78, 1.1],
      [0.69, 0x6bb2e6, 0xf3e3c8, 0.62, 1.05],
      [0.76, 0x8a6fb5, 0xff9a62, 0.42, 0.9],
      [0.82, 0x2a3266, 0x7a5580, 0.12, 0.72],
      [1.0, 0x101c3d, 0x1b2a4d, 0.05, 0.62],
    ];
    // === THE MIND'S LEVERS === `mind` is what was asked for; the eased
    // values are what you see, so every change arrives like weather.
    let mind = { ...NATURAL };
    const garden = new Garden(scene);
    let hourAsked: number | null = null;
    let lift = 0; // how high things float, in units
    let pace = 1;
    let size = 1;
    let tintMix = 0;
    const tintColor = new THREE.Color();
    const _tint = new THREE.Color();
    let bumps = 0;
    let lastMoved = performance.now();
    let slowAt = performance.now();
    const ease = (from: number, to: number, dt: number) =>
      from + (to - from) * Math.min(1, dt * 2.2);
    function updateMind(dt: number, now: number) {
      lift = ease(lift, (1 - mind.gravity) * 9, dt);
      if (lift < 0.02) lift = 0;
      pace = ease(pace, mind.pace, dt);
      size = ease(size, mind.size, dt);
      tintMix = ease(tintMix, mind.tint ? 0.72 : 0, dt);
      if (mind.tint) tintColor.lerp(_tint.set(mind.tint), Math.min(1, dt * 3));
      if (hourAsked !== null) {
        // Time runs forward to the hour you asked for, never jumps.
        const target = (hourAsked / 24) * DAY_LEN;
        const left = (target - (atmoT % DAY_LEN) + DAY_LEN) % DAY_LEN;
        const step = dt * Math.max(18, left * 1.6);
        if (step >= left) hourAsked = null;
        atmoT += Math.min(step, left);
      }
      if (Math.abs(speed) > 0.03 || moveAxisRef.current.y) lastMoved = now;
      if (playerState === "walking" && (keys["w"] || keys["s"]))
        lastMoved = now;
      if (Math.abs(speed) < 0.95) slowAt = now;
      if (trafficRef.current) trafficRef.current.pace = pace;
      garden.update(now / 1000);

      const rider = playerState === "driving" ? activeCar : playerGroup;
      const own = (rider.userData.ownScale ??= rider.scale.x) as number;
      rider.scale.setScalar(own * size);
    }
    /** Where something with its feet on the ground is when gravity lets go. */
    const drift = (seed: number, now: number) =>
      lift ? lift * (0.7 + 0.3 * Math.sin(now * 0.0009 + seed * 1.7)) : 0;
    function floatEverybody(now: number) {
      const put = (o: THREE.Object3D, seed: number) => {
        const ground = (o.userData.ground ??= o.position.y) as number;
        o.position.y = ground + drift(seed, now);
      };
      storyNPCs.forEach((n, i) => put(n.mesh, i));
      dbNpcs.forEach((n, i) => put(n.mesh, i + 20));
      trafficRef.current?.getVehicles().forEach((v, i) => put(v.mesh, i + 40));
    }
    cityLinkRef.current = {
      sight: () => ({
        onFoot: playerState === "walking",
        speed: Math.abs(speed * 100),
        stars: wantedLevel,
        health,
        money,
        bumps,
        stillFor: (performance.now() - lastMoved) / 1000,
        fastFor: (performance.now() - slowAt) / 1000,
        hour: ((atmoT % DAY_LEN) / DAY_LEN) * 24,
        place: lastZoneName,
      }),
      city: () => mind,
      picture() {
        renderer.render(scene, camera);
        return keepPicture(renderer.domElement);
      },
      change(change: Change) {
        mind = applyChange(mind, change);
        if (change.say) count("tokens", Math.ceil(change.say.length / 4));
        if (change.reset) garden.clear();
        if (change.hour !== undefined) hourAsked = change.hour;
        if (change.tint && tintMix < 0.05) tintColor.set(change.tint);
        syncModelWeather(true);
        const rider = playerState === "driving" ? activeCar : playerGroup;
        if (change.plant) {
          garden.grow(
            change.plant,
            change.count ?? 12,
            rider.position,
            performance.now() / 1000,
            (x, z) => {
              _garden.set(x, 0, z);
              return !colliders.some((c) =>
                circleColliderPenetration(_garden, 1.5, c, colliderPush),
              );
            },
          );
        }
        if (change.forgive) {
          count("trust", 1);
          wantedLevel = 0;
          health = 100;
          setShowSurrenderPrompt(false);
          setStats((s) => ({ ...s, wanted: 0, health: 100 }));
        }
      },
    };
    const _garden = new THREE.Vector3();

    const DAY_LEN = 240; // seconds per in-game day
    let atmoT = DAY_LEN * 0.35; // start mid-morning
    const _atmoA = new THREE.Color(),
      _atmoB = new THREE.Color();
    const _sunDir = new THREE.Vector3();
    let currentWeather = makeGameModelSnapshot().weather;
    let raining = currentWeather === "rain";
    let lastModelWeatherSync = 0;
    const RAIN_N = 1100;
    const rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(RAIN_N * 3);
    for (let i = 0; i < RAIN_N; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 120;
      rainPos[i * 3 + 1] = Math.random() * 50;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 120;
    }
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rain = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(flake),
        color: 0xa8c4e6,
        size: 0.14,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    rain.visible = raining;
    scene.add(rain);

    function setWeather(nextWeather: ModelWeather) {
      currentWeather = nextWeather;
      raining = nextWeather === "rain";
      const snowing = nextWeather === "snow";
      rain.visible = raining || snowing;
      rain.material.color.setHex(snowing ? 0xffffff : 0xa8c4e6);
      rain.material.size = snowing ? 0.42 : 0.14;
      rain.material.opacity = snowing ? 0.9 : 0.55;
    }

    function syncModelWeather(force = false) {
      const now = performance.now();
      if (!force && now - lastModelWeatherSync < 800) return;
      lastModelWeatherSync = now;
      const snapshot = makeGameModelSnapshot();
      // The model's own wish wins over the weather its temperature makes.
      if (mind.weather) snapshot.weather = mind.weather;
      if (currentWeather !== snapshot.weather) {
        setWeather(snapshot.weather);
      }
      setModelHud((prev) =>
        sameModelSnapshot(prev, snapshot) ? prev : snapshot,
      );
    }

    syncModelWeather(true);

    // floating name tags (canvas sprite — names make a city a society)
    function makeTextSprite(text: string, color = "#ffffff") {
      const pad = 8,
        fs = 32;
      const cnv = document.createElement("canvas");
      const m = cnv.getContext("2d")!;
      m.font = `600 ${fs}px monospace`;
      cnv.width = Math.ceil(m.measureText(text).width) + pad * 2;
      cnv.height = fs + pad * 2;
      const c = cnv.getContext("2d")!;
      c.font = `600 ${fs}px monospace`;
      c.fillStyle = "rgba(6,9,18,0.72)";
      c.fillRect(0, 0, cnv.width, cnv.height);
      c.fillStyle = color;
      c.textBaseline = "middle";
      c.fillText(text, pad, cnv.height / 2);
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: new THREE.CanvasTexture(cnv),
          transparent: true,
          depthWrite: false,
        }),
      );
      spr.scale.set(cnv.width / 52, cnv.height / 52, 1);
      spr.position.y = 4.7;
      return spr;
    }

    // GTA-style clock: in-game day/time + weather, top right
    const clockEl = document.createElement("div");
    clockEl.className = `ui ${styles.chip} ${styles.clock}`;
    document.body.appendChild(clockEl);
    let lastClockTick = -1;
    let labelsDone = false;
    function updateAtmosphere(dt: number) {
      atmoT += dt * pace;
      const t = (atmoT % DAY_LEN) / DAY_LEN;
      let i = 0;
      while (i < atmoStops.length - 2 && t > atmoStops[i + 1][0]) i++;
      const a = atmoStops[i],
        b = atmoStops[i + 1];
      const f = (t - a[0]) / (b[0] - a[0] || 1);
      const sky = _atmoA.setHex(a[1]).lerp(_atmoB.setHex(b[1]), f).clone();
      const fogC = _atmoA.setHex(a[2]).lerp(_atmoB.setHex(b[2]), f).clone();
      let sunI = a[3] + (b[3] - a[3]) * f;
      let expo = a[4] + (b[4] - a[4]) * f;
      const foggy = currentWeather === "fog";
      const snowing = currentWeather === "snow";
      if (raining) {
        sky.multiplyScalar(0.55);
        fogC.multiplyScalar(0.55);
        sunI *= 0.5;
        expo *= 0.85;
      } else if (foggy) {
        sky.multiplyScalar(0.78);
        fogC.multiplyScalar(0.72);
        sunI *= 0.65;
        expo *= 0.92;
      } else if (snowing) {
        sunI *= 0.7;
        // Overcast: sky and haze move together, however dark it is.
        _tint.setHex(0xe3ebf3).multiplyScalar(Math.min(1, 0.04 + sunI));
        sky.lerp(_tint, 0.7);
        fogC.lerp(_tint, 0.8);
      }
      if (tintMix > 0.01) {
        // A tint colours the light that is there: midnight stays dark.
        const light = Math.min(1, 0.35 + sunI);
        _tint.copy(tintColor).multiplyScalar(light);
        sky.lerp(_tint, tintMix);
        fogC.lerp(_tint, tintMix * 0.85);
      }
      if (scene.background instanceof THREE.Color) scene.background.copy(sky);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(fogC);
        scene.fog.near = raining ? 18 : foggy ? 8 : 50;
        // clear days reveal the whole metropolitan region: the old town AND
        // the real OSM districts on the horizon (Fürth, Erlangen, Berlin,
        // 1200–3400 units out). Weather still swallows them — as in life.
        scene.fog.far = raining ? 150 : foggy ? 95 : snowing ? 420 : 2600;
      }
      // World.tsx's old always-on 1.2 light is gone, so this sun carries the
      // scene alone — scaled up accordingly (ACES handles the range).
      sun.intensity = sunI * 2.6;
      skylight.intensity = 0.55 + sunI * 2.4;
      const cover = snowfield.material.opacity;
      snowfield.material.opacity = snowing
        ? Math.min(0.9, cover + dt * 0.16)
        : Math.max(0, cover - dt * 0.3);
      snowfield.visible = snowfield.material.opacity > 0.01;
      const ang = (t - 0.25) * Math.PI * 2;
      // Orbit around the PLAYER, not the origin: the shadow frustum is only
      // ±170m, so both light and shadows must travel with you.
      const anchor =
        playerState === "driving" ? activeCar.position : playerGroup.position;
      sun.position.set(
        anchor.x + Math.cos(ang) * 180,
        Math.max(14, Math.sin(ang) * 220),
        anchor.z + 70,
      );
      sun.target.position.set(anchor.x, 0, anchor.z);
      // Sky dome + sun disc are camera-relative scenery
      skyDome.position.copy(camera.position);
      skyUniforms.topColor.value.copy(sky).multiplyScalar(0.9);
      skyUniforms.bottomColor.value.copy(fogC);
      _sunDir.copy(sun.position).sub(anchor).normalize();
      sunDisc.position.copy(camera.position).addScaledVector(_sunDir, 5400);
      sunDisc.material.opacity = Math.min(1, sunI * 1.6 + 0.08);
      renderer.toneMappingExposure = expo;
      const clockTick = Math.floor(atmoT * 2);
      if (clockTick !== lastClockTick) {
        lastClockTick = clockTick;
        const day = Math.floor(atmoT / DAY_LEN) + 1;
        const hours = t * 24;
        const hh = String(Math.floor(hours)).padStart(2, "0");
        const mm = String(Math.floor((hours % 1) * 60)).padStart(2, "0");
        clockEl.textContent = `Day ${day} · ${hh}:${mm} · ${weatherIcon(currentWeather, t)}`;
      }
      syncModelWeather();
      if (raining || snowing) {
        rain.position.set(camera.position.x, 0, camera.position.z);
        const p = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < RAIN_N; k++) {
          let y = p.getY(k) - dt * pace * (snowing ? 6 + (k % 5) : 42);
          if (y < 0) y = 45 + Math.random() * 5;
          p.setY(k, y);
          if (snowing) p.setX(k, p.getX(k) + Math.sin(atmoT * 2 + k) * dt * 2);
        }
        p.needsUpdate = true;
      }
    }

    const colliders: THREE.Mesh[] = [];
    const interactables: any[] = [];
    initWorld(scene, colliders, interactables);

    const colliderPush = new THREE.Vector3();
    const colliderCenter = new THREE.Vector3();
    const colliderLocalPoint = new THREE.Vector3();
    const colliderWorldQuaternion = new THREE.Quaternion();
    const colliderInverseQuaternion = new THREE.Quaternion();
    function circleColliderPenetration(
      position: THREE.Vector3,
      radius: number,
      collider: THREE.Mesh,
      out: THREE.Vector3,
    ): boolean {
      const width = Number(collider.userData.width);
      const depth = Number(collider.userData.depth);
      if (!Number.isFinite(width) || !Number.isFinite(depth)) return false;

      // Some colliders are visible wall meshes parented under a building.
      // Their `.position` is local; always collide in world space.
      collider.getWorldPosition(colliderCenter);
      const dx = position.x - colliderCenter.x;
      const dz = position.z - colliderCenter.z;
      const halfDiagonal = Math.hypot(width, depth) / 2 + radius;
      if (dx * dx + dz * dz > halfDiagonal * halfDiagonal) return false;

      collider.getWorldQuaternion(colliderWorldQuaternion);
      colliderInverseQuaternion.copy(colliderWorldQuaternion).invert();
      colliderLocalPoint
        .set(dx, 0, dz)
        .applyQuaternion(colliderInverseQuaternion);
      const localX = colliderLocalPoint.x;
      const localZ = colliderLocalPoint.z;
      const halfW = width / 2;
      const halfD = depth / 2;
      const closestX = Math.max(-halfW, Math.min(halfW, localX));
      const closestZ = Math.max(-halfD, Math.min(halfD, localZ));
      const diffX = localX - closestX;
      const diffZ = localZ - closestZ;
      const distanceSq = diffX * diffX + diffZ * diffZ;
      if (distanceSq >= radius * radius) return false;

      let pushX: number;
      let pushZ: number;
      if (distanceSq > 0.000001) {
        const distance = Math.sqrt(distanceSq);
        const penetration = radius - distance + 0.02;
        pushX = (diffX / distance) * penetration;
        pushZ = (diffZ / distance) * penetration;
      } else {
        const escapeX = halfW + radius - Math.abs(localX);
        const escapeZ = halfD + radius - Math.abs(localZ);
        if (escapeX < escapeZ) {
          pushX = (localX >= 0 ? 1 : -1) * (escapeX + 0.02);
          pushZ = 0;
        } else {
          pushX = 0;
          pushZ = (localZ >= 0 ? 1 : -1) * (escapeZ + 0.02);
        }
      }

      out.set(pushX, 0, pushZ).applyQuaternion(colliderWorldQuaternion).setY(0);
      return true;
    }

    // === THE LIVING TERRAIN — a neural net IS part of the world ===
    // Expensive on weak clients, so it lazy-loads and wakes around thermal/model
    // moments instead of running from the first frame forever.
    const lowPowerClient =
      (navigator as any).deviceMemory <= 4 ||
      navigator.hardwareConcurrency <= 4 ||
      /Mobi|Android/i.test(navigator.userAgent);
    const NCA_GS = lowPowerClient ? 64 : 96;
    const NCA_UPLOAD_EVERY = lowPowerClient ? 12 : 5;
    const ncaSrcCanvas = document.createElement("canvas");
    let ncaTex: THREE.CanvasTexture | null = null;
    let ncaMirrorCtx: CanvasRenderingContext2D | null = null;
    let ncaSrc: HTMLCanvasElement | null = null;
    let ncaHeights: Uint8ClampedArray | null = null;
    let ncaLoading = false;
    let ncaUnavailable = false;
    let ncaActive = false;
    let ncaWakeUntil = 0;

    function sampleNcaFrame() {
      if (!ncaTex || !ncaMirrorCtx || !ncaSrc) return;
      ncaMirrorCtx.drawImage(ncaSrc, 0, 0);
      ncaTex.needsUpdate = true;
      ncaHeights = ncaMirrorCtx.getImageData(
        0,
        0,
        ncaSrc.width,
        ncaSrc.height,
      ).data;
    }

    function setNcaActive(active: boolean) {
      if (ncaActive === active) return;
      ncaActive = active;
      ncaLifeRef.current?.setPlaying(active);
    }

    async function ensureNcaLoaded() {
      if (ncaLifeRef.current || ncaLoading || ncaUnavailable) return;
      ncaLoading = true;
      try {
        const weights = await fetchNcaWeights();
        if (!weights) {
          ncaUnavailable = true;
          return;
        }
        const nca = createNcaPlayer(
          ncaSrcCanvas,
          () => {},
          () => {},
          { preserveDrawingBuffer: true },
        );
        if (!nca) {
          ncaUnavailable = true;
          return;
        }
        const meta = nca.loadModel(weights, {
          gridSize: NCA_GS,
          seeds: lowPowerClient ? 8 : 14,
          canvasScale: 1,
          background: "#000000", // dead cells cut away via alphaTest
        });
        if (!meta) {
          ncaUnavailable = true;
          return;
        }

        ncaLifeRef.current = nca;
        nca.params.speed = lowPowerClient ? 0.75 : 1;
        nca.params.stepEvery = lowPowerClient ? 4 : 2;
        nca.setPlaying(ncaActive);

        const mirror = document.createElement("canvas");
        mirror.width = ncaSrcCanvas.width;
        mirror.height = ncaSrcCanvas.height;
        const mctx = mirror.getContext("2d");
        if (!mctx) {
          ncaUnavailable = true;
          return;
        }
        mctx.drawImage(ncaSrcCanvas, 0, 0);

        const tex = new THREE.CanvasTexture(mirror);
        const geo = new THREE.PlaneGeometry(300, 300, NCA_GS, NCA_GS);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          displacementMap: tex, // brightness -> height: life literally rises
          displacementScale: 26,
          alphaMap: tex,
          alphaTest: 0.14,
          roughness: 0.85,
        });
        const living = new THREE.Mesh(geo, mat);
        living.rotation.x = -Math.PI / 2;
        living.position.y = 0.08;
        living.name = "living-terrain";
        scene.add(living);

        ncaTex = tex;
        ncaMirrorCtx = mctx;
        ncaSrc = ncaSrcCanvas;
        sampleNcaFrame();
      } catch (e) {
        ncaUnavailable = true;
        console.warn("living terrain (3D) failed:", e);
      } finally {
        ncaLoading = false;
      }
    }

    function wakeNca(ms = 9000) {
      ncaWakeUntil = Math.max(ncaWakeUntil, performance.now() + ms);
      setNcaActive(true);
      void ensureNcaLoaded();
    }

    // Height of the living terrain at a world point. Reads the same red
    // channel THREE's displacementMap uses, from the CPU-side mirror pixels —
    // one array lookup, no GPU readback, no physics engine. You can drive
    // up a neural network.
    function terrainHeightAt(wx: number, wz: number): number {
      if (!ncaHeights || !ncaSrc) return 0;
      const W = ncaSrc.width,
        H = ncaSrc.height;
      const mx = Math.min(
        W - 1,
        Math.max(0, Math.floor(((wx + 150) / 300) * W)),
      );
      const my = Math.min(
        H - 1,
        Math.max(0, Math.floor(((wz + 150) / 300) * H)),
      );
      const r = ncaHeights[(my * W + mx) * 4] / 255;
      // below alphaTest the mesh is cut away — flat ground there
      return r > 0.14 ? r * 26 + 0.08 : 0;
    }

    // wound the living terrain at a world point (gunfire, explosions, …)
    function woundTerrainAt(wx: number, wz: number, r = 4) {
      wakeNca(12000);
      const nca = ncaLifeRef.current;
      if (!nca || !ncaSrc) return;
      nca.damageAtCell(
        ((wx + 150) / 300) * ncaSrc.width,
        ((wz + 150) / 300) * ncaSrc.height,
        r,
      );
    }

    // === YOUR CITY, FROM THE 2D EDITOR ===
    // The same /api/game map+buildings the 2D editor writes, extruded into
    // the 3D world at true scale (2000px map -> 300 world units). Cyan rims
    // mark what was born in the editor.
    (async () => {
      try {
        const packet = parseWorldPacket(
          window.localStorage.getItem(WORLD_PACKET_KEY),
        );
        let map2d: any;
        let blds: any;
        let source = "Redis editor map";

        if (packet?.city) {
          map2d = packet.city.map;
          blds = packet.city.buildings;
          source = "local world packet";
        } else {
          const [mapRes, bRes] = await Promise.all([
            fetch("/api/game/map"),
            fetch("/api/game/buildings"),
          ]);
          console.log("editor city fetch:", mapRes.status, bRes.status);
          if (!mapRes.ok || !bRes.ok) return;
          map2d = await mapRes.json();
          blds = await bRes.json();
        }

        console.log("editor city source:", source);
        const mw = map2d.width || 2000,
          mh = map2d.height || 2000;
        const S = 300 / Math.max(mw, mh);
        const ox = mw / 2,
          oz = mh / 2;
        // one city: the editor's work is its own district east of the old
        // town, connected by road — no overlap, one continuous world
        const DX = 340,
          DZ = 0;
        const g = new THREE.Group();
        g.name =
          source === "local world packet" ? "simcity-world" : "editor-city";
        function distancePointToSegment(
          px: number,
          pz: number,
          ax: number,
          az: number,
          bx: number,
          bz: number,
        ) {
          const abx = bx - ax;
          const abz = bz - az;
          const apx = px - ax;
          const apz = pz - az;
          const abLenSq = abx * abx + abz * abz;
          if (abLenSq === 0) {
            return {
              dist: Math.hypot(apx, apz),
              cx: ax,
              cz: az,
            };
          }

          const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq));
          const cx = ax + abx * t;
          const cz = az + abz * t;
          return {
            dist: Math.hypot(px - cx, pz - cz),
            cx,
            cz,
          };
        }

        function resolveBuildingFootprint(building: any): {
          x: number;
          y: number;
          adjusted: boolean;
        } {
          const width = Math.max(8, building.width || 40);
          const depth = Math.max(8, building.height || 40);
          const buildingRadius = Math.hypot(width, depth) / 2 + 4;
          let centerX = building.position.x + width / 2;
          let centerZ = building.position.y + depth / 2;
          let adjusted = false;

          for (let pass = 0; pass < 2; pass++) {
            let nearest: {
              dist: number;
              cx: number;
              cz: number;
              roadWidth: number;
              sx: number;
              sz: number;
              ex: number;
              ez: number;
            } | null = null;

            for (const road of Array.isArray(map2d.roads) ? map2d.roads : []) {
              const pts = road?.points || [];
              for (let i = 0; i + 1 < pts.length; i++) {
                const segment = distancePointToSegment(
                  centerX,
                  centerZ,
                  pts[i].x,
                  pts[i].y,
                  pts[i + 1].x,
                  pts[i + 1].y,
                );
                const neededDistance = (road.width || 20) / 2 + buildingRadius;
                if (segment.dist < neededDistance) {
                  if (!nearest || segment.dist < nearest.dist) {
                    nearest = {
                      dist: segment.dist,
                      cx: segment.cx,
                      cz: segment.cz,
                      roadWidth: road.width || 20,
                      sx: pts[i].x,
                      sz: pts[i].y,
                      ex: pts[i + 1].x,
                      ez: pts[i + 1].y,
                    };
                  }
                }
              }
            }

            if (!nearest) break;

            let awayX = centerX - nearest.cx;
            let awayZ = centerZ - nearest.cz;
            if (awayX === 0 && awayZ === 0) {
              const dx = nearest.ex - nearest.sx;
              const dz = nearest.ez - nearest.sz;
              awayX = -dz;
              awayZ = dx;
            }

            const len = Math.hypot(awayX, awayZ) || 1;
            const push =
              nearest.roadWidth / 2 + buildingRadius - nearest.dist + 2;
            centerX += (awayX / len) * push;
            centerZ += (awayZ / len) * push;
            adjusted = true;
          }

          return {
            x: centerX - width / 2,
            y: centerZ - depth / 2,
            adjusted,
          };
        }

        const rimMat = new THREE.MeshStandardMaterial({
          color: 0x06121e,
          emissive: 0x46e0ff,
          emissiveIntensity: 1.2,
        });
        const roadMat = new THREE.MeshStandardMaterial({
          color: 0x2b3444,
          roughness: 0.95,
        });
        (Array.isArray(blds) ? blds : []).forEach((b: any) => {
          if (!b?.position) return;
          const w = Math.max(2, (b.width || 40) * S);
          const d = Math.max(2, (b.height || 40) * S);
          const h =
            5 + Math.min(22, ((b.width || 40) + (b.height || 40)) * 0.055);
          const resolved = resolveBuildingFootprint(b);
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            new THREE.MeshStandardMaterial({
              color: new THREE.Color(b.color || "#718096"),
              metalness: 0.4,
              roughness: 0.7,
            }),
          );
          mesh.position.set(
            (resolved.x + (b.width || 40) / 2 - ox) * S + DX,
            h / 2,
            (resolved.y + (b.height || 40) / 2 - oz) * S + DZ,
          );
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.name = "editor:" + (b.name || b.id || "building");
          g.add(mesh);
          colliders.push(mesh);
          const rim = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.15, 0.14, d + 0.15),
            rimMat,
          );
          rim.position.set(mesh.position.x, h, mesh.position.z);
          g.add(rim);
          const emoji =
            (
              {
                factory: "🏭",
                shop: "🏪",
                house: "🏠",
                church: "⛪",
                office: "🏢",
                school: "🏫",
              } as Record<string, string>
            )[b.type] || "🏢";
          if (b.name) {
            const tag = makeTextSprite(emoji + " " + b.name, "#9fe8ff");
            tag.position.set(mesh.position.x, h + 3, mesh.position.z);
            g.add(tag);
          }
        });
        (map2d.roads || []).forEach((r: any) => {
          const pts = r?.points || [];
          for (let i = 0; i + 1 < pts.length; i++) {
            const ax = (pts[i].x - ox) * S + DX,
              az = (pts[i].y - oz) * S + DZ;
            const bx = (pts[i + 1].x - ox) * S + DX,
              bz = (pts[i + 1].y - oz) * S + DZ;
            const len = Math.hypot(bx - ax, bz - az);
            if (len < 0.01) continue;
            const seg = new THREE.Mesh(
              new THREE.BoxGeometry(Math.max(1, (r.width || 20) * S), 0.1, len),
              roadMat,
            );
            seg.position.set((ax + bx) / 2, 0.05, (az + bz) / 2);
            seg.rotation.y = Math.atan2(bx - ax, bz - az);
            g.add(seg);
          }
        });
        // the road east, and a gate so you know you're entering your own work
        const conn = new THREE.Mesh(new THREE.BoxGeometry(60, 0.1, 8), roadMat);
        conn.position.set(165, 0.05, DZ);
        g.add(conn);
        for (const side of [-1, 1]) {
          const pillar = new THREE.Mesh(
            new THREE.BoxGeometry(0.8, 9, 0.8),
            rimMat,
          );
          pillar.position.set(192, 4.5, DZ + 6 * side);
          g.add(pillar);
        }
        const lintel = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.8, 13.5),
          rimMat,
        );
        lintel.position.set(192, 9.2, DZ);
        g.add(lintel);

        const gateLabel = makeTextSprite(
          source === "local world packet"
            ? "YOUR SIMCITY // DRIVE +X OR G"
            : "EDITOR CITY // DRIVE +X OR G",
          "#9fe8ff",
        );
        gateLabel.position.set(192, 13, DZ);
        gateLabel.scale.multiplyScalar(1.2);
        g.add(gateLabel);

        (Array.isArray(map2d.zones) ? map2d.zones : []).forEach((zone: any) => {
          const bounds = zone?.bounds;
          if (
            !bounds ||
            ![bounds.minX, bounds.maxX, bounds.minY, bounds.maxY].every(
              Number.isFinite,
            )
          ) {
            return;
          }
          const label = makeTextSprite(
            zone.name ? zone.name.toUpperCase() : "CITY ZONE",
            zone.color || "#9fe8ff",
          );
          label.position.set(
            ((bounds.minX + bounds.maxX) / 2 - ox) * S + DX,
            32,
            ((bounds.minY + bounds.maxY) / 2 - oz) * S + DZ,
          );
          label.scale.multiplyScalar(1.15);
          g.add(label);
        });

        // a pillar of light so the district is findable from anywhere
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.6, 90, 8, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0x46e0ff,
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        beacon.position.set(192, 45, DZ);
        g.add(beacon);
        const beaconLight = new THREE.PointLight(0x46e0ff, 1.6, 60);
        beaconLight.position.set(192, 12, DZ);
        g.add(beaconLight);

        if (stopped) return;

        // G = go to your city (teleport to the gate)
        editorCityKeyHandler = (ev) => {
          if (ev.key.toLowerCase() !== "g") return;
          try {
            const rider = playerState === "driving" ? activeCar : playerGroup;
            rider.position.x = 200;
            rider.position.z = DZ;
          } catch {}
        };
        window.addEventListener("keydown", editorCityKeyHandler);

        scene.add(g);
        console.log(
          `editor city (${source}): ${Array.isArray(blds) ? blds.length : 0} buildings, ${(map2d.roads || []).length} roads — east district at x≈+340, drive +X through the cyan gate (or press G)`,
        );
      } catch (e) {
        console.warn("editor city failed:", e);
      }
    })();

    // === THE PEOPLE FROM YOUR DATABASE ===
    // /api/game/npcs (Redis-backed, static fallback) was only ever spawned
    // in the 2D engine. Here they live in 3D: placed at their map positions
    // in the east district, named, and they talk when you WALK UP to them —
    // their full dialogue trees, answered with the 1/2/3 keys.
    const dbNpcs: { mesh: THREE.Group; npc: any; near: boolean }[] = [];

    // nameplate reflects the relationship: · known, ☺ acquaintance, ❤ friend.
    // You can see from across the street who remembers you.
    function refreshDbPlate(entry: { mesh: THREE.Group; npc: any }) {
      const mem = loadNpcMemory(entry.npc.id);
      const old = entry.mesh.children.find(
        (c): c is THREE.Sprite => c instanceof THREE.Sprite,
      );
      if (old) entry.mesh.remove(old);
      entry.mesh.add(
        makeTextSprite(
          "💬 " + stageBadge(mem) + (entry.npc.name || "???"),
          entry.npc.isHistorical ? "#ffd76e" : "#9fe8ff",
        ),
      );
    }

    function openDbDialogue(npc: any, dialogueId?: string) {
      const dlg = dialogueId
        ? (npc.dialogues || []).find((d: any) => d.id === dialogueId)
        : (npc.dialogues || [])[0];
      if (!dlg) return;
      const opts = (dlg.responses || []).map((r: any) => ({
        text: r.text,
        action: () => {
          // exploring a branch together is real conversation — remembered
          recordTopic(npc.id, r.text);
          openDbDialogue(npc, r.nextDialogueId);
        },
      }));
      // the soul loop: on a re-meeting, they say so before anything else
      let text = dlg.text;
      if (!dialogueId) {
        const prev = loadNpcMemory(npc.id);
        const greet = greetingFor(prev);
        recordMeeting(npc.id);
        if (greet) text = `${greet}\n\n${dlg.text}`;
        const entry = dbNpcs.find((x) => x.npc === npc);
        if (entry) refreshDbPlate(entry); // badge may have just changed
      }
      currentDialogueOptions = opts.length ? opts : null;
      handleDialogue({
        title: npc.name,
        text,
        options: opts.length ? opts : undefined,
      });
      if (!opts.length) setTimeout(() => setDialogue(null), 6000);
    }

    (async () => {
      try {
        const res = await fetch("/api/game/npcs");
        if (!res.ok) return;
        const list = await res.json();
        if (!Array.isArray(list)) return;
        const S = 300 / 2000,
          ox = 1000,
          oz = 1000,
          DX = 340;
        for (const npc of list) {
          if (!npc?.position) continue;
          const grp = new THREE.Group();
          const bodyMesh = new THREE.Mesh(
            new THREE.BoxGeometry(1, 3, 0.8),
            new THREE.MeshLambertMaterial({
              color: new THREE.Color(npc.color || "#f6e05e"),
            }),
          );
          bodyMesh.position.y = 1.5;
          grp.add(bodyMesh);
          const headMesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.5, 8, 8),
            new THREE.MeshLambertMaterial({ color: 0xffdbac }),
          );
          headMesh.position.y = 3.5;
          grp.add(headMesh);
          grp.add(
            makeTextSprite(
              "💬 " + (npc.name || "???"),
              npc.isHistorical ? "#ffd76e" : "#9fe8ff",
            ),
          );
          grp.position.set(
            (npc.position.x - ox) * S + DX,
            0,
            (npc.position.y - oz) * S,
          );
          scene.add(grp);
          dbNpcs.push({ mesh: grp, npc, near: false });
        }
        // returning players see who remembers them from across the street
        dbNpcs.forEach(refreshDbPlate);
        // and the region map knows where your people live
        regionDataRef.current.people = dbNpcs.map((d) => ({
          name: d.npc.name || "???",
          x: d.mesh.position.x,
          z: d.mesh.position.z,
          known: loadNpcMemory(d.npc.id).meetCount > 0,
        }));
        console.log(
          `db characters: ${dbNpcs.length} spawned in the east district (walk up to talk)`,
        );
      } catch (e) {
        console.warn("db npcs failed:", e);
      }
    })();

    // (NeuralCity is created once later — a duplicate here leaked 25
    // unmanaged buildings into the scene on every mount)

    // === CITY DATABASE ===
    let money = 500;
    cityDbRef.current = new CityDatabase();
    const player = playerId();
    const before = GameManager.peek(player);
    money = before?.money ?? cityDbRef.current.getProgress().money;
    const startedWith = money;
    if (before?.own) {
      tally = { ...NO_STATS, ...before.own };
      setOwn(tally);
    }
    moneyRef.current = money;
    // ... restore other progress ...

    // === STREET GRID ===
    trafficRef.current = new TrafficSystem(scene, worldSettings.traffic);
    const streetsGroup = trafficRef.current.drawStreets();
    scene.add(streetsGroup);

    // === CITY BLOCKS & PLOTS ===
    cityBlocksRef.current = generateCityBlocks(NUERNBERG_STREETS);
    console.log(`Generated ${cityBlocksRef.current.length} city blocks`);

    // Initialize buildings from plots (not random positions)
    cityBlocksRef.current.forEach((block) => {
      block.plots.forEach((plot) => {
        if (!osmEnabled && isInNoBuildZone(plot.position.x, plot.position.z)) {
          return;
        }
        // Check if we have a saved building for this plot
        const savedBuilding = cityDbRef.current?.getBuildingForPlot(plot.id);

        if (savedBuilding) {
          // Restore from database
          createBuildingAtPlot(plot, savedBuilding);
          plot.occupied = true;
        } else if (Math.random() < 0.6) {
          // Generate new building (60% chance per plot)
          const building = generateBuildingForPlot(plot, block.zone);
          createBuildingAtPlot(plot, building);
          cityDbRef.current?.addBuilding(building as any, plot.id);
          plot.occupied = true;
        }
      });
    });

    // === REAL WORLD DISTRICTS — OpenStreetMap made drivable ===
    // Fürth, Erlangen (MPI für die Physik des Lichts), Nürnberg Altstadt,
    // Berlin Mitte: real streets, real building footprints, connected by
    // the A73/A9 like in life. Physics exhibits live where they belong.
    const physicsWorld = {
      portals: null as PortalPair | null,
      doubleSlit: null as DoubleSlit | null,
    };
    regionDataRef.current.districts = [];
    regionDataRef.current.portals = null;
    const loadOsmDistricts = async () => {
      const built = await Promise.all(DISTRICTS.map(loadDistrict));
      if (stopped) return;
      let mpi: { x: number; z: number } | null = null;
      let berlin: { x: number; z: number } | null = null;
      for (const d of built) {
        if (!d) continue;
        scene.add(d.group);
        colliders.push(...d.colliders);
        if (d.def.id === "erlangen") {
          const hit = d.landmarks.find((l) =>
            l.name.includes("Physik des Lichts"),
          );
          mpi = hit ?? { x: d.def.offset.x, z: d.def.offset.z };
        }
        if (d.def.id === "berlin") {
          const hit = d.landmarks.find((l) => l.name.includes("Humboldt"));
          berlin = hit ?? { x: d.def.offset.x, z: d.def.offset.z };
        }
        console.log(
          `[districts] ${d.def.name}: ${d.json.streets.length} streets, ` +
            `${d.json.buildings.length} buildings — ${d.json.attribution}`,
        );
      }
      if (mpi && berlin) {
        // non-locality: spukhafte Fernwirkung between Erlangen and Berlin
        const portals = createEntangledPortals(
          { x: mpi.x + 14, z: mpi.z + 14 },
          { x: berlin.x + 14, z: berlin.z + 14 },
        );
        scene.add(portals.a);
        scene.add(portals.b);
        physicsWorld.portals = portals;
        // wave nature: a living double-slit at the institute of light
        const slit = createDoubleSlit({ x: mpi.x - 20, z: mpi.z + 10 });
        scene.add(slit.group);
        physicsWorld.doubleSlit = slit;
      }
      // hand the region to the map overlay — merge: the npc loader may
      // have already written `people` (the two loaders race)
      regionDataRef.current = {
        ...regionDataRef.current,
        districts: built.filter((d): d is BuiltDistrict => d !== null),
        portals:
          mpi && berlin
            ? {
                a: { x: mpi.x + 14, z: mpi.z + 14 },
                b: { x: berlin.x + 14, z: berlin.z + 14 },
              }
            : null,
      };
    };
    if (osmEnabled) {
      scene.add(buildConnectors());
      void loadOsmDistricts();
    }

    // === WAYPOINT BEACON — set from the region map, visible across the world
    const waypointBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xffd54a,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const waypointBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 400, 12, 1, true),
      waypointBeaconMat,
    );
    waypointBeacon.position.y = 200;
    waypointBeacon.visible = false;
    scene.add(waypointBeacon);
    setWaypointFnRef.current = (x: number, z: number) => {
      waypointRef.current = { x, z };
      waypointBeacon.position.set(x, 200, z);
      waypointBeacon.visible = true;
    };

    const manager = new GameManager();
    gameManagerRef.current = manager;
    let savedTimer = 0;
    manager.onSaved = () => {
      if (stopped) return;
      setSaved(true);
      window.clearTimeout(savedTimer);
      savedTimer = window.setTimeout(() => setSaved(false), 1600);
    };

    (async () => {
      // Load saved game (or create new)
      const { progress } = await manager.loadGame(player);
      if (stopped) return;

      // Restore player state
      const gold = goldFromBelow();
      if (gold) {
        manager.updateMoney(gold);
        void manager.saveGame();
      }
      // Whatever you earned while this was loading counts too.
      money = Math.max(0, progress.money + moneyRef.current - startedWith);
      moneyRef.current = money;
      setStats((s) => ({ ...s, money }));
      health = progress.health > 0 ? progress.health : 100;
      wantedLevel = progress.wantedLevel;

      // Place NPCs based on lessons
      const lessons = getAllLessons();
      lessons.forEach((lesson) => {
        // Create mission marker at lesson location
        const marker = createLessonMarker(lesson);
        const done = progress.learning[
          lesson.subject
        ].lessonsCompleted.includes(lesson.id);
        if (!done) scene.add(marker);
        markers.push({
          mesh: marker,
          id: lesson.id,
          name: lesson.titleDe,
          active: !done,
          lesson: lesson,
        });
      });

      // (the animate loop points the waypoint beacon at the first active
      // mission once these markers land — see initialBeaconSet)

      // Helper to create lesson markers
      function createLessonMarker(lesson: Lesson): THREE.Group {
        const marker = new THREE.Group();

        const colors: Record<string, number> = {
          physics: 0x00aaff,
          math: 0x00ff00,
          finance: 0xffcc00,
          health: 0xff6666,
          spiritual: 0xffffff,
        };

        const halo = new THREE.Mesh(
          new THREE.CylinderGeometry(3, 3, 4, 16, 1, true),
          new THREE.MeshBasicMaterial({
            color: colors[lesson.subject] || 0xffffff,
            transparent: true,
            opacity: 0.5,
            side: THREE.DoubleSide,
          }),
        );
        halo.position.y = 2;
        marker.add(halo);

        marker.position.set(lesson.location.x, 0, lesson.location.z);

        return marker;
      }
    })();

    // Helper function to create building mesh at a plot
    function createBuildingAtPlot(plot: BuildingPlot, buildingData: any) {
      const group = new THREE.Group();

      // Building size based on plot
      const w = plot.size.w - 2;
      const d = plot.size.d - 2;
      const h = 10 + Math.random() * 10;

      // Main building
      const bodyGeo = new THREE.BoxGeometry(w, h, d);
      const bodyMat = new THREE.MeshLambertMaterial({
        color: buildingData.color || 0x888888,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = h / 2;
      body.castShadow = true;
      group.add(body);

      // Sign
      if (buildingData.signs && buildingData.signs[0]) {
        const signText = buildingData.signs[0].text || buildingData.name;
        const signGeo = new THREE.PlaneGeometry(w - 1, 2);
        const signTex = createTextTexture(signText, "#ffffff", "#222222", 32);
        const signMat = new THREE.MeshBasicMaterial({
          map: signTex,
          transparent: true,
        });
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(0, h - 2, d / 2 + 0.1);
        group.add(sign);
      }

      // Position and rotate to face street
      group.position.set(plot.position.x, 0, plot.position.z);
      group.rotation.y = plot.rotation;

      scene.add(group);

      // Collider
      const collider = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
      collider.position.set(plot.position.x, h / 2, plot.position.z);
      collider.visible = false;
      collider.userData = { width: w, depth: d, buildingId: buildingData.id };
      colliders.push(collider);
    }

    // The old ROADS-based pavement renderer was retired: this codebase
    // had two independent road networks (ROADS here, NUERNBERG_STREETS for
    // traffic AI) that were never reconciled, so anything placed clear of
    // one still straddled the other. TrafficSystem.drawStreets() (called
    // above) is now the single source of pavement, for both rendering and
    // collision-avoidance.

    // Generate building data for a plot
    function generateBuildingForPlot(
      plot: BuildingPlot,
      zoneName: string,
    ): Building {
      // Generate building data based on zone without calling private methods
      const zonePresets: Record<
        string,
        {
          type: Building["type"];
          color: number;
          name: string;
          description: string;
          signText: string;
        }
      > = {
        Innenstadt: {
          type: "business",
          color: 0x777777,
          name: "City Boutique",
          description: "Feine Mode im Herzen der Stadt.",
          signText: "SALE",
        },
        Südstadt: {
          type: "house",
          color: 0x996633,
          name: "Wohnhaus",
          description: "Gemütliches Mehrfamilienhaus.",
          signText: "ZU VERMIETEN",
        },
        Gostenhof: {
          type: "business",
          color: 0x335577,
          name: "Kultur Café",
          description: "Treffpunkt für Künstler und Studenten.",
          signText: "KAFFEE",
        },
        "Industriegebiet Hafen": {
          type: "business",
          color: 0x555555,
          name: "Lagerhalle",
          description: "Große Halle für Warenumschlag.",
          signText: "LOGISTIK",
        },
        "Wöhrder See": {
          type: "landmark",
          color: 0x228b22,
          name: "Seeblick",
          description: "Grüne Anlage mit Blick auf den See.",
          signText: "RUHEZONE",
        },
        Erlenstegen: {
          type: "house",
          color: 0xc0a080,
          name: "Villa",
          description: "Exklusive Wohnlage.",
          signText: "PRIVAT",
        },
        // Generic/GTA-style areas
        Downtown: {
          type: "business",
          color: 0x666666,
          name: "Office Block",
          description: "Corporate offices and shops.",
          signText: "LEASE",
        },
        Vinewood: {
          type: "business",
          color: 0xaa8844,
          name: "Studio Loft",
          description: "Home of dreams and schemes.",
          signText: "OPEN",
        },
        "Industrial District": {
          type: "business",
          color: 0x444444,
          name: "Factory",
          description: "Hard work, harder people.",
          signText: "WARES",
        },
        "Santa Maria Beach": {
          type: "entertainment",
          color: 0x3399ff,
          name: "Beach Shop",
          description: "Sun, sand, and secrets.",
          signText: "SURF",
        },
        "El Corona": {
          type: "house",
          color: 0x996666,
          name: "Barrio Casa",
          description: "Family first.",
          signText: "CASA",
        },
        "Grove Street": {
          type: "house",
          color: 0x008800,
          name: "Grove Home",
          description: "Home. At least it was before...",
          signText: "HOME",
        },
      };

      const preset = zonePresets[zoneName] || {
        type: "business",
        color: 0x888888,
        name: "Geschäft",
        description: "Ein lokales Geschäft",
        signText: "OFFEN",
      };

      return {
        id: `bld_${plot.id}`,
        type: preset.type,
        name: preset.name,
        description: preset.description,
        signs: [
          {
            text: preset.signText,
            position: "front",
            color: "#fff",
            bgColor: "#333",
          },
        ],
        position: plot.position,
        size: { w: plot.size.w, h: 12, d: plot.size.d },
        color: preset.color,
        generated: false,
      };
    }

    // In useEffect, after scene setup:
    interiorRef.current = new InteriorSystem(
      scene,
      process.env.UPSTASH_REDIS_REST_URL || "",
      process.env.UPSTASH_REDIS_REST_TOKEN || "",
    );

    // In useEffect after scene setup:
    neuralCityRef.current = new NeuralCity(scene);

    // === PROCEDURAL CITY ===
    cityRef.current = new ProceduralCity(scene, colliders, interactables);

    // ✅ FIXED - check before calling:
    const suedstadt = cityRef.current
      .getZones()
      .find((z) => z.name === "Südstadt");
    if (suedstadt) {
      cityRef.current.generateZoneBuildings(suedstadt, 4);
    }

    const innenstadt = cityRef.current
      .getZones()
      .find((z) => z.name === "Innenstadt");
    if (innenstadt) {
      cityRef.current.generateZoneBuildings(innenstadt, 5);
    }

    const gostenhof = cityRef.current
      .getZones()
      .find((z) => z.name === "Gostenhof");
    if (gostenhof) {
      cityRef.current.generateZoneBuildings(gostenhof, 3);
    }

    // === PLAYER CAR ===
    const carGroup = new THREE.Group();
    const carBody = new THREE.Mesh(
      new THREE.BoxGeometry(4, 2, 8),
      new THREE.MeshLambertMaterial({ color: 0x3366ff }),
    );
    carBody.position.y = 1.5;
    carBody.castShadow = true;
    carGroup.add(carBody);

    const carTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.5, 4),
      new THREE.MeshLambertMaterial({ color: 0xeeeeee }),
    );
    carTop.position.set(0, 2.75, -0.5);
    carTop.castShadow = true;
    carGroup.add(carTop);

    let activeCar = carGroup;

    [
      [-2, 0.8, 2.5],
      [2, 0.8, 2.5],
      [-2, 0.8, -2.5],
      [2, 0.8, -2.5],
    ].forEach((pos) => {
      const w = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 0.8, 0.6, 16),
        new THREE.MeshLambertMaterial({ color: 0x111111 }),
      );
      w.rotation.z = Math.PI / 2;
      w.position.set(pos[0], pos[1], pos[2]);
      carGroup.add(w);
    });
    // Keep the stable gameplay group, but replace its loading silhouette with
    // the downloaded Kenney model as soon as the GLB is ready.
    void mountKenneyCar(carGroup, "sedan-sports", {
      targetLength: 8,
      fallback: [...carGroup.children],
    });
    // Your car waits at the curb beside the spawn, not on top of you —
    // parked parallel like everything else on this street.
    carGroup.position.set(
      worldSpawn.position.x + PLAYER_CAR_OFFSET.x,
      0,
      worldSpawn.position.z + PLAYER_CAR_OFFSET.z,
    );
    carGroup.rotation.y = 0; // nose north, along the curb line
    carGroup.scale.setScalar(worldSettings.vehicleScale);
    scene.add(carGroup);

    // === THE HOOD: parked cars at spawn (GTA SA Grove Street energy) ===
    // A neat parallel-parked row on the east curb. Safe, familiar, cozy —
    // walk up to any of them and press Enter. They're neighborhood cars:
    // taking one raises no stars.
    const makeParkedCar = (color: number): THREE.Group => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(4, 2, 8),
        new THREE.MeshLambertMaterial({ color }),
      );
      body.position.y = 1.5;
      body.castShadow = true;
      g.add(body);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.5, 4),
        new THREE.MeshLambertMaterial({ color: 0xdddddd }),
      );
      top.position.set(0, 2.75, -0.5);
      top.castShadow = true;
      g.add(top);
      [
        [-2, 0.8, 2.5],
        [2, 0.8, 2.5],
        [-2, 0.8, -2.5],
        [2, 0.8, -2.5],
      ].forEach((pos) => {
        const w = new THREE.Mesh(
          new THREE.CylinderGeometry(0.8, 0.8, 0.6, 16),
          new THREE.MeshLambertMaterial({ color: 0x111111 }),
        );
        w.rotation.z = Math.PI / 2;
        w.position.set(pos[0], pos[1], pos[2]);
        g.add(w);
      });
      return g;
    };

    const parkedCars: THREE.Group[] = [];
    // OSM uses two measured curb spaces; the curated courtyard keeps its row.
    const parkedSpots = osmEnabled ? OSM_PARKED_SPOTS : CURATED_PARKED_SPOTS;
    for (const [px, pz, color, model] of parkedSpots) {
      const parked = makeParkedCar(color);
      void mountKenneyCar(parked, model, {
        targetLength: 8,
        fallback: [...parked.children],
      });
      parked.position.set(
        worldSpawn.position.x + px,
        0,
        worldSpawn.position.z + pz,
      );
      parked.rotation.y = 0;
      parked.scale.setScalar(worldSettings.vehicleScale);
      scene.add(parked);
      parkedCars.push(parked);
    }

    // The handmade courtyard is the default; OSM has its own real spawn.
    if (!osmEnabled) {
      // A compact home courtyard: enough visual structure to feel inhabited
      // without turning the spawn into another obstacle course.
      const homeCourt = new THREE.Group();
      homeCourt.position.set(
        worldSpawn.position.x + 7,
        0.12,
        worldSpawn.position.z,
      );
      const courtPaving = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 34),
        new THREE.MeshBasicMaterial({ color: 0x77736a }),
      );
      courtPaving.rotation.x = -Math.PI / 2;
      courtPaving.receiveShadow = true;
      homeCourt.add(courtPaving);
      const seamMat = new THREE.MeshBasicMaterial({ color: 0x625f59 });
      for (let z = -14; z <= 14; z += 4) {
        const seam = new THREE.Mesh(
          new THREE.PlaneGeometry(23.5, 0.08),
          seamMat,
        );
        seam.rotation.x = -Math.PI / 2;
        seam.position.set(0, 0.012, z);
        homeCourt.add(seam);
      }
      for (let x = -10; x <= 10; x += 4) {
        const seam = new THREE.Mesh(
          new THREE.PlaneGeometry(0.08, 33.5),
          seamMat,
        );
        seam.rotation.x = -Math.PI / 2;
        seam.position.set(x, 0.013, 0);
        homeCourt.add(seam);
      }

      const makePlanter = (x: number, z: number) => {
        const planter = new THREE.Group();
        planter.position.set(x, 0, z);
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 0.65, 1.6),
          new THREE.MeshLambertMaterial({ color: 0x59463a }),
        );
        box.position.y = 0.32;
        planter.add(box);
        for (let i = -1; i <= 1; i++) {
          const shrub = new THREE.Mesh(
            new THREE.SphereGeometry(0.62, 7, 5),
            new THREE.MeshLambertMaterial({ color: 0x3f6b3d }),
          );
          shrub.position.set(i * 1.05, 0.9, 0);
          planter.add(shrub);
        }
        homeCourt.add(planter);
      };
      makePlanter(-9.5, -13.5);
      makePlanter(9.5, 13.5);

      const bench = new THREE.Group();
      const benchSeat = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.35, 1.2),
        new THREE.MeshLambertMaterial({ color: 0x7a4b2b }),
      );
      benchSeat.position.y = 1.05;
      bench.add(benchSeat);
      const benchBack = benchSeat.clone();
      benchBack.scale.set(1, 2.2, 0.35);
      benchBack.position.set(0, 1.8, 0.5);
      bench.add(benchBack);
      [-1.8, 1.8].forEach((x) => {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.3, 1, 0.8),
          new THREE.MeshLambertMaterial({ color: 0x262626 }),
        );
        leg.position.set(x, 0.5, 0);
        bench.add(leg);
      });
      bench.position.set(10.4, 0, 0);
      bench.rotation.y = Math.PI / 2;
      homeCourt.add(bench);

      [-8.5, 8.5].forEach((x) => {
        const lamp = new THREE.Group();
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.18, 5.5, 8),
          new THREE.MeshLambertMaterial({ color: 0x252525 }),
        );
        pole.position.y = 2.75;
        lamp.add(pole);
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.38, 8, 6),
          new THREE.MeshStandardMaterial({
            color: 0xffdf9b,
            emissive: 0xffb347,
            emissiveIntensity: 1.5,
          }),
        );
        bulb.position.y = 5.6;
        lamp.add(bulb);
        const glow = new THREE.PointLight(0xffc46b, 0.8, 20, 2);
        glow.position.y = 5.4;
        lamp.add(glow);
        lamp.position.set(x, 0, x < 0 ? -11 : 11);
        homeCourt.add(lamp);
      });

      const facadeColors = [0xa85743, 0xd0a55e, 0x668f8a, 0x9b7067];
      [-12, -4, 4, 12].forEach((z, index) => {
        const house = new THREE.Group();
        const height = 8.5 + (index % 2) * 1.2;
        const shell = new THREE.Mesh(
          new THREE.BoxGeometry(7, height, 7.2),
          new THREE.MeshLambertMaterial({ color: facadeColors[index] }),
        );
        shell.position.y = height / 2;
        shell.castShadow = true;
        shell.receiveShadow = true;
        house.add(shell);

        const door = new THREE.Mesh(
          new THREE.PlaneGeometry(1.4, 2.8),
          new THREE.MeshBasicMaterial({ color: 0x2d2521 }),
        );
        door.rotation.y = -Math.PI / 2;
        door.position.set(-3.61, 1.4, 1.8);
        house.add(door);

        [-1.8, 1.7].forEach((windowZ) => {
          [3.1, 6.1].forEach((windowY) => {
            if (windowY > height - 1) return;
            const window = new THREE.Mesh(
              new THREE.PlaneGeometry(1.45, 1.25),
              new THREE.MeshBasicMaterial({ color: 0x9fd4de }),
            );
            window.rotation.y = -Math.PI / 2;
            window.position.set(-3.62, windowY, windowZ);
            house.add(window);
          });
        });

        const cornice = new THREE.Mesh(
          new THREE.BoxGeometry(7.4, 0.28, 7.5),
          new THREE.MeshLambertMaterial({ color: 0xe1d7c7 }),
        );
        cornice.position.y = height;
        house.add(cornice);
        house.position.set(15.5, 0, z);
        homeCourt.add(house);

        const proxy = new THREE.Mesh(new THREE.BoxGeometry(7, height, 7.2));
        proxy.position.set(
          homeCourt.position.x + house.position.x,
          height / 2,
          homeCourt.position.z + house.position.z,
        );
        proxy.visible = false;
        proxy.userData = { width: 7, depth: 7.2 };
        colliders.push(proxy);
      });
      scene.add(homeCourt);
    }

    // === PLAYER ON FOOT ===
    const playerGroup = new THREE.Group();
    // Also set player spawn:
    playerGroup.position.set(0, 0, 125);

    playerGroup.position.set(
      worldSpawn.position.x,
      0,
      worldSpawn.position.z + 5,
    );

    camera.position.set(worldSpawn.position.x, 20, worldSpawn.position.z + 30);
    camera.lookAt(worldSpawn.position.x, 0, worldSpawn.position.z);

    const pBody = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.62, 2.2, 4, 12),
      new THREE.MeshLambertMaterial({ color: 0xf4f1ea }),
    );
    pBody.position.y = 1.75;
    playerGroup.add(pBody);

    const pHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0x8d5524 }),
    );
    pHead.position.y = 4;
    playerGroup.add(pHead);
    playerGroup.scale.setScalar(worldSettings.playerScale);
    playerGroup.visible = false;
    scene.add(playerGroup);

    if (osmEnabled) {
      const neonGrid = new NeonGridWorld({
        scene,
        colliders,
        onChange: setNeonGridHud,
        onEvent: (event) => {
          showNotification(
            event.type === "complete"
              ? "mission"
              : event.type === "info"
                ? "hint"
                : "zone",
            event.title,
            event.detail,
            4500,
          );
          if (event.reward) {
            handleReward(event.reward, event.respect ?? 0);
            setStats((current) => ({
              ...current,
              mission: current.mission + 1,
            }));
          }
        },
      });
      neonGridRef.current = neonGrid;
    }

    type AirplaneRuntime = {
      mesh: THREE.Group;
      centerX: number;
      centerZ: number;
      radius: number;
      altitude: number;
      speed: number;
      phase: number;
      propeller?: THREE.Mesh;
    };

    function createAirplane(
      color: number,
      centerX: number,
      centerZ: number,
      radius: number,
      altitude: number,
      speed: number,
      phase = 0,
      propeller = false,
    ): AirplaneRuntime {
      const group = new THREE.Group();

      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, 8, 10),
        new THREE.MeshLambertMaterial({ color }),
      );
      body.rotation.z = Math.PI / 2;
      group.add(body);

      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.6, 10),
        new THREE.MeshLambertMaterial({ color: 0xf5f5f5 }),
      );
      nose.rotation.z = -Math.PI / 2;
      nose.position.x = 4.25;
      group.add(nose);

      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.06, 4.6),
        new THREE.MeshLambertMaterial({ color: 0xdfe8f0 }),
      );
      wing.position.y = 0.05;
      group.add(wing);

      const tailWing = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.08, 1.6),
        new THREE.MeshLambertMaterial({ color: 0xdfe8f0 }),
      );
      tailWing.position.set(-3.5, 0.45, 0);
      group.add(tailWing);

      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 1.1, 0.9),
        new THREE.MeshLambertMaterial({ color: 0xeaeaea }),
      );
      fin.position.set(-3.5, 0.8, 0);
      group.add(fin);

      const windowBand = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 0.16, 0.18),
        new THREE.MeshBasicMaterial({ color: 0x1f4b66 }),
      );
      windowBand.position.set(0.5, 0.22, 0.55);
      group.add(windowBand);

      let propellerMesh: THREE.Mesh | undefined;
      if (propeller) {
        const spinner = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.3, 8),
          new THREE.MeshBasicMaterial({ color: 0x222222 }),
        );
        spinner.rotation.z = Math.PI / 2;
        spinner.position.set(4.8, 0, 0);
        group.add(spinner);
        propellerMesh = spinner;
      }

      group.position.set(centerX + radius, altitude, centerZ);
      scene.add(group);

      return {
        mesh: group,
        centerX,
        centerZ,
        radius,
        altitude,
        speed,
        phase,
        propeller: propellerMesh,
      };
    }

    const airplanes: AirplaneRuntime[] = [
      createAirplane(0xffffff, 0, 0, 220, 155, 0.18, 0),
      createAirplane(0xffcc66, -140, 95, 170, 95, 0.24, Math.PI / 2, true),
    ];

    // === CRASH DAMAGE — sparks + a visible dent, not just a speed penalty ===
    type ImpactSpark = {
      mesh: THREE.Mesh;
      velocity: THREE.Vector3;
      life: number;
    };
    const impactSparks: ImpactSpark[] = [];
    function spawnImpactSparks(
      x: number,
      y: number,
      z: number,
      count = 8,
      color = 0xffaa33,
    ) {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.16, 0.16),
          new THREE.MeshBasicMaterial({ color }),
        );
        m.position.set(x, y, z);
        scene.add(m);
        impactSparks.push({
          mesh: m,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 0.55,
            Math.random() * 0.35 + 0.15,
            (Math.random() - 0.5) * 0.55,
          ),
          life: 16 + Math.random() * 10,
        });
      }
    }

    // Darkens whatever materials a vehicle mesh happens to have — works for
    // the player's car, any traffic vehicle type, and police cars alike,
    // without needing to know each one's internal mesh structure.
    function applyVehicleDamage(vehicleMesh: THREE.Object3D, amount: number) {
      const dmg = Math.min(1, (vehicleMesh.userData.damage || 0) + amount);
      vehicleMesh.userData.damage = dmg;
      vehicleMesh.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material)
          ? child.material
          : [child.material];
        for (const mat of mats) {
          const m = mat as THREE.MeshLambertMaterial;
          if (!m || !("color" in m)) continue;
          if (m.userData.origColor === undefined) {
            m.userData.origColor = m.color.getHex();
          }
          const orig = new THREE.Color(m.userData.origColor);
          m.color.copy(orig).lerp(new THREE.Color(0x100b06), dmg * 0.65);
        }
      });
      const squish = 1 - dmg * 0.08;
      vehicleMesh.scale.set(squish, 1, squish);
    }

    type MoneyDrop = {
      mesh: THREE.Group;
      velocity: THREE.Vector3;
      amount: number;
      life: number;
    };
    const moneyDrops: MoneyDrop[] = [];

    function spawnMoneyDrop(
      x: number,
      z: number,
      amount: number,
      impulse = new THREE.Vector3(),
    ) {
      const group = new THREE.Group();
      const coin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 0.1, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffd34d,
          emissive: 0x553300,
          emissiveIntensity: 0.25,
          metalness: 0.35,
          roughness: 0.4,
        }),
      );
      coin.rotation.x = Math.PI / 2;
      group.add(coin);

      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(0.75, 16),
        new THREE.MeshBasicMaterial({
          color: 0xffee88,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        }),
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = -0.04;
      group.add(glow);

      group.position.set(x, 2.2, z);
      scene.add(group);
      moneyDrops.push({
        mesh: group,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.12 + impulse.x,
          0.16 + Math.random() * 0.12 + impulse.y,
          (Math.random() - 0.5) * 0.12 + impulse.z,
        ),
        amount,
        life: 240 + Math.floor(Math.random() * 180),
      });
    }

    /** Whatever you carried out of the cave is paid out once. */
    function goldFromBelow() {
      try {
        const gold = Math.floor(Number(localStorage.getItem(FOUND))) || 0;
        localStorage.removeItem(FOUND);
        if (gold <= 0) return 0;
        showNotification("money", `$${gold}`, "Gold from the mountain", 5000);
        return gold;
      } catch {
        return 0;
      }
    }

    function collectMoneyDrop(index: number) {
      const drop = moneyDrops[index];
      if (!drop) return;
      money += drop.amount;
      moneyRef.current = money;
      scene.remove(drop.mesh);
      moneyDrops.splice(index, 1);
      setStats((s) => ({ ...s, money }));
      showNotification(
        "money",
        `€${drop.amount}`,
        "Loose cash recovered",
        2200,
      );
    }

    function sendPedestrianAway(
      ped: {
        mesh: THREE.Group;
        targetX: number;
        targetZ: number;
        state: "walking" | "idle" | "fleeing";
        idleTimer: number;
      },
      source: THREE.Vector3,
    ) {
      const away = ped.mesh.position.clone().sub(source);
      away.y = 0;
      if (away.lengthSq() < 0.001) {
        away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      }
      away.normalize();
      ped.targetX = ped.mesh.position.x + away.x * 12;
      ped.targetZ = ped.mesh.position.z + away.z * 12;
      ped.state = "walking";
      ped.idleTimer = 0;
    }

    // Pedestrians mostly keep walking through their own neighborhood instead
    // of teleport-targeting a random street across the whole map — the rule
    // real people follow: stay on the block, occasionally turn a corner.
    function getRandomSidewalkPoint(from?: { x: number; z: number }) {
      let pool = NUERNBERG_STREETS;
      if (from && Math.random() < 0.82) {
        const nearby = NUERNBERG_STREETS.filter((street) => {
          const mx = (street.start.x + street.end.x) / 2;
          const mz = (street.start.z + street.end.z) / 2;
          return Math.hypot(mx - from.x, mz - from.z) < 90;
        });
        if (nearby.length > 0) pool = nearby;
      }
      const road = pool[Math.floor(Math.random() * pool.length)];
      const t = Math.random();
      const side = Math.random() > 0.5 ? 1 : -1;
      const dx = road.end.x - road.start.x;
      const dz = road.end.z - road.start.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const sidewalkOffset = road.width / 2 + 6 + Math.random() * 4;
      return {
        x: road.start.x + dx * t + nx * sidewalkOffset * side,
        z: road.start.z + dz * t + nz * sidewalkOffset * side,
      };
    }

    type ModelZoneRuntime = ModelZoneDefinition & {
      mesh: THREE.Group;
      near: boolean;
    };

    function createModelZone(zone: ModelZoneDefinition): ModelZoneRuntime {
      const group = new THREE.Group();
      group.position.set(zone.position[0], zone.position[1], zone.position[2]);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(5.5, 0.16, 8, 72),
        new THREE.MeshBasicMaterial({
          color: zone.color,
          transparent: true,
          opacity: 0.9,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.18;
      group.add(ring);

      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(5.5, 5.5, 0.16, 48, 1, true),
        new THREE.MeshBasicMaterial({
          color: zone.color,
          transparent: true,
          opacity: 0.12,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      floor.position.y = 0.1;
      group.add(floor);

      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.35, 1),
        new THREE.MeshStandardMaterial({
          color: zone.color,
          emissive: zone.color,
          emissiveIntensity: 0.85,
          roughness: 0.35,
        }),
      );
      core.position.y = 2.2;
      group.add(core);

      const label = makeTextSprite("MODEL " + zone.label, "#eaf6ff");
      label.position.y = 5.8;
      group.add(label);

      const light = new THREE.PointLight(zone.color, 1.15, 24);
      light.position.y = 4;
      group.add(light);

      scene.add(group);
      return { ...zone, mesh: group, near: false };
    }

    const modelZones = MODEL_ZONES.map(createModelZone);

    type NcaStationRuntime = {
      mesh: THREE.Group;
      near: boolean;
    };

    function createNcaStation(
      position: [number, number, number],
    ): NcaStationRuntime {
      const group = new THREE.Group();
      group.position.set(position[0], position[1], position[2]);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.2, 0.25, 40, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x66ffee,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      base.position.y = 0.12;
      group.add(base);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.1, 0.18, 8, 64),
        new THREE.MeshBasicMaterial({
          color: 0x66ffee,
          transparent: true,
          opacity: 0.9,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22;
      group.add(ring);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.15, 1),
        new THREE.MeshStandardMaterial({
          color: 0x66ffee,
          emissive: 0x66ffee,
          emissiveIntensity: 1,
          roughness: 0.25,
        }),
      );
      core.position.y = 2;
      group.add(core);

      const label = makeTextSprite("NCA LAB", "#dff7ff");
      label.position.y = 5.4;
      group.add(label);

      const hint = makeTextSprite("press E to wake", "#9fe8ff");
      hint.position.y = 3.7;
      group.add(hint);

      const light = new THREE.PointLight(0x66ffee, 1.2, 26);
      light.position.y = 4;
      group.add(light);

      scene.add(group);
      return { mesh: group, near: false };
    }

    const ncaStations = [createNcaStation([58, 0, 188])];

    // The well: a way down into the Undercity, open to feet and wheels.
    const well = new THREE.Group();
    well.position.set(worldSpawn.position.x + 1, 0, worldSpawn.position.z + 29);
    {
      const stone = new THREE.MeshLambertMaterial({ color: 0xb9aec9 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(2, 1.1 + (i % 3) * 0.25, 1.3),
          stone,
        );
        block.position.set(Math.cos(a) * 5, 0.6, Math.sin(a) * 5);
        block.rotation.y = -a + Math.PI / 2;
        block.castShadow = true;
        well.add(block);
      }
      const deep = new THREE.Mesh(
        new THREE.CircleGeometry(4.6, 32).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x2b1650 }),
      );
      deep.position.y = 0.35;
      well.add(deep);
      [0xb88cff, 0x7fd4ff, 0xffd98a].forEach((color, i) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(3.6 - i * 0.8, 0.16, 8, 40),
          new THREE.MeshBasicMaterial({ color }),
        );
        ring.position.y = 4.6;
        ring.userData.turns = 0.5 + i * 0.35;
        well.add(ring);
      });
      const sign = makeTextSprite("UNDERCITY", "#f3ecff");
      sign.position.y = 9.6;
      well.add(sign);
    }
    scene.add(well);
    let wellNear = false;

    // Everybody arrives somewhere. Here it is the airport.
    const airport = osmEnabled ? null : createAirport(makeTextSprite);
    if (airport) {
      scene.add(airport.group);
      airport.group.updateMatrixWorld(true);
      colliders.push(...airport.colliders);
    }
    let gateNear = false;

    function modelZoneIsActive(zone: ModelZoneDefinition) {
      const config = readActiveGameModelConfig();
      const temperature =
        typeof config.temperature === "number" ? config.temperature : 0.2;
      return (
        config.model === zone.model &&
        config.providerName === zone.providerName &&
        Math.abs(temperature - zone.temperature) < 0.01
      );
    }

    function activateModelZone(zone: ModelZoneDefinition) {
      useAppConfig.getState().update((config) => {
        config.modelConfig.model = zone.model;
        config.modelConfig.providerName = zone.providerName;
        config.modelConfig.temperature = zone.temperature;
      });

      try {
        useChatStore.getState().updateCurrentSession((session) => {
          session.mask.modelConfig.model = zone.model;
          session.mask.modelConfig.providerName = zone.providerName;
          session.mask.modelConfig.temperature = zone.temperature;
          session.mask.syncGlobalConfig = false;
        });
      } catch (error) {
        console.warn("game model switch failed:", error);
      }

      mind.weather = null;
      const snapshot = makeGameModelSnapshot();
      setWeather(snapshot.weather);
      setModelHud((prev) =>
        sameModelSnapshot(prev, snapshot) ? prev : snapshot,
      );
      showNotification(
        "zone",
        "MODEL " + zone.label,
        `${zone.providerName} · ${zone.subtitle}`,
        3500,
      );
    }

    // === GUN LASER ===
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -50),
    ]);
    const laser = new THREE.Line(
      laserGeo,
      new THREE.LineBasicMaterial({ color: 0xff0000 }),
    );
    laser.visible = false;
    scene.add(laser);

    // === STORY NPCs ===
    interface StoryNPC {
      mesh: THREE.Group;
      id: string;
      character: (typeof CHARACTERS)[keyof typeof CHARACTERS];
      state: string;
      followingPlayer: boolean;
    }
    const storyNPCs: StoryNPC[] = [];
    // walk-up-to-talk state — mirrors dbNpcs' `near` flag pattern
    const storyNpcNear = new Set<string>();
    const pedNear = new WeakSet<object>();

    // Father Martinez at church
    const pastorGroup = new THREE.Group();
    const pastorBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 4, 0.8),
      new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
    );
    pastorBody.position.y = 2;
    pastorGroup.add(pastorBody);
    const pastorHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xffdbac }),
    );
    pastorHead.position.y = 4.5;
    pastorGroup.add(pastorHead);
    // White collar
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.3, 0.5),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
    );
    collar.position.y = 3.8;
    pastorGroup.add(collar);
    pastorGroup.position.set(-120, 0, 25); // Inside church near altar
    scene.add(pastorGroup);

    storyNPCs.push({
      mesh: pastorGroup,
      id: "FATHER_MARTINEZ",
      character: CHARACTERS.FATHER_MARTINEZ,
      state: "idle",
      followingPlayer: false,
    });

    // Maria at salon (downtown)
    const mariaGroup = new THREE.Group();
    const mariaBody = new THREE.Mesh(
      new THREE.BoxGeometry(1, 3.2, 0.7),
      new THREE.MeshLambertMaterial({ color: 0xff1493 }),
    );
    mariaBody.position.y = 1.6;
    mariaGroup.add(mariaBody);
    const mariaHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xdeb887 }),
    );
    mariaHead.position.y = 3.6;
    mariaGroup.add(mariaHead);
    // Hair
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
    );
    hair.position.set(0, 3.7, -0.1);
    hair.scale.set(1, 1.2, 1);
    mariaGroup.add(hair);
    mariaGroup.position.set(0, 0, -100);
    scene.add(mariaGroup);

    storyNPCs.push({
      mesh: mariaGroup,
      id: "MARIA",
      character: CHARACTERS.MARIA,
      state: "idle",
      followingPlayer: false,
    });

    // The Thief (Slick) near docks
    const thiefGroup = new THREE.Group();
    const thiefBody = new THREE.Mesh(
      new THREE.BoxGeometry(1, 3, 0.8),
      new THREE.MeshLambertMaterial({ color: 0x000000 }),
    );
    thiefBody.position.y = 1.5;
    thiefGroup.add(thiefBody);
    const thiefHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0x8d7b68 }),
    );
    thiefHead.position.y = 3.5;
    thiefGroup.add(thiefHead);
    // Beanie
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x333333 }),
    );
    beanie.position.y = 3.8;
    thiefGroup.add(beanie);
    thiefGroup.position.set(150, 0, 150); // Docks area
    scene.add(thiefGroup);

    storyNPCs.push({
      mesh: thiefGroup,
      id: "THE_THIEF",
      character: CHARACTERS.THE_THIEF,
      state: "idle",
      followingPlayer: false,
    });

    // OG Loc at Grove Street
    const ogLocGroup = new THREE.Group();
    const ogLocBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 3, 0.8),
      new THREE.MeshLambertMaterial({ color: 0x00aa00 }),
    );
    ogLocBody.position.y = 1.5;
    ogLocGroup.add(ogLocBody);
    const ogLocHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0x8d5524 }),
    );
    ogLocHead.position.y = 3.5;
    ogLocGroup.add(ogLocHead);
    // Bandana
    const bandana = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.2, 0.9),
      new THREE.MeshLambertMaterial({ color: 0x00ff00 }),
    );
    bandana.position.y = 3.8;
    ogLocGroup.add(bandana);
    ogLocGroup.position.set(
      worldSpawn.position.x - 12,
      0,
      worldSpawn.position.z + 13,
    );
    scene.add(ogLocGroup);

    storyNPCs.push({
      mesh: ogLocGroup,
      id: "OG_LOC",
      character: CHARACTERS.OG_LOC,
      state: "idle",
      followingPlayer: false,
    });

    // Professor Weber - near Innenstadt (university area)
    const professorGroup = new THREE.Group();
    const profBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 3.5, 0.8),
      new THREE.MeshLambertMaterial({ color: 0x3d2314 }), // Brown jacket
    );
    profBody.position.y = 1.75;
    professorGroup.add(profBody);
    const profHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xffdbac }),
    );
    profHead.position.y = 3.8;
    professorGroup.add(profHead);
    // Glasses
    const glasses = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.15, 0.1),
      new THREE.MeshLambertMaterial({ color: 0x111111 }),
    );
    glasses.position.set(0, 3.9, 0.5);
    professorGroup.add(glasses);
    professorGroup.position.set(50, 0, -80); // Near Innenstadt
    scene.add(professorGroup);

    storyNPCs.push({
      mesh: professorGroup,
      id: "PROFESSOR_WEBER",
      character: CHARACTERS.PROFESSOR_WEBER || EDUCATIONAL_NPCS.PROFESSOR_WEBER,
      state: "idle",
      followingPlayer: false,
    });

    // Sponsor Klaus - near church
    const klausGroup = new THREE.Group();
    const klausBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 3.5, 0.9),
      new THREE.MeshLambertMaterial({ color: 0x4a4a4a }), // Grey sweater
    );
    klausBody.position.y = 1.75;
    klausGroup.add(klausBody);
    const klausHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xdeb887 }),
    );
    klausHead.position.y = 3.8;
    klausGroup.add(klausHead);
    klausGroup.position.set(-100, 0, 60); // Near church, outside
    scene.add(klausGroup);

    storyNPCs.push({
      mesh: klausGroup,
      id: "SPONSOR_KLAUS",
      character: CHARACTERS.SPONSOR_KLAUS || EDUCATIONAL_NPCS.SPONSOR_KLAUS,
      state: "idle",
      followingPlayer: false,
    });

    // Dr. Müller - near Innenstadt medical area
    const doctorGroup = new THREE.Group();
    const docBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 3.5, 0.8),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), // White coat
    );
    docBody.position.y = 1.75;
    doctorGroup.add(docBody);
    const docHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xffdbac }),
    );
    docHead.position.y = 3.8;
    doctorGroup.add(docHead);
    // Hair
    const docHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0x4a3728 }),
    );
    docHair.position.set(0, 3.9, -0.1);
    docHair.scale.set(1, 0.8, 1);
    doctorGroup.add(docHair);
    doctorGroup.position.set(30, 0, -130); // Innenstadt
    scene.add(doctorGroup);

    storyNPCs.push({
      mesh: doctorGroup,
      id: "DOCTOR_MUELLER",
      character: CHARACTERS.DOCTOR_MUELLER || EDUCATIONAL_NPCS.DOCTOR_MUELLER,
      state: "idle",
      followingPlayer: false,
    });

    storyNPCs.forEach((npc) => {
      npc.mesh.scale.setScalar(worldSettings.pedestrianScale);
    });

    // === GENERIC PEDESTRIANS ===
    interface Pedestrian {
      mesh: THREE.Group;
      speed: number;
      changeTimer: number;
      dead: boolean;
      personality: (typeof CHARACTERS)[keyof typeof CHARACTERS] | null;
      targetX: number;
      targetZ: number;
      idleTimer: number;
      state: "walking" | "idle" | "fleeing";
      // residents stay on their block: wander targets stay within r of home
      home?: { x: number; z: number; r: number };
    }
    const pedestrians: Pedestrian[] = [];
    const pickPedTarget = (ped: Pedestrian) => {
      if (ped.home) {
        const a = Math.random() * Math.PI * 2;
        const r = 3 + Math.random() * ped.home.r;
        return {
          x: ped.home.x + Math.cos(a) * r,
          z: ped.home.z + Math.sin(a) * r,
        };
      }
      return getRandomSidewalkPoint(ped.mesh.position);
    };
    const pedPersonalities = [
      CHARACTERS.HOMELESS_PETE,
      CHARACTERS.SHOP_OWNER_LEE,
      null,
      null,
      null,
    ];

    const COATS = [
      0xd9574a, 0xe8a33d, 0x3f8f6b, 0x3b7dd8, 0x7a5bbf, 0xe7dccb, 0x37475a,
      0xd97fa0,
    ];
    const pedestrianCount = worldSettings.pedestrianCount;
    const spawnPedestrian = (
      personality: (typeof CHARACTERS)[keyof typeof CHARACTERS] | null,
      spawnPoint = getRandomSidewalkPoint(),
      home?: { x: number; z: number; r: number },
    ) => {
      const ped = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.55, 1.9, 4, 10),
        new THREE.MeshLambertMaterial({
          color: COATS[Math.floor(Math.random() * COATS.length)],
        }),
      );
      body.position.y = 1.5;
      body.castShadow = true;
      ped.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 8, 8),
        new THREE.MeshLambertMaterial({ color: 0xffdbac }),
      );
      head.position.y = 3.5;
      ped.add(head);
      ped.scale.setScalar(worldSettings.pedestrianScale);
      ped.position.set(spawnPoint.x, 0, spawnPoint.z);
      scene.add(ped);

      const resident: Pedestrian = {
        mesh: ped,
        speed: 0.02 + Math.random() * 0.02, // Slower, more natural
        changeTimer: 100 + Math.random() * 200,
        dead: false,
        personality,
        targetX: spawnPoint.x,
        targetZ: spawnPoint.z,
        idleTimer: 0,
        state: "walking",
        home,
      };
      const targetPoint = pickPedTarget(resident);
      resident.targetX = targetPoint.x;
      resident.targetZ = targetPoint.z;
      pedestrians.push(resident);
    };

    for (let i = 0; i < pedestrianCount; i++) {
      spawnPedestrian(
        pedPersonalities[Math.floor(Math.random() * pedPersonalities.length)],
      );
    }

    // The home block has actual neighbors, not anonymous ambient traffic.
    // Their small home radii keep them observable around the spawn courtyard.
    const homeX = worldSpawn.position.x;
    const homeZ = worldSpawn.position.z;
    spawnPedestrian(
      CHARACTERS.EVA,
      { x: homeX + 5, z: homeZ - 7 },
      { x: homeX + 5, z: homeZ - 7, r: 12 },
    );
    spawnPedestrian(
      CHARACTERS.OKSANA,
      { x: homeX + 9, z: homeZ + 5 },
      { x: homeX + 9, z: homeZ + 5, r: 13 },
    );
    spawnPedestrian(
      CHARACTERS.HERR_ROETTGER,
      { x: homeX + 2, z: homeZ + 11 },
      { x: homeX + 2, z: homeZ + 11, r: 10 },
    );

    // === POLICE SYSTEM ===
    interface PoliceCar {
      mesh: THREE.Group;
      speed: number;
      sirens: THREE.Mesh[];
      hijacked: boolean;
      state: "patrol" | "warning" | "pursuit" | "arrest";
      warningsIssued: number;
      lastWarningTime: number;
    }
    const policeCars: PoliceCar[] = [];
    let lastBust = 0;
    let lastCarImpact = 0;

    function createPoliceCar(): PoliceCar {
      const pc = new THREE.Group();
      const pcBody = new THREE.Mesh(
        new THREE.BoxGeometry(4, 2, 8),
        new THREE.MeshLambertMaterial({ color: 0x111111 }),
      );
      pcBody.position.y = 1.5;
      pc.add(pcBody);

      const pcDoor = new THREE.Mesh(
        new THREE.BoxGeometry(4.1, 1.5, 4),
        new THREE.MeshLambertMaterial({ color: 0xffffff }),
      );
      pcDoor.position.y = 1.5;
      pc.add(pcDoor);

      // "POLICE" text area
      const pcText = new THREE.Mesh(
        new THREE.BoxGeometry(3, 0.5, 2),
        new THREE.MeshLambertMaterial({ color: 0x0000aa }),
      );
      pcText.position.set(0, 2.3, 0);
      pc.add(pcText);

      const pcTop = new THREE.Mesh(
        new THREE.BoxGeometry(3, 1.5, 4),
        new THREE.MeshLambertMaterial({ color: 0xffffff }),
      );
      pcTop.position.set(0, 2.75, -0.5);
      pc.add(pcTop);

      const sirenR = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.4, 0.4),
        new THREE.MeshBasicMaterial({ color: 0xff0000 }),
      );
      sirenR.position.set(0.8, 3.6, -0.5);
      pc.add(sirenR);

      const sirenB = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.4, 0.4),
        new THREE.MeshBasicMaterial({ color: 0x0000ff }),
      );
      sirenB.position.set(-0.8, 3.6, -0.5);
      pc.add(sirenB);

      void mountKenneyCar(pc, "police", {
        targetLength: 8,
        fallback: [pcBody, pcDoor, pcText, pcTop],
      });

      const angle = Math.random() * Math.PI * 2;
      const dist = 150;
      const pPos =
        playerState === "driving" ? activeCar.position : playerGroup.position;
      pc.position.set(
        pPos.x + Math.cos(angle) * dist,
        0,
        pPos.z + Math.sin(angle) * dist,
      );
      pc.scale.setScalar(worldSettings.vehicleScale);
      scene.add(pc);

      return {
        mesh: pc,
        speed: 0,
        sirens: [sirenR, sirenB],
        hijacked: false,
        state: "patrol",
        warningsIssued: 0,
        lastWarningTime: 0,
      };
    }

    // === MISSION MARKERS ===
    interface MissionMarker {
      mesh: THREE.Group;
      id: string;
      name: string;
      active: boolean;
      npcId?: string;
      lesson?: Lesson;
    }
    const markers: MissionMarker[] = [];

    // Mission 1: OG Loc intro
    const m1 = new THREE.Group();
    const m1Halo = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 4, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x00ff00,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    m1Halo.position.y = 2;
    m1.add(m1Halo);
    m1.position.copy(ogLocGroup.position);
    scene.add(m1);
    markers.push({
      mesh: m1,
      id: "meet_og_loc",
      name: "Homies & Hallucinations",
      active: true,
      npcId: "OG_LOC",
    });

    // Mission 2: Meet Maria
    const m2 = new THREE.Group();
    const m2Halo = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 4, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff69b4,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    m2Halo.position.y = 2;
    m2.add(m2Halo);
    m2.position.set(0, 0, -100);
    scene.add(m2);
    markers.push({
      mesh: m2,
      id: "meet_maria",
      name: "Burning Heart",
      active: true,
      npcId: "MARIA",
    });

    // Mission 3: The Confession (at church)
    const m3 = new THREE.Group();
    const m3Halo = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 4, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd700,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    m3Halo.position.y = 2;
    m3.add(m3Halo);
    m3.position.set(-120, 0, 50);
    scene.add(m3);
    markers.push({
      mesh: m3,
      id: "the_confession",
      name: "The Confession",
      active: true,
      npcId: "FATHER_MARTINEZ",
    });

    // === INPUT HANDLING ===
    const onKeyDown = async (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = true;
      // E can open a text field, and must not end up as its first letter.
      if (e.key.toLowerCase() === "e") e.preventDefault();

      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        void radio.cycle();
        return;
      }
      if (playerState === "driving") void radio.activate();

      // Region map: M or Escape toggles the full map
      if (e.key === "m" || e.key === "M" || e.key === "Escape") {
        setShowMap((v) => !v);
        if (e.key === "Escape") e.preventDefault();
        return;
      }

      // Handle dialogue options (1, 2, 3 keys)
      if (currentDialogueOptions && ["1", "2", "3"].includes(e.key)) {
        const optionIndex = parseInt(e.key) - 1;
        const opt = currentDialogueOptions[optionIndex];
        if (opt) {
          // Narrow to local variable before calling the action so TypeScript
          // can infer it's defined and callable.
          if (typeof opt.action === "function") {
            opt.action();
          }
          currentDialogueOptions = null;
          return;
        }
      }

      // Surrender to police
      // === SPACE KEY - BRAKE / SURRENDER ===
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        // If dialogue is showing, dismiss it (via refs — state here is stale)
        if (dialogueOpenRef.current || activeConversationRef.current) {
          activeConversationRef.current = null;
          setActiveConversation(null);
          setDialogue(null);
          currentDialogueOptions = null;
          return; // Don't do anything else!
        }

        if (showSurrenderPrompt && wantedLevel > 0) {
          const surrenderedWanted = wantedLevel;
          const fine = Math.min(money, 500 * surrenderedWanted);
          wantedLevel = 0;
          setStats((s) => ({ ...s, wanted: 0 }));
          money -= fine;
          moneyRef.current = money;
          count("stamps", 1);
          setStats((s) => ({ ...s, money }));

          if (playerState === "driving") {
            playerState = "walking";
            playerGroup.visible = true;
            setOnFoot(true);
            void radio.setInVehicle(false);
          }
          playerGroup.position.set(0, 0, -100);

          handleDialogue({
            title: "Verhaftet",
            text: `Du hast ${fine}€ Strafe gezahlt.  Du bist jetzt frei. `,
          });
          setShowSurrenderPrompt(false);
          setTimeout(() => setDialogue(null), 3000);

          return;
        }

        if (playerState === "driving") {
          speed *= 0.8;
        }
      }

      // === M KEY - MISSION OVERVIEW ===
      if (e.key.toLowerCase() === "m") {
        setShowMissions((prev) => !prev);
      }

      // N = toggle Matrix mode
      if (e.key.toLowerCase() === "n") {
        const active = neuralCityRef.current?.toggleMatrixMode();
        showNotification(
          "zone",
          active ? "🔴 MATRIX MODE" : "🔵 NORMAL MODE",
          active
            ? `${neuralCityRef.current?.getBuildingCount()} neural buildings`
            : undefined,
          2000,
        );
      }

      // // T = time warp (see the past!)
      // if (e.key.toLowerCase() === 't' && neuralCityRef.current?. isMatrixModeActive()) {
      //   const warp = neuralCityRef.current. cycleTimeWarp();
      //   const percent = Math.round(warp * 100);
      //   showNotification('zone',
      //     `⏰ TIME: ${percent}%`,
      //     warp < 1 ? 'Viewing the past.. .' : 'Present',
      //     1500
      //   );
      // }

      // Interact (E key)
      if (e.key.toLowerCase() === "e" && cameraMode === "follow") {
        // Check if already inside - press E to exit
        if (interiorRef.current?.isInside()) {
          interiorRef.current.exitBuilding(playerGroup, camera);
          playerState = "walking";
          return;
        }

        const you =
          playerState === "driving" ? activeCar.position : playerGroup.position;
        if (you.distanceTo(well.position) < 9) {
          window.dispatchEvent(new CustomEvent(TRAVEL, { detail: "cave" }));
          return;
        }

        if (airport && you.distanceTo(airport.gate) < 9) {
          window.dispatchEvent(new CustomEvent(TRAVEL, { detail: "cosmos" }));
          return;
        }

        if (playerState === "driving") {
          // Exit vehicle
          playerState = "walking";
          playerGroup.position
            .copy(activeCar.position)
            .add(new THREE.Vector3(-5, 0, 0));
          playerGroup.rotation.y = activeCar.rotation.y;
          playerGroup.visible = true;
          setOnFoot(true);
          lastVehicleExit = performance.now();
          void radio.setInVehicle(false);
        } else {
          if (neonGridRef.current?.interact(playerGroup.position)) return;

          const ncaStation = ncaStations.find(
            (station) =>
              playerGroup.position.distanceTo(station.mesh.position) < 6,
          );
          if (ncaStation) {
            wakeNca(15000);
            handleDialogue({
              title: "NCA LAB",
              text: "Living terrain online. Stay close if you want it to keep rendering.",
            });
            setTimeout(() => setDialogue(null), 2500);
            return;
          }

          const enterVehicle = (vehicle: THREE.Group) => {
            activeCar = vehicle;
            playerState = "driving";
            playerGroup.visible = false;
            setOnFoot(false);
            void radio.setInVehicle(true);
          };
          const canEnterVehicle = performance.now() - lastVehicleExit > 800;

          // Try to enter vehicles
          if (
            canEnterVehicle &&
            playerGroup.position.distanceTo(activeCar.position) < 6
          ) {
            enterVehicle(activeCar);
            return;
          }

          if (
            canEnterVehicle &&
            activeCar !== carGroup &&
            playerGroup.position.distanceTo(carGroup.position) < 6
          ) {
            enterVehicle(carGroup);
            return;
          }

          // Neighborhood cars parked at the spawn curb — yours to take,
          // no wanted level. Everyone on this street knows you.
          for (const parked of parkedCars) {
            if (
              canEnterVehicle &&
              parked !== activeCar &&
              playerGroup.position.distanceTo(parked.position) < 6
            ) {
              enterVehicle(parked);
              return;
            }
          }

          // Steal civilian traffic cars. This removes them from traffic AI and
          // hands the mesh to the player controller.
          const trafficVehicles = trafficRef.current?.getVehicles() ?? [];
          for (const vehicle of trafficVehicles) {
            if (
              canEnterVehicle &&
              playerGroup.position.distanceTo(vehicle.mesh.position) < 6
            ) {
              const claimed =
                trafficRef.current?.claimVehicle(vehicle.id) ?? vehicle;
              enterVehicle(claimed.mesh);
              wantedLevel = Math.min(wantedLevel + 1, 5);
              showNotification(
                "zone",
                "GRAND THEFT AUTO",
                `${vehicle.type.toUpperCase()} claimed`,
                2500,
              );
              return;
            }
          }

          // Hijack police car
          for (const pc of policeCars) {
            if (
              canEnterVehicle &&
              !pc.hijacked &&
              playerGroup.position.distanceTo(pc.mesh.position) < 6
            ) {
              activeCar = pc.mesh;
              pc.hijacked = true;
              playerState = "driving";
              playerGroup.visible = false;
              setOnFoot(false);
              void radio.setInVehicle(true);
              wantedLevel = Math.min(wantedLevel + 2, 5);
              return;
            }
          }

          // Interact with story NPCs
          for (const d of dbNpcs) {
            if (playerGroup.position.distanceTo(d.mesh.position) < 6) {
              const opening =
                d.npc.dialogues?.[0]?.text ||
                `Hallo. Ich bin ${d.npc.name || "dein Nachbar"}.`;
              recordMeeting(d.npc.id);
              beginConversation(
                d.npc.name || "Nachbar",
                `Du bist ${d.npc.name}. ${d.npc.personality || "Du lebst in Nürnberg."} Du kennst den Spieler aus der Nachbarschaft. Antworte natürlich, konkret und knapp auf Deutsch.`,
                opening,
              );
              return;
            }
          }

          // Interact with story NPCs
          for (const npc of storyNPCs) {
            if (playerGroup.position.distanceTo(npc.mesh.position) < 6) {
              await interactWithStoryNPC(npc);
              return;
            }
          }

          // Interact with pedestrians (with LLM if they have personality)
          for (const ped of pedestrians) {
            if (
              !ped.dead &&
              playerGroup.position.distanceTo(ped.mesh.position) < 7
            ) {
              if (ped.personality) {
                const opening =
                  ped.personality.defaultLines[
                    Math.floor(
                      Math.random() * ped.personality.defaultLines.length,
                    )
                  ] || "Na, was gibt's?";
                beginConversation(
                  ped.personality.name,
                  ped.personality.systemPrompt,
                  opening,
                );
              } else {
                // Generic response
                const lines = [
                  "Hey, pass auf!",
                  "Schönes Wetter, oder?",
                  "Hast du dich verlaufen?",
                  "Ich hab zu tun.",
                ];
                handleDialogue({
                  title: "Fremder",
                  text: lines[Math.floor(Math.random() * lines.length)],
                });
                sendPedestrianAway(ped, playerGroup.position);
                setTimeout(() => setDialogue(null), 3000);
              }
              return;
            }
          }

          // Interact with police
          for (const pc of policeCars) {
            if (
              !pc.hijacked &&
              playerGroup.position.distanceTo(pc.mesh.position) < 8
            ) {
              if (wantedLevel > 0) {
                setShowSurrenderPrompt(true);
                handleDialogue({
                  title: "Officer Johnson",
                  text: "You want to surrender? Press [SPACE] or keep your hands where I can see them.",
                });
              } else {
                const response = await callLLM(
                  "OFFICER_JOHNSON",
                  "A citizen approached me during patrol. No active warrants.",
                  CHARACTERS.OFFICER_JOHNSON.systemPrompt,
                );
                handleDialogue({ title: "Officer Johnson", text: response });
              }
              setTimeout(() => {
                setDialogue(null);
                setShowSurrenderPrompt(false);
              }, 4000);
              return;
            }
          }

          // Church altar interaction
          // Search for "altar" in your onKeyDown handler
          // It should be in the walking interactions section (when playerState !== 'driving')

          // Church altar interaction
          const altar = interactables.find((i) => i.type === "altar");
          if (altar && playerGroup.position.distanceTo(altar.pos) < 6) {
            // Thief mission completion
            setShowPrayerModal(true);
            if (thiefFollowing) {
              missionSystemRef.current?.thiefReachedChurch();
              thiefFollowing = false;
              const thiefNPC = storyNPCs.find((n) => n.id === "THE_THIEF");
              if (thiefNPC) {
                thiefNPC.followingPlayer = false;
                thiefNPC.mesh.position.set(-120, 0, 20);
              }
            }
            // WANTED LEVEL RESET - this is the key part!
            else if (wantedLevel > 0) {
              wantedLevel = 0; // ← Make sure this line exists!
              setStats((s) => ({ ...s, wanted: 0 })); // ← And this one!
              handleDialogue({
                title: "Kirchenasyl",
                text: "Deine Sünden sind vergeben. Die Polizei verfolgt dich hier nicht.",
              });
              speak("Deine Sünden sind vergeben", 0.8, 0.9);
              setTimeout(() => setDialogue(null), 3000);
            } else {
              // Normal prayer when no wanted level
              const prayers = [
                "Du fühlst inneren Frieden.",
                "Die Last deiner Entscheidungen wird leichter.",
                "Eine Stimme flüstert: 'Es gibt immer einen Weg zurück. '",
              ];
              handleDialogue({
                title: "Altar",
                text: prayers[Math.floor(Math.random() * prayers.length)],
              });
              setTimeout(() => setDialogue(null), 3000);
            }
            return; // ← Important!  Exit after handling
          }

          // TV interaction
          const tv = interactables.find((i) => i.type === "tv");
          if (tv && playerGroup.position.distanceTo(tv.pos) < 5) {
            const channels = [
              "Breaking News: Gang violence continues in Los Santos.. .",
              "Weather: Sunny, 85°F.  Perfect day for a drive.",
              "Ad: Visit Cluckin' Bell!  Ba-gawk!",
              "Documentary: The rise and fall of Grove Street...",
            ];
            handleDialogue({
              title: "TV",
              text: channels[Math.floor(Math.random() * channels.length)],
            });
            setTimeout(() => setDialogue(null), 3000);
            return;
          }
        }
        // At the end of walking interactions, add:
        if (cityRef.current) {
          const nearbyBuilding = cityRef.current.getBuildingAt(
            playerGroup.position.x,
            playerGroup.position.z,
            6,
          );
          if (nearbyBuilding && interiorRef.current) {
            // Enter the building in FPV mode
            const entered = await interiorRef.current.enterBuilding(
              nearbyBuilding.id,
              nearbyBuilding.type || "shop",
              playerGroup,
              camera,
            );
            if (entered) {
              showNotification(
                "location",
                nearbyBuilding.name,
                "Drücke E zum Verlassen",
                4000,
              );
              return;
            }
          }
        }
      }

      // Shoot (F key)
      if (e.key.toLowerCase() === "f") {
        laser.visible = true;
        laserTimer = 8;

        const sourceObj = playerState === "driving" ? activeCar : playerGroup;
        const start = sourceObj.position
          .clone()
          .add(new THREE.Vector3(0, 2, 0));
        const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(
          sourceObj.quaternion,
        );
        const end = start.clone().add(dir.multiplyScalar(50));

        // the world is alive — gunfire wounds it (and it will heal)
        woundTerrainAt(end.x, end.z, 4);
        const mid = start.clone().lerp(end, 0.5);
        woundTerrainAt(mid.x, mid.z, 3);

        const positions = new Float32Array([
          start.x,
          start.y,
          start.z,
          end.x,
          end.y,
          end.z,
        ]);
        laser.geometry.setAttribute(
          "position",
          new THREE.BufferAttribute(positions, 3),
        );

        pedestrians.forEach((p) => {
          if (!p.dead) {
            const toPed = p.mesh.position.clone().sub(start);
            if (toPed.length() < 50 && toPed.normalize().dot(dir) > 0.9) {
              p.dead = true;
              p.mesh.rotation.x = -Math.PI / 2;
              p.mesh.position.y = 0.5;
              wantedLevel = Math.min(wantedLevel + 1, 5);
              spawnMoneyDrop(
                p.mesh.position.x,
                p.mesh.position.z,
                4 + Math.floor(Math.random() * 12),
                new THREE.Vector3(
                  (Math.random() - 0.5) * 0.15,
                  0.12,
                  (Math.random() - 0.5) * 0.15,
                ),
              );
            }
          }
        });
      }
    };

    async function interactWithStoryNPC(npc: StoryNPC) {
      const ms = missionSystemRef.current;
      if (!ms) return;

      switch (npc.id) {
        case "FATHER_MARTINEZ":
          if (!ms.isMissionComplete("the_confession")) {
            ms.startThiefMission();
            cameraMode = "cutscene";
            cutsceneCamPos.set(-100, 5, 70);
            cutsceneTarget.set(-120, 5, 50);
            setStats((s) => ({ ...s, isCutscene: true }));
          } else {
            const response = await callLLM(
              "FATHER_MARTINEZ",
              "The player returns after completing the confession mission.",
              npc.character.systemPrompt,
            );
            handleDialogue({ title: npc.character.name, text: response });
            setTimeout(() => setDialogue(null), 4000);
          }
          break;

        case "MARIA":
          const mariaDialogue = ms.interactWithMaria();
          if (mariaDialogue) {
            handleDialogue(mariaDialogue);
            if (mariaDialogue.options) {
              currentDialogueOptions = mariaDialogue.options;
            } else {
              setTimeout(() => setDialogue(null), 4000);
            }
          }
          break;

        case "THE_THIEF":
          const thiefState = ms.getThiefState();
          if (
            thiefState.phase === "find_thief" ||
            thiefState.phase === "convince"
          ) {
            const thiefDialogue = ms.interactWithThief();
            if (thiefDialogue) {
              handleDialogue(thiefDialogue);
              if (thiefDialogue.options) {
                currentDialogueOptions = thiefDialogue.options;
              }
            }
          } else if (thiefState.phase === "escort" && !npc.followingPlayer) {
            npc.followingPlayer = true;
            thiefFollowing = true;
            handleDialogue({
              title: npc.character.name,
              text: "Alright, let's go. But make it quick.",
            });
            setTimeout(() => setDialogue(null), 2000);
          }
          break;

        case "OG_LOC":
          const response = await callLLM(
            "OG_LOC",
            `First meeting with player.  Player has $${money} and ${wantedLevel} stars.`,
            npc.character.systemPrompt,
          );
          handleDialogue({ title: npc.character.name, text: response });

          // Mark mission marker as done
          const marker = markers.find((m) => m.npcId === "OG_LOC");
          if (marker?.active) {
            marker.active = false;
            scene.remove(marker.mesh);
            missionIndex++;
          }
          setTimeout(() => setDialogue(null), 5000);
          break;
      }
    }
    // Store reference so mobile controls can access it
    onKeyDownRef.current = onKeyDown;

    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    // === CAMERA CONTROLS (touch + wheel) ===
    // 1 finger drag = orbit (left/right) + tilt (up/down); pinch = zoom;
    // wheel = zoom. Only fires on the 3D canvas, so the joystick/buttons
    // (separate DOM elements) never rotate the camera.
    const camEl = renderer.domElement;
    camEl.style.touchAction = "none";
    const camPtrs = new Map<number, { x: number; y: number }>();
    let pinchPrev = 0;
    const clampCam = () => {
      const c = camCtlRef.current;
      c.zoom = Math.max(0.5, Math.min(4, c.zoom));
      c.pitch = Math.max(0.25, Math.min(3, c.pitch));
    };
    const onCamDown = (e: PointerEvent) => {
      camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        camEl.setPointerCapture(e.pointerId);
      } catch {}
      if (camPtrs.size === 2) {
        const [a, b] = [...camPtrs.values()];
        pinchPrev = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onCamMove = (e: PointerEvent) => {
      const prev = camPtrs.get(e.pointerId);
      if (!prev) return;
      const c = camCtlRef.current;
      c.lastTouch = performance.now();
      if (camPtrs.size >= 2) {
        camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [a, b] = [...camPtrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchPrev > 0 && d > 0) c.zoom *= pinchPrev / d; // spread = zoom in
        pinchPrev = d;
      } else {
        // mouse: only while a button is held
        if (e.pointerType === "mouse" && e.buttons === 0) return;
        c.yaw -= (e.clientX - prev.x) * 0.008;
        c.pitch += (e.clientY - prev.y) * 0.006;
        camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      clampCam();
    };
    const onCamUp = (e: PointerEvent) => {
      camPtrs.delete(e.pointerId);
      pinchPrev = 0;
    };
    const onCamWheel = (e: WheelEvent) => {
      e.preventDefault();
      camCtlRef.current.zoom *= e.deltaY > 0 ? 1.1 : 0.9;
      camCtlRef.current.lastTouch = performance.now();
      clampCam();
    };
    camEl.addEventListener("pointerdown", onCamDown);
    camEl.addEventListener("pointermove", onCamMove);
    camEl.addEventListener("pointerup", onCamUp);
    camEl.addEventListener("pointercancel", onCamUp);
    camEl.addEventListener("wheel", onCamWheel, { passive: false });

    // Add state variable before the game loop:
    let lastZoneName = "";
    let completedMissions: string[] = [];
    // once the lesson markers load, aim the waypoint beacon at the first one
    let initialBeaconSet = false;

    // (Removed misplaced building interaction block; this logic should be inside the appropriate event handler)

    // === GAME LOOP ===
    let frame = 0;
    let lastFrameTime = performance.now();
    const fewerPixels = easePixels(renderer, 0.75);

    function animate() {
      if (stopped) return;
      animationFrameId = requestAnimationFrame(animate);
      const now = performance.now();
      const deltaTime = (now - lastFrameTime) / 1000;
      lastFrameTime = now;
      frame++;
      money = moneyRef.current;

      updateMind(Math.min(deltaTime, 0.1), now);
      updateAtmosphere(deltaTime);
      floatEverybody(now);
      if (!interiorRef.current?.isInside()) {
        const gridActor =
          playerState === "driving" ? activeCar.position : playerGroup.position;
        neonGridRef.current?.update(gridActor, deltaTime);
      }

      airplanes.forEach((plane) => {
        plane.phase += deltaTime * plane.speed;
        const angle = plane.phase;
        plane.mesh.position.set(
          plane.centerX + Math.cos(angle) * plane.radius,
          plane.altitude + Math.sin(angle * 1.8) * 4,
          plane.centerZ + Math.sin(angle) * plane.radius,
        );
        plane.mesh.rotation.y = -angle + Math.PI / 2;
        plane.mesh.rotation.z = Math.sin(angle * 2.8) * 0.02;
        if (plane.propeller) {
          plane.propeller.rotation.z += deltaTime * 30;
        }
      });

      // label the people once everything exists — no more anonymous city
      if (!labelsDone) {
        labelsDone = true;
        try {
          for (const ped of pedestrians) {
            if (ped.personality?.name)
              ped.mesh.add(makeTextSprite(ped.personality.name, "#ffe3a3"));
          }
          for (const n of storyNPCs) {
            const nm = (n as any).character?.name;
            if (nm) (n as any).mesh.add(makeTextSprite("★ " + nm, "#7dffb1"));
          }
        } catch (err) {
          console.warn("labels failed:", err);
        }
      }

      // real-life rule: walking up to someone starts the conversation
      if (!interiorRef.current?.isInside()) {
        for (const d of dbNpcs) {
          const dist = playerGroup.position.distanceTo(d.mesh.position);
          if (dist < 4.5 && !d.near) {
            d.near = true;
            openDbDialogue(d.npc);
          } else if (dist > 9 && d.near) {
            d.near = false;
          }
          if (dist < 40)
            d.mesh.lookAt(
              playerGroup.position.x,
              d.mesh.position.y,
              playerGroup.position.z,
            );
        }

        // walk up to a mission-giver and it starts — no key needed, just
        // like real life. This is the fix for markers/NPCs that "did
        // nothing" when you walked into them: they only ever listened for E.
        if (playerState !== "driving") {
          for (const npc of storyNPCs) {
            const dist = playerGroup.position.distanceTo(npc.mesh.position);
            if (dist < 4.5 && !storyNpcNear.has(npc.id)) {
              storyNpcNear.add(npc.id);
              void interactWithStoryNPC(npc);
            } else if (dist > 8 && storyNpcNear.has(npc.id)) {
              storyNpcNear.delete(npc.id);
            }
          }

          for (const ped of pedestrians) {
            if (ped.dead || !ped.personality) continue;
            const dist = playerGroup.position.distanceTo(ped.mesh.position);
            if (dist < 3.5 && !pedNear.has(ped)) {
              pedNear.add(ped);
              const lines = ped.personality.defaultLines;
              const greeting =
                lines[Math.floor(Math.random() * lines.length)] || "Hallo.";
              handleDialogue({
                title: ped.personality.name,
                text: `${greeting}\n\n[E] Gespräch`,
              });
              setTimeout(() => {
                if (!activeConversationRef.current) setDialogue(null);
              }, 4000);
            } else if (dist > 7 && pedNear.has(ped)) {
              pedNear.delete(ped);
            }
          }
        }

        const modelActor =
          playerState === "driving" ? activeCar.position : playerGroup.position;
        for (const zone of modelZones) {
          const active = modelZoneIsActive(zone);
          const pulse = active ? 1.08 + Math.sin(now * 0.006) * 0.025 : 1;
          zone.mesh.scale.setScalar(pulse);
          const core = zone.mesh.children[2];
          core.rotation.y += deltaTime * (active ? 1.8 : 0.6);
          core.rotation.x += deltaTime * 0.3;

          const dist = modelActor.distanceTo(zone.mesh.position);
          if (dist < 5.5 && !zone.near) {
            zone.near = true;
            if (!active) activateModelZone(zone);
          } else if (dist > 9) {
            zone.near = false;
          }
        }

        for (const part of well.children)
          if (part.userData.turns)
            part.rotation.y += deltaTime * part.userData.turns;
        const toWell = modelActor.distanceTo(well.position);
        if (toWell < 9 && !wellNear) {
          wellNear = true;
          showNotification(
            "zone",
            "Undercity",
            window.matchMedia("(pointer: coarse)").matches
              ? "Press Use to climb down"
              : "Press E to climb down",
            4000,
          );
        } else if (toWell > 13) wellNear = false;
        if (airport) {
          airport.update(deltaTime);
          const toGate = modelActor.distanceTo(airport.gate);
          if (toGate < 9 && !gateNear) {
            gateNear = true;
            showNotification(
              "zone",
              "Heaven",
              window.matchMedia("(pointer: coarse)").matches
                ? "Press Use to go up"
                : "Press E to go up",
              4000,
            );
          } else if (toGate > 13) gateNear = false;
        }

        for (const station of ncaStations) {
          const active = ncaActive;
          const pulse = active ? 1.06 + Math.sin(now * 0.01) * 0.03 : 1;
          station.mesh.scale.setScalar(pulse);
          const core = station.mesh.children[2];
          core.rotation.y += deltaTime * (active ? 1.2 : 0.35);
          core.rotation.x += deltaTime * 0.2;

          const dist = modelActor.distanceTo(station.mesh.position);
          if (dist < 6 && !station.near) {
            station.near = true;
            if (!ncaActive) {
              showNotification(
                "zone",
                "NCA LAB",
                "Press E to wake the living terrain",
                3500,
              );
            }
          } else if (dist > 10) {
            station.near = false;
          }
        }
      }

      // The living terrain sleeps unless you explicitly wake it or disturb it.
      if (ncaActive && now > ncaWakeUntil) {
        setNcaActive(false);
      }

      if (ncaActive && frame % NCA_UPLOAD_EVERY === 0) {
        sampleNcaFrame();
      }

      // Audio
      if (wantedLevel > 0 && frame % 60 === 0 && audioCtx && sirenOsc) {
        const now = audioCtx.currentTime;
        sirenOsc.frequency.linearRampToValueAtTime(1200, now + 0.5);
        sirenOsc.frequency.linearRampToValueAtTime(600, now + 1.0);
      }
      toggleSiren(wantedLevel > 0);

      {
        // ride the living hills: the terrain height comes from the NCA
        const rider = playerState === "driving" ? activeCar : playerGroup;
        const floorY =
          terrainHeightAt(rider.position.x, rider.position.z) +
          drift(3, now) * 0.6;
        rider.position.y = Math.max(
          0,
          rider.position.y +
            (floorY - rider.position.y) * Math.min(1, deltaTime * 6),
        );
      }

      // Roof hiding for interiors
      interactables
        .filter((i) => i.type === "roof")
        .forEach((roof) => {
          const pPos =
            playerState === "driving"
              ? activeCar.position
              : playerGroup.position;
          const dx = Math.abs(pPos.x - roof.housePos.x);
          const dz = Math.abs(pPos.z - roof.housePos.z);
          roof.mesh.visible = !(dx < roof.dims.w / 2 && dz < roof.dims.d / 2);
        });

      // === MINIMAP ===
      if (minimapRef.current) {
        const ctx = minimapRef.current.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, 200, 200);
          ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
          ctx.fillRect(0, 0, 200, 200);

          const pPos =
            playerState === "driving"
              ? activeCar.position
              : playerGroup.position;
          const pRot =
            playerState === "driving"
              ? activeCar.rotation.y
              : playerGroup.rotation.y;

          ctx.save();
          ctx.translate(100, 100);
          // Match the third-person camera: forward is up and screen-left is
          // local +X. The previous reflected transform made turns feel reversed.
          ctx.rotate(pRot + Math.PI);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          // Roads
          const drawRoadPath = (
            points: Array<{ x: number; z: number }>,
            stroke: string,
            lineWidth: number,
          ) => {
            if (points.length < 2) return;
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lineWidth;
            ctx.beginPath();
            points.forEach((pt, i) => {
              // relative to the player — the map moves under you, as maps do
              const x = (pt.x - pPos.x) * 0.5;
              const y = (pt.z - pPos.z) * 0.5;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
            ctx.stroke();
          };

          ctx.globalAlpha = 0.85;
          ROADS.forEach((road) => {
            drawRoadPath(
              road.points,
              road.type === "autobahn" ? "#2f2f2f" : "#3f3f3f",
              Math.max(1.2, road.width * 0.22),
            );
          });
          NUERNBERG_STREETS.forEach((street) => {
            drawRoadPath(
              [street.start, street.end],
              street.type === "main" ? "#666666" : "#555555",
              Math.max(1.0, street.width * 0.14),
            );
          });
          if (airport)
            AIRPORT_ROADS.forEach(({ start, end }) =>
              drawRoadPath([start, end], "#666666", 2),
            );
          ctx.globalAlpha = 1;

          // Buildings
          ctx.fillStyle = "#555";
          MAP_LAYOUT.forEach((obj) => {
            const dx = obj.x - pPos.x;
            const dz = obj.z - pPos.z;
            ctx.fillRect(
              dx * 0.5 - (obj.w || 20) * 0.25,
              dz * 0.5 - (obj.d || 20) * 0.25,
              (obj.w || 20) * 0.5,
              (obj.d || 20) * 0.5,
            );
          });

          // Model switch circles
          modelZones.forEach((zone) => {
            const dx = zone.mesh.position.x - pPos.x;
            const dz = zone.mesh.position.z - pPos.z;
            ctx.strokeStyle = `#${zone.color.toString(16).padStart(6, "0")}`;
            ctx.lineWidth = modelZoneIsActive(zone) ? 3 : 1.5;
            ctx.beginPath();
            ctx.arc(dx * 0.5, dz * 0.5, 4.5, 0, Math.PI * 2);
            ctx.stroke();
          });

          // Mission markers
          markers
            .filter((m) => m.active)
            .forEach((m) => {
              const dx = m.mesh.position.x - pPos.x;
              const dz = m.mesh.position.z - pPos.z;
              ctx.fillStyle = "gold";
              ctx.beginPath();
              ctx.arc(dx * 0.5, dz * 0.5, 4, 0, Math.PI * 2);
              ctx.fill();
            });

          // Story NPCs
          storyNPCs.forEach((npc) => {
            const dx = npc.mesh.position.x - pPos.x;
            const dz = npc.mesh.position.z - pPos.z;
            ctx.fillStyle =
              npc.id === "MARIA"
                ? "#ff69b4"
                : npc.id === "THE_THIEF"
                  ? "#333"
                  : "#fff";
            ctx.beginPath();
            ctx.arc(dx * 0.5, dz * 0.5, 3, 0, Math.PI * 2);
            ctx.fill();
          });

          // Pedestrians
          pedestrians.forEach((ped) => {
            if (ped.dead) return;
            const dx = ped.mesh.position.x - pPos.x;
            const dz = ped.mesh.position.z - pPos.z;
            ctx.fillStyle = ped.personality ? "#ffd76e" : "#c7b9a2";
            ctx.fillRect(dx * 0.5 - 1, dz * 0.5 - 1, 2, 2);
          });

          // Civilian traffic
          trafficRef.current?.getVehicles().forEach((vehicle) => {
            const dx = vehicle.mesh.position.x - pPos.x;
            const dz = vehicle.mesh.position.z - pPos.z;
            ctx.fillStyle = "#9aa6b2";
            ctx.fillRect(dx * 0.5 - 2, dz * 0.5 - 2, 4, 4);
          });

          // Police
          policeCars.forEach((pc) => {
            if (!pc.hijacked) {
              const dx = pc.mesh.position.x - pPos.x;
              const dz = pc.mesh.position.z - pPos.z;
              ctx.fillStyle = "#0066ff";
              ctx.beginPath();
              ctx.arc(dx * 0.5, dz * 0.5, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          });

          ctx.restore();

          // Player arrow
          ctx.fillStyle = "white";
          ctx.beginPath();
          ctx.moveTo(100, 95);
          ctx.lineTo(105, 105);
          ctx.lineTo(100, 103);
          ctx.lineTo(95, 105);
          ctx.fill();
        }
      }

      // === GAMEPLAY ===
      if (cameraMode === "follow") {
        if (laserTimer > 0) {
          laserTimer--;
          if (laserTimer <= 0) laser.visible = false;
        }

        // Movement
        if (playerState === "driving") {
          const joy = moveAxisRef.current;
          const thr = Math.max(
            -1,
            Math.min(
              1,
              (keys["w"] || keys["arrowup"] ? 1 : 0) -
                (keys["s"] || keys["arrowdown"] ? 1 : 0) -
                joy.y,
            ),
          );
          const str = Math.max(
            -1,
            Math.min(
              1,
              (keys["a"] || keys["arrowleft"] ? 1 : 0) -
                (keys["d"] || keys["arrowright"] ? 1 : 0) -
                joy.x,
            ),
          );
          // The rest of the city counts speed per sixtieth of a second.
          const dt = Math.min(deltaTime, 0.05);
          motion.speed = speed * 60;
          activeCar.rotation.y += drive(
            motion,
            { gas: thr, steer: str, drift: keys["shift"] || keys[" "] },
            dt,
          );
          const nextPos = new THREE.Vector3(motion.slip, 0, motion.speed)
            .multiplyScalar(dt)
            .applyAxisAngle(UPWARDS, activeCar.rotation.y)
            .add(activeCar.position);

          for (const b of colliders) {
            if (!circleColliderPenetration(nextPos, 3, b, colliderPush))
              continue;
            // Out of the wall, and on along it.
            nextPos.add(colliderPush);
            const away = Math.hypot(colliderPush.x, colliderPush.z);
            if (away < 1e-6) continue;
            const hit = glance(
              motion,
              activeCar.rotation.y,
              colliderPush.x / away,
              colliderPush.z / away,
            );
            if (hit > 14 && now - lastCarImpact > 220) {
              lastCarImpact = now;
              bumps++;
              health -= 1;
              applyVehicleDamage(activeCar, Math.min(0.35, hit / 120));
              spawnImpactSparks(nextPos.x, 1.3, nextPos.z, 7, 0xffaa33);
            }
          }
          speed = motion.speed / 60;

          {
            const trafficVehicles = trafficRef.current?.getVehicles() ?? [];
            for (const vehicle of trafficVehicles) {
              const dx = nextPos.x - vehicle.mesh.position.x;
              const dz = nextPos.z - vehicle.mesh.position.z;
              const hitRadius =
                VEHICLE_STATS[vehicle.type].hitRadius *
                worldSettings.vehicleScale;
              if (dx * dx + dz * dz < hitRadius * hitRadius) {
                const pushDir = new THREE.Vector3(dx, 0, dz);
                if (pushDir.lengthSq() < 0.0001) {
                  pushDir.copy(
                    new THREE.Vector3(0, 0, 1).applyQuaternion(
                      activeCar.quaternion,
                    ),
                  );
                }
                pushDir.normalize();
                // Out of each other, and no further.
                nextPos.addScaledVector(
                  pushDir,
                  Math.max(0, hitRadius - Math.hypot(dx, dz)),
                );
                vehicle.mesh.position.add(pushDir.clone().multiplyScalar(-1.2));
                const impactSpeed = Math.abs(speed);
                glance(motion, activeCar.rotation.y, pushDir.x, pushDir.z);
                speed = (motion.speed / 60) * 0.85;
                vehicle.speed *= worldSettings.softTraffic ? 0.65 : 0.35;
                if (!worldSettings.softTraffic) health -= 1;
                if (now - lastCarImpact > 220) {
                  lastCarImpact = now;
                  bumps++;
                  if (!worldSettings.softTraffic) {
                    const dmgAmt = Math.min(0.4, impactSpeed * 0.6);
                    applyVehicleDamage(activeCar, dmgAmt);
                    applyVehicleDamage(vehicle.mesh, dmgAmt);
                    vehicle.damage = vehicle.mesh.userData.damage || 0;
                  }
                  spawnImpactSparks(
                    vehicle.mesh.position.x,
                    1.3,
                    vehicle.mesh.position.z,
                    worldSettings.softTraffic ? 3 : 9,
                    0xffcc55,
                  );
                }
                if (!worldSettings.softTraffic) {
                  spawnMoneyDrop(
                    vehicle.mesh.position.x,
                    vehicle.mesh.position.z,
                    6 + Math.floor(Math.random() * 14),
                    pushDir.clone().multiplyScalar(0.2),
                  );
                }
                break;
              }
            }
          }

          activeCar.position.copy(nextPos);
        } else {
          // Walking
          speed = 0;
          const joy = moveAxisRef.current;
          const joyMag = Math.hypot(joy.x, joy.y);
          const sprinting =
            (keys["shift"] &&
              (keys["w"] || keys["a"] || keys["s"] || keys["d"])) ||
            joyMag > 0.93;
          const beat = Math.min(3, deltaTime * 60);
          const walkSpeed = (sprinting ? 0.82 : 0.42) * beat;
          const step = stepAlong(
            view,
            (keys["d"] ? 1 : 0) - (keys["a"] ? 1 : 0) + joy.x,
            (keys["w"] ? 1 : 0) - (keys["s"] ? 1 : 0) - joy.y,
          );
          if (step) {
            lastMoved = now;
            playerGroup.position.x += step.x * walkSpeed;
            playerGroup.position.z += step.z * walkSpeed;
            const heading = Math.atan2(step.x, step.z);
            playerGroup.rotation.y +=
              turnTo(playerGroup.rotation.y, heading) *
              Math.min(1, 0.22 * beat);
            // The camera drifts round behind you, unless you are holding it.
            if (now - camCtlRef.current.lastTouch > 900)
              view += Math.sin(turnTo(view, heading)) * 0.018 * beat;
          }

          colliders.forEach((b) => {
            if (
              circleColliderPenetration(
                playerGroup.position,
                1,
                b,
                colliderPush,
              )
            ) {
              playerGroup.position.add(colliderPush);
            }
          });

          const footVehicleMeshes: THREE.Group[] = [
            activeCar,
            ...(trafficRef.current?.getVehicles().map((v) => v.mesh) ?? []),
            ...policeCars
              .filter((pc) => !pc.hijacked && pc.mesh !== activeCar)
              .map((pc) => pc.mesh),
          ];
          footVehicleMeshes.forEach((vehicleMesh) => {
            const dist = playerGroup.position.distanceTo(vehicleMesh.position);
            if (dist < 4.5) {
              const push = playerGroup.position
                .clone()
                .sub(vehicleMesh.position);
              if (push.lengthSq() > 0.0001) {
                push.setY(0).normalize();
                playerGroup.position.add(push.multiplyScalar(0.6));
              }
            }
          });
        }

        // Thief following behavior
        if (thiefFollowing) {
          const thiefNPC = storyNPCs.find((n) => n.id === "THE_THIEF");
          if (thiefNPC) {
            if (playerState === "driving") {
              // Thief gets in the car (hidden)
              thiefNPC.mesh.visible = false;
            } else {
              thiefNPC.mesh.visible = true;
              const dist = thiefNPC.mesh.position.distanceTo(
                playerGroup.position,
              );
              if (dist > 4) {
                thiefNPC.mesh.lookAt(playerGroup.position);
                thiefNPC.mesh.translateZ(0.25);
              }
            }
          }
        }

        // Pedestrian AI - improved with target-based movement
        pedestrians.forEach((ped) => {
          if (ped.dead) return;

          const playerPos =
            playerState === "driving"
              ? activeCar.position
              : playerGroup.position;
          const distToPlayer = ped.mesh.position.distanceTo(playerPos);
          const drivingSpeed = playerState === "driving" ? Math.abs(speed) : 0;

          // Step out of the way when the player is on foot and gets close —
          // but named characters hold still and greet you instead (see the
          // walk-up-to-talk block above), otherwise they'd flee mid-dialogue.
          if (
            playerState === "walking" &&
            distToPlayer < 3.5 &&
            !ped.personality
          ) {
            sendPedestrianAway(ped, playerPos);
          }

          // Flee from approaching cars
          if (
            playerState === "driving" &&
            distToPlayer < 18 &&
            drivingSpeed > 0.25 &&
            ped.state !== "fleeing"
          ) {
            ped.state = "fleeing";
            const awayFromCar = ped.mesh.position
              .clone()
              .sub(playerPos)
              .normalize();
            ped.targetX = ped.mesh.position.x + awayFromCar.x * 20;
            ped.targetZ = ped.mesh.position.z + awayFromCar.z * 20;
          }

          ped.mesh.position.y = drift(ped.speed * 900, now);
          const height = ped.mesh.position.y;
          const heard = mind.crowd !== "walk" && distToPlayer < 110;

          // State machine
          if (heard && mind.crowd === "freeze") {
            // Everyone holds their breath.
          } else if (heard && mind.crowd === "dance") {
            const beat = now * 0.007 * pace + ped.speed * 300;
            ped.mesh.rotation.y += 0.07 * pace * Math.sin(beat * 0.5);
            ped.mesh.rotation.z = Math.sin(beat) * 0.16;
            ped.mesh.position.y = height + Math.abs(Math.sin(beat)) * 0.9;
          } else if (heard && mind.crowd === "follow") {
            ped.mesh.lookAt(playerPos.x, height, playerPos.z);
            // Each keeps a different distance, so they circle, not pile up.
            const near = 7 + ((ped.speed * 1000) % 7);
            if (distToPlayer > near) ped.mesh.translateZ(0.16 * pace);
          } else if (heard && mind.crowd === "flee") {
            ped.mesh.lookAt(playerPos.x, height, playerPos.z);
            ped.mesh.rotateY(Math.PI);
            ped.mesh.translateZ(0.2 * pace);
          } else if (ped.state === "fleeing") {
            // Run away fast
            const toTarget = new THREE.Vector3(
              ped.targetX - ped.mesh.position.x,
              0,
              ped.targetZ - ped.mesh.position.z,
            );
            if (toTarget.length() < 2 || distToPlayer > 30) {
              ped.state = "walking";
              const newTarget = pickPedTarget(ped);
              ped.targetX = newTarget.x;
              ped.targetZ = newTarget.z;
            } else {
              ped.mesh.lookAt(ped.targetX, height, ped.targetZ);
              ped.mesh.translateZ(ped.speed * 3 * pace); // Run fast
            }
          } else if (ped.state === "idle") {
            ped.idleTimer--;
            if (ped.idleTimer <= 0) {
              ped.state = "walking";
              const newTarget = pickPedTarget(ped);
              ped.targetX = newTarget.x;
              ped.targetZ = newTarget.z;
            }
          } else {
            // Walking state - move toward target
            const toTarget = new THREE.Vector3(
              ped.targetX - ped.mesh.position.x,
              0,
              ped.targetZ - ped.mesh.position.z,
            );

            if (toTarget.length() < 2) {
              // Reached target - either idle or get new target
              if (Math.random() < 0.3) {
                ped.state = "idle";
                ped.idleTimer = 60 + Math.random() * 120;
              } else {
                const newTarget = pickPedTarget(ped);
                ped.targetX = newTarget.x;
                ped.targetZ = newTarget.z;
              }
            } else {
              ped.mesh.lookAt(ped.targetX, height, ped.targetZ);
              ped.mesh.translateZ(ped.speed * pace);
            }
          }

          // Hit by car - require much higher speed, smaller hitbox
          const hitDistance = ped.mesh.position.distanceTo(playerPos);
          const speedThreshold = 0.7; // Much higher - need to be going fast

          if (
            worldSettings.softTraffic &&
            drivingSpeed > 0.2 &&
            hitDistance < 4
          ) {
            sendPedestrianAway(ped, playerPos);
            ped.state = "fleeing";
          } else if (
            hitDistance < 2.5 * worldSettings.pedestrianScale &&
            drivingSpeed > speedThreshold
          ) {
            // Only count as hit if directly in front of car
            const carForward = new THREE.Vector3(0, 0, 1).applyQuaternion(
              activeCar.quaternion,
            );
            const toPed = ped.mesh.position.clone().sub(playerPos).normalize();
            const dotProduct = carForward.dot(toPed);

            if (dotProduct > 0.5) {
              // Must be in front of car
              health -= 1;
              // Smaller wanted increase, cap at 3 for pedestrian hits
              wantedLevel = Math.min(wantedLevel + 0.5, 3);
              ped.dead = true;
              ped.mesh.rotation.x = -Math.PI / 2;
              ped.mesh.position.y = 0.5;
              spawnMoneyDrop(
                ped.mesh.position.x,
                ped.mesh.position.z,
                8 + Math.floor(Math.random() * 18),
                new THREE.Vector3(
                  (Math.random() - 0.5) * 0.2,
                  0.12,
                  (Math.random() - 0.5) * 0.2,
                ),
              );
              const flyDir = ped.mesh.position
                .clone()
                .sub(playerPos)
                .normalize()
                .multiplyScalar(5);
              ped.mesh.position.add(flyDir);
            }
          } else if (
            hitDistance < 4 &&
            drivingSpeed > 0.2 &&
            drivingSpeed <= speedThreshold
          ) {
            // Pedestrians dodge slow-moving cars
            const awayFromCar = ped.mesh.position
              .clone()
              .sub(playerPos)
              .normalize();
            ped.mesh.position.add(awayFromCar.multiplyScalar(0.5));
          }
        });

        for (let i = moneyDrops.length - 1; i >= 0; i--) {
          const drop = moneyDrops[i];
          drop.life--;
          drop.velocity.y -= 0.014;
          drop.mesh.position.add(drop.velocity);
          drop.mesh.rotation.y += 0.18;
          drop.mesh.rotation.x += 0.06;

          if (drop.mesh.position.y <= 0.45) {
            drop.mesh.position.y = 0.45;
            drop.velocity.y *= -0.35;
            drop.velocity.x *= 0.92;
            drop.velocity.z *= 0.92;
          }

          const collector =
            playerState === "driving"
              ? activeCar.position
              : playerGroup.position;
          if (drop.mesh.position.distanceTo(collector) < 3) {
            collectMoneyDrop(i);
            continue;
          }

          if (drop.life <= 0) {
            scene.remove(drop.mesh);
            moneyDrops.splice(i, 1);
          }
        }

        for (let i = impactSparks.length - 1; i >= 0; i--) {
          const s = impactSparks[i];
          s.life--;
          s.velocity.y -= 0.03;
          s.mesh.position.add(s.velocity);
          s.mesh.scale.multiplyScalar(0.9);
          if (s.life <= 0) {
            scene.remove(s.mesh);
            impactSparks.splice(i, 1);
          }
        }

        // === PROCEDURAL GENERATION ===
        if (frame % 300 === 0 && cityRef.current) {
          // Every 5 seconds
          const pPos =
            playerState === "driving"
              ? activeCar.position
              : playerGroup.position;

          // Update progress
          cityRef.current.updateProgress(
            money,
            stats.respect,
            missionSystemRef.current?.getMariaAffection() || 50,
            new Set(completedMissions),
          );

          // Generate buildings near player
          cityRef.current.generateNearPlayer(pPos.x, pPos.z);

          // Add this helper function:
          const getZoneTagline = (zoneName: string): string => {
            const taglines: Record<string, string> = {
              Südstadt: "Wo Träume geboren werden...  und sterben",
              Innenstadt: "Das Herz von Nürnberg",
              Erlenstegen: "Wo das Geld wohnt",
              "Industriegebiet Hafen": "Hier wird geschuftet",
              "Wöhrder See": "Entspannung pur",
              Gostenhof: "Multikulti mit Charme",
              // English versions
              "Grove Street": "Home.  At least it was before.. .",
              Downtown: "Where deals are made",
              Vinewood: "Dreams and schemes",
              "Industrial District": "Hard work, harder people",
              "Santa Maria Beach": "Sun, sand, and secrets",
              "El Corona": "Family first",
            };
            return taglines[zoneName] || "";
          };

          // Show zone notification
          // Zone notification - subtle, not dialogue
          const currentZone = cityRef.current.getPlayerZone(pPos.x, pPos.z);
          if (currentZone && currentZone.name !== lastZoneName) {
            lastZoneName = currentZone.name;
            showNotification(
              "zone",
              currentZone.name,
              getZoneTagline(currentZone.name),
              4000,
            );
            // NO speak() call - silent!
          }
        }

        // === POLICE AI WITH WARNINGS ===
        const targetPos =
          playerState === "driving" ? activeCar.position : playerGroup.position;
        // pass the camera's ground-plane forward so traffic never pops into
        // existence inside the player's field of view
        camera.getWorldDirection(_trafficViewDir);
        _trafficViewDir.y = 0;
        _trafficViewDir.normalize();
        trafficRef.current?.update(targetPos, _trafficViewDir);

        // Spawn police based on wanted level - much slower spawn rate
        // Max 1 car at 1 star, 2 at 2 stars, etc. - GTA style gradual response
        const maxPolice = Math.min(wantedLevel, 3); // Cap at 3 police cars
        if (
          wantedLevel > 0 &&
          policeCars.filter((pc) => !pc.hijacked).length < maxPolice &&
          frame % 600 === 0 // Much slower spawn (every 10 sec instead of 1.6 sec)
        ) {
          // Spawn police away from player, not on top of them
          const newCop = createPoliceCar();
          const spawnAngle = Math.random() * Math.PI * 2;
          const spawnDist = 80 + Math.random() * 40; // 80-120 units away
          newCop.mesh.position.set(
            targetPos.x + Math.cos(spawnAngle) * spawnDist,
            0,
            targetPos.z + Math.sin(spawnAngle) * spawnDist,
          );
          policeCars.push(newCop);
        }

        // Wanted level decay over time when not committing crimes
        if (wantedLevel > 0 && frame % 1800 === 0) {
          // Every 30 seconds
          wantedLevel = Math.max(0, wantedLevel - 0.25); // Slow decay
          if (wantedLevel < 0.5) wantedLevel = 0; // Clear if very low
        }

        if (frame % 300 === 0 && cityRef.current) {
          const pPos =
            playerState === "driving"
              ? activeCar.position
              : playerGroup.position;

          // Check for nearby building to interact with (non-blocking)
          const nearbyBuilding = cityRef.current.getBuildingAt(
            pPos.x,
            pPos.z,
            6,
          );
          if (nearbyBuilding && !dialogueOpenRef.current) {
            // Only if not already showing dialogue
            handleBuildingInteraction(nearbyBuilding); // No await - fire and forget
          }
        }

        policeCars.forEach((pc, idx) => {
          if (pc.hijacked) return;

          // Siren flash
          if (frame % 15 === 0) {
            pc.sirens[0].visible = !pc.sirens[0].visible;
            pc.sirens[1].visible = !pc.sirens[1].visible;
          }

          // IMPROVED collision detection with player car
          if (playerState === "driving") {
            const distToCar = pc.mesh.position.distanceTo(activeCar.position);
            if (distToCar < 5) {
              // Collision radius
              health -= 2;

              // Push both vehicles apart
              const pushDir = activeCar.position
                .clone()
                .sub(pc.mesh.position)
                .normalize();
              activeCar.position.add(pushDir.multiplyScalar(2));
              pc.mesh.position.add(pushDir.multiplyScalar(-1));

              // Slow both down
              speed *= 0.5;
              pc.speed *= 0.3;

              // Increase wanted level on collision
              if (wantedLevel > 0) {
                wantedLevel = Math.min(wantedLevel + 0.5, 5);
              }
            }
          }

          const toPlayer = targetPos.clone().sub(pc.mesh.position);
          const distToPlayer = toPlayer.length();

          // close enough + wanted = arrest: fine, respawn, wanted cleared
          if (
            wantedLevel > 0 &&
            distToPlayer < 7 &&
            !pc.hijacked &&
            performance.now() - lastBust > 8000 &&
            !interiorRef.current?.isInside()
          ) {
            lastBust = performance.now();
            wantedLevel = 0;
            money = Math.max(0, money - 150);
            moneyRef.current = money;
            count("stamps", 1);
            count("trust", -5);
            showNotification(
              "location",
              "🚔 BUSTED",
              "Die Polizei hat dich erwischt — 150€ Strafe",
              5000,
            );
            playerState = "walking";
            playerGroup.visible = true;
            setOnFoot(true);
            void radio.setInVehicle(false);
            playerGroup.position.set(
              worldSpawn.position.x,
              0,
              worldSpawn.position.z,
            );
          }
          if (wantedLevel > 0 && distToPlayer < 250) {
            // Police state machine
            const now = Date.now();

            if (pc.state === "patrol" && wantedLevel > 0) {
              pc.state = "warning";
              pc.warningsIssued = 0;
            }

            if (pc.state === "warning") {
              // Issue warnings before pursuit - longer intervals
              if (now - pc.lastWarningTime > 8000 && pc.warningsIssued < 3) {
                pc.warningsIssued++;
                pc.lastWarningTime = now;

                const warnings = [
                  "This is LSPD! Pull over NOW!",
                  "Final warning! Stop your vehicle!",
                  "Suspect is not complying. All units pursue!",
                ];

                if (distToPlayer < 60) {
                  // Only warn when closer
                  handleDialogue({
                    title: "Officer",
                    text: warnings[pc.warningsIssued - 1],
                  });
                  speak(warnings[pc.warningsIssued - 1], 0.9, 1.1);
                  setTimeout(() => setDialogue(null), 3000);
                }
              }

              if (pc.warningsIssued >= 3) {
                pc.state = "pursuit";
              }

              // Much slower approach during warning phase
              pc.speed = Math.min(pc.speed + 0.005, 0.5);
            }

            if (pc.state === "pursuit") {
              // Pursuit but not overly aggressive
              pc.speed = Math.min(pc.speed + 0.01, 0.9); // Slower max speed
            }

            // Flanking behavior
            const offset = new THREE.Vector3(
              Math.sin(idx) * 20,
              0,
              Math.cos(idx) * 20,
            );
            const flankTarget = targetPos.clone().add(offset);
            const toFlank = flankTarget.sub(pc.mesh.position);
            const targetRot = Math.atan2(toFlank.x, toFlank.z);

            let rotDiff = targetRot - pc.mesh.rotation.y;
            while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
            while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
            pc.mesh.rotation.y += rotDiff * 0.05;
          } else if (wantedLevel === 0) {
            pc.state = "patrol";
            pc.speed *= 0.95;
            pc.warningsIssued = 0;
          }

          const dir = new THREE.Vector3(0, 0, pc.speed).applyQuaternion(
            pc.mesh.quaternion,
          );
          const nextPcPos = pc.mesh.position.clone().add(dir);

          // Collision with player
          if (
            playerState === "driving" &&
            nextPcPos.distanceTo(activeCar.position) < 6
          ) {
            health -= 1;
            pc.speed *= -0.5;
            const push = dir.clone().normalize().multiplyScalar(1.5);
            activeCar.position.add(push);
          } else {
            pc.mesh.position.copy(nextPcPos);
          }
        });

        // Mission markers: walking into one actually starts it. Complete it,
        // collect the reward, and the beacon jumps to the next active marker —
        // one legible cause-and-effect loop: beacon → walk in → reward → next.
        if (!initialBeaconSet && markers.length > 0) {
          initialBeaconSet = true;
          const first = markers.find((m) => m.active);
          if (first) {
            setWaypointFnRef.current?.(
              first.mesh.position.x,
              first.mesh.position.z,
            );
          }
        }
        const charPos =
          playerState === "driving" ? activeCar.position : playerGroup.position;
        markers.forEach((m) => {
          if (!m.active) return;
          m.mesh.rotation.y += 0.05;
          const mdx = charPos.x - m.mesh.position.x;
          const mdz = charPos.z - m.mesh.position.z;
          if (mdx * mdx + mdz * mdz < 36) {
            // Story encounters are pedestrian-scale interactions. Driving
            // through the marker should not silently consume the mission.
            if (m.npcId && playerState !== "walking") return;

            m.active = false;
            scene.remove(m.mesh);
            missionIndex++;

            if (m.npcId) {
              const giver = storyNPCs.find((npc) => npc.id === m.npcId);
              showNotification("mission", "MISSION STARTED", m.name, 4000);
              // The walk-up system normally opened this conversation earlier
              // in the frame. This fallback covers markers placed a little
              // farther from their giver.
              if (giver && !storyNpcNear.has(giver.id)) {
                storyNpcNear.add(giver.id);
                void interactWithStoryNPC(giver);
              }
            } else {
              const lesson = m.lesson;
              const rewardMoney = lesson?.reward?.money ?? 50;
              const xp = lesson?.reward?.xp ?? 25;
              money += rewardMoney;
              moneyRef.current = money;
              if (lesson) manager.finishLesson(lesson.subject, lesson.id, xp);
              count("stamps", 1);
              count("trust", 1);
              showNotification(
                "mission",
                lesson ? lesson.titleDe : m.name,
                `+${xp} XP · +$${rewardMoney}`,
                5000,
              );
              handleDialogue({
                title: lesson ? lesson.titleDe : m.name,
                text:
                  (lesson ? `${lesson.description}\n\n` : "") +
                  `+${xp} XP · +$${rewardMoney}`,
              });
              setTimeout(() => setDialogue(null), 6000);
            }

            const next = markers.find((x) => x.active);
            if (next) {
              setWaypointFnRef.current?.(
                next.mesh.position.x,
                next.mesh.position.z,
              );
              showNotification("zone", "NÄCHSTE MISSION", next.name, 3000);
            }
          }
        });

        // Camera follow
        const focusObj = playerState === "driving" ? activeCar : playerGroup;
        const cc = camCtlRef.current;
        const onFootNow = playerState === "walking";
        if (onFootNow) {
          if (!wasOnFoot) view = playerGroup.rotation.y;
          view += cc.yaw;
          cc.yaw = 0;
        } else if (wasOnFoot) {
          cc.yaw = turnTo(activeCar.rotation.y, view);
          cc.lastTouch = 0;
        }
        wasOnFoot = onFootNow;
        // ease the orbit back behind the player a moment after letting go
        if (performance.now() - cc.lastTouch > 2500) {
          cc.yaw *= 0.97;
          if (Math.abs(cc.yaw) < 0.002) cc.yaw = 0;
        }
        const offset = new THREE.Vector3(0, 10 * cc.pitch, -22);
        offset.multiplyScalar(cc.zoom * size);
        offset.applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          onFootNow ? view : cc.yaw,
        );
        if (speed > 0.8) {
          offset.x += (Math.random() - 0.5) * 0.2;
          offset.y += (Math.random() - 0.5) * 0.2;
        }
        if (!onFootNow) offset.applyQuaternion(focusObj.quaternion);
        const camTarget = focusObj.position.clone().add(offset);
        // A finger on the camera wants an answer now, not in a moment.
        const held = onFootNow && performance.now() - cc.lastTouch < 300;
        const beatNow = Math.min(deltaTime, 0.1);
        camera.position.lerp(
          camTarget,
          1 - Math.exp(-beatNow * (held ? 21 : onFootNow ? 6 : 10)),
        );
        camera.lookAt(focusObj.position);
      } else {
        // Cutscene camera
        camera.position.lerp(cutsceneCamPos, 0.04);
        camera.lookAt(cutsceneTarget);
      }

      // === PHYSICS WORLD ===
      // relativity: the game has its own speed of light; approach it and
      // γ grows, the world visibly warps (FOV) — length contraction vibes
      const C_GAME = 2.2; // game-units/frame; autobahn terminal ≈ 1.5
      const v = Math.min(Math.abs(speed), C_GAME * 0.995);
      const gamma = 1 / Math.sqrt(1 - (v * v) / (C_GAME * C_GAME));
      if (cameraMode === "follow") {
        const targetFov = 75 + Math.min(30, (gamma - 1) * 45);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov += (targetFov - camera.fov) * 0.08;
          camera.updateProjectionMatrix();
        }
      }
      // non-locality + wave nature exhibits
      if (physicsWorld.portals) {
        physicsWorld.portals.update(now * 0.001);
        const rider = playerState === "driving" ? activeCar : playerGroup;
        const exit = physicsWorld.portals.check(rider.position);
        if (exit) {
          rider.position.copy(exit);
          if (playerState === "driving") speed *= 0.3; // arrive gently
        }
      }
      if (physicsWorld.doubleSlit) physicsWorld.doubleSlit.update(now * 0.001);

      // region map bookkeeping: live player marker + waypoint arrival
      {
        const rider = playerState === "driving" ? activeCar : playerGroup;
        playerMarkerRef.current.x = rider.position.x;
        playerMarkerRef.current.z = rider.position.z;
        playerMarkerRef.current.heading = rider.rotation.y;
        const wp = waypointRef.current;
        if (wp) {
          waypointBeaconMat.opacity = 0.35 + 0.18 * Math.sin(now / 260);
          const dx = rider.position.x - wp.x;
          const dz = rider.position.z - wp.z;
          if (dx * dx + dz * dz < 625) {
            // arrived (25 units) — the beacon has done its job
            waypointRef.current = null;
            waypointBeacon.visible = false;
          }
        }
      }

      // Update stats
      if (frame % 10 === 0) {
        const spot = (o: THREE.Object3D) => ({
          x: Math.round(o.position.x),
          z: Math.round(o.position.z),
          turn: Math.round(o.rotation.y * 10) / 10,
        });
        manager.note({
          money,
          health,
          wantedLevel,
          own: tally,
          place: interiorRef.current?.isInside()
            ? null
            : {
                osm: osmEnabled,
                car: spot(activeCar),
                me: playerState === "walking" ? spot(playerGroup) : null,
              },
        });
        setStats((s) => ({
          ...s,
          speed: (speed * 100).toFixed(0),
          health,
          wanted: wantedLevel,
          money,
          gamma: Math.round(gamma * 1000) / 1000,
          relationship: missionSystemRef.current?.getMariaAffection() || 50,
        }));
        // Bridge live driving stats to the Map of Meaning overlay
        window.dispatchEvent(
          new CustomEvent("meaningmap:stats", {
            detail: { health, wanted: wantedLevel, speed: speed * 100, money },
          }),
        );
      }

      if (interiorRef.current?.isInside()) {
        interiorRef.current.updateFPVControls(camera, keys);
        renderer.render(scene, camera);
        // NOTE: no requestAnimationFrame here — animate() already schedules
        // itself at the top. A second one doubled the callbacks every frame
        // (exponential) and froze the whole browser after ~1s inside.
        return; // Skip exterior game logic when inside
      }

      if (neuralCityRef.current) {
        neuralCityRef.current.update(deltaTime, playerGroup.position);
      }

      fewerPixels();
      renderer.render(scene, camera);
    }

    // Back to where you left off, or, on your first day, off the plane.
    {
      const place =
        before?.place?.osm === osmEnabled
          ? before.place
          : !before && airport
            ? { car: ARRIVALS, me: null }
            : null;
      const free = (at: { x: number; z: number }, radius: number) => {
        const p = new THREE.Vector3(at.x, 0, at.z);
        return !colliders.some((c) =>
          circleColliderPenetration(p, radius, c, colliderPush),
        );
      };
      if (place && free(place.car, 3.4)) {
        activeCar.position.set(place.car.x, 0, place.car.z);
        activeCar.rotation.y = place.car.turn;
        const { me } = place;
        if (me && free(me, 1)) {
          playerState = "walking";
          playerGroup.position.set(me.x, 0, me.z);
          playerGroup.rotation.y = me.turn;
          playerGroup.visible = true;
          setOnFoot(true);
          void radio.setInVehicle(false);
        }
        const you = me && playerState === "walking" ? me : place.car;
        camera.position.set(
          you.x - Math.sin(you.turn) * 24,
          12,
          you.z - Math.cos(you.turn) * 24,
        );
      }
      if (!before && airport) {
        // Look back at the terminal for a moment.
        camCtlRef.current.yaw = -0.85;
        camCtlRef.current.lastTouch = performance.now() + 3000;
        showNotification(
          "location",
          "Albrecht Dürer Airport",
          `You land with $${money}. Follow the light into town.`,
          7000,
        );
      }
    }

    animate();

    const onHide = () => {
      if (document.visibilityState === "hidden") manager.flush();
    };
    document.addEventListener("visibilitychange", onHide);

    // Resize handler
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

    // Then at the END, in the cleanup function, use the captured values:
    return () => {
      stopped = true;
      cancelAnimationFrame(animationFrameId);
      document.removeEventListener("visibilitychange", onHide);
      window.clearTimeout(savedTimer);
      manager.cleanup();
      clockEl.remove();
      cityLinkRef.current = null;
      garden.clear();
      trafficRef.current?.dispose();
      trafficRef.current = null;
      disposeKenneyCar(carGroup);
      parkedCars.forEach(disposeKenneyCar);
      policeCars.forEach((policeCar) => disposeKenneyCar(policeCar.mesh));
      airplanes.forEach((plane) => scene.remove(plane.mesh));
      moneyDrops.forEach((drop) => scene.remove(drop.mesh));
      ncaLifeRef.current?.destroy();
      ncaLifeRef.current = null;
      neuralCityRef.current?.dispose();
      neuralCityRef.current = null;
      void radio.dispose();
      if (radioRef.current === radio) radioRef.current = null;
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      camEl.removeEventListener("pointerdown", onCamDown);
      camEl.removeEventListener("pointermove", onCamMove);
      camEl.removeEventListener("pointerup", onCamUp);
      camEl.removeEventListener("pointercancel", onCamUp);
      camEl.removeEventListener("wheel", onCamWheel);
      if (editorCityKeyHandler) {
        window.removeEventListener("keydown", editorCityKeyHandler);
      }
      onKeyDownRef.current = null;
      neonGridRef.current?.dispose();
      neonGridRef.current = null;
      renderer.dispose();
      renderer.forceContextLoss();
      mountElement.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beginConversation, handleDialogue, handleReward, osmEnabled]);
  const neonGridNearLabel = neonGridHud.near
    ? NEON_GRID_TARGET_LABELS[neonGridHud.near]
    : null;
  return (
    <div
      style={{
        width: "100vw",
        height: "100dvh",
        overflow: "hidden",
        position: "relative",
        background: "#000",
      }}
    >
      <div
        ref={mountRef}
        style={{ width: "100%", height: "100dvh", position: "relative" }}
      />

      {!stats.isCutscene && (
        <div className={`ui ${styles.status}`}>
          <div className={styles.chip}>
            <b>${stats.money}</b>
            <span>
              {onFoot ? "on foot" : `${Math.abs(Number(stats.speed))} km/h`}
            </span>
            {stats.gamma > 1.02 && (
              <span title="Lorentz factor: you are approaching this game's speed of light">
                γ {stats.gamma.toFixed(2)}
              </span>
            )}
            {stats.relationship !== 50 && (
              <span>❤️ Maria {stats.relationship}%</span>
            )}
            {saved && <span title="Progress saved">💾</span>}
          </div>
          {(own.tokens > 0 || own.stamps > 0 || own.trust !== 0) && (
            <div className={styles.chip}>
              <span title="Tokens: words the city has said to you">
                🪙 {own.tokens}
              </span>
              <span title="Bureaucracy: stamps you collected">
                📎 {own.stamps}
              </span>
              <span title="Public: what people think of you">
                🤝 {own.trust}
              </span>
            </div>
          )}
          {stats.wanted > 0 && (
            <div
              className={styles.chip}
              role="img"
              aria-label={`Wanted: ${Math.ceil(stats.wanted)} of 5 stars`}
            >
              {"★".repeat(Math.ceil(stats.wanted))}
              <i>{"★".repeat(5 - Math.ceil(stats.wanted))}</i>
            </div>
          )}
          {stats.health < 100 && (
            <div
              className={styles.health}
              role="meter"
              aria-label="Health"
              aria-valuenow={Math.max(0, stats.health)}
            >
              <i style={{ width: `${Math.max(0, stats.health)}%` }} />
            </div>
          )}
          <button
            type="button"
            className={styles.minimap}
            onClick={() => setShowMap(true)}
            title="Map (M)"
            aria-label="Open the map"
          >
            <canvas ref={minimapRef} width={200} height={200} />
          </button>
        </div>
      )}

      {/* MAP — local by default, full region on request. Click anywhere to set
          a waypoint beacon. */}
      {showMap && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(4,8,4,0.94)",
            zIndex: 1100,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              width: "min(92vw, 130vh)",
              minHeight: 44,
              color: "#e5f4ff",
              fontFamily: "monospace",
              fontSize: isMobile ? 11 : 13,
              fontWeight: 700,
            }}
          >
            <button
              type="button"
              className="ui-btn"
              onClick={toggleOsm}
              aria-pressed={osmEnabled}
              title="Real streets from OpenStreetMap, or the small built city"
            >
              Real streets
            </button>
            <span>
              {osmEnabled
                ? showFullRegion
                  ? "FULL REGION"
                  : "LOCAL · AUFSEßPLATZ"
                : "CURATED CITY"}
            </span>
            {osmEnabled && (
              <button
                type="button"
                onClick={() => setShowFullRegion((current) => !current)}
                aria-pressed={showFullRegion}
                style={{
                  minHeight: 40,
                  padding: "8px 12px",
                  border: "1px solid rgba(125,231,255,0.55)",
                  borderRadius: 8,
                  background: "rgba(4,10,18,0.88)",
                  color: "#7de7ff",
                  fontFamily: "monospace",
                  fontSize: isMobile ? 10 : 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {showFullRegion ? "LOCAL MAP" : "FULL REGION"}
              </button>
            )}
          </div>
          <canvas
            ref={mapCanvasRef}
            onClick={onMapClick}
            style={{
              width: "min(92vw, 130vh)",
              height: "min(74vh, 92vw)",
              border: "2px solid rgba(255,255,255,0.35)",
              borderRadius: 12,
              cursor: "crosshair",
            }}
          />
          <div
            style={{
              color: "#cfe8cf",
              fontFamily: "monospace",
              fontSize: isMobile ? 11 : 13,
              lineHeight: 1.5,
              maxWidth: "calc(100vw - 24px)",
              padding: "0 12px",
              textAlign: "center",
              textShadow: "1px 1px 0 #000",
            }}
          >
            tap = waypoint beacon · M / ESC / ✕ = close ·{" "}
            {osmEnabled
              ? "Map data © OpenStreetMap contributors"
              : "Curated city · OSM off"}
          </div>
          <button
            onClick={() => setShowMap(false)}
            aria-label="Karte schließen"
            style={{
              position: "absolute",
              top: "max(12px, env(safe-area-inset-top))",
              right: 12,
              width: 52,
              height: 52,
              borderRadius: 26,
              border: "2px solid rgba(255,255,255,0.6)",
              background: "rgba(0,0,0,0.65)",
              color: "#fff",
              fontSize: 26,
              lineHeight: "48px",
              cursor: "pointer",
              touchAction: "manipulation",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Cutscene Bars */}
      {stats.isCutscene && (
        <>
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "12%",
              background: "black",
              zIndex: 10,
            }}
          />
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              width: "100%",
              height: "12%",
              background: "black",
              zIndex: 10,
            }}
          />
        </>
      )}

      {(dialogue || activeConversation) && (
        <section className={`ui ui-win ${styles.dialogue}`}>
          <header>
            <h2>{activeConversation?.name || dialogue?.title}</h2>
          </header>
          <div className="ui-body">
            {activeConversation ? (
              <div className={styles.turns}>
                {activeConversation.turns.slice(-8).map((turn, index) => (
                  <p key={`${turn.role}-${index}`} data-who={turn.role}>
                    {turn.text}
                  </p>
                ))}
                {conversationSending && <p data-who="npc">…</p>}
              </div>
            ) : (
              <p className={styles.line}>{dialogue?.text}</p>
            )}

            {activeConversation && (
              <form onSubmit={submitConversation}>
                <input
                  autoFocus
                  value={conversationInput}
                  onChange={(event) => setConversationInput(event.target.value)}
                  onFocus={letGoOfKeys}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === "Escape") closeDialogue();
                  }}
                  onKeyUp={(event) => event.stopPropagation()}
                  placeholder={`Say something to ${activeConversation.name}`}
                  aria-label={`Say something to ${activeConversation.name}`}
                  maxLength={400}
                  disabled={conversationSending}
                />
                <button
                  type="submit"
                  className="ui-btn ui-go"
                  disabled={!conversationInput.trim() || conversationSending}
                >
                  Say
                </button>
              </form>
            )}

            {dialogue?.options && !activeConversation && (
              <div className={styles.options}>
                {dialogue.options.map((opt, i) => (
                  <button
                    key={i}
                    type="button"
                    className="ui-btn"
                    onClick={() => opt.action?.()}
                  >
                    <small>{i + 1}</small>
                    {opt.text}
                  </button>
                ))}
              </div>
            )}

            {(activeConversation || !dialogue?.options) && (
              <button
                type="button"
                className={`ui-link ${styles.leave}`}
                onClick={closeDialogue}
              >
                {activeConversation ? "Say goodbye" : "Go on"}
              </button>
            )}
          </div>
        </section>
      )}

      {showSurrenderPrompt && (
        <div className={`ui ${styles.surrender}`}>
          <h2>Surrender?</h2>
          <button
            type="button"
            className="ui-btn ui-go"
            onClick={() => handleMobileAction("brake")}
          >
            Give up peacefully
          </button>
          <p>Or keep running.</p>
        </div>
      )}
      {showPrayerModal && (
        <PrayerModal
          onClose={() => setShowPrayerModal(false)}
          onPrayerComplete={() => {
            setStats((s) => ({ ...s, wanted: 0 }));
          }}
        />
      )}
      <div className={`ui ${styles.news}`} aria-live="polite">
        {!onFoot && radioBanner.visible && (
          <div className={styles.note}>
            <b>♪ {radioBanner.title}</b>
            <span>{radioBanner.subtitle}</span>
          </div>
        )}
        {notifications.map((notif) => (
          <div
            key={notif.id}
            className={styles.note}
            style={{ opacity: notif.opacity }}
          >
            <b>{notif.type === "money" ? `+${notif.title}` : notif.title}</b>
            {notif.subtitle && <span>{notif.subtitle}</span>}
          </div>
        ))}
      </div>
      {!onFoot && !isMobile && (
        <button
          type="button"
          className={`ui ui-btn ${styles.radio}`}
          onClick={() => void radioRef.current?.cycle()}
          title="Change the station (R)"
        >
          Radio
        </button>
      )}
      <CityMind
        link={cityLinkRef}
        quiet={Boolean(dialogue || activeConversation || showMap)}
        onType={letGoOfKeys}
      />
      <aside
        aria-label="Neon grid mission"
        hidden={!osmEnabled}
        style={{
          position: "absolute",
          left: "50%",
          bottom: isMobile ? 280 : 24,
          transform: "translateX(-50%)",
          zIndex: 25,
          width: isMobile ? "min(360px, calc(100vw - 32px))" : 380,
          padding: "12px 14px",
          border: "1px solid rgba(0, 229, 255, 0.55)",
          borderRadius: 12,
          background:
            "linear-gradient(135deg, rgba(5, 15, 28, 0.94), rgba(20, 8, 35, 0.88))",
          boxShadow: "0 0 28px rgba(0, 229, 255, 0.16)",
          color: "#e9f8ff",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            color: "#8df4ff",
            fontSize: isMobile ? 9 : 10,
            letterSpacing: "0.08em",
          }}
        >
          <span>NEON GRID // AUFSEßPLATZ</span>
          <span>{Math.round(neonGridHud.power * 100)}%</span>
        </div>
        <div
          style={{
            marginTop: 6,
            fontSize: isMobile ? 13 : 15,
            fontWeight: 800,
          }}
        >
          {neonGridHud.objective}
        </div>
        <div
          style={{
            marginTop: 4,
            color: "#9be7f2",
            fontSize: isMobile ? 10 : 11,
            lineHeight: 1.45,
          }}
        >
          {neonGridNearLabel
            ? onFoot
              ? `E // INTERACT WITH ${neonGridNearLabel}`
              : "EXIT VEHICLE · THEN E"
            : neonGridHud.detail}
          {neonGridHud.distance !== null
            ? ` · ${Math.round(neonGridHud.distance)}m`
            : ""}
        </div>
        <div
          style={{
            height: 5,
            marginTop: 9,
            overflow: "hidden",
            borderRadius: 3,
            background: "#162536",
          }}
        >
          <div
            style={{
              width: `${neonGridHud.power * 100}%`,
              height: "100%",
              background: "linear-gradient(90deg, #00e5ff, #ff4fd8, #ffd166)",
              transition: "width 0.35s ease",
            }}
          />
        </div>
      </aside>
      {/* Mobile Controls */}
      {isMobile && !showMap && (
        <MobileControls
          onMove={handleMobileMove}
          onAction={handleMobileAction}
          showMissionButton={true}
          useLabel={onFoot ? "Use" : "Get out"}
          onRadio={() => void radioRef.current?.cycle()}
        />
      )}

      {/* Mission Overview (works on both mobile and desktop) */}
      {/* {showMissions && gameManagerRef.current?.getProgress() && (
          // <MissionOverview
          //   progress={gameManagerRef.current.getProgress()!}
          //   onClose={() => setShowMissions(false)}
          // />
        )} */}
    </div>
  );
}
function createTextTexture(
  signText: string,
  textColor: string = "#ffffff",
  bgColor: string = "#222222",
  fontSize: number = 32,
): THREE.Texture {
  // Create a canvas for the text
  const padding = Math.max(8, Math.floor(fontSize * 0.4));
  const font = `bold ${fontSize}px Arial, sans-serif`;

  // Measure text first using a temporary canvas context
  const tempCanvas = document.createElement("canvas");
  const tempCtx = tempCanvas.getContext("2d")!;
  tempCtx.font = font;
  const metrics = tempCtx.measureText(signText);
  const textWidth = Math.ceil(metrics.width);
  const textHeight = Math.ceil(fontSize * 1.4);

  // Make canvas size power-of-two for better GPU sampling
  const toPow2 = (n: number) => {
    let p = 1;
    while (p < n) p <<= 1;
    return p;
  };
  const canvasWidth = toPow2(textWidth + padding * 2);
  const canvasHeight = toPow2(textHeight + padding * 2);

  const canvas = document.createElement("canvas");
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    // Fallback texture if 2D context is unavailable
    const fallback = new THREE.Texture();
    return fallback;
  }

  // Background with slight rounded rect
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  const radius = Math.min(12, Math.floor(padding * 0.6));
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.moveTo(padding + radius, padding);
  ctx.lineTo(canvasWidth - padding - radius, padding);
  ctx.quadraticCurveTo(
    canvasWidth - padding,
    padding,
    canvasWidth - padding,
    padding + radius,
  );
  ctx.lineTo(canvasWidth - padding, canvasHeight - padding - radius);
  ctx.quadraticCurveTo(
    canvasWidth - padding,
    canvasHeight - padding,
    canvasWidth - padding - radius,
    canvasHeight - padding,
  );
  ctx.lineTo(padding + radius, canvasHeight - padding);
  ctx.quadraticCurveTo(
    padding,
    canvasHeight - padding,
    padding,
    canvasHeight - padding - radius,
  );
  ctx.lineTo(padding, padding + radius);
  ctx.quadraticCurveTo(padding, padding, padding + radius, padding);
  ctx.closePath();
  ctx.fill();

  // Text
  ctx.font = font;
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Optional subtle shadow for readability
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = Math.floor(fontSize * 0.15);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.floor(fontSize * 0.08);

  ctx.fillText(signText || "", canvasWidth / 2, canvasHeight / 2);

  // Create THREE texture
  const texture = new THREE.Texture(canvas);
  texture.needsUpdate = true;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  return texture;
}
