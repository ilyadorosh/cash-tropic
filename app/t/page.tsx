import type { Metadata } from "next";
import { EARLY } from "../components/night";
import One from "./One";

const title = "One number — Action in Love";
const description =
  "A coin rolls around a coin, and you hold the one number behind it. Seven figures, one wheel, and the same stones.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/t", type: "website" },
};

export default function OnePage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <One />
    </>
  );
}
