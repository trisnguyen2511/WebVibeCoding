// What YOU hear when something hits you — different for every kind of weapon.
// Each hit = the weapon's own impact (close, loud) + how your body reacts to that
// kind of hit (burnt, soaked, frozen, smacked, cut, zapped, stunk, blown up…),
// scaled by how hard it hit. Pure data; sfx.ts plays it.

import { Note, Sound, weaponFx } from './weapon-fx'
import { WEAPON_BY_ID } from './weapons'

export type HurtKind = 'burn' | 'splash' | 'freeze' | 'blunt' | 'sharp' | 'shock' | 'stink' | 'boom' | 'peck' | 'magic' | 'soft'

/** Light / normal / heavy hit. */
export type HurtTier = 0 | 1 | 2

const n = (wave: Note['wave'], f: number, dur: number, vol: number, extra: Partial<Note> = {}): Note => ({ wave, f, dur, vol, ...extra })
const at = (s: Sound, t: number): Sound => s.map((x) => ({ ...x, at: (x.at ?? 0) + t }))

/** A short voiced grunt ("ối!", "á!") — a buzzy source through a vowel-ish band. p = pitch. */
const grunt = (p: number, vowel = 750, dur = 0.2, vol = 0.22): Sound => [
  n('sawtooth', 170 * p, dur, vol, { to: 115 * p, filter: 'bandpass', q: 3 }),
  n('sawtooth', 170 * p, dur, vol * 0.5, { to: 115 * p, filter: 'lowpass' }),
  n('noise', vowel, dur * 0.6, vol * 0.25, { q: 5 }),
]
// `vowel` is only used as a formant hint through the noise band; keep in range.

const REACTION: Record<HurtKind, (p: number) => Sound> = {
  // Lửa: phừng + xèo xèo trên da + "á!"
  burn: (p) => [n('noise', 900, 0.3, 0.3, { to: 250, filter: 'lowpass' }), n('noise', 5200, 0.5, 0.12, { filter: 'highpass', at: 0.05 }), ...at(grunt(p * 1.15, 900, 0.22), 0.04)],
  // Nước: ụp nước sát tai + hít hà
  splash: (p) => [n('noise', 1800, 0.35, 0.34, { to: 400, q: 0.8 }), n('noise', 1200, 0.3, 0.12, { to: 3400, q: 2, at: 0.25 }), ...at(grunt(p * 1.25, 1100, 0.14, 0.14), 0.3)],
  // Băng: rắc + run cầm cập
  freeze: (p) => [
    n('noise', 6500, 0.12, 0.26, { filter: 'highpass' }),
    ...[0, 0.07, 0.14, 0.21, 0.28].map((t) => n('triangle', 2200 * p, 0.05, 0.06, { at: 0.08 + t })),
    ...at(grunt(p * 1.2, 600, 0.16, 0.14), 0.05),
  ],
  // Đập: bụp trầm + "hự"
  blunt: (p) => [n('sine', 140 * p, 0.25, 0.5, { to: 42 }), n('noise', 500, 0.08, 0.3, { filter: 'lowpass' }), ...at(grunt(p * 0.95, 650, 0.2), 0.02)],
  // Sắc: xoẹt + nhói
  sharp: (p) => [n('noise', 2500, 0.1, 0.3, { to: 6500, q: 2 }), n('triangle', 3200, 0.12, 0.08, { to: 2600, at: 0.02 }), ...at(grunt(p * 1.3, 1200, 0.14, 0.18), 0.05)],
  // Điện: rè rè + giật
  shock: (p) => [
    n('sawtooth', 60, 0.35, 0.18),
    n('square', 1500, 0.2, 0.1, { to: 300 }),
    ...[0, 0.05, 0.1, 0.15].map((t) => n('noise', 4200, 0.03, 0.16, { q: 4, at: t })),
    ...at(grunt(p * 1.4, 1000, 0.12, 0.16), 0.08),
  ],
  // Mùi: phẹt + oẹ
  stink: (p) => [
    n('sine', 220, 0.16, 0.28, { to: 80 }),
    n('noise', 600, 0.2, 0.2, { to: 200, filter: 'lowpass' }),
    n('sawtooth', 130 * p, 0.35, 0.16, { to: 90 * p, filter: 'bandpass', q: 4, at: 0.15 }),
    n('sawtooth', 120 * p, 0.25, 0.12, { to: 70 * p, filter: 'bandpass', q: 4, at: 0.5 }),
  ],
  // Nổ: ầm sát tai + ù tai
  boom: (p) => [n('noise', 300, 0.6, 0.5, { to: 60, filter: 'lowpass' }), n('sine', 70, 0.5, 0.45, { to: 28 }), n('sine', 3600, 0.9, 0.025, { at: 0.2 }), ...at(grunt(p * 0.9, 650, 0.22), 0.1)],
  // Mổ / chích: lụp cụp liên tiếp + "ui"
  peck: (p) => [...[0, 0.07, 0.14].map((t) => n('triangle', 900, 0.04, 0.22, { to: 500, at: t })), ...at(grunt(p * 1.35, 1100, 0.12, 0.14), 0.18)],
  // Phép / đèn / tiền: leng keng chói + "ối"
  magic: (p) => [n('triangle', 2300, 0.25, 0.1, { to: 1700 }), n('noise', 3000, 0.1, 0.2, { q: 2 }), ...at(grunt(p * 1.1, 850, 0.16, 0.16), 0.04)],
  // Mềm (giấy, diều, nón): bẹp + "ớ"
  soft: (p) => [n('noise', 1500, 0.1, 0.24, { q: 1 }), n('sine', 260, 0.12, 0.22, { to: 110 }), ...at(grunt(p * 1.2, 700, 0.14, 0.14), 0.03)],
}

