import {
  addExtra, addPlayer, COLORS, deal, destination, emptyBoard, extraLabel, finishRound, hit, isMember, join, makeCode, MAX_EXTRAS, MAX_PLAYERS, mergeBoard,
  newer, newRoom, parseMsg, parseRoom, ranking, removeMember, seat, setColor, setSettings, skip, SLOTS, startRound, toLobby, type Board, type RoomState, type Tile,
} from '@/lib/chop-mau/core'

/** A repeatable "random": the same numbers every run. */
const dice = (seed = 1) => {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `phone${i + 1}0`)
const roomOf = (n: number): RoomState => ids(n).slice(1).reduce((r, id, i) => addPlayer(r, id, `P${i + 2}`), newRoom(ids(n)[0], 'P1'))
const tile = (n: number, s: number, at: string, x2 = false): Tile => ({ n, s, at, x2 })

describe('colours', () => {
  it('gives every seat its own colour and its own icon', () => {
    expect(COLORS).toHaveLength(MAX_PLAYERS)
    expect(new Set(COLORS.map((c) => c.hex)).size).toBe(COLORS.length)
    expect(new Set(COLORS.map((c) => c.icon)).size).toBe(COLORS.length)
    expect(new Set(COLORS.map((c) => c.name)).size).toBe(COLORS.length)
  })
})

describe('merging two copies of a colour', () => {
  it('keeps the one that moved more often', () => {
    expect(newer(tile(3, 1, 'aaaaaa'), tile(4, 1, 'bbbbbb')).n).toBe(4)
    expect(newer(tile(4, 1, 'bbbbbb'), tile(3, 9, 'aaaaaa')).n).toBe(4)
  })
  it('lets a tap win over a rescue that reached the same step', () => {
    expect(newer(tile(4, 2, 'aaaaaa'), tile(4, 3, 'bbbbbb')).s).toBe(3)
  })
  it('gives the same answer whichever copy comes first', () => {
    const pairs: [Tile, Tile][] = [
      [tile(1, 0, 'aaaaaa'), tile(1, 0, 'bbbbbb')],
      [tile(2, 1, 'aaaaaa', true), tile(2, 1, 'aaaaaa', false)],
      [tile(5, 2, 'cccccc'), tile(4, 7, 'aaaaaa')],
    ]
    for (const [a, b] of pairs) expect(newer(a, b)).toEqual(newer(b, a))
  })
  it('merges a whole board colour by colour and keeps colours only one side has', () => {
    const mine: Board = emptyBoard()
    const theirs: Board = emptyBoard()
    mine[0] = tile(2, 2, 'aaaaaa')
    theirs[0] = tile(3, 3, 'bbbbbb')
    mine[1] = tile(1, 1, 'aaaaaa')
    theirs[2] = tile(1, 0, 'bbbbbb')
    const out = mergeBoard(mine, theirs)
    expect(out[0]).toEqual(theirs[0])
    expect(out[1]).toEqual(mine[1])
    expect(out[2]).toEqual(theirs[2])
    expect(out[3]).toBeNull()
  })
})

describe('where a colour jumps', () => {
  it('never stays on the phone it was tapped on while another phone is there', () => {
    const rnd = dice(7)
    const phones = ids(4)
    const board = deal([0, 1, 2, 3], phones, rnd)
    for (let i = 0; i < 500; i++) {
      const c = i % 4
      const from = board[c]!.at
      const next = hit(board, c, phones, from, rnd, true)!
      expect(next.at).not.toBe(from)
      expect(phones).toContain(next.at)
      board[c] = next
    }
  })
  it('prefers a phone that still has a free place', () => {
    const phones = ids(3)
    const board = emptyBoard()
    board[1] = tile(0, 0, phones[1])
    board[2] = tile(0, 0, phones[1])
    board[0] = tile(0, 0, phones[0])
    for (let seed = 1; seed < 40; seed++) expect(destination(board, 0, phones, phones[0], dice(seed))).toBe(phones[2])
  })
  it('stays put when it is the only phone left', () => {
    const board = emptyBoard()
    board[0] = tile(0, 0, 'aaaaaa')
    expect(destination(board, 0, ['aaaaaa'], 'aaaaaa', dice())).toBe('aaaaaa')
  })
  it('deals every colour onto a phone, never more than a phone can show', () => {
    for (let n = 2; n <= MAX_PLAYERS; n++) {
      const phones = ids(n)
      const board = deal(phones.map((_, i) => i), phones, dice(n))
      const load = phones.map((p) => board.filter((t) => t?.at === p).length)
      expect(load.reduce((a, b) => a + b, 0)).toBe(n)
      expect(Math.max(...load)).toBeLessThanOrEqual(SLOTS)
    }
  })
  it('keeps the phones from piling up over a long round', () => {
    const rnd = dice(3)
    const phones = ids(8)
    const board = deal(phones.map((_, i) => i), phones, rnd)
    for (let i = 0; i < 4000; i++) {
      const c = Math.floor(rnd() * 8)
      board[c] = hit(board, c, phones, board[c]!.at, rnd, true)
      expect(Math.max(...phones.map((p) => board.filter((t) => t?.at === p).length))).toBeLessThanOrEqual(SLOTS)
    }
  })
})

