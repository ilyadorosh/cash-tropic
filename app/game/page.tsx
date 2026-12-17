import type { Metadata } from "next";
import GameClient from "./GameClient";
import type { GameMode } from "./GameModeSwitcher";

interface GamePageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

const kaivosTitle = "Kaivos — Play with the Fourth Dimension";
const kaivosDescription =
  "Drive a seed-generated 4D world. Slide between slices, phase through local walls, take portals, bend the topology, and build.";
const gameTitle = "Action in Love — Explore, Build, Play";
const gameDescription =
  "Explore the Action in Love game world in 2D and 3D, or switch to Kaivos and play with the fourth dimension.";
const bloomTitle = "0D → 5D — Reverse Battle Royale of Meaning";
const bloomDescription =
  "Start as a point, pulse value into existence, and expand reality through line, field, volume, time, and meaning.";

function queryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getMode(value: string | string[] | undefined): GameMode {
  const mode = queryValue(value);
  if (mode === "0d" || mode === "bloom") return "bloom";
  return mode === "2d" || mode === "kaivos" ? mode : "3d";
}

export function generateMetadata({ searchParams }: GamePageProps): Metadata {
  const mode = getMode(searchParams?.mode);
  const kaivosMode = mode === "kaivos";
  const bloomMode = mode === "bloom";
  const title = bloomMode ? bloomTitle : kaivosMode ? kaivosTitle : gameTitle;
  const description = bloomMode
    ? bloomDescription
    : kaivosMode
      ? kaivosDescription
      : gameDescription;
  const image = kaivosMode
    ? "/kaivos/opengraph-image"
    : "/game/opengraph-image";

  return {
    title: { absolute: title },
    description,
    openGraph: {
      title,
      description,
      url: bloomMode
        ? "/game?mode=bloom"
        : kaivosMode
          ? "/game?mode=kaivos"
          : "/game",
      siteName: "Action in Love",
      type: "website",
      locale: "en_US",
      images: [{ url: image, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default function GamePage({ searchParams }: GamePageProps) {
  return <GameClient initialMode={getMode(searchParams?.mode)} />;
}
