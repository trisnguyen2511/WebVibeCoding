// Real Action, Đập Niêu — what hangs on the rope and when, worked out by TV and phones from the same seed.
import { dice } from './birds'
import type { Size } from './games'

export const POT_ROUNDS = 5
/** Ms after the start of the round. */
export interface Cue { bees: number[]; pot: number }

export const BEE_MS = 850
/** So long the pot hangs there. */
export const POT_MS = 1800
/** Nobody reacts faster: whoever does has guessed. */
export const HUMAN_MS = 100
/** What a round costs. Guessing has to be dearer than sleeping. */
export const ASLEEP_MS = 2000
export const EARLY_MS = 2600

const LEVELS: readonly { wait: [number, number]; bees: number }[] = [
  { wait: [1500, 4000], bees: 0 },
  { wait: [1100, 3600], bees: 1 },
  { wait: [700, 3200], bees: 3 },
]

export function cueOf(seed: number, size: Size, round: number): Cue {
  const rnd = dice(seed * 577 + round * 6151 + size * 41 + 3)
  const { wait, bees: most } = LEVELS[size]
  const pause = () => Math.round(wait[0] + rnd() * (wait[1] - wait[0]))
  const bees: number[] = []
  let at = pause()
  for (let n = Math.floor(rnd() * (most + 1)); n > 0; n--) { bees.push(at); at += BEE_MS + pause() }
  return { bees, pot: at }
}

export type Hanging = { kind: 'bee' | 'pot'; at: number } | null
export function hanging(cue: Cue, ms: number): Hanging {
  if (ms >= cue.pot) return { kind: 'pot', at: cue.pot }
  const at = cue.bees.find((b) => ms >= b && ms < b + BEE_MS)
  return at === undefined ? null : { kind: 'bee', at }
}

export type Blow = 'hit' | 'early' | 'bee' | 'asleep'
/** What came of a blow at `ms`, and how many ms the round counts. */
export function judge(ms: number | null, cue: Cue): { blow: Blow; time: number } {
  if (ms === null || ms > cue.pot + POT_MS) return { blow: 'asleep', time: ASLEEP_MS }
  if (ms >= cue.pot + HUMAN_MS) return { blow: 'hit', time: ms - cue.pot }
  return { blow: hanging(cue, ms)?.kind === 'bee' ? 'bee' : 'early', time: EARLY_MS }
}
