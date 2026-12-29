// Shared types: room document (server only), commands, and the view each screen receives.

/**
 * LOBBY → (DEAL → PICK → SHOW → VOTE → RESULT) × rounds → FINAL
 * DEAL: everyone reads their cards. PICK: situation is up, choose and lock. SHOW: phones up in the air.
 */
export type Phase = 'LOBBY' | 'DEAL' | 'PICK' | 'SHOW' | 'VOTE' | 'RESULT' | 'FINAL'

export const MIN_PLAYERS = 2
/** The machine at the table: a member with this id, no phone and no vote. */
export const BOT_ID = 'bot'
export const MAX_PLAYERS = 8
export const MIN_HAND = 2
export const MAX_HAND = 12
export const MIN_ROUNDS = 1
export const MAX_ROUNDS = 20
export const MAX_NAME = 18
export const MAX_CUSTOM_LENGTH = 160
export const MAX_CUSTOM_EACH = 3
export const MAX_STARS = 5

/** A rule that changes for one round, see twists.ts. */
export type Twist = 'pass' | 'rush' | 'reverse' | 'mask' | 'mix' | 'final'

/** Cards per match a player may write a new line for, and how long it can be. */
export const MAX_EDITS = 2
export const MAX_CAPTION = 60

export interface Settings {
  rounds: number
  /** Cards per person. Small meme packs with a full table can give fewer, see largestHand(). */
  handSize: number
  /** Meme packs the cards are dealt from. */
  memes: string[]
  mode: 'packs' | 'story'
  packs: string[]
  storyId: string
  /** Surprise rounds and a final worth two cups. */
  twists: boolean
  /** A machine sits in and plays any card, see BOT_ID. */
  bot: boolean
}

export interface Situation {
  id: string
  text: string
  /** Pack or story it comes from, or who wrote it. */
  label: string
}

export interface Member {
  id: string
  name: string
  avatar: string
  joinOrder: number
  /** sha256 of the secret session token — never leaves the server. Empty once the person has left. */
  tokenHash: string
  lastSeen: number
  left: boolean
}

export interface Vote {
  target: string
  /** 1 in a normal vote; 1–5 laughs when only two people play. */
  weight: number
}

export interface Round {
  index: number
  situation: Situation
  players: string[]
  /** Kept from round to round: the card you play is gone, the rest stays in your hand. */
  hands: Record<string, string[]>
  /** Everybody got a new hand for this round. */
  fresh?: boolean
  twist?: Twist
  /** Times the owner asked for another situation. */
  rerolls?: number
  /** Who has finished the current phase (ready / done laughing). */
  done: Record<string, boolean>
  /** plain: played without the line under the picture. text: the player's own line instead of the printed one. bet: all in.
   *  words: in a "mix" round, whose line ended up under this picture. wrote: they had written one of their own before it was taken away. */
  locks: Record<string, { card: string; ms: number; plain?: boolean; text?: string; bet?: boolean; words?: string; wrote?: boolean }>
  /** Two people at the table: rate the other one instead of voting. */
  duel: boolean
  votes: Record<string, Vote>
  /** In a duel with the machine sitting in: what each of the two thinks of its card. */
  machine?: Record<string, number>
}

export interface PlayedRound {
  index: number
  situation: Situation
  entries: { playerId: string; card: string; votes: number; ms: number; plain?: boolean; text?: string; bet?: boolean; words?: string; wrote?: boolean }[]
  votes: Record<string, Vote>
  winners: string[]
  duel: boolean
  twist?: Twist
}

export interface CustomLine {
  id: string
  by: string
  text: string
  /** Written between two rounds by whoever was last: goes straight into the next one. */
  next?: boolean
}

export interface RoomState {
  v: 2
  id: string
  code: string
  version: number
  phase: Phase
  phaseAt: number
  ownerId: string
  members: Record<string, Member>
  settings: Settings
  custom: CustomLine[]
  round: Round | null
  history: PlayedRound[]
  /** Situations already played and cards already dealt in this room, kept across rematches. */
  usedLines: string[]
  dealt: string[]
  swapped: Record<string, boolean>
  /** Matches started in this room. */
  match?: number
  /** Who was last told to hurry up in this phase, and by whom. */
  nudges?: Record<string, { by: string; at: number }>
  /** Matches won in this room, kept across rematches. */
  crowns?: Record<string, number>
  /** What the last one on the table has to do. `n` counts the spins. */
  dare?: { id: string; text: string; n: number } | null
}

