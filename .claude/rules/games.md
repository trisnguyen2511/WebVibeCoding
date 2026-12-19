---
paths:
  - "app/tools/games/**"
  - "lib/games/**"
  - "components/games/**"
  - "__tests__/lib/*doodle*"
  - "docs/games/**"
---

# Games feature rules

Applies only to self-coded games (the "Games" tool). Everything in the root
`CLAUDE.md` still applies (ToolShell, no `any`, 390px mobile-first, fixed UI
palette, staging-first deploy). Adapted from the MIT-licensed
Claude-Code-Game-Studios rule set, trimmed to this repo.

## Structure
- One game = `app/tools/games/<slug>/page.tsx` + `lib/games/<slug>/` (logic)
  + `components/games/<slug>/` (presentation) + one entry in `lib/games-registry.ts`.
- Games never import from another game's folder. Shared helpers go in `lib/games/*.ts`.
- Each game has a one-page brief in `docs/games/<slug>.md` (use the `game-brief` skill).

## Gameplay code (`lib/games/<slug>/`)
- Separate logic from presentation: the engine is plain TypeScript with no React,
  DOM or canvas imports, driven by `step(state, dtMs)` and explicit actions.
- Game state is plain serialisable data (no class instances, no functions) so it
  can later be synced over WebRTC; randomness comes from a seeded RNG stored in state.
- Tunable numbers (HP, damage, timings, spawn rates) live in data/config modules
  (catalogue arrays, `config.ts`), not scattered as literals in logic.
- Everything time-based uses elapsed ms (delta time), never frame counts.
- The engine emits events (`GameEvent[]`); UI/sound/vibration react to events
  and never mutate game state directly.
- Every rule of the game has a unit test in `__tests__/lib/`. A bug fix adds a test.

## AI opponents
- Bots play by the same rules and through the same actions as humans.
- Bots telegraph what they are about to do so a human can read and react.
- Difficulty is data (think time, mistake rate, reaction chance), not branches.

## Presentation (`components/games/<slug>/`)
- Render the hot loop (60fps) with canvas + refs; push React state at ~10Hz for HUD.
- UI chrome uses the fixed palette tokens; in-game FX may use other colours.
- Every effect that hides information (fog, popups, shake) must have a counterplay
  and must not break input. Respect `prefers-reduced-motion` for screen shake.
- Camera / sensors / heavy ML models: lazy-load on the client only, always have a
  touch fallback, and explain permission failures in Vietnamese UI text.

## Before merging to staging
- `npm test` for the game's tests and `npm run build` must pass.
- Run the `game-balance-check` skill after adding or retuning content.
