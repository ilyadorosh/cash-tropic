import type { Metadata } from "next";
import WorldClient from "./WorldClient";

const title = "The Island — Action in Love";
const description =
  "One small world holding every game, instrument and idea. Visit a place to light it up.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/world", type: "website" },
};

export default function WorldPage() {
  return <WorldClient />;
}
