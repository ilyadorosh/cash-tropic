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
const logisticsTitle = "Overclocked City — Logistics at the edge";
const logisticsDescription =
  "Route packages, tune cooling, and overclock a living city while balancing throughput, heat, stability, and score.";
const simCityTitle = "SimCity Logistics — Build the flow";
const simCityDescription =
  "Zone homes, shops, and factories, connect them with roads, and learn how congestion, workers, and deliveries shape a city.";
const fieldTitle = "Dig Lab — Excavate the free-energy field";
const fieldDescription =
  "Dig and seed a cellular automata lattice, explore energy and entropy, then send the resulting terrain into the main 3D city as a core sample.";
const bloomTitle = "0D → 5D — Reverse Battle Royale of Meaning";
const bloomDescription =
  "Start as a point, pulse value into existence, and expand reality through line, field, volume, time, and meaning.";
const loopTitle = "Black Hole Slingshot — Action in Love Play Loop";
const loopDescription =
  "Start with Black Hole Slingshot, then move through live cellular automata, the love organ, and kind notes from the city.";

function queryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getMode(value: string | string[] | undefined): GameMode {
  const mode = queryValue(value);
  if (mode === "0d") return "bloom";
  if (mode === "heaven") return "cosmos";
  return mode === "loop" ||
    mode === "2d" ||
    mode === "3d" ||
    mode === "cave" ||
    mode === "cosmos" ||
    mode === "ukraine" ||
    mode === "sort" ||
    mode === "earth" ||
    mode === "kaivos" ||
    mode === "logistics" ||
    mode === "simcity" ||
    mode === "field" ||
    mode === "vice" ||
    mode === "bloom"
    ? mode
    : "loop";
}

export function generateMetadata({ searchParams }: GamePageProps): Metadata {
  const mode = getMode(searchParams?.mode);
  const titles: Partial<Record<GameMode, string>> = {
    loop: loopTitle,
    cave: "Undercity, Action in Love",
    cosmos: "Slingshot Cosmos, Action in Love",
    ukraine: "Under Ukraine, Action in Love",
    sort: "Sand Sort, Action in Love",
    earth: "Earthworks, Action in Love",
    kaivos: kaivosTitle,
    logistics: logisticsTitle,
    simcity: simCityTitle,
    field: fieldTitle,
    vice: viceTitle,
    bloom: bloomTitle,
  };
  const descriptions: Partial<Record<GameMode, string>> = {
    loop: loopDescription,
    cave: "A cave where every grain falls, flows or burns, and wishes come true.",
    ukraine:
      "Truskavets, Lviv, Rivne, Kyiv and Odesa: dig through five towns, one summer around 2011, down to the sea.",
    earth:
      "Drive through a small Nuremberg and Fürth made of blocks. Talk to people, climb the towers, dig, and build.",
    sort: "Sort sand by hand, race six algorithms, and feel what twice as much costs.",
    cosmos:
      "You are a small planet. Press anywhere and space bends, so you fall along the curve, merge with other worlds, and grow into a star and a black hole.",
    kaivos: kaivosDescription,
    logistics: logisticsDescription,
    simcity: simCityDescription,
    field: fieldDescription,
    vice: viceDescription,
    bloom: bloomDescription,
  };
  const title = titles[mode] ?? gameTitle;
  const description = descriptions[mode] ?? gameDescription;
  const image =
    mode === "kaivos" ? "/kaivos/opengraph-image" : "/game/opengraph-image";

  return {
    title: { absolute: title },
    description,
    openGraph: {
      title,
      description,
      url: mode === "loop" ? "/game" : `/game?mode=${mode}`,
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
