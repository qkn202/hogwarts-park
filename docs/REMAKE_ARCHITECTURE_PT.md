# Sockbound 3.0 — Unified Remake Architecture Specification (Condensed English Edition)

- **Status:** Executable Technical Architecture Specification (Synchronized with GDD Debate Round 1)
- **Scope:** Unifies the 3 physics engines (`engine.cjs`, `pico-engine.cjs`, `remake-engine.cjs`), 36 legacy maps (12 Pico + 8 V2 + 8 Classic Hardcore + 8 Remake Bosses) + 12 new GDD mechanics, 3 renderers, and LAN/Supabase netcode into a single deterministic ES Module architecture.
- **`AGENTS.md` Compliance:** Preserves 100% of Hard Mode mechanics (*Giant Mountain `y=270`*, *Massive Abysses `550px–650px`*, *No Dangling Jump*, *Crumbling Platforms*, *Standing Death `120 ticks`*) via `featurePacks.hardcore`.

---

## 1. Target Architecture

### 1.1. Current Fragmentation vs. Unified Module Tree

Currently, the repository maintains 3 diverging engines (`engine.cjs`, `pico-engine.cjs`, `remake-engine.cjs`) with incompatible coordinate spaces and 3 separate renderers (`dist/game.js`, `dist/remake-renderer.js`, `dist/pico-renderer-3d.js`). The target architecture consolidates all simulation, data, rendering, audio, UI, networking, and automated verification into clean ES Modules shared between Node.js (`server.cjs` + CI tests) and the browser:

```text
hogwarts-park/
├── package.json
├── server.cjs                        # Preserved HTTP + SSE LAN server loading src/core via adapter
├── docs/
│   ├── REMAKE_ARCHITECTURE.md        # Full specification (Vietnamese)
│   └── REMAKE_ARCHITECTURE_PT.md     # Condensed specification (English)
├── src/
│   ├── core/                         # Deterministic 60Hz impulse physics engine (Node + Browser)
│   │   ├── index.js                  # Public API: init, tick, snapshot, scoring, stepInput, cloneState, hashState
│   │   ├── constants.js              # Physics profiles (pico, classic_v2, classic_hard, remake_25d), CAST, HOUSES
│   │   ├── tuning.js                 # Central tuning tables (GDD §9 & Appendix C) referenced by design.tuningRef
│   │   ├── world.js                  # RoomState initializer from Level JSON + Feature Packs + Design Metadata
│   │   ├── rng.js                    # Deterministic 32-bit LCG & Mulberry32 PRNG (nextRand, dailySeed)
│   │   ├── math.js                   # clamp, dist2D, dist3D, overlapAABB, pointToSegment2D, fnv1aHash
│   │   ├── physics/
│   │   │   ├── integrator.js         # Velocity integration, gravity (incl. gravity_flip), coyote/buffer timers
│   │   │   ├── collision.js          # Swept AABB/Cylinder 3D vs Platforms, Pillars, Slopes, Bridges, Gates
│   │   │   ├── stacking.js           # N-tier Bottom-Up Carrier Tree & horizontal stepDx inheritance
│   │   │   ├── tether.js             # Gauss-Seidel Elastic Tether + Adaptive Ledge Slack + Hauling + Rope Fray
│   │   │   ├── impulse-blocks.js     # [N/N] Heavy Push Block chain solver & bridge hole snap
│   │   │   └── seesaw.js             # Torque plank (τ = Σ r × F) + Catapult Stomp launcher
│   │   ├── mechanics/
│   │   │   ├── houses.js             # 4 Hogwarts Houses (Perks, Counterplays, Asymmetric Abilities, Mixing Bonus) & Forge Builds
│   │   │   ├── drums-gates.js        # Sync drums (20-tick window), Rhythm Gauntlet (BPM), Conveyor Brake, Rune Groups
│   │   │   ├── elevators.js          # Weight-limit lifts (maxLoad), 4-corner Moment-Balance Elevator & Sine Movers
│   │   │   ├── optics-lantern.js     # Laser Raycast + Mirror Shield + 4-House Refraction + Lumos Lantern & Shadow-Play
│   │   │   ├── gadgets.js            # Crystal Volley Orb, Jump-Rope Sweeper, Sync-Jump Parity, Giant/Small, Magnetic Socks
│   │   │   ├── environment.js        # Updraft fans, 3D geysers, Conveyors, Ice, Shrink Zones, Gravity-Flip Tiles
│   │   │   ├── hazards.js            # Pumpkins, 4-blade Rotors, Dementor Fog, Shared-Horde & Spreading Ground-Collapse
│   │   │   ├── hardcore.js           # AGENTS.md rules: Standing Death, Crumbling Slabs, No Dangling Jump, Mountain Wind
│   │   │   ├── combat-boss.js        # Spells, Patronus Tether Surge, 3D Shockwaves, 8 Remake Bosses & Mirror-Boss
│   │   │   └── objectives.js         # Checkpoints, Bonus Socks (Carried/Banked), Flying Snitch, N/N Exit Door
│   │   ├── ai/
│   │   │   └── squad-bot.js          # Unified Squad AI (12-capability Behavior Tree + Q Whistle: assist/follow/hold)
│   │   └── scoring.js                # Score formula, badges (sync, rope, surge, deathless), Sock Points & Rank
│   ├── levels/                       # Pure JSON data-driven levels
│   │   ├── schema.json               # JSON Schema Draft 2020-12 (Two-Layer: Physical Entities + Optional design Block)
│   │   ├── index.js                  # Level registry & schema validator
│   │   └── {pico,v2,classic,remake}/ # 36 migrated legacy JSON levels + new Act I–IV campaign JSON levels
│   ├── render/                       # Unified Three.js Orthographic Diorama Renderer
│   │   ├── index.js                  # DioramaRenderer: WebGLRenderer, Scene, OrthographicCamera, DPI scaling
│   │   ├── palettes.js               # Pastel palettes (#fffbf4 Warm Ivory, #2b283a Ink) & 8 Biome palettes
│   │   ├── outline-factory.js        # Shared MeshLambertMaterial + EdgesGeometry (#2b283a) cache
│   │   ├── elf-rig-3d.js             # 3D House-Elf rigs (CAST), Forge Hat/Scarf/Cloak/SockColor meshes, Ghost & Emotes
│   │   ├── stage-builder.js          # Static diorama geometry & 1200px spatial chunk culling
│   │   ├── gizmo-updaters.js         # Dynamic gizmos: Blocks [N], Seesaws, Drums, Lasers, Lanterns, Rotors, Ravenclaw Radar
│   │   ├── boss-rigs-3d.js           # 3D models for 8 Remake Bosses, Mirror-Boss, Rune Shields & Patronus Surge
│   │   ├── camera-controller.js      # Multi-mode orthographic framing (2D corridor vs. 2.5D/3D arena pitch)
│   │   └── fallback-2d.js            # Lightweight Canvas 2D fallback (~120 LOC) for headless Node VM tests
│   ├── audio/                        # Unified procedural WebAudio synthesizer (synths.js, themes.js, index.js)
│   ├── ui/                           # Input manager (8P keyboard/gamepad/touch), 10Hz throttled HUD, <dialog> modals
│   └── net/                          # Netcode v2 (ring-buffer.js, predictor.js, lan-transport.js, supabase-transport.js)
└── tools/
    ├── build.mjs                     # Zero-dependency ESM static bundler & legacy shim generator
    ├── export-levels.mjs             # Automated AST/runtime exporter for all 36 legacy maps -> JSON
    └── bot-solver/                   # Automated anti-solo, co-op solvability & house-balance validator
```

