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
const logisticsTitle = "Overclocked City — Logistics at the edge";
const logisticsDescription =
  "Route packages, tune cooling, and overclock a living city while balancing throughput, heat, stability, and score.";

function queryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getMode(value: string | string[] | undefined): GameMode {
  const mode = queryValue(value);
  return mode === "2d" || mode === "kaivos" || mode === "logistics"
    ? mode
    : "3d";
}

export function generateMetadata({ searchParams }: GamePageProps): Metadata {
  const mode = getMode(searchParams?.mode);
  const kaivosMode = mode === "kaivos";
  const logisticsMode = mode === "logistics";
  const title = kaivosMode
    ? kaivosTitle
    : logisticsMode
      ? logisticsTitle
      : gameTitle;
  const description = kaivosMode
    ? kaivosDescription
    : logisticsMode
      ? logisticsDescription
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
      url: logisticsMode
        ? "/game?mode=logistics"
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
