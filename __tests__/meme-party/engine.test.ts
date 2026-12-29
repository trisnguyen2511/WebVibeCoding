import { applyCommand, createRoom, isMasked, joinRoom, maskId, NUDGE_MS, OFFLINE_MS, OWNER_GONE_MS, touch, voters } from '@/lib/meme-party/engine'
import { cardById, CARDS, deckOf, MEME_IDS } from '@/lib/meme-party/cards'
import { ballots, countedAt, ledger, scoreboard, tallyMs } from '@/lib/meme-party/score'
import { frontPage, readOut } from '@/lib/meme-party/news'
import { matchPoints, rankOf, RANKS } from '@/lib/meme-party/rank'
import { cut } from '@/lib/meme-party/text'
import { viewFor } from '@/lib/meme-party/view'
import type { Command, RoomState } from '@/lib/meme-party/types'

/** Small seeded generator, so a failing match can be replayed. */
function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

class Table {
  s: RoomState
  now = 1_000_000
  rng: () => number
  constructor(public n: number, seed = 1) {
    this.rng = seeded(seed)
    const made = createRoom({ id: 'r', code: '1234', memberId: 'p0', name: 'Người 0', avatar: '🐸', tokenHash: 'h0', now: this.now })
    if (!made.ok) throw new Error('create')
    this.s = made.state
    for (let i = 1; i < n; i++) this.join(i)
  }
  join(i: number, name = `Người ${i}`) {
    const res = joinRoom(this.s, { memberId: `p${i}`, name, avatar: '🐱', tokenHash: `h${i}`, now: this.now })
    if (res.ok) this.s = res.state
    return res
  }
  /** Tests vote for people; in a masked round a phone only knows cards, so the vote names the card instead. */
  try(who: number, cmd: Command) {
    if (cmd.type === 'VOTE' && isMasked(this.s) && this.s.round!.locks[cmd.target]) cmd = { ...cmd, target: maskId(this.s.round!.locks[cmd.target].card) }
    return this.raw(who, cmd)
  }
  raw(who: number, cmd: Command) {
    return applyCommand(this.s, `p${who}`, cmd, { now: this.now, rng: this.rng })
  }
  do(who: number, cmd: Command) {
    const res = this.try(who, cmd)
    if (!res.ok) throw new Error(`${cmd.type}: ${res.error.message}`)
    this.s = res.state
  }
  get round() { return this.s.round?.index ?? -1 }
  all(cmd: (i: number) => Command) { for (let i = 0; i < this.n; i++) this.do(i, cmd(i)) }
  ready() { this.all(() => ({ type: 'DONE', round: this.round, phase: 'DEAL' })) }
  lock() { this.all((i) => ({ type: 'LOCK', round: this.round, card: this.s.round!.hands[`p${i}`][0] })) }
  laugh() { this.all(() => ({ type: 'DONE', round: this.round, phase: 'SHOW' })) }
  toVote() { this.ready(); this.lock(); this.laugh() }
  view(who: number | null) { return viewFor(this.s, who === null ? null : `p${who}`, this.now) }
}

test('two people never share a face while a free one is left', () => {
  const faces = (n: number) => {
    let s = (createRoom({ id: 'r', code: '1234', memberId: 'p0', name: 'Chủ', avatar: '🐸', tokenHash: 'h', now: 0 }) as { state: RoomState }).state
    for (let i = 1; i < n; i++) s = (joinRoom(s, { memberId: `p${i}`, name: `Người ${i}`, avatar: '🐸', tokenHash: `h${i}`, now: 0 }) as { state: RoomState }).state
    return Object.values(s.members).map((m) => m.avatar)
  }
  expect(new Set(faces(8)).size).toBe(8)
  expect(faces(1)).toEqual(['🐸'])
})

describe('a normal match', () => {
  it('plays deal → pick → show → vote → result for every round, then the final', () => {
    const t = new Table(4)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 4 } })
    t.do(0, { type: 'START' })
    for (let round = 0; round < 4; round++) {
      expect(t.s.phase).toBe('DEAL')
      for (let i = 0; i < 4; i++) expect(t.view(i).me!.hand).toHaveLength(6 - round)
      t.ready()
      expect(t.s.phase).toBe('PICK')
      t.lock()
      expect(t.s.phase).toBe('SHOW')
      t.laugh()
      expect(t.s.phase).toBe('VOTE')
      t.do(0, { type: 'VOTE', round, target: 'p1' })
      t.do(1, { type: 'VOTE', round, target: 'p2' })
      t.do(2, { type: 'VOTE', round, target: 'p1' })
      expect(t.s.phase).toBe('VOTE')
      t.do(3, { type: 'VOTE', round, target: 'p1' })
      expect(t.s.phase).toBe('RESULT')
      expect(t.s.history[round].winners).toEqual(['p1'])
      t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
    }
    expect(t.s.phase).toBe('FINAL')
    const v = t.view(null)
    // The last round is the final: two cups.
    expect(v.scores[0]).toMatchObject({ id: 'p1', wins: 5, votes: 12, rank: 1 })
    expect(v.scores[1]).toMatchObject({ id: 'p2', wins: 0, votes: 4, rank: 2 })
    expect(v.scores[2].rank).toBe(3)
    expect(v.scores[3].rank).toBe(3)
    expect(v.history).toHaveLength(4)
    expect(v.awards.map((a) => a.title)).toContain('Meme của trận')
  })

  it('keeps the hand from round to round, minus the card played, and never deals a card twice', () => {
    const t = new Table(8, 7)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 6, twists: false } })
    t.do(0, { type: 'START' })
    const first = t.s.round!.hands
    const seen = Object.values(first).flat()
    expect(t.view(0).round!.fresh).toBe(true)
    for (let r = 0; r < 6; r++) {
      for (let i = 0; i < 8; i++) expect(t.view(i).me!.hand).toEqual(first[`p${i}`].slice(r))
      if (r > 0) expect(t.view(0).round!.fresh).toBe(false)
      t.toVote()
      t.do(0, { type: 'NEXT', round: r, phase: 'VOTE' })
      t.do(0, { type: 'NEXT', round: r, phase: 'RESULT' })
    }
    expect(seen).toHaveLength(8 * 6)
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('reshuffles when the deck runs out and still gives six different cards each', () => {
    const t = new Table(8, 3)
    for (let game = 0; game < 13; game++) {
      t.do(0, { type: 'START' })
      for (let r = 0; r < 5; r++) {
        const cards = Object.values(t.s.round!.hands).flat()
        expect(new Set(cards).size).toBe(8 * (6 - r))
        t.toVote()
        t.do(0, { type: 'NEXT', round: r, phase: 'VOTE' })
        t.do(0, { type: 'NEXT', round: r, phase: 'RESULT' })
      }
      t.do(0, { type: 'AGAIN' })
    }
  })

  it('shares the round when votes are tied, and nobody wins without votes', () => {
    const t = new Table(4)
    t.do(0, { type: 'START' })
    t.toVote()
    t.do(0, { type: 'VOTE', round: 0, target: 'p1' })
    t.do(1, { type: 'VOTE', round: 0, target: 'p0' })
    t.do(0, { type: 'NEXT', round: 0, phase: 'VOTE' })
    expect(t.s.history[0].winners.sort()).toEqual(['p0', 'p1'])
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    t.toVote()
    t.do(0, { type: 'NEXT', round: 1, phase: 'VOTE' })
    expect(t.s.history[1].winners).toEqual([])
  })
})

describe('two players', () => {
  it('rate each other from 1 to 5, so a round can be won', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    t.toVote()
    expect(t.view(0).round!.duel).toBe(true)
    t.do(0, { type: 'VOTE', round: 0, target: 'p1', weight: 99 })
    t.do(1, { type: 'VOTE', round: 0, target: 'p0', weight: 2 })
    expect(t.s.history[0].entries.map((e) => e.votes)).toEqual([2, 5])
    expect(t.s.history[0].winners).toEqual(['p1'])
  })
})

