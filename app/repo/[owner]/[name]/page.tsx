import { redirect } from "next/navigation";
import { nameFrom } from "../../../earth/github";

/** Put this address in front of any repository, and walk through it. */
export default function Page({
  params,
  searchParams,
}: {
  params: { owner: string; name: string };
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const name = nameFrom(`${params.owner}/${params.name}`);
  const to = new URLSearchParams({ mode: "earth" });
  to.set(name ? "repo" : "at", name ?? "repo");
  // Straight into a folder, or to the door of a file.
  for (const key of ["in", "file"]) {
    const v = searchParams[key];
    if (typeof v === "string") to.set(key, v);
  }
  redirect(`/game?${to}`);
}
