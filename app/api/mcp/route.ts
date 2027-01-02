import { Redis } from "@upstash/redis";
import { NextRequest, NextResponse } from "next/server";
import { between, everywhere, linkTo, placeOf } from "@/app/earth/places";
import { tooMuch } from "@/app/lib/rate";

/**
 * The city for other people's assistants, over the Model Context Protocol.
 * They can look around, and hand you a link that puts you on that very spot.
 * They can't change anything here, and nothing they ask is kept.
 */
export const dynamic = "force-dynamic";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const LONGEST = 20_000;
const PER_MINUTE = 60;
const PER_DAY = 20_000;
const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version",
};

const where = {
  type: "string",
  description:
    'The id or name of a place, like "erlangen", or "x,z" in cells of 2 m.',
};
const quiet = { readOnlyHint: true, openWorldHint: false };
const TOOLS = [
  {
    name: "list_places",
    title: "Places in the block world",
    description:
      "All named places in Earthworks, a drivable and diggable block world around Nuremberg with parts of Fürth, Erlangen and Berlin. Use it first, to learn which places there are.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["city", "village", "sight"] },
      },
    },
    annotations: quiet,
  },
  {
    name: "link_to_place",
    title: "Link to a place",
    description:
      "A link that opens the game in the browser with the player standing at this place. Nobody has to sign in. Use it when somebody wants to see a place or to meet there.",
    inputSchema: {
      type: "object",
      properties: { place: where },
      required: ["place"],
    },
    annotations: quiet,
  },
  {
    name: "find_way",
    title: "The way by road",
    description:
      "How far it is from one place to another inside the game, by road, and which roads it takes. Distances are those of the game, where cities are closer together than in reality.",
    inputSchema: {
      type: "object",
      properties: { from: where, to: where },
      required: ["from", "to"],
    },
    annotations: quiet,
  },
  {
    name: "look_at_shared_city",
    title: "What everybody has built",
    description:
      "Counts what players have changed in the city that belongs to everybody: buildings by type, roads, and how much was torn down.",
    inputSchema: { type: "object", properties: {} },
    annotations: quiet,
  },
];

type Result = { content: object[]; isError?: boolean };
const say = (what: unknown): Result => ({
  content: [
    {
      type: "text",
      text: typeof what === "string" ? what : JSON.stringify(what),
    },
  ],
});
const sorry = (text: string): Result => ({ ...say(text), isError: true });
const unknown = (text: unknown) =>
  sorry(
    `There is no place "${String(text).slice(0, 60)}". list_places has all of them.`,
  );
const find = (v: unknown) =>
  typeof v === "string" ? placeOf(v.slice(0, 80)) : null;

/** A few seconds old is new enough, and saves the database the same question. */
let seen: { at: number; what: Result } | null = null;
async function shared(home: string): Promise<Result> {
  if (seen && Date.now() - seen.at < 20_000) return seen.what;
  if (!process.env.UPSTASH_REDIS_REST_URL)
    return sorry("There is no database here.");
  const all =
    (await Redis.fromEnv().hgetall<
      Record<string, { type?: string; cells?: string } | null>
    >("earth:ours")) ?? {};
  const buildings: Record<string, number> = {};
  let [roads, gone] = [0, 0];
  for (const [id, v] of Object.entries(all)) {
    if (!v) gone++;
    else if (id[0] === "r") roads++;
    else buildings[v.type ?? "piece"] = (buildings[v.type ?? "piece"] ?? 0) + 1;
  }
  const what = say({
    buildings,
    roads,
    gone,
    link: `${home}/game?mode=earth&at=city`,
  });
  seen = { at: Date.now(), what };
  return what;
}

async function call(name: unknown, args: any, home: string): Promise<Result> {
  if (name === "list_places")
    return say(
      everywhere()
        .filter((p) => !args.kind || p.kind === args.kind)
        .map((p) => ({ ...p, link: home + linkTo(p) })),
    );
  if (name === "link_to_place") {
    const p = find(args.place);
    return p ? say(`${p.name}: ${home}${linkTo(p)}`) : unknown(args.place);
  }
  if (name === "find_way") {
    const [a, b] = [find(args.from), find(args.to)];
    if (!a) return unknown(args.from);
    if (!b) return unknown(args.to);
    const way = between(a, b);
    return way
      ? say({ from: a.name, to: b.name, ...way, link: home + linkTo(a) })
      : sorry("No road leads there.");
  }
  return shared(home);
}

const fail = (id: unknown, code: number, message: string, status = 200) =>
  NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code, message } },
    { status, headers: HEADERS },
  );

export const OPTIONS = () =>
  new NextResponse(null, { status: 204, headers: HEADERS });
/** Nothing is ever sent from here without a question. */
export const GET = () =>
  fail(null, -32000, "This is an MCP server. Ask with POST.", 405);

export async function POST(req: NextRequest) {
  const text = await req.text();
  if (text.length > LONGEST) return fail(null, -32600, "Too long", 413);
  let q: any;
  try {
    q = JSON.parse(text);
  } catch {
    return fail(null, -32700, "That isn't JSON", 400);
  }
  if (q?.jsonrpc !== "2.0" || typeof q.method !== "string")
    return fail(null, -32600, "One JSON-RPC message, please", 400);
  // What has no number wants no answer.
  if (q.id === undefined)
    return new NextResponse(null, { status: 202, headers: HEADERS });
  const ok = (result: unknown) =>
    NextResponse.json(
      { jsonrpc: "2.0", id: q.id, result },
      { headers: HEADERS },
    );
  switch (q.method) {
    case "initialize": {
      const asked = q.params?.protocolVersion;
      return ok({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: {
          name: "earthworks",
          title: "Earthworks",
          version: "1.0.0",
        },
        instructions:
          "A block world around Nuremberg that runs in the browser. Look up places, and give people links that open right there.",
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS });
    case "tools/call": {
      const name = q.params?.name;
      if (!TOOLS.some((t) => t.name === name))
        return fail(q.id, -32602, "No such tool");
      if (await tooMuch(req, "mcp", PER_MINUTE, PER_DAY))
        return ok(sorry("Too many questions. Try again in a minute."));
      try {
        const args = q.params?.arguments;
        const given = args && typeof args === "object" ? args : {};
        return ok(await call(name, given, req.nextUrl.origin));
      } catch (error) {
        console.error("mcp", error);
        return ok(sorry("The city doesn't answer right now."));
      }
    }
    default:
      return fail(q.id, -32601, "No such method");
  }
}
