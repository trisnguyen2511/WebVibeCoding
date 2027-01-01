'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Portal } from '@/components/portal'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { loadEngine, reason, startSession, type Frame, type Session, type Trouble } from '@/lib/games/ar/engine'
import { difference, NONE, undone, type Change, type Look, type Person, type Site } from '@/lib/games/ar/site'
import { BLOCKS, keyOf, MAX_BLOCKS, roofless, SIZES, type Size } from '@/lib/games/ar/world'
import { useWakeLock } from '@/lib/use-wake-lock'
import { Invite } from './invite'
import { FriendTags } from './people'
import { createScene, type SceneView } from './scene'
import { blockSkins } from './textures'
import { useSite } from './use-site'

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const TROUBLE: Record<Trouble, [string, string]> = {
  load: ['Chưa tải được bộ bám không gian', 'Kiểm tra mạng rồi thử lại. Lần đầu cần tải khoảng 6,5 MB.'],
  camera: ['Không mở được camera', 'Cho phép trang này dùng camera trong cài đặt trình duyệt. Nếu đang mở trong Zalo hay Facebook, hãy mở bằng Safari hoặc Chrome.'],
  motion: ['Cần quyền cảm biến chuyển động', 'Thiếu cảm biến này thì khối không đứng yên được. Tải lại trang, bấm Bắt đầu và chọn Cho phép. Máy tính không có cảm biến này, hãy dùng điện thoại.'],
  engine: ['Bộ bám không gian bị dừng', 'Thử lại. Nếu vẫn lỗi thì có thể máy này chưa được hỗ trợ: hãy dùng iPhone (Safari) hoặc Android (Chrome).'],
}

