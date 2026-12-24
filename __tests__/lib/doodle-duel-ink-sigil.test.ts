import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { inkSigilFrame, inkStrokeAlpha, sigilOffset } from '@/lib/games/doodle-duel/ink-sigil'
import * as fs from 'fs'
import * as path from 'path'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8')

describe('doodle-duel live ink shows as a sigil in front of the drawer (Đồ hoạ Mới)', () => {
  it('reads the way the drawer sees it: right stays right, top stays top (not mirrored)', () => {
    const f = inkSigilFrame()
    expect(sigilOffset(0.5, 0.5, f)).toEqual({ right: 0, up: 0 })
    expect(sigilOffset(0.75, 0.5, f).right).toBeGreaterThan(0)
    expect(sigilOffset(0.25, 0.5, f).right).toBeLessThan(0)
    expect(sigilOffset(0.5, 0.1, f).up).toBeGreaterThan(0)
  })

  it('the drawer’s whole screen fits between the floor and well above their head', () => {
    for (const d of [0, 3, 6, 10, 16]) {
      const f = inkSigilFrame(d)
      expect(f.centreY - f.size / 2).toBeGreaterThanOrEqual(0)
      expect(f.centreY + f.size / 2).toBeGreaterThan(2.2)
      expect(f.core).toBeLessThan(f.halo)
    }
    expect(inkSigilFrame(0).ahead).toBe(DUEL_CONFIG.ink.sigil.ahead)
  })

  it('a far player’s drawing is drawn bigger (and thicker) so it stays readable', () => {
    expect(inkSigilFrame(2).size).toBe(DUEL_CONFIG.ink.sigil.size)
    expect(inkSigilFrame(10).size).toBeGreaterThan(inkSigilFrame(4).size)
    expect(inkSigilFrame(10).halo).toBeGreaterThan(inkSigilFrame(4).halo)
  })

  it('a stroke fades out over the ink fade time, like the old card', () => {
    expect(inkStrokeAlpha(1000, 1000)).toBe(1)
    expect(inkStrokeAlpha(1000, 1000 + DUEL_CONFIG.ink.fadeMs / 2)).toBeCloseTo(0.5)
    expect(inkStrokeAlpha(1000, 1000 + DUEL_CONFIG.ink.fadeMs + 1)).toBe(0)
  })

  it('the new renderer draws the sigil and drops the card over the head; the old renderer keeps the card', () => {
    expect(read('components/games/doodle-duel/pc/scene.ts')).toMatch(/createInkSigilLayer/)
    const battle = read('components/games/doodle-duel/battle.tsx')
    expect(battle).toMatch(/inkOn=\{quick\.inkLive && !usePc\}/)
    expect(battle).toMatch(/rtRef\.current\.inkBoards = party && quickRef\.current\.inkLive \? inkBoardsRef\.current : null/)
  })
})
