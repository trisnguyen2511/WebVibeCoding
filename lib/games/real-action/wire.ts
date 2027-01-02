// Real Action — what the TV and the phones tell each other. Both sides keep repeating all they know, so a message that
// gets lost does no harm: the next one says the same and more.
import type { GameId, Size } from './games'

export const MAX_PLAYERS = 4
export const NAME_MAX = 12

/**
 * lobby: waiting for someone to choose · try: everybody shows they know the move · count: 3, 2, 1 · play ·
 * reveal: the TV measures or counts · board: who won
 */
export type Phase = 'lobby' | 'try' | 'count' | 'play' | 'reveal' | 'board'

/** What the captain can ask for. */
export type Wish = { k: 'play'; game: GameId; size: Size } | { k: 'now' } | { k: 'again' } | { k: 'menu' }

export interface PhoneSays {
  t: 'phone'
  id: string
  name: string
  /** Which part of the evening the numbers below belong to (`TvSays.step`). */
  step: string
  ready: boolean
  /** Quấn Giấy: turns so far, and when the last one was done. */
  turns: number
  shaky: boolean
  /** Đếm Chim: birds so far. */
  count: number
  /** Finished, this many ms after the start by the phone's own clock. */
  ms: number | null
  /** The captain's latest wish. `n` grows by one each time, so that it is granted once. */
  wish: { n: number; what: Wish } | null
  bye?: true
}

export interface Seat {
  id: string
  name: string
  /** 0–3: which animal and colour. */
  face: number
  here: boolean
  points: number
  /** False for someone who came in the middle of a game. */
  playing: boolean
  ready: boolean
  /** 0 while unknown. */
  rank: number
}

export interface TvSays {
  t: 'tv'
  phase: Phase
  step: string
  game: GameId
  size: Size
  round: number
  rounds: number
  /** Turns to do (Quấn Giấy). */
  goal: number
  /** Milliseconds until the start; negative once it is running. */
  startsIn: number
  captain: string
  people: Seat[]
}

/** No seat left. */
export interface Full { t: 'full' }

export type Msg = PhoneSays | TvSays | Full

export const tidyName = (raw: unknown) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '')
