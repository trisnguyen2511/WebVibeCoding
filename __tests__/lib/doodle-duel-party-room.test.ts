// Party mode, phase 2: the host's seat-0 view ↔ the world, guest actions applied on
// the host, forfeits, the lobby room reducers + start rules, the circle diagram,
// the HUD helpers, the hub relay packing and aiming square to any seat.

import { COUNTDOWN_MS, GameState, createGame, forfeit, getFighter, isAlive, step } from '@/lib/games/doodle-duel/engine'
import { aimRight, pointAtTargetDepth, pointOnAimPlane } from '@/lib/games/doodle-duel/interaction'
import { makeCamera } from '@/lib/games/doodle-duel/camera-model'
import { NET_CAPS, NET_CAPS_PARTY, NET_ME, NET_VERSION } from '@/lib/games/doodle-duel/netcode'
import {
  PartyMode,
  applyGuestAction,
  applySeatAction,
  createPartyGame,
  hostEventsToWorld,
  hostIdOfWorld,
  hostViewToWorld,
  partyId,
  readRefusal,
  toSeatView,
  worldIdOfHost,
} from '@/lib/games/doodle-duel/party'
import {
  HOST_KEY,
  HostRoom,
  circleInstruction,
  neighbourText,
  newHostRoom,
  readPartyStart,
  readRoster,
  roomIsLegacy,
  roomJoin,
  roomLeave,
  roomResetReady,
  roomSetCam,
  roomSetMode,
  roomSetReady,
  roomStartCheck,
  roomTeams,
  roomToggleTeam,
  rosterFor,
  seatDiagramPoints,
  seatNeighbours,
  teamCounts,
} from '@/lib/games/doodle-duel/party-room'
import { inkFit, partyHeadline, partyResults, partyStrip, stripKey, tagPlacement } from '@/lib/games/doodle-duel/party-view'
import { groupStatus, hubRoute, packRelay, unpackRelay } from '@/lib/games/p2p'
import type { InkPoint } from '@/lib/games/doodle-duel/ink'
import { quickFrom } from '@/lib/games/doodle-duel/quick-settings'
import { dot, len, v3 } from '@/lib/games/doodle-duel/vec'

const card = (i: number) => ({ name: `P${i}`, avatar: '🙂', glove: 'magic' })
const cards = (n: number) => Array.from({ length: n }, (_, i) => card(i))

function world(n: number, mode: PartyMode = 'ffa', teams?: number[]): GameState {
  const s = createPartyGame({ seed: 11, hazards: false, gifts: false, mode, players: cards(n), teams })
  step(s, COUNTDOWN_MS)
  return s
}
const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error(`no fighter ${id}`)
  return x
}

// ── host's seat-0 view ↔ world ────────────────────────────────

describe('host view ↔ world', () => {
  it('ids: me ↔ p0, others unchanged', () => {
    expect(worldIdOfHost(NET_ME)).toBe('p0')
    expect(worldIdOfHost('p3')).toBe('p3')
    expect(hostIdOfWorld('p0')).toBe(NET_ME)
    expect(hostIdOfWorld('p2')).toBe('p2')
  })

  it.each([
    ['ffa', undefined],
    ['teams', [1, 0, 0, 1]],
  ] as [PartyMode, number[] | undefined][])('the host view of %s converts back to exactly the world', (mode, teams) => {
    const w = world(4, mode, teams)
    const view = toSeatView(w, 0)
    const back = hostViewToWorld(view, f(w, 'p0').team)
    for (const fw of w.fighters) {
      const fb = f(back, fw.id)
      expect(fb.team).toBe(fw.team)
      expect(fb.body.x).toBeCloseTo(fw.body.x, 6)
      expect(fb.body.z).toBeCloseTo(fw.body.z, 6)
      expect(fb.hp).toBe(fw.hp)
    }
    expect(back.fighters.map((x) => x.id).sort()).toEqual(w.fighters.map((x) => x.id).sort())
  })

  it('events: me → p0 and ids inside follow', () => {
    const ev = hostEventsToWorld([{ type: 'ko', fighterId: NET_ME } as never, { type: 'ko', fighterId: 'p2' } as never], 0)
    expect(ev).toEqual([expect.objectContaining({ fighterId: 'p0' }), expect.objectContaining({ fighterId: 'p2' })])
  })

  it('a guest action on the host view does what it does on the world', () => {
    const w = world(4)
    const view = toSeatView(w, 0)
    // Seat 2 targets seat 0 (the host) in its own view: 'p0' there.
    applySeatAction(w, 2, { a: 'target', id: 'p0' })
    applyGuestAction(view, 2, { a: 'target', id: 'p0' })
    const back = hostViewToWorld(view, f(w, 'p0').team)
    expect(f(back, 'p2').targetId).toBe(f(w, 'p2').targetId)
    expect(f(w, 'p2').targetId).toBe('p0')
  })

  it('a guest action from seat 0 (the host itself) or an unknown seat does nothing', () => {
    const view = toSeatView(world(3), 0)
    expect(applyGuestAction(view, 0, { a: 'target', id: 'p1' })).toEqual([])
    expect(applyGuestAction(view, 9, { a: 'target', id: 'p1' })).toEqual([])
  })
})

