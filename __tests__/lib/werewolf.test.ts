import { BUILT_IN_ROLES } from '@/lib/werewolf/built-in-roles'
import { derivePlayers } from '@/lib/werewolf/derive-game-state'
import { isGameOver, resolvedTriggers } from '@/lib/werewolf/game-over'
import { findDeathTrigger } from '@/lib/werewolf/night-queue'
import { pickTarget } from '@/lib/werewolf/pick-target'
import { getPendingDeathIds, resolveNight } from '@/lib/werewolf/resolve-night'
import { totalRoleSlots } from '@/lib/werewolf/role-bundles'
import { suggestRoles } from '@/lib/werewolf/suggest-roles'
import type { GameEvent, NightAction } from '@/lib/werewolf/types'

const roles = BUILT_IN_ROLES
const people = (map: Record<string, string>) => Object.entries(map).map(([id, role]) => ({ id, name: id, roleIds: [role] }))
let n = 0
const id = () => `e${++n}`
const act = (roleId: string, actorPlayerId: string, ...targetPlayerIds: string[]): NightAction => ({ id: id(), night: 1, roleId, actorPlayerId, targetPlayerIds, skipped: false, createdAt: 0 })
const night = (deaths: string[], linked: [string, string][] = [], no = 1): GameEvent => ({ id: id(), type: 'night_resolved', payload: { night: no, deaths, saved: [], linked, blocked: [], conversions: [], healed: [], notes: [] } })
const vote = (who: string | null, day = 1): GameEvent => ({ id: id(), type: 'day_resolved', payload: { day, eliminatedPlayerId: who, foolWinnerId: null, notes: [] } })
const shot = (playerId: string, ...targetPlayerIds: string[]): GameEvent => ({ id: id(), type: 'death_trigger_resolved', payload: { playerId, targetPlayerIds, roleId: 'role-hunter-both' } })
const override = (playerId: string, isAlive: boolean): GameEvent => ({ id: id(), type: 'manual_override', payload: { playerId, isAlive } })

describe('end of the game', () => {
  const setup = people({ wolf: 'role-wolf', hunter: 'role-hunter-both', a: 'role-villager' })
  const over = (events: GameEvent[], who = setup) => isGameOver(derivePlayers(who, roles, events), roles, events)

  it('waits for the shot of a hunter who just died', () => {
    expect(over([night(['hunter'])])).toBe(false)
    expect(over([night(['hunter']), shot('hunter', 'wolf')])).toBe(true)
    expect(over([night(['hunter']), shot('hunter')])).toBe(true)
    expect(over([night(['a'])])).toBe(true) // the hunter is alive: one wolf against one
  })
  it('ends when nobody is left, and right away when the fool is voted out', () => {
    expect(over([night(['hunter', 'a', 'wolf'])])).toBe(true)
    const event = vote('hunter')
    if (event.type === 'day_resolved') event.payload.foolWinnerId = 'hunter'
    expect(over([event])).toBe(true)
    expect(over([])).toBe(false)
  })
})

describe('lovers', () => {
  const setup = people({ wolf: 'role-wolf', hunter: 'role-hunter-both', a: 'role-villager', b: 'role-villager', c: 'role-hunter-day' })
  const dead = (events: GameEvent[]) => derivePlayers(setup, roles, events).filter((p) => !p.isAlive).map((p) => p.id)
  const link = night([], [['a', 'b']])

  it('die together, whatever killed the first one', () => {
    expect(dead([night(['a'], [['a', 'b']])])).toEqual(['a', 'b'])
    expect(dead([link, vote('a')])).toEqual(['a', 'b'])
    expect(dead([link, vote('hunter'), shot('hunter', 'b')])).toEqual(['hunter', 'a', 'b'])
    expect(dead([link, override('b', false)])).toEqual(['a', 'b'])
  })
  it('stay alive when the game master brings one back', () => {
    expect(dead([link, vote('a'), override('b', true)])).toEqual(['a'])
    expect(dead([link, vote('a'), override('b', true), night(['c'], [], 2)])).toEqual(['a', 'c'])
  })
  it('dying of grief during the day is neither a hanging nor a night death', () => {
    const events = [night([], [['a', 'c']]), vote('a')]
    const players = derivePlayers(setup, roles, events)
    expect(players.find((p) => p.id === 'c')).toMatchObject({ isAlive: false, deathNight: null, deathCause: 'link' })
    expect(findDeathTrigger(players, roles, resolvedTriggers(events))).toBeNull()
    expect(findDeathTrigger(derivePlayers(setup, roles, [vote('c')]), roles, new Set())).toEqual({ playerId: 'c', roleId: 'role-hunter-day' })
  })
})

it('tells who the witch can save', () => {
  const players = derivePlayers(people({ wolf: 'role-wolf', guard: 'role-guard', witch: 'role-witch-heal', a: 'role-villager' }), roles, [])
  expect(getPendingDeathIds(roles, players, [act('role-wolf', 'wolf', 'a')])).toEqual(['a'])
  expect(getPendingDeathIds(roles, players, [act('role-wolf', 'wolf', 'a'), act('role-guard', 'guard', 'a')])).toEqual([])
  expect(resolveNight(roles, players, [act('role-wolf', 'wolf', 'a'), act('role-witch-heal', 'witch')], 1).deaths).toEqual([])
})

it('suggests exactly one role per player, with a fair number of wolves', () => {
  for (let players = 4; players <= 24; players++) {
    const { counts } = suggestRoles(roles, players)
    expect(totalRoleSlots(counts, roles)).toBe(players)
    expect(counts['role-wolf'] * 2).toBeLessThan(players)
    expect(counts['role-villager']).toBeGreaterThan(0)
  }
  expect(suggestRoles(roles, 8).label).toBe('2 Sói · Tiên tri · Bảo vệ · Phù thủy · Thợ săn · 2 Dân thường')
})

it('picks targets by tapping', () => {
  expect([pickTarget([], 'a', 1), pickTarget(['a'], 'b', 1), pickTarget(['a'], 'a', 1), pickTarget(['a'], 'b', 2), pickTarget(['a', 'b'], 'c', 2), pickTarget([], 'a', 0)]).toEqual([['a'], ['b'], [], ['a', 'b'], ['a', 'c'], []])
})
