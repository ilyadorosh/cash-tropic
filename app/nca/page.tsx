import type { Metadata } from "next";
import NcaGallery from "./NcaGallery";

export const metadata: Metadata = {
  title: "NCA·TV — Live neural runs",
  description:
    "Watch clickable neural cellular automata runs with live GPU thumbnails, view counts, morphing, swarms, regeneration, and interactive experiments.",
};

interface NcaPageProps {
  searchParams?: { run?: string | string[] };
}

export default function NcaPage({ searchParams }: NcaPageProps) {
  const value = searchParams?.run;
  const initialRunId = Array.isArray(value) ? value[0] : value;
  return <NcaGallery initialRunId={initialRunId} />;
}
