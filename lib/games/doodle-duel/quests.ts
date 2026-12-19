// Nhiệm vụ hằng ngày — three small goals a day, picked from the date, plus a
// short match history. Pure data + functions; the lobby keeps it in localStorage.

import type { MatchMode, MatchSummary } from './achievements'
import { hashKey } from './daily'
import { WEAPON_BY_ID } from './weapons'

export type QuestTier = 1 | 2 | 3

export interface QuestDef {
  id: string
  emoji: string
  /** Vietnamese text, `{n}` is replaced by the target. */
  text: string
  target: number
  tier: QuestTier
  /** Progress this match adds. */
  measure: (m: MatchSummary) => number
}

const counts = (m: MatchSummary) => m.mode !== 'practice'
const realWin = (m: MatchSummary) => m.won && counts(m)
const hardModes: MatchMode[] = ['hard', 'nightmare', 'boss']
const castsOf = (m: MatchSummary, ok: (id: string) => boolean) => (counts(m) ? m.weapons.filter(ok).length : 0)
const isSummon = (id: string) => WEAPON_BY_ID[id]?.category === 'summon'

export const QUESTS: QuestDef[] = [
  // ★ easy
  { id: 'play-2', emoji: '⚔️', text: 'Đấu {n} trận (không tính luyện tập)', target: 2, tier: 1, measure: (m) => (counts(m) ? 1 : 0) },
  { id: 'win-1', emoji: '🥇', text: 'Thắng {n} trận', target: 1, tier: 1, measure: (m) => (realWin(m) ? 1 : 0) },
  { id: 'perfect-4', emoji: '✨', text: 'Vẽ Hoàn hảo {n} lần', target: 4, tier: 1, measure: (m) => m.perfects },
  { id: 'block-4', emoji: '🛡️', text: 'Đỡ {n} đòn bằng khiên', target: 4, tier: 1, measure: (m) => m.blocks },
  { id: 'eat-2', emoji: '🍜', text: 'Ăn uống {n} lần', target: 2, tier: 1, measure: (m) => m.eats },
  { id: 'tet-play', emoji: '🧨', text: 'Đấu {n} trận ở Phố Hoa Ngày Tết', target: 1, tier: 1, measure: (m) => (counts(m) && m.arena === 'tet' ? 1 : 0) },
  { id: 'summon-2', emoji: '🐉', text: 'Triệu hồi {n} lần (rồng, ong, mèo…)', target: 2, tier: 1, measure: (m) => castsOf(m, isSummon) },
  { id: 'noel-play', emoji: '🎄', text: 'Đấu {n} trận ở Đêm Noel', target: 1, tier: 1, measure: (m) => (counts(m) && m.arena === 'noel' ? 1 : 0) },
  { id: 'ram-play', emoji: '🌕', text: 'Đấu {n} trận ở Đêm Rằm Trung Thu', target: 1, tier: 1, measure: (m) => (counts(m) && m.arena === 'trung-thu' ? 1 : 0) },
  // ★★ medium
  { id: 'win-3', emoji: '🏅', text: 'Thắng {n} trận', target: 3, tier: 2, measure: (m) => (realWin(m) ? 1 : 0) },
  { id: 'damage-400', emoji: '💥', text: 'Gây tổng {n} sát thương', target: 400, tier: 2, measure: (m) => (counts(m) ? m.damageDealt : 0) },
  { id: 'reflect-2', emoji: '🍳', text: 'Phản đòn {n} lần', target: 2, tier: 2, measure: (m) => m.reflects },
  { id: 'fuse-1', emoji: '⚗️', text: 'Hợp thể {n} lần', target: 1, tier: 2, measure: (m) => m.fusions ?? 0 },
  { id: 'gift-1', emoji: '🎁', text: 'Giật {n} hộp quà bí ẩn', target: 1, tier: 2, measure: (m) => m.gifts ?? 0 },
  { id: 'lixi-2', emoji: '🧧', text: 'Vẽ {n} bao lì xì', target: 2, tier: 2, measure: (m) => castsOf(m, (id) => id === 'li-xi') },
  { id: 'lantern-3', emoji: '🌟', text: 'Vẽ {n} lần Đèn Ông Sao hoặc Rước Đèn', target: 3, tier: 2, measure: (m) => castsOf(m, (id) => id === 'den-ong-sao' || id === 'ruoc-den') },
  { id: 'noel-3', emoji: '🎅', text: 'Vẽ {n} lần Kẹo Gậy hoặc Ông Già Noel', target: 3, tier: 2, measure: (m) => castsOf(m, (id) => id === 'keo-gay' || id === 'ong-gia-noel') },
  { id: 'clear-2', emoji: '🧘', text: 'Xử lý {n} phân tâm (lau kính, thả đèn trời, lì xì lân)', target: 2, tier: 2, measure: (m) => m.cleared ?? 0 },
  { id: 'combo-3', emoji: '🔥', text: 'Đạt combo x3 trong {n} trận', target: 1, tier: 2, measure: (m) => (counts(m) && m.bestCombo >= 3 ? 1 : 0) },
  { id: 'variety-6', emoji: '🧰', text: 'Dùng 6 món khác nhau trong {n} trận', target: 1, tier: 2, measure: (m) => (counts(m) && new Set(m.weapons).size >= 6 ? 1 : 0) },
  // ★★★ hard
  { id: 'win-hard', emoji: '👹', text: 'Thắng {n} trận máy Khó, Ác Mộng hoặc Trùm', target: 1, tier: 3, measure: (m) => (realWin(m) && hardModes.includes(m.mode) ? 1 : 0) },
  { id: 'win-fast', emoji: '⚡', text: 'Thắng {n} trận trong dưới 60 giây', target: 1, tier: 3, measure: (m) => (realWin(m) && m.durationMs < 60000 ? 1 : 0) },
  { id: 'win-healthy', emoji: '💚', text: 'Thắng {n} trận mà còn ≥ 70% máu', target: 1, tier: 3, measure: (m) => (realWin(m) && m.hpLeft >= m.maxHp * 0.7 ? 1 : 0) },
  { id: 'perfect-match', emoji: '🖋️', text: 'Vẽ 5 nét Hoàn hảo trong {n} trận', target: 1, tier: 3, measure: (m) => (counts(m) && m.perfects >= 5 ? 1 : 0) },
  { id: 'fuse-3', emoji: '🧪', text: 'Hợp thể {n} lần', target: 3, tier: 3, measure: (m) => m.fusions ?? 0 },
  { id: 'tet-win', emoji: '🏮', text: 'Thắng {n} trận ở Phố Hoa Ngày Tết', target: 1, tier: 3, measure: (m) => (realWin(m) && m.arena === 'tet' ? 1 : 0) },
]

