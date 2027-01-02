// Xây Khối AR — a building site: the blocks, who is there, and how changes get in. The stage only knows this, so building
// alone and building together are the same game. The shared kinds are in room.ts.
import type { Vec3 } from './anchor'
import { hearth, ringOf, Watch } from './watch'
import { BLOCKS, HALF, HEIGHT, MAX_BLOCKS, save, type Size, type World } from './world'

/** No block. */
export const NONE = -1
/** One cell turning from one kind of block (or NONE) into another. */
export interface Change { key: number; from: number; to: number }

/** away: in the room but not in the game yet. */
export type Phase = 'away' | 'scan' | 'build'
/** Where a phone is and looks, in world space, and the cell its owner is about to fill. */
export interface Look { p: Vec3; d: Vec3; cell: number | null }
export interface Person { id: string; name: string; color: number; phase: Phase }
export interface Friend extends Person { look: Look | null }
/** dialing: not in the room yet; lost: was, and trying to get back; over: the host closed it; full: no seat left. */
export type Line = 'live' | 'dialing' | 'lost' | 'over' | 'full'

export const MAX_PEOPLE = 6
/** One colour each, told apart on any floor; only used inside the game picture and next to a name. */
export const PERSON_COLORS = ['#F59E0B', '#22C55E', '#38BDF8', '#F472B6', '#F87171', '#E5E7EB']
export const NAME_MAX = 14
export const tidyName = (raw: unknown) => (typeof raw === 'string' ? Array.from(raw.replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('') : '')

const isKey = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 4 * HALF * HALF * HEIGHT
const isKind = (v: unknown): v is number => v === NONE || (typeof v === 'number' && !!BLOCKS[v])
export const isChange = (c: Change) => isKey(c.key) && isKind(c.from) && isKind(c.to) && c.from !== c.to

/** The changes that still make sense for this world: two people may go for the same cell, the second one is too late. */
export function fitting(world: World, changes: readonly Change[]): Change[] {
  let size = world.size
  return changes.filter((c) => {
    if (!isChange(c) || (world.get(c.key) ?? NONE) !== c.from) return false
    const grows = c.from === NONE
    if (grows && size >= MAX_BLOCKS) return false
    size += grows ? 1 : c.to === NONE ? -1 : 0
    return true
  })
}

export function applied(world: World, changes: readonly Change[]): Map<number, number> {
  const next = new Map(world)
  for (const { key, to } of changes) {
    if (to === NONE) next.delete(key)
    else next.set(key, to)
  }
  return next
}

export const undone = (changes: readonly Change[]): Change[] => changes.map(({ key, from, to }) => ({ key, from: to, to: from }))

/** What turns one world into another. */
export function difference(a: World, b: World): Change[] {
  const out: Change[] = []
  a.forEach((from, key) => { if (!b.has(key)) out.push({ key, from, to: NONE }) })
  b.forEach((to, key) => {
    const from = a.get(key) ?? NONE
    if (from !== to) out.push({ key, from, to })
  })
  return out
}

/** Building alone: what you do is what happens, and it is kept on this phone. */
export class Site {
  world: World
  size: Size
  readonly code: string | null = null
  /** May change the block size, put up the sample house, clear everything. */
  readonly boss: boolean = true
  line: Line = 'live'
  /** Calling the room, and nobody has answered for a while: a wrong code, or the host is not there. */
  silent = false
  /** Everybody in the room, this phone included. Empty when alone. */
  people: Person[] = []
  /** Goes up whenever a friend moved. */
  moves = 0
  /** The night being watched through, if any. */
  watch: Watch | null = null
  private listeners = new Set<() => void>()

  constructor({ size, blocks }: { size: Size; blocks: World }) {
    this.size = size
    this.world = blocks
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb)
    return () => { this.listeners.delete(cb) }
  }

  /** Returns what was really changed. */
  edit(changes: readonly Change[]): Change[] {
    const good = fitting(this.world, changes)
    if (good.length) {
      this.world = applied(this.world, good)
      this.keep()
      this.changed()
    }
    return good
  }

  setSize(size: Size) {
    this.size = size
    this.keep()
    this.changed()
  }

  /** Night falls (or is over, for null). False: no room for a fire. Only for the boss. */
  guard(night: number | null): boolean {
    const fire = night === null ? null : hearth(this.world)
    if (night !== null && !fire) return false
    this.watch = night === null || !fire ? null : new Watch(night, fire, ringOf(this.size), Math.random, Math.max(1, this.people.filter((p) => p.phase === 'build').length))
    return true
  }

  /** This phone hit one of them: for whoever works out the night. */
  hit(id: number): void
  hit() { /* it is worked out right here */ }

  /** What this phone is doing; called every frame. */
  see(phase: Phase, look: Look | null): void
  see() { /* nobody to tell */ }

  friends(): Friend[] { return [] }

  close() { this.listeners.clear() }

  protected keep() { save({ size: this.size, blocks: this.world }) }
  protected changed() { for (const cb of Array.from(this.listeners)) cb() }
}
