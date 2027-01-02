'use client'
// The page before an AR game starts: getting into a room, the sheet to print, who made the engine.
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Portal } from '@/components/portal'
import { Field, FIELD, Panel, PRIMARY, QUIET, SECONDARY } from '@/components/tool-ui'
import { askMotion, fetchAhead, loadEngine } from '@/lib/games/ar/engine'
import { loadName, loadSeat, newSeat, saveName, saveSeat, type Seat } from '@/lib/games/ar/seat'
import { NAME_MAX, tidyName, type Line, type Person } from '@/lib/games/ar/site'
import { normalizeRoomCode } from '@/lib/games/p2p'
import { playedBefore } from '@/lib/games/ar/played'
import { useWakeLock } from '@/lib/use-wake-lock'
import { Invite } from './invite'
import { Paper, savePaper } from './paper'
import { PersonRow } from './people'
import { useSite } from './use-site'

interface Playable { line: Line; silent: boolean; people: Person[]; close(): void; subscribe(f: () => void): () => void }

const setUrl = (code: string | null) => window.history.replaceState(null, '', code ? `?phong=${code}` : window.location.pathname)

export interface Lobby<T> {
  /** Null for a moment after opening the page. */
  play: T | null
  seat: Seat | null
  /** A friend's link opened this page, and nobody has answered it yet. */
  invited: boolean
  name: string
  setName(s: string): void
  code: string
  setCode(s: string): void
  /** Null: open a room of one's own. */
  join(code: string | null): void
  leave(): void
  decline(): void
}

/** What is being played, alone or in a room. `solo` and `enter` must not change between renders. */
export function useLobby<T extends Playable>(game: string, solo: () => T, enter: (seat: Seat, name: string) => T): Lobby<T> {
  const [play, setPlay] = useState<T | null>(null)
  const [seat, setSeat] = useState<Seat | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [invited, setInvited] = useState(false)
  const current = useRef<T | null>(null)
  useSite(play)
  // A host's phone that falls asleep takes the room with it.
  useWakeLock(!!seat)

  const move = useCallback((next: T, to: Seat | null) => {
    current.current?.close()
    current.current = next
    setPlay(next)
    setSeat(to)
    saveSeat(game, to)
    setUrl(to?.code ?? null)
  }, [game])

  useEffect(() => {
    const known = loadName()
    setName(known)
    const link = normalizeRoomCode(new URLSearchParams(window.location.search).get('phong') ?? '')
    const before = loadSeat(game)
    // A reload goes back to the same seat; a link to another room wins over it.
    if (before && known && (!link || link === before.code)) move(enter(before, known), before)
    else {
      const alone = solo()
      current.current = alone
      setPlay(alone)
      if (link) {
        setCode(link)
        setInvited(true)
      }
    }
    return () => current.current?.close()
  }, [enter, game, move, solo])

  return {
    play, seat, invited, name, setName, code, setCode,
    join: (to) => {
      const me = tidyName(name)
      if (!me) return
      saveName(me)
      setName(me)
      const next = newSeat(to)
      move(enter(next, me), next)
      setInvited(false)
      // The code to pass on is at the top, the button was at the bottom.
      window.scrollTo({ top: 0 })
    },
    leave: () => {
      move(solo(), null)
      setCode('')
    },
    decline: () => {
      setInvited(false)
      setCode('')
      setUrl(null)
    },
  }
}

/** Call first thing in the tap that starts a game: iPhones refuse to ask later. The engine explains what is missing. */
export async function prepare() {
  const asked = askMotion()
  loadEngine().catch(() => undefined)
  await asked
}

