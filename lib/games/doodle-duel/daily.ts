// Thử Thách Hôm Nay — one seeded challenge per calendar day: a bot difficulty
// plus two mutators that bend the rules. Same date → same challenge on every phone.
// Pure data + functions; the lobby keeps the records in localStorage.

import { Difficulty } from './bot'
import { DEFAULT_MODS, FighterMods, MatchRules } from './engine'

export type MutatorId =
  | 'glass-cannon'
  | 'moon'
  | 'fast-hands'
  | 'vampires'
  | 'flip-flop-party'
  | 'chicken-fest'
  | 'iron-wall'
  | 'storm'
  | 'heavy-hits'
  | 'street-food'
  | 'zoo'
  | 'underdog'
  | 'gift-rain'
  | 'ice-age'
  | 'giang-sinh'
  | 'tet'
  | 'trung-thu'
  | 'alchemy'

export interface Mutator {
  id: MutatorId
  name: string
  emoji: string
  desc: string
  rules?: Partial<MatchRules>
  /** Applied to both fighters. */
  bothMods?: Partial<FighterMods>
  playerMods?: Partial<FighterMods>
  /** × player max HP (both fighters if `bothHp`). */
  playerHpMul?: number
  botHpMul?: number
  /** Turns weather/distraction hazards on even if the lobby switch is off. */
  hazards?: boolean
  /** Turns 🎁 gifts on even if the lobby switch is off. */
  gifts?: boolean
  /** Never rolled against these bots (too punishing). */
  notWith?: Difficulty[]
}

