# 4D GTA Implementation Guide

## Architecture Overview

We've implemented a **hybrid approach** combining:

1. **True 4D projection** (mathematical 4D→3D transformation)
2. **Slicing** (discrete W layers for gameplay and performance)
3. **Cross-section visualization** (objects grow/shrink as you move through W)

## Files Created

### Core Math: `app/game/HyperMath.ts`

- `Vec4` type and operations (add, sub, scale, normalize, dot, lerp)
- `project4Dto3D()` - True 4D perspective projection with rotation support
- `getHypershapeSlice()` - Calculate 3D cross-section at a W slice
- `rotate4D()` - 4D rotation in XW, ZW, YW planes
- Tesseract/16-cell/5-cell vertex generators
- 4D collision helpers

### Controls: `app/game/Controls4D.tsx`

- `useControls4D()` hook - Keyboard WASD + Q/E for W axis
- `Controls4DOverlay` - Mobile W+/W- buttons
- `SliceSelector` - Quick-jump between W slices
- `TouchJoystick4D` - Mobile touch controls

### Engine Integration: `app/game/Engine4DIntegration.ts`

- `Entity4D` interface with 4D position/velocity
- `updateEntityMeshFrom4D()` - Position + opacity based on W distance
- `updateEntityMeshWithSlicing()` - True cross-section scaling
- `createTesseractMesh()` - Animated 4D hypercube wireframe
- `SliceManager` - Manage discrete W layers
- Ghost trace system for multiplayer

### MiniMap: `app/game/MiniMap4D.tsx`

- `MiniMap4D` - X-W side view (W as vertical axis)
- `MiniMapTopDown4D` - Top-down with W as opacity
- `WLayerBar` - W position indicator

## Current Implementation in `app/4d/page.tsx`

The 4D driving game already implements:

```typescript
// True 4D slicing
function getHypercubeSlice(objW, objWExtent, playerW) {
  const relW = playerW - objW;
  if (Math.abs(relW) > objWExtent) return { visible: false, scale: 0 };
  const scale = Math.sqrt(1 - (relW/objWExtent)²);  // Hypersphere formula
  return { visible: true, scale };
}

// Objects include:
- Hypercubes (tesseracts) with inner cube showing 4D depth
- Hyperspheres that grow/shrink as you pass through
- Platforms with W extent
- Buildings with W extent
- All collisions use slice-aware bounds
```

## Integration with Main Engine

### Phase 1: Add W Coordinate to Entities

```typescript
// In Engine.tsx, change position types:
interface Entity {
  id: string;
  pos: Vec4; // was { x, y, z }
  // ...
}

// Or keep 3D positions and add W separately:
interface Entity3D {
  position: THREE.Vector3;
  w: number;
  wExtent: number; // How thick in W dimension
}
```

### Phase 2: Add W-Aware Rendering

```typescript
// In your render loop:
entities.forEach((entity) => {
  const slice = getHypershapeSlice(entity.w, entity.wExtent, playerW);
  if (!slice.visible) {
    entity.mesh.visible = false;
    return;
  }
  entity.mesh.visible = true;
  entity.mesh.scale.set(slice.scale, 1, slice.scale);
  entity.mesh.material.opacity = slice.opacity;
});
```

### Phase 3: Add W Navigation

```typescript
// Q/E controls
if (keys["q"]) playerW -= 0.1;
if (keys["e"]) playerW += 0.1;

// Or discrete slice jumping
if (keys["q"] && !wasPressed) playerW = Math.round(playerW - 10);
if (keys["e"] && !wasPressed) playerW = Math.round(playerW + 10);
```

### Phase 4: W-Aware Collisions

```typescript
function checkCollision(player: Vec4, object: { pos: Vec4; size: Vec4 }) {
  // Check W first for early exit
  const wDist = Math.abs(player.w - object.pos.w);
  if (wDist > object.size.w) return false;

  // Then check XYZ (scaled by W slice)
  const slice = getHypershapeSlice(object.pos.w, object.size.w, player.w);
  const scaledSizeX = object.size.x * slice.scale;
  // ... etc
}
```

## Gameplay Design

### Slice-Based Design (Recommended Start)

- W=0: Main city (always loaded)
- W=10: "Blue district" - special missions
- W=-10: "Pink district" - alternate reality
- Portals/ramps to transition between

### Continuous W Design (More Complex)

- Objects exist with W extent (e.g., building from W=-5 to W=5)
- Player can smoothly drive through W
- See cross-sections of everything

### Hybrid (What we have in /4d)

- Continuous movement + discrete significant slices
- Objects grow/shrink smoothly
- Still playable and performant

