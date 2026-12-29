// The rules, with no I/O: (state, command) → next state. Clock and randomness come in through `ctx`.
import { cardById, deckOf, largestHand, MEME_IDS } from './cards'
import { AVATARS, DARES } from './mc'
import { activeMembers, hasPlayed, scoreboard } from './score'
import { cut } from './text'
import { PACKS, PACK_IDS, STORIES, storyById, storyChapters, totalRounds } from './situations'
import { twistFor } from './twists'
import {
  BOT_ID, MAX_CAPTION, MAX_CUSTOM_EACH, MAX_CUSTOM_LENGTH, MAX_EDITS, MAX_HAND, MAX_NAME, MAX_PLAYERS, MAX_ROUNDS, MAX_STARS, MIN_HAND, MIN_PLAYERS, MIN_ROUNDS,
  type Command, type GameError, type Member, type Phase, type PlayedRound, type RoomState, type RoomView, type Round, type Settings, type Situation,
} from './types'

export { activeMembers }

export interface Ctx {
  now: number
  rng: () => number
}

export type Outcome = { ok: true; state: RoomState } | { ok: false; error: GameError }

/** Phones poll every couple of seconds; one that has been silent this long is shown as offline. */
export const OFFLINE_MS = 25_000
/** A silent owner hands the room over, so a dead phone never blocks the table. */
export const OWNER_GONE_MS = 60_000
/** One nudge per person per this long, whoever sends it. */
export const NUDGE_MS = 4_000

const fail = (code: string, message: string, status = 409): Outcome => ({ ok: false, error: { code, message, status } })
/** Rooms opened before a setting existed get its default. */
export const fullSettings = (s: Partial<Settings>): Settings => ({ ...defaultSettings(), ...s })
const clone = (s: RoomState): RoomState => ({ ...(JSON.parse(JSON.stringify(s)) as RoomState), settings: fullSettings(s.settings) })

export const cleanText = (raw: string, max: number) => cut(raw.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim(), max).trim()
const sameName = (a: string, b: string) => a.normalize('NFC').toLocaleLowerCase('vi') === b.normalize('NFC').toLocaleLowerCase('vi')

export const isOnline = (m: Member, now: number) => !m.left && (m.id === BOT_ID || now - m.lastSeen < OFFLINE_MS)
const humans = (s: RoomState) => activeMembers(s).filter((m) => m.id !== BOT_ID)

export const defaultSettings = (): Settings => ({ rounds: 5, handSize: 6, memes: [...MEME_IDS], mode: 'packs', packs: [...PACK_IDS], storyId: STORIES[0].id, twists: true, bot: false })

export function createRoom(p: { id: string; code: string; memberId: string; name: string; avatar: string; tokenHash: string; now: number }): Outcome {
  const name = cleanText(p.name, MAX_NAME)
  if (!name) return fail('bad_name', 'Nhập tên của bạn đã', 400)
  return {
    ok: true,
    state: {
      v: 2, id: p.id, code: p.code, version: 1, phase: 'LOBBY', phaseAt: p.now, ownerId: p.memberId,
      members: { [p.memberId]: { id: p.memberId, name, avatar: p.avatar, joinOrder: 1, tokenHash: p.tokenHash, lastSeen: p.now, left: false } },
      settings: defaultSettings(), custom: [], round: null, history: [], usedLines: [], dealt: [], swapped: {},
    },
  }
}

/**
 * Joining works at any time; someone arriving mid-round plays from the next deal.
 * Using the name of a player who has left or gone silent takes that seat back, score included.
 */
