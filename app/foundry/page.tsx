import type { Metadata } from "next";
import Foundry from "./Foundry";

const title = "Foundry — Action in Love";
const description =
  "Your to-dos as industry. Build the belts that decide what fades, what is kept and what is carved in stone.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/foundry", type: "website" },
};

export default function FoundryPage() {
  return <Foundry />;
}
