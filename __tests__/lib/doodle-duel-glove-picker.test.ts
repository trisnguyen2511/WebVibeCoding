import { emptyProfile, Profile } from '@/lib/games/doodle-duel/achievements'
import { GLOVES, getGlove } from '@/lib/games/doodle-duel/gloves'
import {
  GLOVES_SEEN_KEY,
  gloveSwatch,
  isGloveUnlocked,
  isLegendary,
  markSeen,
  nearestLocked,
  newGloveIds,
  parseSeen,
  seedSeen,
  sortGloves,
  swatchGradient,
  unlockCount,
  unlockInfo,
} from '@/lib/games/doodle-duel/glove-picker'

const profile = (patch: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), ...patch })

describe('glove picker — unlock info', () => {
  it('free gloves are always unlocked and have no unlock info', () => {
    const p = profile()
    expect(isGloveUnlocked(getGlove('arcane'), p)).toBe(true)
    expect(unlockInfo(getGlove('arcane'), p)).toBeNull()
    expect(isLegendary(getGlove('arcane'))).toBe(false)
  })

  it('legendary gloves follow the achievement list', () => {
    const moon = getGlove('moon')
    expect(isLegendary(moon)).toBe(true)
    expect(isGloveUnlocked(moon, profile())).toBe(false)
    expect(isGloveUnlocked(moon, profile({ unlocked: ['boss-hang'] }))).toBe(true)
    expect(unlockInfo(moon, profile({ unlocked: ['boss-hang'] }))).toBeNull()
  })

  it('one-shot goals read as the plain task, without the "→ mở găng" tail', () => {
    const info = unlockInfo(getGlove('moon'), profile())
    expect(info).not.toBeNull()
    expect(info?.how).toBe('Hạ Chị Hằng')
    expect(info?.progressText).toBeNull()
    expect(info?.ratio).toBe(0)
    expect(info?.achievementName).toBe('Chị Hằng Về Cung')
  })

  it('counted goals show cur/target and a 0..1 ratio', () => {
    const info = unlockInfo(getGlove('candy'), profile({ weapons: { 'keo-gay': 7 } }))
    expect(info?.progressText).toBe('7/20')
    expect(info?.ratio).toBeCloseTo(0.35)
    expect(info?.how).toBe('Vẽ Kẹo Gậy 20 lần')
  })

  it('caps progress at the target', () => {
    const info = unlockInfo(getGlove('galaxy'), profile({ perfects: 999 }))
    expect(info?.progressText).toBe('50/50')
    expect(info?.ratio).toBe(1)
  })
})

describe('glove picker — collection order & counter', () => {
  it('lists owned gloves first in catalogue order, then locked ones closest to unlocking', () => {
    const p = profile({ unlocked: ['boss-tao'], weapons: { 'keo-gay': 15 }, questsDone: 3 })
    const ids = sortGloves(GLOVES, p).map((g) => g.id)
    const owned = GLOVES.filter((g) => isGloveUnlocked(g, p)).map((g) => g.id)
    expect(ids.slice(0, owned.length)).toEqual(owned)
    const locked = ids.slice(owned.length)
    expect(locked[0]).toBe('candy') // 15/20
    expect(locked[1]).toBe('ink') // 3/15
    expect(ids).toHaveLength(GLOVES.length)
    expect(new Set(ids).size).toBe(GLOVES.length)
  })

  it('counts unlocked gloves', () => {
    const free = GLOVES.filter((g) => !g.unlock).length
    expect(unlockCount(profile())).toEqual({ open: free, total: GLOVES.length })
    expect(unlockCount(profile({ unlocked: ['boss-hang', 'candy-20'] })).open).toBe(free + 2)
  })

  it('nearestLocked picks the best partial progress, ignoring zero progress', () => {
    expect(nearestLocked(profile())).toBeNull()
    const n = nearestLocked(profile({ perfects: 40, weapons: { 'keo-gay': 2 } }))
    expect(n?.glove.id).toBe('galaxy')
    expect(n?.info.progressText).toBe('40/50')
  })
})

describe('glove picker — swatches', () => {
  it('uses the real glove colours, deduplicated', () => {
    const arcane = gloveSwatch(getGlove('arcane'))
    expect(arcane[0]).toEqual({ label: 'Thân', color: '#6D28D9' })
    expect(arcane.map((p) => p.label)).toEqual(['Thân', 'Đầu ngón', 'Khớp', 'Cổ tay'])
    // Dishwash glove: tips and cuff are the same yellow as the base.
    expect(gloveSwatch(getGlove('dishwash'))).toEqual([{ label: 'Thân', color: '#FACC15' }])
  })

  it('builds a three-band gradient (tips · base · cuff) for every glove', () => {
    for (const g of GLOVES) {
      const css = swatchGradient(g)
      expect(css.startsWith('linear-gradient(')).toBe(true)
      expect(css).toContain(g.base.color)
    }
    // No cuff (bone): falls back to knuckles / base.
    expect(swatchGradient(getGlove('bone'))).toContain('#F5F0E6')
  })
})

describe('glove picker — "mới mở" tracking', () => {
  it('uses its own storage key', () => {
    expect(GLOVES_SEEN_KEY).toBe('doodle-duel-gloves-seen-v1')
  })

  it('parses saved ids defensively', () => {
    expect(parseSeen(null)).toBeNull()
    expect(parseSeen('not json')).toEqual([])
    expect(parseSeen('{"a":1}')).toEqual([])
    expect(parseSeen('["moon","nope",3,"moon","candy"]')).toEqual(['moon', 'candy'])
  })

  it('first run seeds with what you already own, so nothing old shows as new', () => {
    const p = profile({ unlocked: ['boss-hang', 'beat-nightmare'] })
    const seeded = seedSeen(null, p)
    expect(seeded.sort()).toEqual(['jade-dragon', 'moon'])
    expect(newGloveIds(seeded, p)).toEqual([])
    expect(seedSeen(['candy'], p)).toEqual(['candy'])
  })

  it('flags owned legendary gloves not seen yet, until marked', () => {
    const p = profile({ unlocked: ['boss-hang', 'candy-20'] })
    expect(newGloveIds(null, p)).toEqual([])
    expect(newGloveIds(['moon'], p)).toEqual(['candy'])
    const next = markSeen(['moon'], 'candy')
    expect(next).toEqual(['moon', 'candy'])
    expect(markSeen(next, 'candy')).toEqual(next)
    expect(newGloveIds(next, p)).toEqual([])
  })

  it('never flags free gloves or locked ones', () => {
    expect(newGloveIds([], profile())).toEqual([])
  })
})
