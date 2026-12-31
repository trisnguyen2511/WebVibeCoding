import {
  AUTO_SECONDS, CALL_OUTS, COLS, MAX_NUMBER, MAX_TICKETS, MAX_TICKET_NO, PER_ROW, ROOM_ALPHABET, ROOM_LENGTH, ROWS,
  addTicket, callNumber, callOut, checkTicket, clearMarks, columnOf, columnRange, completeRows, drawNext, emptyGame,
  freshTicketNo, joinRoom, makeRoom, makeTicket, newGame, normalizeRoom, numberWords, openRoom, parseTicketNo,
  removeTicket, replaceTicket, rowNumbers, sanitize, setRole, setSettings, ticketNumbers, toggleMark, undoCall,
  type LoTo, type Ticket,
} from '@/lib/lo-to'

/** Small seeded generator so "random" tests give the same answer every run. */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
  }
}
const key = (t: Ticket) => JSON.stringify(t)

describe('makeTicket', () => {
  const rooms = ['AAAA', 'K7M2', 'ZZ99', 'TET7']
  const tickets: { room: string; no: number; ticket: Ticket }[] = []
  rooms.forEach((room) => { for (let no = 1; no <= 150; no++) tickets.push({ room, no, ticket: makeTicket(room, no) }) })

  it('is 3 rows of 9 cells', () => {
    tickets.forEach(({ ticket }) => {
      expect(ticket).toHaveLength(ROWS)
      ticket.forEach((row) => expect(row).toHaveLength(COLS))
    })
  })
  it('has exactly 5 numbers and 4 blanks in every row', () => {
    tickets.forEach(({ ticket }) => ticket.forEach((row) => {
      expect(row.filter((n) => n !== null)).toHaveLength(PER_ROW)
      expect(row.filter((n) => n === null)).toHaveLength(COLS - PER_ROW)
    }))
  })
  it('has 15 different whole numbers from 1 to 90', () => {
    tickets.forEach(({ ticket }) => {
      const numbers = ticketNumbers(ticket)
      expect(numbers).toHaveLength(ROWS * PER_ROW)
      expect(new Set(numbers).size).toBe(numbers.length)
      numbers.forEach((n) => {
        expect(Number.isInteger(n)).toBe(true)
        expect(n).toBeGreaterThanOrEqual(1)
        expect(n).toBeLessThanOrEqual(MAX_NUMBER)
      })
    })
  })
  it('keeps every number in its own column: 1–9, 10–19 … 80–90', () => {
    tickets.forEach(({ ticket }) => ticket.forEach((row) => row.forEach((n, col) => {
      if (n === null) return
      const [low, high] = columnRange(col)
      expect(n).toBeGreaterThanOrEqual(low)
      expect(n).toBeLessThanOrEqual(high)
      expect(columnOf(n)).toBe(col)
    })))
  })
  it('gives every column at least one number, ascending downwards', () => {
    tickets.forEach(({ ticket }) => {
      for (let col = 0; col < COLS; col++) {
        const down = ticket.map((row) => row[col]).filter((n): n is number => n !== null)
        expect(down.length).toBeGreaterThanOrEqual(1)
        expect(down.length).toBeLessThanOrEqual(ROWS)
        for (let i = 1; i < down.length; i++) expect(down[i]).toBeGreaterThan(down[i - 1])
      }
    })
  })
  it('is the same ticket every time for the same room and number', () => {
    tickets.slice(0, 40).forEach(({ room, no, ticket }) => expect(makeTicket(room, no)).toEqual(ticket))
    expect(key(makeTicket('K7M2', 27))).toBe(key(makeTicket('K7M2', 27)))
  })
  it('gives different players of a room different tickets', () => {
    rooms.forEach((room) => {
      const seen = new Set(tickets.filter((t) => t.room === room).map((t) => key(t.ticket)))
      expect(seen.size).toBe(150)
    })
  })
  it('gives the same ticket number a different ticket in another room', () => {
    expect(key(makeTicket('AAAA', 27))).not.toBe(key(makeTicket('AAAB', 27)))
    expect(key(makeTicket('AAAA', 1))).not.toBe(key(makeTicket('K7M2', 1)))
  })
  it('uses every number and every column size over many tickets', () => {
    const seen = new Set<number>()
    const sizes = new Set<number>()
    tickets.forEach(({ ticket }) => {
      ticketNumbers(ticket).forEach((n) => seen.add(n))
      for (let col = 0; col < COLS; col++) sizes.add(ticket.filter((row) => row[col] !== null).length)
    })
    expect(seen.size).toBe(MAX_NUMBER)
    expect(Array.from(sizes).sort()).toEqual([1, 2, 3])
  })
  it('reaches the highest ticket number', () => {
    expect(ticketNumbers(makeTicket('ZZ99', MAX_TICKET_NO))).toHaveLength(15)
  })
})

