import { NextRequest, NextResponse } from 'next/server'
import type { Command, GameError, Phase, Settings } from './types'

const HEADERS = { 'cache-control': 'no-store, max-age=0' }
export const TOKEN_HEADER = 'x-meme-token'

export const ok = <T,>(result: T) => NextResponse.json({ result, error: null }, { headers: HEADERS })
export const fail = (e: GameError) => NextResponse.json({ result: null, error: e.message, code: e.code }, { status: e.status, headers: HEADERS })
export const badRequest = (message: string) => fail({ code: 'bad_request', message, status: 400 })
export const isCode = (code: unknown): code is string => typeof code === 'string' && /^\d{4}$/.test(code)

/** Turns an unexpected error into a readable answer; the usual one is a database without migration 0020. */
export async function guarded(run: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await run()
  } catch (e) {
    const message = e instanceof Error ? e.message : 'không rõ'
    console.error('meme-party', message)
    const noTable = /meme_party_rooms/.test(message)
    return fail({ code: noTable ? 'no_table' : 'server', message: noTable ? 'Cơ sở dữ liệu chưa có bảng phòng chơi (chạy migration 0020_meme_party.sql)' : 'Máy chủ gặp lỗi, thử lại nha', status: 500 })
  }
}

export async function readBody(req: NextRequest): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (text.length > 4096) return {}
  try {
    const data: unknown = JSON.parse(text)
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const PHASES: Phase[] = ['LOBBY', 'DEAL', 'PICK', 'SHOW', 'VOTE', 'RESULT', 'FINAL']
const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 400
const count = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) ? x : undefined)

/** Lets through only known commands and only their own fields. */
export function parseCommand(raw: unknown): Command | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  const round = typeof c.round === 'number' ? c.round : -1
  switch (c.type) {
    case 'START': case 'END': case 'AGAIN': case 'LEAVE':
      return { type: c.type }
    case 'SETTINGS':
      return c.settings && typeof c.settings === 'object' ? { type: c.type, settings: c.settings as Partial<Settings> } : null
    case 'ADD_LINE':
      return str(c.text) ? { type: c.type, text: c.text } : null
    case 'REMOVE_LINE': case 'KICK': case 'NUDGE':
      return str(c.id) ? { type: c.type, id: c.id } : null
    case 'SWAP': case 'UNLOCK':
      return { type: c.type, round }
    case 'REROLL':
      return { type: c.type, round, n: count(c.n) }
    case 'DARE':
      return { type: c.type, n: count(c.n) }
    case 'DONE':
      return c.phase === 'DEAL' || c.phase === 'SHOW' ? { type: c.type, round, phase: c.phase } : null
    case 'LOCK':
      return str(c.card) ? { type: c.type, round, card: c.card, plain: c.plain === true, text: str(c.text) ? c.text : undefined, bet: c.bet === true, situation: str(c.situation) ? c.situation : undefined } : null
    case 'VOTE':
      return str(c.target) ? { type: c.type, round, target: c.target, weight: typeof c.weight === 'number' && Number.isFinite(c.weight) ? c.weight : undefined } : null
    case 'NEXT':
      return PHASES.includes(c.phase as Phase) ? { type: c.type, round, phase: c.phase as Phase } : null
    default:
      return null
  }
}
