import { KINDS } from '@/lib/games/ar/ghost'
import { dayId, loadStars, nightOf, saveStars, starsOfDay } from '@/lib/games/ar/ghost-nights'
import { saveBest } from '@/lib/games/ar/golf-round'
import { boastOf, newToday } from '@/lib/games/ar/today'
import { saveStars as saveDomino } from '@/lib/games/ar/domino-keep'
import { battleOf, dailyOf, saveStars as saveWar } from '@/lib/games/ar/war-campaign'
import { playNight, SKILLS } from '../helpers/ghost-player'

const now = new Date(2027, 0, 2, 9)
beforeEach(() => localStorage.clear())

test('six new things a day; each says what has come of it', () => {
  expect(newToday(now).map((n) => n.done)).toEqual([null, null, null, null, null, null])
  saveWar(battleOf('2027-01-02').id, 2)
  saveWar(dailyOf('2027-01-02').id, 1)
  saveStars(dayId(now), 3)
  saveDomino('ngay-2027-01-02', 1)
  localStorage.setItem('wv-ar-xay-nha-hom-nay', '2027-01-02 95')
  saveBest('ngay-2027-01-02-1', 3)
  expect(newToday(now).map((n) => n.done)).toEqual(['★★', '★★★', '1/3 lỗ', '1:35', '★', '★'])
  saveBest('ngay-2027-01-02-2', 2)
  saveBest('ngay-2027-01-02-3', 4)
  expect(newToday(now)[2].done).toBe('9 gậy')
  expect(boastOf(newToday(now)).split('\n')).toHaveLength(8)
  expect(boastOf(newToday(now))).toContain('⛳ Ba lỗ hôm nay: 9 gậy')
  expect(boastOf(newToday(new Date(2027, 0, 3, 9)))).not.toContain('null')
  // Tomorrow everything starts again.
  expect(newToday(new Date(2027, 0, 3, 9)).every((n) => n.done === null)).toBe(true)
})

describe('the night of the day', () => {
  const nights = Array.from({ length: 60 }, (_, i) => nightOf(dayId(new Date(2027, 0, 1 + i, 9)))!)
  test('the same for everybody, another one tomorrow, made of ghosts there are', () => {
    expect(nightOf('dem-2027-01-02')).toBe(nightOf('dem-2027-01-02'))
    expect(nightOf('dem-rubbish')).toBeNull()
    expect(new Set(nights.map((n) => JSON.stringify(n.waves))).size).toBe(60)
    expect(new Set(nights.map((n) => n.name)).size).toBe(6)
    for (const n of nights) {
      expect(n.waves).toHaveLength(4)
      for (const k of n.waves.flat()) expect(KINDS[k]).toBeDefined()
      expect(n.waves.flat()).not.toContain('con')
    }
  })
  test('somebody used to it gets through nearly all of them, a beginner through most', () => {
    const won = (skill: keyof typeof SKILLS) => nights.slice(0, 20).filter((n, i) => playNight(n, SKILLS[skill], i + 1, 1, 400).h.over === 'win').length
    const [quen, moi] = [won('quen'), won('moi')]
    if (process.env.LOOK) console.log({ quen, moi })
    expect(quen).toBeGreaterThan(17)
    expect(moi).toBeGreaterThan(7)
  })
  test('its stars are kept apart from those of the fifteen nights, and only for today', () => {
    saveStars('dem-2027-01-02', 2)
    saveStars('dem-2027-01-02', 1)
    expect(starsOfDay('dem-2027-01-02')).toBe(2)
    expect(starsOfDay('dem-2027-01-03')).toBe(0)
    expect(loadStars()).toEqual({})
  })
})
