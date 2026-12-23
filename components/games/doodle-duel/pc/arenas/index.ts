// Arena builders by ArenaId. Every arena uses the academy courtyard for now;
// its time of day, sky, fog, light and rune colour come from
// lib/games/doodle-duel/arena-look.ts (built from arenas.ts).
//
// To give an arena its own set: write `pc/arenas/<id>.ts` exporting a function
// with the ArenaBuilder signature (build props under ctx.world, return
// update / setLanternGlow / destroy), then point its entry below at it.

import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import type { PcContext } from '../types'
import { Courtyard, CourtyardOpts, buildCourtyard } from './courtyard'

export type ArenaBuilder = (ctx: PcContext, opts: CourtyardOpts) => Courtyard

export const ARENA_BUILDERS: Record<ArenaId, ArenaBuilder> = {
  rooftop: buildCourtyard,
  'night-market': buildCourtyard,
  beach: buildCourtyard,
  'pine-hill': buildCourtyard,
  noel: buildCourtyard,
  school: buildCourtyard,
  tet: buildCourtyard,
  'trung-thu': buildCourtyard,
}
