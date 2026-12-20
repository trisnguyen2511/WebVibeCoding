import { FLOOR_HEAL, PERKS, TOWER_FLOORS, applyPerk, clearFloor, newRun } from '@/lib/games/doodle-duel/tower'
import {
  buildSummary,
  floorLadder,
  floorName,
  floorOpponent,
  noteTowerScreen,
  parseRecordMemo,
  perkCounts,
  perkGroup,
  perkPreview,
  perkStackTag,
  recordGain,
} from '@/lib/games/doodle-duel/tower-ux'
import { DIFFICULTIES } from '@/lib/games/doodle-duel/bot'

describe('tower ladder', () => {
  it('names floors without the "Tầng N ·" prefix', () => {
    expect(floorName(0)).toBe('Khởi động')
    expect(floorName(TOWER_FLOORS.length - 1)).toBe('TRÙM CUỐI')
  })

  it('marks cleared, next and locked floors between floors', () => {
    const run = clearFloor(clearFloor(newRun(1), 50), 50)
    const l = floorLadder(run, 'between')
    expect(l.map((s) => s.state)).toEqual(['cleared', 'cleared', 'next', 'locked', 'locked', 'locked', 'locked'])
    expect(l[l.length - 1].boss).toBe(true)
    expect(l[0].n).toBe(1)
  })

  it('marks the floor that beat you, and all floors on a win', () => {
    const run = clearFloor(newRun(1), 50)
    expect(floorLadder(run, 'lost')[1].state).toBe('failed')
    expect(floorLadder(run, 'won').every((s) => s.state === 'cleared')).toBe(true)
  })

  it('previews the next opponent with the health the battle gives it', () => {
    const o = floorOpponent(3)
    const f = TOWER_FLOORS[3]
    expect(o?.hp).toBe(Math.round(DIFFICULTIES[f.difficulty].maxHp * f.hpMul))
    expect(o?.botName).toBe(DIFFICULTIES[f.difficulty].botName)
    expect(floorOpponent(TOWER_FLOORS.length - 1)?.boss).toBe(true)
    expect(floorOpponent(TOWER_FLOORS.length)).toBeNull()
  })
})

describe('perk presentation', () => {
  it('every perk has a group', () => {
    for (const p of PERKS) expect(perkGroup(p.id)).toBeTruthy()
  })

  it('counts owned perks in pick order', () => {
    expect(perkCounts(['sharp', 'guard', 'sharp'])).toEqual([
      { id: 'sharp', count: 2 },
      { id: 'guard', count: 1 },
    ])
  })

  it('sums the build in plain words', () => {
    expect(buildSummary([])).toEqual([])
    expect(buildSummary(['sharp', 'sharp', 'guard', 'vampire'])).toEqual(['Sát thương +32%', 'Khiên đỡ thêm 1 lần', 'Hút 15% máu'])
  })

  it('shows how a stacking perk adds to the ones owned', () => {
    const run = applyPerk(newRun(1), 'quick')
    const pv = perkPreview(run, 'quick')
    expect(pv.owned).toBe(1)
    expect(pv.stack).toBe('Tổng hồi chiêu: −25% → −44%')
    expect(perkPreview(newRun(1), 'quick').stack).toBeNull()
  })

  it('shows the health change, and what is wasted at full health', () => {
    const low = { ...newRun(1), hp: 30 }
    expect(perkPreview(low, 'rest').hp).toEqual({ from: 30, to: 80, maxFrom: 100, maxTo: 100, wasted: 0 })
    expect(perkPreview(newRun(1), 'rest').hp?.wasted).toBe(50)
    expect(perkPreview(low, 'tough').hp).toEqual({ from: 30, to: 55, maxFrom: 100, maxTo: 125, wasted: 0 })
    expect(perkPreview(low, 'sharp').hp).toBeNull()
  })

  it('effect text uses the perk numbers', () => {
    expect(perkPreview(newRun(1), 'sharp').effect).toContain('15%')
    expect(perkPreview(newRun(1), 'rest').effect).toContain('50')
  })

  it('tags one-time and stacking perks', () => {
    expect(perkStackTag('chef', 0)).toBe('Chỉ lấy 1 lần')
    expect(perkStackTag('sharp', 0)).toBe('Cộng dồn')
    expect(perkStackTag('sharp', 2)).toBe('Cộng dồn · lần 3')
  })

  it('floor heal hint matches the data', () => {
    expect(clearFloor({ ...newRun(1), hp: 10 }, 10).hp).toBe(10 + FLOOR_HEAL)
  })
})

describe('tower record memo', () => {
  it('parses safely', () => {
    expect(parseRecordMemo(null)).toBeNull()
    expect(parseRecordMemo('nope')).toBeNull()
    expect(parseRecordMemo('{"seed":1}')).toBeNull()
    expect(parseRecordMemo('{"seed":1,"startBest":2,"lastSeen":3}')).toEqual({ seed: 1, startBest: 2, lastSeen: 3 })
  })

  it('a new climb starts from the previous climb\'s last seen best', () => {
    const prev = { seed: 1, startBest: 0, lastSeen: 2 }
    const m = noteTowerScreen(prev, 2, 3)
    expect(m).toEqual({ seed: 2, startBest: 2, lastSeen: 3 })
    expect(noteTowerScreen(m, 2, 4)).toEqual({ seed: 2, startBest: 2, lastSeen: 4 })
    expect(recordGain(m, 2, 4, 4)).toBe(2)
  })

  it('never claims a record with nothing remembered, for another climb, or below the best', () => {
    const m = noteTowerScreen(null, 5, 3)
    expect(recordGain(m, 5, 3, 3)).toBe(0)
    expect(recordGain({ seed: 1, startBest: 0, lastSeen: 0 }, 5, 3, 3)).toBe(0)
    expect(recordGain({ seed: 5, startBest: 0, lastSeen: 0 }, 5, 2, 4)).toBe(0)
  })
})
