import type { Metadata } from "next";
import WorldClient from "@/app/world/WorldClient";

const title = "The Island — Action in Love";
const description =
  "One small world holding every game, instrument and idea. Drive it, build its roads and light every place.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/", type: "website" },
};

export default function HomePage() {
  return <WorldClient />;
}
