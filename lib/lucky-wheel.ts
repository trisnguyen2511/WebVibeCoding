export const MAX_ITEMS = 100
export const MAX_ITEM_LENGTH = 60
export const MAX_HISTORY = 50
/** Most winners drawn in one spin. */
export const MAX_DRAW = 20
/** Most times one entry can count. */
export const MAX_WEIGHT = 20

const clean = (raw: unknown[], limit: number): string[] =>
  raw.filter((v): v is string => typeof v === 'string').map((s) => s.trim().slice(0, MAX_ITEM_LENGTH)).filter(Boolean).slice(0, limit)

/** One item per line, comma or semicolon. */
export const parseList = (text: string): string[] => clean(text.split(/[\n,;]+/), Infinity)

export interface WheelState {
  items: string[]; preset: number; speed: number; removeWinner: boolean; history: string[]
  /** Sound off. */
  muted: boolean
  /** How many are drawn per spin. */
  draw: number
  /** Call the first three "Giải nhất, nhì, ba". */
  ranked: boolean
}

/** Rebuilds a saved wheel; null when there is nothing usable. Wheels saved before sound and multi-draw existed read as sound on, one per spin. */
export function sanitizeWheel(raw: unknown, presets: number, speeds: number): WheelState | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const items = Array.isArray(r.items) ? clean(r.items as unknown[], MAX_ITEMS) : []
  if (items.length < 2) return null
  const index = (v: unknown, size: number, fallback: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < size ? (v as number) : fallback)
  return {
    items,
    preset: index(r.preset, presets, -1),
    speed: index(r.speed, speeds, 1),
    removeWinner: r.removeWinner === true,
    history: Array.isArray(r.history) ? clean(r.history as unknown[], MAX_HISTORY) : [],
    muted: r.muted === true,
    draw: index(r.draw, MAX_DRAW + 1, 1) || 1,
    ranked: r.ranked === true,
  }
}

/** Longest start of `text` that fits `width`, with an ellipsis when cut. */
export function fitText(text: string, width: number, measure: (s: string) => number): string {
  if (measure(text) <= width) return text
  const chars = Array.from(text)
  while (chars.length > 1) {
    chars.pop()
    const cut = `${chars.join('').trimEnd()}…`
    if (measure(cut) <= width) return cut
  }
  return `${chars[0]}…`
}

/** Item under the pointer (top of the wheel) after turning `rotation` degrees clockwise. */
export function itemAt(rotation: number, count: number): number {
  const angle = ((-rotation % 360) + 360) % 360
  return Math.floor(angle / (360 / count)) % count
}

/**
 * Rotation that stops on item `index` after `turns` full turns plus the way there. `spot` (0–1) places the
 * pointer inside the slice, kept off the dividing lines so the winner is never in doubt.
 */
export function landOn(index: number, count: number, start: number, turns: number, spot: number): number {
  const target = -(index + 0.1 + spot * 0.8) * (360 / count)
  return start + turns * 360 + ((((target - start) % 360) + 360) % 360)
}

// ── Weights: "Phở x3" counts three times ─────────────────────────

/** A source of whole numbers 0..n-1, each equally likely. The page passes the browser's secure one. */
export type Rand = (n: number) => number

export interface Entry { label: string; weight: number }

const WEIGHT = /^(.*?)(?:\s+[x×]\s?|\s*\*\s*)(\d{1,3})$/

/**
 * "Phở x3", "Phở ×3" and "Phở*3" count three times. The x needs a space before it, so "Max2" stays a name;
 * a name that really ends in " x2" is written "… x2 x1".
 */
