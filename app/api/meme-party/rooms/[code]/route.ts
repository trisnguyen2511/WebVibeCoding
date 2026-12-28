import { NextRequest } from 'next/server'
import { badRequest, fail, guarded, isCode, ok, TOKEN_HEADER } from '@/lib/meme-party/api'
import { readRoom } from '@/lib/meme-party/service'

export const dynamic = 'force-dynamic'

/** With a player token: that player's view. Without: what the audience screen shows. */
export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  if (!isCode(params.code)) return badRequest('Mã phòng gồm 4 số')
  return guarded(async () => {
    const res = await readRoom(params.code, req.headers.get(TOKEN_HEADER))
    if (!res.ok) return fail(res.error)
    return ok(req.nextUrl.searchParams.get('tag') === res.tag ? { tag: res.tag, view: null } : { tag: res.tag, view: res.view })
  })
}