### 1.2. Canonical 3D Coordinate Space (`X` Right, `Y` Up, `Z` Depth)

To align directly with **Three.js** and eliminate axis swizzling:
- **$X$-axis (`x`):** Horizontal progression ($0 \le x \le \text{width}$), in world pixels (`px`).
- **$Y$-axis (`y`):** Vertical elevation (**Y-Up**). Main floor top surface is $y = 0$; high ledges are $y > 0$ (e.g. Classic Giant Mountain peak at $y = +300$); abysses are $y < 0$ (`voidY = -110` for 2D maps, `-195` for 3D arenas).
- **$Z$-axis (`z`):** Lateral corridor depth. Locked to $z = 0$ in physics for 2D maps (Pico/V2/Classic); spans $z \in [-250, +250]$ for 2.5D/3D Remake Boss arenas.
- **Player Pivot:** Bottom-center of feet `(p.x, p.y, p.z)`, width `PW = 30`, height `PH = 44` (`38` in `pico` profile), depth radius `PZ = 15`.
- **Exact Coordinate Transforms from Legacy Engines:**
  - From `engine.cjs` (Y-down, floor at $y_{\text{old}} = 570$): $x = x_{\text{old}} + 15$, $y = 570 - (y_{\text{old}} + PH)$, $v_y = -v_{y,\text{old}}$, platform top $y_{\text{top}} = 570 - y_{\text{plat,old}}$.
  - From `pico-engine.cjs` (Y-up, floor at $y_{\text{old}} = 80$): $x = x_{\text{old}}$, $y = y_{\text{old}} - 80$, platform top $y_{\text{top}} = (y_{\text{bot}} + h) - 80$.
  - From `remake-engine.cjs` ($y_{\text{old}}$ depth, $z_{\text{old}}$ height): $(x, y, z) = (x_{\text{old}}, z_{\text{old}}, y_{\text{old}})$ and $(v_x, v_y, v_z) = (v_{x,\text{old}}, v_{z,\text{old}}, v_{y,\text{old}})$.

---

## 2. Level JSON Schema & Two-Layer Synthesis

### 2.1. Units & Architectural Synthesis (Resolving the Flat vs. Module Schema Clash)

- **Units:** Distances in `px`, time in integer `ticks` at **60Hz** ($60\text{ ticks} = 1.0\text{s}$), velocities in `px/tick`, accelerations in `px/tick²`, angles in `rad`.
- **Debate Round 1 Synthesis (Physical Entity Layer + Declarative `design` Block):**
  - **Why pure `modules[]` (GDD §5.5) is insufficient alone:** Omitting concrete entity coordinates breaks tick-by-tick differential parity testing (`tests/parity.test.cjs`, tolerance $< 10^{-4}\text{px}$) on the 36 existing levels and prevents static 1200px spatial chunking in `stage-builder.js`.
  - **Why pure flat entity arrays are insufficient alone:** CI validators (`tools/bot-solver`) need high-level design invariants (`tuningRef` against `src/core/tuning.js`, `houseMixRequirement`, `soloMinPlayers`, `slotRule`) to enforce GDD Pillar 1 (Mandatory Co-op) and House Mixing (`distinctHouses >= 2`).
  - **Unified Solution:** Every level JSON contains (1) the **Physical Layer** (flat typed entity arrays: `platforms, blocks, drums, seesaws, fans, ropes, orbs, lanterns, lasers, mirrors, elevators, hazards, checkpoints, bonusSocks, boss, key, door`) that directly hydrate `room` state, and (2) an optional top-level **`design` block** (`modules, tuningRef, houseMixRequirement, soloMinPlayers, houseSystem`). The `design` block is **not required for the 36 legacy maps** (preserving zero-friction P0 export), but is **enforced by CI for all new Act I–IV campaign maps and Daily Seeded maps**.