describe('rules nobody can break', () => {
  it('refuses own card, own vote, cards from other hands and the wrong person at the wheel', () => {
    const t = new Table(3)
    expect(t.try(1, { type: 'START' })).toMatchObject({ ok: false, error: { code: 'not_owner' } })
    t.do(0, { type: 'START' })
    t.ready()
    expect(t.try(0, { type: 'LOCK', round: 0, card: t.s.round!.hands.p1[0] })).toMatchObject({ ok: false, error: { code: 'not_your_card' } })
    t.lock()
    t.laugh()
    expect(t.try(0, { type: 'VOTE', round: 0, target: 'p0' })).toMatchObject({ ok: false, error: { code: 'own_card' } })
    expect(t.try(1, { type: 'NEXT', round: 0, phase: 'VOTE' })).toMatchObject({ ok: false, error: { code: 'not_owner' } })
    expect(t.try(0, { type: 'VOTE', round: 0, target: 'p1', weight: 5 })).toMatchObject({ ok: true })
    t.do(0, { type: 'VOTE', round: 0, target: 'p1', weight: 5 })
    expect(t.s.round!.votes.p0.weight).toBe(1)
  })

  it('ignores repeated and late taps instead of skipping a step', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.do(0, { type: 'NEXT', round: 0, phase: 'DEAL' })
    const before = t.s
    t.do(0, { type: 'NEXT', round: 0, phase: 'DEAL' })
    t.do(1, { type: 'DONE', round: 0, phase: 'DEAL' })
    expect(t.s).toBe(before)
  })

  it('needs two people to start and two cards to show', () => {
    const t = new Table(1)
    expect(t.try(0, { type: 'START' })).toMatchObject({ ok: false, error: { code: 'need_players' } })
    t.n = 3
    t.join(1)
    t.join(2)
    t.do(0, { type: 'START' })
    t.do(0, { type: 'NEXT', round: 0, phase: 'DEAL' })
    t.do(1, { type: 'LOCK', round: 0, card: t.s.round!.hands.p1[2] })
    expect(t.try(0, { type: 'NEXT', round: 0, phase: 'PICK' })).toMatchObject({ ok: false, error: { code: 'need_cards' } })
    t.do(2, { type: 'LOCK', round: 0, card: t.s.round!.hands.p2[2] })
    t.do(0, { type: 'NEXT', round: 0, phase: 'PICK' })
    expect(t.s.phase).toBe('SHOW')
    t.do(0, { type: 'NEXT', round: 0, phase: 'SHOW' })
    // Someone who did not play a card still votes, so this is a normal vote, not a duel.
    expect(t.s.round!.duel).toBe(false)
    expect(voters(t.s, t.s.round!)).toEqual(['p0', 'p1', 'p2'])
  })

  it('swaps a hand once per match, only before "ready"', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    const old = t.s.round!.hands.p0
    t.do(0, { type: 'SWAP', round: 0 })
    expect(t.s.round!.hands.p0.some((c) => old.includes(c))).toBe(false)
    expect(t.try(0, { type: 'SWAP', round: 0 })).toMatchObject({ ok: false, error: { code: 'swapped' } })
    expect(t.view(0).me!.canSwap).toBe(false)
    expect(t.view(1).me!.canSwap).toBe(true)
  })

  it('lets people change their mind until the last one locks', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    t.ready()
    t.do(0, { type: 'LOCK', round: 0, card: t.s.round!.hands.p0[0] })
    t.do(0, { type: 'UNLOCK', round: 0 })
    t.do(0, { type: 'LOCK', round: 0, card: t.s.round!.hands.p0[3] })
    expect(t.view(0).me!.locked).toBe(t.s.round!.hands.p0[3])
    t.do(1, { type: 'LOCK', round: 0, card: t.s.round!.hands.p1[0] })
    const shown = t.s
    t.do(0, { type: 'UNLOCK', round: 0 })
    expect(t.s).toBe(shown)
  })
})

describe('what each screen may see', () => {
  it('keeps hands, choices and votes secret until their moment', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    const others = () => JSON.stringify([t.view(null), t.view(2)])
    expect(t.view(null).round!.situation).toBeNull()
    for (const c of t.s.round!.hands.p0) expect(others()).not.toContain(`"${c}"`)
    t.ready()
    expect(t.view(null).round!.situation).not.toBeNull()
    t.do(0, { type: 'LOCK', round: 0, card: t.s.round!.hands.p0[0] })
    expect(others()).not.toContain(`"${t.s.round!.hands.p0[0]}"`)
    expect(t.view(null).members.find((m) => m.id === 'p0')!.done).toBe(true)
    t.do(1, { type: 'LOCK', round: 0, card: t.s.round!.hands.p1[0] })
    t.do(2, { type: 'LOCK', round: 0, card: t.s.round!.hands.p2[0] })
    expect(t.view(null).round!.entries).toHaveLength(3)
    t.laugh()
    t.do(0, { type: 'VOTE', round: 0, target: 'p1' })
    expect(t.view(1).round!.entries.every((e) => e.votes === 0 && e.voters.length === 0)).toBe(true)
    expect(t.view(1).scores.every((r) => r.votes === 0)).toBe(true)
    t.do(0, { type: 'NEXT', round: 0, phase: 'VOTE' })
    expect(t.view(1).round!.entries[0]).toMatchObject({ playerId: 'p1', votes: 1, voters: ['Người 0'], winner: true })
    expect(JSON.stringify(t.view(1))).not.toContain('h0')
  })
})

describe('people coming and going', () => {
  it('stops at 8 players and refuses a name in use', () => {
    const t = new Table(8)
    expect(t.join(8)).toMatchObject({ ok: false, error: { code: 'room_full' } })
    const u = new Table(2)
    expect(u.join(5, ' người 1 ')).toMatchObject({ ok: false, error: { code: 'name_taken' } })
  })

  it('gives the seat back, score included, to someone returning under the same name', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.now += OFFLINE_MS + 1
    const res = t.join(9, 'Người 1')
    expect(res).toMatchObject({ ok: true, memberId: 'p1' })
    expect(Object.keys(t.s.members)).toHaveLength(3)
    expect(t.view(1).me!.hand).toHaveLength(6)
  })

  it('seats a late arrival from the next deal', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.join(3)
    expect(t.view(3).me!.playing).toBe(false)
    t.toVote()
    t.do(0, { type: 'NEXT', round: 0, phase: 'VOTE' })
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    // As many cards as the others have left.
    expect(t.view(3).me!.hand).toHaveLength(5)
    expect(t.view(0).me!.hand).toHaveLength(5)
  })

  it('does not wait for someone who left', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.ready()
    t.do(0, { type: 'LOCK', round: 0, card: t.s.round!.hands.p0[0] })
    t.do(1, { type: 'LOCK', round: 0, card: t.s.round!.hands.p1[0] })
    t.do(2, { type: 'LEAVE' })
    expect(t.s.phase).toBe('SHOW')
  })

  it('deals again when only a late arrival can replace the player who left', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    t.ready()
    t.join(2)
    t.do(1, { type: 'LEAVE' })
    expect(t.s.phase).toBe('DEAL')
    expect(t.s.round!.players).toEqual(['p0', 'p2'])
  })

  it('ends the match when one person is left', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    t.do(1, { type: 'LEAVE' })
    expect(t.s.phase).toBe('LOBBY')
    expect(t.view(0).members).toHaveLength(1)
  })

  it('passes the room on when the owner leaves or stays silent', () => {
    const t = new Table(3)
    t.do(0, { type: 'LEAVE' })
    expect(t.s.ownerId).toBe('p1')
    t.now += OWNER_GONE_MS + 1
    t.s = touch(t.s, 'p2', t.now, 1000)
    expect(t.s.ownerId).toBe('p2')
    t.s = touch(t.s, 'p1', t.now, 1000)
    expect(t.s.ownerId).toBe('p2')
  })
})

