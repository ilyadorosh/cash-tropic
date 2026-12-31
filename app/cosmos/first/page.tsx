import type { Metadata } from "next";
import dynamic from "next/dynamic";

export const metadata: Metadata = {
  title: "Slingshot Cosmos, the first version, Action in Love",
  description:
    "The first version of the sky: throw black holes that you have to pay back, and invent things.",
};

const First = dynamic(() => import("./First"), { ssr: false });

export default function FirstCosmosPage() {
  return <First />;
}
