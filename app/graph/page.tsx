import type { Metadata } from "next";
import Graph from "./Graph";

const title = "Graph — Action in Love";
const description =
  "Drag things, pictures and files into a graph, connect them, and take it with you as Turtle.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/graph", type: "website" },
};

export default function GraphPage() {
  return <Graph title="Graph" />;
}
