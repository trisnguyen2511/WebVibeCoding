/** @jest-environment node */
import { createHmac } from 'crypto'
import { NextRequest } from 'next/server'
import * as chat from '@/lib/chat-admin-auth'
import * as emulator from '@/lib/emulator-admin-auth'
import * as werewolf from '@/lib/werewolf-admin-auth'
import { fetchPage, isPublicUrl } from '@/lib/link-preview'

type Row = Record<string, unknown>
const db: Record<string, Row[]> = {}
const sent: unknown[] = []

/** Just enough of the Supabase client for these routes. */
function table(name: string) {
  const filters: [string, unknown][] = []
  let patch: Row | null = null
  const rows = () => {
    const hit = (db[name] ?? []).filter((r) => filters.every(([k, v]) => r[k] === v))
    if (patch) hit.forEach((r) => Object.assign(r, patch))
    return hit
  }
  const query = {
    select: () => query,
    update: (p: Row) => { patch = p; return query },
    upsert: () => query,
    eq: (k: string, v: unknown) => { filters.push([k, v]); return query },
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    then: (done: (r: { data: Row[]; error: null }) => unknown) => done({ data: rows(), error: null }),
  }
  return query
}
jest.mock('@/lib/supabase-admin', () => ({
  getSupabaseAdmin: () => ({ from: table, channel: () => ({ send: async (m: unknown) => { sent.push(m) } }) }),
}))
jest.mock('@/lib/chat-notify', () => ({ pushToRoom: async () => { sent.push('push') } }))