export const MUTATORS: Mutator[] = [
  { id: 'glass-cannon', name: 'Mong Manh', emoji: '🥚', desc: 'Cả hai chỉ có 60% máu', playerHpMul: 0.6, botHpMul: 0.6 },
  { id: 'moon', name: 'Trọng Lực Mặt Trăng', emoji: '🌙', desc: 'Đồ ném bay bổng, rơi rất chậm', rules: { gravity: 0.35 } },
  { id: 'fast-hands', name: 'Tay Nhanh Hơn Não', emoji: '⚡', desc: 'Hồi chiêu vẽ và quay thẻ nhanh gấp đôi', bothMods: { cooldown: 0.5, spin: 0.6 } },
  { id: 'vampires', name: 'Đêm Ma Cà Rồng', emoji: '🧛', desc: 'Đánh trúng hút 35% máu · trời toàn cúp điện', bothMods: { lifesteal: 0.35 }, rules: { hazardPool: ['night'] }, hazards: true },
  { id: 'flip-flop-party', name: 'Hội Ném Dép', emoji: '🩴', desc: 'Dép Tổ Ong và Sầu Riêng ra liên tục', rules: { weaponWeights: { 'flip-flop': 5, durian: 3 } } },
  { id: 'chicken-fest', name: 'Lễ Hội Gà', emoji: '🐔', desc: 'Gà Hên Xui xuất hiện khắp nơi', rules: { weaponWeights: { chicken: 7 } } },
  { id: 'iron-wall', name: 'Thành Đồng', emoji: '🧱', desc: 'Khiên chịu thêm 1 đòn, nhưng đòn đánh mạnh hơn 25%', bothMods: { shieldCharges: 1, damage: 1.25 } },
  { id: 'storm', name: 'Bão Về', emoji: '🌪️', desc: 'Mưa và gió tới dồn dập', rules: { hazardPool: ['rain', 'wind'], hazardGap: 0.45 }, hazards: true },
  { id: 'heavy-hits', name: 'Đòn Nặng', emoji: '💥', desc: 'Sát thương ×1.5 nhưng hồi máu chỉ còn một nửa', bothMods: { damage: 1.5, heal: 0.5 } },
  { id: 'street-food', name: 'Phố Ẩm Thực', emoji: '🍜', desc: 'Đồ ăn ra nhiều gấp đôi', rules: { weaponWeights: { 'banh-mi': 2.2, 'milk-tea': 2.2, 'pho-bo': 2.2 } } },
  { id: 'zoo', name: 'Sở Thú Xổng Chuồng', emoji: '🐉', desc: 'Rồng giấy và tổ ong ra gấp 3', rules: { weaponWeights: { 'paper-dragon': 3, hornets: 3 } } },
  { id: 'gift-rain', name: 'Mưa Quà', emoji: '🎁', desc: 'Hộp quà bí ẩn bay ra liên tục — giật quà để có vũ khí Hợp Thể', rules: { giftGap: 0.35 }, gifts: true },
  { id: 'tet', name: 'Tết Đến Rồi', emoji: '🧧', desc: 'Lì Xì, Bánh Chưng và Pháo Hoa Tết ra gấp 3 · lân vào sân múa', rules: { weaponWeights: { 'li-xi': 3, 'banh-chung': 3, fireworks: 2.5 }, hazardPool: ['lion-dance'] }, hazards: true },
  { id: 'trung-thu', name: 'Đêm Trung Thu', emoji: '🥮', desc: 'Đèn Ông Sao và Thỏ Ngọc ra gấp 3 · trăng tròn, đồ bay bổng hơn · thả đèn trời', rules: { weaponWeights: { 'den-ong-sao': 3, 'tho-ngoc': 3 }, gravity: 0.7, hazardPool: ['sky-lanterns'] }, hazards: true },
  { id: 'ice-age', name: 'Kỷ Băng Hà', emoji: '🥶', desc: 'Cầu Tuyết, Tường Băng và Ca Cao Nóng ra gấp 3 · kính đóng băng', rules: { weaponWeights: { snowball: 3, 'ice-wall': 3, cocoa: 2.5 }, hazardPool: ['frost-glass'] }, hazards: true },
  { id: 'giang-sinh', name: 'Đêm Giáng Sinh', emoji: '🎅', desc: 'Kẹo Gậy và Ông Già Noel ra gấp 3 · hộp quà rơi thường xuyên', rules: { weaponWeights: { 'keo-gay': 3, 'ong-gia-noel': 3 }, giftGap: 0.6 }, gifts: true },
  { id: 'alchemy', name: 'Lò Giả Kim', emoji: '⚗️', desc: 'Cầm món nào là bài hợp thể với nó ra liên tục', rules: { fusionDeal: 2.2 } },
  { id: 'underdog', name: 'Kèo Dưới', emoji: '🐭', desc: 'Bạn chỉ có 70% máu nhưng đánh mạnh hơn 40%', playerHpMul: 0.7, playerMods: { damage: 1.4 }, notWith: ['nightmare'] },
]

export const MUTATOR_BY_ID = Object.fromEntries(MUTATORS.map((m) => [m.id, m])) as Record<MutatorId, Mutator>

/** These two together would be no fun (or unfair). */
const CLASHES: [MutatorId, MutatorId][] = [
  ['vampires', 'storm'],
  ['glass-cannon', 'heavy-hits'],
  ['flip-flop-party', 'chicken-fest'],
  ['glass-cannon', 'underdog'],
  ['moon', 'trung-thu'],
  ['vampires', 'street-food'],
  ['gift-rain', 'giang-sinh'],
]

const DAILY_DIFFICULTIES: Difficulty[] = ['normal', 'hard', 'hard', 'nightmare', 'hard', 'normal', 'hard']
/** A daily should be winnable in a few tries: the boss days get a lighter bot. */
const DAILY_BOT_HP: Record<Difficulty, number> = { easy: 1, normal: 1, hard: 0.95, nightmare: 0.72 }

export interface DailyChallenge {
  /** Local date, YYYY-MM-DD. */
  key: string
  seed: number
  difficulty: Difficulty
  mutators: MutatorId[]
}

export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** FNV-1a: a stable 31-bit seed from the date. */
export function hashKey(key: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0) & 0x7fffffff
}

