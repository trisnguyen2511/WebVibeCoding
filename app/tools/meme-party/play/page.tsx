'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Portal } from '@/components/portal'
import { ToolShell } from '@/components/tool-shell'
import { Lobby } from '@/components/meme-party/lobby'
import { Deal, Final, Pick, ResultPhase, Show, Spectating, Voting, type PhaseProps } from '@/components/meme-party/play-phases'
import { Btn, FlyingReactions, Sheet } from '@/components/meme-party/ui'
import { useRoom } from '@/components/meme-party/use-room'
import { useSounds } from '@/components/meme-party/use-sounds'
import { hush, sounds, unlockSound } from '@/lib/meme-party/sound'
import { dropSeat, loadSeat, type Seat } from '@/lib/meme-party/client'
import type { MemberView } from '@/lib/meme-party/types'
import { useWakeLock } from '@/lib/use-wake-lock'

const PHASES = { DEAL: Deal, PICK: Pick, SHOW: Show, VOTE: Voting, RESULT: ResultPhase, FINAL: Final }

export default function PlayPage() {
  const router = useRouter()
  const [seat, setSeat] = useState<Seat | null>(null)
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const code = query.get('code') ?? ''
    const saved = loadSeat(code)
    if (saved) {
      setSeat(saved)
      // A room that was just created opens with its settings. Only once: a reload goes to the lobby.
      if (query.has('new')) {
        setFresh(true)
        window.history.replaceState(window.history.state, '', `/tools/meme-party/play?code=${code}`)
      }
    }
    else router.replace(`/tools/meme-party${/^\d{4}$/.test(code) ? `?code=${code}` : ''}`)
  }, [router])

  const room = useRoom(seat?.code ?? '', seat?.token ?? null, !!seat)
  const { view, lost, offline, notice, setNotice, busy, send } = room
  const [sound, setSound] = useState(false)
  useSounds(room, sound)
  const [menu, setMenu] = useState(false)
  const [kick, setKick] = useState<MemberView | null>(null)
  const [ask, setAsk] = useState<'leave' | 'end' | null>(null)
  useWakeLock(!!view)

  const moment = view ? `${view.phase}:${view.round?.index ?? 0}` : ''
  const lastMoment = useRef('')
  useEffect(() => {
    if (!moment || moment === lastMoment.current) return
    if (lastMoment.current) {
      window.scrollTo({ top: 0 })
      navigator.vibrate?.(60)
    }
    lastMoment.current = moment
  }, [moment])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice, setNotice])

  // Someone at the table rang the bell for this phone.
  const nudge = view?.me?.nudge
  const nudged = useRef(0)
  useEffect(() => {
    if (!nudge || nudge.at === nudged.current) return
    nudged.current = nudge.at
    setNotice(`🔔 ${nudge.name} đang hối bạn. Lẹ lẹ coi!`)
    navigator.vibrate?.([120, 60, 120, 60, 240])
    if (sound) sounds.twist()
  }, [nudge, setNotice, sound])

  if (lost && seat) {
    return (
      <ToolShell name="Meme Khó Đỡ" icon="🤣">
        <div className="mx-auto max-w-sm space-y-4 pt-16 text-center">
          <p className="text-6xl">👋</p>
          <p className="font-display text-xl font-bold text-fg">{lost.message}</p>
          <Btn tone="primary" className="w-full" onClick={() => { dropSeat(seat.code); router.replace(`/tools/meme-party${lost.code === 'gone' ? `?code=${seat.code}` : ''}`) }}>{lost.code === 'gone' ? 'Vào lại phòng' : 'Về trang đầu'}</Btn>
        </div>
      </ToolShell>
    )
  }

  const props: PhaseProps | null = view ? { view, phaseStart: room.phaseStart, busy, send, react: room.react } : null
  const Current = view && view.phase !== 'LOBBY' ? PHASES[view.phase] : null
  const inRound = view && !['LOBBY', 'FINAL'].includes(view.phase)

  return (
    <ToolShell name={seat ? `Phòng ${seat.code}` : 'Meme Khó Đỡ'} icon="🤣">
      {/* Sits in the free part of the ToolShell header, left of its two buttons, so the game keeps the whole page. */}
      {view?.me && (
        <Portal><div className="pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto h-[57px] max-w-4xl">
          <button type="button" aria-label="Người chơi và rời phòng" onClick={() => setMenu(true)} className="pointer-events-auto absolute right-[98px] top-1.5 flex h-11 w-11 items-center justify-center text-xl font-bold text-fg/80 hover:text-fg">⋯</button>
        </div></Portal>
      )}
      <div className="-mt-1.5">
        <p role="status" className={offline ? 'mb-3 text-center text-sm font-medium text-fg/80' : 'sr-only'}>{offline ? '📡 Mất mạng, đang nối lại...' : ''}</p>
        {!view || !props ? <p className="pt-24 text-center text-fg/70">Đang vào phòng...</p>
          : !view.me ? null
          : view.phase === 'LOBBY' ? <Lobby view={view} send={send} react={room.react} busy={busy} fresh={fresh} onSettled={() => setFresh(false)} />
          : inRound && !view.me.playing && view.phase !== 'RESULT' ? <Spectating {...props} />
          : Current ? <Current key={moment} {...props} /> : null}
      </div>

      <FlyingReactions list={room.reactions} />
      {notice && <p role="alert" className="fixed inset-x-4 top-20 z-[60] mx-auto max-w-sm animate-pop-in rounded-2xl bg-accent px-4 py-3 text-center text-sm font-semibold text-white shadow-xl">{notice}</p>}

      {menu && view?.me && (
        <Sheet title={`Phòng ${view.code}`} onClose={() => { setMenu(false); setAsk(null); setKick(null) }}>
          <ul className="space-y-1">
            {view.members.map((m) => (
              <li key={m.id} className="flex min-h-12 items-center gap-3">
                <span className="text-xl">{m.avatar}</span>
                <span className="min-w-0 flex-1 truncate font-medium text-fg">{m.name}{m.owner && <span className="ml-2 text-xs text-fg/70">chủ phòng</span>}{!m.online && <span className="ml-2 text-xs text-fg/70">mất mạng</span>}</span>
                {view.me?.owner && m.id !== view.me.id && (kick?.id === m.id
                  ? <Btn tone="primary" className="min-h-11 px-3 py-1 text-sm" onClick={() => { setKick(null); void send({ type: 'KICK', id: m.id }) }}>Chắc chưa?</Btn>
                  : <Btn tone="quiet" onClick={() => setKick(m)}>Mời ra</Btn>)}
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-2 border-t border-border pt-4">
            <Btn className="w-full" aria-pressed={sound} onClick={() => { if (sound) { hush(); setSound(false) } else if (unlockSound()) { setSound(true); setTimeout(() => sounds.locked(), 80) } }}>{sound ? '🔊 Tắt tiếng máy này' : '🔇 Bật tiếng trên máy này'}</Btn>
            {!sound && <p className="pb-1 text-center text-xs text-fg/70">Không có TV thì bật một máy là đủ vui cả bàn</p>}
            {view.me.owner && inRound && (ask === 'end'
              ? <Btn tone="primary" className="w-full" onClick={() => { setMenu(false); setAsk(null); void send({ type: 'END' }) }}>Kết thúc và xem tổng kết?</Btn>
              : <Btn className="w-full" onClick={() => setAsk('end')}>Kết thúc trận sớm</Btn>)}
            {ask === 'leave'
              ? <Btn tone="primary" className="w-full" onClick={async () => { if (await send({ type: 'LEAVE' })) { if (seat) dropSeat(seat.code); router.replace('/tools/meme-party') } }}>Rời phòng thiệt hả?</Btn>
              : <Btn className="w-full" onClick={() => setAsk('leave')}>Rời phòng</Btn>}
          </div>
        </Sheet>
      )}
    </ToolShell>
  )
}
