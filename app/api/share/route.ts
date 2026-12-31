import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/app/lib/admin";
import { tooMuch } from "@/app/lib/rate";
import { shareChat, stopSharing } from "@/app/lib/shared-chat";
import { checkChat } from "@/app/share/shared-chat";

export const dynamic = "force-dynamic";

const sorry = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

/** Makes a link: keeps a copy of the chat and says where it is. */
export async function POST(req: NextRequest) {
  const chat = checkChat(await req.json().catch(() => null));
  if (typeof chat === "string") return sorry(chat, 400);
  if (await tooMuch(req, "share", 10, 2000))
    return sorry("A lot at once! Try again in a minute.", 429);
  try {
    return NextResponse.json(await shareChat(chat));
  } catch (error) {
    console.error("[share]", error);
    return sorry("Couldn't make the link. Try again.", 500);
  }
}

/** Ends a link. Takes the key its maker got, or the admin code. */
export async function DELETE(req: NextRequest) {
  const { id, key } = (await req.json().catch(() => null)) ?? {};
  const admin = isAdmin(req);
  if (typeof id !== "string" || (!admin && typeof key !== "string"))
    return sorry("Only who made this link can end it.", 403);
  try {
    if (await stopSharing(id, admin ? null : key))
      return NextResponse.json({ gone: true });
    return sorry("Only who made this link can end it.", 403);
  } catch (error) {
    console.error("[share]", error);
    return sorry("Couldn't end the link. Try again.", 500);
  }
}
