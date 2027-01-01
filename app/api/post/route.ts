import { NextResponse } from "next/server";

/** A greeting. It once gave out an account and its chats as well. */
export async function GET() {
  return NextResponse.json({
    message: "Hello, Shawn, please go to illigen.fun/safespace/prompt!",
  });
}
