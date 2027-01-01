import { COUNTDOWN_MS, HOP_TIMEOUT_MS, ranking, RESCUE_AFTER_MS, SETTLE_MS } from '@/lib/chop-mau/core'
import { Engine, type View } from '@/lib/chop-mau/engine'
import type { Wire } from '@/lib/chop-mau/net'

/** A repeatable "random". */
const dice = (seed = 1) => {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

/** A room in the air: what one phone sends, the others hear a little later — unless the message is lost. */
function air(opts: { delay?: number; lose?: number; rnd?: () => number } = {}) {
  const rnd = opts.rnd ?? dice(99)
  const wires: { hear: (p: unknown) => void; open: boolean }[] = []
  let sent = 0
  return {
    get sent() { return sent },
    wire(): Wire & { cut: () => void } {
      const me = { hear: (_: unknown) => undefined as void, open: true }
      wires.push(me)
      return {
        send: (payload) => {
          if (!me.open) return
          sent++
          const copy: unknown = JSON.parse(JSON.stringify(payload))
          for (const w of wires) {
            if (w === me || !w.open || rnd() < (opts.lose ?? 0)) continue
            setTimeout(() => { if (w.open) w.hear(copy) }, opts.delay ?? 40)
          }
        },
        onMessage: (cb) => { me.hear = cb },
        onLive: (cb) => cb(true),
        close: () => { me.open = false },
        cut: () => { me.open = false },
      }
    },
  }
}

const id = (i: number) => `phone${i}00`

function table(n: number, net = air(), seed = 1) {
  const rnd = dice(seed)
  const wires = Array.from({ length: n }, () => net.wire())
  const phones = wires.map((wire, i) => new Engine({ code: '1234', me: id(i), name: `P${i + 1}`, host: i === 0, wire, now: () => Date.now(), rnd }))
  return { phones, wires, host: phones[0], view: (i: number): View => phones[i].getView() }
}

/** Every phone taps whatever colour is on it, like a table of very fast players. */
function tapAll(phones: Engine[]) {
  let points = 0
  for (const p of phones) {
    p.getView().board.forEach((t, c) => { if (t?.at === p.me) points += p.tap(c) })
  }
  return points
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('a room of phones', () => {
  it('gathers everyone under the host, each with a colour', () => {
    const t = table(5)
    jest.advanceTimersByTime(4000)
    for (let i = 0; i < 5; i++) {
      const v = t.view(i)
      expect(v.room?.players.map((p) => p.name)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5'])
      expect(v.phase).toBe('lobby')
      expect(v.online).toHaveLength(5)
    }
    expect(new Set(t.view(3).room!.players.map((p) => p.color)).size).toBe(5)
  })

  it('counts down on every phone, then plays for the set time and ends with one score everywhere', () => {
    const t = table(4)
    jest.advanceTimersByTime(4000)
    t.host.settings({ seconds: 30 })
    expect(t.host.start()).toBe(true)
    jest.advanceTimersByTime(300)
    for (let i = 0; i < 4; i++) expect(t.view(i).phase).toBe('countdown')
    expect(tapAll(t.phones)).toBe(0)
    jest.advanceTimersByTime(COUNTDOWN_MS)
    for (let i = 0; i < 4; i++) expect(t.view(i).phase).toBe('play')

    const ids = t.phones.map((p) => p.me)
    let made = 0
    for (let ms = 0; ms < 29000; ms += 250) {
      made += tapAll(t.phones)
      jest.advanceTimersByTime(250)
      // Every colour of the round is always somewhere on the table.
      for (const p of t.phones) expect(p.getView().board.filter((x) => x && ids.includes(x.at))).toHaveLength(4)
    }
    expect(made).toBeGreaterThan(200)
    jest.advanceTimersByTime(1500 + SETTLE_MS)
    const scores = t.phones.map((p) => {
      const v = p.getView()
      expect(v.phase).toBe('result')
      return ranking(v.board, v.room!.players).map((r) => [r.id, r.score])
    })
    for (const s of scores) expect(s).toEqual(scores[0])
    expect(scores[0].reduce((sum, r) => sum + (r[1] as number), 0)).toBe(made)
    expect(t.view(2).room!.players.reduce((w, p) => w + p.wins, 0)).toBeGreaterThanOrEqual(1)
  })

  it('still agrees on the score when one message in five is lost', () => {
    const t = table(6, air({ lose: 0.2, delay: 120 }), 4)
    jest.advanceTimersByTime(6000)
    expect(t.view(0).room!.players).toHaveLength(6)
    expect(t.host.start()).toBe(true)
    jest.advanceTimersByTime(COUNTDOWN_MS + 2500)
    for (let ms = 0; ms < 40000; ms += 300) {
      tapAll(t.phones)
      jest.advanceTimersByTime(300)
    }
    jest.advanceTimersByTime(8000)
    const final = t.phones.map((p) => p.getView().board.map((x) => x?.s ?? null))
    for (const f of final) expect(f).toEqual(final[0])
    expect(final[0].filter((s) => s !== null && s > 5)).toHaveLength(6)
  })

  it('moves a colour on by itself when nobody taps it', () => {
    const t = table(3)
    jest.advanceTimersByTime(4000)
    t.host.start()
    jest.advanceTimersByTime(COUNTDOWN_MS + 300)
    const before = t.view(1).board.map((x) => x?.at)
    jest.advanceTimersByTime(HOP_TIMEOUT_MS + 600)
    const after = t.view(1).board
    after.forEach((x, c) => {
      if (!x) return
      expect(x.n).toBe(1)
      expect(x.s).toBe(0)
      expect(x.at).not.toBe(before[c])
    })
  })

  it('pulls colours back from a phone that went silent, and stops sending colours to it', () => {
    const t = table(4)
    jest.advanceTimersByTime(4000)
    t.host.settings({ seconds: 60 })
    t.host.start()
    jest.advanceTimersByTime(COUNTDOWN_MS + 300)
    t.wires[3].cut()
    t.phones[3].dispose()
    const alive = t.phones.slice(0, 3)
    jest.advanceTimersByTime(RESCUE_AFTER_MS + HOP_TIMEOUT_MS + 3000)
    for (let ms = 0; ms < 15000; ms += 250) {
      tapAll(alive)
      jest.advanceTimersByTime(250)
      if (ms > 1000) for (const x of t.view(0).board) if (x) expect(x.at).not.toBe(id(3))
    }
    // The player whose phone died still has a colour on the table and can still score on the other phones.
    expect(t.view(1).board.filter((x) => x && x.s > 0)).toHaveLength(4)
  })

  it('lets a phone that joins mid-round watch, and play the next round', () => {
    const net = air()
    const t = table(2, net)
    jest.advanceTimersByTime(3000)
    t.host.start()
    jest.advanceTimersByTime(COUNTDOWN_MS + 2000)
    const late = new Engine({ code: '1234', me: id(7), name: 'Trễ', host: false, wire: net.wire(), now: () => Date.now(), rnd: dice(8) })
    jest.advanceTimersByTime(2500)
    expect(late.getView().phase).toBe('play')
    expect(late.getView().room!.seats).not.toContain(id(7))
    expect(late.getView().room!.players.map((p) => p.name)).toContain('Trễ')
    expect(late.getView().board.some((x) => x?.at === id(7))).toBe(false)
    jest.advanceTimersByTime(50000)
    expect(late.getView().phase).toBe('result')
    expect(t.host.start()).toBe(true)
    jest.advanceTimersByTime(500)
    expect(late.getView().room!.seats).toContain(id(7))
    expect(late.getView().board.filter(Boolean)).toHaveLength(3)
  })

  it('keeps the clocks of all phones within a blink of the host', () => {
    const t = table(4, air({ delay: 150 }))
    jest.advanceTimersByTime(4000)
    t.host.start()
    jest.advanceTimersByTime(2000)
    const start = t.view(0).startAt
    for (let i = 1; i < 4; i++) expect(Math.abs(t.view(i).startAt - start)).toBeLessThanOrEqual(160)
  })

  it('takes another code when the room is already someone’s', () => {
    const net = air()
    const first = new Engine({ code: '1234', me: id(1), name: 'A', host: true, wire: net.wire(), now: () => Date.now() })
    jest.advanceTimersByTime(3000)
    const second = new Engine({ code: '1234', me: id(2), name: 'B', host: true, wire: net.wire(), now: () => Date.now() })
    jest.advanceTimersByTime(1500)
    expect(second.getView().gone).toBe('taken')
    expect(first.getView().gone).toBeNull()
    expect(first.getView().room!.players).toHaveLength(1)
  })

  it('shows the door to a ninth phone, to a kicked one, and to everyone when the host closes', () => {
    const net = air()
    const t = table(8, net)
    jest.advanceTimersByTime(5000)
    expect(t.view(0).room!.players).toHaveLength(8)
    const ninth = new Engine({ code: '1234', me: id(9), name: 'Dư', host: false, wire: net.wire(), now: () => Date.now() })
    jest.advanceTimersByTime(2500)
    expect(ninth.getView().gone).toBe('full')
    t.host.kick(id(5))
    jest.advanceTimersByTime(1500)
    expect(t.view(5).gone).toBe('kick')
    expect(t.view(0).room!.players.map((p) => p.id)).not.toContain(id(5))
    jest.advanceTimersByTime(3000)
    expect(t.view(0).room!.players).toHaveLength(7)
    t.phones[2].leave()
    jest.advanceTimersByTime(1500)
    expect(t.view(0).room!.players).toHaveLength(6)
    t.host.leave()
    jest.advanceTimersByTime(500)
    expect(t.view(1).gone).toBe('closed')
  })

  it('tells a joiner when no room answers, and a player when the host goes quiet', () => {
    const net = air()
    const lost = new Engine({ code: '9999', me: id(3), name: 'Lạc', host: false, wire: net.wire(), now: () => Date.now() })
    jest.advanceTimersByTime(7000)
    expect(lost.getView().notFound).toBe(true)
    const t = table(2)
    jest.advanceTimersByTime(3000)
    expect(t.view(1).hostLost).toBe(false)
    t.wires[0].cut()
    jest.advanceTimersByTime(7000)
    expect(t.view(1).hostLost).toBe(true)
  })

  it('lets a player swap to a free colour and the host change the rules', () => {
    const t = table(3)
    jest.advanceTimersByTime(4000)
    t.phones[2].pickColor(7)
    t.phones[1].pickColor(0)
    t.host.settings({ seconds: 90, noise: false })
    jest.advanceTimersByTime(1200)
    expect(t.view(1).room!.players.map((p) => p.color)).toEqual([0, 1, 7])
    expect(t.view(2).room!.settings).toEqual({ seconds: 90, noise: false, x2: true })
  })

  it('puts spare phones on the table: colours land on them, they score for nobody', () => {
    const net = air()
    const t = table(3, net)
    const spares = [0, 1].map((i) => new Engine({ code: '1234', me: `spare${i}00`, name: i ? 'Tí' : '', host: false, extra: true, wire: net.wire(), now: () => Date.now(), rnd: dice(20 + i) }))
    jest.advanceTimersByTime(4000)
    expect(t.view(0).room!.players).toHaveLength(3)
    expect(t.view(1).room!.extras.map((x) => x.name)).toEqual(['', 'Tí'])
    expect(t.view(0).online).toHaveLength(5)
    t.host.settings({ seconds: 30 })
    expect(t.host.start()).toBe(true)
    jest.advanceTimersByTime(COUNTDOWN_MS + 300)
    expect(t.view(0).room!.seats).toHaveLength(5)
    expect(spares[0].getView().phase).toBe('play')
    const all = [...t.phones, ...spares]
    const landed = new Set<string>()
    let made = 0
    for (let ms = 0; ms < 29000; ms += 250) {
      for (const x of t.view(0).board) if (x) landed.add(x.at)
      made += tapAll(all)
      jest.advanceTimersByTime(250)
    }
    expect(landed.has('spare000') && landed.has('spare100')).toBe(true)
    jest.advanceTimersByTime(1500 + SETTLE_MS)
    const rows = ranking(spares[1].getView().board, spares[1].getView().room!.players)
    expect(rows).toHaveLength(3)
    expect(rows.reduce((sum, r) => sum + r.score, 0)).toBe(made)
    expect(spares[1].getView().board).toEqual(t.view(2).board)
  })

  it('lets a phone switch between playing and being a spare phone while waiting', () => {
    const t = table(3)
    jest.advanceTimersByTime(4000)
    t.phones[2].setExtra(true)
    jest.advanceTimersByTime(1500)
    expect(t.view(1).room!.players.map((p) => p.name)).toEqual(['P1', 'P2'])
    expect(t.view(1).room!.extras).toEqual([{ id: id(2), name: 'P3' }])
    t.phones[2].setExtra(false)
    jest.advanceTimersByTime(1500)
    expect(t.view(0).room!.players.map((p) => p.name)).toEqual(['P1', 'P2', 'P3'])
    expect(t.view(0).room!.extras).toHaveLength(0)
    // The host always plays.
    t.host.setExtra(true)
    jest.advanceTimersByTime(1500)
    expect(t.view(1).room!.players[0].name).toBe('P1')
  })

  it('lets the host take a spare phone off the table, and turns a ninth one away', () => {
    const net = air()
    const t = table(2, net)
    const spares = Array.from({ length: 9 }, (_, i) => new Engine({ code: '1234', me: `spare${i}00`, name: '', host: false, extra: true, wire: net.wire(), now: () => Date.now() }))
    jest.advanceTimersByTime(5000)
    expect(t.view(0).room!.extras).toHaveLength(8)
    expect(spares.filter((e) => e.getView().gone === 'full')).toHaveLength(1)
    t.host.kick('spare300')
    jest.advanceTimersByTime(1500)
    expect(spares[3].getView().gone).toBe('kick')
    expect(t.view(1).room!.extras.map((x) => x.id)).not.toContain('spare300')
  })

  it('gives the host back its room after a reload', () => {
    const net = air()
    let saved = null as View['room']
    const wire = net.wire()
    const host = new Engine({ code: '1234', me: id(0), name: 'P1', host: true, wire, now: () => Date.now(), onSave: (r) => { saved = r } })
    const guest = new Engine({ code: '1234', me: id(1), name: 'P2', host: false, wire: net.wire(), now: () => Date.now() })
    jest.advanceTimersByTime(3000)
    host.start()
    jest.advanceTimersByTime(COUNTDOWN_MS + 1000)
    wire.cut()
    host.dispose()
    const again = new Engine({ code: '1234', me: id(0), name: 'P1', host: true, wire: net.wire(), saved, now: () => Date.now() })
    jest.advanceTimersByTime(1500)
    expect(again.getView().room!.players.map((p) => p.name)).toEqual(['P1', 'P2'])
    expect(again.getView().phase).toBe('lobby')
    expect(guest.getView().phase).toBe('lobby')
    expect(again.start()).toBe(true)
  })
})