// ── forfeit (a phone dropped) ─────────────────────────────────

describe('forfeit', () => {
  it('knocks the fighter out and places it; the match goes on with 3 left', () => {
    const w = world(4)
    const ev = forfeit(w, 'p2')
    expect(isAlive(f(w, 'p2'))).toBe(false)
    expect(ev.some((e) => e.type === 'ko')).toBe(true)
    expect(w.phase).toBe('fight')
  })

  it('ends the match when only one side is left', () => {
    const w = world(2)
    forfeit(w, 'p1')
    expect(w.phase).toBe('over')
    expect(w.winnerTeam).toBe(f(w, 'p0').team)
  })

  it('is a no-op for someone already out or after the match', () => {
    const w = world(3)
    forfeit(w, 'p1')
    expect(forfeit(w, 'p1')).toEqual([])
    const d = createGame({ seed: 1, hazardsEnabled: false, pvp: true }, [])
    expect(() => forfeit(d, 'nobody')).not.toThrow()
  })
})

// ── the lobby room ────────────────────────────────────────────

const hello = (i: number, caps = NET_CAPS_PARTY) => ({ v: NET_VERSION, player: card(i), caps })

function roomOf(n: number): HostRoom {
  let r = newHostRoom(card(0), NET_CAPS_PARTY)
  for (let i = 1; i < n; i++) r = roomJoin(r, `g${i}`, hello(i)).room
  return r
}

describe('party room', () => {
  it('seats newcomers in order, refreshes a repeat hello, refuses the 7th', () => {
    let r = roomOf(6)
    expect(r.members.map((m) => m.key)).toEqual([HOST_KEY, 'g1', 'g2', 'g3', 'g4', 'g5'])
    const again = roomJoin(r, 'g2', { ...hello(2), player: { ...card(2), name: 'Lan' } })
    expect(again.verdict.ok).toBe(true)
    expect(again.room.members[2].player.name).toBe('Lan')
    const full = roomJoin(r, 'g6', hello(6))
    expect(full.verdict).toEqual(expect.objectContaining({ ok: false, reason: 'full' }))
    r = full.room
    expect(r.members).toHaveLength(6)
  })

  it('refuses late joiners once started and reopens after the match', () => {
    const r = { ...roomOf(3), started: true }
    expect(roomJoin(r, 'late', hello(9)).verdict).toEqual(expect.objectContaining({ ok: false, reason: 'started' }))
    expect(roomJoin(roomResetReady(r), 'late', hello(9)).verdict.ok).toBe(true)
  })

  it('an older build makes it a classic 1v1: nobody else gets in', () => {
    let r = newHostRoom(card(0), NET_CAPS_PARTY)
    const j = roomJoin(r, 'old', hello(1, NET_CAPS))
    expect(j.verdict).toEqual({ ok: true, legacy: true })
    r = j.room
    expect(roomIsLegacy(r)).toBe(true)
    expect(roomJoin(r, 'g2', hello(2)).verdict.ok).toBe(false)
  })

  it('leaving moves everyone after up a seat; the host never leaves', () => {
    const r = roomLeave(roomOf(4), 'g1')
    expect(r.members.map((m) => m.key)).toEqual([HOST_KEY, 'g2', 'g3'])
    expect(roomLeave(r, HOST_KEY)).toBe(r)
  })

  it('no camera = not ready (AR is mandatory), and ready waits for a camera that failed', () => {
    let r = roomSetReady(roomOf(2), 'g1', true)
    expect(r.members[1].ready).toBe(true)
    r = roomSetCam(r, 'g1', false)
    expect(r.members[1].ready).toBe(false)
    expect(roomSetReady(r, 'g1', true).members[1].ready).toBe(false)
    r = roomSetReady(roomSetCam(r, 'g1', true), 'g1', true)
    expect(r.members[1].ready).toBe(true)
  })

  it('start: needs 2+, every camera OK, everyone ready, both teams filled', () => {
    expect(roomStartCheck(roomOf(1)).ok).toBe(false)
    let r = roomOf(3)
    expect(roomStartCheck(r)).toEqual({ ok: false, reason: expect.stringContaining('Sẵn sàng') })
    r = roomSetReady(roomSetReady(r, 'g1', true), 'g2', true)
    expect(roomStartCheck(r).ok).toBe(true)
    expect(roomStartCheck(roomSetCam(r, 'g2', false)).reason).toContain('Camera của P2')
    let t = roomSetMode(r, 'teams')
    expect(roomTeams(t)).toEqual([0, 1, 0])
    expect(roomStartCheck(t).ok).toBe(true)
    t = roomToggleTeam(t, 1)
    expect(teamCounts(roomTeams(t))).toEqual([3, 0])
    expect(roomStartCheck(t).reason).toContain('Mỗi đội')
  })

  it('FFA: everyone their own team; a newcomer in teams mode joins the smaller team', () => {
    expect(roomTeams(roomOf(4))).toEqual([0, 1, 2, 3])
    let t = roomSetMode(roomOf(2), 'teams')
    t = roomToggleTeam(t, 1) // both on A
    t = roomJoin(t, 'g2', hello(2)).room
    expect(t.members[2].team).toBe(1)
  })

  it('after a match guests press ready again; the host stays ready', () => {
    const r = roomResetReady(roomSetReady({ ...roomOf(2), started: true }, 'g1', true))
    expect(r.started).toBe(false)
    expect(r.members.map((m) => m.ready)).toEqual([true, false])
  })

  it('the roster message reads back the same; junk does not', () => {
    const r = roomSetMode(roomOf(3), 'teams')
    const msg = rosterFor(r, 2)
    const back = readRoster(JSON.parse(JSON.stringify(msg)))
    expect(back).toEqual(expect.objectContaining({ you: 2, mode: 'teams', maxPlayers: 6 }))
    expect(back?.seats.map((x) => x.team)).toEqual([0, 1, 0])
    expect(readRoster({ you: 'x' })).toBeNull()
    expect(readRoster(null)).toBeNull()
    expect(readPartyStart({ you: 1 })).toBeNull()
    expect(readRefusal('full')).toBe('full')
    expect(readRefusal('nope')).toBeNull()
  })
})