### 2.2. JSON Schema Definition (`src/levels/schema.json`)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://hogwarts-park.vercel.app/schemas/level-v1.json",
  "title": "SockboundUnifiedLevel",
  "type": "object",
  "required": [
    "version", "id", "code", "name", "mechanic", "palette", "width",
    "featurePacks", "platforms", "blocks", "drums", "seesaws", "fans",
    "ropes", "orbs", "lanterns", "lasers", "mirrors", "elevators",
    "hazards", "checkpoints", "key", "door"
  ],
  "properties": {
    "version": { "type": "integer", "const": 1 },
    "id": { "type": "string", "pattern": "^[a-z0-9-]+$" },
    "code": { "type": "string", "minLength": 2, "maxLength": 6 },
    "edition": { "type": "string", "enum": ["pico", "v2", "classic", "remake", "campaign_act"] },
    "name": { "type": "string" },
    "mechanic": {
      "type": "string",
      "enum": [
        "stack", "push_block", "switch_relay", "seesaw", "crystal_volley",
        "tether", "weight_lift", "laser_mirror", "lantern", "jump_rope",
        "sync_jump", "finale", "v2_coop", "classic_hardcore", "boss_raid",
        "rhythm_gauntlet", "conveyor_brake", "mirror_boss", "refraction",
        "giant_small", "spreading_collapse", "gravity_flip", "mirror_input",
        "shadow_play", "magnetic_socks", "weight_elevator", "shared_horde"
      ]
    },
    "palette": {
      "type": "string",
      "enum": [
        "peach", "mint", "lavender", "honey", "sky", "coral", "periwinkle", "sunlit", "twilight",
        "royal_pastel", "hearth", "hall", "cosmos", "greenhouse", "stairs", "kitchen", "chamber", "courtyard"
      ]
    },
    "width": { "type": "number", "minimum": 600 },
    "depth": { "type": "number", "default": 64 },
    "par": { "type": "integer", "default": 180 },
    "physicsProfile": { "type": "string", "enum": ["pico", "classic_v2", "classic_hard", "remake_25d"] },
    "featurePacks": {
      "type": "object",
      "required": ["stacking", "tethers", "bosses", "hardcore"],
      "properties": {
        "stacking": { "type": "boolean" },
        "tethers": { "type": "boolean" },
        "bosses": { "type": "boolean" },
        "hardcore": { "type": "boolean" },
        "houses": { "type": "boolean", "default": false },
        "forge": { "type": "boolean", "default": false },
        "cosmetics": { "type": "boolean", "default": true },
        "zAxis3D": { "type": "boolean", "default": false },
        "spells": { "type": "boolean", "default": false },
        "toss": { "type": "boolean", "default": false }
      }
    },
    "design": {
      "type": "object",
      "description": "Optional on 36 legacy maps; required by CI on new Act I-IV & Daily maps",
      "required": ["modules", "tuningRef", "houseMixRequirement", "soloMinPlayers", "houseSystem"],
      "properties": {
        "act": { "type": "integer", "minimum": 1, "maximum": 4 },
        "tuningRef": { "type": "string" },
        "houseMixRequirement": {
          "type": "string",
          "enum": ["none", "distinctHouses >= 2", "distinctHouses >= 3", "distinctHouses == 4"]
        },
        "slotRule": { "type": "string" },
        "soloMinPlayers": { "type": "integer", "minimum": 2, "maximum": 8 },
        "checkpointCount": { "type": "integer" },
        "houseSystem": {
          "type": "object",
          "properties": {
            "enabled": { "type": "boolean", "default": true },
            "mixingBonus": { "type": "boolean", "default": true },
            "stackingPenaltySameHouse4": { "type": "boolean", "default": true },
            "favoredRoles": { "type": "array", "items": { "type": "string" } }
          }
        },
        "modules": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["type", "params", "tuningRef"],
            "properties": {
              "id": { "type": "string" },
              "type": { "type": "string" },
              "xStart": { "type": "number" },
              "xEnd": { "type": "number" },
              "params": { "type": "object" },
              "tuningRef": { "type": "string" }
            }
          }
        }
      }
    },
    "platforms": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "x", "y", "w", "h"],
        "properties": {
          "id": { "type": "string" }, "x": { "type": "number" }, "y": { "type": "number" }, "z": { "type": "number", "default": -32 },
          "w": { "type": "number" }, "h": { "type": "number" }, "d": { "type": "number", "default": 64 },
          "kind": { "type": "string", "enum": ["solid", "carpet", "wood", "ice", "conveyor", "crumble", "house", "ghost", "toggle", "bridge", "wall_bastion", "gravity_tile", "shadow_wall", "deco"] },
          "house": { "type": "integer", "minimum": -1, "maximum": 3 }, "parity": { "type": "integer", "enum": [0, 1] },
          "crumbleTicks": { "type": "integer" }, "conveyorVx": { "type": "number" }, "conveyorPeriod": { "type": "integer" },
          "gateId": { "type": "string" }, "helperUnderPlayers": { "type": "integer" }
        }
      }
    },
    "blocks": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "kind", "x", "y", "w", "h"],
        "properties": {
          "id": { "type": "string" }, "kind": { "type": "string", "enum": ["heavy_push", "coop_ledge", "giant_small_altar", "mirror_axis_divider"] },
          "x": { "type": "number" }, "y": { "type": "number" }, "z": { "type": "number", "default": -32 },
          "w": { "type": "number" }, "h": { "type": "number" }, "d": { "type": "number", "default": 64 },
          "reqPushers": { "type": ["integer", "string"] }, "holeX": { "type": "number" },
          "ledgeMode": { "type": "string", "enum": ["stack2", "stack3_adaptive", "toss", "catapult"] },
          "heightByPlayers": { "type": "object" }
        }
      }
    },
    "drums": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "mode", "plates"],
        "properties": {
          "id": { "type": "string" },
          "mode": { "type": "string", "enum": ["sync_land", "hold_switch", "latch_switch", "rune_group", "rhythm_bpm", "conveyor_brake", "shadow_switch"] },
          "windowTicks": { "type": "integer", "default": 20 }, "openDurationTicks": { "type": "integer", "default": 0 },
          "plates": { "type": "array" }, "braziers": { "type": "array" }, "gate": { "type": "object" }
        }
      }
    },
    "seesaws": { "type": "array", "items": { "type": "object", "required": ["id", "mode", "x", "y", "w"] } },
    "fans": { "type": "array", "items": { "type": "object", "required": ["id", "kind", "x", "y", "w", "h"] } },
    "ropes": { "type": "array", "items": { "type": "object", "required": ["id", "kind"] } },
    "orbs": { "type": "array", "items": { "type": "object", "required": ["id", "spawnX", "spawnY", "r", "goalX", "goalY"] } },
    "lanterns": { "type": "array", "items": { "type": "object", "required": ["id", "x", "y", "radius"] } },
    "lasers": { "type": "array", "items": { "type": "object", "required": ["id", "emitterX", "emitterY", "targetX", "targetY", "unlockGateId"] } },
    "mirrors": { "type": "array", "items": { "type": "object", "required": ["id", "x", "y", "reflectToleranceX"] } },
    "elevators": { "type": "array", "items": { "type": "object", "required": ["id", "mode", "x", "y", "w", "h"] } },
    "hazards": { "type": "array", "items": { "type": "object", "required": ["id", "kind", "x", "y"] } },
    "checkpoints": { "type": "array", "items": { "type": "object", "required": ["id", "x", "y"] } },
    "bonusSocks": { "type": "array", "items": { "type": "object", "required": ["id", "x", "y"] } },
    "boss": { "type": ["object", "null"] },
    "key": { "type": "object", "required": ["x", "y", "spawnedByDefault"] },
    "door": { "type": "object", "required": ["x", "y", "w", "h"] }
  }
}
```

### 2.3. Expressing Existing 36 Maps + 12 New GDD Mechanics in the Schema

1. **12 Pico Mechanics (`pico-01..12.json`, `"physicsProfile": "pico"`):**
   - `01 stack`: High ledge `y = 78 + min(3, n-1)*34` with `key` on top.
   - `02 push_block`: `blocks` (`kind: "heavy_push", reqPushers: "team_size", holeX: 542`) snapping into a bridge at `y=0`.
   - `03 switch_relay`: `drums` (`mode: "hold_switch"` & `"latch_switch"`) controlling `slide_bridge` gates.
   - `04 seesaw`: `seesaws` (`mode: "torque", maxAngle: 0.38, torqueFactor: 0.0048`).
   - `05 crystal_volley`: `orbs` (`gravityScale: 0.42, bounceVy: 6.6`) bounced across a center divider to `goalX: 842`.
   - `06 tether`: `ropes` (`kind: "team_tether", maxLength: 104`) with 6-pass Gauss-Seidel positional solver.
   - `07 weight_lift`: `elevators` (`mode: "weight_limit", maxLoadRule: "half_team_ceil"`) + recall button.
   - `08 laser_mirror`: `lasers` (`chargeTicks: 12`) + carried `mirrors` (`reflectToleranceX: 34`).
   - `09 lantern`:Carried `lanterns` (`radius: 205, tossVx: 6.4`) solidifying `platforms` (`kind: "ghost"`).
   - `10 jump_rope`: `ropes` (`kind: "jump_rope_sweeper", speed: 4.2, targetClears: 6`).
   - `11 sync_jump`: `platforms` (`kind: "toggle", parity: 0|1`) flipped once per `SYNC_JUMP_WINDOW = 8 ticks`.
   - `12 finale`: Combines `heavy_push`, `torque` seesaw, and 3-tier `stack` crown ledge.
2. **16 Classic & V2 Maps (`v2-01..08.json` & `classic-09..16.json`):**
   - **8 V2 Maps (`classic_v2`):** 6 chapters, 5 `checkpoints`, `tossGap = 112px` with pit `bonusSocks`, `drums` (`mode: "sync_land", windowTicks: 20, openDurationTicks: 110..150`), adaptive `coop_ledge` `blocks` (`stack2: 95px`, `stack3_adaptive: 95/140px`, `toss: 115px`, `catapult: 160px` + `seesaws` `launchVy: 17`), `house` platforms (`houseSpacing: 160px`), pulsing `updraft_fan`s, `shrink_zone`s (`80/120px`), `dementor_fog` (`[1.6, 1.9, 2.2]`), and flying `snitchOrbit` in map 08.
   - **8 Classic Hardcore Maps (`classic_hard`):** `featurePacks.hardcore = true`, Giant Mountain (`14` narrow steps climbing to $y = +300$ / `y_old = 270` with `mountain_wind_zone` `pushVx: 1.2`), Bastion Wall (`wall_bastion` `h: 140` with `helperUnderPlayers: 3` at `y = 65`), `550px–650px` abysses, `crumble` platforms (`75 ticks`), `pumpkin_osc`, and `rotor_4blade`.
3. **8 Remake Boss Stages (`remake-01..08.json`, `"physicsProfile": "remake_25d"`):**
   - 4 Zones across $x \in [0, 3220], z \in [-250, 250]$: Entrance Terrace, 3D Traversal, Sanctum (`drums` `mode: "rune_group"` + `braziers`), and Boss Arena (`stone_pillar`s, `spring_pad`s, `arenaWard` braziers, and 8 multi-phase bosses: `knight`, `pumpkin_golem`, `astral_sentinel`, `mandrake_queen`, `gargoyle_warden`, `cauldron_boss`, `basilisk_conduit`, `arch_wraith`).

---

## 3. Migration Plan & Feature Packs (Including Houses & Forge)

### 3.1. Automated Lossless Migration (`tools/export-levels.mjs`)

`node tools/export-levels.mjs` requires the 3 legacy `.cjs` engines, extracts all 36 level geometries, applies the canonical 3D Y-up coordinate transform (§1.2), and validates every output file against `src/levels/schema.json` and object-count invariants.

### 3.2. Physics Profiles & Feature Packs (`stacking`, `tethers`, `bosses`, `hardcore`, `houses`, `forge`)

`src/core` reproduces all legacy engines and powers the new GDD campaign via 4 `physicsProfile` presets (`pico`, `classic_v2`, `classic_hard`, `remake_25d`) and 6 composable `featurePacks`:

1. **`stacking`:** N-tier Bottom-Up Carrier Tree (`stacking.js`) with `stepDx` inheritance and 3D `(x, z)` cylinder overlap.
2. **`tethers`:** Gauss-Seidel positional constraint solver (`tether.js`) with substepped wall clamping, **Adaptive Ledge Slack** ($\text{rest} = \max(\text{base}, \text{hypot}(110, \Delta y))$ when $\Delta y > 70\text{px}$), anchor friction, hauling, pendulum swing, and 150-tick `ropeFray`.
3. **`bosses`:** Enables 3D $Z$-depth movement, spells, arcane dash i-frames, **Patronus Tether Surge** (`castSyncWindow = 30 ticks`), and 8 Remake Boss + `mirror_boss` state machines.
4. **`hardcore` (`AGENTS.md` Directive):** Enforces **Standing Death** (`120 ticks` with exemptions for carriers, haulers, brake-holders, and door-waiters), **No Dangling Jump**, **Crumbling Platforms** (`68–75 ticks`), **Giant Mountain (`y=+300`)**, and **Massive Abysses (`550–650px`)**.
5. **`houses` (4 Hogwarts Houses System — Implemented in `src/core/mechanics/houses.js`):**
   - Defaults to `false` on the 36 legacy maps during `tests/parity.test.cjs` to preserve bit-exact trajectories; enabled (`true`) across the 4-Act Campaign and Remake modes.
   - **Architectural Pushback on GDD §2.1 & §2.7 (Gryffindor Tier-3 Jitter):** GDD proposes random `+2px jitter` preventing Gryffindor from acting as a tier $\ge 3$ base. Random positional jitter breaks deterministic rollback netcode and causes soft-locks on 3-player Bastion Walls (`140px`). **Fix:** Implement Gryffindor's tier $\ge 3$ counterplay as a deterministic sinusoidal sway $\Delta x = 2.0 \cdot \sin(\text{ticks} \times 0.25)$ paired with a `90-tick` shoulder stamina timer (`stackSwayTicks`), giving teammates 1.5s to execute a **Charge Toss** before the tower slips.
   - **House Multipliers & Asymmetric Abilities (`src/core/mechanics/houses.js`):**
     - **🦁 Gryffindor (`0`):** `tossHorizMult = 1.18`, `spellDmgMult = 1.12`; Counterplay: `headwindDragMult = 1.15`, `seesawTorqueMult = 0.85`, 90-tick tier-3 stamina; Ability **Charge Toss**: grants jumping rider `+1.6 px/tick` horizontal and `+0.9 px/tick` vertical boost (~`+30px` reach).
     - **🐍 Slytherin (`1`):** `dashCooldownTicks = 23` ($\div 2$), `iceFriction = 0.82`; Counterplay: `spellRangeMult = 0.85`, dashing during sync windows triggers a 15-tick personal sync lockout; Ability **Slip Slide**: holding `anchor` on ice/conveyors locks position to act as a stable pivot.
     - **🦅 Ravenclaw (`2`):** `spellRangeTicks = 66`, `spellSpeedMult = 1.24`, 300px hazard hitbox radar; Counterplay: `seesawTorqueMult = 0.85`; Ability **Lighthouse**: holding `spell + up` projects a guiding beam highlighting safe paths and refraction angles.
     - **🦡 Hufflepuff (`3`):** `anchorFrictionMult = 7.0`, `haulBoostVy = 6.2`, `standingDeathRate = 0.6`; Counterplay: `moveAccelMult = 0.90`, `maxVxMult = 0.92`; Ability **Lifeline**: holding `anchor` hauls **all** dangling teammates simultaneously.
   - **Mixing Bonus & Stacking Penalty:** When `distinctHouses >= 2`, `room.houseMixingBonus = true` grants `+15%` seesaw damping stability and `+2 ticks` sync grace window. When $\ge 4$ players stack the same house, `room.houseStackPenalty = true` disables the mixing bonus and compounds that house's counterplay blind spot.
6. **`forge` & `cosmetics` (The Customization Forge — GDD §3):**
   - `cosmetics` (`true`): Visual-only `hat`, `scarf`, `cloak`, and `sockColor` rendered in `src/render/elf-rig-3d.js` (0 hitbox impact).
   - `forge` (`false` on legacy parity, `true` on campaign): Applies 1 of 3 trade-off builds in `houses.js`: **`feather`** (`jumpVy +8%`, `torque -10%`), **`anvil`** (`torque/push +12%`, `toss -8%`, `dash cd +15%`), or **`gale`** (`toss +10%`, `syncWindow -1 tick`).
   - **Per-Player State Fields Added to `room.players[i]`:**
     `house (0..3)`, `build ('standard'|'feather'|'anvil'|'gale')`, `cosmetics ({hat, scarf, cloak, sockColor})`, `scaleMode ('normal'|'giant'|'small')`, `gravityDir (+1|-1)`, and `houseState ({chargeTossReady, slipSlideLocked, lighthouseActive, lighthouseTargetX, lifelineHaulCount, stackSwayTicks, syncLockoutTicks})`.

---

## 4. Renderer Unification (`src/render`)

1. **Single Three.js Orthographic Diorama Renderer (`DioramaRenderer`):**
   - Renders all 36 legacy maps + 12 new mechanics while preserving the **Pastel Monument Valley** aesthetic: warm ivory `#fffbf4` background (with biome tints), `#2b283a` ink outlines via cached `THREE.EdgesGeometry(geo, 15)` in `outline-factory.js`, and 3-point hemisphere/directional soft-shadow lighting.
   - **Camera Controller:** Uses a single `THREE.OrthographicCamera` with automatic squad framing (`camZoom ∈ [0.66, 1.16]`), locking `camZ = 0` for 2D corridors and pitching to `(+110, +185, +480)` for 2.5D/3D Boss Arenas.
   - **Spatial Chunk Culling & Mobile Dynamic Resolution:** Partitions static geometry into `1200px` horizontal chunks (`chunkGroup.visible` toggled per frame) to sustain 60 FPS on `21,000px` Classic maps, and auto-downscales to `720px @ 30 FPS` on mobile if average FPS drops below `42`.