describe('points', () => {
  it('scores 1 for a tap, 2 for a double, nothing for a timeout', () => {
    const phones = ids(2)
    const board = emptyBoard()
    board[0] = tile(0, 0, phones[0])
    board[0] = hit(board, 0, phones, phones[0], () => 0.99, true)
    expect(board[0]).toEqual(tile(1, 1, phones[1], false))
    board[0] = { ...board[0]!, x2: true }
    board[0] = hit(board, 0, phones, phones[1], () => 0.99, true)
    expect(board[0]!.s).toBe(3)
    board[0] = skip(board, 0, phones, phones[0], () => 0.5)
    expect(board[0]).toEqual(tile(3, 3, phones[1], false))
  })
  it('never lands a double when doubles are switched off', () => {
    const phones = ids(2)
    const board = emptyBoard()
    board[0] = tile(0, 0, phones[0])
    for (let i = 0; i < 50; i++) {
      board[0] = hit(board, 0, phones, board[0]!.at, () => 0, false)
      expect(board[0]!.x2).toBe(false)
    }
  })
  it('ranks by score and lets equal scores share a place', () => {
    const room = roomOf(4)
    const board = emptyBoard()
    ;[5, 9, 5, 0].forEach((s, c) => { board[c] = tile(s, s, room.players[0].id) })
    const rows = ranking(board, room.players)
    expect(rows.map((r) => [r.name, r.score, r.rank])).toEqual([['P2', 9, 1], ['P1', 5, 2], ['P3', 5, 2], ['P4', 0, 4]])
  })
  it('gives the win to everyone who shares first place, and to nobody at 0', () => {
    const room = startRound(roomOf(3), ids(3), dice())
    const board = room.board.map((t, c) => (t ? { ...t, s: c === 2 ? 1 : 4 } : null))
    expect(finishRound(room, board).players.map((p) => p.wins)).toEqual([1, 1, 0])
    expect(finishRound(room, room.board).players.map((p) => p.wins)).toEqual([0, 0, 0])
  })
})

describe('a phone’s own screen', () => {
  it('keeps a colour in its place while others come and go', () => {
    const rnd = dice(5)
    let slots = seat([], [3], rnd)
    const where = slots.indexOf(3)
    slots = seat(slots, [3, 6], rnd)
    expect(slots.indexOf(3)).toBe(where)
    expect(slots).toHaveLength(SLOTS)
    slots = seat(slots, [3], rnd)
    expect(slots.indexOf(3)).toBe(where)
    expect(slots.filter((c) => c === null)).toHaveLength(1)
  })
  it('grows a place when more colours land than it has, and shrinks back', () => {
    const rnd = dice(2)
    let slots = seat([], [0, 1, 2], rnd)
    expect([...slots].sort()).toEqual([0, 1, 2])
    slots = seat(slots, [slots[0]!], rnd)
    expect(slots).toHaveLength(SLOTS)
  })
})

