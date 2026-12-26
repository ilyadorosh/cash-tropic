import type { Metadata } from "next";
import GameClient from "./GameClient";
import type { GameMode } from "./GameModeSwitcher";

interface GamePageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

const kaivosTitle = "Kaivos — Play with the Fourth Dimension";
const kaivosDescription =
  "Drive a seed-generated 4D world. Slide between slices, phase through local walls, take portals, bend the topology, and build.";
const viceTitle = "Vice Mitte — Neon Nights in Nürnberg";
const viceDescription =
  "Drive through real Nürnberg Mitte streets in an original synthwave world with landmark missions and procedural radio.";
const gameTitle = "Action in Love — Explore, Build, Play";
const gameDescription =
  "Explore the Action in Love game world in 2D and 3D, cruise neon Nürnberg Mitte, or switch to Kaivos and play with the fourth dimension.";

function queryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getMode(value: string | string[] | undefined): GameMode {
  const mode = queryValue(value);
  return mode === "2d" || mode === "kaivos" || mode === "vice" ? mode : "3d";
}

export function generateMetadata({ searchParams }: GamePageProps): Metadata {
  const mode = getMode(searchParams?.mode);
  const kaivosMode = mode === "kaivos";
  const viceMode = mode === "vice";
  const title = kaivosMode ? kaivosTitle : viceMode ? viceTitle : gameTitle;
  const description = kaivosMode
    ? kaivosDescription
    : viceMode
      ? viceDescription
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
      url: mode === "3d" ? "/game" : `/game?mode=${mode}`,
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