const get = (path: string, ip = '1.1.1.1') => new NextRequest(`http://localhost${path}`, { headers: { 'x-forwarded-for': ip } })
const post = (path: string, body: unknown, ip = '1.1.1.1') => new NextRequest(`http://localhost${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } })

beforeEach(() => {
  sent.length = 0
  db.chat_rooms = [{ id: 'r1', pin: '4321', name: 'Nhà', type: 'group', pinned_message_id: 'm1' }]
  db.chat_devices = [{ id: 'd', room_id: 'r1', device_id: 'dev1', nickname: 'An' }]
  db.chat_messages = [
    { id: 'm1', room_id: 'r1', nickname: 'An', content: 'xin chào', image_url: null, reveal_at: null },
    { id: 'm2', room_id: 'r1', nickname: 'An', content: 'bí mật', image_url: 'x', reveal_at: new Date(Date.now() + 1e6).toISOString() },
    { id: 'other', room_id: 'r2', nickname: 'X', content: 'phòng khác', image_url: null, reveal_at: null },
  ]
})

describe('admin cookies', () => {
  const cases = [
    ['chat', chat, 'CHAT_ADMIN_PASSWORD', 'wv-chat-admin', 'private-chat-admin'],
    ['emulator', emulator, 'EMULATOR_ADMIN_PASSWORD', 'wv-emulator-admin', 'emulator-admin'],
    ['werewolf', werewolf, 'WEREWOLF_ADMIN_PASSWORD', 'wv-werewolf-admin', 'werewolf-gm-admin'],
  ] as const
  it.each(cases)('%s: nobody is an admin until a password is set', (_n, auth, env, cookie, label) => {
    const withCookie = (value: string) => new NextRequest('http://localhost/', { headers: { cookie: `${cookie}=${value}` } })
    delete process.env[env]
    expect(auth.isAdminRequest(withCookie(createHmac('sha256', '').update(label).digest('hex')))).toBe(false)
    expect(auth.verifyAdminPassword('')).toBe(false)
    process.env[env] = 'mật khẩu'
    expect(auth.isAdminRequest(withCookie(auth.issueAdminCookieValue()))).toBe(true)
    expect(auth.isAdminRequest(withCookie('0'.repeat(64)))).toBe(false)
    expect([auth.verifyAdminPassword('mật khẩu'), auth.verifyAdminPassword('mat khau'), auth.verifyAdminPassword('mậtkhẩuu')]).toEqual([true, false, false])
  })
})

describe('guessing', () => {
  it('stops after 10 wrong PINs, across both ways to try one, per address', async () => {
    const { GET } = await import('@/app/api/chat/room-info/route')
    const { POST } = await import('@/app/api/chat/join/route')
    const join = (pin: string, ip: string) => POST(post('/api/chat/join', { pin, deviceId: 'x', nickname: 'B' }, ip))
    for (let i = 0; i < 20; i++) expect((await join('4321', '2.2.2.2')).status).toBe(200)
    for (let i = 0; i < 5; i++) expect((await GET(get(`/api/chat/room-info?pin=000${i}`, '2.2.2.2'))).status).toBe(404)
    for (let i = 0; i < 5; i++) expect((await join(`111${i}`, '2.2.2.2')).status).toBe(404)
    expect((await join('4321', '2.2.2.2')).status).toBe(429)
    expect((await GET(get('/api/chat/room-info?pin=4321', '2.2.2.2'))).status).toBe(429)
    expect((await GET(get('/api/chat/room-info?roomId=r1', '2.2.2.2'))).status).toBe(200)
    expect((await join('4321', '3.3.3.3')).status).toBe(200)
  })
  it('stops after 10 wrong admin passwords, the right one included', async () => {
    process.env.CHAT_ADMIN_PASSWORD = 'right'
    const { POST } = await import('@/app/api/chat/admin/login/route')
    const login = (password: string) => POST(post('/api/chat/admin/login', { password }, '4.4.4.4'))
    expect((await login('right')).status).toBe(200)
    for (let i = 0; i < 10; i++) expect((await login('wrong')).status).toBe(401)
    expect((await login('right')).status).toBe(429)
  })
})

describe('pinned message', () => {
  it('is for members only', async () => {
    const { GET } = await import('@/app/api/chat/pin/route')
    expect((await GET(get('/api/chat/pin?roomId=r1'))).status).toBe(400)
    expect((await GET(get('/api/chat/pin?roomId=r1&deviceId=stranger'))).status).toBe(403)
    expect((await (await GET(get('/api/chat/pin?roomId=r1&deviceId=dev1'))).json()).message.content).toBe('xin chào')
  })
  it('hides the text of a time-locked message and refuses one from another room', async () => {
    const { POST, GET } = await import('@/app/api/chat/pin/route')
    const pin = (messageId: string | null) => POST(post('/api/chat/pin', { roomId: 'r1', deviceId: 'dev1', messageId }))
    expect((await pin('other')).status).toBe(404)
    expect((await pin('m2')).status).toBe(200)
    expect(JSON.stringify([sent, await (await GET(get('/api/chat/pin?roomId=r1&deviceId=dev1'))).json()])).not.toContain('bí mật')
    expect((await pin(null)).status).toBe(200)
    expect(db.chat_rooms[0].pinned_message_id).toBeNull()
  })
})

it('only lets members send a mood', async () => {
  const { POST } = await import('@/app/api/chat/mood/route')
  expect((await POST(post('/api/chat/mood', { roomId: 'r1', deviceId: 'stranger', mood: 'quảng cáo' }))).status).toBe(403)
  expect(sent).toEqual([])
  expect((await POST(post('/api/chat/mood', { roomId: 'r1', deviceId: 'dev1', mood: 'happy' }))).status).toBe(200)
  expect(sent).toEqual(['push'])
})

describe('link preview', () => {
  it('knows which addresses are public', () => {
    const ok = (u: string) => isPublicUrl(new URL(u))
    for (const u of ['https://github.com/a', 'http://8.8.8.8/', 'https://172.32.0.1', 'https://vnexpress.net./x']) expect([u, ok(u)]).toEqual([u, true])
    for (const u of ['http://localhost:3000', 'http://127.0.0.1', 'http://2130706433', 'http://0x7f.1', 'http://10.1.2.3', 'http://192.168.1.1', 'http://172.20.0.1', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://db.internal', 'http://router', 'file:///etc/passwd', 'data:text/html,x', 'http://100.64.1.1']) {
      expect([u, ok(u)]).toEqual([u, false])
    }
  })
  it('checks redirects and stops reading at 500 kB', async () => {
    const real = global.fetch
    const seen: string[] = []
    const html = { headers: { 'content-type': 'text/html' } }
    global.fetch = (async (u: string) => {
      seen.push(u)
      if (u.endsWith('/evil')) return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } })
      if (u.endsWith('/moved')) return new Response(null, { status: 301, headers: { location: '/page' } })
      if (u.endsWith('/loop')) return new Response(null, { status: 302, headers: { location: '/loop' } })
      if (u.endsWith('/huge')) return new Response(new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(65536).fill(97)) }), html) // never ends
      return new Response('<title>ok</title>', html)
    }) as typeof fetch
    try {
      expect(await fetchPage('https://a.com/evil')).toBeNull()
      expect(seen).toEqual(['https://a.com/evil'])
      expect(await fetchPage('https://a.com/moved')).toMatchObject({ html: '<title>ok</title>' })
      expect(await fetchPage('https://a.com/loop')).toBeNull()
      expect((await fetchPage('https://a.com/huge'))!.html.length).toBeLessThan(600_000)
      expect(await fetchPage('not a url')).toBeNull()
    } finally { global.fetch = real }
  })
})