// ── the circle diagram ────────────────────────────────────────

describe('standing in the circle', () => {
  it('neighbours: next seat on your left, previous on your right; none for 2', () => {
    expect(seatNeighbours(2, 0)).toBeNull()
    expect(seatNeighbours(4, 0)).toEqual({ left: 1, right: 3 })
    expect(seatNeighbours(4, 3)).toEqual({ left: 0, right: 2 })
    expect(neighbourText(['An', 'Bình', 'Chi'], 0)).toBe('Bên trái bạn là Bình, bên phải là Chi.')
    expect(neighbourText(['An', 'Bình'], 0)).toBe('Đứng đối diện Bình.')
  })

  it('instructions: face each other for 2, a clockwise circle for more', () => {
    expect(circleInstruction(2)).toContain('đối diện')
    expect(circleInstruction(5)).toContain('vòng tròn')
    expect(circleInstruction(5)).toContain('chiều kim đồng hồ')
  })

  it('diagram: the viewer at the bottom, the next seat clockwise (seen from above) to their left', () => {
    const pts = seatDiagramPoints(4, 2, 10)
    const mine = pts.find((p) => p.seat === 2)
    expect(mine?.x).toBeCloseTo(0, 6)
    expect(mine?.y).toBeCloseTo(10, 6)
    // Seat 3 is on seat 2's left: facing the middle (up the screen), left is −x.
    const next = pts.find((p) => p.seat === 3)
    expect(next?.x).toBeLessThan(0)
    expect(pts).toHaveLength(4)
  })
})

// ── HUD helpers ───────────────────────────────────────────────

describe('party HUD', () => {
  it('strip: everyone but me, friends marked in teams, the selected one flagged', () => {
    const view = toSeatView(world(4, 'teams', [0, 1, 0, 1]), 0)
    const strip = partyStrip(view)
    expect(strip.map((e) => e.id)).toEqual(['p1', 'p2', 'p3'])
    expect(strip.find((e) => e.id === 'p2')?.friend).toBe(true)
    expect(strip.filter((e) => e.selected)).toHaveLength(1)
    expect(strip.find((e) => e.selected)?.friend).toBe(false)
    expect(stripKey(strip)).toBe(stripKey(partyStrip(view)))
  })

  it('tag placement: on screen as is; off screen pinned to the side they stand', () => {
    expect(tagPlacement({ x: 100, y: 200, behind: false }, 390, 844, 0)).toEqual(expect.objectContaining({ edge: null, x: 100, y: 200 }))
    expect(tagPlacement({ x: -500, y: 200, behind: false }, 390, 844, 1.2).edge).toBe('left')
    expect(tagPlacement({ x: 900, y: 200, behind: false }, 390, 844, -1.2).edge).toBe('right')
    // Behind you: the bearing decides.
    expect(tagPlacement({ x: 200, y: 200, behind: true }, 390, 844, 2.5).edge).toBe('left')
  })

  it('ink fits any drawing into the card, centred', () => {
    const a: InkPoint = [0.1, 0.1]
    const b: InkPoint = [0.3, 0.5]
    const fit = inkFit([{ points: [a, b] }], 84, 8)
    const [ax, ay] = fit(a)
    const [bx, by] = fit(b)
    for (const v of [ax, ay, bx, by]) {
      expect(v).toBeGreaterThanOrEqual(8 - 1e-9)
      expect(v).toBeLessThanOrEqual(76 + 1e-9)
    }
    expect((ax + bx) / 2).toBeCloseTo(42, 6)
  })

  it('results + headline', () => {
    const w = world(3)
    forfeit(w, 'p2')
    forfeit(w, 'p1')
    const view = toSeatView(w, 0)
    const rows = partyResults(view)
    expect(rows[0]).toEqual(expect.objectContaining({ place: 1, you: true }))
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3])
    expect(partyHeadline('ffa', view.winnerTeam, f(view, NET_ME).team, 1).title).toContain('thắng')
    expect(partyHeadline('teams', 1, 0, 3).title).toContain('thua')
    expect(partyHeadline('ffa', null, 0, null).title).toBe('Hoà!')
  })
})

