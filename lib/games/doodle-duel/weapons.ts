// The weapon catalogue. Every weapon is summoned by drawing its glyph.
// Superhero-style items are deliberately generic parodies ("Búa Thần Sấm",
// "Tơ Nhện Hàng Xóm") — no real character or brand names.

import type { GlyphId } from './glyphs'

export type WeaponCategory = 'attack' | 'defense' | 'support' | 'chaos'

/** How an attack travels — shields block some kinds and not others. */
export type AttackKind = 'projectile' | 'melee' | 'magic'

export type StatusId = 'stun' | 'stink' | 'haste' | 'web'

export interface StatusOnHit {
  id: StatusId
  durationMs: number
}

export interface AttackSpec {
  damage: number
  travelMs: number
  kind: AttackKind
  /** Ignores dodge-type defenses (the flip-flop always finds you). */
  homing?: boolean
  onHit?: StatusOnHit
}

export interface DefenseSpec {
  durationMs: number
  /** How many hits it absorbs before breaking. */
  charges: number
  blocks: AttackKind[]
  /** Sends a blocked attack back at its owner instead of just stopping it. */
  reflect?: boolean
  /** 0..1 — chance to dodge ANY non-homing attack (instead of blocking). */
  dodgeChance?: number
}

export interface SupportSpec {
  heal?: number
  status?: StatusOnHit
}

export interface Weapon {
  id: string
  name: string
  emoji: string
  glyph: GlyphId
  category: WeaponCategory
  /** One-liner shown on the card. */
  blurb: string
  /** Relative chance of being dealt. */
  weight: number
  attack?: AttackSpec
  defense?: DefenseSpec
  support?: SupportSpec
}

export const WEAPONS: Weapon[] = [
  // ── Attack ────────────────────────────────────────────────
  {
    id: 'dart', name: 'Phi Tiêu', emoji: '🎯', glyph: 'line-h', category: 'attack', weight: 10,
    blurb: 'Nhanh, nhẹ, khó đỡ kịp',
    attack: { damage: 8, travelMs: 650, kind: 'projectile' },
  },
  {
    id: 'bow', name: 'Cung Tên', emoji: '🏹', glyph: 'arc', category: 'attack', weight: 9,
    blurb: 'Bắn xa, sát thương ổn',
    attack: { damage: 13, travelMs: 1000, kind: 'projectile' },
  },
  {
    id: 'water-gun', name: 'Súng Nước', emoji: '🔫', glyph: 'zigzag', category: 'attack', weight: 9,
    blurb: 'Bắn ướt nhẹp đối thủ',
    attack: { damage: 11, travelMs: 800, kind: 'projectile' },
  },
  {
    id: 'thunder-hammer', name: 'Búa Thần Sấm', emoji: '🔨', glyph: 'bolt', category: 'attack', weight: 5,
    blurb: 'Chậm mà đau, choáng 1.5s',
    attack: { damage: 22, travelMs: 1500, kind: 'magic', onHit: { id: 'stun', durationMs: 1500 } },
  },
  {
    id: 'web', name: 'Tơ Nhện Hàng Xóm', emoji: '🕸️', glyph: 'spiral', category: 'attack', weight: 6,
    blurb: 'Dính tơ — rút bài chậm gấp đôi',
    attack: { damage: 6, travelMs: 900, kind: 'projectile', onHit: { id: 'web', durationMs: 4000 } },
  },
  {
    id: 'claws', name: 'Vuốt Người Sói', emoji: '🐺', glyph: 'w', category: 'attack', weight: 6,
    blurb: 'Lao tới cào cực nhanh',
    attack: { damage: 16, travelMs: 550, kind: 'melee' },
  },
  {
    id: 'flip-flop', name: 'Dép Tổ Ong', emoji: '🩴', glyph: 's', category: 'attack', weight: 7,
    blurb: 'Dép mẹ ném — không né được',
    attack: { damage: 12, travelMs: 950, kind: 'projectile', homing: true },
  },
  {
    id: 'durian', name: 'Sầu Riêng', emoji: '🍈', glyph: 'star', category: 'attack', weight: 5,
    blurb: 'Gai + mùi, màn hình đối thủ bốc mùi',
    attack: { damage: 18, travelMs: 1300, kind: 'projectile', onHit: { id: 'stink', durationMs: 5000 } },
  },
  {
    id: 'laser-eyes', name: 'Mắt Laser', emoji: '👀', glyph: 'infinity', category: 'attack', weight: 5,
    blurb: 'Gần như tức thì',
    attack: { damage: 14, travelMs: 350, kind: 'magic' },
  },

  // ── Defense ───────────────────────────────────────────────
  {
    id: 'star-shield', name: 'Khiên Sao', emoji: '🛡️', glyph: 'circle', category: 'defense', weight: 9,
    blurb: 'Đỡ đạn + cận chiến, 2 lần',
    defense: { durationMs: 4000, charges: 2, blocks: ['projectile', 'melee'] },
  },
  {
    id: 'frying-pan', name: 'Chảo Gang', emoji: '🍳', glyph: 'v', category: 'defense', weight: 7,
    blurb: 'Phản đòn đạn + cận chiến!',
    defense: { durationMs: 2500, charges: 1, blocks: ['projectile', 'melee'], reflect: true },
  },
  {
    id: 'umbrella', name: 'Ô Dù', emoji: '☂️', glyph: 'caret', category: 'defense', weight: 7,
    blurb: 'Chặn phép thuật + đạn',
    defense: { durationMs: 3500, charges: 1, blocks: ['magic', 'projectile'] },
  },
  {
    id: 'conical-hat', name: 'Nón Lá Né Đòn', emoji: '👒', glyph: 'triangle', category: 'defense', weight: 6,
    blurb: '60% né mọi thứ trong 4s',
    defense: { durationMs: 4000, charges: 3, blocks: [], dodgeChance: 0.6 },
  },

  // ── Support ───────────────────────────────────────────────
  {
    id: 'banh-mi', name: 'Bánh Mì', emoji: '🥖', glyph: 'line-v', category: 'support', weight: 6,
    blurb: 'Hồi 18 máu',
    support: { heal: 18 },
  },
  {
    id: 'milk-tea', name: 'Trà Sữa Full Topping', emoji: '🧋', glyph: 'heart', category: 'support', weight: 5,
    blurb: 'Hồi 10 máu + rút bài nhanh 6s',
    support: { heal: 10, status: { id: 'haste', durationMs: 6000 } },
  },

  // ── Chaos ─────────────────────────────────────────────────
  {
    id: 'chicken', name: 'Con Gà Hên Xui', emoji: '🐔', glyph: 'bolt', category: 'chaos', weight: 6,
    blurb: 'Mổ đối thủ? Đẻ trứng? Hay mổ bạn?',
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

/** What the chicken decides to do — rolled when it is cast. */
export const CHICKEN_OUTCOMES: ChickenOutcome[] = [
  { id: 'peck', label: 'Gà mổ đối thủ!', weight: 40 },
  { id: 'egg', label: 'Gà đẻ trứng — hồi máu 🥚', weight: 25 },
  { id: 'betrayal', label: 'Gà quay lại mổ BẠN 🤡', weight: 20 },
  { id: 'giant', label: 'GÀ KHỔNG LỒ!!!', weight: 15 },
]

export const CATEGORY_LABEL: Record<WeaponCategory, string> = {
  attack: 'Tấn công',
  defense: 'Phòng thủ',
  support: 'Hồi phục',
  chaos: 'Hên xui',
}
