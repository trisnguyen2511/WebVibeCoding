// Gôn Quanh Phòng — three holes a day, put together from the date: the same ones on every phone, without a server.
import { dayOf } from './daily'
import type { Hole, Mover } from './golf'
import type { Course } from './golf-holes'

/** Across, without the walls. */
const WIDE = 7
type Dice = () => number
/** Something in the way, all across. `movers` as if its first row were row 0, the left wall at x 0..1. */
interface Band { rows: string[]; movers?: Mover[]; /** How much harder it makes the hole. */ worth: number; say: string; /** May not stand next to another of these. */ sort: string }

const whole = (rnd: Dice, from: number, to: number) => from + Math.floor(rnd() * (to - from + 1))
const times = (n: number, row: string) => Array.from({ length: n }, () => row)
/** A row of `c` with a way through it. */
const gate = (c: string, at: number, wide: number) => c.repeat(at) + '.'.repeat(wide) + c.repeat(WIDE - at - wide)
/** An empty row with one thing in it. */
const spot = (c: string, at: number) => '.'.repeat(at) + c + '.'.repeat(WIDE - at - 1)
const either = (rnd: Dice, n: number) => (rnd() < 0.5 ? -n : n)

const EASY: readonly ((rnd: Dice) => Band)[] = [
  (rnd) => ({ rows: times(whole(rnd, 2, 3), gate('s', whole(rnd, 0, 4), 3)), worth: 0.5, say: 'bãi cát', sort: 'cat' }),
  () => ({ rows: times(2, 'v'.repeat(WIDE)), worth: 0.3, say: 'con dốc', sort: 'doc' }),
  (rnd) => ({ rows: times(2, (rnd() < 0.5 ? '<' : '>').repeat(WIDE)), worth: 0.5, say: 'băng chuyền', sort: 'chuyen' }),
  (rnd) => ({ rows: rnd() < 0.5 ? ['.o...o.', '...o...'] : ['..o.o..', 'o.....o'], worth: 0.5, say: 'hàng cọc', sort: 'coc' }),
  (rnd) => ({ rows: [gate('#', whole(rnd, 0, 4), 3)], worth: 0.6, say: 'khe tường', sort: 'khe' }),
  () => ({ rows: times(2, 'i'.repeat(WIDE)), worth: 0.3, say: 'mặt băng', sort: 'bang' }),
]
const HARD: readonly ((rnd: Dice) => Band)[] = [
  (rnd) => ({ rows: times(2, gate('w', whole(rnd, 0, 5), 2)), worth: 0.9, say: 'hồ nước', sort: 'nuoc' }),
  () => ({ rows: times(3, 'www.www'), worth: 1, say: 'cây cầu', sort: 'nuoc' }),
  (rnd) => ({ rows: times(3, '##...##'), movers: [{ kind: 'bar', at: [4.5, 1.5], long: 1.25, every: either(rnd, 4.2) }], worth: 1, say: 'cối xay', sort: 'coi' }),
  (rnd) => { const [from, to] = rnd() < 0.5 ? [2.2, 6.8] : [6.8, 2.2]; return { rows: times(2, '.'.repeat(WIDE)), movers: [{ kind: 'box', from: [from, 1], to: [to, 1], size: [1.1, 0.3], every: 4 + rnd() }], worth: 0.5, say: 'khối trượt', sort: 'truot' } },
  (rnd) => { const at = whole(rnd, 1, 3); return { rows: [gate('#', at, 3)], movers: [{ kind: 'box', from: [at + 1.6, 1.5], to: [at + 3.4, 1.5], size: [0.6, 0.25], every: 3.6 + rnd() }], worth: 1, say: 'cổng trượt', sort: 'khe' } },
  (rnd) => { const [a, b] = [whole(rnd, 1, 5), whole(rnd, 1, 5)]; return { rows: [spot('2', b), '#'.repeat(WIDE), spot('1', a)], worth: 1, say: 'đường hầm', sort: 'ham' } },
]

function dice(seed: number): Dice {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ID = /^ngay-(\d{4}-\d{2}-\d{2})$/
export const isDay = (id: string) => id.startsWith('ngay-')
const NAMES = ['Khởi động', 'Giữa buổi', 'Khó nhất hôm nay']
/** How many easy and hard things are in the way. */
const MIX: readonly (readonly [number, number])[] = [[2, 0], [1, 1], [1, 2]]

function holeOf(day: string, n: number): Hole {
  const rnd = dice(Array.from(`${day}/${n}`).reduce((k, c) => (k * 33 + c.charCodeAt(0)) | 0, 7))
  const bands: Band[] = []
  const take = (from: typeof EASY, many: number) => {
    for (let got = 0; got < many;) {
      const band = from[Math.floor(rnd() * from.length)](rnd)
      if (bands.some((b) => b.sort === band.sort)) continue
      bands.splice(whole(rnd, 0, bands.length), 0, band)
      got++
    }
  }
  const [easy, hard] = MIX[n]
  take(HARD, hard)
  take(EASY, easy)
  const mark = (c: string) => spot(c, whole(rnd, 1, 5))
  const rows = ['#'.repeat(WIDE), 'a.....b', mark('H'), '.'.repeat(WIDE)]
  const movers: Mover[] = []
  for (const b of bands) {
    for (const m of b.movers ?? []) {
      const down = (p: readonly [number, number]) => [p[0], p[1] + rows.length] as const
      movers.push(m.kind === 'bar' ? { ...m, at: down(m.at) } : { ...m, from: down(m.from), to: down(m.to) })
    }
    rows.push(...b.rows, '.'.repeat(WIDE))
  }
  rows.push(mark('T'), 'c.....d', '#'.repeat(WIDE))
  const text = bands.map((b) => b.say).reverse().join(', rồi ')
  return {
    id: `ngay-${day}-${n + 1}`, name: NAMES[n], text: text[0].toUpperCase() + text.slice(1),
    par: Math.max(2, Math.min(5, Math.round(1.6 + bands.reduce((k, b) => k + b.worth, 0)))),
    rows: rows.map((r) => `#${r}#`), ...(movers.length ? { movers } : {}),
  }
}

const made = new Map<string, Course>()
/** `id`: as it comes from a friend's phone; null if it is no day. */
export function dayCourse(id = `ngay-${dayOf()}`): Course | null {
  const day = ID.exec(id)?.[1]
  if (!day) return null
  let course = made.get(id)
  if (!course) made.set(id, course = { id, name: 'Sân hôm nay', icon: '📅', holes: MIX.map((_, n) => holeOf(day, n)) })
  return course
}