describe('situations', () => {
  it('plays what the group wrote first, and shows drafts only to their author', () => {
    const t = new Table(2)
    t.do(1, { type: 'ADD_LINE', text: '  Thằng Tèo   hứa trả nợ lần thứ 9 ' })
    expect(t.view(1).me!.lines[0].text).toBe('Thằng Tèo hứa trả nợ lần thứ 9')
    expect(JSON.stringify(t.view(0))).not.toContain('Tèo')
    expect(t.view(0).customCount).toBe(1)
    t.do(0, { type: 'START' })
    t.ready()
    expect(t.view(0).round!.situation).toMatchObject({ text: 'Thằng Tèo hứa trả nợ lần thứ 9', label: '✍️ Người 1 viết' })
  })

  it('tells a story in order and always reaches its ending', () => {
    const t = new Table(2)
    t.do(0, { type: 'SETTINGS', settings: { mode: 'story', storyId: 'zombie', rounds: 4 } })
    t.do(0, { type: 'START' })
    const told: string[] = []
    for (let r = 0; r < 4; r++) {
      told.push(t.s.round!.situation.text.split(':')[0])
      t.toVote()
      t.do(0, { type: 'NEXT', round: r, phase: 'VOTE' })
      t.do(0, { type: 'NEXT', round: r, phase: 'RESULT' })
    }
    expect(told).toEqual(['Chương 1', 'Chương 2', 'Chương 3', 'Chương cuối'])
  })

  it('does not repeat a situation across rematches until the chosen pack is used up', () => {
    const t = new Table(2, 11)
    t.do(0, { type: 'SETTINGS', settings: { packs: ['ban-be', 'nope'], rounds: 6 } })
    expect(t.s.settings.packs).toEqual(['ban-be'])
    const seen: string[] = []
    for (let g = 0; g < 4; g++) {
      t.do(0, { type: 'START' })
      for (let r = 0; r < 6; r++) {
        seen.push(t.s.round!.situation.id)
        t.toVote()
        t.do(0, { type: 'NEXT', round: r, phase: 'VOTE' })
        t.do(0, { type: 'NEXT', round: r, phase: 'RESULT' })
      }
      t.do(0, { type: 'AGAIN' })
    }
    expect(new Set(seen).size).toBe(24)
    t.do(0, { type: 'START' })
    expect(t.s.round!.situation.text).toBeTruthy()
  })
})

describe('random play', () => {
  it('never gets stuck, whatever people press', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rnd = seeded(seed * 97)
      const n = 2 + Math.floor(rnd() * 7)
      const t = new Table(n, seed)
      let finals = 0
      for (let step = 0; step < 900 && finals < 2; step++) {
        t.now += 500
        for (const m of Object.values(t.s.members)) m.lastSeen = t.now
        const alive = Object.values(t.s.members).filter((m) => !m.left)
        const id = alive[Math.floor(rnd() * alive.length)].id
        const who = Number(id.slice(1))
        const r = t.s.round
        const round = r?.index ?? -1
        const hand = r?.hands[id] ?? []
        const target = r ? r.players[Math.floor(rnd() * r.players.length)] : 'p0'
        const roll = rnd()
        let cmd: Command
        if (roll < 0.01 && alive.length > 2) cmd = { type: 'LEAVE' }
        else if (roll < 0.03) { t.join(20 + step); continue }
        else if (roll < 0.05) cmd = { type: 'SWAP', round }
        else if (roll < 0.08) cmd = { type: 'UNLOCK', round }
        else if (t.s.phase === 'LOBBY') cmd = { type: 'START' }
        else if (t.s.phase === 'DEAL' || t.s.phase === 'SHOW') cmd = { type: 'DONE', round, phase: t.s.phase }
        else if (t.s.phase === 'PICK') cmd = { type: 'LOCK', round, card: hand[Math.floor(rnd() * hand.length)] ?? 'x', bet: roll > 0.9 }
        else if (t.s.phase === 'VOTE') cmd = { type: 'VOTE', round, target, weight: 1 + Math.floor(rnd() * 5) }
        else if (t.s.phase === 'RESULT') cmd = { type: 'NEXT', round, phase: 'RESULT' }
        else { finals++; cmd = { type: 'AGAIN' } }
        const res = t.try(who, cmd)
        if (res.ok) t.s = res.state
        viewFor(t.s, `p${who}`, t.now)
      }
      if (finals < 1) throw new Error(`seed ${seed} stuck in ${t.s.phase} with ${n} players`)
    }
  })
})

it('has a deck big enough for the largest match', () => {
  expect(CARDS.length).toBeGreaterThanOrEqual(8 * 6 * 6)
})

describe('match settings', () => {
  const settings = (t: Table, s: Record<string, unknown>) => t.do(0, { type: 'SETTINGS', settings: s } as Command)
  const next = (t: Table) => {
    t.toVote()
    t.do(0, { type: 'NEXT', round: t.round, phase: 'VOTE' })
    t.do(0, { type: 'NEXT', round: t.round, phase: 'RESULT' })
  }

  it('deals as many cards and plays as many rounds as the host typed', () => {
    const t = new Table(3)
    settings(t, { handSize: 9, rounds: 2 })
    t.do(0, { type: 'START' })
    for (let i = 0; i < 3; i++) expect(new Set(t.view(i).me!.hand).size).toBe(9)
    expect(t.view(null).round).toMatchObject({ total: 2, handSize: 9 })
    t.do(1, { type: 'SWAP', round: 0 })
    expect(t.view(1).me!.hand).toHaveLength(9)
    next(t)
    next(t)
    expect(t.s.phase).toBe('FINAL')
  })

  it('keeps numbers inside the limits and ignores nonsense', () => {
    const t = new Table(2)
    settings(t, { handSize: 99, rounds: 0 })
    expect(t.s.settings).toMatchObject({ handSize: 12, rounds: 1 })
    settings(t, { handSize: 'x', rounds: NaN, memes: ['nope'] })
    expect(t.s.settings).toMatchObject({ handSize: 12, rounds: 1, memes: MEME_IDS })
    settings(t, { handSize: 3.4, memes: [] })
    expect(t.s.settings).toMatchObject({ handSize: 3, memes: MEME_IDS })
  })

  it('deals only from the chosen packs, swaps and rematches included, even when they run dry', () => {
    const t = new Table(4, 5)
    settings(t, { memes: ['bua', 'meo'], handSize: 8, rounds: 20 })
    t.do(0, { type: 'START' })
    for (let r = 0; r < 20; r++) {
      if (r === 3) t.do(2, { type: 'SWAP', round: r })
      const cards = Object.values(t.s.round!.hands).flat()
      expect(new Set(cards).size).toBe(4 * (8 - (r % 8)))
      expect(cards.every((id) => ['bua', 'meo'].includes(cardById(id)!.g))).toBe(true)
      next(t)
    }
    expect(t.s.phase).toBe('FINAL')
  })

  it('mixes every chosen pack into a hand', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    for (const hand of Object.values(t.s.round!.hands)) expect(new Set(hand.map((id) => cardById(id)!.g)).size).toBe(6)
  })

  it('gives a full table smaller but equal hands when the pack is too small, and everybody can still swap', () => {
    for (const id of MEME_IDS) {
      const t = new Table(8, 3)
      settings(t, { memes: [id], handSize: 12 })
      t.do(0, { type: 'START' })
      for (let i = 0; i < 8; i++) t.do(i, { type: 'SWAP', round: 0 })
      const hands = Object.values(t.s.round!.hands)
      const size = Math.min(12, Math.floor(deckOf([id]).length / 9))
      expect(size).toBeGreaterThanOrEqual(6)
      expect(hands.map((h) => h.length)).toEqual(Array(8).fill(size))
      expect(new Set(hands.flat()).size).toBe(8 * size)
    }
  })

  it('ends a story with its last chapter however many rounds were asked for', () => {
    const t = new Table(2)
    settings(t, { mode: 'story', storyId: 'zombie', rounds: 20 })
    t.do(0, { type: 'START' })
    expect(t.view(0).round!.total).toBe(6)
    for (let r = 0; r < 5; r++) next(t)
    expect(t.s.round!.situation.text).toMatch(/^Chương cuối/)
    next(t)
    expect(t.s.phase).toBe('FINAL')
  })

  it('plays 20 rounds without running out of situations', () => {
    const t = new Table(2)
    settings(t, { rounds: 20, packs: ['ban-be'] })
    t.do(0, { type: 'START' })
    const seen = new Set<string>()
    for (let r = 0; r < 20; r++) { seen.add(t.s.round!.situation.id); next(t) }
    expect(seen.size).toBe(20)
    expect(t.s.phase).toBe('FINAL')
  })

  it('opens rooms saved before these settings existed', () => {
    const t = new Table(2)
    const { rounds, mode, packs, storyId } = t.s.settings
    t.s = { ...t.s, settings: { rounds, mode, packs, storyId } as RoomState['settings'] }
    expect(t.view(0).settings).toMatchObject({ handSize: 6, memes: MEME_IDS })
    t.do(0, { type: 'START' })
    expect(t.view(0).me!.hand).toHaveLength(6)
  })
})

