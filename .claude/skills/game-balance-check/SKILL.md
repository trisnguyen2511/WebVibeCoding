---
name: game-balance-check
description: "Check a Games-feature game's tuning data for outliers and degenerate strategies (one item/strategy dominating, unwinnable or trivial bot difficulty, hazards that make play impossible). Use after adding or retuning weapons, enemies, hazards or difficulty in lib/games/<slug>/."
---

# Game balance check (Games feature only)

Adapted from Claude-Code-Game-Studios (MIT), without its framework.

1. **Inputs** — list the data you read (catalogues, `config.ts`, bot difficulty
   tables) and mark each FOUND / ABSENT. Never invent numbers for ABSENT data;
   report that section as "not assessed".
2. **Per-item value** — for each item compute a comparable score
   (e.g. damage ÷ travel time, heal per card, block value × duration ÷ deal weight)
   and flag anything > 1.5× or < 0.5× the median of its category.
3. **Counters** — build the attack-kind × defense matrix; flag any attack with no
   counter and any defense that counters everything.
4. **Degenerate strategies** — can spamming one cheap action win? Can sloppy input
   (scribbles) be as strong as careful input? Is any status permanent-lock?
5. **Simulation** — if the engine is pure, write/run a quick bot-vs-bot or
   bot-vs-idle simulation (jest) for each difficulty: match length, win rate,
   how often each item is used. Report numbers, not impressions.
6. **Report** — table of findings with severity and a concrete proposed tweak.
   Ask before changing data; after changes, re-run the simulation.
