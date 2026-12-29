# Cash Tropic — shared game vision and feature roadmap

This is the working canon for the game. It is written so a person, Mistral Large, GLM, or another contributor can pick up one small task without needing the whole chat history.

The creative direction belongs to Illia. AI contributors propose and implement small, reviewable increments; they do not silently turn the world into a different game.

## The short version

Build one continuous, readable Nürnberg-inspired world where a city edited in 2D can be explored in 3D, physics experiments leave visible traces, and missions make energy, logistics, memory, and cooperation understandable through play.

The play loop is the front door: Black Hole Slingshot leads into live cellular automata, the love organ, and kind notes. The 3D city remains one explicit branch of the same game. Dig Lab, SimCity, Overclock, and Kaivos are laboratories that feed that world; they should not become unrelated demos with no way back.

## Playable now

- `/game` opens the **Play Loop** with **Black Hole Slingshot** first. Drag back and release to fling the hole; recoil and gravity move the pod. The same-origin iframe reports score and wave changes to the loop.
- The loop's **NEXT** control and stage tabs move through **BLACK HOLE → AUTOMATA → LOVE ORGAN → KIND NOTES**. Automata embeds the live `/nca?run=tiny-net-learns-to-breathe` run. Love Organ reuses the existing chord pads and shows the current chord and note names. Kind Notes clearly labels its built-in texts as local examples, not private messages.
- **ASK THE CITY FOR A NOTE** calls the existing `/api/characterThink` route only after an explicit press. If the model is unavailable, a local example is shown instead. Loop progress is browser-local under `cash-tropic:play-loop-v1`; it is not shared progression.
- `/dashboard` is a responsive control room with direct links to the play loop, curated city, NCA·TV, Dig Lab, and SimCity, plus the existing model switcher, roadmap, and tasks. It uses normal document scrolling; the private dashboard upload is not published.
- `/nca` and its watch pages use the restored document scroll path. The global body is no longer height-locked with `overflow: hidden`; chat and full-screen canvases keep explicit sizing, and the NCA gallery supports touch scrolling and selectable text.
- `/game?mode=3d` opens the handcrafted 3D city at the curated Südstadt spawn `(0, 200)`. The default curated mode clears building plots around the courtyard, uses smaller actors and cars, increases ambient population, and makes traffic contact soft: vehicles push rather than causing traffic-contact damage, and pedestrians flee rather than being hit by traffic.
- The 3D **OSM OFF · CURATED / OSM ON · REAL MAP** button rebuilds the world in the other mode. `/game?mode=3d&osm=1` opts into OpenStreetMap directly; `osm=0` selects curated mode. The preference is stored locally as `cash-tropic:osm-enabled`.
- Curated mode does not load OSM districts, autobahn connectors, or Neon Grid, and its map uses a readable core-city extent. OSM mode opens with a **local Aufseßplatz map** around the player and mission; **FULL REGION** explicitly restores distant districts, connectors, and portals.
- The measured OSM spawn is `(725, 495)`, district-local `(25, 95)`, with **25.4 m building clearance** and **17 m road clearance**. The player car and two parked cars use tested curb spaces. Neon Grid remains in its separate clear pocket at `(710, 380)`, approximately **116 m north** of the spawn rather than crowding it.
- `/game?mode=simcity` edits a small city with roads, homes, shops, factories, trucks, workers, congestion, and deliveries.
- **PLAY IN 3D** converts that city into the existing `GameMap` and `Building` formats and saves it in the browser-local `cash-tropic:world-packet` packet.
- Engine3D reads the local packet first. It uses `/api/game/map` and `/api/game/buildings` only as a fallback when no local city exists. This does not overwrite shared Redis maps or buildings.
- The eastern district is reachable by driving `+X` through the cyan gate or pressing **G**. Roads, building boxes, colliders, name tags, gate text, and zone labels are rendered by the existing Engine3D path.
- `/game?mode=field` is the Dig Lab: digging, seeding, temperature, free energy, flow, heat, and a field hologram. Its sample can share the same local packet as the city.
- `/game?mode=logistics` is Overclock, the multiplier/cooling logistics experiment.
- `/game?mode=kaivos` remains the existing 4D laboratory.
- The map editor has named **Siemens Energy Transformer Factory** and **MAN Factory** presets in addition to generic building types. These are editable building presets, not surveyed real-world models.
- On small screens the world packet starts as a compact summary with an explicit expand button, keeping the joystick and action controls clear.
- The existing procedural city has a deterministic visual pass: colored neon signs, darker facades with trim/window bands, sidewalks, and lamp glow. Phone HUD text and notifications are smaller, and the large minimap is hidden while **M** still opens the full map. These changes still need visual review on a phone.
- **Neon Grid is playable in explicit OSM 3D mode:** a handcrafted Transformer 04 landmark sits north of the Aufseßplatz spawn. Follow the cyan beacon to the console, press **E** on foot, then connect **Café Neon** and **Markt Licht** in order. Cable pulses, shop windows, signs, and lights change with each connection; completion awards **$250 and 10 respect** once. Mobile uses the existing **E** action button. The mission HUD shows the current target, distance, and power percentage. It is intentionally absent from the curated spawn rather than colliding with the handmade courtyard.

