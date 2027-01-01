'use client'
// What every AR game has in common on screen: the camera picture, scanning the sheet, what can go wrong, and the numbers
// of the session. A game brings a `View` to draw over the picture and its own buttons.
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Portal } from '@/components/portal'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import type { Return } from '@/lib/games/ar/anchor'
import { loadEngine, reason, startSession, type Frame, type Session, type Trouble } from '@/lib/games/ar/engine'
import { cameraChoices, loadRates, saveRates, type CameraRate, type GameRate, type Rates } from '@/lib/games/ar/rates'
import { useWakeLock } from '@/lib/use-wake-lock'
import { compose, PhotoSheet, toBlob } from './photo'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const TROUBLE: Record<Trouble, [string, string]> = {
  load: ['Chưa tải được bộ bám không gian', 'Kiểm tra mạng rồi thử lại. Lần đầu cần tải khoảng 6,5 MB.'],
  camera: ['Không mở được camera', 'Cho phép trang này dùng camera trong cài đặt trình duyệt. Nếu đang mở trong Zalo hay Facebook, hãy mở bằng Safari hoặc Chrome.'],
  motion: ['Cần quyền cảm biến chuyển động', 'Thiếu cảm biến này thì khối không đứng yên được. Tải lại trang, bấm Bắt đầu và chọn Cho phép. Máy tính không có cảm biến này, hãy dùng điện thoại.'],
  engine: ['Bộ bám không gian bị dừng', 'Thử lại. Nếu vẫn lỗi thì có thể máy này chưa được hỗ trợ: hãy dùng iPhone (Safari) hoặc Android (Chrome).'],
}

const TORCH = 'radial-gradient(circle at 50% 50%, rgba(4,6,24,0.02) 0, rgba(4,6,24,0.12) 24vmin, rgba(4,6,24,0.62) 46vmin, rgba(4,6,24,0.84) 90vmin)'

