import { NextRequest, NextResponse } from "next/server";
import md5 from "spark-md5";
import { ACCESS_CODE_PREFIX } from "@/app/constant";
import { getServerSideConfig } from "@/app/config/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(req: NextRequest) {
  const config = getServerSideConfig();
  const token = (req.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  const accessCode = token.startsWith(ACCESS_CODE_PREFIX)
    ? token.slice(ACCESS_CODE_PREFIX.length)
    : "";
  if (config.needCode && !config.codes.has(md5.hash(accessCode).trim())) {
    return NextResponse.json(
      { error: "Invalid access code." },
      { status: 401 },
    );
  }

  const apiKey = process.env.CEREBRAS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "CEREBRAS_API_KEY is not configured on the server." },
      { status: 503 },
    );
  }

  const length = Number(req.headers.get("content-length"));
  if (length > MAX_IMAGE_BYTES + 65536) {
    return NextResponse.json(
      { error: "Image must be 3 MB or smaller." },
      { status: 413 },
    );
  }

  const contentType = req.headers.get("content-type") ?? "";
  if (
    !contentType.toLowerCase().startsWith("multipart/form-data;") ||
    !req.body
  ) {
    return NextResponse.json(
      { error: "Invalid image upload." },
      { status: 400 },
    );
  }
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let form: FormData;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES + 65536) {
        await reader.cancel();
        return NextResponse.json(
          { error: "Image must be 3 MB or smaller." },
          { status: 413 },
        );
      }
      chunks.push(value);
    }
    form = await new Request(req.url, {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: Buffer.concat(chunks),
    }).formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid image upload." },
      { status: 400 },
    );
  }
  const image = form.get("image");
  if (
    !(image instanceof File) ||
    !IMAGE_TYPES.has(image.type) ||
    image.size === 0
  ) {
    return NextResponse.json(
      { error: "Choose a JPEG, PNG, or WebP image." },
      { status: 400 },
    );
  }
  if (image.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Image must be 3 MB or smaller." },
      { status: 413 },
    );
  }

  try {
    const data = Buffer.from(await image.arrayBuffer()).toString("base64");
    const response = await fetch(
      "https://api.cerebras.ai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "qwen-3.8-27b",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Analyze this image's visual style and write a reusable image-generation prompt. Describe the medium, palette, composition, lighting and texture where relevant. Focus on style rather than the specific subject; do not identify people. Return only the prompt, with no introduction or quotation marks.",
                },
                {
                  type: "image_url",
                  image_url: { url: `data:${image.type};base64,${data}` },
                },
              ],
            },
          ],
          max_completion_tokens: 32768,
          temperature: 0.15,
          top_p: 0.95,
          reasoning_effort: "high",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(55000),
      },
    );
    if (!response.ok) {
      console.error("[style-prompt] Cerebras returned", response.status);
      return NextResponse.json(
        {
          error: `Cerebras could not analyze the image (HTTP ${response.status}).`,
        },
        { status: 502 },
      );
    }
    const result = await response.json();
    const prompt = result?.choices?.[0]?.message?.content;
    if (typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Cerebras returned an empty style prompt. Please try again." },
        { status: 502 },
      );
    }
    return NextResponse.json(
      { prompt: prompt.trim() },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("[style-prompt] Cerebras request failed:", error);
    return NextResponse.json(
      { error: "Could not reach Cerebras. Please try again." },
      { status: 502 },
    );
  }
}
