import { NextRequest } from 'next/server'
import { fail, guarded, ok, readBody } from '@/lib/meme-party/api'
import { openRoom } from '@/lib/meme-party/service'

export async function POST(req: NextRequest) {
  return guarded(async () => {
    const body = await readBody(req)
    const res = await openRoom(String(body.name ?? ''), String(body.avatar ?? ''))
    return res.ok ? ok({ code: res.code, token: res.token, memberId: res.memberId }) : fail(res.error)
  })
}
