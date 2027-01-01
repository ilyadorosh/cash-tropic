import { Redis } from "@upstash/redis";
import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/app/lib/admin";

export const dynamic = "force-dynamic";

type Part = { type?: string; text?: string };
type Message = { role?: string; content?: string | Part[] };

const textOf = (content: Message["content"]) =>
  typeof content === "string"
    ? content
    : (content ?? []).map((p) => p.text ?? "").join("\n");

/** Chats kept under a name, or the one at a place in the common list. People wrote them in private, so only the owner of the site may read them. */
export async function GET(req: NextRequest) {
  if (!isAdmin(req))
    return NextResponse.json(
      { error: "That isn't the admin code." },
      { status: 401 },
    );
  const name = req.nextUrl.searchParams.get("name") ?? "";
  const at = req.nextUrl.searchParams.get("at");
  const place = Math.max(0, Math.floor(Number(at)) || 0);
  const redis = Redis.fromEnv();
  const kept =
    at === null
      ? await redis.lrange(`userList:${name}`, 0, 30)
      : await redis.lrange("mylist", place, place);
  const chats = kept.flatMap((item) => {
    try {
      const chat = typeof item === "string" ? JSON.parse(item) : item;
      const lines = (chat.messages as Message[])
        .map((m) => ({ role: m.role, text: textOf(m.content) }))
        .filter((m) => m.text);
      return lines.length ? [lines] : [];
    } catch {
      return [];
    }
  });
  return NextResponse.json({ chats });
}