export function parseEntry(raw: string): Entry {
  const text = raw.trim()
  const m = WEIGHT.exec(text)
  const label = m?.[1].trim() ?? ''
  const times = Number(m?.[2] ?? 0)
  if (!label || times < 1) return { label: text, weight: 1 }
  return { label, weight: Math.min(times, MAX_WEIGHT) }
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

/** Chance of each entry in percent, one decimal, e.g. [75, 25]. */
export function odds(weights: number[]): number[] {
  const total = sum(weights)
  return weights.map((w) => (total > 0 ? Math.round((w / total) * 1000) / 10 : 0))
}

/** "33,3%" — a whole number loses its decimal. */
export const formatOdds = (percent: number) => `${String(percent).replace('.', ',')}%`

/** Index drawn with a chance proportional to its weight; -1 when nothing has weight. */
export function pickWeighted(weights: number[], rand: Rand): number {
  const total = sum(weights)
  if (total <= 0) return -1
  let ticket = rand(total)
  for (let i = 0; i < weights.length; i++) {
    if (ticket < weights[i]) return i
    ticket -= weights[i]
  }
  return weights.length - 1
}

/** `count` different entries, in the order drawn; each draw is proportional among those still in. */
export function drawMany(weights: number[], count: number, rand: Rand): number[] {
  const left = weights.slice()
  const out: number[] = []
  while (out.length < count) {
    const i = pickWeighted(left, rand)
    if (i < 0) break
    out.push(i)
    left[i] = 0
  }
  return out
}

/** Like itemAt, for slices as wide as their weights. */
export function sliceAt(rotation: number, weights: number[]): number {
  const at = ((((-rotation % 360) + 360) % 360) / 360) * sum(weights)
  let end = 0
  for (let i = 0; i < weights.length; i++) {
    end += weights[i]
    if (at < end) return i
  }
  return weights.length - 1
}

/** Like landOn, for slices as wide as their weights. */
export function landOnSlice(index: number, weights: number[], start: number, turns: number, spot: number): number {
  const before = sum(weights.slice(0, index))
  const target = -((before + (0.1 + spot * 0.8) * weights[index]) / sum(weights)) * 360
  return start + turns * 360 + ((((target - start) % 360) + 360) % 360)
}

/** "Giải nhất" … for the first three, then "Giải 4". */
export const prizeName = (place: number) => ['Giải nhất', 'Giải nhì', 'Giải ba'][place] ?? `Giải ${place + 1}`

// ── Teams ────────────────────────────────────────────────────────

export type TeamPlan = { by: 'teams' | 'size'; count: number }

/** How many teams a plan gives: never an empty team, never more people in a team than asked for. */
export function teamCount(people: number, plan: TeamPlan): number {
  if (people <= 0) return 0
  const asked = Math.max(1, Math.floor(plan.count) || 1)
  return Math.min(people, plan.by === 'teams' ? asked : Math.ceil(people / asked))
}

/** Team sizes, biggest first: they differ by one at most. */
export function teamSizes(people: number, plan: TeamPlan): number[] {
  const teams = teamCount(people, plan)
  return Array.from({ length: teams }, (_, i) => Math.floor(people / teams) + (i < people % teams ? 1 : 0))
}

/** A copy in random order (Fisher–Yates). */
export function shuffle<T>(list: readonly T[], rand: Rand): T[] {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    const keep = out[i]
    out[i] = out[j]
    out[j] = keep
  }
  return out
}

/** Everybody lands in exactly one team; two people with the same name are two people. */
export function makeTeams(names: readonly string[], plan: TeamPlan, rand: Rand): string[][] {
  const sizes = teamSizes(names.length, plan)
  const mixed = shuffle(names, rand)
  let from = 0
  return sizes.map((size) => mixed.slice(from, (from += size)))
}

/** "Đội 1: An, Bình" per line, ready to paste into a chat. */
export const teamsText = (teams: string[][]) => teams.map((t, i) => `Đội ${i + 1}: ${t.join(', ')}`).join('\n')

// ── Share link ───────────────────────────────────────────────────

/** Longest code a link may carry: room for 100 full names. */
export const MAX_SHARE_LENGTH = 8000
/** Past this some chat apps cut the link short. */
export const LONG_SHARE_LENGTH = 2000
const SHARE_PREFIX = 'v1.'
// Control characters and the marks that reverse text direction: a link must not be able to dress a name up as another.
const UNSAFE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g

/** The list as a short code for the address bar; null when it is too long to send or holds broken characters. */
export function encodeShare(items: string[]): string | null {
  try {
    const bytes = encodeURIComponent(items.join('\n')).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    const code = SHARE_PREFIX + btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    return code.length <= MAX_SHARE_LENGTH ? code : null
  } catch {
    return null
  }
}

/** The list a code carries; null for anything that isn't a whole, well-formed list of at least two. Links are written by strangers. */
export function decodeShare(code: unknown): string[] | null {
  if (typeof code !== 'string' || code.length > MAX_SHARE_LENGTH || !/^v1\.[A-Za-z0-9_-]+$/.test(code)) return null
  try {
    const bytes = atob(code.slice(SHARE_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'))
    const text = decodeURIComponent(Array.from(bytes, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''))
    const items = clean(text.replace(/\r/g, '\n').replace(UNSAFE, '').split('\n'), MAX_ITEMS)
    return items.length >= 2 ? items : null
  } catch {
    return null
  }
}