describe('columnRange / columnOf', () => {
  it('covers 1–90 with no gap and no overlap', () => {
    const all: number[] = []
    for (let col = 0; col < COLS; col++) {
      const [low, high] = columnRange(col)
      for (let n = low; n <= high; n++) all.push(n)
    }
    expect(all).toEqual(Array.from({ length: MAX_NUMBER }, (_, i) => i + 1))
    expect(columnRange(0)).toEqual([1, 9])
    expect(columnRange(8)).toEqual([80, 90])
    expect(columnOf(9)).toBe(0)
    expect(columnOf(10)).toBe(1)
    expect(columnOf(90)).toBe(8)
  })
})

describe('room code', () => {
  it('accepts a code, whatever the case and the spaces around it', () => {
    expect(normalizeRoom('K7M2')).toBe('K7M2')
    expect(normalizeRoom(' k7m2 ')).toBe('K7M2')
  })
  it('rejects anything else', () => {
    const bad: unknown[] = [
      '', 'K7M', 'K7M22', 'K7M0', 'K7MO', 'K7M1', 'KIM2', 'K7 M2', 'K7-2', 'ĐẶNG', 'Tết!', '<b>x', '../..', '%00%00',
      'K7M2?x=1', null, undefined, 1234, ['K7M2'], { room: 'K7M2' }, 'A'.repeat(5000),
    ]
    bad.forEach((raw) => expect(normalizeRoom(raw)).toBeNull())
  })
  it('makes codes from the alphabet only, and round-trips them', () => {
    const rand = seeded(7)
    for (let i = 0; i < 200; i++) {
      const code = makeRoom(rand)
      expect(code).toHaveLength(ROOM_LENGTH)
      code.split('').forEach((ch) => expect(ROOM_ALPHABET).toContain(ch))
      expect(normalizeRoom(code)).toBe(code)
      expect(normalizeRoom(code.toLowerCase())).toBe(code)
    }
  })
  it('has no letters that look like digits', () => {
    ;['I', 'O', '0', '1'].forEach((ch) => expect(ROOM_ALPHABET).not.toContain(ch))
    expect(new Set(ROOM_ALPHABET.split('')).size).toBe(ROOM_ALPHABET.length)
  })
})

describe('parseTicketNo', () => {
  it('reads what a caller types', () => {
    expect(parseTicketNo('27')).toBe(27)
    expect(parseTicketNo(' 0027 ')).toBe(27)
    expect(parseTicketNo(27)).toBe(27)
    expect(parseTicketNo('1')).toBe(1)
    expect(parseTicketNo(String(MAX_TICKET_NO))).toBe(MAX_TICKET_NO)
  })
  it('rejects everything that is not a ticket number', () => {
    const bad: unknown[] = ['', ' ', '0', '0000', '10000', '-5', '2.5', '1e3', '27a', 'hai bảy', '٢٧', '99999999999999999999', NaN, Infinity, 0, -1, 2.5, 10000, null, undefined, [27], {}]
    bad.forEach((raw) => expect(parseTicketNo(raw)).toBeNull())
  })
})