/** Name, "open a room", and a code to type in. */
export function TogetherPanel<T>({ lobby, title, text, create, alone }: { lobby: Lobby<T>; title: string; text: string; create: string; /** Says no to an invitation. */ alone: string }) {
  const { name, setName, code, setCode, invited, join, decline } = lobby
  const typed = normalizeRoomCode(code)
  return (
    <Panel title={invited ? `Bạn được mời vào phòng ${code}` : title}>
      <div className="space-y-3">
        <p className="text-sm text-fg/80">{text}</p>
        <Field label="Tên của bạn">
          <input className={FIELD} value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Tí" autoComplete="nickname" enterKeyHint="done" />
        </Field>
        {!invited && <button type="button" disabled={!tidyName(name)} onClick={() => join(null)} className={`${SECONDARY} min-h-[52px] w-full text-base`}>{create}</button>}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed) join(typed) }}>
          <input className={`${FIELD} font-mono text-lg uppercase tracking-widest`} value={code} maxLength={8} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Mã phòng" aria-label="Mã phòng" autoCapitalize="characters" autoComplete="off" />
          <button type="submit" disabled={!typed || !tidyName(name)} className={`${invited ? PRIMARY : SECONDARY} shrink-0`}>Vào phòng</button>
        </form>
        {invited && <button type="button" onClick={decline} className={QUIET}>{alone}</button>}
        {!tidyName(name) && <p className="text-sm text-fg/70">Nhập tên trước để bạn bè biết ai là ai.</p>}
      </div>
    </Panel>
  )
}

/** The room one is in: how to invite, who is here, and how the line is doing. */
export function RoomPanel<T extends Playable>({ lobby, title, game, gameName, call, over, full, hostNote, battle }: {
  lobby: Lobby<T>
  title: string
  game: string
  gameName: string
  /** In the message with the link. */
  call: (code: string) => string
  over: string
  full: string
  hostNote: string
  battle?: boolean
}) {
  const { play, seat, leave } = lobby
  if (!play || !seat) return null
  const { line } = play
  const ended = line === 'over' || line === 'full'
  return (
    <Panel title={title} aside={<button type="button" onClick={leave} className={QUIET}>{ended ? 'Quay lại' : seat.host ? 'Đóng phòng' : 'Rời phòng'}</button>}>
      {ended ? (
        <p className="text-sm text-fg" role="alert">{line === 'over' ? over : full}</p>
      ) : line === 'dialing' ? (
        <p className="text-sm text-fg" role="status">
          {play.silent ? <>Chưa thấy phòng <span className="font-mono">{seat.code}</span>. Kiểm tra lại mã, và nhớ là máy chủ phòng phải đang mở game. Vẫn đang thử tiếp…</> : <>Đang vào phòng <span className="font-mono">{seat.code}</span>…</>}
        </p>
      ) : (
        <>
          <Invite code={seat.code} game={game} title={gameName} text={call(seat.code)} />
          {line === 'lost' && <p className="mt-3 text-sm text-fg" role="status">Mất kết nối với phòng, đang nối lại…</p>}
          <ul className="mt-4 border-t border-border pt-2" aria-label="Người trong phòng">
            {play.people.map((p) => <PersonRow key={p.id} person={p} me={p.id === seat.id} battle={battle} />)}
          </ul>
          {seat.host && <p className="mt-2 text-sm text-fg/70">{hostNote}</p>}
        </>
      )}
    </Panel>
  )
}

/** On a computer: take it to a phone. On a phone: nothing to see, but the engine is on its way. */
export function PhonePanel() {
  const [here, setHere] = useState('')
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return fetchAhead()
    setHere(window.location.href)
  }, [])
  if (!here) return null
  return (
    <Panel title="Mở trên điện thoại để chơi">
      <div className="flex items-center gap-4">
        <div className="h-28 w-28 shrink-0 rounded-xl bg-white p-2"><QRCodeSVG value={here} className="h-full w-full" bgColor="#FFFFFF" fgColor="#08080E" /></div>
        <p className="text-sm text-fg/80">Game cần camera sau và cảm biến chuyển động. Quét mã bằng iPhone (Safari) hoặc Android (Chrome). Ở máy này bạn in tờ giấy được.</p>
      </div>
    </Panel>
  )
}

