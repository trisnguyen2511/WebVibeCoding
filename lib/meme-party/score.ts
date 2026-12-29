// Who is ahead, and how a round's votes are counted out loud.
import { cupsWithBet } from './twists'
import type { EntryView, Member, PlayedRound, RoomState, ScoreRow } from './types'

export const activeMembers = (s: RoomState): Member[] =>
  Object.values(s.members).filter((m) => !m.left).sort((a, b) => a.joinOrder - b.joinOrder)

/** Somebody who came in after the last cards were down has nothing to win or to pay for. */
export const hasPlayed = (history: { entries: { playerId: string }[] }[], id: string) => history.some((h) => h.entries.some((e) => e.playerId === id))

/** What each round did to everyone's cups. Nobody goes below zero, so a lost bet costs nothing when there is nothing to lose. */
export function ledger(history: PlayedRound[]): Record<string, number>[] {
  const cups: Record<string, number> = {}
  return history.map((h) => Object.fromEntries(h.entries.map((e) => {
    const had = cups[e.playerId] ?? 0
    cups[e.playerId] = Math.max(0, had + cupsWithBet(h.twist, !!e.bet, h.winners.includes(e.playerId)))
    return [e.playerId, cups[e.playerId] - had]
  })))
}

export function scoreboard(s: RoomState): ScoreRow[] {
  const rows = new Map<string, ScoreRow>()
  const add = (id: string) => {
    const m = s.members[id]
    if (m && !rows.has(id)) rows.set(id, { id, name: m.name, avatar: m.avatar, wins: 0, votes: 0, rank: 0 })
    return rows.get(id)
  }
  for (const m of activeMembers(s)) add(m.id)
  const cups = ledger(s.history)
  s.history.forEach((h, i) => {
    for (const e of h.entries) {
      const row = add(e.playerId)
      if (!row) continue
      row.votes += e.votes
      row.wins += cups[i][e.playerId] ?? 0
    }
  })
  const list = Array.from(rows.values()).sort((a, b) => b.wins - a.wins || b.votes - a.votes || s.members[a.id].joinOrder - s.members[b.id].joinOrder)
  list.forEach((row, i) => {
    const above = list[i - 1]
    row.rank = above && above.wins === row.wins && above.votes === row.votes ? above.rank : i + 1
  })
  return list
}

/** One vote (or laughter point) after the other. The leaders stay level as long as they can, so the last ballots decide. */
export function ballots(entries: EntryView[]): { to: string; from: string | null }[] {
  const out: { to: string; from: string | null }[] = []
  const most = Math.max(0, ...entries.map((e) => e.votes))
  for (let k = 0; k < most; k++) {
    // Winners come first in `entries`: going backwards leaves their ballot for last in every lap.
    for (const e of [...entries].reverse()) if (e.votes > k) out.push({ to: e.playerId, from: e.voters.length === e.votes ? e.voters[k] : null })
  }
  return out
}

const LEAD_MS = 900
const HOLD_MS = 900
const step = (n: number) => Math.min(750, Math.max(300, 4500 / Math.max(1, n)))
/** How long counting takes: longer with more votes, but never boring. */
export const tallyMs = (n: number) => (n ? LEAD_MS + n * step(n) + HOLD_MS : 2400)
export const countedAt = (elapsed: number, n: number) => Math.min(n, Math.max(0, Math.floor((elapsed - LEAD_MS) / step(n)) + 1))
/** Moments the ballots land, for the sounds. */
export const ballotTimes = (n: number) => Array.from({ length: n }, (_, i) => LEAD_MS + i * step(n))