## Playable OSM Neon Grid slice

The slice is in the existing main world's opt-in OSM mode, not a new mode and not the curated spawn. Its fixed origin is `(710, 380)` in world X/Z, approximately 116 meters north of the measured OSM spawn. Keeping the mission in this separate clear pocket gives the spawn more breathing room without moving factory geometry into buildings. The factory, transformer hardware, console, two kiosks, technician, paths, and overhead cables are real Three.js geometry with colliders. It is a fictional playable landmark inspired by Nürnberg industry, not a surveyed Siemens Energy building.

The interaction sequence is explicit and tested:

1. **Inspect:** E at the transformer console starts the grid.
2. **Café:** E at Café Neon powers the first shop and activates the left cable.
3. **Market:** E at Markt Licht powers the second shop, completes the mission, and pays the one-time reward.
4. **Feedback:** the HUD, target rings, factory windows, shop materials, lights, and moving cable pulses reflect the same mission state. Wrong-order interactions give information instead of skipping ahead.

No Redis write, paid generation call, or new infrastructure is involved. The mission is in-memory for the current engine session; persistent progression and sharing remain future work.

## What the 3D integration actually is

It is a **playable gray-box interoperability foundation**, not the final beautiful world.

The useful part is the shared data path: one edited city can feed both the 2D simulation and Engine3D. The current renderer turns roads into pavement and zones/buildings into boxes with colliders and labels.

The shared packet does **not** automatically create beautiful houses, pedestrians, missions, multiplayer, shared progression, or custom traffic-AI behavior. Neon Grid is explicit handcrafted content layered onto the main world, not an automatic conversion of every edited building. The existing `NUERNBERG_STREETS` and `ROADS` traffic networks are separate from the custom SimCity road geometry. Driving feel and visual composition still need checking on a real device or interactive browser.

## Next increments, in order

1. **Verify the new front door on real devices.** Play all four loop stages on a phone and desktop, including iframe touch input, chord audio, the explicit model-note button, and the curated/OSM rebuild. No interactive WebGL browser is available in the sandbox, so these checks remain pending.
2. **Connect the loop's consequences.** Let black-hole runs, automata perturbations, chords, and notes produce an understandable shared reward or world change instead of only separate local counters. Keep model calls explicit and local-first.
3. **Mobile clarity and wayfinding.** Keep controls unobstructed, make the compact world summary readable, and verify the curated courtyard, gate, and zone labels at phone size.
4. **Next OSM landmark and mission.** Build a reference-based MAN or Siemens exterior with a recognizable silhouette and entrance, then connect Neon Grid to persistent state and a visible district-wide consequence.
5. **Deeper life and serendipity.** The first curated density/scale/soft-contact pass exists; next give pedestrians and cars clearer routes, reactions, and optional social interactions without restoring constant collisions.
6. **Shareable worlds.** Add validated world-packet export/import and an explicit friend-progress format. Keep local-first behavior and ask before any shared database write.
7. **4D exploration.** Treat the tesseract as a spatial puzzle and monument, not just a HUD effect. Connect its rotations to a place, clue, or mission reward.

## Screenshot review and explicit backlog

The latest phone capture shows the current problems clearly: a giant `SÜDSTADT` notification, a large dark minimap, several stacked HUD cards, and flat-colored buildings. The supplied reference image points toward neon storefront signs, warm street lamps, reflective-looking pavement, a visible character, and a concise mission prompt. It is a direction, not a claim that the current renderer already matches it.

The current visual pass addresses the first layer: smaller phone HUD text and zone notifications, no phone minimap (the **M** control still opens the full map), colored neon signs, darker facade materials with trim and window bands, sidewalks, and lamp glow. The newest pass makes the handmade courtyard the default spawn, moves OSM and Neon Grid behind an explicit switch, shrinks the player and ambient actors, increases curated life with soft traffic contact, moves the OSM spawn to a measured open area, and adds a simpler local map with an explicit full-region view. These newest spawn, map, and play-loop changes still need on-device visual and interaction review; no interactive WebGL renderer is available in the sandbox.

These requests remain explicitly tracked rather than being treated as finished:

