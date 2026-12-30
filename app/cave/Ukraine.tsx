"use client";

import Cave, { type Road } from "./Cave";
import { UKRAINE } from "./places";
import { keepsake, skyline } from "./skyline";

const ROAD: Road = {
  title: "Under Ukraine",
  lede: "Five towns, one summer around 2011, from the Carpathians to the Black Sea. You see each one from above, then from below. Dig, pour, and grow trees that lift you. Every town hides one small thing to take home.",
  end: "The Black Sea. You came all the way from the mountains, mostly underground.",
  key: "ukraine:trip",
  ideas: ["Let it rain", "Dig me a way down", "Tell me about this town"],
  places: UKRAINE,
  paint: { skyline, keepsake },
};

export default function Ukraine({ onLeave }: { onLeave(): void }) {
  return <Cave onLeave={onLeave} road={ROAD} />;
}
