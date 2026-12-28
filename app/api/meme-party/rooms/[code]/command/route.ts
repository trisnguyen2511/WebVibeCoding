import { NextRequest } from 'next/server'
import { badRequest, fail, guarded, isCode, ok, parseCommand, readBody, TOKEN_HEADER } from '@/lib/meme-party/api'
import { runCommand } from '@/lib/meme-party/service'

export async function POST(req: NextRequest, { params }: { params: { code: string } }) {
  const command = parseCommand(await readBody(req))
  if (!isCode(params.code) || !command) return badRequest('Lệnh không hợp lệ')
  return guarded(async () => {
    const res = await runCommand(params.code, req.headers.get(TOKEN_HEADER), command)
    return res.ok ? ok({ view: res.view }) : fail(res.error)
  })
}
