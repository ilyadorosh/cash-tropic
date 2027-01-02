# The block engine

A land of small cells that you can dig, build and drive in. Nothing is ever made
or lost: what you dig is in your load until you put it somewhere. One shader
draws all of it, without triangles, so a mountain costs no more than a hole.

It knows no town, no people and no page around it. `tests/engine.test.ts` fails
as soon as one of these files asks for anything outside of this folder.

## A world in plain JavaScript

```js
import * as blocks from "./blocks.js";

const { Earth, NX, NZ, SOIL, GRASS, at, createLight } = blocks;
const { run, start, boxes, view } = blocks;

const earth = new Earth();
for (let z = 0; z < NZ; z++)
  for (let x = 0; x < NX; x++) {
    const high = 24 + 9 * Math.sin(x / 23) * Math.cos(z / 19);
    for (let y = 0; y < high; y++)
      earth.cells[at(x, y, z)] = y > high - 1 ? GRASS : SOIL;
  }
earth.fresh();

const canvas = document.querySelector("canvas");
const light = createLight(canvas, earth);
const dozer = start("dozer", 240, 200, earth);

requestAnimationFrame(function draw(ms) {
  requestAnimationFrame(draw);
  if (!light.ready()) return;
  run(
    dozer,
    earth,
    { gas: 1, steer: 0.1, lift: 0, dig: true, dump: false },
    1 / 60,
  );
  earth.step();
  const { x, y, z } = dozer;
  light.draw(view([x - 50, y + 40, z - 60], [x, y, z], ms / 1000), [
    boxes(dozer),
  ]);
});
```

## What is in it

| File          | What it does                                                      |
| ------------- | ----------------------------------------------------------------- |
| `matter.ts`   | The cells: sand slides, water flows, a wall without support falls |
| `roam.ts`     | A land without an end: packed, and only what is near is unpacked  |
| `light.ts`    | The shader: sun, night, lamps, glass, and things that move        |
| `machines.ts` | Walking, car, drone, excavator, dozer, borer, lifter, rover       |
| `balls.ts`    | Round things: they roll, bounce and can be pushed                 |
| `rails.ts`    | Trains that follow whatever rail lies in front of them            |
| `trail.ts`    | The way from here to there, for cars and on foot                  |
| `map.ts`      | A map of the land from above                                      |
| `keep.ts`     | Saves a land in the browser, also when it has grown since         |
| `together.ts` | Two or more dig in the same land: only what is new gets sent      |
| `link.ts`     | Brings two browsers together, directly                            |
| `fingers.ts`  | What thumbs mean: walk, look, tap, dig, pinch                     |
| `tilt.ts`     | The phone as a steering wheel, or as a window                     |
| `bell.ts`     | A bell, and the click of a wheel                                  |
| `voice.ts`    | A mumble with the vowels of what somebody says                    |
| `profile.ts`  | Which part of a device is the slow one                            |

## What moves is a list of boxes

A box is 12 numbers: where it is, half of its size, how it is turned and tilted,
its colour, and how much it glows. If its third size is 0 it is a ball, and if it
is less than 0 it is a wheel with that many grooves. `boxes()` in `machines.ts`
has examples of all of them.

## A land without an end

The cells lie in a ring. When you go on, the next row of pieces is unpacked into
the place of the one behind you, a few of them in every picture, and nothing in
the memory or on the graphics card ever grows.

```js
const roam = createRoam(earth, world, { high: 40, earth: SOIL, grass: GRASS });
roam.open({ x: 0, z: 0 }, me.x, me.z);
// In every picture:
roam.follow(me.x, me.z);
```

`world` has every piece of 16 by 16 cells, packed with `pack`. A piece that
nobody has made yet is null, and you see a meadow there until it comes. Whatever
somebody digs is handed back to it before it gets forgotten.

## A new land in this game

One file. It says how the ground is shaped, where things have names, and what
stands around. `app/earth/lands.ts` has all of them, and `Land` is the list of
what a land can bring along.

## Limits

- So much is unpacked at once: 576 × 96 × 464 cells, about 26 MB. It is a constant
  in `matter.ts`. The world around it can be as large as you like, see below.
- It needs WebGL 2.
