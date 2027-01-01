'use client'
import { useEffect, useRef, useState } from 'react'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import type { Session } from '@/lib/games/ar/engine'
import { FIGHTERS, INCOME, MAX_ARMY, MAX_MINERS, MAX_QUEUE, minerCost, PER_MINER, SPECS, type Buy, type Order, type Side } from '@/lib/games/ar/war'
import { SKILLS } from '@/lib/games/ar/war-bot'
import { colorOf, type Snap, type War } from '@/lib/games/ar/war-room'
import { play, setSound, soundOn } from '@/lib/games/ar/war-sound'
import { CameraScreen, Crosshair, cx, HoldButton, MenuSheet, Pill, returnNote, SessionPanel, useCamera } from './camera'
import { Invite } from './invite'
import { useSite } from './use-site'
import { createWarScene, type WarView } from './war-scene'

const ICON: Record<Buy, string> = { mo: '⛏️', kiem: '🗡️', cung: '🏹', lon: '👹' }
const nameOf = (b: Buy) => (b === 'mo' ? 'Thợ mỏ' : SPECS[b].name)
const ORDER: [Order, string][] = [['thu', 'Thủ'], ['giu', 'Giữ'], ['cong', 'Tấn công']]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function WarStage({ war, onExit }: { war: War; onExit: () => void }) {
  useSite(war)
  const { snap, side, line } = war
  const [note, setNote] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  const shown = useRef(-1)
  const camera = useCamera<WarView>({
    create: (canvas) => {
      shown.current = -1
      return createWarScene(canvas, side, play)
    },
    onFrame: (view, f) => {
      if (war.snap.n !== shown.current) {
        shown.current = war.snap.n
        view.show(war.snap)
      }
      view.render(f)
      war.see(f.eye ? 'build' : 'scan')
    },
    onReturn: (r) => { if (r.metres > 0.03) setNote(returnNote(r)) },
    onEnd: () => war.see('away'),
  })
  const { ready, view, session } = camera

  useEffect(() => {
    war.pause(menu)
    return () => war.pause(false)
  }, [menu, war])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 2500)
    return () => clearTimeout(timer)
  }, [note])

  const { stage, count, winner } = snap
  useEffect(() => { if (stage === 'count') play('tick') }, [stage, count])
  const before = useRef(stage)
  useEffect(() => {
    if (before.current !== 'play' && stage === 'play') play('start')
    if (before.current === 'play' && stage === 'over') {
      play(winner === side ? 'win' : 'lose')
      navigator.vibrate?.(winner === side ? [40, 60, 40, 60, 120] : 200)
    }
    before.current = stage
  }, [side, stage, winner])

  const mine = snap.camps[side]
  const army = snap.units.reduce((n, u) => n + (u.side === side ? 1 : 0), 0)
  const price = (b: Buy) => (b === 'mo' ? minerCost(mine.miners + mine.queue.filter((q) => q === 'mo').length) : SPECS[b].cost)
  const why = (b: Buy): string | null => {
    if (b === 'mo' ? mine.miners + mine.queue.filter((q) => q === 'mo').length >= MAX_MINERS : army + mine.queue.filter((q) => q !== 'mo').length >= MAX_ARMY) return b === 'mo' ? `Đủ ${MAX_MINERS} thợ mỏ rồi` : `Đủ ${MAX_ARMY} lính rồi`
    if (mine.queue.length >= MAX_QUEUE) return 'Đang chờ ra lính, từ từ nhé'
    return mine.gold < price(b) ? `Thiếu ${price(b) - mine.gold} vàng` : null
  }
  const buy = (b: Buy) => {
    const no = why(b)
    play(no ? 'no' : 'buy')
    if (no) return setNote(no)
    navigator.vibrate?.(10)
    war.do({ c: 'buy', what: b })
  }
  const fire = () => {
    const mark = view.current?.mark()
    const { reload } = war.snap.camps[side]
    if (reload > 0.05 || war.snap.stage !== 'play') return
    if (!mark) return setNote('Hướng vòng tròn vào bàn để ngắm')
    if (!mark.ok) return setNote('Xa quá tầm nỏ')
    navigator.vibrate?.(18)
    war.do({ c: 'fire', x: mark.x, z: mark.z, ...(mark.id === undefined ? {} : { id: mark.id }) })
  }

  const playing = ready && stage === 'play'
  return (
    <CameraScreen
      camera={camera}
      where="bàn"
      onExit={onExit}
      onMenu={() => setMenu(true)}
      urgent={line === 'over' ? 'Chủ phòng đã đóng phòng' : line === 'full' ? 'Phòng đã đủ hai người' : line !== 'live' && 'Mất kết nối, đang nối lại. Trận đang chờ bạn'}
      status={ready ? <Score war={war} /> : null}
    >
      {note && ready && <div className="pointer-events-none absolute inset-x-0 top-[32%] flex justify-center px-6" role="status"><Pill>{note}</Pill></div>}
      {playing && <Crosshair on />}

      {ready && (stage === 'play' || stage === 'count') && (
        <div className="absolute inset-x-0 bottom-0 space-y-2.5 bg-gradient-to-t from-black/75 to-transparent px-3 pt-10" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-mono text-sm">
                <span className="text-lg font-bold" data-testid="gold">🪙 {mine.gold}</span>
                <span className="ml-1.5 text-white/75">+{INCOME + PER_MINER * mine.miners}/giây · quân {army}/{MAX_ARMY}</span>
              </p>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/20 bg-black/60 p-1" role="group" aria-label="Lệnh cho cả đội">
                {ORDER.map(([id, text]) => (
                  <button key={id} type="button" aria-pressed={mine.order === id} onClick={() => { play('tick'); war.do({ c: 'order', to: id }) }} className={cx('min-h-[44px] rounded-lg text-sm font-semibold', FOCUS, mine.order === id ? 'bg-white text-black' : 'text-white/85')}>{text}</button>
                ))}
              </div>
            </div>
            <FireButton reload={mine.reload} onFire={fire} />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(['mo', ...FIGHTERS] as const).map((b) => {
              const waiting = mine.queue.filter((q) => q === b).length
              const now = mine.queue[0] === b
              return (
                <button key={b} type="button" aria-label={`Mua ${nameOf(b)}, ${price(b)} vàng`} onClick={() => buy(b)} className={cx('relative min-h-[72px] overflow-hidden rounded-xl border border-white/20 bg-black/60 px-1 py-1.5 text-center', FOCUS, why(b) && 'text-white/55')}>
                  {now && <span aria-hidden className="absolute inset-x-0 bottom-0 bg-white/20" style={{ height: `${mine.done * 100}%` }} />}
                  <span aria-hidden className={cx('relative block text-xl leading-6', why(b) && 'opacity-50')}>{ICON[b]}</span>
                  <span className="relative block truncate text-xs">{nameOf(b)}</span>
                  <span className="relative block font-mono text-xs font-bold">{price(b)}</span>
                  {waiting > 0 && <span className="absolute right-1 top-1 rounded-full bg-accent px-1.5 font-mono text-xs font-bold">{waiting}</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {ready && !menu && <Notice war={war} snap={snap} side={side} onExit={onExit} />}

      {menu && session && <Menu war={war} session={session} startedAt={camera.startedAt} onRescan={() => { session.rescan(); setMenu(false) }} onClose={() => setMenu(false)} />}
    </CameraScreen>
  )
}

/** Both castles and the clock. */
function Score({ war }: { war: War }) {
  const { snap, names, side } = war
  const one = (s: Side) => (
    <div className="min-w-0 flex-1">
      <p className={cx('truncate text-xs', s === 1 && 'text-right', s === side ? 'font-bold' : 'text-white/85')}>{names[s]}</p>
      <div className={cx('mt-1 flex h-2.5 overflow-hidden rounded-full bg-white/20', s === 0 && 'justify-start', s === 1 && 'justify-end')} role="meter" aria-label={`Thành ${names[s]}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(snap.camps[s].hp * 100)}>
        <div className="h-full rounded-full transition-[width]" style={{ width: `${snap.camps[s].hp * 100}%`, backgroundColor: colorOf(s) }} />
      </div>
    </div>
  )
  return (
    <div className="flex min-h-[48px] items-center gap-2.5 rounded-2xl bg-black/65 px-3 py-1.5 text-left">
      {one(0)}
      <span className="font-mono text-sm font-bold tabular-nums">{clock(snap.time)}</span>
      {one(1)}
    </div>
  )
}

function FireButton({ reload, onFire }: { reload: number; onFire: () => void }) {
  const ready = reload <= 0.05
  return (
    <HoldButton label="Bắn nỏ" disabled={!ready} every={150} onAct={onFire} className="h-[84px] w-[84px] bg-accent text-lg">{ready ? 'Bắn' : <span className="font-mono text-base">{reload.toFixed(1)}</span>}</HoldButton>
  )
}

/** Whatever keeps the battle from going on, and how it ended. */
function Notice({ war, snap, side, onExit }: { war: War; snap: Snap; side: Side; onExit: () => void }) {
  const { stage, held, count, winner, time } = snap
  const { people, code, line } = war
  const other = people.find((p) => p.color !== people[side]?.color)
  if (line !== 'live') return null
  if (stage === 'over') {
    const won = winner === side
    return (
      <Card>
        <p className="font-display text-3xl font-bold" data-testid="result">{winner === 'draw' ? 'Hoà!' : won ? 'Thắng rồi!' : 'Thua rồi'}</p>
        <p className="mt-2 text-sm text-white/80">{winner === 'draw' ? 'Hai thành sập cùng lúc' : won ? 'Thành địch đã sập' : 'Thành của bạn đã sập'} sau <span className="font-mono">{clock(time)}</span></p>
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" onClick={onExit} className={SECONDARY}>Nghỉ</button>
          <button type="button" onClick={() => war.again()} className={PRIMARY}>Đánh trận nữa</button>
        </div>
      </Card>
    )
  }
  if (code && held) {
    if (!other) return <Card><p className="font-display text-lg font-semibold">Chờ đối thủ vào phòng</p><p className="mt-2 font-mono text-3xl font-bold tracking-widest">{code}</p><p className="mt-2 text-sm text-white/80">Gửi mã này, hoặc mở ⋯ để lấy QR và link.</p></Card>
    return <Card><p className="font-display text-lg font-semibold">{other.phase === 'scan' ? `${other.name} đang quét tờ giấy` : other.phase === 'away' ? `${other.name} chưa vào trận` : `Đang chờ ${other.name}`}</p><p className="mt-1 text-sm text-white/80">Trận {stage === 'play' ? 'tạm dừng' : 'bắt đầu'} {stage === 'play' ? 'cho tới khi đủ hai người.' : 'khi cả hai đã sẵn sàng.'}</p></Card>
  }
  if (stage === 'count') return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" role="status">
      <p className="font-display text-8xl font-bold" style={{ textShadow: '0 2px 16px rgba(0,0,0,0.7)' }}>{count}</p>
      <p className="mt-2 rounded-full bg-black/65 px-4 py-2 text-sm">Bạn ở thành <b style={{ color: colorOf(side) }}>{side ? 'xanh' : 'cam'}</b></p>
    </div>
  )
  return null
}

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
    <div className="pointer-events-auto w-full max-w-sm rounded-3xl bg-black/80 p-6 text-center" role="status">{children}</div>
  </div>
)

function Menu({ war, session, startedAt, onRescan, onClose }: { war: War; session: Session; startedAt: number; onRescan: () => void; onClose: () => void }) {
  const [loud, setLoud] = useState(soundOn)
  const { code, snap } = war
  return (
    <MenuSheet onClose={onClose}>
      {code ? <Invite code={code} game="chien-tranh" title="Chiến Tranh Trên Bàn" text={`Vào phòng ${code} đánh với mình một trận`} /> : <p className="text-sm text-fg/70">Trận đang tạm dừng.</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={loud} className={SECONDARY} onClick={() => { setSound(!loud); setLoud(!loud) }}>Âm thanh: {loud ? 'bật' : 'tắt'}</button>
        <button type="button" className={SECONDARY} onClick={onRescan}>Quét lại tờ giấy</button>
        {war.boss && snap.stage === 'play' && <button type="button" className={cx(SECONDARY, 'col-span-2')} onClick={() => { war.again(); onClose() }}>Bỏ trận này, đánh lại từ đầu</button>}
      </div>
      <SessionPanel session={session} startedAt={startedAt} game="Chiến Tranh Trên Bàn" played={`${snap.units.length} lính, sân ${snap.length} m${code ? ', hai người' : `, máy thu vàng ${SKILLS[war.level].pay}`}`} />
    </MenuSheet>
  )
}
