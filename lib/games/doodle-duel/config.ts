// Tunable numbers for Doodle Duel — tweak balance here, not in the engine.

export const DUEL_CONFIG = {
  handSize: 4,
  startHp: 100,
  countdownMs: 3000,
  /** How long a used card slot "spins" before a new card lands in it. */
  spinMs: 900,
  hasteSpinMultiplier: 0.5,
  webSpinMultiplier: 2.2,
  /** Drawing quality → power: min + range × quality. */
  qualityPowerMin: 0.6,
  qualityPowerRange: 0.6,
  /** Shield duration scales with drawing quality: base × (min + range × quality). */
  shieldDurationMin: 0.8,
  shieldDurationRange: 0.4,
  /** Even a badly-aimed shot keeps at least this share of its damage. */
  minAimDamage: 0.5,
  /** A reflected attack flies back this much faster (× original travel time). */
  reflectTravelFactor: 0.7,
  reflectMinTravelMs: 300,
  firstHazardMs: 12000,
  quakeShuffleMs: 2200,
  chicken: {
    peck: { damage: 15, travelMs: 750 },
    giant: { damage: 30, travelMs: 1400 },
    eggHeal: 12,
    betrayalDamage: 8,
  },
} as const
