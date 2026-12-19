// The spell/weapon catalogue. You DRAW a weapon's glyph to make it appear in
// your hand, then you USE it with your hand — every weapon has its own way to
// be used (`use`): thrown, held up as a shield, a bow you pull, a gun you pinch,
// a hammer you slam down, claws you swipe, a laser you point, food you bring to
// your mouth, a creature you release.
//
// Superhero-style items are generic parodies, not real characters or brands.

import type { GlyphId } from './glyphs'

export type WeaponCategory = 'attack' | 'defense' | 'support' | 'summon'

export type UseMode =
  | 'throw' // grab, flick towards the opponent, open your hand
  | 'shield' // hold it where the attack is coming from
  | 'bow' // pinch where you aim, pull down, release
  | 'gun' // point at the opponent, pinch to fire each shot
  | 'slam' // grab, raise, slam down → ground shockwave
  | 'slash' // grab, swipe sideways fast → flying claw waves
  | 'beam' // pinch/grab to fire, move your hand to aim the beam
  | 'eat' // bring it to your mouth (bottom of the screen) and hold
  | 'summon' // grab and release → a creature flies over and fights

export type StatusId = 'stun' | 'stink' | 'haste'

export interface StatusOnHit {
  id: StatusId
  durationMs: number
}

export interface ProjectileSpec {
  damage: number
  /** Launch speed in m/s (thrown speed is scaled by how hard you flick). */
  speed: number
  /** Multiplier on gravity (0 = flies straight). */
  gravity: number
  /** Collision radius in metres. */
  radius: number
  /** Steering acceleration towards the target, m/s² (0 = none). */
  homing?: number
  onHit?: StatusOnHit
  /** Chicken: rolls a random outcome on impact. */
  chaos?: boolean
}

export interface ShieldSpec {
  durationMs: number
  /** Disc radius in metres. */
  radius: number
  charges: number
  /** Swing it at impact time to send the attack back. */
  reflect?: boolean
}

export interface Weapon {
  id: string
  name: string
  emoji: string
  glyph: GlyphId
  category: WeaponCategory
  use: UseMode
  /** One-line "how to use" shown on the card / while holding. */
  howTo: string
  /** Relative chance of being dealt. */
  weight: number
  projectile?: ProjectileSpec
  shield?: ShieldSpec
  /** gun: shots; beam: ms of beam time. */
  ammo?: number
  heal?: number
  status?: StatusOnHit
  /** Ground shockwave (hammer). */
  ground?: { damage: number; speed: number; laneWidth: number; onHit?: StatusOnHit }
  /** Beam damage per second. */
  beamDps?: number
  /** Summoned creature. */
  creature?: { hp: number; lifeMs: number; fireEveryMs: number; fire: ProjectileSpec }
}