const centimetres = (m: number) => (m < 0.995 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1).replace('.', ',')} m`)
export const returnNote = (r: Return) => `Thấy lại tờ giấy sau ${Math.round(r.awaySeconds)} giây: lệch ${centimetres(r.metres)}, đã chỉnh lại`

export interface View {
  render(frame: Frame): void
  resize(): void
  dispose(): void
}
type Phase = 'loading' | 'scan' | 'build'
interface Hud { phase: Phase; scan: number; steady: boolean; sheetSeen: boolean }
const START: Hud = { phase: 'loading', scan: 0, steady: true, sheetSeen: false }

interface Wishes<V> {
  /** Of the game, for its photos. */
  name: string
  /** What the sheet lies on. */
  where: 'sàn' | 'bàn'
  /** 0..1: the room drawn darker than it is. */
  dim?: number
  /** Dark but for a round patch of light in the middle. */
  torch?: boolean
  create: (canvas: HTMLCanvasElement) => V
  /** Draws, and whatever else has to happen for every picture. */
  onFrame: (view: V, f: Frame) => void
  onReturn: (r: Return) => void
  /** The camera is off: left the game, or something went wrong. */
  onEnd: () => void
}

export interface Camera<V> {
  feed: RefObject<HTMLCanvasElement>
  overlay: RefObject<HTMLCanvasElement>
  hud: Hud
  trouble: { what: Trouble; detail: string } | null
  /** Scanned, and nothing wrong. */
  ready: boolean
  where: 'sàn' | 'bàn'
  dim: number
  torch: boolean
  session: Session | null
  startedAt: number
  /** Changes with every new `view`. */
  attempt: number
  view: RefObject<V>
  retry(): void
  name: string
  /** Just taken, and being looked at. */
  photo: Blob | null
  shoot(): void
  putAway(): void
}

/** One camera session per attempt, from opening the screen to leaving it. */
export function useCamera<V extends View>(wishes: Wishes<V>): Camera<V> {
  const feed = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const [session, setSession] = useState<Session | null>(null)
  const view = useRef<V | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [trouble, setTrouble] = useState<Camera<V>['trouble']>(null)
  const [hud, setHud] = useState<Hud>(START)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const wanted = useRef(false)
  const startedAt = useRef(0)
  const latest = useRef(wishes)
  latest.current = wishes
  useWakeLock(true)

  useEffect(() => {
    const html = document.documentElement
    const before = { overflow: html.style.overflow, overscroll: html.style.overscrollBehavior }
    html.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    const stop = (e: Event) => e.preventDefault()
    document.addEventListener('contextmenu', stop)
    document.addEventListener('gesturestart', stop)
    return () => {
      html.style.overflow = before.overflow
      html.style.overscrollBehavior = before.overscroll
      document.removeEventListener('contextmenu', stop)
      document.removeEventListener('gesturestart', stop)
    }
  }, [])

  useEffect(() => {
    const canvas = feed.current
    const top = overlay.current
    if (!canvas || !top) return
    let gone = false
    setTrouble(null)
    setHud(START)
    let shown = START
    let running: Session | null = null
    let patience: ReturnType<typeof setTimeout>
    const mine = latest.current.create(top)
    view.current = mine
    const resize = new ResizeObserver(() => mine.resize())
    resize.observe(top)
    const halt = () => {
      clearTimeout(patience)
      running?.stop()
      running = null
      setSession(null)
      latest.current.onEnd()
    }
    const fail = (what: Trouble, detail: string) => {
      if (gone) return
      halt()
      setTrouble({ what, detail })
    }
    const onFrame = (f: Frame) => {
      clearTimeout(patience)
      latest.current.onFrame(mine, f)
      if (wanted.current) {
        wanted.current = false
        const picture = compose([canvas, top], latest.current.name, latest.current.dim)
        if (picture) void toBlob(picture).then((b) => { if (!gone) setPhoto(b) })
      }
      const next: Hud = { phase: f.eye ? 'build' : 'scan', scan: Math.round(f.scan * 20) / 20, steady: f.steady, sheetSeen: f.sheetSeen }
      // Sixty frames a second, but what is written on screen only changes now and then.
      if ((Object.keys(next) as (keyof Hud)[]).some((k) => next[k] !== shown[k])) {
        shown = next
        setHud(next)
      }
    }
    loadEngine().then(
      (xr) => {
        if (gone) return
        try {
          running = startSession(xr, { canvas, where: latest.current.where, onFrame, onTrouble: fail, onReturn: (r) => latest.current.onReturn(r) })
          setSession(running)
          startedAt.current = Date.now()
          // On a device it does not know, the engine says nothing at all. Long enough to read and answer the camera question.
          patience = setTimeout(() => fail('engine', 'no frames after 45 s'), 45000)
        } catch (e) {
          fail('engine', reason(e))
        }
      },
      (e) => fail('load', reason(e)),
    )
    return () => {
      gone = true
      halt()
      resize.disconnect()
      mine.dispose()
      view.current = null
    }
  }, [attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const shoot = useCallback(() => { wanted.current = true }, [])
  const putAway = useCallback(() => setPhoto(null), [])
  return { where: wishes.where, dim: wishes.dim ?? 0, torch: !!wishes.torch, feed, overlay, hud, trouble, ready: hud.phase === 'build' && !trouble, session, startedAt: startedAt.current, attempt, view, retry, name: wishes.name, photo, shoot, putAway }
}

/** `status`: what the game has to say, if the camera has nothing more urgent. */
export function CameraScreen<V>({ camera, urgent, status, onExit, onMenu, children }: {
  camera: Camera<V>
  urgent?: ReactNode
  status?: ReactNode
  onExit: () => void
  onMenu: () => void
  children: ReactNode
}) {
  const { where, dim, torch, feed, overlay, hud, trouble, ready, retry, name, photo, shoot, putAway } = camera
  return (
    <Portal>
      <div className="fixed inset-0 z-50 select-none overflow-hidden bg-black text-white" style={{ touchAction: 'none', WebkitTouchCallout: 'none' }} data-phase={trouble ? 'trouble' : hud.phase}>
        <canvas ref={feed} className="absolute inset-0 h-full w-full" />
        {ready && dim > 0 && <div aria-hidden className="absolute inset-0" style={{ background: torch ? TORCH : `rgba(4,6,24,${dim})` }} />}
        <canvas ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full" />

        <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <RoundButton label="Thoát" onClick={onExit}>✕</RoundButton>
          <div className="min-w-0 flex-1 text-center" role="status">
            {urgent ? <Pill alert>{urgent}</Pill> : ready && !hud.steady ? <Pill alert>Đang mất dấu căn phòng. Lia chậm về chỗ có nhiều đồ vật</Pill> : status}
          </div>
          {ready ? <RoundButton label="Tuỳ chọn" onClick={onMenu}>⋯</RoundButton> : <span className="w-12" />}
        </div>

        {!ready && !trouble && (
          <div className="absolute inset-x-0 bottom-0 p-4" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
            <div className="mx-auto max-w-md rounded-2xl bg-black/75 p-5">
              {hud.phase === 'loading' ? (
                <>
                  <p className="font-display text-lg font-semibold">Đang mở camera…</p>
                  <p className="mt-1 text-sm text-white/75">Lần đầu cần tải khoảng 6,5 MB. Nếu máy hỏi, chọn Cho phép.</p>
                </>
              ) : (
                <>
                  <p className="font-display text-lg font-semibold">{hud.sheetSeen ? 'Thấy tờ giấy rồi, đi chậm sang hai bên' : `Hướng camera xuống tờ giấy trên ${where}`}</p>
                  <p className="mt-1 text-sm text-white/75">{hud.sheetSeen ? 'Giữ tờ giấy trong hình, bước hoặc đưa máy qua lại một đoạn khoảng hai gang tay.' : 'Đứng cách khoảng nửa mét đến một mét, chỗ đủ sáng.'}</p>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Tiến độ quét" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.scan * 100)}>
                    <div className="h-full rounded-full bg-accent-soft transition-[width]" style={{ width: `${hud.scan * 100}%` }} />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {trouble && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-6">
            <div className="max-w-sm text-center" role="alert">
              <p className="font-display text-xl font-semibold">{TROUBLE[trouble.what][0]}</p>
              <p className="mt-2 text-sm text-white/80">{TROUBLE[trouble.what][1]}</p>
              <p className="mt-3 break-words font-mono text-xs text-white/60" data-testid="trouble">{trouble.detail}</p>
              <div className="mt-5 flex justify-center gap-2">
                <button type="button" onClick={onExit} className={SECONDARY}>Quay lại</button>
                <button type="button" onClick={retry} className={PRIMARY}>Thử lại</button>
              </div>
            </div>
          </div>
        )}

        {children}
        {ready && !photo && <button type="button" aria-label="Chụp ảnh" onClick={() => { navigator.vibrate?.(15); shoot() }} className={cx('absolute right-3 top-[max(13rem,30%)] z-[1] h-11 w-11 rounded-full border border-white/25 bg-black/50 text-lg [@media(max-height:500px)]:top-[4.75rem]', FOCUS)} style={{ right: 'max(0.75rem, env(safe-area-inset-right))' }}>📷</button>}
        {photo && <PhotoSheet photo={photo} name={name} onClose={putAway} />}
      </div>
    </Portal>
  )
}

export const Pill = ({ alert, children }: { alert?: boolean; children: ReactNode }) => (
  <span className={cx('inline-block rounded-2xl px-4 py-2.5 text-sm font-medium', alert ? 'bg-white text-black' : 'bg-black/65 text-white')}>{children}</span>
)

export const RoundButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-label={label} onClick={onClick} className={cx('h-12 w-12 shrink-0 rounded-full border border-white/25 bg-black/60 text-lg font-semibold', FOCUS)}>{children}</button>
)

/** Acts on touch and keeps acting while held, so a wall or a roof goes up by sweeping the phone along it. */
export function HoldButton({ label, disabled, onAct, every = 320, className, children }: { label: string; disabled: boolean; onAct: () => void; /** ms */ every?: number; className: string; children: ReactNode }) {
  const timer = useRef<ReturnType<typeof setInterval>>()
  const latest = useRef(onAct)
  latest.current = onAct
  const stop = () => clearInterval(timer.current)
  useEffect(() => stop, [])
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        latest.current()
        stop()
        timer.current = setInterval(() => latest.current(), every)
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAct() } }}
      className={cx('shrink-0 rounded-full border border-white/25 font-display font-semibold transition-opacity', FOCUS, disabled && 'opacity-40', className)}
      style={{ touchAction: 'none' }}
    >
      {children}
    </button>
  )
}

export const Crosshair = ({ on }: { on: boolean }) => (
  <span aria-hidden className={cx('pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2', on ? 'border-white' : 'border-white/40')}>
    <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
  </span>
)

/** A sheet from below (a card in the middle on wide screens). */
export function MenuSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex items-end bg-black/50 sm:items-center sm:justify-center" onClick={onClose}>
      <div role="dialog" aria-label="Tuỳ chọn" className="max-h-[85dvh] w-full space-y-5 overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 text-fg sm:max-w-md sm:rounded-3xl" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))', touchAction: 'pan-y' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Tuỳ chọn</h2>
          <button type="button" onClick={onClose} className={SECONDARY}>Đóng</button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Pictures a second and the measurements, with a button to copy them. `game` and `played` go into the report. */
export function SessionPanel({ session, startedAt, game, played }: { session: Session; startedAt: number; game: string; played: string }) {
  const { copied, copy } = useCopyToClipboard()
  const [stats, setStats] = useState(() => session.stats())
  const [refused, setRefused] = useState(false)
  const [rates, setRates] = useState(loadRates)
  const choose = (next: Rates) => {
    setRates(next)
    saveRates(next)
    void session.setRates(next).then((ok) => { setRefused(!ok && next.camera !== 'auto'); setStats(session.stats()) })
  }
  useEffect(() => {
    const timer = setInterval(() => setStats(session.stats()), 500)
    return () => clearInterval(timer)
  }, [session])
  const minutes = ((Date.now() - startedAt) / 60000).toFixed(1)
  const report = () => [
    `AR ${game}, kết quả thử`,
    `Máy: ${navigator.userAgent}`,
    `Chơi ${minutes} phút, ${played}`,
    `${Math.round(stats.fps)} hình/giây (chậm nhất ${stats.worst.toFixed(0)} ms), định vị ${Math.round(stats.poses)} lần/giây, camera ${stats.camera} hình/giây, đọc giấy ${stats.readMs.toFixed(0)} ms, video ${stats.video}, tiêu cự ${stats.focal.toFixed(3)}, giấy nghiêng ${stats.tilt.toFixed(1)}°, lệch giấy ${(stats.miss * 1000).toFixed(1)} mm`,
    `Mất bám tổng cộng ${stats.lostSeconds.toFixed(0)} giây, định vị nhảy ${stats.leaps} lần`,
    ...(stats.returns.length ? stats.returns.map((r, i) => `Lần ${i + 1}: rời giấy ${r.awaySeconds.toFixed(0)} giây, lệch ${(r.metres * 100).toFixed(1)} cm, xoay ${r.degrees.toFixed(1)}°`) : ['Chưa nhìn lại tờ giấy lần nào']),
  ].join('\n')

  return (
    <>
        <div className="space-y-3">
          <Choices label="Camera" now={`${stats.camera || '?'} hình/giây`} value={rates.camera} options={cameraChoices(stats.cameraMax).map((c) => [c, c === 'auto' ? 'Tự chọn' : String(c)] as const)} onPick={(camera: CameraRate) => choose({ ...rates, camera })} />
          <Choices label="Game" now={`${Math.round(stats.fps)} hình/giây`} value={rates.game} options={[['max', 'Cao nhất'], [60, '60'], [30, '30']] as const} onPick={(game: GameRate) => choose({ ...rates, game })} />
          <p className="text-sm text-fg/70">
            {refused ? 'Camera máy này không chịu đổi.'
              : rates.camera === 'auto' && stats.tired ? 'Máy này quay 60 hình/giây thì game bị chậm, nên camera đang để 30.'
              : rates.camera === 'auto' ? 'Tự lấy mức cao nhất mà máy theo kịp. Chọn 30 cho cả hai nếu máy nóng hoặc mau hết pin.'
              : 'Đổi camera giữa chừng mà sân bị lệch thì nhìn lại tờ giấy vài giây.'}
          </p>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm text-fg/80">Độ lệch mỗi lần nhìn lại giấy</p>
            <button type="button" className={SECONDARY} onClick={() => void copy(report())}>{copied ? 'Đã chép ✓' : 'Chép kết quả'}</button>
          </div>
          {stats.returns.length ? (
            <ol className="space-y-1 font-mono text-sm">
              {stats.returns.slice(-6).map((r, i) => <li key={i} className="flex justify-between gap-3"><span className="text-fg/70">rời {r.awaySeconds.toFixed(0)} giây</span><span>{(r.metres * 100).toFixed(1)} cm · {r.degrees.toFixed(1)}°</span></li>)}
            </ol>
          ) : (
            <p className="text-sm text-fg/70">Đi một vòng rồi nhìn lại tờ giấy, số đo sẽ hiện ở đây.</p>
          )}
          <p className="mt-3 font-mono text-xs text-fg/70">{Math.round(stats.fps)} hình/giây · camera {stats.camera} · lệch giấy {(stats.miss * 1000).toFixed(0)} mm · mất bám {stats.lostSeconds.toFixed(0)} giây · {played}</p>
        </div>
    </>
  )
}

function Choices<T extends string | number>({ label, now, value, options, onPick }: { label: string; now: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <p className="text-sm text-fg/80">{label}</p>
        <p className="font-mono text-xs text-fg/70">{now}</p>
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label={`${label}, hình mỗi giây`}>
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={cx('min-h-[44px] rounded-lg text-sm transition-colors', FOCUS, value === v ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg')}>{name}</button>
        ))}
      </div>
    </div>
  )
}
