import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

type Supabase = ReturnType<typeof getSupabaseAdmin>

async function isMember(supabase: Supabase, roomId: string, deviceId: string): Promise<boolean> {
  const { data } = await supabase.from('chat_devices').select('id').eq('room_id', roomId).eq('device_id', deviceId).maybeSingle()
  return !!data
}

/** The pinned message as members may see it: only from this room, and without text while it is time-locked. */
async function loadPinned(supabase: Supabase, roomId: string, messageId: string) {
  const { data } = await supabase
    .from('chat_messages')
    .select('id, device_id, nickname, content, image_url, reveal_at')
    .eq('id', messageId)
    .eq('room_id', roomId)
    .maybeSingle()
  if (!data) return null
  const { reveal_at: revealAt, ...message } = data
  const locked = Boolean(revealAt && new Date(revealAt).getTime() > Date.now())
  return locked ? { ...message, content: '🕰️ Tin nhắn hẹn giờ', image_url: null } : message
}

export async function GET(req: NextRequest) {
  const roomId = req.nextUrl.searchParams.get('roomId')
  const deviceId = req.nextUrl.searchParams.get('deviceId')
  if (!roomId || !deviceId) return NextResponse.json({ error: 'roomId and deviceId are required' }, { status: 400 })

  const supabase = getSupabaseAdmin()
  if (!(await isMember(supabase, roomId, deviceId))) return NextResponse.json({ error: 'not a member of this room' }, { status: 403 })

  const { data: room, error } = await supabase
    .from('chat_rooms')
    .select('pinned_message_id')
    .eq('id', roomId)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!room?.pinned_message_id) return NextResponse.json({ message: null })

  return NextResponse.json({ message: await loadPinned(supabase, roomId, room.pinned_message_id) })
}

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 })
  }
  const { roomId, deviceId, messageId } = body as { roomId?: string; deviceId?: string; messageId?: string | null }
  if (!roomId || !deviceId) return NextResponse.json({ error: 'roomId and deviceId are required' }, { status: 400 })

  const supabase = getSupabaseAdmin()
  if (!(await isMember(supabase, roomId, deviceId))) return NextResponse.json({ error: 'not a member of this room' }, { status: 403 })

  const message = messageId ? await loadPinned(supabase, roomId, messageId) : null
  if (messageId && !message) return NextResponse.json({ error: 'message not found in this room' }, { status: 404 })

  const { error } = await supabase.from('chat_rooms').update({ pinned_message_id: messageId ?? null }).eq('id', roomId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.channel(`chat-room-${roomId}`).send({
    type: 'broadcast',
    event: 'pin',
    payload: { message },
  })

  return NextResponse.json({ message })
}