export function PaperPanel({ title, text, where }: { title: string; text: string; where: 'sàn' | 'bàn' }) {
  const [open, setOpen] = useState(false)
  // Who has played before knows what it is for: one line, and the way to the game is shorter.
  const [small, setSmall] = useState(false)
  useEffect(() => setSmall(playedBefore()), [])
  if (small) {
    return (
      <button type="button" aria-expanded={false} onClick={() => setSmall(false)} className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-2 text-left transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <Paper className="w-8 shrink-0 rounded border border-border" />
        <span className="min-w-0 flex-1 text-sm font-semibold text-fg">{title}</span>
        <span className="shrink-0 text-sm text-fg/80">In lại, cách dùng ▾</span>
      </button>
    )
  }
  return (
    <Panel title={title}>
      <div className="flex items-start gap-4">
        <Paper className="w-24 shrink-0 rounded-md border border-border" />
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-sm text-fg/80">{text}</p>
          <p className="text-sm text-fg/80"><b className="font-semibold text-fg">Chưa có tờ giấy?</b> Cứ vào chơi rồi bấm &quot;Không có tờ giấy&quot;. Giấy giúp đứng yên hơn, và cần khi chơi cùng bạn bè một phòng.</p>
          <button type="button" onClick={() => void savePaper()} className={SECONDARY}>Tải PDF để in</button>
          <button type="button" onClick={() => setOpen(true)} className="block min-h-[44px] text-left text-sm text-accent-soft underline underline-offset-4">Không có máy in? Hiện trên máy khác</button>
        </div>
      </div>
      {open && <PaperScreen where={where} close={() => setOpen(false)} />}
    </Panel>
  )
}

/** The sheet on another device's screen, lying where the paper would: nobody touches it, so it must not fall asleep. */
function PaperScreen({ where, close }: { where: 'sàn' | 'bàn'; close(): void }) {
  const [awake, setAwake] = useState(true)
  useWakeLock(true, setAwake)
  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex flex-col items-center bg-white p-3" data-testid="paper">
        <Paper className="min-h-0 w-full flex-1" />
        <div className="flex w-full max-w-md items-center justify-between gap-3 pt-2 text-black">
          <div className="space-y-1 text-sm">
            <p>Đặt màn hình nằm ngửa trên {where}, chỉnh sáng vừa. Mọi thứ sẽ to nhỏ theo cỡ hình này.</p>
            <p role="status" className={awake ? undefined : 'font-semibold'}>{awake ? 'Màn hình luôn sáng khi để trang này mở.' : 'Máy này không cho trang web giữ màn hình sáng. Vào Cài đặt của máy, tắt tự động khoá màn hình và chế độ tiết kiệm pin.'}</p>
          </div>
          <button type="button" onClick={close} className={`${PRIMARY} shrink-0`}>Đóng</button>
        </div>
      </div>
    </Portal>
  )
}

export function StepsPanel({ steps }: { steps: readonly ReactNode[] }) {
  return (
    <Panel title="Cách chơi">
      <ol className="list-decimal space-y-2 pl-5 text-sm text-fg/80 marker:font-mono marker:text-fg/60">
        {steps.map((s, i) => <li key={i}>{s}</li>)}
      </ol>
    </Panel>
  )
}

/** The engine's licence asks for this notice. */
export function Credits({ sent }: { /** What phones tell each other. */ sent: string }) {
  return (
    <p className="text-xs leading-relaxed text-fg/60">
      Hình camera chỉ xử lý trên máy bạn, không gửi đi đâu. {sent} Game dùng XR Engine do Niantic Spatial, Inc. phát triển. Copyright © 2026 Niantic Spatial, Inc. All rights reserved. Phần mềm này được dùng theo{' '}
      <a href="/noprecache/xr8/LICENSE" target="_blank" rel="noreferrer" className="underline underline-offset-2">XR Engine License Agreement</a>, cung cấp nguyên trạng, không kèm bảo đảm nào (mục 4 của thoả thuận).
    </p>
  )
}