2. **Disposition of Existing Renderers:**
   - `dist/pico-renderer-3d.js` $\rightarrow$ **Promoted & modularized** into `src/render/*`.
   - `dist/remake-renderer.js` $\rightarrow$ **Retired** at Phase P3 after porting 3D Boss rigs and biome palettes into `src/render/`.
   - `dist/game.js` 2D canvas renderer $\rightarrow$ **Retired** for live gameplay; stripped to a 120-line `src/render/fallback-2d.js` exclusively for headless Node `vm` tests (`tests/mobile-render.test.cjs`).

---

## 5. Netcode v2 (`src/net`)

1. **Current SSE Snapshot Limits & Pushback on GDD 10Hz Assumption:**
   - Currently, non-host clients suffer 1-RTT input lag (`40–120ms`), 30Hz un-delta-compressed snapshots (~1.5 Mbps), no local physics rollback, and a **Host Migration Reset Bug** (`SupabaseNet.becomeHost()` calls `E.init()`, wiping match progress).
   - **Architectural Pushback on GDD §2.8 (10Hz Snapshots):** A 10Hz snapshot interval (`100ms = 6 ticks`) without client-side prediction makes GDD Mechanic #1 (`Rhythm Gauntlet`, `beatWindow = ±4 ticks = ±66ms`) unplayable for non-host peers.