describe('freshTicketNo', () => {
  it('never returns a number already taken', () => {
    const rand = seeded(3)
    const taken: number[] = []
    for (let i = 0; i < 300; i++) {
      const no = freshTicketNo(taken, rand)
      expect(no).not.toBeNull()
      if (no === null) return
      expect(taken).not.toContain(no)
      expect(parseTicketNo(no)).toBe(no)
      taken.push(no)
    }
  })
  it('moves on to the next free number, even when the source always answers the same', () => {
    expect(freshTicketNo([27], () => 26)).toBe(28)
    expect(freshTicketNo([27, 28, 29], () => 26)).toBe(30)
    expect(freshTicketNo([MAX_TICKET_NO], () => MAX_TICKET_NO - 1)).toBe(1)
    expect(freshTicketNo([], () => 0)).toBe(1)
  })
  it('gives up when every number is taken', () => {
    const all = Array.from({ length: MAX_TICKET_NO }, (_, i) => i + 1)
    expect(freshTicketNo(all, () => 0)).toBeNull()
  })
})

describe('completeRows', () => {
  const ticket = makeTicket('K7M2', 27)
  it('finds nothing on an unmarked ticket', () => {
    expect(completeRows(ticket, [])).toEqual([])
  })
  it('needs all five numbers of a row', () => {
    const row = rowNumbers(ticket, 1)
    expect(completeRows(ticket, row.slice(0, 4))).toEqual([])
    expect(completeRows(ticket, row)).toEqual([1])
  })
  it('is not fooled by five marks spread over rows, or by numbers that are not on the ticket', () => {
    const spread = [rowNumbers(ticket, 0)[0], rowNumbers(ticket, 0)[1], rowNumbers(ticket, 1)[0], rowNumbers(ticket, 2)[0], rowNumbers(ticket, 2)[1]]
    expect(completeRows(ticket, spread)).toEqual([])
    const off = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1).filter((n) => ticketNumbers(ticket).indexOf(n) < 0)
    expect(completeRows(ticket, off)).toEqual([])
  })
  it('reports every complete row', () => {
    expect(completeRows(ticket, ticketNumbers(ticket))).toEqual([0, 1, 2])
  })
})

describe('drawNext', () => {
  it('calls all 90 numbers once each and then stops', () => {
    const rand = seeded(11)
    const called: number[] = []
    for (let i = 0; i < MAX_NUMBER; i++) {
      const n = drawNext(called, rand)
      expect(n).not.toBeNull()
      if (n === null) return
      expect(called).not.toContain(n)
      called.push(n)
    }
    expect(called.slice().sort((a, b) => a - b)).toEqual(Array.from({ length: MAX_NUMBER }, (_, i) => i + 1))
    expect(drawNext(called, rand)).toBeNull()
  })
  it('picks among the numbers that are left only', () => {
    expect(drawNext([], () => 0)).toBe(1)
    expect(drawNext([], (n) => n - 1)).toBe(90)
    expect(drawNext([1, 2, 3], () => 0)).toBe(4)
    const all = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1)
    expect(drawNext(all.filter((n) => n !== 55), () => 0)).toBe(55)
  })
  it('asks the random source for exactly the count that is left', () => {
    const asked: number[] = []
    drawNext([5, 6], (n) => { asked.push(n); return 0 })
    expect(asked).toEqual([88])
  })
})

describe('checkTicket', () => {
  const room = 'K7M2'
  const ticket = makeTicket(room, 27)
  const row1 = rowNumbers(ticket, 1)
  const others = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1).filter((n) => ticketNumbers(ticket).indexOf(n) < 0)

  it('re-creates the very ticket the player holds', () => {
    expect(checkTicket(room, 27, []).ticket).toEqual(ticket)
  })
  it('rejects a false Kinh and says what is missing', () => {
    const called = others.slice(0, 10).concat(row1.slice(0, 4))
    const check = checkTicket(room, 27, called)
    expect(check.win).toBe(false)
    expect(check.wonAt).toBeNull()
    expect(check.rows[1].missing).toEqual([row1[4]])
    expect(check.rows[1].wonAt).toBeNull()
    expect(check.rows[0].missing).toEqual(rowNumbers(ticket, 0))
  })
  it('confirms a real Kinh and the call that completed the row', () => {
    const called = others.slice(0, 3).concat(row1.slice(0, 4), others.slice(3, 6), row1[4], others.slice(6, 9))
    const check = checkTicket(room, 27, called)
    expect(check.win).toBe(true)
    expect(check.rows[1].missing).toEqual([])
    expect(check.rows[1].wonAt).toBe(11)
    expect(check.wonAt).toBe(11)
    expect(check.rows[0].wonAt).toBeNull()
  })
  it('reports the earliest row when two are complete', () => {
    const called = rowNumbers(ticket, 2).concat(others.slice(0, 2), row1)
    const check = checkTicket(room, 27, called)
    expect(check.rows[2].wonAt).toBe(5)
    expect(check.rows[1].wonAt).toBe(12)
    expect(check.wonAt).toBe(5)
  })
  it('does not accept the same numbers for another ticket or another room', () => {
    expect(checkTicket(room, 28, row1).win).toBe(false)
    expect(checkTicket('AAAA', 27, row1).win).toBe(false)
  })
  it('agrees with a full simulated game: the winner is found at the first call that fills a row', () => {
    const rand = seeded(2027)
    const called: number[] = []
    let winAt: number | null = null
    while (winAt === null) {
      const n = drawNext(called, rand)
      if (n === null) break
      called.push(n)
      for (let no = 1; no <= 12; no++) {
        const check = checkTicket(room, no, called)
        expect(check.win).toBe(completeRows(check.ticket, called).length > 0)
        if (check.win) { expect(check.wonAt).toBe(called.length); winAt = called.length }
      }
    }
    expect(winAt).not.toBeNull()
    expect(winAt).toBeGreaterThanOrEqual(5)
  })
})

