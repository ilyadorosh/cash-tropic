# Cash Tropic — shared game vision and feature roadmap

This is the working canon for the game. It is written so a person, Mistral Large, GLM, or another contributor can pick up one small task without needing the whole chat history.

The creative direction belongs to Illia. AI contributors propose and implement small, reviewable increments; they do not silently turn the world into a different game.

## The short version

Build one continuous, readable Nürnberg-inspired world where a city edited in 2D can be explored in 3D, physics experiments leave visible traces, and missions make energy, logistics, memory, and cooperation understandable through play.

The main 3D game is the front door. Dig Lab, SimCity, Overclock, and Kaivos are laboratories that feed that world; they should not become unrelated demos with no way back.

## Playable now

- `/game` opens the main 3D engine by default.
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
- **Neon Grid is playable in main 3D:** a handcrafted Transformer 04 landmark sits north of the Aufseßplatz spawn. Follow the cyan beacon to the console, press **E** on foot, then connect **Café Neon** and **Markt Licht** in order. Cable pulses, shop windows, signs, and lights change with each connection; completion awards **$250 and 10 respect** once. Mobile uses the existing **E** action button. The mission HUD shows the current target, distance, and power percentage.

## Playable Neon Grid slice

The slice is deliberately in the existing main world, not a new mode. Its origin is `PLAYER_SPAWN + (25, -35)` in world X/Z, with the console approximately 35 meters from the spawn marker. The factory, transformer hardware, console, two kiosks, technician, paths, and overhead cables are real Three.js geometry with colliders. It is a fictional playable landmark inspired by Nürnberg industry, not a surveyed Siemens Energy building.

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

1. **Mobile clarity and wayfinding.** Keep controls unobstructed, make the compact world summary readable, and verify the new gate and zone labels at phone size.
2. **Next landmark.** Build a reference-based MAN or Siemens exterior with a recognizable silhouette and entrance. Transformer 04 is the first playable landmark, not the final architectural model.
3. **Expand the mission.** Connect Neon Grid to the wider Altstadt simulation: persistent state, more shops, and a visible district-wide consequence.
4. **Life and serendipity.** Add a small number of pedestrians or cars with clear routes and reactions before attempting a full traffic simulation.
5. **Shareable worlds.** Add validated world-packet export/import and an explicit friend-progress format. Keep local-first behavior and ask before any shared database write.
6. **4D exploration.** Treat the tesseract as a spatial puzzle and monument, not just a HUD effect. Connect its rotations to a place, clue, or mission reward.

## Screenshot review and explicit backlog

The latest phone capture shows the current problems clearly: a giant `SÜDSTADT` notification, a large dark minimap, several stacked HUD cards, and flat-colored buildings. The supplied reference image points toward neon storefront signs, warm street lamps, reflective-looking pavement, a visible character, and a concise mission prompt. It is a direction, not a claim that the current renderer already matches it.

The current visual pass addresses the first layer: smaller phone HUD text and zone notifications, no phone minimap (the **M** control still opens the full map), colored neon signs, darker facade materials with trim and window bands, sidewalks, and lamp glow. It still needs an on-device visual review; no interactive WebGL renderer is available in the sandbox.

These requests remain explicitly tracked rather than being treated as finished:

| Request                                                 | Current status                                                                     | Next acceptable evidence                                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Beautiful, readable street-level world                  | Neon Grid landmark and first street art pass implemented; visual review pending    | Phone and desktop captures with readable signs and unobstructed controls                           |
| Siemens Energy transformer factory and MAN              | Fictional Transformer 04 is playable; MAN remains a named gray-box editor preset   | A reference-based MAN or Siemens exterior with an entrance and interaction                         |
| Digging cellular automata connected to the main world   | Shared local field packet exists                                                   | A field change produces a visible, understandable main-world consequence                           |
| SimCity roads playable in Engine3D                      | Rendering, colliders, and gate geometry exist                                      | Custom roads adopted by the intended traffic/driving system, without breaking the existing network |
| Pedestrians, cars, serendipity, exploration with others | Existing pedestrian/traffic systems are not yet art-directed or socially connected | One small interaction loop with a visible reaction                                                 |
| Missions                                                | Neon Grid transformer → café → market mission is playable and tested               | Persistent progression and a wider Altstadt district consequence                                   |
| Share progress with friends                             | Not implemented                                                                    | Validated export/import and an explicit sharing action; no silent server writes                    |
| Nürnberg tesseract / 4D monument                        | Roadmap only                                                                       | An approved place, puzzle, and visual reference                                                    |
| Faster mobile iteration and deployment                  | Not measured in this pass; no Vercel or repo-split change made                     | Phase timings and a measured before/after comparison                                               |
| Model settings, prompts, and HUD copy                   | Review requested; no provider, credential, or prompt defaults changed              | Illia approves the specific preset/copy change                                                     |
| Overclocking and cooling fantasy                        | Playable game mode exists; real hardware claims are not validated                  | Keep game metrics separate from engineering claims                                                 |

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

- The player can tell where the edited city is and how to enter it.
- Text is readable in the 3D world, not only in a dashboard.
- The phone joystick and action buttons are not covered by the world panel.
- One place has a clear visual identity and one understandable cause/effect interaction.
- The change is documented here or in a linked issue so the next contributor does not have to reconstruct it from chat.
