// Leo Tháp — presentation helpers for the between-floor and end-of-climb
// screens: the floor ladder, the next opponent, what a perk does on top of the
// ones you already own, and whether a climb set a new record.
// Pure: reads the tower / bot data, never changes a number.

import { DIFFICULTIES } from './bot'
import { FLOOR_HEAL, PERK_BY_ID, PerkId, TOWER_FLOORS, TowerRun, applyPerk, modsFor } from './tower'

// ── Floor ladder ──

export type FloorState = 'cleared' | 'next' | 'failed' | 'locked'

export interface LadderStep {
  /** 1-based floor number, as players read it. */
  n: number
  /** "Khởi động", "TRÙM CUỐI"… (the title without "Tầng N · "). */
  name: string
  avatar: string
  state: FloorState
  /** The last floor: the final boss. */
  boss: boolean
}

/** "Tầng 3 · Chợ đêm" → "Chợ đêm". */
export function floorName(i: number): string {
  const t = TOWER_FLOORS[i]?.title ?? ''
  const k = t.indexOf('·')
  return k >= 0 ? t.slice(k + 1).trim() : t
}

/**
 * Every floor with its state. Between floors `run.floor` is the one you climb
 * next; at the end of a lost climb it is the floor that beat you.
 */
export function floorLadder(run: TowerRun, phase: 'between' | 'lost' | 'won'): LadderStep[] {
  return TOWER_FLOORS.map((f, i) => {
    let state: FloorState = 'locked'
    if (phase === 'won' || i < run.floor) state = 'cleared'
    else if (i === run.floor) state = phase === 'lost' ? 'failed' : 'next'
    return { n: i + 1, name: floorName(i), avatar: DIFFICULTIES[f.difficulty].avatar, state, boss: i === TOWER_FLOORS.length - 1 }
  })
}

// ── Next opponent ──

export interface FloorOpponent {
  n: number
  name: string
  avatar: string
  botName: string
  /** Difficulty label, e.g. "Khó". */
  level: string
  /** How it likes to fight, e.g. "Xả đạn liên tục". */
  style: string
  /** Its health on this floor (same formula the battle uses). */
  hp: number
  boss: boolean
}

export function floorOpponent(i: number): FloorOpponent | null {
  const f = TOWER_FLOORS[i]
  if (!f) return null
  const d = DIFFICULTIES[f.difficulty]
  return {
    n: i + 1,
    name: floorName(i),
    avatar: d.avatar,
    botName: d.botName,
    level: d.label,
    style: d.style.title,
    hp: Math.round(d.maxHp * f.hpMul),
    boss: i === TOWER_FLOORS.length - 1,
  }
}

// ── Perks ──

export type PerkGroup = 'attack' | 'speed' | 'defense' | 'heal'

export const PERK_GROUP_LABEL: Record<PerkGroup, string> = {
  attack: 'Tấn công',
  speed: 'Tốc độ',
  defense: 'Phòng thủ',
  heal: 'Hồi máu',
}

const GROUP: Record<PerkId, PerkGroup> = {
  sharp: 'attack',
  quick: 'speed',
  spinner: 'speed',
  tough: 'defense',
  guard: 'defense',
  chef: 'heal',
  vampire: 'heal',
  rest: 'heal',
}

export function perkGroup(id: PerkId): PerkGroup {
  return GROUP[id]
}

/** Owned perks grouped with a count, in the order they were first taken. */
export function perkCounts(perks: PerkId[]): { id: PerkId; count: number }[] {
  const out: { id: PerkId; count: number }[] = []
  for (const p of perks) {
    const e = out.find((x) => x.id === p)
    if (e) e.count++
    else out.push({ id: p, count: 1 })
  }
  return out
}

const pct = (x: number) => Math.round(x * 100)

/** The whole build in plain words: "Sát thương +32%", "Khiên đỡ thêm 2 lần"… */
export function buildSummary(perks: PerkId[]): string[] {
  const m = modsFor(perks)
  const out: string[] = []
  if (m.damage !== 1) out.push(`Sát thương +${pct(m.damage - 1)}%`)
  if (m.cooldown !== 1) out.push(`Hồi chiêu −${pct(1 - m.cooldown)}%`)
  if (m.spin !== 1) out.push(`Quay bài nhanh hơn ${pct(1 - m.spin)}%`)
  if (m.shieldCharges > 0) out.push(`Khiên đỡ thêm ${m.shieldCharges} lần`)
  if (m.heal !== 1) out.push(`Hồi máu ×${m.heal}`)
  if (m.lifesteal > 0) out.push(`Hút ${pct(m.lifesteal)}% máu`)
  return out
}

export interface PerkPreview {
  /** How many of it you already own. */
  owned: number
  /** What it does on its own, in plain words. */
  effect: string
  /** What the total becomes with the ones you own (null when it's your first). */
  stack: string | null
  /** Health before → after taking it (only perks that touch health). */
  hp: { from: number; to: number; maxFrom: number; maxTo: number; wasted: number } | null
}