export type Command =
  | { type: 'SETTINGS'; settings: Partial<Settings> }
  | { type: 'ADD_LINE'; text: string }
  | { type: 'REMOVE_LINE'; id: string }
  | { type: 'START' }
  | { type: 'SWAP'; round: number }
  | { type: 'DONE'; round: number; phase: 'DEAL' | 'SHOW' }
  | { type: 'LOCK'; round: number; card: string; plain?: boolean; text?: string; bet?: boolean; situation?: string }
  | { type: 'UNLOCK'; round: number }
  | { type: 'VOTE'; round: number; target: string; weight?: number }
  /** Owner: go on without waiting for the rest. */
  | { type: 'NEXT'; round: number; phase: Phase }
  | { type: 'END' }
  /** Owner, at the end: spin for a dare. `n`: spins so far, so a tap that is sent twice counts once. Same for REROLL. */
  | { type: 'DARE'; n?: number }
  | { type: 'AGAIN' }
  /** Owner: this situation falls flat, give us another. */
  | { type: 'REROLL'; round: number; n?: number }
  | { type: 'KICK'; id: string }
  /** Tell someone who is still busy to hurry up. */
  | { type: 'NUDGE'; id: string }
  | { type: 'LEAVE' }

export interface GameError {
  code: string
  message: string
  status: number
}

export interface MemberView {
  id: string
  name: string
  avatar: string
  online: boolean
  owner: boolean
  /** Matches won in this room. */
  crowns: number
  /** In the round being played (late joiners wait for the next deal). */
  playing: boolean
  /** Has finished what this phase asks for. */
  done: boolean
}

export interface ScoreRow {
  id: string
  name: string
  avatar: string
  /** Cups: one per round won, two for the final. */
  wins: number
  votes: number
  rank: number
}

export interface EntryView {
  /** In a masked round a stand-in made from the card, until the result. */
  playerId: string
  name: string
  avatar: string
  card: string
  /** Shown as a picture only. */
  plain: boolean
  /** The player's own line, null = the printed one. */
  text: string | null
  /** The line came from this other player ("mix" rounds). */
  words: string | null
  votes: number
  /** Names of the people who voted for it. */
  voters: string[]
  winner: boolean
  /** Went all in. Told only with the result. */
  bet: boolean
  /** Cups this round brought, or cost. */
  cups: number
}

export interface PlayedView {
  index: number
  situation: Situation
  entries: EntryView[]
  duel: boolean
  twist: Twist | null
}

export interface Award {
  icon: string
  title: string
  /** Who gets it. */
  ids: string[]
  name: string
  text: string
  card?: string
}

export interface RoundView {
  index: number
  total: number
  /** Cards each person holds. */
  handSize: number
  /** New hands this round, instead of what was left in them. */
  fresh: boolean
  twist: Twist | null
  rerolls: number
  /** Null while people are still reading their cards. */
  situation: Situation | null
  duel: boolean
  /** Cards on the table, from SHOW on. Votes stay at 0 until RESULT. */
  entries: EntryView[]
}

export interface MyView {
  id: string
  owner: boolean
  playing: boolean
  hand: string[]
  /** Whose cards these were, in a round where hands are passed on. */
  from: string | null
  locked: string | null
  /** The locked card is played without its line. */
  plain: boolean
  text: string | null
  /** Own lines this player may still write in this match. */
  edits: number
  /** Someone is waiting for you. `at` tells one nudge from the next. */
  nudge: { name: string; at: number } | null
  done: boolean
  canSwap: boolean
  canReroll: boolean
  /** All in: once per match. */
  canBet: boolean
  bet: boolean
  vote: Vote | null
  /** Cards already rated in a duel. */
  rated: string[]
  lines: CustomLine[]
}

export interface RoomView {
  code: string
  version: number
  phase: Phase
  /** How long this phase has been running, so clients need no shared clock. */
  phaseMs: number
  settings: Settings
  customCount: number
  members: MemberView[]
  me: MyView | null
  round: RoundView | null
  scores: ScoreRow[]
  /** Whether there is a last place to spin a dare for, and the dare. */
  canDare: boolean
  /** Between rounds: the player at the bottom gets to write the next situation. */
  asker: { id: string; name: string; avatar: string; ready: boolean } | null
  dare: { name: string; avatar: string; text: string; n: number } | null
  /** The latest winner has won this many rounds in a row. */
  streak: { name: string; n: number } | null
  /** Tells one match in this room from the next. */
  match: number
  history: PlayedView[]
  awards: Award[]
}
