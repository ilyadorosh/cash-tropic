import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";

// Generous enough that a person playing never notices; low enough that one
// script cannot spend the AI budget. Applies to every route that costs money.
const PER_MINUTE = 30;
const IMAGES_PER_MINUTE = 6;

export const config = {
  matcher: [
    "/api/explain",
    "/api/generate-page",
    "/api/characterThink",
    "/api/generateBuilding",
    "/api/imagine",
    "/api/style-prompt",
    "/api/shawn/:path*",
    "/api/quant/analyze",
    "/api/models/inference",
    "/api/admin/:path*",
    "/api/groq/:path*",
    "/api/anthropic/:path*",
    "/api/google/:path*",
    "/api/sambanova/:path*",
    "/api/stability/:path*",
  ],
};

export async function middleware(req: NextRequest) {
  if (req.method === "OPTIONS") return NextResponse.next();

  const ip = req.ip ?? req.headers.get("x-real-ip") ?? "unknown";
  const image = req.nextUrl.pathname === "/api/imagine";
  const minute = Math.floor(Date.now() / 60_000);
  const key = `rate:${image ? "image" : "ai"}:${ip}:${minute}`;

  try {
    const [count] = await Redis.fromEnv()
      .pipeline()
      .incr(key)
      .expire(key, 120)
      .exec<[number, number]>();
    if (count > (image ? IMAGES_PER_MINUTE : PER_MINUTE)) {
      return NextResponse.json(
        { error: "A lot at once! Take a breath and try again in a minute." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }
  } catch (error) {
    // A Redis hiccup should not take the site down.
    console.error("[rate limit]", error);
  }
  return NextResponse.next();
}