// ── the hub relay ─────────────────────────────────────────────

describe('hub relay packing', () => {
  it('one guest gets the classic {to, batch} (older builds read it)', () => {
    const p = packRelay('H', { a: [1, 2] }, [9])
    expect(p).toEqual({ from: 'H', to: 'a', batch: [1, 2, 9] })
    expect(unpackRelay(p as Record<string, unknown>, 'a', 'H')).toEqual([1, 2, 9])
  })

  it('several guests share one packet: each reads its own then the shared part', () => {
    const p = packRelay('H', { a: [1], b: [], c: [3] }, [7, 8]) as Record<string, unknown>
    expect(p.to).toBe('*')
    expect(unpackRelay(p, 'a', 'H')).toEqual([1, 7, 8])
    expect(unpackRelay(p, 'b', 'H')).toEqual([7, 8])
    expect(unpackRelay(p, 'c', 'H')).toEqual([3, 7, 8])
    // Not my host's packet → nothing.
    expect(unpackRelay(p, 'a', 'X')).toEqual([])
  })

  it('nothing to send → no packet', () => {
    expect(packRelay('H', {}, [1])).toBeNull()
    expect(packRelay('H', { a: [], b: [] }, [])).toBeNull()
  })

  it('hub routes only messages addressed to it', () => {
    expect(hubRoute({ to: 'H', from: 'g1' }, 'H')).toBe('g1')
    expect(hubRoute({ to: 'Z', from: 'g1' }, 'H')).toBeNull()
    expect(hubRoute({ to: 'H' }, 'H')).toBeNull()
  })

  it('a group of links reads as its worst live link', () => {
    expect(groupStatus(['open', 'relay'])).toBe('relay')
    expect(groupStatus(['open', 'closed'])).toBe('open')
    expect(groupStatus(['closed', 'closed'])).toBe('closed')
    expect(groupStatus(['open', 'lost'])).toBe('lost')
    expect(groupStatus([])).toBe('waiting')
  })
})

// ── aiming at any seat ────────────────────────────────────────

describe('aim plane', () => {
  const cam = makeCamera(390, 844)

  it('with no normal it is the duel depth plane', () => {
    const a = pointOnAimPlane(cam, 195, 300, v3(0, 1.6, -8))
    const b = pointAtTargetDepth(cam, 195, 300, -8)
    expect(a).toEqual(b)
    expect(aimRight(null)).toEqual(v3(1, 0, 0))
  })

  it('a normal square to the line hits the plane through the target', () => {
    const target = v3(0, 1.6, -8)
    const n = v3(0, 0, -1)
    const p = pointOnAimPlane(cam, 195, 422, target, n)
    expect(dot({ x: p.x - target.x, y: p.y - target.y, z: p.z - target.z }, n)).toBeCloseTo(0, 6)
    // Right of "looking along -z" is +x; looking along +x it is +z.
    expect(aimRight(n).x).toBeCloseTo(1, 9)
    expect(aimRight(n).z).toBeCloseTo(0, 9)
    const r = aimRight(v3(1, 0, 0))
    expect(r.z).toBeCloseTo(1, 9)
    expect(len(r)).toBeCloseTo(1, 9)
  })
})

describe('quick settings: live ink', () => {
  it('defaults on, keeps an explicit off', () => {
    const base = { sound: true, music: true, haptics: true, sensitivity: 'mid' as const, leftHanded: false }
    expect(quickFrom(base).inkLive).toBe(true)
    expect(quickFrom({ ...base, inkLive: false }).inkLive).toBe(false)
  })
})