describe('numberWords / callOut', () => {
  it('says numbers the Vietnamese way', () => {
    const cases: [number, string][] = [
      [1, 'một'], [5, 'năm'], [9, 'chín'], [10, 'mười'], [11, 'mười một'], [14, 'mười bốn'], [15, 'mười lăm'],
      [20, 'hai mươi'], [21, 'hai mươi mốt'], [24, 'hai mươi tư'], [25, 'hai mươi lăm'], [44, 'bốn mươi tư'],
      [51, 'năm mươi mốt'], [55, 'năm mươi lăm'], [78, 'bảy mươi tám'], [90, 'chín mươi'],
    ]
    cases.forEach(([n, words]) => expect(numberWords(n)).toBe(words))
  })
  it('has words for every number on the board', () => {
    const seen = new Set<string>()
    for (let n = 1; n <= MAX_NUMBER; n++) {
      const words = numberWords(n)
      expect(words).toMatch(/^[a-zàáâãèéêìíòóôõùúăđĩũơưạ-ỹ ]+$/)
      seen.add(words)
    }
    expect(seen.size).toBe(MAX_NUMBER)
  })
  it('falls back to digits outside the range', () => {
    expect(numberWords(120)).toBe('120')
    expect(numberWords(2.5)).toBe('2.5')
    expect(numberWords(-3)).toBe('-3')
  })
  it('puts the number into every call-out', () => {
    expect(CALL_OUTS.length).toBeGreaterThanOrEqual(6)
    CALL_OUTS.forEach((line, i) => {
      expect(line.split('{n}')).toHaveLength(2)
      expect(line.length).toBeLessThanOrEqual(80)
      expect(callOut(35, i, false)).toBe(line.replace('{n}', 'ba mươi lăm'))
    })
  })
  it('wraps the variant and survives a broken one', () => {
    expect(callOut(7, CALL_OUTS.length, false)).toBe(callOut(7, 0, false))
    expect(callOut(7, -1, false)).toBe(callOut(7, CALL_OUTS.length - 1, false))
    expect(callOut(7, NaN, false)).toContain('bảy')
  })
  it('says just the number when asked', () => {
    expect(callOut(35, 3, true)).toBe('Số ba mươi lăm')
  })
})

describe('caller state', () => {
  it('opens a room, calls, undoes and starts over', () => {
    let g = openRoom(setRole(emptyGame(), 'caller'), 'K7M2')
    g = callNumber(callNumber(callNumber(g, 5), 17), 90)
    expect(g.caller.called).toEqual([5, 17, 90])
    g = undoCall(g)
    expect(g.caller.called).toEqual([5, 17])
    g = newGame(g)
    expect(g.caller).toEqual({ room: 'K7M2', called: [] })
    expect(undoCall(g)).toBe(g)
  })
  it('never calls a number twice or a number off the board', () => {
    const g = callNumber(openRoom(emptyGame(), 'K7M2'), 5)
    ;[5, 0, 91, -1, 2.5, NaN].forEach((n) => expect(callNumber(g, n)).toBe(g))
  })
  it('keeps the called numbers when the same room is opened again, and clears them for a new room', () => {
    const g = callNumber(openRoom(emptyGame(), 'K7M2'), 5)
    expect(openRoom(g, 'K7M2')).toBe(g)
    expect(openRoom(g, 'AAAA').caller).toEqual({ room: 'AAAA', called: [] })
  })
  it('does not touch the player side', () => {
    const g = toggleMark(joinRoom(emptyGame(), 'K7M2', 27), 27, ticketNumbers(makeTicket('K7M2', 27))[0])
    expect(newGame(callNumber(openRoom(g, 'AAAA'), 3)).player).toEqual(g.player)
  })
})

