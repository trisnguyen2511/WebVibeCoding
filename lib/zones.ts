import { inZone } from './date-time'

// One moment seen from several cities, and the hours of a day that suit all of them.

/** Places offered in the picker, east to west from home. */
export const WORLD: { zone: string; name: string }[] = [
  { zone: 'Asia/Ho_Chi_Minh', name: 'Việt Nam' }, { zone: 'UTC', name: 'UTC' }, { zone: 'Asia/Bangkok', name: 'Bangkok' }, { zone: 'Asia/Jakarta', name: 'Jakarta' },
  { zone: 'Asia/Singapore', name: 'Singapore' }, { zone: 'Asia/Manila', name: 'Manila' }, { zone: 'Asia/Hong_Kong', name: 'Hồng Kông' }, { zone: 'Asia/Shanghai', name: 'Bắc Kinh' },
  { zone: 'Asia/Taipei', name: 'Đài Bắc' }, { zone: 'Asia/Seoul', name: 'Seoul' }, { zone: 'Asia/Tokyo', name: 'Tokyo' }, { zone: 'Australia/Sydney', name: 'Sydney' },
  { zone: 'Pacific/Auckland', name: 'Auckland' }, { zone: 'Asia/Kolkata', name: 'Ấn Độ' }, { zone: 'Asia/Dubai', name: 'Dubai' }, { zone: 'Europe/Moscow', name: 'Moscow' },
  { zone: 'Europe/Istanbul', name: 'Istanbul' }, { zone: 'Europe/Berlin', name: 'Berlin' }, { zone: 'Europe/Paris', name: 'Paris' }, { zone: 'Europe/London', name: 'London' },
  { zone: 'America/Sao_Paulo', name: 'São Paulo' }, { zone: 'America/New_York', name: 'New York' }, { zone: 'America/Chicago', name: 'Chicago' }, { zone: 'America/Denver', name: 'Denver' },
  { zone: 'America/Los_Angeles', name: 'San Francisco' }, { zone: 'Pacific/Honolulu', name: 'Honolulu' },
]
export const DEFAULT_ZONES = ['Asia/Ho_Chi_Minh', 'Asia/Singapore', 'Asia/Tokyo', 'Europe/London', 'America/New_York']
export const ZONES_KEY = 'wv-date-time-zones'
export const MAX_ZONES = 10
export const zoneName = (zone: string) => WORLD.find((w) => w.zone === zone)?.name ?? zone

/** Whatever was saved → zones from the list, no repeats, never empty. */
export function sanitizeZones(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw.filter((z): z is string => typeof z === 'string' && WORLD.some((w) => w.zone === z)) : []
  const unique = Array.from(new Set(list)).slice(0, MAX_ZONES)
  return unique.length > 0 ? unique : DEFAULT_ZONES
}

export interface Wall { y: number; m: number; d: number; h: number; min: number }

/** The clock on the wall in a zone at that moment. */
export function wallIn(ms: number, zone: string): Wall {
  const m = /^(\d+)\/(\d+)\/(\d+) (\d+):(\d+)/.exec(inZone(ms, zone))
  return m ? { d: +m[1], m: +m[2], y: +m[3], h: +m[4], min: +m[5] } : { y: 1970, m: 1, d: 1, h: 0, min: 0 }
}

const asUtc = (w: Wall) => Date.UTC(w.y, w.m - 1, w.d, w.h, w.min)

/** Minutes a zone is ahead of UTC at that moment. */
export function offsetOf(ms: number, zone: string): number {
  const minute = Math.floor(ms / 60_000) * 60_000
  return Math.round((asUtc(wallIn(minute, zone)) - minute) / 60_000)
}

/** "UTC+7", "UTC−3:30", "UTC" */
export function offsetText(minutes: number): string {
  if (minutes === 0) return 'UTC'
  const abs = Math.abs(minutes)
  return `UTC${minutes < 0 ? '−' : '+'}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, '0')}` : ''}`
}

/** The moment a wall clock in a zone shows that time. An hour skipped by daylight saving lands just after the jump. */
export function wallToMs(wall: Wall, zone: string): number {
  const guess = asUtc(wall)
  const first = guess - offsetOf(guess, zone) * 60_000
  // The offset at the guess can differ from the offset at the answer when a clock change lies between them.
  return guess - offsetOf(first, zone) * 60_000
}

/** Whole days between the dates two walls show: 1 = `b` is already on the next day. */
export const dayGap = (a: Wall, b: Wall): number => Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000)

export type Shade = 'work' | 'awake' | 'night'
/** Office hours 9–18, awake 7–22, otherwise asleep. */
export const shadeOf = (hour: number): Shade => (hour >= 9 && hour < 18 ? 'work' : hour >= 7 && hour < 22 ? 'awake' : 'night')

/**
 * For each hour of the day `dayStart` begins (in the first zone's clock), the worst it is for anyone:
 * 'work' only when it is office hours everywhere.
 */
export function dayShades(zones: string[], dayStart: number): Shade[] {
  const rank: Record<Shade, number> = { work: 0, awake: 1, night: 2 }
  return Array.from({ length: 24 }, (_, hour) => {
    const ms = dayStart + hour * 3_600_000
    return zones.map((z) => shadeOf(wallIn(ms, z).h)).reduce((worst, s) => (rank[s] > rank[worst] ? s : worst), 'work' as Shade)
  })
}

/** Hours that pass `ok`, as ranges: [9, 10, 11, 15] → "9:00–12:00, 15:00–16:00". Empty when there are none. */
export function hourRanges(hours: boolean[]): string {
  const out: string[] = []
  for (let h = 0; h < hours.length; h++) {
    if (!hours[h]) continue
    let end = h
    while (end + 1 < hours.length && hours[end + 1]) end++
    out.push(`${h}:00–${end + 1}:00`)
    h = end
  }
  return out.join(', ')
}