function rng(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function dailyChallenge(key: string): DailyChallenge {
  const seed = hashKey(`doodle-duel/${key}`)
  const r = rng(seed)
  const difficulty = DAILY_DIFFICULTIES[Math.floor(r() * DAILY_DIFFICULTIES.length)]
  const allowed = MUTATORS.filter((m) => !m.notWith?.includes(difficulty))
  const first = allowed[Math.floor(r() * allowed.length)].id
  const rest = allowed.filter((m) => m.id !== first && !CLASHES.some(([a, b]) => (a === first && b === m.id) || (b === first && a === m.id)))
  const second = rest[Math.floor(r() * rest.length)].id
  return { key, seed, difficulty, mutators: [first, second] }
}

/** Everything the match needs, mutators merged. */
export interface DailySetup {
  rules: Partial<MatchRules>
  playerMods: FighterMods
  botMods: FighterMods
  playerHpMul: number
  botHpMul: number
  hazards: boolean
  gifts: boolean
}

function mergeMods(a: FighterMods, b: Partial<FighterMods> | undefined): FighterMods {
  if (!b) return a
  return {
    damage: a.damage * (b.damage ?? 1),
    cooldown: a.cooldown * (b.cooldown ?? 1),
    spin: a.spin * (b.spin ?? 1),
    heal: a.heal * (b.heal ?? 1),
    shieldCharges: a.shieldCharges + (b.shieldCharges ?? 0),
    lifesteal: a.lifesteal + (b.lifesteal ?? 0),
  }
}

export function dailySetup(c: DailyChallenge): DailySetup {
  const out: DailySetup = { rules: {}, playerMods: { ...DEFAULT_MODS }, botMods: { ...DEFAULT_MODS }, playerHpMul: 1, botHpMul: DAILY_BOT_HP[c.difficulty], hazards: false, gifts: false }
  for (const id of c.mutators) {
    const m = MUTATOR_BY_ID[id]
    if (m.rules) {
      const { weaponWeights, ...rest } = m.rules
      out.rules = { ...out.rules, ...rest }
      if (weaponWeights) out.rules.weaponWeights = { ...(out.rules.weaponWeights ?? {}), ...weaponWeights }
    }
    out.playerMods = mergeMods(mergeMods(out.playerMods, m.bothMods), m.playerMods)
    out.botMods = mergeMods(out.botMods, m.bothMods)
    out.playerHpMul *= m.playerHpMul ?? 1
    out.botHpMul *= m.botHpMul ?? 1
    if (m.hazards) out.hazards = true
    if (m.gifts) out.gifts = true
  }
  return out
}

// ── records ──────────────────────────────────────────────────

export const DAILY_KEY = 'doodle-duel-daily-v1'

export interface DailyRecord {
  tries: number
  won: boolean
  /** Fastest win, ms. */
  bestMs: number | null
}

export type DailyRecords = Record<string, DailyRecord>

export function parseDaily(raw: string | null): DailyRecords {
  if (!raw) return {}
  try {
    const v = JSON.parse(raw) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as DailyRecords) : {}
  } catch {
    return {}
  }
}

export function recordDaily(recs: DailyRecords, key: string, won: boolean, durationMs: number): DailyRecords {
  const prev = recs[key] ?? { tries: 0, won: false, bestMs: null }
  const bestMs = won ? (prev.bestMs === null ? durationMs : Math.min(prev.bestMs, durationMs)) : prev.bestMs
  const next: DailyRecords = { ...recs, [key]: { tries: prev.tries + 1, won: prev.won || won, bestMs } }
  // Keep the last ~60 days only.
  const keys = Object.keys(next).sort()
  for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete next[k]
  return next
}

/** Days in a row won, ending today (or yesterday, if today isn't won yet). */
export function dailyStreak(recs: DailyRecords, today: Date): number {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (!recs[dateKey(d)]?.won) d.setDate(d.getDate() - 1)
  let n = 0
  while (recs[dateKey(d)]?.won) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}