2. **Client-Side Prediction + 64-Tick Rollback + Zero-Reset Host Migration:**
   - Every client runs `src/core` locally at **60Hz** with `0ms` local input delay, recording `InputFrame` (`{ tick, seq, keysMask, moveX, moveY }`) and `StateRingBuffer` (`64 ticks` with 32-bit `fnv1aHash`).
   - On receiving an authoritative delta snapshot (`20–30Hz`), if `predHash !== authHash` (error $\ge 0.05\text{px}$), the client restores `authSnap`, replays `core.tick()` from `authTick + 1` to `localTick` (capped at `MAX_ROLLBACK_TICKS = 30`), and exponentially decays visual offset (`0.65x` per render frame).
   - **Zero-Reset Authority Migration:** When the Supabase host disconnects, the next peer promotes `stateRing.get(lastAuthTick)` directly to authoritative state and continues `core.tick()` from the exact tick without calling `init()`.
   - **`server.cjs` Compatibility:** Preserves all HTTP/SSE endpoints (`/api/create`, `/api/join`, `/api/input`, `/api/events`), adding `seq`/`ackSeq`, `stateHash`, and separating one-time `level_init` static geometry from per-tick dynamic deltas (`-78%` bandwidth).

---

## 6. Build Pipeline & Native Browser ESM Loading