/** What taking `id` right now would do, on top of the perks already owned. */
export function perkPreview(run: TowerRun, id: PerkId): PerkPreview {
  const owned = run.perks.filter((p) => p === id).length
  const now = modsFor(run.perks)
  const after = modsFor([...run.perks, id])
  // Numbers come from the perk itself (one copy, nothing else owned), never retyped.
  const one = modsFor([id])
  const blank: TowerRun = { floor: 0, hp: 0, maxHp: 1e6, perks: [], seed: 0 }
  const heals = applyPerk(blank, id).hp
  const addsMax = applyPerk(blank, id).maxHp - blank.maxHp
  let effect = PERK_BY_ID[id].desc
  let stack: string | null = null
  switch (id) {
    case 'sharp':
      effect = `Mọi đòn đánh gây thêm ${pct(one.damage - 1)}% sát thương`
      if (owned) stack = `Tổng sát thương: +${pct(now.damage - 1)}% → +${pct(after.damage - 1)}%`
      break
    case 'quick':
      effect = `Vẽ được chiêu kế tiếp sớm hơn: chờ ít hơn ${pct(1 - one.cooldown)}%`
      if (owned) stack = `Tổng hồi chiêu: −${pct(1 - now.cooldown)}% → −${pct(1 - after.cooldown)}%`
      break
    case 'spinner':
      effect = `Lá bài quay ra món mới nhanh hơn ${pct(1 - one.spin)}%`
      if (owned) stack = `Tổng quay bài: nhanh hơn ${pct(1 - now.spin)}% → ${pct(1 - after.spin)}%`
      break
    case 'guard':
      effect = `Mỗi tấm khiên đỡ được thêm ${one.shieldCharges} đòn`
      if (owned) stack = `Khiên đỡ thêm: ${now.shieldCharges} → ${after.shieldCharges} đòn`
      break
    case 'chef':
      effect = `Ăn đồ, bình máu… hồi ×${one.heal} trong trận`
      break
    case 'vampire':
      effect = `Gây 100 sát thương thì hồi lại ${pct(one.lifesteal)} máu`
      break
    case 'tough':
      effect = `Thêm ${addsMax} máu tối đa, và hồi luôn ${heals} máu`
      if (owned) stack = `Máu tối đa: ${run.maxHp} → ${run.maxHp + addsMax}`
      break
    case 'rest':
      effect = `Hồi ngay ${heals} máu trước khi vào tầng`
      break
  }
  let hp: PerkPreview['hp'] = null
  if (heals > 0 || addsMax > 0) {
    const r = applyPerk(run, id)
    hp = { from: run.hp, to: r.hp, maxFrom: run.maxHp, maxTo: r.maxHp, wasted: Math.max(0, heals - (r.hp - run.hp)) }
  }
  return { owned, effect, stack, hp }
}

/** The short "how it stacks" tag on a perk card. */
export function perkStackTag(id: PerkId, owned: number): string {
  if (!PERK_BY_ID[id].stacks) return 'Chỉ lấy 1 lần'
  return owned > 0 ? `Cộng dồn · lần ${owned + 1}` : 'Cộng dồn'
}

/** Health back after clearing a floor (for the "+40 khi qua tầng" hint). */
export const FLOOR_HEAL_HINT = `+${FLOOR_HEAL} khi qua tầng`

// ── Record ──

/**
 * The best result a climb started from, remembered by the tower screens so the
 * end screen can tell a new record from a tie (the lobby saves the best after
 * every floor, before any screen shows).
 */
export interface TowerRecordMemo {
  seed: number
  /** Best floors cleared before this climb began. */
  startBest: number
  /** Saved best the last time a tower screen showed. */
  lastSeen: number
}

export const TOWER_RECORD_KEY = 'doodle-duel-tower-record-v1'

export function parseRecordMemo(raw: string | null): TowerRecordMemo | null {
  if (!raw) return null
  try {
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null) return null
    const o = v as Record<string, unknown>
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
    const seed = num(o.seed)
    const startBest = num(o.startBest)
    const lastSeen = num(o.lastSeen)
    if (seed === null || startBest === null || lastSeen === null) return null
    return { seed, startBest, lastSeen }
  } catch {
    return null
  }
}

/**
 * A tower screen is showing for climb `seed` with `savedBest` in storage.
 * The first screen of a climb fixes `startBest` from the previous climb's last
 * look; with nothing remembered it stays cautious (no false "new record").
 */
export function noteTowerScreen(memo: TowerRecordMemo | null, seed: number, savedBest: number): TowerRecordMemo {
  if (memo && memo.seed === seed) return { ...memo, lastSeen: Math.max(memo.lastSeen, savedBest) }
  return { seed, startBest: memo ? Math.min(memo.lastSeen, savedBest) : savedBest, lastSeen: savedBest }
}

/**
 * Floors this climb beat the old record by (0 = no new record). `savedBest` is
 * the best now in storage: a climb below it never counts, whatever was remembered.
 */
export function recordGain(memo: TowerRecordMemo | null, seed: number, cleared: number, savedBest: number): number {
  if (!memo || memo.seed !== seed || cleared < savedBest) return 0
  return Math.max(0, cleared - memo.startBest)
}
