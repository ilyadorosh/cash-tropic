import { PIECES } from "../app/earth/pieces";
import assert from "node:assert/strict";
import test from "node:test";
import { run, start, type Hands } from "../app/engine/machines";
import { AIR, at, Earth, HOLD, SOIL, STONE, WATER } from "../app/engine/matter";
import {
  createHost,
  createVisit,
  packEdits,
  type Pipe,
} from "../app/engine/together";

const none: Hands = { gas: 0, steer: 0, lift: 0, dig: false, dump: false };

/** A line on which everything arrives in order, but some moments late. */
function laggy(late: number) {
  const queue: Array<{ at: number; to: (d: any) => void; data: any }> = [];
  let now = 0;
  return {
    pipe: (to: (d: any) => void): Pipe => ({
      send: (data) => queue.push({ at: now + late, to, data }),
      waiting: () => 0,
    }),
    tick() {
      now++;
      while (queue.length && queue[0].at <= now) {
        const q = queue.shift()!;
        q.to(q.data);
      }
    },
    empty: () => !queue.length,
  };
}
function land() {
  const e = new Earth();
  for (let z = 40; z < 140; z++)
    for (let x = 40; x < 200; x++)
      for (let y = 0; y < 20; y++) e.cells[at(x, y, z)] = SOIL;
  return e;
}
async function together(guests: number, late = 6) {
  const e = land();
  const line = laggy(late);
  const host = createHost(e, () => false);
  const all: Array<{ e: Earth; visit: ReturnType<typeof createVisit> }> = [];
  let here = 0;
  for (let g = 0; g < guests; g++) {
    const own = new Earth();
    own.load = 999;
    let id = 0;
    const visit = createVisit(
      own,
      line.pipe((d) => host.receive(id, d)),
      () => here++,
    );
    all.push({ e: own, visit });
    id = await host.join(
      line.pipe((d) => {
        if (typeof d !== "string") return visit.receive(d);
        const what = JSON.parse(d);
        if (what.t === "land") visit.expect(what.bytes);
      }),
    );
  }
  for (let i = 0; i < 400 && here < guests; i++) {
    line.tick();
    await new Promise((done) => setTimeout(done, 5));
  }
  assert.equal(here, guests, "everybody arrived");
  const sum = () => e.matter() + all.reduce((n, g) => n + g.e.load, 0);
  const moment = (i: number) => {
    e.step();
    if (i % 4 === 0) {
      all.forEach((g) => g.visit.tick());
      host.tick();
    }
    line.tick();
  };
  const settle = () => {
    for (let i = 0; i < 1500; i++) moment(i);
  };
  return { e, host, all, sum, moment, settle };
}
const same = (a: Earth, b: Earth) =>
  Buffer.compare(Buffer.from(a.cells), Buffer.from(b.cells)) === 0;

test("two dig at once on a slow line, and in the end see the same land", async () => {
  const { e, all, sum, moment, settle } = await together(2);
  assert.ok(same(e, all[0].e), "the land arrives whole");
  assert.equal(all[0].e.load, 0, "you leave your own load at home");
  const was = sum();
  const mine = start("wheel", 90, 90, e);
  const theirs = all.map((g, i) => start("wheel", 100 + i * 14, 92, g.e));
  for (let i = 0; i < 300; i++) {
    const h = { ...none, dig: i % 80 < 60, dump: i % 80 >= 60, steer: 0.4 };
    run(mine, e, { ...h, gas: 0.6, lift: -0.4 }, 1 / 60);
    theirs.forEach((m, k) =>
      run(m, all[k].e, { ...h, gas: 0.5, lift: -0.4 }, 1 / 60),
    );
    if (i === 30) assert.ok(all[0].e.load > 50, "your own digging is instant");
    moment(i);
  }
  settle();
  all.forEach((g, i) => assert.ok(same(e, g.e), `guest ${i} sees the same`));
  assert.equal(sum(), was, "nothing was made or lost");
  assert.ok(all[0].e.load > 0);
});

test("two reach for the same cell: one gets it, the other is put right", async () => {
  const { e, all, sum, settle } = await together(1);
  const was = sum();
  const guest = all[0].e;
  assert.ok(e.take(100, 19, 100));
  assert.ok(guest.take(100, 19, 100));
  assert.equal(guest.load + e.load, 2, "for a moment both believe it");
  settle();
  assert.equal(guest.load, 0);
  assert.equal(e.load, 1);
  assert.equal(sum(), was);
  assert.ok(same(e, guest));
});

test("a guest builds a tower, digs its feet away, and it falls for everybody", async () => {
  const { e, all, sum, settle } = await together(1);
  const guest = all[0].e;
  const was = sum();
  for (let z = 50; z < 74; z++)
    for (let x = 50; x < 80; x++)
      for (let y = 17; y < 20; y++) guest.take(x, y, z);
  settle();
  const floor = PIECES[0].piece;
  for (let i = 0; i < 4; i++)
    assert.ok(guest.build(floor, 120, 20 + i * 6, 100), `floor ${i}`);
  settle();
  assert.ok(same(e, guest));
  assert.ok(e.top(126, 106) > 40, "it stands on the host's land");
  for (let z = 100; z < 114; z++)
    for (let x = 120; x < 134; x++) guest.take(x, 20, z);
  settle();
  assert.ok(e.falls.length > 0);
  assert.ok(guest.top(126, 106) < 36, "the guest sees it down");
  assert.ok(same(e, guest));
  assert.equal(sum(), was);
});

test("whoever leaves, leaves what they carried", async () => {
  const { e, host, all, sum, settle } = await together(1);
  const was = sum();
  for (let x = 60; x < 90; x++) all[0].e.take(x, 19, 60);
  settle();
  assert.equal(all[0].e.load, 30);
  host.leave(1);
  assert.equal(e.load, 30);
  assert.equal(e.matter(), was);
});

test("a guest can't make matter, or break the floor of the world", async () => {
  const { e, host } = await together(1);
  const all = e.matter();
  const bad = packEdits(1, [
    { i: at(100, 30, 100), was: AIR, m: STONE },
    { i: at(100, 0, 100), was: SOIL, m: AIR },
    { i: at(100, 19, 100), was: STONE, m: AIR },
    { i: 4_000_000_000, was: AIR, m: STONE },
    { i: at(101, 30, 100), was: AIR, m: 200 },
  ]);
  host.receive(1, bad);
  host.receive(1, new ArrayBuffer(3));
  host.receive(7, bad);
  assert.equal(e.matter(), all);
  assert.equal(e.load, 0);
  assert.equal(e.get(100, 0, 100), SOIL);
  assert.ok(e.load <= HOLD && WATER > 0);
});