| Request                                                 | Current status                                                                               | Next acceptable evidence                                                                           |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Beautiful, readable street-level world                  | Curated spawn, OSM opt-in, and first street art pass implemented; visual review pending      | Phone and desktop captures with readable signs and unobstructed controls                           |
| Black hole → automata → music → kind notes              | Default four-stage play loop and local progress are implemented                              | Real-device interaction review, then a shared consequence across stages                            |
| Siemens Energy transformer factory and MAN              | Fictional Transformer 04 is playable in OSM mode; MAN remains a named gray-box editor preset | A reference-based MAN or Siemens exterior with an entrance and interaction                         |
| Digging cellular automata connected to the main world   | Shared local field packet exists; the loop also embeds a separate live NCA run               | A field change produces a visible, understandable main-world consequence                           |
| SimCity roads playable in Engine3D                      | Rendering, colliders, and gate geometry exist                                                | Custom roads adopted by the intended traffic/driving system, without breaking the existing network |
| Pedestrians, cars, serendipity, exploration with others | Curated density, smaller scale, and soft traffic contact exist; social play does not         | Real-device review and one social interaction loop with a visible reaction                         |
| Missions                                                | OSM-only Neon Grid transformer → café → market mission is playable and tested                | Persistent progression and a wider Altstadt district consequence                                   |
| Share progress with friends                             | Not implemented                                                                              | Validated export/import and an explicit sharing action; no silent server writes                    |
| Nürnberg tesseract / 4D monument                        | Roadmap only                                                                                 | An approved place, puzzle, and visual reference                                                    |
| Faster mobile iteration and deployment                  | Not measured in this pass; no Vercel or repo-split change made                               | Phase timings and a measured before/after comparison                                               |
| Model settings, prompts, and HUD copy                   | Review requested; no provider, credential, or prompt defaults changed                        | Illia approves the specific preset/copy change                                                     |
| Overclocking and cooling fantasy                        | Playable game mode exists; real hardware claims are not validated                            | Keep game metrics separate from engineering claims                                                 |

Each increment should have a small diff, a focused test where possible, and a phone-sized visual check. No new paid generation pass is required for the deterministic visual work.

## Landmarks and place identity

- **Siemens Energy Transformer Factory:** available as an editor preset. Its real-world footprint, architectural reference, and exact Nürnberg placement still need an approved reference before modeling.
- **MAN Factory:** available as an editor preset for vehicle and logistics missions. The same reference limitation applies.
- **Schuckert & Co. and the existing Nürnberg buildings:** preserve the existing historical thread rather than replacing it with generic boxes.
- **Tesseract monument in Nürnberg:** a proposed 4D landmark and exploration mission. Its location, scale, visual design, and historical/civic context are creative decisions to confirm before implementation.

A landmark is not finished when a box appears. It needs a readable name in the world, a recognizable shape, a reason to approach, and a consequence for interacting.

## Feature requests and issue tracking

Feature requests normally live in GitHub Issues, not in a chat message or a private to-do list:

- Open the repository's issue chooser: <https://github.com/ilyadorosh/cash-tropic/issues/new/choose>
- Use the **🌠 Feature Request** template: [`.github/ISSUE_TEMPLATE/2_feature_request.yml`](../.github/ISSUE_TEMPLATE/2_feature_request.yml)
- Include the player problem, proposed solution, and any visual/reference material.
- Convert roadmap items to issues only with Illia's approval. Do not create issues, claim funding, or publish private material automatically.

The Bavarian/Munich **FFF** idea is an unverified funding lead, not secured funding. Official eligibility, program rules, deadlines, and required partners must be researched before it appears in a plan as a commitment.

## Small task packets for distributed model work

Give each model one packet with a target file, a player-visible outcome, and an acceptance check. Examples:

```text
Packet: mobile world panel
Files: app/game/CoreSamplePanel.tsx, app/game/coreSample.module.scss
Outcome: compact by default on phones; expand/collapse works; controls remain reachable.
Check: typecheck, lint, and a real-phone visual review.
```

```text
Packet: one landmark
Files: app/editor/page.tsx, app/game/Engine3D.tsx, one focused test if useful
Outcome: one named landmark with a readable in-world sign and one interaction.
Check: no shared Redis write; typecheck; visual review on desktop and phone.
```

```text
Packet: world-packet sharing
Files: app/game/cityWorld.ts, its tests, and the smallest UI entry point
Outcome: validated export/import with explicit user action and no silent server writes.
Check: malformed packets are rejected; existing cityWorld tests pass.
```

Mistral Large, GLM, and other models can work on separate packets, but every packet should name its assumptions and leave final creative choices to Illia. Do not publish personal dashboard uploads or similar files containing private health, financial, or contact information.

## Definition of done for the next visual pass

- The default play loop is playable on a phone, and every stage has a working next action.
- The player can tell whether the 3D city is curated or OSM, and how to switch modes.
- The player can tell where the edited city is and how to enter it.
- Text is readable in the 3D world, not only in a dashboard.
- The phone joystick and action buttons are not covered by the world panel.
- One place has a clear visual identity and one understandable cause/effect interaction.
- The change is documented here or in a linked issue so the next contributor does not have to reconstruct it from chat.
