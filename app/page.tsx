import { redirect } from "next/navigation";
import { getTrendingPages, getTrendingProfiles } from "@/app/lib/redis";
import FrontPage from "@/app/components/front-page";

function parsePairs(
  raw: (string | number)[],
): { key: string; score: number }[] {
  const out: { key: string; score: number }[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    out.push({ key: String(raw[i]), score: Number(raw[i + 1]) });
  }
  return out;
}

export const metadata = {
  title: { absolute: "Illia Dorosh — Action in Love" },
};

type Props = { searchParams: { at?: string } };

export default async function HomePage({ searchParams }: Props) {
  // Old links into the island still find their place.
  if (typeof searchParams.at === "string")
    redirect(`/world?at=${encodeURIComponent(searchParams.at)}`);
  const [pagesRaw, profilesRaw] = await Promise.all([
    getTrendingPages(8).catch(() => []),
    getTrendingProfiles(8).catch(() => []),
  ]);

  const trendingPages = parsePairs(pagesRaw as (string | number)[]).map((p) => {
    const [from, ...rest] = p.key.split(":");
    const to = rest.join(":");
    return { from, to, score: p.score };
  });

  const trendingProfiles = parsePairs(profilesRaw as (string | number)[]).map(
    (p) => ({
      username: p.key,
      score: p.score,
    }),
  );

  return (
    <FrontPage
      trendingPages={trendingPages}
      trendingProfiles={trendingProfiles}
    />
  );
}