1. **Zero-Bundler Browser Loading via `<script type="importmap">`:**
   - `index.html` maps `"three": "./vendor/three/three.module.js"` and `"#core/": "./src/core/"` (plus `#levels/`, `#render/`, `#audio/`, `#ui/`, `#net/`), loading `<script type="module" src="./src/main.js"></script>` natively in all modern browsers without Webpack/Vite/Rollup.
2. **`tools/build.mjs` (Replaces `copyFileSync` in `< 400ms`):**
   - Validates JS syntax (`node --check`) and all JSON levels against `src/levels/schema.json`.
   - Emits `src/levels/bundle-data.js` (`export const ALL_LEVELS = Object.freeze([...])`) for 0ms synchronous access in Node and browser.
   - Copies `node_modules/three/build/three.{module,core}.js` to `dist/vendor/three/`, mirrors `src/*` into `dist/src/*`, and generates backward-compatible CJS/UMD shims (`dist/engine.js`, `dist/pico-engine.js`, `dist/remake-engine.js`) so `server.cjs` and all 80 legacy tests run unmodified.

---

## 7. Test Strategy, `tools/bot-solver` & CI

1. **Engine Parity Suite (`tests/parity.test.cjs`):** Runs 600-tick seeded input tapes across all 36 maps comparing `src/core` against `engine.cjs`, `pico-engine.cjs`, and `remake-engine.cjs`, asserting per-tick position/velocity parity ($|\Delta x|, |\Delta y|, |\Delta z| < 10^{-4}$) alongside all 80 existing regression tests.
2. **`tools/bot-solver` Automated Map Validator:**
   - **Anti-Solo Invariant (GDD Pillar 1):** Verifies via beam search that 1 active player cannot solo-clear `tossGap`, `stack2/3` ledges, `[N]` blocks, sync drums, or Boss shields.
   - **Co-op Solvability & House Balance (`tests/house-balance.test.cjs`):** Verifies that $N \in \{2, 3, 4, 8\}$ and `1 + 3 AI` complete every level within `par`, and that a mixed-house squad ($\ge 2$ houses) clears levels with fewer falls than homogeneous 4-of-a-kind squads while every house composition remains 100% solvable.