describe('player state', () => {
  const room = 'K7M2'
  const numbers = ticketNumbers(makeTicket(room, 27))
  const off = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1).filter((n) => numbers.indexOf(n) < 0)[0]
  const joined = (): LoTo => joinRoom(emptyGame(), room, 27)

  it('joins with one ticket', () => {
    expect(joined().player).toEqual({ room, tickets: [{ no: 27, marks: [] }] })
  })
  it('keeps tickets and marks when the same room is joined again', () => {
    const g = toggleMark(joined(), 27, numbers[0])
    expect(joinRoom(g, room, 99)).toBe(g)
  })
  it('starts fresh in another room', () => {
    const g = toggleMark(joined(), 27, numbers[0])
    expect(joinRoom(g, 'AAAA', 99).player).toEqual({ room: 'AAAA', tickets: [{ no: 99, marks: [] }] })
  })
  it('marks and unmarks', () => {
    let g = toggleMark(joined(), 27, numbers[0])
    g = toggleMark(g, 27, numbers[3])
    expect(g.player.tickets[0].marks).toEqual([numbers[0], numbers[3]])
    g = toggleMark(g, 27, numbers[0])
    expect(g.player.tickets[0].marks).toEqual([numbers[3]])
  })
  it('ignores a number that is not on the ticket, an unknown ticket and a player with no room', () => {
    expect(toggleMark(joined(), 27, off).player.tickets[0].marks).toEqual([])
    expect(toggleMark(joined(), 28, numbers[0]).player.tickets[0].marks).toEqual([])
    const lost = emptyGame()
    expect(toggleMark(lost, 27, numbers[0])).toBe(lost)
  })
  it('holds up to three different tickets', () => {
    let g = addTicket(addTicket(joined(), 300), 4000)
    expect(g.player.tickets.map((t) => t.no)).toEqual([27, 300, 4000])
    expect(g.player.tickets).toHaveLength(MAX_TICKETS)
    expect(addTicket(g, 5)).toBe(g)
    g = removeTicket(g, 300)
    expect(addTicket(g, 27)).toBe(g)
    expect(addTicket(g, 0)).toBe(g)
    expect(addTicket(g, MAX_TICKET_NO + 1)).toBe(g)
    expect(addTicket(emptyGame(), 5).player.tickets).toEqual([])
  })
  it('never removes the last ticket', () => {
    const g = joined()
    expect(removeTicket(g, 27)).toBe(g)
    expect(removeTicket(addTicket(g, 300), 27).player.tickets.map((t) => t.no)).toEqual([300])
  })
  it('swaps a ticket in place and drops its marks', () => {
    let g = addTicket(toggleMark(joined(), 27, numbers[0]), 300)
    g = replaceTicket(g, 27, 512)
    expect(g.player.tickets).toEqual([{ no: 512, marks: [] }, { no: 300, marks: [] }])
    expect(replaceTicket(g, 512, 300)).toBe(g)
    expect(replaceTicket(g, 512, 0)).toBe(g)
  })
  it('clears the marks on every ticket for a new game', () => {
    let g = addTicket(joined(), 300)
    g = toggleMark(toggleMark(g, 27, numbers[0]), 300, ticketNumbers(makeTicket(room, 300))[0])
    expect(clearMarks(g).player.tickets).toEqual([{ no: 27, marks: [] }, { no: 300, marks: [] }])
  })
  it('shows a complete row once all five are marked', () => {
    const ticket = makeTicket(room, 27)
    let g = joined()
    rowNumbers(ticket, 2).forEach((n) => { g = toggleMark(g, 27, n) })
    expect(completeRows(ticket, g.player.tickets[0].marks)).toEqual([2])
  })
})

