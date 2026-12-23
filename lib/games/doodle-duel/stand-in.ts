// Stand-in model families for the PlayCanvas renderer: until each weapon gets
// its own ported model, it is drawn as one of a few readable shapes picked by
// how it is used. Pure data — components/games/doodle-duel/pc/weapons builds
// the meshes (a weapon with its own model in pc/weapons/models skips this).

import { Weapon } from './weapons'

export type StandInKind =
  | 'ball' // thrown round things (fireball, balloon, snowball, durian, coconut …)
  | 'disc' // thrown flat things that spin (flip-flop, conical hat)
  | 'dart' // darts, arrows, firecrackers
  | 'bow' // bows and slingshots (held)
  | 'gun' // guns and the web shooter (held)
  | 'hammer' // slams
  | 'claw' // slashes
  | 'glasses' // beams
  | 'shield' // round shields, pans, mirrors, walls, portals
  | 'umbrella' // umbrella and palm fan
  | 'food' // things you eat
  | 'creature' // summons
  | 'gauntlet' // worn gloves (blast / snap / fist)

const DISC = new Set(['flip-flop', 'non-la', 'boomerang-shield'])
const DART = new Set(['dart', 'firecracker', 'fire-arrow', 'ice-arrow'])
const UMBRELLA = new Set(['umbrella', 'palm-fan'])

export function standInKind(w: Pick<Weapon, 'id' | 'use' | 'category'>): StandInKind {
  if (DISC.has(w.id) && w.use !== 'shield') return 'disc'
  if (DART.has(w.id)) return 'dart'
  switch (w.use) {
    case 'throw':
      return 'ball'
    case 'bow':
      return 'bow'
    case 'gun':
      return 'gun'
    case 'slam':
      return w.id === 'rage-fist' ? 'gauntlet' : 'hammer'
    case 'slash':
      return 'claw'
    case 'beam':
      return 'glasses'
    case 'shield':
      return UMBRELLA.has(w.id) ? 'umbrella' : 'shield'
    case 'eat':
      return 'food'
    case 'summon':
      return 'creature'
    case 'blast':
    case 'snap':
      return 'gauntlet'
  }
}

/** What a projectile of this weapon looks like in flight. */
export type FlightKind = 'ball' | 'disc' | 'arrow' | 'pellet' | 'wave' | 'crescent' | 'shield' | 'spark'

export function flightKind(w: Pick<Weapon, 'id' | 'use'>, ground: boolean, spark: boolean): FlightKind {
  if (spark) return 'spark'
  if (ground) return 'wave'
  if (DISC.has(w.id)) return w.use === 'shield' ? 'shield' : 'disc'
  if (DART.has(w.id)) return 'arrow'
  switch (w.use) {
    case 'bow':
      return 'arrow'
    case 'gun':
    case 'blast':
      return 'pellet'
    case 'slash':
      return 'crescent'
    default:
      return 'ball'
  }
}
