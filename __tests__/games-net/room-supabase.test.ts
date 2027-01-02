/** @jest-environment node */
// The real Supabase client against a small stand-in for its server: joining, talking, and a server that goes silent,
// hangs up or refuses.
import type { AddressInfo } from 'net'
import { roomSocket, supabaseConnect, type Parcel, type RoomSocket } from '@/lib/games/room-socket'

interface Far { on(e: string, cb: (raw: Buffer, binary: boolean) => void): void; send(text: string): void; terminate(): void }
interface Server { clients: Set<Far>; on(e: 'connection', cb: (ws: Far) => void): void; once(e: string, cb: () => void): void; address(): unknown; close(cb: () => void): void }
// Comes with jsdom; it has no types of its own.
const { WebSocketServer } = jest.requireActual('ws') as { WebSocketServer: new (o: { port: number }) => Server }

/** Broadcasts are sent packed: lengths first, then the texts, then the message. */
function unpacked(raw: Buffer): Push {
  const [, join, ref, topic, event, meta] = Array.from(raw)
  const head = 7 + join + ref
  return [null, null, raw.toString('utf8', head, head + topic), 'broadcast', { type: 'broadcast', event: raw.toString('utf8', head + topic, head + topic + event), payload: JSON.parse(raw.toString('utf8', head + topic + event + meta)) }]
}
type Push = [string | null, string | null, string, string, Record<string, unknown>]
let server: Server
let url = ''
let refuse = 0
const rooms = new Map<Far, string>()
const open: RoomSocket[] = []
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const until = async (fn: () => boolean, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end && !fn();) await sleep(20); return fn() }

beforeAll(async () => {
  server = new WebSocketServer({ port: 0 })
  await new Promise<void>((r) => server.once('listening', r))
  url = `http://localhost:${(server.address() as AddressInfo).port}`
  server.on('connection', (ws) => ws.on('message', (raw, binary) => {
    const [join, ref, topic, event, payload] = binary ? unpacked(raw) : JSON.parse(String(raw)) as Push
    const say = (to: Far, m: Push) => to.send(JSON.stringify(m))
    if (event === 'phx_join') {
      const ok = refuse-- <= 0
      if (ok) rooms.set(ws, topic)
      say(ws, [join, ref, topic, 'phx_reply', ok ? { status: 'ok', response: { postgres_changes: [] } } : { status: 'error', response: { reason: 'too many' } }])
    } else if (event === 'broadcast') rooms.forEach((t, other) => { if (other !== ws && t === topic) say(other, [null, null, topic, 'broadcast', payload]) })
    else say(ws, [join, ref, topic, 'phx_reply', { status: 'ok', response: {} }])
  }))
  server.on('connection', (ws) => ws.on('close', () => rooms.delete(ws)))
})
afterAll(async () => { server.clients.forEach((c) => c.terminate()); await new Promise<void>((r) => server.close(r)) })
afterEach(async () => { open.splice(0).forEach((s) => s.close()); await sleep(300) })

function join() {
  const socket = roomSocket(supabaseConnect('thu', url, 'khoá'))
  open.push(socket)
  const heard: Parcel[] = []
  let ups = 0
  socket.on((p) => heard.push(p))
  socket.onUp(() => { ups++ })
  return { socket, heard, ups: () => ups }
}

it('hai máy vào cùng phòng thì nghe được nhau, không nghe lại chính mình', async () => {
  const [a, b] = [join(), join()]
  expect(await until(() => a.socket.up && b.socket.up)).toBe(true)
  a.socket.send({ t: 'hi', n: 1, list: ['ă', 2] })
  expect(await until(() => b.heard.length > 0)).toBe(true)
  expect(b.heard).toEqual([{ t: 'hi', n: 1, list: ['ă', 2] }])
  expect(a.heard).toEqual([])
})

it('máy chủ dập máy hoặc từ chối: tự vào lại', async () => {
  const [a, b] = [join(), join()]
  await until(() => a.socket.up && b.socket.up)
  refuse = 1
  server.clients.forEach((c) => c.terminate())
  expect(await until(() => a.ups() === 2 && b.ups() === 2)).toBe(true)
  a.socket.send({ n: 2 })
  expect(await until(() => b.heard.length > 0)).toBe(true)
})

it('nối lại nhiều lần liền thì vẫn chỉ nghe mỗi lời một lần', async () => {
  const [a, b] = [join(), join()]
  await until(() => a.socket.up && b.socket.up)
  for (let i = 0; i < 3; i++) { b.socket.revive(); await until(() => b.socket.up) }
  a.socket.send({ n: 3 })
  await sleep(400)
  expect(b.heard).toEqual([{ n: 3 }])
})
