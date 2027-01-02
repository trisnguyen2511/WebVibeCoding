// Real Action, Bơm Bóng — shake the phone to pump, and stop before it bursts. Nobody knows when that is, only that the
// balloon begins to tremble a little before.
import { dice } from './birds'
import type { Size } from './games'

export const PUMP_ROUNDS: readonly [number, number, number] = [3, 4, 5]
export const PUMP_LIMIT_MS = 16000
/** Cm across: before the first pump, and how much each one adds. */
export const AIR_FROM = 12
export const PUFF_CM = 2.6
/** It bursts somewhere between these. */
const BURST: readonly [number, number] = [42, 98]
/** It trembles so many cm before that, more or less: the thinner the rubber, the later one is warned. */
const WARN: readonly [readonly [number, number], readonly [number, number], readonly [number, number]] = [[17, 25], [11, 21], [5, 17]]
/** A burst balloon counts as so many cm too small: more than anybody loses who stops at the first tremble. */
export const BURST_CM = 60
/** No pump for so long: tied up. */
export const TIE_MS = 2200

/** When this round's balloon bursts, and when it begins to tremble. The same for everybody. */
export function rubberOf(seed: number, size: Size, round: number): { burst: number; warn: number } {
  const rnd = dice(seed * 733 + round * 1867 + size * 23 + 3), burst = Math.round(BURST[0] + rnd() * (BURST[1] - BURST[0])), [a, b] = WARN[size]
  return { burst, warn: Math.round(burst - a - rnd() * (b - a)) }
}
/** 0 calm … 1 about to burst. */
export const strain = (cm: number, { burst, warn }: { burst: number; warn: number }) => Math.max(0, Math.min(1, (cm - warn) / Math.max(1, burst - warn)))
export const shortBy = (cm: number, burst: number) => (cm >= burst ? BURST_CM : Math.max(0, Math.round(burst - cm)))

/** One balloon. */
export class Balloon {
  cm = AIR_FROM
  /** Tied up or burst, ms after the start. */
  ms: number | null = null
  private seen = 0
  private pumpedAt: number | null = null
  constructor(private rubber: { burst: number; warn: number }, cm = AIR_FROM, from: number | null = null) { this.cm = Math.max(AIR_FROM, cm); if (this.cm > AIR_FROM) this.pumpedAt = from }
  get burst() { return this.cm >= this.rubber.burst }
  get strain() { return strain(this.cm, this.rubber) }
  /** `pumps` only grows. */
  tick(ms: number, pumps: number) {
    if (this.ms !== null) return
    if (pumps > this.seen) { this.cm = Math.min(this.rubber.burst, this.cm + (pumps - this.seen) * PUFF_CM); this.pumpedAt = ms }
    this.seen = pumps
    if (this.burst || ms >= PUMP_LIMIT_MS || (this.pumpedAt !== null && ms - this.pumpedAt >= TIE_MS)) this.ms = ms
  }
  tie(ms: number) { if (this.cm > AIR_FROM) this.ms ??= ms }
}
