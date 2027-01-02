'use client'
// What every AR game has in common on screen: the camera picture, scanning the sheet, what can go wrong, and the numbers
// of the session. A game brings a `View` to draw over the picture and its own buttons.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { Portal } from '@/components/portal'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { backdrop, onBackdrop, setBackdrop } from '@/lib/games/ar/backdrop'
import { onJob } from '@/lib/games/ar/daily'
import { graphics, GRAPHICS, onGraphics, setGraphics, smooth } from '@/lib/games/ar/graphics'
import { played } from '@/lib/games/ar/played'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import type { Return } from '@/lib/games/ar/anchor'
import type { Tweak } from '@/lib/games/ar/free'
import { loadEngine, reason, startSession, type Frame, type Session, type Trouble } from '@/lib/games/ar/engine'
import { cameraChoices, loadRates, saveRates, type CameraRate, type GameRate, type Rates } from '@/lib/games/ar/rates'
import { useWakeLock } from '@/lib/use-wake-lock'
import { canFilm, Film, FILM_SECONDS } from './film'
import { compose, PhotoSheet, toBlob } from './photo'
import { ScanGuide } from './scan-guide'
import { Sky } from './sky'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const TROUBLE: Record<Trouble, [string, string]> = {
  load: ['Chưa tải được bộ bám không gian', 'Kiểm tra mạng rồi thử lại. Lần đầu cần tải khoảng 6,5 MB.'],
  camera: ['Không mở được camera', 'Cho phép trang này dùng camera trong cài đặt trình duyệt. Nếu đang mở trong Zalo hay Facebook, hãy mở bằng Safari hoặc Chrome.'],
  motion: ['Cần quyền cảm biến chuyển động', 'Thiếu cảm biến này thì khối không đứng yên được. Tải lại trang, bấm Bắt đầu và chọn Cho phép. Máy tính không có cảm biến này, hãy dùng điện thoại.'],
  cut: ['Camera vừa bị ngắt', 'Có cuộc gọi, hoặc ứng dụng khác đang dùng camera. Bấm mở lại rồi quét lần nữa, những gì đang chơi vẫn còn nguyên.'],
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
export interface Hud { phase: Phase; scan: number; steady: boolean; sheetSeen: boolean; free: Frame['free']; page: Frame['page']; snag: Frame['snag']; rough: boolean }
const START: Hud = { phase: 'loading', scan: 0, steady: true, sheetSeen: false, free: 'no', page: null, snag: null, rough: false }

interface Wishes<V> {
  /** Of the game, for its photos. */
  name: string
  /** What the sheet lies on. */
  where: 'sàn' | 'bàn'
  /** 0..1: the room drawn darker than it is. */
  dim?: number
  /** Dark but for a round patch of light in the middle. */
  torch?: boolean
  /** In as soon as the sheet has been held in the picture for a moment: no walk past it first. */
  quick?: boolean
  create: (canvas: HTMLCanvasElement) => V
  /** Draws, and whatever else has to happen for every picture. */
  onFrame: (view: V, f: Frame) => void
  onReturn: (r: Return) => void
  /** The camera is off: left the game, or something went wrong. */
  onEnd: () => void
}

export interface Camera<V> {
  feed: RefObject<HTMLCanvasElement>
  /** Lies over the camera picture when the player would rather have the night. */
  sky: RefObject<HTMLCanvasElement>
  overlay: RefObject<HTMLCanvasElement>
  hud: Hud
  trouble: { what: Trouble; detail: string } | null
  /** Scanned, and nothing wrong. */
  ready: boolean
  where: 'sàn' | 'bàn'
  quick: boolean
  dim: number
  torch: boolean
  session: Session | null
  startedAt: number
  /** Changes with every new `view`. */
  attempt: number
  /** Edges smoothed: another canvas than without. */
  soft: boolean
  view: RefObject<V>
  retry(): void
  name: string
  /** Just taken, and being looked at. */
  photo: Blob | null
  shoot(): void
  filming: boolean
  roll(): void
  putAway(): void
  /** Something lies over the game: a photo, or the board is being fitted. Alone, the game stands still meanwhile. */
  covered: boolean
  fitting: boolean
  setFitting(on: boolean): void
}

/** One camera session per attempt, from opening the screen to leaving it. */
export function useCamera<V extends View>(wishes: Wishes<V>): Camera<V> {
  const feed = useRef<HTMLCanvasElement>(null)
  const sky = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const night = useRef<Sky | null>(null)
  /** What photos and films are made of, from the back to the front. */
  const layers = useRef<HTMLCanvasElement[]>([])
  const [session, setSession] = useState<Session | null>(null)
  const view = useRef<V | null>(null)
  const [attempt, setAttempt] = useState(0)
  /** Counts the views. */
  const [drawn, setDrawn] = useState(0)
  const fine = useSyncExternalStore(onGraphics, graphics, () => 'dep' as const)
  const soft = fine !== 'nhe'
  const [trouble, setTrouble] = useState<Camera<V>['trouble']>(null)
  const [hud, setHud] = useState<Hud>(START)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const wanted = useRef(false)
  const film = useRef<Film | null>(null)
  const [filming, setFilming] = useState(false)
  const [fitting, setFitting] = useState(false)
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

  // The view, apart from the session: smoothing edges or not takes another canvas, and the game goes on meanwhile.
  useEffect(() => {
    const canvas = feed.current
    const top = overlay.current
    if (!canvas || !top) return
    const mine = latest.current.create(top)
    view.current = mine
    layers.current[0] ??= canvas
    layers.current[1] = top
    setDrawn((n) => n + 1)
    const resize = new ResizeObserver(() => mine.resize())
    resize.observe(top)
    return () => {
      resize.disconnect()
      mine.dispose()
      view.current = null
    }
  }, [attempt, soft])
  useEffect(() => view.current?.resize(), [fine])

  useEffect(() => {
    const canvas = feed.current
    if (!canvas) return
    let gone = false
    setTrouble(null)
    setFitting(false)
    setHud(START)
    let shown = START
    let running: Session | null = null
    layers.current[0] = canvas
    /** How dark the picture at the back is drawn: the night is dark enough by itself, but a torch stays a torch. */
    let shade = 0
    let patience: ReturnType<typeof setTimeout>
    const halt = () => {
      clearTimeout(patience)
      film.current?.stop()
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
      const mine = view.current
      if (!mine) return
      const frame = wanted.current || film.current ? { ...f, kept: true } : f
      const { dim = 0, torch, where } = latest.current
      let back = canvas
      if (backdrop() === 'dem' && f.eye && sky.current) {
        night.current ??= new Sky(sky.current, where)
        if (night.current.works) back = sky.current
        night.current.draw(frame)
      }
      layers.current[0] = back
      shade = back === canvas || torch ? dim : 0
      latest.current.onFrame(mine, frame)
      film.current?.add(shade)
      if (wanted.current) {
        wanted.current = false
        const picture = compose(layers.current, latest.current.name, shade)
        if (picture) void toBlob(picture).then((b) => { if (!gone) setPhoto(b) })
      }
      const next: Hud = { phase: f.eye ? 'build' : 'scan', scan: Math.round(f.scan * 20) / 20, steady: f.steady, sheetSeen: f.sheetSeen, free: f.free, page: latest.current.quick ? f.page : null, snag: f.snag, rough: f.rough }
      // Sixty frames a second, but what is written on screen only changes now and then.
      if ((Object.keys(next) as (keyof Hud)[]).some((k) => next[k] !== shown[k])) {
        if (next.phase === 'build' && shown.phase !== 'build') played()
        shown = next
        setHud(next)
      }
    }
    loadEngine().then(
      (xr) => {
        if (gone) return
        try {
          running = startSession(xr, { canvas, where: latest.current.where, quick: latest.current.quick, onFrame, onTrouble: fail, onReturn: (r) => latest.current.onReturn(r) })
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
      night.current?.dispose()
      night.current = null
    }
  }, [attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const shoot = useCallback(() => { wanted.current = true }, [])
  /** Starts, or stops before its time is up. */
  const roll = useCallback(() => {
    if (film.current) return film.current.stop()
    if (!feed.current || !overlay.current) return
    film.current = Film.start(layers.current, latest.current.name, (made) => {
      film.current = null
      setFilming(false)
      setPhoto(made)
    })
    setFilming(!!film.current)
  }, [])
  const putAway = useCallback(() => setPhoto(null), [])
  return { where: wishes.where, quick: !!wishes.quick, dim: wishes.dim ?? 0, torch: !!wishes.torch, feed, sky, overlay, hud, trouble, ready: hud.phase === 'build' && !trouble, session, startedAt: startedAt.current, attempt: drawn, soft, view, retry, name: wishes.name, photo, shoot, filming, roll, putAway, covered: !!photo || fitting, fitting, setFitting }
}

/** `status`: what the game has to say, if the camera has nothing more urgent. */
export function CameraScreen<V>({ camera, urgent, status, onExit, onMenu, friends, children }: {
  camera: Camera<V>
  /** In a room: only phones that read the same sheet see the same thing in the same place. */
  friends?: boolean
  urgent?: ReactNode
  status?: ReactNode
  onExit: () => void
  onMenu: () => void
  children: ReactNode
}) {
  const [job, setJob] = useState<string | null>(null)
  useEffect(() => onJob(setJob), [])
  useEffect(() => {
    if (!job) return
    const timer = setTimeout(() => setJob(null), 5000)
    return () => clearTimeout(timer)
  }, [job])
  const back = useSyncExternalStore(onBackdrop, backdrop, () => 'phong' as const)
  const { ready: begun, hud: { rough } } = camera
  /** Said once, and not for long: it is no condition for anything. */
  const [settle, setSettle] = useState(false)
  useEffect(() => {
    setSettle(begun && rough)
    if (!begun || !rough) return
    const timer = setTimeout(() => setSettle(false), 6000)
    return () => clearTimeout(timer)
  }, [begun, rough])
  const { where, quick, dim, torch, feed, sky, overlay, soft, hud, trouble, ready, retry, name, photo, shoot, filming, roll, putAway, session, fitting, setFitting } = camera
  return (
    <Portal>
      <div className="fixed inset-0 z-50 select-none overflow-hidden bg-black text-white" style={{ touchAction: 'none', WebkitTouchCallout: 'none' }} data-phase={trouble ? 'trouble' : hud.phase} data-night={(ready && (torch || back === 'dem' || dim > 0.3)) || undefined}>
        <canvas ref={feed} className="absolute inset-0 h-full w-full" />
        {/* Whoever looks for the sheet, or for something the phone can hold on to, has to see the room. */}
        <canvas ref={sky} aria-hidden data-testid="sky" className={cx('pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-500 motion-reduce:transition-none', !(ready && back === 'dem') ? 'opacity-0' : !hud.steady && 'opacity-40')} />
        {ready && dim > 0 && (back === 'phong' || torch) && <div aria-hidden className="absolute inset-0" style={{ background: torch ? TORCH : `rgba(4,6,24,${dim})` }} />}
        <canvas key={String(soft)} ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full" />

        <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <RoundButton label="Thoát" onClick={onExit}>✕</RoundButton>
          <div className="min-w-0 flex-1 text-center" role="status">
            {urgent ? <Pill alert>{urgent}</Pill> : ready && !hud.steady ? <Pill alert>Đang mất dấu căn phòng. Lia chậm về chỗ có nhiều đồ vật</Pill> : status}
          </div>
          {ready ? <RoundButton label="Tuỳ chọn" onClick={onMenu}>⋯</RoundButton> : <span className="w-12" />}
        </div>

        {job && <div role="status" className="pointer-events-none absolute inset-x-0 top-[32%] z-20 flex justify-center px-5 text-center"><Pill>📅 {job}</Pill></div>}

        {settle && !job && !fitting && <div role="status" className="pointer-events-none absolute inset-x-0 top-[32%] z-20 flex justify-center px-16 text-center"><Pill>📱 Đưa máy qua lại một chút cho sân bám chắc hơn</Pill></div>}

        {quick && hud.phase === 'scan' && hud.free === 'no' && !trouble && <ScanGuide hud={hud} friends={friends} onFree={() => session?.aimFree(true)} />}
        {!ready && !trouble && !(quick && hud.phase === 'scan' && hud.free === 'no') && (
          <div className="absolute inset-x-0 bottom-0 p-4" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
            <div className="mx-auto max-w-md rounded-2xl bg-black/75 p-5">
              {hud.phase === 'loading' ? (
                <>
                  <p className="font-display text-lg font-semibold">Đang mở camera…</p>
                  <p className="mt-1 text-sm text-white/75">Lần đầu cần tải khoảng 6,5 MB. Nếu máy hỏi, chọn Cho phép.</p>
                </>
              ) : hud.free !== 'no' ? (
                <>
                  <p className="font-display text-lg font-semibold">{hud.free === 'ground' ? 'Thấy rồi, đặt ở vòng tròn nhé?' : `Nhắm vòng tròn vào ${where === 'bàn' ? 'giữa mặt bàn' : 'sàn nhà trước mặt'}`}</p>
                  <p className="mt-1 text-sm text-white/75">{hud.free === 'ground' ? 'Đặt xong vẫn chỉnh được to nhỏ, cao thấp.' : 'Đưa máy qua lại chậm chậm. Mặt trơn một màu thì để vài món đồ nhỏ lên cho máy dễ thấy.'}</p>
                  <div className="mt-4 flex gap-2">
                    <button type="button" onClick={() => session?.aimFree(false)} className={SECONDARY}>Dùng tờ giấy</button>
                    <button type="button" disabled={hud.free !== 'ground'} onClick={() => { if (session?.place()) { navigator.vibrate?.(25); setFitting(true) } }} className={`${PRIMARY} flex-1`}>Đặt ở đây</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-display text-lg font-semibold">{hud.sheetSeen ? 'Thấy tờ giấy rồi, đi chậm sang hai bên' : `Hướng camera xuống tờ giấy trên ${where}`}</p>
                  <p className="mt-1 text-sm text-white/75">{hud.sheetSeen ? 'Giữ tờ giấy trong hình, bước hoặc đưa máy qua lại một đoạn khoảng hai gang tay.' : 'Đứng cách khoảng nửa mét đến một mét, chỗ đủ sáng.'}</p>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Tiến độ quét" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.scan * 100)}>
                    <div className="h-full rounded-full bg-accent-soft transition-[width]" style={{ width: `${hud.scan * 100}%` }} />
                  </div>
                  {!hud.sheetSeen && <button type="button" onClick={() => session?.aimFree(true)} className={cx('mt-4 min-h-[44px] w-full rounded-xl border border-white/30 px-3 text-sm font-semibold', FOCUS)}>{friends ? 'Không có tờ giấy? Chỉ hợp khi ở xa nhau' : 'Không có tờ giấy? Chơi luôn'}</button>}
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
                <button type="button" onClick={retry} className={PRIMARY}>{trouble.what === 'cut' ? 'Mở lại camera' : 'Thử lại'}</button>
              </div>
            </div>
          </div>
        )}

        {!ready && !trouble && (hud.free === 'aim' || hud.free === 'ground') && (
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className={cx('h-24 w-40 rounded-[50%] border-4 transition-colors', hud.free === 'ground' ? 'border-accent-soft bg-accent/25' : 'border-dashed border-white/70')} />
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
          </div>
        )}
        {children}
        {ready && fitting && session && <Fitting session={session} where={where} onDone={() => setFitting(false)} />}
        {ready && !photo && !fitting && <Shutter filming={filming} onShoot={shoot} onRoll={roll} />}
        {photo && <PhotoSheet photo={photo} name={name} hint={canFilm() ? 'Giữ nút 📷 để quay video.' : undefined} onClose={putAway} />}
      </div>
    </Portal>
  )
}

/** A tap takes a photo, holding it a moment starts a film, and another tap ends that. */
function Shutter({ filming, onShoot, onRoll }: { filming: boolean; onShoot: () => void; onRoll: () => void }) {
  const [left, setLeft] = useState(FILM_SECONDS)
  const hold = useRef<ReturnType<typeof setTimeout>>()
  const held = useRef(false)
  useEffect(() => () => clearTimeout(hold.current), [])
  useEffect(() => {
    if (!filming) return
    const since = Date.now()
    setLeft(FILM_SECONDS)
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil(FILM_SECONDS - (Date.now() - since) / 1000))), 250)
    return () => clearInterval(timer)
  }, [filming])
  return (
    <button
      type="button"
      aria-label={filming ? `Dừng quay, còn ${left} giây` : 'Chụp ảnh'}
      onPointerDown={() => {
        held.current = false
        clearTimeout(hold.current)
        if (!filming && canFilm()) hold.current = setTimeout(() => { held.current = true; navigator.vibrate?.(40); onRoll() }, 450)
      }}
      onPointerUp={() => clearTimeout(hold.current)}
      onPointerCancel={() => clearTimeout(hold.current)}
      onClick={() => {
        // The end of the press that started it.
        if (held.current) { held.current = false; return }
        navigator.vibrate?.(15)
        if (filming) onRoll()
        else onShoot()
      }}
      className={cx('absolute right-3 top-[max(13rem,30%)] z-[1] h-11 w-11 rounded-full border text-lg [@media(max-height:500px)]:top-[4.75rem]', FOCUS, filming ? 'border-black/40 bg-white font-mono text-sm font-bold text-black' : 'border-white/25 bg-black/50')}
      style={{ right: 'max(0.75rem, env(safe-area-inset-right))', touchAction: 'none' }}
    >
      {filming ? <><span aria-hidden className="mx-auto mb-0.5 block h-2 w-2 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />{left}</> : '📷'}
    </button>
  )
}

/** For a board put down without the sheet: its size is a guess, and the table may be a little higher or lower. */
function Fitting({ session, where, onDone }: { session: Session; where: 'sàn' | 'bàn'; onDone: () => void }) {
  const step = (label: string, sign: string, t: Tweak) => <HoldButton label={label} disabled={false} every={90} onAct={() => session.tweak(t)} className="h-12 w-12 bg-white/15 text-xl">{sign}</HoldButton>
  const rows: [string, ReactNode, ReactNode][] = [
    ['Cỡ', step('Nhỏ lại', '−', { size: 1 / 1.03 }), step('To ra', '+', { size: 1.03 })],
    ['Cao', step('Hạ xuống', '↓', { up: -0.004 }), step('Nâng lên', '↑', { up: 0.004 })],
    ['Xoay', step('Xoay trái', '↺', { turn: 0.04 }), step('Xoay phải', '↻', { turn: -0.04 })],
  ]
  return (
    <div className="absolute inset-0 z-20 flex items-end p-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
      <div role="dialog" aria-label="Chỉnh sân cho vừa" className="mx-auto w-full max-w-md rounded-2xl bg-black/80 p-4">
        <p className="text-center text-sm font-medium">Chỉnh cho vừa trên {where}</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {rows.map(([name, a, b]) => <div key={name} className="text-center"><p className="mb-1 text-xs text-white/75">{name}</p><div className="flex justify-center gap-1.5">{a}{b}</div></div>)}
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => { onDone(); session.rescan() }} className={SECONDARY}>Đặt chỗ khác</button>
          <button type="button" onClick={onDone} className={`${PRIMARY} flex-1`}>Chơi thôi</button>
        </div>
      </div>
    </div>
  )
}

/** In every menu. `onDone` closes it. */
export function PlaceButton({ camera: { session, hud, setFitting, filming, roll }, onDone }: { camera: Pick<Camera<unknown>, 'session' | 'hud' | 'setFitting' | 'filming' | 'roll'>; onDone: () => void }) {
  return (
    <>
      {hud.free === 'placed'
        ? <button type="button" className={SECONDARY} onClick={() => { setFitting(true); onDone() }}>Chỉnh chỗ đặt</button>
        : <button type="button" className={SECONDARY} onClick={() => { session?.rescan(); onDone() }}>Quét lại tờ giấy</button>}
      {canFilm() && <button type="button" className={SECONDARY} onClick={() => { roll(); onDone() }}>{filming ? 'Dừng quay' : `Quay video ${FILM_SECONDS} giây`}</button>}
    </>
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

/** In every menu: the room, or a night sky in its place. */
function BackdropSwitch() {
  const off = useSyncExternalStore(onBackdrop, backdrop, () => 'phong' as const) === 'dem'
  return (
    <button type="button" role="switch" aria-checked={off} onClick={() => setBackdrop(off ? 'phong' : 'dem')} className={cx('flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-border bg-background px-4 py-2.5 text-left', FOCUS)}>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">Tắt nền camera</span>
        <span className="mt-0.5 block text-xs text-fg/70">{off ? 'Bạn không thấy đồ vật quanh mình: ngồi hay đứng yên, muốn đi lại thì bật nền lên.' : 'Chỉ còn sân chơi giữa trời đêm, không thấy căn phòng nữa.'}</span>
      </span>
      <span aria-hidden className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors motion-reduce:transition-none', off ? 'bg-accent' : 'bg-fg/25')}>
        <span className={cx('absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform motion-reduce:transition-none', off && 'translate-x-5')} />
      </span>
    </button>
  )
}

const LOOK = {
  nhe: 'Không khử răng cưa, ít điểm ảnh nhất: mượt và mát máy.',
  dep: 'Có khử răng cưa. Hợp với hầu hết máy.',
  net: 'Khử răng cưa và nhiều điểm ảnh nhất. Máy nóng hay giật thì chọn Đẹp.',
}
/** In every menu too. */
function GraphicsChoice() {
  const value = useSyncExternalStore(onGraphics, graphics, () => 'dep' as const)
  return (
    <div>
      <Choices label="Đồ hoạ game" group="Đồ hoạ game" now={smooth() ? 'khử răng cưa: bật' : 'khử răng cưa: tắt'} value={value} options={GRAPHICS} onPick={setGraphics} />
      <p className="mt-1.5 text-sm text-fg/70">{LOOK[value]}</p>
    </div>
  )
}

/** A sheet from below (a card in the middle on wide screens). */
export function MenuSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex items-end bg-black/50 sm:items-center sm:justify-center" onClick={onClose}>
      <div role="dialog" aria-label="Tuỳ chọn" className="max-h-[85dvh] w-full space-y-5 overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 text-fg sm:max-w-md sm:rounded-3xl" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))', touchAction: 'pan-y' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Tuỳ chọn</h2>
          <button type="button" onClick={onClose} className={SECONDARY}>Đóng</button>
        </div>
        <BackdropSwitch />
        <GraphicsChoice />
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

function Choices<T extends string | number>({ label, group = `${label}, hình mỗi giây`, now, value, options, onPick }: { label: string; /** What is read out. */ group?: string; now: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <p className="text-sm text-fg/80">{label}</p>
        <p className="font-mono text-xs text-fg/70">{now}</p>
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label={group}>
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={cx('min-h-[44px] rounded-lg text-sm transition-colors', FOCUS, value === v ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg')}>{name}</button>
        ))}
      </div>
    </div>
  )
}
