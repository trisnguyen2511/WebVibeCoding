---
name: game-brief
description: "Write or update the one-page brief for a game in the Games feature (docs/games/<slug>.md): concept, core loop, win/lose, ≤7 MVP features, out of scope, build order. Use when starting a new game in app/tools/games or when its scope changes."
---

# Game brief (Games feature only)

Turn the user's idea into a one-page brief before writing game code.
Adapted from Claude-Code-Game-Studios (MIT), without its framework.

1. Read `docs/games/<slug>.md` if it exists — refine it, never start over.
   Keep the user's own words in "In your words" verbatim; only append.
2. If the idea is vague, offer 2–3 one-line concepts and let the user pick.
3. Fill these sections (bullets, short):
   - **In your words** — the user's description, verbatim.
   - **Pitch** — one exciting line.
   - **Controls** — how you play on a 390px phone (and on desktop).
   - **Core loop** — the 2–4 steps the player repeats.
   - **Goal & fail state**.
   - **MVP features** — at most 7 `[ ]` items. More than 7: propose cuts.
   - **Out of scope / later phases** — cut items and expansion ideas.
   - **Avoid** — anything the user rejected.
   - **Build order** — riskiest, least proven part first.
   - **Open questions** — what the first playable build must answer.
4. Show the brief to the user and get a go-ahead before building.
5. When a feature ships, tick its box in the brief.
