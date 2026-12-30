import { redirect } from "next/navigation";

/** The island is the home page now; old links still find their place. */
export default function WorldPage({
  searchParams,
}: {
  searchParams: { at?: string };
}) {
  redirect(
    searchParams.at ? `/?at=${encodeURIComponent(searchParams.at)}` : "/",
  );
}
