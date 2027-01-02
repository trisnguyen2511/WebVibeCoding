'use client'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { PRIMARY, SECONDARY } from '@/components/tool-ui'
import { mark } from '@/lib/games/ar/daily'
import { MOST, starsFor } from '@/lib/games/ar/golf'
import { solveSoftly } from '@/lib/games/ar/golf-solve'
import { saveBest, signed, verdict, type Round, type Size } from '@/lib/games/ar/golf-round'
import { play, setSound, soundOn } from '@/lib/games/ar/war-sound'
import type { Club } from '@/lib/games/ar/golf-room'
import { CameraScreen, cx, MenuSheet, Pill, PlaceButton, returnNote, SessionPanel, useCamera } from './camera'
import { createGolfScene, type GolfView } from './golf-scene'
import { useSite } from './use-site'

/** Pixels of pulling for full strength, and how little does not count as a stroke. */
const FULL = 170
const LEAST = 16

export function GolfStage({ round, size, club, onExit, onAgain }: { round: Round; size: Size; /** Friends with phones of their own. */ club?: Club; onExit: () => void; /** The whole course once more. */ onAgain: () => void }) {
  useSite(round)
  useSite(club ?? null)
  const [menu, setMenu] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [sound, setLoud] = useState(soundOn)
  const [record, setRecord] = useState(false)
  const pull = useRef<{ x: number; up: number; power: number } | null>(null)
  const last = useRef(0)
  const still = useRef(false)
  const camera = useCamera<GolfView>({
    name: 'Gôn Quanh Phòng',
    where: size === 'ban' ? 'bàn' : 'sàn',
    create: createGolfScene,
    onFrame: (view, f) => {
      const now = performance.now()
      const dt = (now - last.current) / 1000
      last.current = now
      if (f.eye && !still.current) round.advance(dt)
      for (const h of round.hear()) {
        view.happened(h)
        if (h === 'wall') play('tick')
        else if (h === 'peg') { play('buy'); navigator.vibrate?.(15) }
        else if (h === 'tunnel') play('flag')
        else if (h === 'water') { play('fall'); navigator.vibrate?.([40, 40, 40]); setNote('Rơi xuống nước, thêm một gậy') }
        else if (h === 'cup') { play('win'); navigator.vibrate?.([30, 50, 90]) }
      }
      club?.see(f.eye ? 'build' : 'scan')
      view.show(round, size)
      view.aim(pull.current)
      view.render(f)
    },
    onReturn: (r) => { if (r.metres > 0.03) setNote(returnNote(r)) },
    onEnd: () => { pull.current = null; club?.see('away') },
  })
  const { ready, session, startedAt, covered, view } = camera
  still.current = menu || covered

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 3000)
    return () => clearTimeout(timer)
  }, [note])

  const { stage, hole, player, strokes, together, holes, at, waiting } = round
  const many = round.players.length > 1
  const gone = club?.line === 'over' || club?.line === 'full'
  const before = useRef(stage)
  useEffect(() => {
    if (stage === 'done' && before.current !== 'done') {
      const better = round.made && !together && saveBest(hole.id, strokes)
      setRecord(better && strokes < MOST)
      if (!round.made) play('lose')
      else mark('xong-lo')
      if (round.made && strokes <= hole.par) mark('lo-dep')
    }
    before.current = stage
  }, [stage, round, hole, strokes, together])

  const [thinking, setThinking] = useState(false)
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  const show = async () => {
    setThinking(true)
    const was = [round.stage, round.strokes].join()
    const way = await solveSoftly(hole, 6, () => !here.current || round.hole !== hole)
    if (!here.current) return
    setThinking(false)
    setMenu(false)
    // Whoever has gone on playing meanwhile no longer wants to be shown.
    if (way && round.hole === hole && [round.stage, round.strokes].join() === was) round.demo(way)
  }
  const shoot = () => {
    const p = pull.current
    pull.current = null
    if (!p || !p.power || !view.current) return
    round.hit(view.current.aim(p), p.power)
    play(p.power > 0.6 ? 'shoot' : 'clash')
    navigator.vibrate?.(Math.round(10 + p.power * 30))
  }
  const teach = !together && !waiting && <button type="button" disabled={thinking} className={SECONDARY} onClick={() => void show()}>{thinking ? 'Máy đang tính…' : 'Xem máy đánh mẫu'}</button>
  const stars = round.made ? starsFor(strokes, hole.par) : 0
  const pulling = ready && !gone && stage === 'aim' && !menu && !covered
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      onMenu={() => setMenu(true)}
      friends={!!club}
      status={ready && stage !== 'end' ? (
        <div className="mx-auto flex w-fit items-center gap-3 rounded-2xl bg-black/65 px-4 py-1.5 text-center" role="group" aria-label={`Lỗ ${at + 1}, chuẩn ${hole.par}, đã đánh ${strokes} gậy`}>
          {together && <span className="max-w-[5.5rem] truncate text-sm font-semibold" style={{ color: player.color }}>{player.name}</span>}
          <Fact name="Lỗ" value={`${at + 1}/${holes.length}`} />
          <Fact name="Chuẩn" value={hole.par} />
          <Fact name="Gậy" value={strokes} />
        </div>
      ) : null}
    >
      {ready && (
        <div className="pointer-events-none absolute inset-x-0 top-[max(6rem,13%)] z-[1] flex flex-col items-center gap-2 px-5 text-center [@media(max-height:500px)]:top-[4.5rem]" role="status">
          {club?.line === 'lost' ? <Pill alert>Mất kết nối với phòng, đang nối lại…</Pill>
            : note ? <Pill>{note}</Pill>
            : stage === 'demo' ? <Pill>Máy đánh mẫu, không tính gậy</Pill>
            : stage === 'aim' && strokes === 0 ? <Pill><b>{hole.name}.</b> {hole.text}</Pill>
            : stage === 'aim' && strokes >= MOST - 2 && <Pill alert>Còn {MOST - strokes} gậy</Pill>}
        </div>
      )}
      {pulling && <Pull key={`${at}-${round.turn}-${strokes}`} onPull={(p) => { pull.current = p }} onShoot={shoot} />}

      {ready && stage === 'demo' && !menu && !covered && <div className="absolute inset-x-0 bottom-0 z-[2] p-5 text-center" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}><button type="button" onClick={() => round.stopDemo()} className={SECONDARY}>Để tôi đánh</button></div>}
      {ready && stage === 'pass' && !menu && !covered && (
        <Card>
          <p className="text-sm text-white/80">Lỗ {at + 1}: {hole.name}, chuẩn {hole.par}</p>
          <p className="mt-1 font-display text-2xl font-bold">Tới lượt <span style={{ color: player.color }}>{player.name}</span></p>
          <button type="button" onClick={() => round.ready()} className={`${PRIMARY} mt-4 w-full`}>Tôi cầm máy rồi</button>
        </Card>
      )}
      {gone && (
        <Card alert>
          <p className="font-display text-xl font-bold">Chủ phòng đã đóng phòng</p>
          <button type="button" onClick={onExit} className={`${PRIMARY} mt-4 w-full`}>Thoát</button>
        </Card>
      )}
      {ready && !gone && stage === 'done' && !menu && !covered && (
        <Card alert>
          <p className="font-display text-2xl font-bold">{verdict(strokes, hole.par, round.made)}</p>
          {!together && <p className="mt-1 text-2xl" aria-label={`${stars} trên 3 sao`}>{[1, 2, 3].map((n) => <span key={n} aria-hidden className={stars >= n ? '' : 'opacity-30 grayscale'}>⭐</span>)}</p>}
          <p className="mt-1 text-sm text-white/80">{strokes} gậy, chuẩn {hole.par}{record ? '. Kỷ lục mới của bạn!' : ''}</p>
          {waiting && waiting.length > 0 && <p className="mt-2 text-sm font-medium" role="status">Đang chờ {waiting.join(', ')} đánh xong</p>}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {!round.made && teach}
            {!together && !waiting && <button type="button" onClick={() => round.again()} className={SECONDARY}>Đánh lại</button>}
            <button type="button" disabled={!!waiting?.length} onClick={() => round.next()} className={PRIMARY}>{together && round.turn < round.players.length - 1 ? 'Đưa máy cho người kế' : round.last ? 'Xem kết quả' : 'Lỗ tiếp'}</button>
          </div>
        </Card>
      )}
      {ready && !gone && stage === 'end' && !menu && !covered && (
        <Card alert>
          <p className="font-display text-2xl font-bold">{many ? (round.total(round.table[0]) === round.total(round.table[1]) ? 'Hoà nhau!' : `${round.table[0].name} thắng!`) : 'Xong cả sân!'}</p>
          <Scores round={round} />
          <div className="mt-4 flex justify-center gap-2">
            <button type="button" onClick={onExit} className={SECONDARY}>Thoát</button>
            <button type="button" onClick={onAgain} className={PRIMARY}>Chơi lại sân này</button>
          </div>
        </Card>
      )}

      {menu && (
        <MenuSheet onClose={() => setMenu(false)}>
          <Scores round={round} />
          <div className="flex flex-wrap gap-2">
            {(stage === 'aim' || stage === 'roll') && !together && !waiting && <button type="button" className={SECONDARY} onClick={() => { round.again(); setMenu(false) }}>Đánh lại lỗ này</button>}
            {(stage === 'aim' || stage === 'roll') && teach}
            <button type="button" className={SECONDARY} aria-pressed={sound} onClick={() => { setSound(!sound); setLoud(!sound) }}>Âm thanh: {sound ? 'bật' : 'tắt'}</button>
            <PlaceButton camera={camera} onDone={() => setMenu(false)} />
          </div>
          {session && <SessionPanel session={session} startedAt={startedAt} game="Gôn Quanh Phòng" played={`lỗ ${at + 1}`} />}
        </MenuSheet>
      )}
    </CameraScreen>
  )
}

