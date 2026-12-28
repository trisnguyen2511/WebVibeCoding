import { NextRequest } from 'next/server'
import { badRequest, fail, guarded, isCode, ok, readBody } from '@/lib/meme-party/api'
import { enterRoom } from '@/lib/meme-party/service'

export async function POST(req: NextRequest, { params }: { params: { code: string } }) {
  if (!isCode(params.code)) return badRequest('Mã phòng gồm 4 số')
  return guarded(async () => {
    const body = await readBody(req)
    const res = await enterRoom(params.code, String(body.name ?? ''), String(body.avatar ?? ''))
    return res.ok ? ok({ code: res.code, token: res.token, memberId: res.memberId }) : fail(res.error)
  })
}
