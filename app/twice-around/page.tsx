import type { Metadata } from "next";
import Game from "./Game";

const title = "Twice Around — Action in Love";
const description =
  "A locked room that winds around its pillar more than once. Walk around it, and you are somewhere else.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/twice-around", type: "website" },
};

export default function TwiceAroundPage() {
  return <Game />;
}