const Fact = ({ name, value }: { name: string; value: string | number }) => (
  <span className="leading-tight"><span className="block text-[11px] text-white/75">{name}</span><span className="font-mono text-base font-bold">{value}</span></span>
)
const Card = ({ alert, children }: { alert?: boolean; children: ReactNode }) => (
  <div className="absolute inset-x-0 bottom-0 z-[2] p-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
    <div className="mx-auto max-w-md rounded-2xl bg-black/80 p-5 text-center" data-testid="card" role={alert ? 'alert' : undefined}>{children}</div>
  </div>
)

function Scores({ round }: { round: Round }) {
  const { holes, players, at } = round
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-center font-mono text-sm" aria-label="Bảng điểm">
        <thead><tr className="opacity-75"><th className="px-1 text-left font-sans font-medium">Lỗ</th>{holes.map((h, i) => <th key={h.id} className={cx('px-1 font-medium', i === at && 'underline underline-offset-4')}>{i + 1}</th>)}<th className="px-1 font-sans font-medium">Tổng</th></tr></thead>
        <tbody>
          <tr className="opacity-75"><th className="px-1 text-left font-sans font-medium">Chuẩn</th>{holes.map((h) => <td key={h.id} className="px-1">{h.par}</td>)}<td className="px-1">{holes.reduce((n, h) => n + h.par, 0)}</td></tr>
          {players.map((p) => (
            <tr key={p.color}><th className="max-w-[6rem] truncate px-1 text-left font-sans font-semibold"><span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />{p.name}</th>{holes.map((h, i) => <td key={h.id} className="px-1">{p.scores[i] ?? '·'}</td>)}<td className="whitespace-nowrap px-1 font-bold">{round.total(p)} ({signed(round.against(p))})</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Pull back anywhere on the screen, like a slingshot; back to where it started means never mind. */
function Pull({ onPull, onShoot }: { onPull: (p: { x: number; up: number; power: number } | null) => void; onShoot: () => void }) {
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  const [at, setAt] = useState<{ x: number; y: number; dx: number; dy: number; power: number } | null>(null)
  const clear = useRef(onPull)
  clear.current = onPull
  useEffect(() => () => clear.current(null), [])
  const move = (e: PointerEvent) => {
    const o = from.current
    if (!o || o.id !== e.pointerId) return
    const [dx, dy] = [e.clientX - o.x, e.clientY - o.y]
    const n = Math.hypot(dx, dy)
    const power = n < LEAST ? 0 : Math.min(1, (n - LEAST) / (FULL - LEAST))
    const box = e.currentTarget.getBoundingClientRect()
    setAt({ x: o.x - box.left, y: o.y - box.top, dx, dy, power })
    onPull({ x: -dx / (n || 1), up: dy / (n || 1), power })
  }
  const end = (e: PointerEvent, go: boolean) => {
    if (from.current?.id !== e.pointerId) return
    from.current = null
    setAt(null)
    if (go) onShoot()
    else onPull(null)
  }
  return (
    <div
      data-testid="pull"
      className="absolute inset-x-0 bottom-0 top-24"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (from.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      }}
      onPointerMove={move}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
      onLostPointerCapture={(e) => end(e, false)}
    >
      {at && (
        <>
          <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
            <line x1={at.x} y1={at.y} x2={at.x + at.dx} y2={at.y + at.dy} stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="3" strokeDasharray="6 7" strokeLinecap="round" />
            <circle cx={at.x} cy={at.y} r="14" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="3" />
            <circle cx={at.x + at.dx} cy={at.y + at.dy} r="24" fill="#FFFFFF" fillOpacity="0.25" stroke="#FFFFFF" strokeWidth="3" />
          </svg>
          <p className="absolute -translate-x-1/2 rounded-full bg-black/75 px-3 py-1 font-mono text-base font-bold" style={{ left: Math.max(48, Math.min(at.x, window.innerWidth - 48)), top: at.y - 62 }}>{at.power ? `${Math.round(at.power * 100)}%` : 'Huỷ'}</p>
        </>
      )}
      {!at && <p className="pointer-events-none absolute inset-x-0 bottom-0 pb-8 text-center text-sm font-medium" style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>Đặt ngón bất kỳ đâu, kéo ra sau rồi thả để đánh</p>}
    </div>
  )
}