describe('playing on with the same hand', () => {
  const next = (t: Table) => {
    t.do(0, { type: 'NEXT', round: t.round, phase: 'SHOW' })
    if (t.s.phase === 'VOTE') t.do(0, { type: 'NEXT', round: t.round, phase: 'VOTE' })
    t.do(0, { type: 'NEXT', round: t.round, phase: 'RESULT' })
  }

  it('gives everybody a new hand once somebody has played their last card', () => {
    const t = new Table(3)
    t.do(0, { type: 'SETTINGS', settings: { handSize: 2, rounds: 5 } })
    t.do(0, { type: 'START' })
    const sizes: number[][] = []
    for (let r = 0; r < 5; r++) {
      sizes.push(Object.values(t.s.round!.hands).map((h) => h.length))
      expect(t.s.round!.fresh).toBe(r % 2 === 0)
      t.ready()
      // p2 falls asleep in the first round and keeps that card.
      if (r === 0) {
        t.do(0, { type: 'LOCK', round: 0, card: t.s.round!.hands.p0[0] })
        t.do(1, { type: 'LOCK', round: 0, card: t.s.round!.hands.p1[0] })
        t.do(0, { type: 'NEXT', round: 0, phase: 'PICK' })
      } else t.lock()
      next(t)
    }
    expect(sizes).toEqual([[2, 2, 2], [1, 1, 2], [2, 2, 2], [1, 1, 1], [2, 2, 2]])
    expect(t.s.phase).toBe('FINAL')
  })

  it('returns a chosen card to the hand when the round is dealt again without being shown', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    t.ready()
    const hand = t.s.round!.hands.p0
    t.join(2)
    t.do(1, { type: 'LEAVE' })
    expect(t.s.round!.hands.p0).toEqual(hand)
    expect(t.s.round!.hands.p2).toHaveLength(6)
  })

  it('starts a rematch with new hands', () => {
    const t = new Table(2)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 1 } })
    t.do(0, { type: 'START' })
    const old = Object.values(t.s.round!.hands).flat()
    t.ready()
    t.lock()
    next(t)
    t.do(0, { type: 'AGAIN' })
    t.do(0, { type: 'START' })
    const cards = Object.values(t.s.round!.hands).flat()
    expect(cards).toHaveLength(12)
    expect(cards.some((c) => old.includes(c))).toBe(false)
  })

  it('always finds cards for late arrivals and swaps, even with the smallest pack', () => {
    const t = new Table(2, 9)
    t.do(0, { type: 'SETTINGS', settings: { memes: ['hinh'], handSize: 12, rounds: 20 } })
    t.do(0, { type: 'START' })
    for (let r = 0; r < 20; r++) {
      const hands = Object.values(t.s.round!.hands)
      for (const h of hands) expect(h.length).toBeGreaterThan(0)
      expect(new Set(hands.flat()).size).toBe(hands.flat().length)
      if (r < 6) { t.join(t.n); t.n++ }
      const here = t.s.round!.players
      const who = here.length - 1
      const size = t.s.round!.hands[`p${who}`].length
      t.do(who, { type: 'SWAP', round: r })
      expect(t.s.round!.hands[`p${who}`]).toHaveLength(size)
      t.do(0, { type: 'NEXT', round: r, phase: 'DEAL' })
      here.forEach((id, i) => t.do(i, { type: 'LOCK', round: r, card: t.s.round!.hands[id][0] }))
      next(t)
      if (r >= 6) t.s = { ...t.s, swapped: {} }
    }
    expect(t.s.phase).toBe('FINAL')
  })

  it('goes on in a match that began before hands were kept', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    delete t.s.round!.fresh
    expect(t.view(0).round!.fresh).toBe(false)
    t.toVote()
    t.do(0, { type: 'NEXT', round: 0, phase: 'VOTE' })
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    expect(t.view(0).me!.hand).toHaveLength(5)
  })

  it('shows a card without its line everywhere, only when the player asked for it', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.ready()
    t.do(0, { type: 'LOCK', round: 0, card: t.s.round!.hands.p0[0], plain: true })
    expect(t.view(0).me!.plain).toBe(true)
    t.do(1, { type: 'LOCK', round: 0, card: t.s.round!.hands.p1[0] })
    t.do(2, { type: 'LOCK', round: 0, card: t.s.round!.hands.p2[0], plain: false })
    expect(t.view(null).round!.entries.map((e) => e.plain)).toEqual([true, false, false])
    next(t)
    t.do(0, { type: 'END' })
    const shown = Object.fromEntries(t.view(1).history[0].entries.map((e) => [e.playerId, e.plain]))
    expect(shown).toEqual({ p0: true, p1: false, p2: false })
  })
})

describe('surprise rounds', () => {
  const play = (t: Table, seen: (r: number) => void) => {
    while (t.s.phase !== 'FINAL') {
      const round = t.round
      seen(round)
      t.toVote()
      t.do(0, { type: 'NEXT', round, phase: 'VOTE' })
      t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
    }
  }

  it('come every other round after the first, never the same one twice in a row, and the last round is the final', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const t = new Table(3, seed)
      t.do(0, { type: 'SETTINGS', settings: { rounds: 10, handSize: 4 } })
      t.do(0, { type: 'START' })
      const got: (string | undefined)[] = []
      play(t, () => {
        got.push(t.s.round!.twist)
        // Passing on hands that were dealt this very round would change nothing.
        if (t.s.round!.twist === 'pass') expect(t.s.round!.fresh).toBe(false)
      })
      expect(got.map((x, i) => (x ? i : -1)).filter((i) => i >= 0)).toEqual([2, 4, 6, 8, 9])
      expect(got[9]).toBe('final')
      const surprises = [2, 4, 6, 8].map((i) => got[i])
      surprises.forEach((x, i) => { if (i) expect(x).not.toBe(surprises[i - 1]) })
      expect(t.view(0).history[9].twist).toBe('final')
    }
  })

  it('stay away when switched off or when the match is too short', () => {
    for (const settings of [{ rounds: 6, twists: false }, { rounds: 2 }]) {
      const t = new Table(3)
      t.do(0, { type: 'SETTINGS', settings })
      t.do(0, { type: 'START' })
      play(t, () => expect(t.view(0).round!.twist).toBeNull())
    }
  })

  it('hand every hand to the next person when cards are passed on, and say whose they were', () => {
    let passed = 0
    for (let seed = 1; seed <= 12; seed++) {
      const t = new Table(3, seed)
      t.do(0, { type: 'START' })
      let hands = t.s.round!.hands
      play(t, () => {
        const now = t.s.round!.hands
        if (t.s.round!.twist === 'pass') {
          passed++
          for (let i = 0; i < 3; i++) expect(now[`p${(i + 1) % 3}`]).toEqual(hands[`p${i}`].slice(1))
          expect(t.view(1).me!.from).toBe('Người 0')
          expect(t.view(0).me!.from).toBe('Người 2')
        } else expect(t.view(1).me!.from).toBeNull()
        hands = now
      })
    }
    expect(passed).toBeGreaterThan(0)
  })

  it('do not pass the hands on again when the round is dealt again', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const t = new Table(2, seed)
      t.do(0, { type: 'START' })
      for (let r = 0; r < 2; r++) {
        t.toVote()
        t.do(0, { type: 'NEXT', round: r, phase: 'VOTE' })
        t.do(0, { type: 'NEXT', round: r, phase: 'RESULT' })
      }
      if (t.s.round!.twist !== 'pass') continue
      const mine = t.s.round!.hands.p0
      t.join(2)
      t.do(1, { type: 'LEAVE' })
      expect(t.s.round!.hands.p0).toEqual(mine)
      expect(t.view(0).round!.twist).toBeNull()
      return
    }
    throw new Error('no pass round in 30 matches')
  })
})

