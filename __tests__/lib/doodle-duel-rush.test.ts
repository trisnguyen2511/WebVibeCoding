import { BOSS_BY_ID } from '@/lib/games/doodle-duel/boss'
import {
  RUSH_HEAL_SHARE,
  RUSH_ORDER,
  emptyRushRecord,
  isRushCleared,
  newRush,
  parseRushRecord,
  recordRush,
  rushBoss,
  rushWin,
} from '@/lib/games/doodle-duel/boss-rush'

describe('doodle-duel Đại Chiến Trùm', () => {
  it('runs through every boss once, easiest first', () => {
    expect(new Set(RUSH_ORDER).size).toBe(RUSH_ORDER.length)
    for (const id of RUSH_ORDER) expect(BOSS_BY_ID[id]).toBeDefined()
    expect(BOSS_BY_ID[RUSH_ORDER[0]].stars).toBeLessThanOrEqual(BOSS_BY_ID[RUSH_ORDER[RUSH_ORDER.length - 1]].stars)
  })

  it('health carries over with some healing, capped at max', () => {
    let r = newRush()
    expect(rushBoss(r)).toBe(RUSH_ORDER[0])
    r = rushWin(r, 20, 50000)
    expect(r.stage).toBe(1)
    expect(r.hp).toBe(Math.round(20 + r.maxHp * RUSH_HEAL_SHARE))
    expect(r.timeMs).toBe(50000)
    r = rushWin(r, r.maxHp, 1000)
    expect(r.hp).toBe(r.maxHp)
  })

  it('is cleared after the last boss', () => {
    let r = newRush()
    for (let i = 0; i < RUSH_ORDER.length; i++) {
      expect(isRushCleared(r)).toBe(false)
      r = rushWin(r, 50, 30000)
    }
    expect(isRushCleared(r)).toBe(true)
  })

  it('records tries, clears, furthest stage and fastest clear', () => {
    let rec = recordRush(emptyRushRecord(), { ...newRush(), stage: 2 })
    expect(rec).toEqual({ tries: 1, clears: 0, bestStage: 2, bestMs: null })
    rec = recordRush(rec, { ...newRush(), stage: RUSH_ORDER.length, timeMs: 300000 })
    rec = recordRush(rec, { ...newRush(), stage: RUSH_ORDER.length, timeMs: 250000 })
    expect(rec).toEqual({ tries: 3, clears: 2, bestStage: RUSH_ORDER.length, bestMs: 250000 })
    expect(parseRushRecord(JSON.stringify(rec))).toEqual(rec)
    expect(parseRushRecord('nope')).toEqual(emptyRushRecord())
    expect(parseRushRecord(JSON.stringify({ tries: -3, bestStage: 99 }))).toEqual({ tries: 0, clears: 0, bestStage: RUSH_ORDER.length, bestMs: null })
  })
})
