export const MAX_ITEMS = 100
export const MAX_ITEM_LENGTH = 60
export const MAX_HISTORY = 50

const clean = (raw: unknown[], limit: number): string[] =>
  raw.filter((v): v is string => typeof v === 'string').map((s) => s.trim().slice(0, MAX_ITEM_LENGTH)).filter(Boolean).slice(0, limit)

/** One item per line, comma or semicolon. */
export const parseList = (text: string): string[] => clean(text.split(/[\n,;]+/), Infinity)

export interface WheelState { items: string[]; preset: number; speed: number; removeWinner: boolean; history: string[] }

/** Rebuilds a saved wheel; null when there is nothing usable. */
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