describe('writing your own line on a card', () => {
  const lock = (t: Table, who: number, text?: string, plain = false) => t.do(who, { type: 'LOCK', round: t.round, card: t.s.round!.hands[`p${who}`][0], text, plain })

  it('shows it to everyone, wins over "no text", and stays in the album', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.ready()
    lock(t, 0, '  Tao lúc   Người 1 đòi nợ ', true)
    expect(t.view(0).me).toMatchObject({ text: 'Tao lúc Người 1 đòi nợ', plain: false })
    expect(JSON.stringify([t.view(null), t.view(1)])).not.toContain('đòi nợ')
    lock(t, 1, cardById(t.s.round!.hands.p1[0])!.text)
    lock(t, 2)
    expect(t.view(null).round!.entries.map((e) => e.text)).toEqual(['Tao lúc Người 1 đòi nợ', null, null])
    t.laugh()
    t.do(0, { type: 'NEXT', round: 0, phase: 'VOTE' })
    t.do(0, { type: 'END' })
    expect(t.view(1).history[0].entries.find((e) => e.playerId === 'p0')!.text).toBe('Tao lúc Người 1 đòi nợ')
  })

  it('works twice per match, counting only cards that were shown', () => {
    const t = new Table(2)
    t.do(0, { type: 'START' })
    for (let r = 0; r < 3; r++) {
      expect(t.view(0).me!.edits).toBe(2 - r)
      t.ready()
      if (r === 2) {
        const card = t.s.round!.hands.p0[0]
        expect(t.try(0, { type: 'LOCK', round: 2, card, text: 'lần thứ ba' })).toMatchObject({ ok: false, error: { code: 'no_edits' } })
        lock(t, 0)
      } else {
        lock(t, 0, 'nháp thôi')
        t.do(0, { type: 'UNLOCK', round: r })
        lock(t, 0, 'x'.repeat(200))
        expect(t.view(0).me!.text).toHaveLength(60)
      }
      lock(t, 1)
      t.laugh()
      t.do(0, { type: 'NEXT', round: r, phase: 'VOTE' })
      t.do(0, { type: 'NEXT', round: r, phase: 'RESULT' })
    }
    expect(t.view(1).me!.edits).toBe(2)
  })
})

describe('hurrying people up', () => {
  it('lets someone who is done ring for someone who is not, once every few seconds', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.do(0, { type: 'NUDGE', id: 'p1' })
    expect(t.view(1).me!.nudge).toBeNull()
    t.do(0, { type: 'DONE', round: 0, phase: 'DEAL' })
    t.do(0, { type: 'NUDGE', id: 'p1' })
    expect(t.view(1).me!.nudge).toEqual({ name: 'Người 0', at: t.now })
    expect(t.view(2).me!.nudge).toBeNull()
    const before = t.s
    t.do(0, { type: 'NUDGE', id: 'p1' })
    t.do(0, { type: 'NUDGE', id: 'p0' })
    t.do(0, { type: 'NUDGE', id: 'nobody' })
    expect(t.s).toBe(before)
    t.now += NUDGE_MS
    t.do(0, { type: 'NUDGE', id: 'p1' })
    expect(t.view(1).me!.nudge!.at).toBe(t.now)
    t.do(1, { type: 'DONE', round: 0, phase: 'DEAL' })
    t.do(2, { type: 'DONE', round: 0, phase: 'DEAL' })
    expect(t.view(1).me!.nudge).toBeNull()
  })
})

describe('the end of a match', () => {
  it('has a title for everybody, no two alike', () => {
    for (const n of [2, 3, 8]) {
      const t = new Table(n, n)
      t.do(0, { type: 'START' })
      while (t.s.phase !== 'FINAL') {
        const round = t.round
        t.toVote()
        t.all((i) => ({ type: 'VOTE', round, target: `p${i === 0 ? 1 : 0}` }))
        t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
      }
      const awards = t.view(0).awards
      for (let i = 0; i < n; i++) expect(awards.some((a) => a.ids.includes(`p${i}`))).toBe(true)
      expect(new Set(awards.map((a) => a.title)).size).toBe(awards.length)
    }
  })

  it('counts wins in a row', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    const streaks: (number | null)[] = []
    for (const winner of [1, 1, 1, 2]) {
      const round = t.round
      t.toVote()
      t.do(0, { type: 'VOTE', round, target: `p${winner}` })
      t.do(0, { type: 'NEXT', round, phase: 'VOTE' })
      streaks.push(t.view(0).streak?.n ?? null)
      t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
    }
    expect(streaks).toEqual([null, 2, 3, null])
  })
})

describe('another situation', () => {
  const ready = (settings = {}) => {
    const t = new Table(3)
    t.do(0, { type: 'SETTINGS', settings })
    t.do(0, { type: 'START' })
    t.ready()
    return t
  }

  it('is the owner\'s to ask for, twice per round, until the first card is locked', () => {
    const t = ready()
    const seen = [t.s.round!.situation.id]
    expect(t.try(1, { type: 'REROLL', round: 0 })).toMatchObject({ ok: false, error: { code: 'not_owner' } })
    expect([t.view(0).me!.canReroll, t.view(1).me!.canReroll]).toEqual([true, false])
    for (let i = 0; i < 2; i++) {
      t.now += 1000
      t.do(0, { type: 'REROLL', round: 0 })
      seen.push(t.s.round!.situation.id)
      expect(t.s.phaseAt).toBe(t.now)
    }
    expect(new Set(seen).size).toBe(3)
    const before = t.s
    t.do(0, { type: 'REROLL', round: 0 })
    expect(t.s).toBe(before)

    const u = ready()
    u.do(1, { type: 'LOCK', round: 0, card: u.s.round!.hands.p1[0] })
    expect(u.view(0).me!.canReroll).toBe(false)
  })

  it('never replaces a story chapter or what a friend wrote', () => {
    expect(ready({ mode: 'story' }).view(0).me!.canReroll).toBe(false)
    const t = new Table(2)
    t.do(1, { type: 'ADD_LINE', text: 'Tèo hứa trả nợ' })
    t.do(0, { type: 'START' })
    t.ready()
    expect(t.view(0).me!.canReroll).toBe(false)
  })
})

describe('after the last round', () => {
  /** One round, everyone votes for p1 except p1, who votes for p0. */
  const match = (t: Table) => {
    t.do(0, { type: 'START' })
    t.toVote()
    t.all((i) => ({ type: 'VOTE', round: 0, target: i === 1 ? 'p0' : 'p1' }))
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
  }

  it('counts matches won in this room, across rematches', () => {
    const t = new Table(4)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 1 } })
    for (let n = 1; n <= 3; n++) {
      match(t)
      expect(t.view(0).members.map((m) => m.crowns)).toEqual([0, n, 0, 0])
      t.do(0, { type: 'AGAIN' })
    }
  })

  it('lets the owner spin a dare for someone at the bottom, and spin again for the same person', () => {
    const t = new Table(4)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 1 } })
    match(t)
    expect(t.view(2).canDare).toBe(true)
    expect(t.view(2).dare).toBeNull()
    expect(t.try(2, { type: 'DARE' })).toMatchObject({ ok: false, error: { code: 'not_owner' } })
    t.do(0, { type: 'DARE' })
    const first = t.view(null).dare!
    expect(['Người 2', 'Người 3']).toContain(first.name)
    t.do(0, { type: 'DARE' })
    expect(t.view(null).dare).toMatchObject({ name: first.name, n: 2 })
    expect(t.view(null).dare!.text).not.toBe(first.text)
    t.do(0, { type: 'AGAIN' })
    match(t)
    expect(t.view(0).dare).toBeNull()
  })

  it('has no last place when everyone is level', () => {
    const t = new Table(2)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 1 } })
    t.do(0, { type: 'START' })
    t.toVote()
    t.all((i) => ({ type: 'VOTE', round: 0, target: `p${1 - i}`, weight: 3 }))
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    expect(t.view(0).canDare).toBe(false)
    const before = t.s
    t.do(0, { type: 'DARE' })
    expect(t.s).toBe(before)
  })
})

