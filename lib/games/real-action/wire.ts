// Real Action — what the TV and the phones tell each other. Both sides keep repeating all they know, so a message that
// gets lost does no harm: the next one says the same and more.
import type { CrewSays } from './crew'
import type { GameId, Size, StarBook, Team } from './games'

export const MAX_PLAYERS = 4
export const NAME_MAX = 12
/** How many animals there are to choose from (`FACES` in look.ts). */
export const ANIMALS = 8
export const isAnimal = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < ANIMALS

/**
 * lobby: waiting for someone to choose · try: everybody shows they know the move · count: 3, 2, 1 · play ·
 * reveal: the TV measures or counts · board: who won
 */
export type Phase = 'lobby' | 'try' | 'count' | 'play' | 'reveal' | 'board'

/** What the captain can ask for, and `like`: what anybody can. */
export type Wish = { k: 'play'; game: GameId; size: Size } | { k: 'now' } | { k: 'again' } | { k: 'menu' }
  /** All games one after the other. */
  | { k: 'cup'; size: Size; teams?: boolean; /** Seven games instead of four. */ long?: boolean; /** Hành trình đồng đội: the games for everybody together, and their stars. */ trip?: boolean }
  /** So many players without a phone. */
  | { k: 'bots'; n: number }
  /** Somebody else chooses from now on. */
  | { k: 'lead'; id: string }
  /** "I would like to play this"; null: never mind. */
  | { k: 'like'; game: GameId | null }

export interface PhoneSays {
  t: 'phone'
  id: string
  name: string
  /** The animal this phone would like to be; null: any. */
  face?: number | null
  /** Which part of the evening the numbers below belong to (`TvSays.step`). */
  step: string
  ready: boolean
  /** Quấn Giấy: turns so far. Đèn Xanh Đèn Đỏ: steps. Câu Cá: fish, and how much of the next one. Rót Trà: percent of the glass. Kéo Co: what the pulls are worth. Hứng Quả: fruit lost. Bưng Phở: steps. Mochi Bảo: ms so far. Nhảy Dây: trips. Đi Dây: metres. Bơm Bóng: cm. Chuyền Bom: nothing, the TV counts. Gõ Trống: points. Nhớ Điệu: moves that were right. Ném Vòng: ducks. Ru Ngủ: how deep the baby sleeps, 0 to 100. Húc Văng, Chèo Thuyền: nothing, the TV counts. */
  turns: number
  shaky: boolean
  /** Đếm Chim: birds so far. Đèn Xanh Đèn Đỏ: how often caught. Câu Cá: what the line does (`LINES`). Rót Trà: how many degrees the pot leans. Kéo Co: the latest pull (`pullOf`). Hứng Quả: where the basket is, and how many pieces have come down (`packX`). Bưng Phở: the tray (`packTray`). Mochi Bảo: `packOrder`. Nhảy Dây: `packSkip`. Đi Dây: `packWalk`. Bơm Bóng: 1 tied up, 2 burst. Chuyền Bom: `packShakes`. Gõ Trống: `packBlow`. Nhớ Điệu: moves that were wrong. Ném Vòng: where the hand points, and how many throws (`packX`). Húc Văng: `packTilt`. Chèo Thuyền: where the phone leans (`packX`). Ru Ngủ: `packLull`. */
  count: number
  /** Finished, this many ms after the start by the phone's own clock. */
  ms: number | null
  /** The latest wish. `n` grows each time, also over a reload, so that it is granted once. */
  wish: { n: number; what: Wish } | null
  /** "Chế độ bé" (`kid.ts`). */
  kid?: boolean
  /** Grows by one each time the animal should jump, just for fun. */
  hops?: number
  bye?: true
}

export interface Seat {
  id: string
  name: string
  /** Which animal and colour. */
  face: number
  here: boolean
  points: number
  /** False for someone who came in the middle of a game. */
  playing: boolean
  ready: boolean
  /** 0 while unknown. */
  rank: number
  /** Games with rounds, once all are over: what they add up to (`scoreText`). */
  total: number | null
  bot: boolean
  kid: boolean
  /** The game this player would like to play next. */
  like: GameId | null
  /** Points in this cup, and for which team. */
  cup: number
  team: Team | null
  /** After a cup: "Mắt đại bàng"; else empty. */
  title: string
  /** Kéo Co: 0 left, 1 right. */
  side: 0 | 1
  /** What the TV has of this player, for a phone that was reloaded and is not in the round yet; else null. `down`: Hứng Quả. */
  was: { turns: number; count: number; ms: number | null; down: number } | null
}

export interface TvSays {
  t: 'tv'
  phase: Phase
  step: string
  game: GameId
  size: Size
  round: number
  rounds: number
  /** Turns or steps to do. */
  goal: number
  /** Đèn Xanh Đèn Đỏ: makes the lights (`lights`). */
  seed: number
  /** Milliseconds until the start; negative once it is running. */
  startsIn: number
  captain: string
  /** The cup: which game of how many, whether that was all, and the points of the two teams if there are any. */
  cup: { at: number; of: number; final: boolean; teams: readonly [number, number] | null; /** Hành trình đồng đội: stars so far. */ trip: number | null } | null
  /** The records of this TV, by `bestKey`, while somebody may be choosing. */
  best: Record<string, { ms: number; name: string }> | null
  /** Sổ sao đồng đội, while somebody may be choosing, and what the last game has added. */
  book: StarBook | null
  gained: number
  /** Chuyền Bom: the `n`th throw, in whose hand, whether it is there already, and how many shakes it takes. */
  bomb?: { n: number; who: string; landed: boolean; needs: number } | null
  /** Húc Văng: who is down, and how often each was bumped. */
  arena?: { id: string; out: boolean; bumps: number }[] | null
  /** Chèo Thuyền: what the boat has picked up and run into. */
  raft?: { got: number; bumps: number } | null
  /** The games of a whole crew (`crew.ts`). */
  crew?: CrewSays | null
  /** Đua Thuyền Rồng: how far the two boats are, and how many good strokes in a row. */
  boats?: readonly { m: number; row: number }[] | null
  people: Seat[]
}

/** No seat left. */
export interface Full { t: 'full' }

export type Msg = PhoneSays | TvSays | Full

export const tidyName = (raw: unknown) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '')
