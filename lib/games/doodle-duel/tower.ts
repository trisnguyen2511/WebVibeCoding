// Leo Tháp — a roguelite climb: beat a row of ever-tougher opponents with the
// health you have left, and pick one perk ("bùa") after every floor.
// Pure data + rules; the lobby runs the climb, <Battle> plays each floor.

import type { Difficulty } from './bot'
import { DEFAULT_MODS, FighterMods } from './engine'

export type PerkId = 'sharp' | 'quick' | 'spinner' | 'tough' | 'chef' | 'guard' | 'vampire' | 'rest'

export interface Perk {
  id: PerkId
  name: string
  emoji: string
  desc: string
  /** Can be taken more than once. */
  stacks: boolean
}

export const PERKS: Perk[] = [
  { id: 'sharp', name: 'Mũi Nhọn', emoji: '🗡️', desc: '+15% sát thương', stacks: true },
  { id: 'quick', name: 'Tay Nhanh', emoji: '⏩', desc: 'Hồi chiêu vẽ −25%', stacks: true },
  { id: 'spinner', name: 'Quay Lẹ', emoji: '🎰', desc: 'Lá bài quay lại nhanh hơn 30%', stacks: true },
  { id: 'tough', name: 'Da Trâu', emoji: '🐃', desc: '+25 máu tối đa (và hồi 25)', stacks: true },
  { id: 'chef', name: 'Đầu Bếp', emoji: '🍲', desc: 'Mọi lượng hồi máu ×1.5', stacks: false },
  { id: 'guard', name: 'Khiên Dày', emoji: '🛡️', desc: 'Khiên đỡ thêm 1 lần', stacks: true },
  { id: 'vampire', name: 'Ma Cà Rồng', emoji: '🧛', desc: 'Hút 15% sát thương gây ra thành máu', stacks: false },
  { id: 'rest', name: 'Ngủ Trưa', emoji: '💤', desc: 'Hồi ngay 50 máu', stacks: true },
]

export const PERK_BY_ID: Record<PerkId, Perk> = Object.fromEntries(PERKS.map((p) => [p.id, p])) as Record<PerkId, Perk>

export interface TowerFloor {
  difficulty: Difficulty
  /** × the difficulty's normal health. */
  hpMul: number
  title: string
}

export const TOWER_FLOORS: TowerFloor[] = [
  { difficulty: 'easy', hpMul: 0.9, title: 'Tầng 1 · Khởi động' },
  { difficulty: 'normal', hpMul: 0.8, title: 'Tầng 2 · Hẻm nhỏ' },
  { difficulty: 'normal', hpMul: 1, title: 'Tầng 3 · Chợ đêm' },
  { difficulty: 'hard', hpMul: 0.8, title: 'Tầng 4 · Phố lớn' },
  { difficulty: 'hard', hpMul: 0.95, title: 'Tầng 5 · Sân thượng' },
  { difficulty: 'nightmare', hpMul: 0.75, title: 'Tầng 6 · Mùa thi' },
  { difficulty: 'nightmare', hpMul: 1, title: 'Tầng 7 · TRÙM CUỐI' },
]

export const TOWER_START_HP = 100
/** Health back after clearing a floor. */
export const FLOOR_HEAL = 40

export interface TowerRun {
  /** 0-based index into TOWER_FLOORS. */
  floor: number
  hp: number
  maxHp: number
  perks: PerkId[]
  seed: number
}

export function newRun(seed: number): TowerRun {
  return { floor: 0, hp: TOWER_START_HP, maxHp: TOWER_START_HP, perks: [], seed: seed | 0 }
}

/** The fighter modifiers a set of perks adds up to. */
export function modsFor(perks: PerkId[]): FighterMods {
  const m: FighterMods = { ...DEFAULT_MODS }
  for (const p of perks) {
    if (p === 'sharp') m.damage *= 1.15
    else if (p === 'quick') m.cooldown *= 0.75
    else if (p === 'spinner') m.spin *= 0.7
    else if (p === 'chef') m.heal = 1.5
    else if (p === 'guard') m.shieldCharges += 1
    else if (p === 'vampire') m.lifesteal = 0.15
  }
  return m
}

function rng(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Three different perks to choose from after the current floor (same run + floor → same offer). */
export function perkChoices(run: TowerRun, count = 3): PerkId[] {
  const r = rng(run.seed * 31 + run.floor * 977 + 7)
  const pool = PERKS.filter((p) => p.stacks || !run.perks.includes(p.id)).map((p) => p.id)
  // Low on health? Always offer a way to heal.
  const out: PerkId[] = []
  if (run.hp < run.maxHp * 0.45 && pool.includes('rest')) out.push('rest')
  while (out.length < count && out.length < pool.length) {
    const p = pool[Math.floor(r() * pool.length)]
    if (!out.includes(p)) out.push(p)
  }
  return out
}

/** Floor cleared with `hpLeft`: heal a bit and go up. */
export function clearFloor(run: TowerRun, hpLeft: number): TowerRun {
  return { ...run, floor: run.floor + 1, hp: Math.min(run.maxHp, Math.max(1, hpLeft) + FLOOR_HEAL) }
}

export function applyPerk(run: TowerRun, id: PerkId): TowerRun {
  const next = { ...run, perks: [...run.perks, id] }
  if (id === 'tough') {
    next.maxHp += 25
    next.hp = Math.min(next.maxHp, next.hp + 25)
  } else if (id === 'rest') next.hp = Math.min(next.maxHp, next.hp + 50)
  return next
}

export function isTowerCleared(run: TowerRun): boolean {
  return run.floor >= TOWER_FLOORS.length
}

export const TOWER_BEST_KEY = 'doodle-duel-tower-best'

/** Best result so far: floors cleared (7 = the whole tower). */
export function readBest(raw: string | null): number {
  const n = raw === null ? 0 : parseInt(raw, 10)
  return Number.isFinite(n) && n > 0 ? Math.min(TOWER_FLOORS.length, n) : 0
}