describe('counting the votes out loud', () => {
  it('drops every ballot once, with the winner last', () => {
    const t = new Table(6)
    t.do(0, { type: 'START' })
    t.toVote()
    const targets = [1, 0, 1, 0, 1, 0]
    t.all((i) => ({ type: 'VOTE', round: 0, target: i === 3 ? 'p1' : `p${targets[i]}` }))
    const list = ballots(t.view(null).round!.entries)
    expect(list).toHaveLength(6)
    expect(list[5].to).toBe('p1')
    expect(new Set(list.map((b) => b.from)).size).toBe(6)
    expect(countedAt(0, 6)).toBe(0)
    expect(countedAt(tallyMs(6), 6)).toBe(6)
    for (const n of [1, 2, 8, 10]) expect(tallyMs(n)).toBeLessThan(7000)
  })
})

describe('a masked round', () => {
  /** Three players at the start of a masked round, cards locked and up on the table. */
  const masked = () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.s.round!.twist = 'mask'
    t.toVote()
    return t
  }

  it('tells nobody who played what, until the votes are in', () => {
    const t = masked()
    for (const seat of [null, 0, 1, 2]) {
      const seen = t.view(seat)
      const ids = Object.keys(t.s.members)
      for (const e of seen.round!.entries) {
        expect(ids).not.toContain(e.playerId)
        expect(e).toMatchObject({ avatar: '🎭', name: expect.stringMatching(/^Lá số [123]$/) })
      }
      expect(seen.round!.entries.map((e) => e.card)).toEqual(Object.values(t.s.round!.locks).map((l) => l.card).sort())
    }
    t.all((i) => ({ type: 'VOTE', round: 0, target: i === 2 ? 'p0' : 'p2' }))
    expect(t.s.phase).toBe('RESULT')
    expect(t.view(null).round!.entries.map((e) => e.name).sort()).toEqual(['Người 0', 'Người 1', 'Người 2'])
    expect(t.view(null).round!.entries[0]).toMatchObject({ playerId: 'p2', votes: 2, voters: ['Người 0', 'Người 1'] })
  })

  it('takes votes for cards, never for your own, and does not confirm guesses about people', () => {
    const t = masked()
    const card = (i: number) => maskId(t.s.round!.locks[`p${i}`].card)
    expect(t.raw(0, { type: 'VOTE', round: 0, target: 'p1' })).toMatchObject({ ok: false, error: { code: 'no_card' } })
    expect(t.raw(0, { type: 'VOTE', round: 0, target: card(0) })).toMatchObject({ ok: false, error: { code: 'own_card' } })
    t.do(0, { type: 'VOTE', round: 0, target: card(1) })
    expect(t.view(0).me!.vote).toEqual({ target: card(1), weight: 1 })
  })

  it('needs three players', () => {
    for (let seed = 1; seed <= 25; seed++) for (const players of [2, 3]) {
      const t = new Table(players, seed)
      t.do(0, { type: 'SETTINGS', settings: { rounds: 8 } })
      t.do(0, { type: 'START' })
      while (t.s.phase !== 'FINAL') {
        if (players === 2) expect(t.s.round!.twist).not.toBe('mask')
        const round = t.round
        t.toVote()
        t.do(0, { type: 'NEXT', round, phase: 'VOTE' })
        t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
      }
    }
  })
})

describe('all in', () => {
  /** Plays one round where `winner` gets every vote it can get and `bets` are all in. */
  const round = (t: Table, winner: number, bets: number[] = []) => {
    const n = t.round
    t.ready()
    t.all((i) => ({ type: 'LOCK', round: n, card: t.s.round!.hands[`p${i}`][0], bet: bets.includes(i) }))
    t.all(() => ({ type: 'DONE', round: n, phase: 'SHOW' }))
    expect(t.view(null).round!.entries.some((e) => e.bet)).toBe(false)
    t.all((i) => ({ type: 'VOTE', round: n, target: `p${i === winner ? (winner + 1) % t.n : winner}` }))
    const seen = t.view(null).round!.entries
    t.do(0, { type: 'NEXT', round: n, phase: 'RESULT' })
    return Object.fromEntries(seen.map((e) => [e.playerId, e.cups]))
  }
  const cups = (t: Table) => Object.fromEntries(scoreboard(t.s).map((r) => [r.id, r.wins]))

  it('doubles a win and costs a cup otherwise, but never one you do not have', () => {
    const t = new Table(4)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 4 } })
    t.do(0, { type: 'START' })
    expect(round(t, 0, [1])).toEqual({ p0: 1, p1: 0, p2: 0, p3: 0 })
    expect(round(t, 2, [2])).toMatchObject({ p2: 2 })
    expect(round(t, 2, [0])).toMatchObject({ p0: -1, p2: 1 })
    expect(round(t, 3, [3])).toMatchObject({ p3: 4 })
    expect(cups(t)).toEqual({ p0: 0, p1: 0, p2: 3, p3: 4 })
    expect(ledger(t.s.history)).toHaveLength(4)
  })

  it('works once per match, and is given back when the card is taken back', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.ready()
    const card = t.s.round!.hands.p1[0]
    t.do(1, { type: 'LOCK', round: 0, card, bet: true })
    expect(t.view(1).me!.bet).toBe(true)
    expect(JSON.stringify(t.view(2))).not.toContain('"bet":true')
    t.do(1, { type: 'UNLOCK', round: 0 })
    expect(t.view(1).me).toMatchObject({ bet: false, canBet: true })
    t.do(1, { type: 'LOCK', round: 0, card, bet: true })
    for (const i of [0, 2]) t.do(i, { type: 'LOCK', round: 0, card: t.s.round!.hands[`p${i}`][0] })
    t.all(() => ({ type: 'DONE', round: 0, phase: 'SHOW' }))
    t.all((i) => ({ type: 'VOTE', round: 0, target: i ? 'p0' : 'p1' }))
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    t.ready()
    expect([t.view(0).me!.canBet, t.view(1).me!.canBet]).toEqual([true, false])
    expect(t.try(1, { type: 'LOCK', round: 1, card: t.s.round!.hands.p1[0], bet: true })).toMatchObject({ ok: false, error: { code: 'no_bet' } })
  })

  it('is off together with the surprise rounds, and in a match of one round', () => {
    for (const settings of [{ twists: false }, { rounds: 1 }]) {
      const t = new Table(3)
      t.do(0, { type: 'SETTINGS', settings })
      t.do(0, { type: 'START' })
      expect(t.view(0).me!.canBet).toBe(false)
    }
  })
})

describe('taps that arrive late or twice', () => {
  it('does not lock a card on a situation the player has not seen', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.ready()
    const old = t.s.round!.situation.id
    const card = t.s.round!.hands.p1[0]
    t.do(0, { type: 'REROLL', round: 0, n: 0 })
    expect(t.try(1, { type: 'LOCK', round: 0, card, situation: old })).toMatchObject({ ok: false, error: { code: 'new_line' } })
    expect(t.s.round!.locks.p1).toBeUndefined()
    t.do(1, { type: 'LOCK', round: 0, card, situation: t.s.round!.situation.id })
    expect(t.s.round!.locks.p1.card).toBe(card)
  })

  it('counts a repeated reroll or spin once', () => {
    const t = new Table(3)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 1 } })
    t.do(0, { type: 'START' })
    t.ready()
    for (let i = 0; i < 3; i++) t.do(0, { type: 'REROLL', round: 0, n: 0 })
    expect(t.view(0).round!.rerolls).toBe(1)
    t.all((i) => ({ type: 'LOCK', round: 0, card: t.s.round!.hands[`p${i}`][0] }))
    t.all(() => ({ type: 'DONE', round: 0, phase: 'SHOW' }))
    t.all((i) => ({ type: 'VOTE', round: 0, target: i ? 'p0' : 'p1' }))
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    for (let i = 0; i < 3; i++) t.do(0, { type: 'DARE', n: 0 })
    expect(t.view(0).dare!.n).toBe(1)
  })
})

