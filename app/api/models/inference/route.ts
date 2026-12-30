import { NextRequest, NextResponse } from "next/server";
import { GROQ_DEFAULT_MODEL } from "@/app/constant";

const MAX_TOKENS = 2048;
const MAX_INPUT_CHARS = 24_000;

/**
 * POST /api/models/inference  { messages, temperature? }
 * The server picks the model and the token limit, never the caller.
 */
export async function POST(request: NextRequest) {
  try {
    const { messages, temperature = 0.7 } = await request.json();

    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "messages array is required" },
        { status: 400 },
      );
    }
    if (JSON.stringify(messages).length > MAX_INPUT_CHARS) {
      return NextResponse.json({ error: "Input too long" }, { status: 413 });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Groq API key not configured" },
        { status: 503 },
      );
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: GROQ_DEFAULT_MODEL,
          messages,
          temperature,
          max_tokens: MAX_TOKENS,
          reasoning_effort: "low",
        }),
      },
    );

    if (!response.ok) {
      console.error("[inference]", response.status, await response.text());
      return NextResponse.json({ error: "Inference failed" }, { status: 502 });
    }

    const data = await response.json();
    return NextResponse.json({
      response: data.choices[0]?.message?.content,
      usage: data.usage,
      model: GROQ_DEFAULT_MODEL,
      provider: "groq",
    });
  } catch (error) {
    console.error("Inference error:", error);
    return NextResponse.json({ error: "Inference failed" }, { status: 500 });
  }
}
