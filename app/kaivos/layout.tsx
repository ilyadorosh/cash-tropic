import type { Metadata } from "next";

const title = "Kaivos — Play with the Fourth Dimension";
const description =
  "Drive a seed-generated 4D world. Slide between slices, phase through local walls, take portals, bend the topology, and build.";
const image = "/kaivos/opengraph-image";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: {
    title,
    description,
    url: "/kaivos",
    siteName: "Action in Love",
    type: "website",
    locale: "en_US",
    images: [{ url: image, width: 1200, height: 630, alt: title }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [image],
  },
};

export default function KaivosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