3. **CI Pipeline (`< 25s`):** `npm run check` $\rightarrow$ `npm run validate:levels` $\rightarrow$ `npm test` $\rightarrow$ `npm run verify:maps` $\rightarrow$ `npm run build`.

---

## 8. Effort Estimate (P0–P5), Phase II Meta Roadmap (MS1–MS7) & Risk Register

### 8.1. Phase I Core Unification (P0–P5 = `MS0`, Total: `17.5 Person-Days`)

| Phase | Scope & Deliverables | Depends On | Effort | Exit Criteria |
|:---:|:---|:---:|:---:|:---|
| **P0** | `src/levels/schema.json` (Two-Layer) + `tools/export-levels.mjs` (36 maps -> JSON) | — | **2.0 PD** | 36/36 JSON levels pass schema & geometry count audit. |
| **P1** | `src/core` 60Hz deterministic engine + 4 Physics Profiles + 6 Feature Packs | P0 | **4.5 PD** | Runs all 36 JSON levels in Node & browser; 100% `AGENTS.md` compliance. |
| **P2** | `tests/parity.test.cjs` + `tools/bot-solver` CLI validator | P0, P1 | **2.5 PD** | Trajectory error $< 10^{-4}$; 36/36 maps pass Anti-Solo & Co-op Solvable gates. |
| **P3** | `src/render` Three.js Diorama unification + `src/audio` + `src/ui` + `fallback-2d.js` | P1 | **4.0 PD** | Single renderer draws all 36 maps at 60 FPS desktop / 30–60 FPS mobile. |
| **P4** | `src/net` Netcode v2 (60Hz Prediction, 64-tick Rollback, Zero-Reset Host Migration) | P1 | **3.0 PD** | 0ms local input lag; survives 120ms RTT jitter; seamless host migration. |
| **P5** | `tools/build.mjs` ESM pipeline, `<script type="importmap">`, CI gate & legacy cleanup | P2, P3, P4 | **1.5 PD** | All 5 CI commands green; standalone static `dist/` deployable to Vercel. |

### 8.2. Technical Risk Register (Including New Mechanics Schema Migration Risk)