describe('the room', () => {
  it('seats up to 8 phones, each with a free colour, and no more', () => {
    const room = roomOf(8)
    expect(new Set(room.players.map((p) => p.color)).size).toBe(8)
    expect(addPlayer(room, 'latecomer1', 'X')).toBe(room)
  })
  it('renames a phone that says hello again with another name', () => {
    const room = roomOf(2)
    expect(addPlayer(room, room.players[1].id, '  Tèo   Em ').players[1].name).toBe('Tèo Em')
    expect(addPlayer(room, room.players[1].id, 'P2')).toBe(room)
  })
  it('lets a colour be swapped only for a free one, and only between rounds', () => {
    const room = roomOf(2)
    expect(setColor(room, room.players[1].id, 0)).toBe(room)
    expect(setColor(room, room.players[1].id, 7).players[1].color).toBe(7)
    const playing = startRound(room, ids(2), dice())
    expect(setColor(playing, room.players[1].id, 7)).toBe(playing)
    expect(setSettings(playing, { seconds: 90 })).toBe(playing)
  })
  it('never removes the host', () => {
    const room = roomOf(2)
    expect(removeMember(room, room.host)).toBe(room)
    expect(removeMember(room, room.players[1].id).players).toHaveLength(1)
  })
  it('starts only with two phones present, and leaves the absent ones out of the round', () => {
    const room = roomOf(3)
    expect(startRound(room, [room.host], dice())).toBe(room)
    const round = startRound(room, [room.host, room.players[2].id], dice())
    expect(round.phase).toBe('countdown')
    expect(round.seats).toEqual([room.host, room.players[2].id])
    expect(round.board.map((t) => !!t)).toEqual([true, false, true, false, false, false, false, false])
    expect(toLobby(round).board.every((t) => t === null)).toBe(true)
  })
  it('makes 4-digit room codes', () => {
    for (let seed = 1; seed < 50; seed++) expect(makeCode(dice(seed))).toMatch(/^[1-9]\d{3}$/)
  })
})

describe('spare phones', () => {
  const spare = (i: number) => `spare${i}00`
  it('join the table without a colour, with or without a name', () => {
    let room = roomOf(2)
    room = join(room, spare(1), '', true)
    room = join(room, spare(2), '  Tí ', true)
    expect(room.players).toHaveLength(2)
    expect(room.extras).toEqual([{ id: spare(1), name: '' }, { id: spare(2), name: 'Tí' }])
    expect(extraLabel(room, spare(1))).toBe('Máy phụ 1')
    expect(extraLabel(room, spare(2))).toBe('Máy phụ 2 · của Tí')
    expect(join(room, spare(2), 'Tí', true)).toBe(room)
    expect(isMember(room, spare(1))).toBe(true)
  })
  it('are part of the table when a round starts, but only players get a colour and a rank', () => {
    let room = roomOf(2)
    room = join(join(room, spare(1), '', true), spare(2), '', true)
    const present = [...ids(2), spare(1)]
    const round = startRound(room, present, dice(3))
    expect(round.seats).toEqual([...ids(2), spare(1)])
    expect(round.board.filter(Boolean)).toHaveLength(2)
    const rnd = dice(9)
    const board = round.board
    const visited = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const c = i % 2
      board[c] = hit(board, c, round.seats, board[c]!.at, rnd, false)
      visited.add(board[c]!.at)
    }
    expect(visited).toEqual(new Set(round.seats))
    expect(ranking(board, round.players).map((r) => r.id).sort()).toEqual(ids(2))
    expect(finishRound(round, board).extras).toHaveLength(2)
  })
  it('do not count towards the two players a round needs', () => {
    const room = join(join(newRoom(ids(1)[0], 'P1'), spare(1), '', true), spare(2), '', true)
    expect(startRound(room, [ids(1)[0], spare(1), spare(2)], dice())).toBe(room)
  })
  it('can become a player between rounds, and a player can become a spare phone', () => {
    let room = join(roomOf(2), spare(1), 'Na', true)
    room = join(room, spare(1), 'Na', false)
    expect(room.extras).toHaveLength(0)
    expect(room.players.map((p) => p.name)).toEqual(['P1', 'P2', 'Na'])
    expect(room.players[2].color).toBe(2)
    room = join(room, ids(2)[1], 'P2', true)
    expect(room.players.map((p) => p.name)).toEqual(['P1', 'Na'])
    expect(room.extras).toEqual([{ id: ids(2)[1], name: 'P2' }])
  })
  it('stay what they are in the middle of a round', () => {
    const room = startRound(join(roomOf(2), spare(1), '', true), [...ids(2), spare(1)], dice())
    expect(join(room, spare(1), '', false)).toBe(room)
    expect(join(room, ids(2)[1], 'P2', true)).toBe(room)
    // Someone new can still walk in and wait.
    expect(join(room, spare(2), '', true).extras).toHaveLength(2)
  })
  it('never turn the host into one, and stop at eight', () => {
    let room = roomOf(2)
    expect(join(room, room.host, 'P1', true)).toBe(room)
    for (let i = 1; i <= MAX_EXTRAS; i++) room = addExtra(room, spare(i), '')
    expect(room.extras).toHaveLength(MAX_EXTRAS)
    expect(join(room, spare(9), '', true)).toBe(room)
    // With no place left among the spare phones, a player who asks to be one stays a player.
    expect(join(room, ids(2)[1], 'P2', true)).toBe(room)
  })
  it('keep their place when the table is full of players and one asks for a colour', () => {
    const room = join(roomOf(8), spare(1), '', true)
    expect(join(room, spare(1), 'Na', false).players).toHaveLength(8)
    expect(join(room, spare(1), 'Na', false).extras[0].name).toBe('Na')
  })
  it('leave like anyone else', () => {
    const room = join(roomOf(2), spare(1), '', true)
    expect(removeMember(room, spare(1)).extras).toHaveLength(0)
    expect(removeMember(room, 'nobody0000')).toBe(room)
  })
  it('survive the wire, and a room from an older host simply has none', () => {
    const room = join(roomOf(2), spare(1), 'Tí', true)
    expect(parseRoom(JSON.parse(JSON.stringify(room)))).toEqual(room)
    const { extras: _, ...old } = room
    expect(parseRoom(old)?.extras).toEqual([])
    expect(parseRoom({ ...room, extras: [{ id: room.host, name: '' }] })).toBeNull()
    expect(parseRoom({ ...room, extras: [{ id: spare(1) }] })).toBeNull()
  })
})