describe('sanitize', () => {
  it('returns an empty game for garbage', () => {
    const bad: unknown[] = [null, undefined, 0, 'x', [], [1, 2], true, { role: 'admin' }, { caller: 5, player: 'x', settings: [] }]
    bad.forEach((raw) => expect(sanitize(raw)).toEqual(emptyGame()))
  })
  it('round-trips a real game through JSON', () => {
    let g = openRoom(setRole(emptyGame(), 'caller'), 'K7M2')
    g = callNumber(callNumber(g, 5), 90)
    g = addTicket(joinRoom(g, 'ZZ99', 27), 300)
    g = toggleMark(g, 27, ticketNumbers(makeTicket('ZZ99', 27))[4])
    g = setSettings(g, { muted: true, plain: true, auto: 8 })
    expect(sanitize(JSON.parse(JSON.stringify(g)))).toEqual(g)
  })
  it('drops called numbers that cannot be: repeats, off the board, not numbers', () => {
    const g = sanitize({ role: 'caller', caller: { room: 'k7m2', called: [5, 5, 0, 91, '7', 2.5, null, 17, NaN] } })
    expect(g.caller).toEqual({ room: 'K7M2', called: [5, 17] })
  })
  it('never keeps more than 90 called numbers', () => {
    const called = Array.from({ length: 5000 }, (_, i) => (i % 90) + 1)
    expect(sanitize({ caller: { room: 'K7M2', called } }).caller.called).toHaveLength(MAX_NUMBER)
  })
  it('forgets called numbers without a valid room', () => {
    expect(sanitize({ role: 'caller', caller: { room: '<img>', called: [1, 2] } }).caller).toEqual({ room: null, called: [] })
  })
  it('keeps only marks that are on the ticket', () => {
    const numbers = ticketNumbers(makeTicket('K7M2', 27))
    const off = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1).filter((n) => numbers.indexOf(n) < 0)
    const g = sanitize({ role: 'player', player: { room: 'K7M2', tickets: [{ no: 27, marks: [numbers[0], numbers[0], off[0], 'x', 999, numbers[1]] }] } })
    expect(g.player.tickets).toEqual([{ no: 27, marks: [numbers[0], numbers[1]] }])
  })
  it('keeps at most three tickets, each once, with a real number', () => {
    const tickets = [{ no: 27 }, { no: 27 }, { no: 0 }, { no: '31' }, { no: 12000 }, null, 'x', { no: 5, marks: 'x' }, { no: 6 }, { no: 7 }]
    const g = sanitize({ role: 'player', player: { room: 'K7M2', tickets } })
    expect(g.player.tickets).toEqual([{ no: 27, marks: [] }, { no: 5, marks: [] }, { no: 6, marks: [] }])
  })
  it('sends a player with no usable room or ticket back to the start', () => {
    expect(sanitize({ role: 'player', player: { room: 'nope!', tickets: [{ no: 27 }] } }).role).toBeNull()
    expect(sanitize({ role: 'player', player: { room: 'K7M2', tickets: [] } }).role).toBeNull()
    expect(sanitize({ role: 'player' }).role).toBeNull()
  })
  it('accepts only the offered auto-call speeds', () => {
    AUTO_SECONDS.forEach((s) => expect(sanitize({ settings: { auto: s } }).settings.auto).toBe(s))
    ;[1, 7, -5, '8', null, 1e9].forEach((auto) => expect(sanitize({ settings: { auto } }).settings.auto).toBe(0))
    expect(sanitize({ settings: { muted: 'yes', plain: 1 } }).settings).toEqual({ muted: false, plain: false, auto: 0 })
  })
  it('is not confused by a huge or hostile object', () => {
    const raw = JSON.parse('{"__proto__":{"role":"caller"},"role":"player","player":{"room":"K7M2","tickets":[{"no":27,"marks":{"length":1e9}}]}}') as unknown
    const g = sanitize(raw)
    expect(g.player.tickets).toEqual([{ no: 27, marks: [] }])
    expect(g.role).toBe('player')
  })
})