| ID | Risk Description | Likelihood | Impact | Concrete Mitigation |
|:---:|:---|:---:|:---:|:---|
| **R1** | Y-down (`engine.cjs`) to Y-up (`src/core`) transform drift breaking V2 jump/rope tests. | High | High | Exact transform $y = 570 - (y_{\text{old}} + PH)$, preserved tick execution order, and per-tick `tests/parity.test.cjs`. |
| **R2** | Accidental regression of `AGENTS.md` Hardcore rules during engine merge. | Med | Crit | Isolate all 5 Hardcore rules in `src/core/mechanics/hardcore.js`, locked on for Classic `09–16` and `difficulty: 'hardcore'`. |
| **R3** | Mobile FPS drop when rendering `21,000px` Classic maps with `EdgesGeometry`. | Med | High | `1200px` horizontal spatial chunks culled outside `[viewLeft - 240, viewRight + 240]` + shared geometry cache. |
| **R4** | Cross-CPU floating-point drift during Netcode v2 rollback replay. | Low | Med | Quantize positions/velocities to `1/256` (`Math.round(v * 256) / 256`) at tick end + 32-bit FNV-1a `stateHash` check. |
| **R5** | Headless Node `vm` test failure (`mobile-render.test.cjs`) due to missing WebGL. | High | Med | `try/catch` WebGL init in `DioramaRenderer`, falling back to `src/render/fallback-2d.js` while keeping `sockboundPerformance`. |
| **R6** | Rollback replay CPU spike on low-end mobile during severe packet jitter. | Low | Low | Cap `MAX_ROLLBACK_TICKS = 30` (0.5s); hard-snap to authoritative snapshot if lag exceeds 30 ticks. |
| **R7** | **Schema migration & primitive bloat across the 12 new GDD mechanics** (`rhythm_gauntlet`, `conveyor_brake`, `mirror_boss`, `refraction`, `giant_small`, `spreading_collapse`, `gravity_flip`, `mirror_input`, `shadow_play`, `magnetic_socks`, `weight_elevator`, `shared_horde`). | Med | High | **Reuse 75% of existing physical entity arrays via `mode`/`kind` discriminators** rather than adding 12 top-level arrays: `drums[]` hosts `rhythm_bpm`, `conveyor_brake`, `shadow_switch`; `elevators[]` hosts `moment_balance`; `hazards[]` hosts `spreading_collapse`, `magnetic_sock`, `shared_horde`; `platforms[]` hosts `gravity_tile`; `blocks[]` hosts `giant_small_altar` & `mirror_axis_divider`; `boss` hosts `mirror_boss`. Tuning parameters live in `design.modules[]` referencing `src/core/tuning.js`, leaving the 36 legacy maps untouched. |

### 8.3. Phase II (Meta & Content Expansion) — Mapping GDD Milestones `MS1..MS7` to Architecture Modules

Once **P0–P5 (`MS0`, 17.5 PD)** locks the unified engine, renderer, rollback netcode, and 36 JSON maps, the GDD's meta and content phases (`MS1–MS7`, **78.0 PD / ~18 weeks**) map directly onto `src/*`:

| Milestone | Scope (GDD §2–§11) | Target Architecture Modules Touched | Effort | CI Definition of Done |
|:---:|:---|:---|:---:|:---|
| **MS0** | Engine + Renderer + Netcode v2 + 36 JSON Maps | Full `src/{core,levels,render,audio,ui,net}` & `tools/*` (**P0–P5**) | **17.5 PD** | 36 legacy maps pass `parity.test.cjs` ($<10^{-4}$) & `bot-solver`. |
| **MS1** | **4 Hogwarts Houses System** (`featurePacks.houses`) | `src/core/mechanics/houses.js`, `src/render/gizmo-updaters.js` (Radar/Lighthouse), `tests/house-balance.test.cjs` | **8.0 PD** | Mixed squad ($\ge 2$ houses) beats 3 sample maps with fewer falls than 4-same-house squads; all combinations solvable. |
| **MS2** | **First 3 New Mechanics** (`rhythm_gauntlet`, `conveyor_brake`, `mirror_boss`) | `src/core/tuning.js` (§9.1–9.3), `drums-gates.js`, `combat-boss.js`, `src/audio/themes.js` (beat pre-ticks) | **12.0 PD** | `bot-solver` proves Solo Fail + Combo Pass; `design.modules[].tuningRef` validated against `tuning.js`. |
| **MS3** | **Customization Forge & Progression** (`featurePacks.forge`, `cosmetics`) | `src/core/mechanics/houses.js` (`feather/anvil/gale` builds), `scoring.js` (Sock Points), `elf-rig-3d.js`, `modals.js` | **8.0 PD** | Trade-off test passes (`anvil` wins torque, `feather` wins high-jump); cosmetics add 0ms physics cost. |
| **MS4** | **Upgraded Solo Squad AI** (12-Capability Behavior Tree) | `src/core/ai/squad-bot.js` (12 capabilities GDD §6.2), `src/ui/input-manager.js` (`Q` whistle modes) | **10.0 PD** | `1 + 3 AI` clears Act I with active player, but **fails** when player stands idle (`no-carry` invariant). |
| **MS5** | **Retention & Social** (Daily Seed, Ghost Replay, Trophies, Emotes) | `src/core/rng.js` (`DailySeedGenerator`), `src/net/ring-buffer.js` ($<50\text{KB}$ input tape), `elf-rig-3d.js` (Ghost + 5 Emotes) | **12.0 PD** | Daily seed passes `bot-solver` in $<200\text{ms}$; Ghost Replay reproduces final tick state 100%. |
| **MS6** | **Accessibility & 3 Tiers** (`Easy / Standard / Hardcore`) | `src/core/constants.js`, `hardcore.js`, `src/ui/hud.js` (1.5s sync bar, hitbox radar toggle), `src/audio/synths.js` | **6.0 PD** | Hardcore preserves 100% `AGENTS.md` rules; Easy tier disables Standing Death and doubles crumble timers. |
| **MS7** | **Remaining 9 New Mechanics & Acts II–IV** (44 Campaign Maps) | `src/core/mechanics/{optics-lantern,gadgets,environment,hazards}.js`, `src/levels/act1..act4/*.json` | **22.0 PD** | All 44/44 campaign maps pass all 4 CI suites (`regression`, `solvability`, `house-balance`, `new-mechanics`). |