describe('what comes off the wire', () => {
  const room = startRound(roomOf(3), ids(3), dice())
  it('reads back what the game itself sends', () => {
    const wire: unknown = JSON.parse(JSON.stringify({ t: 'room', from: room.host, room }))
    expect(parseMsg(wire)).toEqual({ t: 'room', from: room.host, room })
    const t = room.board[0]!
    expect(parseMsg({ t: 'hit', from: room.host, r: 1, c: 0, tile: t })).toEqual({ t: 'hit', from: room.host, r: 1, c: 0, tile: t })
    expect(parseMsg({ t: 'beat', from: room.host, name: 'P1', extra: true, r: 0, board: null })).toEqual({ t: 'beat', from: room.host, name: 'P1', extra: true, r: 0, board: null })
    // An older version of the page says nothing about spare phones: it is a player.
    expect(parseMsg({ t: 'beat', from: room.host, name: 'P1', r: 0, board: null })).toEqual({ t: 'beat', from: room.host, name: 'P1', extra: false, r: 0, board: null })
  })
  it('throws away anything of the wrong shape', () => {
    expect(parseMsg(null)).toBeNull()
    expect(parseMsg({ t: 'hit', from: room.host, r: 1, c: 8, tile: room.board[0] })).toBeNull()
    expect(parseMsg({ t: 'hit', from: room.host, r: 1, c: 0, tile: { n: -1, s: 0, at: room.host, x2: false } })).toBeNull()
    expect(parseMsg({ t: 'room', from: 'someoneelse', room })).toBeNull()
    expect(parseMsg({ t: 'kick', from: room.host, to: room.host, why: 'because' })).toBeNull()
    expect(parseRoom({ ...room, players: [...room.players, room.players[0]] })).toBeNull()
    expect(parseRoom({ ...room, settings: { ...room.settings, seconds: 5 } })).toBeNull()
    expect(parseRoom({ ...room, phase: 'party' })).toBeNull()
  })
  it('cuts a name that is too long', () => {
    const long = { ...room, players: room.players.map((p, i) => (i ? p : { ...p, name: 'x'.repeat(80) })) }
    expect(parseRoom(long)!.players[0].name).toHaveLength(14)
  })
})