export const WEAPONS: Weapon[] = [
  // ── Attack ────────────────────────────────────────────────
  {
    id: 'fireball', name: 'Quả Cầu Lửa', emoji: '🔥', glyph: 'circle', category: 'attack', use: 'throw', weight: 10,
    howTo: 'Nắm tay, vung về phía đối thủ rồi xòe tay',
    projectile: { damage: 15, speed: 15, gravity: 0.15, radius: 0.2 },
  },
  {
    id: 'dart', name: 'Phi Tiêu', emoji: '🎯', glyph: 'line-h', category: 'attack', use: 'throw', weight: 8,
    howTo: 'Ném nhanh — bay thẳng, khó đỡ',
    projectile: { damage: 9, speed: 26, gravity: 0, radius: 0.1 },
  },
  {
    id: 'bow', name: 'Cung Tên', emoji: '🏹', glyph: 'arc', category: 'attack', use: 'bow', weight: 8,
    howTo: 'Chụm ngón ở chỗ muốn bắn, kéo xuống, thả ra',
    projectile: { damage: 20, speed: 30, gravity: 0.25, radius: 0.1 },
  },
  {
    id: 'water-gun', name: 'Súng Nước', emoji: '🔫', glyph: 'zigzag', category: 'attack', use: 'gun', weight: 8, ammo: 6,
    howTo: 'Chĩa vào đối thủ, chụm ngón (hoặc chạm) để bắn',
    projectile: { damage: 4, speed: 24, gravity: 0.1, radius: 0.09 },
  },
  {
    id: 'thunder-hammer', name: 'Búa Thần Sấm', emoji: '🔨', glyph: 'bolt', category: 'attack', use: 'slam', weight: 6,
    howTo: 'Nắm tay, giơ lên rồi đập mạnh xuống — sóng chạy dưới đất',
    ground: { damage: 16, speed: 8, laneWidth: 1.1, onHit: { id: 'stun', durationMs: 1200 } },
  },
  {
    id: 'claws', name: 'Vuốt Người Sói', emoji: '🐺', glyph: 'w', category: 'attack', use: 'slash', weight: 6,
    howTo: 'Nắm tay, cào ngang thật nhanh',
    projectile: { damage: 7, speed: 20, gravity: 0, radius: 0.18 },
  },
  {
    id: 'flip-flop', name: 'Dép Tổ Ong', emoji: '🩴', glyph: 's', category: 'attack', use: 'throw', weight: 7,
    howTo: 'Ném đại — dép mẹ tự tìm đường tới đích',
    projectile: { damage: 12, speed: 13, gravity: 0.2, radius: 0.18, homing: 14 },
  },
  {
    id: 'durian', name: 'Sầu Riêng', emoji: '🍈', glyph: 'star', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Nặng — ném bổng lên. Trúng là đối thủ bốc mùi',
    projectile: { damage: 22, speed: 12, gravity: 0.6, radius: 0.24, onHit: { id: 'stink', durationMs: 5000 } },
  },
  {
    id: 'laser-glasses', name: 'Kính Laser', emoji: '🕶️', glyph: 'infinity', category: 'attack', use: 'beam', weight: 5,
    ammo: 2400, beamDps: 9,
    howTo: 'Chụm ngón (hoặc giữ chạm) để bắn tia, rê tay lên đối thủ',
  },
  {
    id: 'chicken', name: 'Con Gà Hên Xui', emoji: '🐔', glyph: 'star', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Ném gà — trúng thì… hên xui',
    projectile: { damage: 14, speed: 12, gravity: 0.35, radius: 0.22, chaos: true },
  },

  // ── Defense ───────────────────────────────────────────────
  {
    id: 'star-shield', name: 'Khiên Sao', emoji: '🛡️', glyph: 'triangle', category: 'defense', use: 'shield', weight: 9,
    howTo: 'Đưa khiên ra đúng chỗ đòn đang bay tới. Hạ thấp để đỡ sóng đất',
    shield: { durationMs: 7000, radius: 0.17, charges: 3 },
  },
  {
    id: 'frying-pan', name: 'Chảo Gang', emoji: '🍳', glyph: 'v', category: 'defense', use: 'shield', weight: 7,
    howTo: 'Vung chảo đúng lúc đòn tới để đánh bật lại!',
    shield: { durationMs: 6000, radius: 0.13, charges: 2, reflect: true },
  },
  {
    id: 'umbrella', name: 'Ô Dù', emoji: '☂️', glyph: 'caret', category: 'defense', use: 'shield', weight: 7,
    howTo: 'Ô to — che được nhiều, nhưng chỉ 2 lần',
    shield: { durationMs: 6000, radius: 0.24, charges: 2 },
  },

  // ── Support ───────────────────────────────────────────────
  {
    id: 'banh-mi', name: 'Bánh Mì', emoji: '🥖', glyph: 'line-v', category: 'support', use: 'eat', weight: 6,
    howTo: 'Nắm (hoặc giữ ngón) đưa xuống miệng — mép dưới màn hình — và giữ',
    heal: 20,
  },
  {
    id: 'milk-tea', name: 'Trà Sữa Full Topping', emoji: '🧋', glyph: 'heart', category: 'support', use: 'eat', weight: 5,
    howTo: 'Nắm đưa xuống miệng để hút — hồi máu + rút bài nhanh',
    heal: 10, status: { id: 'haste', durationMs: 8000 },
  },

  // ── Summon ────────────────────────────────────────────────
  {
    id: 'paper-dragon', name: 'Rồng Giấy', emoji: '🐉', glyph: 'spiral', category: 'summon', use: 'summon', weight: 5,
    howTo: 'Nắm rồi thả — rồng bay sang phun lửa. Ném trúng rồng địch để hạ nó',
    creature: { hp: 14, lifeMs: 9000, fireEveryMs: 1400, fire: { damage: 5, speed: 9, gravity: 0, radius: 0.15 } },
  },
]

export const WEAPON_BY_ID: Record<string, Weapon> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]))

export function getWeapon(id: string): Weapon {
  const w = WEAPON_BY_ID[id]
  if (!w) throw new Error(`Unknown weapon: ${id}`)
  return w
}

export interface ChickenOutcome {
  id: 'peck' | 'egg' | 'betrayal' | 'giant'
  label: string
  weight: number
}

/** What the chicken does when it lands — rolled on impact. */
export const CHICKEN_OUTCOMES: ChickenOutcome[] = [
  { id: 'peck', label: 'Gà mổ tới tấp!', weight: 40 },
  { id: 'egg', label: 'Gà đẻ trứng — người ném được hồi máu 🥚', weight: 25 },
  { id: 'betrayal', label: 'Gà quay về mổ chủ 🤡', weight: 20 },
  { id: 'giant', label: 'GÀ KHỔNG LỒ!!!', weight: 15 },
]

export const CATEGORY_LABEL: Record<WeaponCategory, string> = {
  attack: 'Tấn công',
  defense: 'Phòng thủ',
  support: 'Hồi phục',
  summon: 'Triệu hồi',
}

export const USE_LABEL: Record<UseMode, string> = {
  throw: 'Ném',
  shield: 'Đỡ',
  bow: 'Kéo cung',
  gun: 'Bắn',
  slam: 'Đập',
  slash: 'Cào',
  beam: 'Chiếu tia',
  eat: 'Ăn',
  summon: 'Thả',
}