describe('people who come and go around the edges', () => {
  it('gives no dare and no title to someone who joined after the last cards', () => {
    const t = new Table(3)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 1 } })
    t.do(0, { type: 'START' })
    t.toVote()
    t.all((i) => ({ type: 'VOTE', round: 0, target: `p${(i + 1) % 3}` }))
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    expect(t.view(0).canDare).toBe(false)
    t.join(3)
    expect(t.view(0).members).toHaveLength(4)
    expect(t.view(0).canDare).toBe(false)
    expect(t.view(0).awards.flatMap((a) => a.ids)).not.toContain('p3')
  })

  it('takes the masks off when the round is dealt again for two', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    t.s.round!.twist = 'mask'
    t.join(3)
    t.do(1, { type: 'LEAVE' })
    t.do(2, { type: 'LEAVE' })
    expect(t.s.round!.players).toEqual(['p0', 'p3'])
    expect(t.view(0).round!.twist).toBeNull()
  })
})

describe('cutting text', () => {
  it('never leaves half an emoji', () => {
    expect(cut('abc😂', 4)).toBe('abc')
    expect(cut('abc😂', 5)).toBe('abc😂')
    expect(cut('😂'.slice(1) + 'x', 9)).toBe('x')
    expect(cut('😂😂 tiền', 60)).toBe('😂😂 tiền')
  })
})

describe('charm', () => {
  it('climbs through every rank and stops at the top', () => {
    expect(rankOf(0)).toMatchObject({ rank: RANKS[0], next: RANKS[1], part: 0 })
    RANKS.forEach((r, i) => {
      expect(rankOf(r.from).rank).toBe(r)
      if (i) expect(rankOf(r.from - 1).rank).toBe(RANKS[i - 1])
    })
    expect(rankOf(9999)).toMatchObject({ next: null, part: 1 })
  })

  it('counts rounds, wins and the title, and nothing for whoever only watched', () => {
    const t = new Table(3)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 2 } })
    t.do(0, { type: 'START' })
    for (let round = 0; round < 2; round++) {
      t.toVote()
      t.all((i) => ({ type: 'VOTE', round, target: i ? 'p0' : 'p1' }))
      t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
    }
    t.join(3)
    expect([0, 1, 3].map((i) => matchPoints(t.view(i)))).toEqual([11, 2, 0])
    expect(t.view(0).match).toBe(1)
    t.do(0, { type: 'AGAIN' })
    t.do(0, { type: 'START' })
    expect(t.view(0).match).toBe(2)
  })
})

describe('the front page', () => {
  it('has something to say about any match, and says the same on every screen', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const n = 3 + (seed % 6)
      const t = new Table(n, seed)
      const rounds = 1 + (seed % 5)
      t.do(0, { type: 'SETTINGS', settings: { rounds } })
      t.do(0, { type: 'START' })
      for (let round = 0; round < rounds; round++) {
        t.ready()
        t.all((i) => ({ type: 'LOCK', round, card: t.s.round!.hands[`p${i}`][0], bet: t.rng() < 0.3 && t.view(i).me!.canBet, ...(t.rng() < 0.2 && round < 2 ? { text: `câu của ${i}` } : {}) }))
        t.laugh()
        t.all((i) => ({ type: 'VOTE', round, target: `p${(i + 1 + Math.floor(t.rng() * (n - 1))) % n}` }))
        t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
      }
      expect(t.s.phase).toBe('FINAL')
      const page = frontPage(t.view(null))
      expect(frontPage(t.view(1))).toEqual(page)
      expect(page.stories.length).toBeGreaterThan(0)
      expect(page.stories.length).toBeLessThanOrEqual(4)
      expect(new Set(page.stories.map((s) => s.title)).size).toBe(page.stories.length)
      expect(readOut(page)).not.toMatch(/undefined|null|NaN|""/)
    }
  })
})

describe('the last one asks', () => {
  /** Everyone laughs at p0, p0 at p1: p2 and whoever comes after are level at the bottom. */
  const playRound = (t: Table) => {
    const round = t.round
    t.toVote()
    t.all((i) => ({ type: 'VOTE', round, target: i ? 'p0' : 'p1' }))
  }
  it('lets the player at the bottom write the next situation, once', () => {
    const t = new Table(3)
    t.do(1, { type: 'ADD_LINE', text: 'Câu viết ở phòng chờ' })
    t.do(1, { type: 'ADD_LINE', text: 'Thêm một câu nữa nè' })
    t.do(0, { type: 'START' })
    playRound(t)
    expect(t.view(null).asker).toMatchObject({ id: 'p2', name: 'Người 2', ready: false })
    expect(t.try(1, { type: 'ADD_LINE', text: 'Tui cũng muốn ra đề' })).toMatchObject({ ok: false })
    expect(t.view(null).asker).toMatchObject({ ready: false })
    expect(t.view(null).customCount).toBe(1)
    t.do(2, { type: 'ADD_LINE', text: 'Người 0 thắng nhờ hối lộ' })
    expect(t.view(null).asker).toMatchObject({ ready: true })
    expect(JSON.stringify(t.view(0))).not.toContain('hối lộ')
    // The same line sent again by a phone that missed the answer is fine, another one is not.
    t.do(2, { type: 'ADD_LINE', text: 'Người 0 thắng nhờ hối lộ' })
    expect(t.try(2, { type: 'ADD_LINE', text: 'Thêm câu nữa cho đã' })).toMatchObject({ ok: false })
    expect(t.view(null).customCount).toBe(2)
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    t.ready()
    expect(t.view(0).round!.situation).toMatchObject({ text: 'Người 0 thắng nhờ hối lộ', label: '🥄 Người 2 ra đề' })
    expect(t.view(0).asker).toBeNull()
  })
  it('keeps the credit and the line when people come and go', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    playRound(t)
    t.do(2, { type: 'LEAVE' })
    expect(t.view(null).asker!.id).toBe('p1')
    t.do(1, { type: 'ADD_LINE', text: 'Người 2 bỏ của chạy lấy người' })
    t.join(9, 'Người 2')
    expect(t.view(null).asker).toMatchObject({ id: 'p1', ready: true })
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    // Down to one player at the table: dealt again, with the same situation.
    const text = t.s.round!.situation.text
    expect(text).toBe('Người 2 bỏ của chạy lấy người')
    t.join(5)
    t.do(0, { type: 'LEAVE' })
    expect(t.s.round!.situation.text).toBe(text)
  })
  it('does not push a line that was never played into the next match', () => {
    const t = new Table(3)
    t.do(0, { type: 'START' })
    playRound(t)
    t.do(2, { type: 'ADD_LINE', text: 'Câu này chưa kịp chơi' })
    t.do(0, { type: 'END' })
    t.do(0, { type: 'AGAIN' })
    expect(t.s.custom).toHaveLength(1)
    expect(t.s.custom[0].next).toBeUndefined()
  })
  it('asks nobody after the last round, in a story, or while everyone is level', () => {
    const t = new Table(3)
    t.do(0, { type: 'SETTINGS', settings: { rounds: 1 } })
    t.do(0, { type: 'START' })
    playRound(t)
    expect(t.view(0).asker).toBeNull()
    const story = new Table(3)
    story.do(0, { type: 'SETTINGS', settings: { mode: 'story' } })
    story.do(0, { type: 'START' })
    playRound(story)
    expect(story.view(0).asker).toBeNull()
    const level = new Table(3)
    level.do(0, { type: 'START' })
    level.toVote()
    level.all((i) => ({ type: 'VOTE', round: 0, target: `p${(i + 1) % 3}` }))
    expect(level.view(0).asker).toBeNull()
  })
})