export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]))

export function questText(q: QuestDef): string {
  return q.text.replace('{n}', String(q.target))
}

/** Today's three quests: one of each tier, the same for everyone on that date. */
export function questsForDay(day: string): QuestDef[] {
  const seed = hashKey(`doodle-duel/quests/${day}`)
  return ([1, 2, 3] as QuestTier[]).map((tier, i) => {
    const pool = QUESTS.filter((q) => q.tier === tier)
    return pool[(seed >>> (i * 5)) % pool.length]
  })
}

export const QUESTS_KEY = 'doodle-duel-quests-v1'

export interface MatchRecord {
  /** Local date, YYYY-MM-DD. */
  day: string
  mode: MatchMode
  won: boolean
  durationMs: number
  hpLeft: number
  maxHp: number
  perfects: number
  damage: number
  fusions: number
  /** Up to 3 most-used weapon ids. */
  top: string[]
}

export const HISTORY_MAX = 20

export interface QuestState {
  v: 1
  day: string
  progress: Record<string, number>
  /** Quests finished (ever). */
  done: number
  /** Days in a row with all three quests done, and the last such day. */
  streak: number
  lastFullDay: string | null
  history: MatchRecord[]
}

export function emptyQuests(day: string): QuestState {
  return { v: 1, day, progress: {}, done: 0, streak: 0, lastFullDay: null, history: [] }
}