/** Which body reaction each weapon causes. Anything unlisted is blunt. */
export const HURT_KIND: Record<string, HurtKind> = {
  fireball: 'burn', 'fire-arrow': 'burn', 'lau-thai': 'burn', 'paper-dragon': 'burn',
  'water-gun': 'splash', 'water-balloon': 'splash', 'steam-bomb': 'splash',
  snowball: 'freeze', 'ice-arrow': 'freeze', 'ice-gun': 'freeze', 'ice-wall': 'freeze', 'ong-gia-tuyet': 'freeze',
  'thunder-hammer': 'shock', 'storm-hammer': 'shock', 'laser-glasses': 'shock',
  claws: 'sharp', dart: 'sharp', 'keo-gay': 'sharp', bow: 'sharp', durian: 'sharp',
  'mam-tom': 'stink',
  fireworks: 'boom', firecracker: 'boom', 'ruoc-den': 'boom',
  chicken: 'peck', hornets: 'peck',
  'den-ong-sao': 'magic', 'lucky-cat': 'magic', 'cat-fortune': 'magic', 'li-xi': 'magic', 'tho-ngoc': 'magic',
  kite: 'soft', 'non-la': 'soft', 'flip-flop': 'blunt', coconut: 'blunt', slingshot: 'blunt', 'ong-gia-noel': 'blunt',
}

export function hurtKind(weaponId: string): HurtKind {
  return HURT_KIND[weaponId] ?? 'blunt'
}

export function hurtTier(damage: number): HurtTier {
  return damage >= 15 ? 2 : damage >= 7 ? 1 : 0
}

const cache = new Map<string, Sound>()

/**
 * The sound of being hit by `weaponId` for `damage`: its own impact (loud, up close)
 * plus your reaction. Heavier hits are louder and the grunt is lower; cached per
 * weapon × tier so the same object is reused (lets the player de-duplicate volleys).
 */
export function hurtSound(weaponId: string, damage: number): Sound {
  const tier = hurtTier(damage)
  const key = `${weaponId}|${tier}`
  const hit = cache.get(key)
  if (hit) return hit
  const vol = [0.7, 0.85, 1][tier]
  const pitch = [1.12, 1, 0.88][tier]
  const impact = weaponFx(weaponId).impact.map((x) => ({ ...x, vol: Math.min(0.6, x.vol * (0.8 + tier * 0.15)) }))
  const reaction = REACTION[hurtKind(weaponId)](pitch).map((x) => ({ ...x, vol: Math.min(0.6, x.vol * vol) }))
  const s = [...impact, ...reaction]
  cache.set(key, s)
  return s
}

export const HURT_WEAPON_IDS = Object.keys(WEAPON_BY_ID)
