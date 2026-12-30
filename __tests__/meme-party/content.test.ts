import { findCards } from '@/lib/meme-party/search'
import { existsSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { CARDS, MEME_PACKS, packSize } from '@/lib/meme-party/cards'
import { mcLine, verdict } from '@/lib/meme-party/mc'
import { ALL_LINES, lineOfDay, PACKS, STORIES, storyChapters } from '@/lib/meme-party/situations'

const DIR = join(process.cwd(), 'public/meme-party/cards')

describe('deck', () => {
  it('has one small picture per card and no orphan files', () => {
    for (const c of CARDS) {
      const file = join(DIR, `${c.id}.webp`)
      expect(existsSync(file) ? '' : c.id).toBe('')
      expect(statSync(file).size).toBeLessThan(120_000)
    }
    expect(readdirSync(DIR).sort()).toEqual(CARDS.map((c) => `${c.id}.webp`).sort())
  })
  it('has unique ids and lines short enough for a card', () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length)
    for (const c of CARDS) {
      expect(c.text.length).toBeGreaterThan(0)
      expect(c.text.length).toBeLessThanOrEqual(50)
    }
  })
})

describe('meme packs', () => {
  it('cover the whole deck, each big enough for a full table on its own', () => {
    expect(MEME_PACKS.reduce((sum, p) => sum + packSize(p.id), 0)).toBe(CARDS.length)
    for (const p of MEME_PACKS) {
      expect(packSize(p.id)).toBeGreaterThanOrEqual(54)
      for (const id of p.samples) expect(CARDS.find((c) => c.id === id)?.g).toBe(p.id)
    }
  })
})

describe('situations', () => {
  it('offers 10 packs without repeats', () => {
    expect(PACKS).toHaveLength(10)
    expect(new Set(PACKS.map((p) => p.id)).size).toBe(PACKS.length)
    const all = PACKS.flatMap((p) => p.lines)
    expect(new Set(all).size).toBe(all.length)
    for (const p of PACKS) expect(p.lines.length).toBeGreaterThanOrEqual(24)
    for (const line of all) expect(line.length).toBeLessThanOrEqual(140)
  })
  it('has stories that end properly at every length', () => {
    expect(STORIES).toHaveLength(10)
    expect(new Set(STORIES.map((s) => s.id)).size).toBe(STORIES.length)
    for (const s of STORIES) {
      expect(s.chapters).toHaveLength(6)
      for (const n of [4, 5, 6]) {
        const told = storyChapters(s, n)
        expect(told).toHaveLength(n)
        expect(told[n - 1]).toMatch(/^Chương cuối/)
      }
    }
  })
  it('always has something for the MC to say', () => {
    for (const seed of [0, 5, 99, -3]) expect(mcLine('show', seed)).toBeTruthy()
  })
})

describe('MC verdict', () => {
  const say = (votes: number[], duel = false) => verdict(votes, duel, 0)
  test('fits what happened', () => {
    expect(say([0, 0, 0])).toMatch(/không lá nào/)
    expect(say([2, 2, 0])).toMatch(/^Hoà! Hai bên/)
    expect(say([1, 1, 1])).toMatch(/Hoà cả đám/)
    expect(say([3, 1, 0, 0])).toMatch(/áp đảo/)
    expect(say([2, 1, 1])).toMatch(/một phiếu/)
    expect(say([5, 4], true)).toMatch(/một nụ cười/)
    expect(say([4, 2, 0, 0])).toBe(mcLine('result', 0))
  })
})

describe('finding a card', () => {
  const texts = (q: string) => findCards(q).map((c) => c.text.toLowerCase())

  it('works without accents, whole words first', () => {
    const found = texts('tien')
    expect(found[0]).toContain('tiền')
    expect(found.some((t) => t.includes('tiếng'))).toBe(true)
    expect(found.findIndex((t) => !t.includes('tiền'))).toBeGreaterThan(0)
  })
  it('takes accents seriously when they are typed', () => {
    expect(texts('tiền').length).toBeGreaterThan(0)
    expect(texts('Tiền').every((t) => t.includes('tiền'))).toBe(true)
  })
  it('finds nothing for nothing', () => {
    expect(findCards('   ')).toEqual([])
    expect(findCards('zzzz')).toEqual([])
  })
})

describe('line of the day', () => {
  it('is the same all day, and none comes back before all had their turn', () => {
    expect(lineOfDay(new Date(2026, 11, 29, 0, 1))).toEqual(lineOfDay(new Date(2026, 11, 29, 23, 59)))
    expect(lineOfDay(new Date(2026, 11, 29)).label).toBe('📅 Đề hôm nay, 29/12')
    const days = ALL_LINES.map((_, i) => lineOfDay(new Date(2026, 11, 29 + i)).text)
    expect(new Set(days).size).toBe(ALL_LINES.length)
  })
})