## Performance Considerations

1. **Culling**: Only render objects within ±N W of player
2. **LOD**: Reduce geometry for distant W objects
3. **Instancing**: Use instanced meshes for repeated buildings
4. **Slice Loading**: Load/unload slice content dynamically

## Multiplayer (Redis Integration)

```typescript
// Store traces with W coordinate
interface PlayerTrace {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  timestamp: number;
}

// Show ghosts from same/nearby W slices
const nearbyTraces = traces.filter((t) => Math.abs(t.w - playerW) < 5);
```

## Next Steps

1. **Test /4d page** - Drive around, experience true 4D slicing
2. **Port to Engine.tsx** - Add W to existing entities incrementally
3. **Add slice HUD** - Show current W, nearby slices
4. **Add portals** - Controlled W transitions
5. **Neural CA per slice** - Run NCA on GPU for each W layer

---

## KAIVOS: Seed Worlds, Ring Topology & Teaching Progression

Kaivos is available directly at `/kaivos` and as the 4D mode inside `/game`
(`?mode=kaivos`). `KaivosGame.tsx` owns the React shell, `KaivosHud.tsx` and
`KaivosMenu.tsx` own the interface, `KaivosEngine.ts` owns fixed-step physics and
input, and `KaivosView.ts` owns the Three.js scene. This keeps camera, collision,
level and topology behaviour independent of the selected visual style.

### Modules

- **`WorldSeed.ts`** — `generateWorld(seed)` builds four districts on a W ring
  (Plaza 0, Azure +10, Rose −10, Antipode on the ±16 seam). Generator v2 places
  objectives and portal corridors before rejecting scenery, so old seed strings
  intentionally produce different worlds. Player creations are a `DiffLayer` of
  `place`/`remove` edits folded over the procedural base.
- **`Topology4D.ts`** — W is a circle (S¹), not a line. `wrapW`,
  `ringWDistance`, seam-aware slicing and `PortalSystem` make local walls
  phaseable and connect arbitrary 4D locations.
- **`Collision4D.ts`** — Slice-aware walls, shared footprint scaling, grazing
  collision response and wedge/ramp heights. The car keeps momentum while
  sliding along a wall instead of repeatedly bouncing from it.
- **`Progression4D.ts`** — Seven freely selectable levels teach one idea at a
  time: drive, W steering, local walls, portals, W wrap, building and free play.
- **`Guidance.ts`** — Reduces an active goal to a nearest ring, portal or seam,
  including an on-screen direction, driving distance and the required Q/E W
  movement. Beacons mirror the same targets in the world.
- **`Styles.ts` / `KaivosView.ts`** — Kaivos Night, Voxel Day, Neon Sunset,
  Blueprint and Ink & Paper recolor the live world without resetting progress.
- **`KaivosCourse.ts` / `CourseSync.ts`** — Derive the built-in
  `/courses/kaivos-4d` course from the same chapters and levels, then optionally
  mirror local completions into the existing course progress API.
- **`GameClient.tsx` / `GameModeSwitcher.tsx`** — Keep the existing 2D and city
  engines available alongside Kaivos in the main game. Course lessons and new
  seed-share links open `/game?mode=kaivos`.
- `/kaivos` and `/game?mode=kaivos` have Kaivos-specific Open Graph metadata and
  a generated share image; `/game` has its own game-world preview.

### Controls and camera

- WASD drive and steer; A/D still turn at low speed.
- Space jumps, R recalls to the plaza and B toggles building.
- Q/E move in opposite directions along W; after The Loop, W wraps at the seam.
- Arrow keys orbit/elevate the camera; pointer drag orbits, wheel zooms and the
  chase camera follows steering automatically. No pointer lock is required.
- In build mode, click/Enter places, X removes and 1–5 selects an unlocked
  material. Mobile controls call the same engine input methods.

Physics runs at 60 fixed steps per second. Slabs and ramps provide one-way
landing surfaces, `STEP_UP`/`SNAP_DOWN` margins prevent repetitive collisions and
stuck-contact guidance offers recall/W-slide recovery.

### Course and persistence

- World: `?seed=...`; style and level are also shareable URL parameters.
- Creations: `kaivos-diffs:{seed}` stores the compressed edit log.
- Local completion: `kaivos-completed`; active level: `kaivos-level`.
- Style: `kaivos-style`; optional course identity: `course-username`.
- `GET /api/courses/[courseId]/progress?username=...` returns the user's course
  progress. POST supports the existing enrollment and lesson-completion actions.
- The game remains playable with storage/network failures. Course sync is
  best-effort and merges server progress with local completion.
