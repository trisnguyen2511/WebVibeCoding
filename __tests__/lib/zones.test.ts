import { DEFAULT_ZONES, MAX_ZONES, WORLD, dayGap, dayShades, hourRanges, offsetOf, offsetText, sanitizeZones, shadeOf, wallIn, wallToMs } from '@/lib/zones'

const VN = 'Asia/Ho_Chi_Minh'
const NY = 'America/New_York'

it('lists only zones this runtime knows, each once', () => {
  expect(new Set(WORLD.map((w) => w.zone)).size).toBe(WORLD.length)
  for (const { zone } of WORLD) expect(() => new Intl.DateTimeFormat('en', { timeZone: zone })).not.toThrow()
  for (const zone of DEFAULT_ZONES) expect(WORLD.some((w) => w.zone === zone)).toBe(true)
})

it('reads the wall clock and the offset of a zone, daylight saving included', () => {
  const noon = Date.UTC(2026, 11, 30, 12, 0)
  expect(wallIn(noon, VN)).toEqual({ y: 2026, m: 12, d: 30, h: 19, min: 0 })
  expect(wallIn(noon, 'Asia/Kolkata')).toEqual({ y: 2026, m: 12, d: 30, h: 17, min: 30 })
  expect(wallIn(noon, 'Pacific/Auckland')).toMatchObject({ d: 31, h: 1 })
  expect(offsetOf(noon, VN)).toBe(420)
  expect(offsetOf(noon, NY)).toBe(-300)
  expect(offsetOf(Date.UTC(2026, 6, 1, 12), NY)).toBe(-240)
  expect(offsetOf(noon, 'Asia/Kolkata')).toBe(330)
  expect(offsetOf(noon + 59_999, 'UTC')).toBe(0)
})

it('writes offsets the way people read them', () => {
  expect([420, 0, -300, 330, -210, 765].map(offsetText)).toEqual(['UTC+7', 'UTC', 'UTC−5', 'UTC+5:30', 'UTC−3:30', 'UTC+12:45'])
})

it('turns a wall clock back into the moment, on both sides of a clock change', () => {
  expect(wallToMs({ y: 2026, m: 12, d: 30, h: 19, min: 0 }, VN)).toBe(Date.UTC(2026, 11, 30, 12, 0))
  expect(wallToMs({ y: 2026, m: 7, d: 1, h: 9, min: 30 }, NY)).toBe(Date.UTC(2026, 6, 1, 13, 30))
  expect(wallToMs({ y: 2026, m: 1, d: 1, h: 9, min: 30 }, NY)).toBe(Date.UTC(2026, 0, 1, 14, 30))
  // New York springs forward on 8 March 2026 at 2:00 and falls back on 1 November.
  expect(wallToMs({ y: 2026, m: 3, d: 8, h: 1, min: 59 }, NY)).toBe(Date.UTC(2026, 2, 8, 6, 59))
  expect(wallToMs({ y: 2026, m: 3, d: 8, h: 3, min: 0 }, NY)).toBe(Date.UTC(2026, 2, 8, 7, 0))
  expect(wallToMs({ y: 2026, m: 11, d: 1, h: 3, min: 0 }, NY)).toBe(Date.UTC(2026, 10, 1, 8, 0))
  // Every wall clock round-trips, away from the hour that is skipped or happens twice.
  for (const { zone } of WORLD) {
    for (const ms of [Date.UTC(2026, 0, 15, 3, 20), Date.UTC(2026, 5, 15, 22, 45), Date.UTC(2027, 9, 30, 0, 5)]) {
      expect([zone, wallToMs(wallIn(ms, zone), zone)]).toEqual([zone, ms])
    }
  }
})

it('says how many days apart two walls are', () => {
  const ms = Date.UTC(2026, 11, 31, 20, 0)
  expect(dayGap(wallIn(ms, VN), wallIn(ms, NY))).toBe(-1)
  expect(dayGap(wallIn(ms, NY), wallIn(ms, VN))).toBe(1)
  expect(dayGap(wallIn(ms, VN), wallIn(ms, 'Asia/Tokyo'))).toBe(0)
})

it('shades hours by what people are doing', () => {
  expect([0, 6, 7, 8, 9, 17, 18, 21, 22, 23].map(shadeOf)).toEqual(['night', 'night', 'awake', 'awake', 'work', 'work', 'awake', 'awake', 'night', 'night'])
})

it('finds the hours that suit everyone', () => {
  const day = wallToMs({ y: 2026, m: 12, d: 30, h: 0, min: 0 }, VN)
  const alone = dayShades([VN], day)
  expect(hourRanges(alone.map((s) => s === 'work'))).toBe('9:00–18:00')
  // Tokyo is two hours ahead: its office hours are 7–16 on a Việt Nam clock.
  expect(hourRanges(dayShades([VN, 'Asia/Tokyo'], day).map((s) => s === 'work'))).toBe('9:00–16:00')
  // With New York (12 hours behind in winter) nobody shares office hours; evenings and mornings overlap as awake.
  const far = dayShades([VN, NY], day)
  expect(far.some((s) => s === 'work')).toBe(false)
  expect(hourRanges(far.map((s) => s !== 'night'))).toBe('7:00–10:00, 19:00–22:00')
  expect(dayShades([], day)).toHaveLength(24)
})

it('writes ranges of hours', () => {
  const at = (...on: number[]) => Array.from({ length: 24 }, (_, h) => on.includes(h))
  expect(hourRanges(at())).toBe('')
  expect(hourRanges(at(9, 10, 11, 15))).toBe('9:00–12:00, 15:00–16:00')
  expect(hourRanges(at(0, 23))).toBe('0:00–1:00, 23:00–24:00')
  expect(hourRanges(Array.from({ length: 24 }, () => true))).toBe('0:00–24:00')
})

it('keeps only sound saved zones', () => {
  expect(sanitizeZones(['Asia/Tokyo', 'Asia/Tokyo', 'Mars/Olympus', 5, null, 'UTC'])).toEqual(['Asia/Tokyo', 'UTC'])
  for (const raw of [null, undefined, 'x', {}, [], ['nope']]) expect(sanitizeZones(raw)).toEqual(DEFAULT_ZONES)
  expect(sanitizeZones(WORLD.map((w) => w.zone))).toHaveLength(MAX_ZONES)
})