export function joinRoom(prev: RoomState, p: { memberId: string; name: string; avatar: string; tokenHash: string; now: number }): Outcome & { memberId?: string } {
  const name = cleanText(p.name, MAX_NAME)
  if (!name) return fail('bad_name', 'Nhập tên của bạn đã', 400)
  const s = clone(prev)
  const same = Object.values(s.members).find((m) => sameName(m.name, name))
  if (same && isOnline(same, p.now)) return fail('name_taken', `Trong phòng đã có "${same.name}", chọn tên khác nha`)
  if (same?.id === BOT_ID) return fail('name_taken', 'Tên này của máy rồi, chọn tên khác nha')
  // People come before the machine, but nobody is sent away in the middle of a match.
  const machine = !!s.members[BOT_ID] && !s.members[BOT_ID].left
  if (machine && (!same || same.left) && (s.phase === 'LOBBY' || s.phase === 'FINAL') && activeMembers(s).length >= MAX_PLAYERS) seatBot(s, false)
  const full = activeMembers(s).length >= MAX_PLAYERS
  if (full && machine && (!same || same.left) && s.phase !== 'LOBBY' && s.phase !== 'FINAL') return fail('room_full', 'Hết chỗ rồi. Nhờ chủ phòng mời Máy Đánh Đại ra là bạn vô được')
  if (same) {
    if (same.left && full) return fail('room_full', `Phòng đủ ${MAX_PLAYERS} người rồi. Bạn vẫn mở được màn hình khán giả.`)
    Object.assign(same, { tokenHash: p.tokenHash, lastSeen: p.now, left: false, avatar: p.avatar })
    s.version++
    return { ok: true, state: s, memberId: same.id }
  }
  if (full) return fail('room_full', `Phòng đủ ${MAX_PLAYERS} người rồi. Bạn vẫn mở được màn hình khán giả.`)
  const joinOrder = Math.max(0, ...Object.values(s.members).map((m) => m.joinOrder)) + 1
  // Two people with the same face are hard to tell apart on the TV: the later one gets a free face.
  const taken = new Set(activeMembers(s).map((m) => m.avatar))
  const free = AVATARS.filter((a) => !taken.has(a))
  const avatar = taken.has(p.avatar) && free.length ? free[joinOrder % free.length] : p.avatar
  s.members[p.memberId] = { id: p.memberId, name, avatar, joinOrder, tokenHash: p.tokenHash, lastSeen: p.now, left: false }
  s.version++
  return { ok: true, state: s, memberId: p.memberId }
}

/** Marks someone as seen, and passes the room on when its owner has been silent too long. Returns the same object if nothing changed. */
export function touch(prev: RoomState, memberId: string | null, now: number, everyMs: number): RoomState {
  const me = memberId ? prev.members[memberId] : undefined
  const seen = !!me && !me.left && now - me.lastSeen >= everyMs
  const owner = prev.members[prev.ownerId]
  const ownerGone = !owner || owner.left || (now - owner.lastSeen >= OWNER_GONE_MS && owner.id !== memberId)
  const heir = ownerGone ? humans(prev).find((m) => m.id !== prev.ownerId && (m.id === memberId || isOnline(m, now))) : undefined
  if (!seen && !heir) return prev
  const s = clone(prev)
  if (seen && memberId) s.members[memberId].lastSeen = now
  if (heir) {
    s.ownerId = heir.id
    s.version++
  }
  return s
}

// ── Dealing ─────────────────────────────────────────────────────────────────

const pickOne = <T,>(list: T[], rng: () => number): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]

