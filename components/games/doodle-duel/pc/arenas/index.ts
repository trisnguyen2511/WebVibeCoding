// Arena builders by ArenaId: every arena has its own set, built from the shared
// kit (./kit.ts) — one merged mesh per material, ~10–14 draw calls. Sky, HDRI,
// sun / moon, haze and ambient motes come from lib/games/doodle-duel/arena-look.ts
// (ARENA_ENV). The academy courtyard (./courtyard.ts, the approved demo look) is
// the fallback when a set fails and is shown in any arena with `?set=courtyard`.
//
// To add an arena: write `pc/arenas/<id>.ts` exporting an ArenaBuilder (props
// under a Kit, return root / lanterns / setLanternGlow / update / destroy),
// list its extra PBR maps in ./arena-tex.ts and point its entry below at it.

import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import type { PcContext } from '../types'
import type { ArenaBuildOpts, ArenaSet } from './kit'
import { buildBeach } from './beach'
import { buildNightMarket } from './night-market'
import { buildNoel } from './noel'
import { buildPineHill } from './pine-hill'
import { buildRooftop } from './rooftop'
import { buildSchool } from './school'
import { buildTet } from './tet'
import { buildTrungThu } from './trung-thu'

export type ArenaBuilder = (ctx: PcContext, opts: ArenaBuildOpts) => ArenaSet

export const ARENA_BUILDERS: Record<ArenaId, ArenaBuilder> = {
  rooftop: buildRooftop,
  'night-market': buildNightMarket,
  beach: buildBeach,
  'pine-hill': buildPineHill,
  noel: buildNoel,
  school: buildSchool,
  tet: buildTet,
  'trung-thu': buildTrungThu,
}