describe('somebody else\'s line', () => {
  const start = (n: number, seed: number) => {
    const t = new Table(n, seed)
    t.do(0, { type: 'START' })
    t.s.round!.twist = 'mix'
    t.ready()
    return t
  }
  it('puts every line under another picture, none lost and none on its own', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const n = 2 + (seed % 7)
      const t = start(n, seed)
      const cards = Array.from({ length: n }, (_, i) => t.s.round!.hands[`p${i}`][0])
      const lines = cards.map((c, i) => (i === 1 ? 'câu tự viết' : cardById(c)!.text))
      t.all((i) => ({ type: 'LOCK', round: 0, card: cards[i], ...(i === 1 && { text: 'câu tự viết' }), ...(i === 0 && { plain: true }) }))
      const shown = t.view(null).round!.entries
      expect(shown.map((e) => e.card)).toEqual(cards)
      expect(shown.map((e) => e.text).sort()).toEqual([...lines].sort())
      shown.forEach((e) => {
        expect(e.words).not.toBe(e.name)
        expect(e.text).toBe(lines[Number(e.words!.slice(-1))])
        expect(e.plain).toBe(false)
      })
    }
  })
  it('counts the written line for whoever wrote it, not for whoever got it', () => {
    const t = start(3, 4)
    t.all((i) => ({ type: 'LOCK', round: 0, card: t.s.round!.hands[`p${i}`][0], ...(i === 1 && { text: 'câu tự viết' }) }))
    t.laugh()
    t.all((i) => ({ type: 'VOTE', round: 0, target: `p${(i + 1) % 3}` }))
    t.do(0, { type: 'NEXT', round: 0, phase: 'RESULT' })
    expect([0, 1, 2].map((i) => t.view(i).me!.edits)).toEqual([2, 1, 2])
  })
})

describe('the machine', () => {
  const seat = (n: number, seed = 1) => {
    const t = new Table(n, seed)
    t.do(0, { type: 'SETTINGS', settings: { bot: true, rounds: 6 } })
    return t
  }

  it('sits in, plays any card, and never keeps people waiting or votes', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const n = 2 + (seed % 5)
      const t = seat(n, seed)
      expect(t.view(0).members.map((m) => m.id)).toContain('bot')
      t.do(0, { type: 'START' })
      for (let round = 0; round < 6; round++) {
        t.ready()
        expect(t.s.phase).toBe('PICK')
        const hand = t.s.round!.hands.bot
        t.lock()
        expect(t.s.phase).toBe('SHOW')
        expect(hand).toContain(t.s.round!.locks.bot.card)
        t.laugh()
        expect(t.s.round!.duel).toBe(n === 2)
        if (n === 2) t.all(() => ({ type: 'VOTE', round, target: 'bot', weight: 1 + Math.floor(t.rng() * 5) }))
        t.all((i) => ({ type: 'VOTE', round, target: n > 2 && t.rng() < 0.4 ? 'bot' : `p${(i + 1) % n}`, weight: 1 + Math.floor(t.rng() * 5) }))
        expect(t.s.phase).toBe('RESULT')
        expect(t.view(0).asker?.id).not.toBe('bot')
        expect(t.s.history[round].entries).toHaveLength(n + 1)
        t.do(0, { type: 'NEXT', round, phase: 'RESULT' })
      }
      expect(t.s.phase).toBe('FINAL')
      if (t.view(0).canDare) {
        t.do(0, { type: 'DARE' })
        expect(t.s.dare!.id).not.toBe('bot')
      }
      expect(readOut(frontPage(t.view(null)))).not.toMatch(/undefined|null|NaN/)
    }
  })

  it('is rated like everybody else when two people play, so one of them can win alone', () => {
    const play = (stars: { p0: number; p1: number; bot: [number, number] }) => {
      const t = seat(2)
      t.do(0, { type: 'START' })
      t.toVote()
      t.do(0, { type: 'VOTE', round: 0, target: 'bot', weight: stars.bot[0] })
      expect(t.view(0).me!.rated).toEqual(['bot'])
      expect(t.view(0).members.find((m) => m.id === 'p0')!.done).toBe(false)
      // Tapped twice: the first answer stays.
      t.do(0, { type: 'VOTE', round: 0, target: 'bot', weight: 5 })
      t.do(0, { type: 'VOTE', round: 0, target: 'p1', weight: stars.p1 })
      t.do(1, { type: 'VOTE', round: 0, target: 'p0', weight: stars.p0 })
      expect(t.s.phase).toBe('VOTE')
      t.do(1, { type: 'VOTE', round: 0, target: 'bot', weight: stars.bot[1] })
      expect(t.s.phase).toBe('RESULT')
      return t.s.history[0].winners
    }
    expect(play({ p0: 5, p1: 3, bot: [1, 5] })).toEqual(['p0'])
    expect(play({ p0: 2, p1: 4, bot: [4, 3] })).toEqual(['p1'])
    expect(play({ p0: 2, p1: 1, bot: [3, 4] })).toEqual(['bot'])
  })

  it('keeps its name to itself', () => {
    const t = seat(3)
    t.do(0, { type: 'START' })
    t.do(0, { type: 'KICK', id: 'bot' })
    expect(t.join(5, 'máy đánh đại').ok).toBe(false)
    const lobby = new Table(2)
    expect(lobby.join(5, 'Máy Đánh Đại').ok).toBe(true)
    lobby.do(0, { type: 'SETTINGS', settings: { bot: true } })
    expect(new Set(lobby.view(0).members.map((m) => m.name)).size).toBe(4)
  })

  it('makes room after the match, and stays when somebody only comes back', () => {
    const t = seat(7)
    t.now += OFFLINE_MS + 1
    expect(t.join(6, 'Người 6').ok).toBe(true)
    expect(t.view(0).members).toHaveLength(8)
    t.do(0, { type: 'START' })
    expect(t.join(7)).toMatchObject({ ok: false, error: { message: expect.stringContaining('Máy Đánh Đại') } })
    t.toVote()
    t.all((i) => ({ type: 'VOTE', round: 0, target: `p${(i + 1) % 7}` }))
    t.do(0, { type: 'END' })
    expect(t.s.phase).toBe('FINAL')
    expect(t.join(7).ok).toBe(true)
    expect(t.view(0).history[0].entries.map((e) => e.name)).toContain('Máy Đánh Đại')
  })

  it('does not count as a person', () => {
    const alone = seat(1)
    expect(alone.try(0, { type: 'START' })).toMatchObject({ ok: false, error: { code: 'need_players' } })
    const t = seat(2)
    t.do(0, { type: 'START' })
    t.do(0, { type: 'LEAVE' })
    expect(t.s.phase).toBe('LOBBY')
    expect(t.s.ownerId).toBe('p1')
    t.do(1, { type: 'LEAVE' })
    expect(t.s.ownerId).not.toBe('bot')
  })

  it('gives up its seat to a person, and leaves when told to', () => {
    const t = seat(7)
    expect(t.view(0).members).toHaveLength(8)
    expect(t.join(7).ok).toBe(true)
    expect(t.view(0).members.map((m) => m.id)).not.toContain('bot')
    expect(t.view(0).settings.bot).toBe(false)
    t.do(0, { type: 'SETTINGS', settings: { bot: true } })
    expect(t.view(0).members).toHaveLength(8)
    const small = seat(3)
    small.do(0, { type: 'KICK', id: 'bot' })
    expect(small.view(0)).toMatchObject({ settings: { bot: false } })
    small.do(0, { type: 'SETTINGS', settings: { bot: true } })
    small.do(0, { type: 'SETTINGS', settings: { bot: false } })
    expect(small.view(0).members).toHaveLength(3)
  })
})
