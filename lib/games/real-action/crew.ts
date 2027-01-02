// Real Action — what the games for a whole crew have in common. There is one balloon, one monster, one tower for
// everybody, so the TV decides; a phone only says how it leans and when its arm last came down.

import type { MazeSays } from './maze'
import type { MimeSays } from './mime'
import type { MindSays } from './mind'
import type { Knob } from './ship'
import type { PenSays } from './sketch'

/** One phone, or a player without one. */
export interface Hand { id: string; here: boolean; kid: boolean; /** −1 left … 1 right. */ x: number; /** −1 away … 1 towards oneself, where that matters. */ y?: number; /** The latest swing, ms after the start by the phone's own clock; 0: none yet. */ at: number; /** What was tapped. */ code?: number }
/** What the phones are told. `mine`: who has to do something right now. */
export interface CrewSays { mine: string[]; act: 'dap' | 'trai' | 'phai' | null; got: number; bad: number; /** What is to be shouted, and by whom. */ orders?: { from: string; to: string; act: Knob }[]; /** Diễn Đi Đoán Nào. */ mime?: MimeSays | null; /** Mê Cung Tối: only for those who tell the way. */ maze?: MazeSays | null; /** Bút Chung. */ pen?: PenSays | null; /** Tâm Đầu Ý Hợp. */ mind?: MindSays | null }
export type Stars = 1 | 2 | 3
export interface Crew {
  tick(ms: number, hands: readonly Hand[]): void
  readonly over: boolean
  /** Less is better. */
  readonly cost: number
  readonly stars: Stars
  says(ms: number): CrewSays
  /** What a player without a phone does now. */
  bot(id: string, skill: number, ms: number): { x: number; y?: number; swing: boolean; code?: number }
}

/** News of a swing is on its way for so long at most; after that it did not happen. */
export const NEWS_MS = 420
/** Two swings so close are one. */
const ONE_MS = 180

/** Tells which swings are new. */
export class Swings {
  private last = new Map<string, number>()
  news<T extends Hand>(hands: readonly T[]): T[] {
    return hands.filter((h) => {
      const before = this.last.get(h.id) ?? 0
      if (h.at <= 0 || h.at - before < ONE_MS) return false
      this.last.set(h.id, h.at)
      return true
    })
  }
}

/** Everybody sees the TV a little late, and some TVs are very late: what somebody is always late by is not their fault. */
export class Lag {
  private seen: number[] = []
  /** So many ms after the right moment. */
  add(late: number) { if (Math.abs(late) < 420) this.seen = [...this.seen, late].slice(-7) }
  get ms() {
    if (this.seen.length < 3) return 60
    const all = this.seen.slice().sort((a, b) => a - b)
    return Math.min(240, Math.max(0, all[Math.floor(all.length / 2)]))
  }
}
