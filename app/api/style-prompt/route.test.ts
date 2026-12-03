import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { ACCESS_CODE_PREFIX } from "@/app/constant";

test("style prompt validates uploads, forwards the image and surfaces failures", async () => {
  process.env.CODE = "test-access-code";
  process.env.CEREBRAS_API_KEY = "test-cerebras-key";
  const { POST } = await import("./route");
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  let upstreamBody: {
    model: string;
    messages: { content: { image_url?: { url: string } }[] }[];
  } = { model: "", messages: [] };
  globalThis.fetch = async (_url, init) => {
    upstreamCalls++;
    upstreamBody = JSON.parse(String(init?.body));
    return Response.json({
      choices: [{ message: { content: "  Wobbly ink lines  " } }],
    });
  };

  function request(
    file: Blob,
    authorization = `Bearer ${ACCESS_CODE_PREFIX}test-access-code`,
  ) {
    const form = new FormData();
    form.append("image", file, "image.jpg");
    return new NextRequest("http://localhost/api/style-prompt", {
      method: "POST",
      headers: { authorization },
      body: form,
    });
  }

  try {
    const image = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], {
      type: "image/jpeg",
    });
    const unauthorized = await POST(request(image, "Bearer arbitrary-key"));
    assert.equal(unauthorized.status, 401);
    assert.equal(upstreamCalls, 0);

    const invalid = await POST(
      request(new Blob(["x"], { type: "text/plain" })),
    );
    assert.equal(invalid.status, 400);
    const oversized = await POST(
      request(
        new Blob([new Uint8Array(3 * 1024 * 1024 + 1)], { type: "image/jpeg" }),
      ),
    );
    assert.equal(oversized.status, 413);
    assert.equal(upstreamCalls, 0);

    const response = await POST(request(image));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { prompt: "Wobbly ink lines" });
    assert.equal(upstreamBody.model, "qwen-3.8-27b");
    assert.equal(
      upstreamBody.messages[0].content[1].image_url?.url,
      "data:image/jpeg;base64,/9j/",
    );

    globalThis.fetch = async () => new Response("failure", { status: 429 });
    const failure = await POST(request(image));
    assert.equal(failure.status, 502);
    assert.match((await failure.json()).error, /429/);

    delete process.env.CEREBRAS_API_KEY;
    const missingKey = await POST(request(image));
    assert.equal(missingKey.status, 503);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.CODE;
    delete process.env.CEREBRAS_API_KEY;
  }
});
