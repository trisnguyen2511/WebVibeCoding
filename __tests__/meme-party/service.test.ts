/** @jest-environment node */
import { NextRequest } from 'next/server'
import { parseCommand } from '@/lib/meme-party/api'
import { enterRoom, openRoom, readRoom, runCommand } from '@/lib/meme-party/service'
import { MemoryStore } from '@/lib/meme-party/store'

const open = async (store: MemoryStore) => {
  const res = await openRoom('Chủ', '🐸', store)
  if (!res.ok) throw new Error(res.error.message)
  return res
}

describe('rooms', () => {
  it('lets eight people join at the same moment without losing anyone', async () => {
    const store = new MemoryStore()
    const host = await open(store)
    const joins = await Promise.all(Array.from({ length: 9 }, (_, i) => enterRoom(host.code, `Bạn ${i}`, '🐱', store)))
    expect(joins.filter((j) => j.ok)).toHaveLength(7)
    const room = await readRoom(host.code, null, store)
    expect(room.ok && room.view.members.length).toBe(8)
  })

  it('counts votes sent at the same moment', async () => {
    const store = new MemoryStore()
    const host = await open(store)
    const seats = [host]
    for (let i = 0; i < 5; i++) {
      const s = await enterRoom(host.code, `Bạn ${i}`, '🐱', store)
      if (s.ok) seats.push(s)
    }
    const tokens = seats.map((s) => s.token)
    await runCommand(host.code, host.token, { type: 'START' }, store)
    await Promise.all(tokens.map((t) => runCommand(host.code, t, { type: 'DONE', round: 0, phase: 'DEAL' }, store)))
    await Promise.all(tokens.map(async (t) => {
      const mine = await readRoom(host.code, t, store)
      if (mine.ok) await runCommand(host.code, t, { type: 'LOCK', round: 0, card: mine.view.me!.hand[0] }, store)
    }))
    await Promise.all(tokens.map((t) => runCommand(host.code, t, { type: 'DONE', round: 0, phase: 'SHOW' }, store)))
    await Promise.all(seats.map((s, i) => runCommand(host.code, s.token, { type: 'VOTE', round: 0, target: seats[i === 0 ? 1 : 0].memberId }, store)))
    const end = await readRoom(host.code, null, store)
    if (!end.ok) throw new Error('read')
    expect(end.view.phase).toBe('RESULT')
    expect(end.view.round!.entries[0]).toMatchObject({ playerId: host.memberId, votes: 5, winner: true })
  })

  it('answers with the same tag until something visible changes', async () => {
    const store = new MemoryStore()
    const host = await open(store)
    const a = await readRoom(host.code, host.token, store)
    const b = await readRoom(host.code, host.token, store, Date.now() + 3000)
    await enterRoom(host.code, 'Bạn', '🐱', store)
    const c = await readRoom(host.code, host.token, store)
    if (!a.ok || !b.ok || !c.ok) throw new Error('read')
    expect(b.tag).toBe(a.tag)
    expect(c.tag).not.toBe(a.tag)
  })

  it('turns away wrong rooms, wrong tokens and people who were removed', async () => {
    const store = new MemoryStore()
    const host = await open(store)
    const guest = await enterRoom(host.code, 'Bạn', '🐱', store)
    if (!guest.ok) throw new Error('join')
    expect(await readRoom('0000', null, store)).toMatchObject({ ok: false, error: { status: 404 } })
    expect(await readRoom(host.code, 'abc', store)).toMatchObject({ ok: false, error: { code: 'gone' } })
    await runCommand(host.code, host.token, { type: 'KICK', id: guest.memberId }, store)
    expect(await readRoom(host.code, guest.token, store)).toMatchObject({ ok: false, error: { code: 'gone' } })
    // Removed by mistake: the same name gets the same seat.
    expect(await enterRoom(host.code, 'bạn', '🐱', store)).toMatchObject({ ok: true, memberId: guest.memberId })
  })
})

describe('api', () => {
  beforeAll(() => { process.env.MEME_PARTY_STORE = 'memory' })
  const post = (body: unknown, headers: Record<string, string> = {}) => new NextRequest('http://x/api', { method: 'POST', body: JSON.stringify(body), headers })

  it('opens, joins and commands through the routes', async () => {
    const rooms = await import('@/app/api/meme-party/rooms/route')
    const join = await import('@/app/api/meme-party/rooms/[code]/join/route')
    const command = await import('@/app/api/meme-party/rooms/[code]/command/route')
    const made = (await (await rooms.POST(post({ name: 'Chủ', avatar: '🐸' }))).json()) as { result: { code: string; token: string } }
    const params = { code: made.result.code }
    expect((await join.POST(post({ name: '' }), { params })).status).toBe(400)
    expect((await join.POST(post({ name: 'Bạn' }), { params })).status).toBe(200)
    const headers = { 'x-meme-token': made.result.token }
    const started = await command.POST(post({ type: 'START' }, headers), { params })
    expect(((await started.json()) as { result: { view: { phase: string } } }).result.view.phase).toBe('DEAL')
    expect((await command.POST(post({ type: 'START' }), { params })).status).toBe(403)
    expect((await command.POST(post({ type: 'HACK' }, headers), { params })).status).toBe(400)
  })

  it('keeps only the fields a command needs', () => {
    expect(parseCommand({ type: 'LOCK', round: 1, card: 'doge', evil: 1 })).toEqual({ type: 'LOCK', round: 1, card: 'doge', plain: false, text: undefined, bet: false })
    expect(parseCommand({ type: 'LOCK', round: 1 })).toBeNull()
    expect(parseCommand({ type: 'VOTE', round: 0, target: 'a', weight: NaN })).toEqual({ type: 'VOTE', round: 0, target: 'a', weight: undefined })
    expect(parseCommand(null)).toBeNull()
  })
})