export function parseQuests(raw: string | null, day: string): QuestState {
  if (!raw) return emptyQuests(day)
  try {
    const q = JSON.parse(raw) as Partial<QuestState>
    if (q.v !== 1 || typeof q.day !== 'string') return emptyQuests(day)
    const s: QuestState = {
      ...emptyQuests(q.day),
      ...q,
      progress: { ...(q.progress ?? {}) },
      history: Array.isArray(q.history) ? q.history.slice(0, HISTORY_MAX) : [],
    }
    return rollDay(s, day)
  } catch {
    return emptyQuests(day)
  }
}

/** The day after `day` (YYYY-MM-DD), in local time. */
export function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(y, m - 1, d + 1)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`
}

/** A new day: fresh progress; the streak survives only if yesterday was a full day. */
export function rollDay(s: QuestState, day: string): QuestState {
  if (s.day === day) return s
  const keepStreak = s.lastFullDay !== null && nextDay(s.lastFullDay) === day
  return { ...s, day, progress: {}, streak: keepStreak ? s.streak : 0 }
}

export function isQuestDone(s: QuestState, q: QuestDef): boolean {
  return (s.progress[q.id] ?? 0) >= q.target
}

function topWeapons(ids: string[]): string[] {
  const n: Record<string, number> = {}
  for (const id of ids) n[id] = (n[id] ?? 0) + 1
  return Object.keys(n)
    .sort((a, b) => n[b] - n[a])
    .slice(0, 3)
}

/** Add a finished match: quest progress (for `day`) and the history line. */
export function applyQuestMatch(prev: QuestState, day: string, m: MatchSummary): { state: QuestState; completed: QuestDef[]; allDone: boolean } {
  const s0 = rollDay(prev, day)
  const s: QuestState = { ...s0, progress: { ...s0.progress }, history: [...s0.history] }
  const completed: QuestDef[] = []
  const today = questsForDay(day)
  for (const q of today) {
    if (isQuestDone(s, q)) continue
    const add = q.measure(m)
    if (add <= 0) continue
    s.progress[q.id] = Math.min(q.target, (s.progress[q.id] ?? 0) + add)
    if (isQuestDone(s, q)) {
      completed.push(q)
      s.done++
    }
  }
  const allDone = today.every((q) => isQuestDone(s, q))
  if (allDone && s.lastFullDay !== day) {
    s.streak = s.lastFullDay !== null && nextDay(s.lastFullDay) === day ? s.streak + 1 : 1
    s.lastFullDay = day
  }
  s.history.unshift({
    day,
    mode: m.mode,
    won: m.won,
    durationMs: m.durationMs,
    hpLeft: m.hpLeft,
    maxHp: m.maxHp,
    perfects: m.perfects,
    damage: m.damageDealt,
    fusions: m.fusions ?? 0,
    top: topWeapons(m.weapons),
  })
  s.history.length = Math.min(s.history.length, HISTORY_MAX)
  return { state: s, completed, allDone: allDone && completed.length > 0 }
}

/** Wins / losses over the stored history (practice excluded). */
export function historyStats(h: MatchRecord[]): { played: number; wins: number; winRate: number; avgMs: number } {
  const real = h.filter((r) => r.mode !== 'practice')
  const wins = real.filter((r) => r.won).length
  const avgMs = real.length ? real.reduce((a, r) => a + r.durationMs, 0) / real.length : 0
  return { played: real.length, wins, winRate: real.length ? wins / real.length : 0, avgMs }
}
