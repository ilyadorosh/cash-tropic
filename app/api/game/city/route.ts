// City state persistence
import { NextResponse } from "next/server";
import { Redis } from "@upstash/redis";

/** Room for one player, not for somebody's warehouse. */
const MOST = 200_000;
const YEAR = 60 * 60 * 24 * 365;

export async function GET(req: Request) {
  const redis = Redis.fromEnv();
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId") || "default";

  try {
    const cityData = await redis.get(`city:${userId}`);
    return NextResponse.json({ city: cityData });
  } catch (error) {
    return NextResponse.json({ error: "Redis error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const redis = Redis.fromEnv();
  const text = await req.text();
  if (text.length > MOST)
    return NextResponse.json({ error: "Too big" }, { status: 413 });
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const { userId, cityData } = body ?? {};
  if (
    !/^[\w-]{1,64}$/.test(userId ?? "") ||
    typeof cityData !== "object" ||
    !cityData
  )
    return NextResponse.json({ error: "Nothing to save" }, { status: 400 });

  try {
    await redis.set(
      `city:${userId}`,
      JSON.stringify({
        ...cityData,
        updatedAt: new Date().toISOString(),
      }),
      { ex: YEAR },
    );

    // Also update global stats. The block city saves by itself, all the time.
    if (userId.startsWith("earth-"))
      return NextResponse.json({ success: true });
    await redis.hincrby(
      "game:stats",
      "totalBuildings",
      cityData.buildings?.length || 0,
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Redis error" }, { status: 500 });
  }
}
