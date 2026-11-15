# Technical Preferences

<!-- project.yaml at the repo root is the machine-readable source of truth for
     engine, specialists, naming, performance, platform, and testing.framework.
     This file is the human-readable LEGACY FALLBACK: agents and skills resolve
     each key from project.yaml first and fall back here only when the
     project.yaml key is absent. /setup-engine dual-writes both.
     Forbidden patterns and allowed libraries are NOT migrated — they live only
     in this file. Populated by /setup-engine; updated as decisions are made. -->

## Engine & Language

- **Engine**: Web (no bundler — plain JS/HTML files; three.js `^0.187.0` from `package.json`, served by `server.cjs` from `node_modules`)
- **Language**: JavaScript
- **Rendering**: three.js (WebGL), with a 2D fallback path
- **Physics**: none (game-logic collision, no physics engine)

> **Existing web project (W1)**: this project has its own `package.json`,
> bundler-absent file layout and `node --test` runner. Nothing is converted;
> these values record it as it is.

## Input & Platform

- **Target Platforms**: PC browser and mobile browser (web)
- **Input Methods**: Keyboard/Mouse (PC), Touch (mobile)
- **Primary Input**: Keyboard/Mouse
- **Gamepad Support**: None
- **Touch Support**: Full (mobile controls are a designed-in path, not retrofitted)
- **Platform Notes**: The 3D game must run through `server.cjs` (`npm start`, :3017) — `dist/index.html` loads three.js from `/vendor/three` (absolute path) and `supabase.js`, so it cannot be opened straight from disk. The `node --test` runner reads results by exit code only.

## Naming Conventions

(recorded from this project's own files — it does not use the W3 TypeScript defaults)

- **Classes**: PascalCase
- **Variables/functions**: camelCase (`triggerSabotage`, `spawnRingPosition`, `hasLineOfSight`)
- **Signals/Events (callbacks)**: `on<Event>` (camelCase `on` prefix)
- **Files**: kebab-case (`.cjs` at the root: `hogwarts-engine.cjs`, `server.cjs`; test files `kebab-case.test.cjs`)
- **Scenes/Prefabs**: not applicable (flat JS files, no scene graph)
- **Constants**: `SCREAMING_SNAKE_CASE` for module-level tuning values

## Performance Budgets

- **Target Framerate**: [TO BE CONFIGURED]
- **Frame Budget**: [TO BE CONFIGURED]
- **Draw Calls**: [TO BE CONFIGURED]
- **Memory Ceiling**: [TO BE CONFIGURED]

## Testing

- **Framework**: [TO BE CONFIGURED]
- **Minimum Coverage**: [TO BE CONFIGURED]
- **Required Tests**: Balance formulas, gameplay systems, networking (if applicable)

## Forbidden Patterns

<!-- Add patterns that should never appear in this project's codebase -->
- [None configured yet — add as architectural decisions are made]

## Allowed Libraries / Addons

<!-- Add approved third-party dependencies here -->
- [None configured yet — add as dependencies are approved]

## Architecture Decisions Log

<!-- Quick reference linking to full ADRs in docs/architecture/ -->
- [No ADRs yet — use /architecture-decision to create one]

## Engine Specialists

<!-- Written by /setup-engine when engine is configured. -->
<!-- Read by /code-review, /architecture-decision, /architecture-review, and team skills -->
<!-- to know which specialist to spawn for engine-specific validation. -->

- **Primary**: lead-programmer (Web has no engine-specialist agent)
- **Language/Code Specialist**: lead-programmer
- **Shader Specialist**: lead-programmer
- **UI Specialist**: lead-programmer
- **Additional Specialists**: none
- **Routing Notes**: engine work and API checks go to lead-programmer against `docs/engine-reference/web/` (three.js `^0.187.0`, checked against the project's own versions).

### File Extension Routing

<!-- Skills use this table to select the right specialist per file type. -->
<!-- If a row says [TO BE CONFIGURED], fall back to Primary for that file type. -->

| File Extension / Type | Specialist to Spawn |
|-----------------------|---------------------|
| Game code (`*.cjs`, `*.js`) | lead-programmer |
| Shader / material files | lead-programmer |
| UI / screen files | lead-programmer |
| Scene / prefab / level files | lead-programmer |
| Native extension / plugin files | lead-programmer |
| General architecture review | lead-programmer |
