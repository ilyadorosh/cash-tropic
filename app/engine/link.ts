import type { Pipe } from "./together";

/**
 * Brings two browsers together. A server only passes one greeting each way;
 * from then on they talk to each other directly.
 */
const SERVERS = [{ urls: "stun:stun.cloudflare.com:3478" }];
export const MOST_GUESTS = 5;

export interface Line {
  /** Everything arrives, and in order: ground, edits, words. */
  sure: RTCDataChannel;
  /** Where everybody is. A lost one doesn't matter, the next one is newer. */
  quick: RTCDataChannel;
  close(): void;
  onclose?: () => void;
}
export const pipe = (c: RTCDataChannel): Pipe => ({
  send: (data) => {
    if (c.readyState === "open") c.send(data as any);
  },
  waiting: () => c.bufferedAmount,
});

async function ask<T>(meet: string, body: object): Promise<T> {
  const r = await fetch(meet, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "The connection didn't work.");
  return data;
}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** All ways to reach this browser, or those it found in three seconds. */
const gathered = (pc: RTCPeerConnection) =>
  Promise.race([
    wait(3000),
    new Promise<void>((done) => {
      if (pc.iceGatheringState === "complete") return done();
      pc.addEventListener("icegatheringstatechange", () => {
        if (pc.iceGatheringState === "complete") done();
      });
    }),
  ]);

function line(
  pc: RTCPeerConnection,
  sure: RTCDataChannel,
  quick: RTCDataChannel,
) {
  sure.binaryType = "arraybuffer";
  let over = false;
  const l: Line = {
    sure,
    quick,
    close() {
      if (over) return;
      over = true;
      pc.close();
      l.onclose?.();
    },
  };
  sure.addEventListener("close", l.close);
  pc.addEventListener("connectionstatechange", () => {
    if (pc.connectionState === "failed") l.close();
  });
  return l;
}
const opened = (c: RTCDataChannel) =>
  new Promise<void>((done) => {
    if (c.readyState === "open") done();
    else c.addEventListener("open", () => done(), { once: true });
  });

/** Opens your land. Whoever has the code can knock, at the same address. */
export async function invite(
  meet: string,
  come: (l: Line) => void,
  room4: () => boolean,
  lost: (why: string) => void,
) {
  const { room, key } = await ask<{ room: string; key: string }>(meet, {
    open: true,
  });
  let over = false;
  const lines = new Set<Line>();

  async function answer(id: string, offer: string) {
    const pc = new RTCPeerConnection({ iceServers: SERVERS });
    const got: Record<string, RTCDataChannel> = {};
    pc.addEventListener("datachannel", ({ channel }) => {
      got[channel.label] = channel;
      if (!got.sure || !got.quick) return;
      const { sure, quick } = got;
      const l = line(pc, sure, quick);
      void Promise.all([opened(sure), opened(quick)]).then(() => {
        if (over) return l.close();
        lines.add(l);
        come(l);
      });
    });
    await pc.setRemoteDescription({ type: "offer", sdp: offer });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    await ask(meet, { room, key, id, answer: pc.localDescription!.sdp });
    // Somebody who knocked and went away again.
    setTimeout(() => {
      if (pc.connectionState !== "connected") pc.close();
    }, 45_000);
  }
  void (async () => {
    let bad = 0;
    // Most guests come in the first minutes. Later it looks less often.
    for (let n = 0; !over; n++) {
      await wait(n < 240 ? 2500 : 8000);
      if (over || !room4()) continue;
      try {
        const { offers } = await ask<{
          offers: Array<{ id: string; offer: string }>;
        }>(meet, { room, key });
        bad = 0;
        offers.forEach((o) => void answer(o.id, o.offer).catch(() => {}));
      } catch (e) {
        if (++bad > 6)
          return lost(e instanceof Error ? e.message : "The door closed.");
      }
    }
  })();
  return {
    room,
    close() {
      over = true;
      lines.forEach((l) => l.close());
    },
  };
}

/** Knocks at somebody's land, and waits until they let you in. */
export async function knock(meet: string, room: string): Promise<Line> {
  const pc = new RTCPeerConnection({ iceServers: SERVERS });
  try {
    const sure = pc.createDataChannel("sure");
    const quick = pc.createDataChannel("quick", {
      ordered: false,
      maxRetransmits: 0,
    });
    const l = line(pc, sure, quick);
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    const { id } = await ask<{ id: string }>(meet, {
      room,
      offer: pc.localDescription!.sdp,
    });
    let answer = "";
    for (let i = 0; i < 25 && !answer; i++) {
      await wait(1000);
      answer =
        (await ask<{ answer?: string }>(meet, { room, id })).answer ?? "";
    }
    if (!answer) throw new Error("Nobody opened. Is your friend still there?");
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
    await Promise.race([
      Promise.all([opened(sure), opened(quick)]),
      wait(20_000).then(() => {
        throw new Error(
          "Your two networks don't let each other through. Another Wi-Fi often helps.",
        );
      }),
    ]);
    return l;
  } catch (e) {
    pc.close();
    throw e;
  }
}
