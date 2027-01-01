import type { Metadata } from "next";
import Kitchen from "./Kitchen";

export const metadata: Metadata = {
  title: { absolute: "Soup — Action in Love" },
  description:
    "Your body needs 36 things it cannot make. Cook a soup and wake them all. Real plants, real numbers.",
};

export default function SoupPage() {
  return <Kitchen />;
}