export const sizeLabel = (s: Size) => (s === 1 ? '1 m' : `${s * 100} cm`)
const centimetres = (m: number) => (m < 0.995 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1).replace('.', ',')} m`)

type Phase = 'loading' | 'scan' | 'build'
interface Hud { phase: Phase; scan: number; steady: boolean; sheetSeen: boolean; canPlace: boolean; canBreak: boolean }
const START: Hud = { phase: 'loading', scan: 0, steady: true, sheetSeen: false, canPlace: false, canBreak: false }

export function Stage({ site, me, onExit }: { site: Site; /** My id in the room. */ me: string | null; onExit: () => void }) {
  useSite(site)
  const { world, size, line } = site
  const feed = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const session = useRef<Session | null>(null)
  const scene = useRef<SceneView | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [trouble, setTrouble] = useState<{ what: Trouble; detail: string } | null>(null)
  const [hud, setHud] = useState<Hud>(START)
  const [brush, setBrush] = useState(3)
  const [note, setNote] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  /** What this phone did, latest last. Undo takes back my own work, not a friend's. */
  const past = useRef<Change[][]>([])
  const startedAt = useRef(0)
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

  // One camera session per attempt; blocks and size are pushed in separately below.
  useEffect(() => {
    const canvas = feed.current
    const top = overlay.current
    if (!canvas || !top) return
    let gone = false
    setTrouble(null)
    setHud(START)
    let shown = START
    let patience: ReturnType<typeof setTimeout>
    const view = createScene(top)
    scene.current = view
    const resize = new ResizeObserver(() => view.resize())
    resize.observe(top)
    const fail = (what: Trouble, detail: string) => {
      if (gone) return
      clearTimeout(patience)
      session.current?.stop()
      session.current = null
      setTrouble({ what, detail })
    }
    let moves = -1
    const onFrame = (f: Frame) => {
      clearTimeout(patience)
      if (site.moves !== moves) {
        moves = site.moves
        view.setFriends(site.friends())
      }
      view.render(f)
      const aimed = view.aimed()
      site.see(f.eye ? 'build' : 'scan', f.eye && lookFrom(f.eye, aimed?.place ?? null))
      const next: Hud = {
        phase: f.eye ? 'build' : 'scan',
        scan: Math.round(f.scan * 20) / 20,
        steady: f.steady,
        sheetSeen: f.sheetSeen,
        canPlace: !!aimed?.place,
        canBreak: !!aimed?.hit,
      }
      // Sixty frames a second, but the buttons only change now and then.
      if ((Object.keys(next) as (keyof Hud)[]).some((k) => next[k] !== shown[k])) {
        shown = next
        setHud(next)
      }
    }
    loadEngine().then(
      (xr) => {
        if (gone) return
        try {
          session.current = startSession(xr, {
            canvas,
            onFrame,
            onTrouble: fail,
            onReturn: (r) => setNote(`Thấy lại tờ giấy sau ${Math.round(r.awaySeconds)} giây: lệch ${centimetres(r.metres)}, đã chỉnh lại`),
          })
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
      clearTimeout(patience)
      session.current?.stop()
      session.current = null
      resize.disconnect()
      view.dispose()
      scene.current = null
      site.see('away', null)
    }
  }, [attempt, site])

  useEffect(() => { scene.current?.setWorld(world, size) }, [world, size, attempt])
  useEffect(() => { scene.current?.setBrush(brush) }, [brush, attempt])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 5000)
    return () => clearTimeout(timer)
  }, [note])

  const change = useCallback((changes: Change[]) => {
    const done = site.edit(changes)
    if (done.length) past.current = [...past.current.slice(-49), done]
    return done.length > 0
  }, [site])

  const act = useCallback((what: 'place' | 'break') => {
    const aimed = scene.current?.aimed()
    const cell = what === 'place' ? aimed?.place : aimed?.hit
    if (!cell) return
    const key = keyOf(cell)
    const from = site.world.get(key) ?? NONE
    if (from === NONE && site.world.size >= MAX_BLOCKS) return setNote(`Đã đủ ${MAX_BLOCKS} khối`)
    if (change([{ key, from, to: what === 'break' ? NONE : brush }])) navigator.vibrate?.(12)
  }, [brush, change, site])

  const undo = () => {
    // A step a friend has built over since is gone: go on to the one before.
    while (past.current.length) if (site.edit(undone(past.current.pop() ?? [])).length) break
  }

  // Who came and who left, told once.
  const known = useRef<Person[] | null>(null)
  const { people } = site
  useEffect(() => {
    const before = known.current
    known.current = people
    if (!before?.length || !people.length) return
    const came = people.filter((p) => !before.some((b) => b.id === p.id))
    const left = before.filter((b) => !people.some((p) => p.id === b.id))
    if (came.length) setNote(`${came.map((p) => p.name).join(', ')} đã vào phòng`)
    else if (left.length) setNote(`${left.map((p) => p.name).join(', ')} đã rời phòng`)
  }, [people])
  const friends = people.filter((p) => p.id !== me)

  const building = hud.phase === 'build' && !trouble
  return (
    <Portal>
      <div className="fixed inset-0 z-50 select-none overflow-hidden bg-black text-white" style={{ touchAction: 'none', WebkitTouchCallout: 'none' }} data-phase={trouble ? 'trouble' : hud.phase}>
        <canvas ref={feed} className="absolute inset-0 h-full w-full" />
        <canvas ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full" />

        {building && (
          <span aria-hidden className={cx('absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2', hud.canPlace || hud.canBreak ? 'border-white' : 'border-white/40')}>
            <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
          </span>
        )}

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <RoundButton label="Thoát" onClick={onExit}>✕</RoundButton>
          <div className="min-w-0 flex-1 text-center" role="status">
            {line === 'over' ? (
              <Pill alert>Chủ phòng đã đóng phòng. Nhà chung nằm trên máy chủ phòng</Pill>
            ) : line !== 'live' ? (
              <Pill alert>{line === 'full' ? 'Phòng đã đủ người' : 'Mất kết nối với phòng, đang nối lại. Bạn vẫn xây tiếp được'}</Pill>
            ) : building && !hud.steady ? (
              <Pill alert>Đang mất dấu căn phòng. Lia chậm về chỗ có nhiều đồ vật</Pill>
            ) : note ? (
              <Pill>{note}</Pill>
            ) : building && hud.sheetSeen ? (
              <Pill>Đang thấy tờ giấy</Pill>
            ) : null}
          </div>
          {building ? <RoundButton label="Tuỳ chọn" onClick={() => setMenu(true)}>⋯</RoundButton> : <span className="w-12" />}
        </div>
        <div className="absolute inset-x-0 top-0 pt-20" style={{ marginTop: 'env(safe-area-inset-top)', pointerEvents: 'none' }}><FriendTags friends={friends} /></div>

        {!building && !trouble && (
          <div className="absolute inset-x-0 bottom-0 p-4" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
            <div className="mx-auto max-w-md rounded-2xl bg-black/75 p-5">
              {hud.phase === 'loading' ? (
                <>
                  <p className="font-display text-lg font-semibold">Đang mở camera…</p>
                  <p className="mt-1 text-sm text-white/75">Lần đầu cần tải khoảng 6,5 MB. Nếu máy hỏi, chọn Cho phép.</p>
                </>
              ) : (
                <>
                  <p className="font-display text-lg font-semibold">{hud.sheetSeen ? 'Thấy tờ giấy rồi, đi chậm sang hai bên' : 'Hướng camera xuống tờ giấy trên sàn'}</p>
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
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className={PRIMARY}>Thử lại</button>
              </div>
            </div>
          </div>
        )}

        {building && (
          <div className="absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black/70 to-transparent pt-8" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
            <div className="flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" style={{ touchAction: 'pan-x' }} role="group" aria-label="Loại khối">
              {BLOCKS.map((b, i) => <BlockButton key={b.id} type={i} name={b.name} on={brush === i} onPick={() => setBrush(i)} />)}
            </div>
            <div className="flex items-center justify-center gap-5 px-4">
              <HoldButton label="Phá khối" disabled={!hud.canBreak} onAct={() => act('break')} className="h-16 w-16 bg-black/60 text-sm">Phá</HoldButton>
              <HoldButton label="Đặt khối" disabled={!hud.canPlace} onAct={() => act('place')} className="h-20 w-20 bg-accent text-lg">Đặt</HoldButton>
              <button type="button" onClick={undo} disabled={!past.current.length} className={cx('h-16 w-16 rounded-full border border-white/25 bg-black/60 text-sm font-semibold disabled:opacity-40', FOCUS)}>Hoàn tác</button>
            </div>
          </div>
        )}

        {menu && session.current && (
          <Menu
            session={session.current}
            startedAt={startedAt.current}
            site={site}
            onHouse={() => { change(difference(world, roofless())); setMenu(false) }}
            onClear={() => { change(difference(world, new Map())); setMenu(false) }}
            onRescan={() => { session.current?.rescan(); setMenu(false) }}
            onClose={() => setMenu(false)}
          />
        )}
      </div>
    </Portal>
  )
}

/** Where the phone is and which way it points (three.js cameras look along their own -Z). */
const lookFrom = ({ p, R }: NonNullable<Frame['eye']>, place: readonly [number, number, number] | null): Look => ({ p, d: [-R[2], -R[5], -R[8]], cell: place && keyOf([...place]) })

const Pill = ({ alert, children }: { alert?: boolean; children: React.ReactNode }) => (
  <span className={cx('inline-block rounded-2xl px-4 py-2.5 text-sm font-medium', alert ? 'bg-white text-black' : 'bg-black/65 text-white')}>{children}</span>
)

const RoundButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" aria-label={label} onClick={onClick} className={cx('h-12 w-12 shrink-0 rounded-full border border-white/25 bg-black/60 text-lg font-semibold', FOCUS)}>{children}</button>
)

/** Acts on touch and keeps acting while held, so a wall or a roof goes up by sweeping the phone along it. */
function HoldButton({ label, disabled, onAct, className, children }: { label: string; disabled: boolean; onAct: () => void; className: string; children: React.ReactNode }) {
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
        timer.current = setInterval(() => latest.current(), 320)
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

function BlockButton({ type, name, on, onPick }: { type: number; name: string; on: boolean; onPick: () => void }) {
  const [url] = useState(() => blockSkins()[type].side.toDataURL())
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={cx('w-16 shrink-0 rounded-xl border-2 bg-black/60 p-1.5 text-center', FOCUS, on ? 'border-white' : 'border-transparent')}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="mx-auto h-9 w-9 rounded-md" style={{ imageRendering: 'pixelated' }} draggable={false} />
      <span className="mt-1 block truncate text-xs">{name}</span>
    </button>
  )
}

function Menu({ session, startedAt, site, onHouse, onClear, onRescan, onClose }: {
  session: Session
  startedAt: number
  site: Site
  onHouse: () => void
  onClear: () => void
  onRescan: () => void
  onClose: () => void
}) {
  const { copied, copy } = useCopyToClipboard()
  const { size, boss, code, people } = site
  const count = site.world.size
  const [stats, setStats] = useState(() => session.stats())
  const [sure, setSure] = useState<'house' | 'clear' | null>(null)
  const [refused, setRefused] = useState(false)
  useEffect(() => {
    const timer = setInterval(() => setStats(session.stats()), 500)
    return () => clearInterval(timer)
  }, [session])
  const minutes = ((Date.now() - startedAt) / 60000).toFixed(1)
  const report = () => [
    'AR Xây Nhà, kết quả thử',
    `Máy: ${navigator.userAgent}`,
    `Chơi ${minutes} phút, ${count} khối ${sizeLabel(size)}${people.length > 1 ? `, ${people.length} người` : ''}`,
    `${Math.round(stats.fps)} hình/giây (chậm nhất ${stats.worst.toFixed(0)} ms), định vị ${Math.round(stats.poses)} lần/giây, camera ${stats.camera} hình/giây, đọc giấy ${stats.readMs.toFixed(0)} ms, video ${stats.video}, tiêu cự ${stats.focal.toFixed(3)}, giấy nghiêng ${stats.tilt.toFixed(1)}°`,
    `Mất bám tổng cộng ${stats.lostSeconds.toFixed(0)} giây, định vị nhảy ${stats.leaps} lần`,
    ...(stats.returns.length ? stats.returns.map((r, i) => `Lần ${i + 1}: rời giấy ${r.awaySeconds.toFixed(0)} giây, lệch ${(r.metres * 100).toFixed(1)} cm, xoay ${r.degrees.toFixed(1)}°`) : ['Chưa nhìn lại tờ giấy lần nào']),
  ].join('\n')

  return (
    <div className="absolute inset-0 flex items-end bg-black/50 sm:items-center sm:justify-center" onClick={onClose}>
      <div role="dialog" aria-label="Tuỳ chọn" className="max-h-[85dvh] w-full space-y-5 overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 text-fg sm:max-w-md sm:rounded-3xl" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))', touchAction: 'pan-y' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Tuỳ chọn</h2>
          <button type="button" onClick={onClose} className={SECONDARY}>Đóng</button>
        </div>
        {code && <Invite code={code} />}
        {boss ? (
          <div>
            <p className="mb-1.5 text-sm text-fg/80">Cạnh một khối</p>
            <SizePicker value={size} onChange={(s) => site.setSize(s)} />
          </div>
        ) : (
          <p className="text-sm text-fg/70">Cỡ khối, nhà mẫu và xoá hết do chủ phòng chọn.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {boss && <button type="button" className={SECONDARY} onClick={() => (count && sure !== 'house' ? setSure('house') : onHouse())}>{sure === 'house' ? 'Thay công trình cũ?' : 'Nhà mẫu chưa nóc'}</button>}
          {boss && <button type="button" className={SECONDARY} disabled={!count} onClick={() => (sure !== 'clear' ? setSure('clear') : onClear())}>{sure === 'clear' ? `Xoá ${count} khối?` : 'Xoá hết'}</button>}
          <button type="button" className={cx(SECONDARY, 'col-span-2')} onClick={onRescan}>Quét lại tờ giấy (giữ công trình)</button>
        </div>
        {stats.canFast && (
          <div>
            <button type="button" aria-pressed={stats.camera >= 50} className={cx(SECONDARY, 'w-full')} onClick={() => void session.setFast(stats.camera < 50).then((ok) => { setRefused(!ok); setStats(session.stats()) })}>
              Camera 60 hình/giây: {stats.camera >= 50 ? 'đang bật' : 'đang tắt'}
            </button>
            <p className="mt-1.5 text-sm text-fg/70">{refused ? 'Camera máy này không chịu đổi.' : 'Thử nghiệm: mượt hơn nếu máy khoẻ, nhưng tốn pin và mau nóng. Nếu khối lệch đi thì quét lại tờ giấy.'}</p>
          </div>
        )}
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
          <p className="mt-3 font-mono text-xs text-fg/70">{Math.round(stats.fps)} hình/giây · camera {stats.camera} · mất bám {stats.lostSeconds.toFixed(0)} giây · {count} khối</p>
        </div>
      </div>
    </div>
  )
}

export function SizePicker({ value, onChange }: { value: Size; onChange: (s: Size) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label="Cạnh một khối">
      {SIZES.map((s) => (
        <button key={s} type="button" aria-pressed={value === s} onClick={() => onChange(s)} className={cx('min-h-[44px] rounded-lg font-mono text-sm transition-colors', FOCUS, value === s ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg')}>{sizeLabel(s)}</button>
      ))}
    </div>
  )
}