function shuffle<T>(list: T[], rng: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Deals cards nobody in this room has seen yet; once the deck runs dry it is reshuffled, minus the cards still in hands. */
function dealHand(s: RoomState, inHands: Set<string>, size: number, rng: () => number): string[] {
  const deck = deckOf(s.settings.memes)
  // Go round the chosen packs, so a hand is a mix of them whatever its size.
  const packs = shuffle(s.settings.memes, rng)
  const hand: string[] = []
  for (let i = 0; i < size; i++) {
    let fresh = deck.filter((c) => !inHands.has(c.id) && !s.dealt.includes(c.id))
    if (fresh.length === 0) {
      s.dealt = []
      fresh = deck.filter((c) => !inHands.has(c.id))
    }
    const sameGroup = fresh.filter((c) => c.g === packs[i % packs.length])
    if (!fresh.length) break
    const card = pickOne(sameGroup.length ? sameGroup : fresh, rng)
    hand.push(card.id)
    inHands.add(card.id)
    s.dealt.push(card.id)
  }
  return shuffle(hand, rng)
}

function nextSituation(s: RoomState, index: number, rng: () => number): Situation {
  if (s.settings.mode === 'story') {
    const story = storyById(s.settings.storyId) ?? STORIES[0]
    return { id: `story:${story.id}:${index}`, text: storyChapters(story, s.settings.rounds)[index], label: `${story.icon} ${story.name}` }
  }
  // What the group wrote about itself always comes first: it is the funniest.
  const own = s.custom.filter((c) => !s.usedLines.includes(c.id))
  if (own.length) {
    const line = own.find((c) => c.next) ?? pickOne(own, rng)
    s.usedLines.push(line.id)
    return { id: line.id, text: line.text, label: line.next ? `🥄 ${s.members[line.by]?.name ?? 'Ai đó'} ra đề` : `✍️ ${s.members[line.by]?.name ?? 'Ai đó'} viết` }
  }
  const packs = PACKS.filter((p) => s.settings.packs.includes(p.id))
  const all = (packs.length ? packs : PACKS).flatMap((p) => p.lines.map((text, i) => ({ id: `${p.id}:${i}`, text, label: `${p.icon} ${p.name}` })))
  let fresh = all.filter((x) => !s.usedLines.includes(x.id))
  if (!fresh.length) {
    s.usedLines = s.usedLines.filter((id) => !all.some((x) => x.id === id))
    fresh = all
  }
  // Take the pack first, so every chosen pack gets its turn whatever its size.
  const lastLabel = s.history[s.history.length - 1]?.situation.label
  const labels = Array.from(new Set(fresh.map((x) => x.label)))
  const others = labels.filter((l) => l !== lastLabel)
  const label = pickOne(others.length ? others : labels, rng)
  const line = pickOne(fresh.filter((x) => x.label === label), rng)
  s.usedLines.push(line.id)
  return line
}

export const MAX_REROLLS = 2
/** Before anyone has locked a card. A story has to be told as written, and what a friend wrote stays. */
export const canReroll = (s: RoomState) =>
  !!s.round && s.phase === 'PICK' && s.settings.mode === 'packs' && (s.round.rerolls ?? 0) < MAX_REROLLS && !Object.keys(s.round.locks).length && !s.round.situation.id.startsWith('own:')

function startRound(s: RoomState, index: number, ctx: Ctx) {
  const players = activeMembers(s).map((m) => m.id)
  const before = s.round
  // The card played last round is gone. A round that is dealt again never got to show its cards, so those stay.
  const played = before && before.index !== index ? before.locks : {}
  const hands: Record<string, string[]> = {}
  for (const id of players) {
    const kept = before?.hands[id]?.filter((c) => c !== played[id]?.card)
    if (kept) hands[id] = kept
  }
  // Once somebody runs out, everybody gets a new hand, so nobody plays on with more to choose from.
  const kept = Object.values(hands)
  const fresh = !kept.length || kept.some((h) => !h.length)
  const inHands = new Set(fresh ? [] : kept.flat())
  const waiting = players.filter((id) => fresh || !hands[id])
  // A late arrival gets as many cards as the others still have.
  const size = fresh
    ? Math.min(s.settings.handSize, largestHand(s.settings.memes, players.length))
    : Math.min(Math.max(...kept.map((h) => h.length)), Math.max(1, Math.floor((deckOf(s.settings.memes).length - inHands.size) / Math.max(1, waiting.length))))
  for (const id of waiting) hands[id] = dealHand(s, inHands, size, ctx.rng)
  // Dealt again halfway: the round stays what it was, but hands are not passed on a second time.
  const again = before?.index === index
  // So does its situation, unless whoever wrote it is the one who left.
  const keep = again && (!before.situation.id.startsWith('own:') || s.custom.some((c) => c.id === before.situation.id))
  const twist = !s.settings.twists ? undefined
    : again ? (before.twist === 'pass' || (before.twist === 'mask' && players.length < 3) ? undefined : before.twist)
    : twistFor({ index, total: totalRounds(s.settings), used: s.history.map((h) => h.twist), fresh, players: players.length, rng: ctx.rng })
  if (twist === 'pass') {
    const old = players.map((id) => hands[id])
    players.forEach((id, i) => { hands[id] = old[(i + players.length - 1) % players.length] })
  }
  s.round = { index, situation: keep ? before.situation : nextSituation(s, index, ctx.rng), players, hands, fresh, ...(twist && { twist }), done: {}, locks: {}, duel: false, votes: {} }
  go(s, 'DEAL', ctx)
}

function go(s: RoomState, phase: Phase, ctx: Ctx) {
  s.phase = phase
  s.phaseAt = ctx.now
  s.nudges = {}
  if (s.round) s.round.done = {}
}

// ── Finishing a phase ───────────────────────────────────────────────────────

const present = (s: RoomState, r: Round) => r.players.filter((id) => !s.members[id]?.left)
/** Cards on the table stay there even if their owner goes home. */
const onTable = (r: Round) => r.players.filter((id) => r.locks[id])

/** Who can vote: everyone in the round who has at least one card other than their own to vote for. */
export const voters = (s: RoomState, r: Round) => present(s, r).filter((id) => id !== BOT_ID && onTable(r).some((other) => other !== id))

export function finished(s: RoomState, id: string): boolean {
  const r = s.round
  if (!r) return false
  if (id === BOT_ID) return r.players.includes(id)
  if (s.phase === 'PICK') return !!r.locks[id]
  if (s.phase === 'VOTE') return (!!r.votes[id] && (!r.duel || !r.locks[BOT_ID] || !!r.machine?.[id])) || !voters(s, r).includes(id)
  return !!r.done[id]
}

/** Whether the line under a played card was thought up by its owner. */
export const wroteOwn = (e: PlayedRound['entries'][number]) => (e.words ? !!e.wrote : !!e.text)

/** How many cards with a line of their own this player may still play. Only cards that were shown count. */
export const editsLeft = (s: RoomState, id: string) => Math.max(0, MAX_EDITS - s.history.filter((h) => h.entries.some((e) => e.playerId === id && wroteOwn(e))).length)

/** All in: once per match, and only where rules may bend. */
export const canBet = (s: RoomState, id: string) => s.settings.twists !== false && totalRounds(s.settings) > 1 && !s.history.some((h) => h.entries.some((e) => e.playerId === id && e.bet))

/** In a masked round cards go by their own name until the votes are in. */
export const isMasked = (s: RoomState) => s.round?.twist === 'mask' && (s.phase === 'SHOW' || s.phase === 'VOTE')
export const maskId = (card: string) => `mask:${card}`

/** The average of the two, rounded down: when in doubt, people win. */
const machineScore = (r: Round) => {
  const given = Object.values(r.machine ?? {})
  return given.length ? Math.floor(given.reduce((a, b) => a + b, 0) / given.length) : 0
}

function toResult(s: RoomState, ctx: Ctx) {
  const r = s.round as Round
  const entries = onTable(r).map((id) => ({
    playerId: id,
    card: r.locks[id].card,
    ...(r.locks[id].plain && { plain: true }),
    ...(r.locks[id].text && { text: r.locks[id].text }),
    ...(r.locks[id].bet && { bet: true }),
    ...(r.locks[id].words && { words: r.locks[id].words, wrote: !!r.locks[id].wrote }),
    ms: r.locks[id].ms,
    votes: r.duel && id === BOT_ID ? machineScore(r) : Object.values(r.votes).reduce((sum, v) => sum + (v.target === id ? v.weight : 0), 0),
  }))
  const best = Math.max(0, ...entries.map((e) => e.votes))
  const played: PlayedRound = {
    index: r.index, situation: r.situation, entries, votes: r.votes, duel: r.duel, ...(r.twist && { twist: r.twist }),
    winners: best > 0 ? entries.filter((e) => e.votes === best).map((e) => e.playerId) : [],
  }
  s.history.push(played)
  go(s, 'RESULT', ctx)
}

/** Every picture gets the line of another card on the table. */
function mixLines(r: Round, rng: () => number) {
  const table = onTable(r)
  const lines = table.map((id) => r.locks[id].text ?? cardById(r.locks[id].card)?.text ?? '')
  const shift = 1 + Math.min(table.length - 2, Math.floor(rng() * (table.length - 1)))
  table.forEach((id, i) => {
    const from = (i + shift) % table.length
    const { card, ms, bet, text } = r.locks[id]
    r.locks[id] = { card, ms, ...(bet && { bet }), ...(text && { wrote: true }), text: lines[from], words: table[from] }
  })
}

/** Moves on from the current phase. `force` = the owner does not want to wait for the rest. */
function advance(s: RoomState, ctx: Ctx, force: boolean): GameError | null {
  const r = s.round
  if (!r) return null
  if (s.phase === 'RESULT') {
    if (!force) return null
    if (r.index + 1 >= totalRounds(s.settings)) crown(s, ctx)
    else startRound(s, r.index + 1, ctx)
    return null
  }
  const everyone = s.phase === 'VOTE' ? voters(s, r) : present(s, r)
  if (!force && !everyone.every((id) => finished(s, id))) return null
  if (s.phase === 'DEAL') go(s, 'PICK', ctx)
  else if (s.phase === 'PICK') {
    // The machine does not think: any card will do.
    const cards = present(s, r).includes(BOT_ID) ? r.hands[BOT_ID] : []
    if (cards.length) r.locks[BOT_ID] = { card: pickOne(cards, ctx.rng), ms: 0 }
    if (onTable(r).length < 2) return force ? { code: 'need_cards', message: 'Cần ít nhất 2 người chốt bài', status: 409 } : null
    if (r.twist === 'mix') mixLines(r, ctx.rng)
    go(s, 'SHOW', ctx)
  } else if (s.phase === 'SHOW') {
    const table = onTable(r)
    const v = voters(s, r)
    // One vote each could never give one of two people a win of their own.
    r.duel = v.length === 2 && table.filter((id) => id !== BOT_ID).length === 2 && v.every((id) => table.includes(id))
    if (v.length === 0) toResult(s, ctx)
    else go(s, 'VOTE', ctx)
  } else if (s.phase === 'VOTE') toResult(s, ctx)
  return null
}

function dropMember(s: RoomState, id: string, ctx: Ctx) {
  const m = s.members[id]
  m.left = true
  m.tokenHash = ''
  s.custom = s.custom.filter((c) => c.by !== id)
  const rest = humans(s)
  if (s.ownerId === id && rest.length) s.ownerId = (rest.find((x) => isOnline(x, ctx.now)) ?? rest[0]).id
  if (s.phase === 'LOBBY' || s.phase === 'FINAL') return
  if (rest.length < MIN_PLAYERS) return finish(s, ctx)
  const r = s.round
  // Too few hands left in this round, but others are waiting to play: deal it again for everybody here.
  if (r && (s.phase === 'DEAL' || s.phase === 'PICK') && new Set([...present(s, r), ...onTable(r)].filter((x) => x !== BOT_ID)).size < MIN_PLAYERS) return startRound(s, r.index, ctx)
  if (s.phase !== 'RESULT') advance(s, ctx, false)
}

/** The match is over: whoever is on top gets a crown that stays with the room. */
function crown(s: RoomState, ctx: Ctx) {
  s.crowns = { ...s.crowns }
  for (const row of scoreboard(s)) if (row.rank === 1 && row.wins > 0) s.crowns[row.id] = (s.crowns[row.id] ?? 0) + 1
  s.dare = null
  go(s, 'FINAL', ctx)
}

function finish(s: RoomState, ctx: Ctx) {
  s.round = null
  if (s.history.length) crown(s, ctx)
  else go(s, 'LOBBY', ctx)
}

/** People at the bottom of the table. Nobody, when everyone is level. */
const lastOnes = (s: RoomState) => {
  const rows = scoreboard(s).filter((r) => r.id !== BOT_ID && !s.members[r.id].left && hasPlayed(s.history, r.id))
  const worst = Math.max(0, ...rows.map((r) => r.rank))
  return rows.some((r) => r.rank < worst) ? rows.filter((r) => r.rank === worst).map((r) => r.id) : []
}
/** Between two rounds the player at the bottom may write the next situation. One of them, if several are level: they take turns. */
export function askerOf(s: RoomState): RoomView['asker'] {
  if (s.phase !== 'RESULT' || !s.round || s.round.index + 1 >= totalRounds(s.settings) || s.settings.mode !== 'packs') return null
  // Once it is written it stays theirs, whoever is last after people come and go.
  const written = s.custom.find((c) => c.next && !s.usedLines.includes(c.id))
  const last = lastOnes(s)
  const m = s.members[written?.by ?? last[s.round.index % Math.max(1, last.length)]]
  return m ? { id: m.id, name: m.name, avatar: m.avatar, ready: !!written } : null
}
export const canDare = (s: RoomState) => s.phase === 'FINAL' && lastOnes(s).length > 0

const clampInt = (n: unknown, min: number, max: number, old: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : old)

/** Gives the machine a seat, or takes it away. Only between matches. */
function seatBot(s: RoomState, on: boolean) {
  const here = !!s.members[BOT_ID] && !s.members[BOT_ID].left
  if (on && !here && activeMembers(s).length < MAX_PLAYERS) {
    const joinOrder = Math.max(0, ...Object.values(s.members).map((m) => m.joinOrder)) + 1
    const taken = activeMembers(s).some((m) => sameName(m.name, 'Máy Đánh Đại'))
    s.members[BOT_ID] = { id: BOT_ID, name: taken ? 'Máy Đánh Đại Xịn' : 'Máy Đánh Đại', avatar: '🤖', joinOrder, tokenHash: '', lastSeen: 0, left: false }
  } else if (!on && s.members[BOT_ID]) {
    // The album of a match that is over still needs its name.
    if (s.phase === 'LOBBY') delete s.members[BOT_ID]
    else s.members[BOT_ID].left = true
  }
  s.settings.bot = !!s.members[BOT_ID] && !s.members[BOT_ID].left
}

function mergeSettings(old: Settings, raw: Partial<Settings>): Settings {
  const next = { ...old }
  next.rounds = clampInt(raw.rounds, MIN_ROUNDS, MAX_ROUNDS, old.rounds)
  next.handSize = clampInt(raw.handSize, MIN_HAND, MAX_HAND, old.handSize)
  if (Array.isArray(raw.memes)) {
    const memes = MEME_IDS.filter((id) => raw.memes?.includes(id))
    if (memes.length) next.memes = memes
  }
  if (typeof raw.twists === 'boolean') next.twists = raw.twists
  if (typeof raw.bot === 'boolean') next.bot = raw.bot
  if (raw.mode === 'packs' || raw.mode === 'story') next.mode = raw.mode
  if (Array.isArray(raw.packs)) {
    const packs = PACK_IDS.filter((id) => raw.packs?.includes(id))
    if (packs.length) next.packs = packs
  }
  if (typeof raw.storyId === 'string' && storyById(raw.storyId)) next.storyId = raw.storyId
  return next
}

export function applyCommand(prev: RoomState, memberId: string, cmd: Command, ctx: Ctx): Outcome {
  const member = prev.members[memberId]
  if (!member || member.left) return fail('forbidden', 'Bạn không còn trong phòng này', 403)
  const s = clone(prev)
  const owner = s.ownerId === memberId
  const r = s.round
  const onlyOwner = () => fail('not_owner', 'Chỉ chủ phòng làm được việc này', 403)
  const saved = (): Outcome => {
    s.version = prev.version + 1
    return { ok: true, state: s }
  }
  /** A tap that arrives after the table has moved on is not an error, it just no longer matters. */
  const late = (): Outcome => ({ ok: true, state: prev })

  switch (cmd.type) {
    case 'SETTINGS':
      if (!owner) return onlyOwner()
      if (s.phase !== 'LOBBY') return late()
      s.settings = mergeSettings(s.settings, cmd.settings)
      seatBot(s, s.settings.bot)
      return saved()

    case 'ADD_LINE': {
      const text = cleanText(cmd.text, MAX_CUSTOM_LENGTH)
      if (text.length < 5) return fail('too_short', 'Viết dài hơn chút nữa nha', 400)
      const asker = askerOf(s)
      if (asker?.id === memberId && !asker.ready) {
        s.custom.push({ id: `own:${s.version}`, by: memberId, text, next: true })
        return saved()
      }
      if (s.phase !== 'LOBBY') return s.custom.some((c) => c.by === memberId && c.text === text) ? late() : fail('too_late', 'Trễ rồi, ván mới bắt đầu mất tiêu', 409)
      if (s.custom.filter((c) => c.by === memberId && !s.usedLines.includes(c.id)).length >= MAX_CUSTOM_EACH) return fail('too_many', `Mỗi người viết tối đa ${MAX_CUSTOM_EACH} câu`)
      s.custom.push({ id: `own:${s.version}`, by: memberId, text })
      return saved()
    }

    case 'REMOVE_LINE':
      if (s.phase !== 'LOBBY') return late()
      s.custom = s.custom.filter((c) => c.id !== cmd.id || c.by !== memberId)
      return saved()

    case 'START':
      if (!owner) return onlyOwner()
      if (s.phase !== 'LOBBY') return late()
      if (humans(s).length < MIN_PLAYERS) return fail('need_players', `Cần ít nhất ${MIN_PLAYERS} người chơi`)
      s.history = []
      s.round = null
      s.swapped = {}
      s.match = (s.match ?? 0) + 1
      startRound(s, 0, ctx)
      return saved()

    case 'SWAP': {
      if (!r || r.index !== cmd.round || s.phase !== 'DEAL' || !r.hands[memberId] || r.done[memberId]) return late()
      if (s.swapped[memberId]) return fail('swapped', 'Mỗi trận chỉ đổi bài được một lần')
      s.swapped[memberId] = true
      const mine = r.hands[memberId]
      const held = Object.values(r.hands).flat()
      // Nothing you give back comes straight to you again, unless the packs are too small to avoid it.
      const enough = deckOf(s.settings.memes).length - held.length >= mine.length
      r.hands[memberId] = dealHand(s, new Set(enough ? held : held.filter((c) => !mine.includes(c))), mine.length, ctx.rng)
      return saved()
    }

    case 'REROLL':
      if (!owner) return onlyOwner()
      if (!r || r.index !== cmd.round || !canReroll(s) || (cmd.n ?? r.rerolls ?? 0) !== (r.rerolls ?? 0)) return late()
      r.rerolls = (r.rerolls ?? 0) + 1
      r.situation = nextSituation(s, r.index, ctx.rng)
      // Everyone gets the full time again, which matters when it is short.
      s.phaseAt = ctx.now
      return saved()

    case 'DONE':
      if (!r || r.index !== cmd.round || s.phase !== cmd.phase || !r.players.includes(memberId) || r.done[memberId]) return late()
      r.done[memberId] = true
      advance(s, ctx, false)
      return saved()

    case 'LOCK': {
      if (!r || r.index !== cmd.round || s.phase !== 'PICK' || r.locks[memberId]) return late()
      // The owner asked for another situation a moment ago and this phone had not seen it yet.
      if (cmd.situation && cmd.situation !== r.situation.id) return fail('new_line', 'Chủ phòng vừa đổi câu, coi lại rồi khoá nha')
      if (!r.hands[memberId]?.includes(cmd.card)) return fail('not_your_card', 'Lá này không có trên tay bạn', 400)
      const text = cleanText(cmd.text ?? '', MAX_CAPTION)
      const own = !!text && text !== cardById(cmd.card)?.text
      if (own && !editsLeft(s, memberId)) return fail('no_edits', `Mỗi trận chỉ chế chữ được ${MAX_EDITS} lần`)
      if (cmd.bet && !canBet(s, memberId)) return fail('no_bet', 'Mỗi trận chỉ tất tay được một lần')
      r.locks[memberId] = { card: cmd.card, ms: Math.max(0, ctx.now - s.phaseAt), ...(own ? { text } : cmd.plain && { plain: true }), ...(cmd.bet && { bet: true }) }
      advance(s, ctx, false)
      return saved()
    }

    case 'UNLOCK':
      if (!r || r.index !== cmd.round || s.phase !== 'PICK' || !r.locks[memberId]) return late()
      delete r.locks[memberId]
      return saved()

    case 'VOTE': {
      if (!r || r.index !== cmd.round || s.phase !== 'VOTE' || finished(s, memberId) || !r.players.includes(memberId)) return late()
      const target = isMasked(s) ? r.players.find((id) => r.locks[id] && maskId(r.locks[id].card) === cmd.target) ?? '' : cmd.target
      if (target === memberId) return fail('own_card', 'Không được tự vote cho mình', 400)
      if (!r.locks[target]) return fail('no_card', 'Người này không có bài trên bàn', 400)
      const weight = r.duel ? Math.min(MAX_STARS, Math.max(1, Math.round(cmd.weight ?? 1))) : 1
      if (r.duel && target === BOT_ID) r.machine = { [memberId]: weight, ...r.machine }
      else r.votes[memberId] ??= { target, weight }
      advance(s, ctx, false)
      return saved()
    }

    case 'NEXT': {
      if (!owner) return onlyOwner()
      if (!r || r.index !== cmd.round || s.phase !== cmd.phase) return late()
      const error = advance(s, ctx, true)
      return error ? { ok: false, error } : saved()
    }

    case 'END':
      if (!owner) return onlyOwner()
      if (s.phase === 'LOBBY' || s.phase === 'FINAL') return late()
      finish(s, ctx)
      return saved()

    case 'DARE': {
      if (!owner) return onlyOwner()
      if (!canDare(s) || (cmd.n ?? s.dare?.n ?? 0) !== (s.dare?.n ?? 0)) return late()
      // Spinning again keeps the person and changes only the dare.
      const id = s.dare && !s.members[s.dare.id]?.left ? s.dare.id : pickOne(lastOnes(s), ctx.rng)
      s.dare = { id, text: pickOne(DARES.filter((d) => d !== s.dare?.text), ctx.rng), n: (s.dare?.n ?? 0) + 1 }
      return saved()
    }

    case 'AGAIN':
      if (!owner) return onlyOwner()
      if (s.phase !== 'FINAL') return late()
      s.history = []
      s.round = null
      s.custom = s.custom.filter((c) => !s.usedLines.includes(c.id)).map(({ id, by, text }) => ({ id, by, text }))
      go(s, 'LOBBY', ctx)
      return saved()

    case 'KICK':
      if (!owner) return onlyOwner()
      if (cmd.id === memberId || !s.members[cmd.id] || s.members[cmd.id].left) return late()
      dropMember(s, cmd.id, ctx)
      if (cmd.id === BOT_ID) {
        s.settings.bot = false
        if (s.phase === 'LOBBY') delete s.members[BOT_ID]
      }
      return saved()

    case 'NUDGE': {
      const last = s.nudges?.[cmd.id]
      // Only someone who is done may hurry someone who is not.
      if (!r || cmd.id === memberId || !present(s, r).includes(cmd.id) || finished(s, cmd.id) || (r.players.includes(memberId) && !finished(s, memberId))) return late()
      if (s.phase === 'RESULT' || (last && ctx.now - last.at < NUDGE_MS)) return late()
      s.nudges = { ...s.nudges, [cmd.id]: { by: memberId, at: ctx.now } }
      return saved()
    }

    case 'LEAVE':
      dropMember(s, memberId, ctx)
      return saved()
  }
}
