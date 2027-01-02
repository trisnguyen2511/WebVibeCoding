'use client'
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { mark } from '@/lib/games/ar/daily'
import { GAME, GOODS, GROUND, IDLE, KINDS, LIVES, teamOf, type Event, type Input } from '@/lib/games/ar/duel'
import { LADDER, loadRungs, saveRung } from '@/lib/games/ar/duel-ladder'
import type { Ring } from '@/lib/games/ar/duel-room'
import { play, setSound, soundOn } from '@/lib/games/ar/war-sound'
import { CameraScreen, cx, MenuSheet, Pill, PlaceButton, returnNote, SessionPanel, useCamera } from './camera'
import { createDuelScene, type DuelView } from './duel-scene'
import { Invite } from './invite'
import { useSite } from './use-site'

/** For the very first fight, one after the other, each until it has been done. */
const LESSONS = [
  ['go', 'Đặt ngón lên nửa màn hình bên kia nút Đánh rồi kéo để đi'],
  ['hit', 'Áp sát rồi bấm Đánh'],
  ['charge', 'Giữ nút Đánh cho đầy rồi thả: cú này bay rất xa'],
  ['dash', 'Bấm Lướt để né, hoặc để áp sát thật nhanh'],
] as const

/** Buttons under the left thumb, the stick under the right one. */
const HAND = 'wv-ar-dau-giay-tay'
const leftHanded = () => { try { return localStorage.getItem(HAND) === 'trai' } catch { return false } }

export function DuelStage({ ring, onExit, onRung }: { ring: Ring; onExit: () => void; /** The next fight of the ladder. */ onRung: () => void }) {
  useSite(ring)
  const [menu, setMenu] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [sound, setLoud] = useState(soundOn)
  const [left, setLeft] = useState(leftHanded)
  const stick = useRef({ x: 0, up: 0 })
  const buttons = useRef({ hit: false, dash: false })

  const [did, setDid] = useState<readonly string[]>([])
  const learn = (what: (typeof LESSONS)[number][0]) => setDid((old) => (old.includes(what) ? old : [...old, what]))

  const onEvent = useCallback((e: Event, mine: boolean) => {
    if (e.what === 'blow') play('clash')
    else if (e.what === 'strong') { play('boom'); play('clash') }
    else if (e.what === 'swing') { if (mine) play('tick') }
    else if (e.what === 'out') play('blast')
    else if (e.what === 'pick') play('buy')
    else if (e.what === 'kick') play('clash')
    else if (e.what === 'goal') { play('win'); navigator.vibrate?.([60, 40, 60]) }
    else if (e.what === 'tear' || e.what === 'gust') play('stone')
    if (!mine) return
    if (e.what === 'blow') navigator.vibrate?.(25)
    else if (e.what === 'strong') navigator.vibrate?.(60)
    else if (e.what === 'out') navigator.vibrate?.([80, 40, 120])
    else if (e.what === 'pick') navigator.vibrate?.(12)
  }, [])
  const camera = useCamera<DuelView>({
    name: 'Đấu Trên Giấy',
    where: 'bàn',
    create: (canvas) => createDuelScene(canvas, onEvent),
    onFrame: (view, f) => {
      view.show(ring)
      view.render(f)
      const { x, up } = stick.current
      ring.steer({ ...(x || up ? view.turn(x, up) : { x: 0, z: 0 }), ...buttons.current } satisfies Input)
      ring.see(f.eye ? 'build' : 'scan')
    },
    onReturn: (r) => { if (r.metres > 0.03) setNote(returnNote(r)) },
    onEnd: () => { ring.steer(IDLE); ring.see('away') },
  })
  const { ready, session, startedAt, covered } = camera

  useEffect(() => {
    ring.pause(menu || covered)
    return () => ring.pause(false)
  }, [menu, covered, ring])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 3500)
    return () => clearTimeout(timer)
  }, [note])

  const { stage, duel, seats, me, line, rung } = ring
  const mine = duel.fighters[me]
  const won = stage === 'over' && me >= 0 && duel.wins(me)
  const ball = duel.sport === 'bong'
  const team = teamOf(Math.max(0, me))
  const [ours, theirs] = [duel.score[team], duel.score[1 - team]]
  const clock = Math.ceil(GAME.lasts - duel.time)
  const before = useRef(stage)
  const counted = Math.ceil(ring.count)
  useEffect(() => { if (stage === 'count') play('tick') }, [stage, counted])
  useEffect(() => {
    if (before.current === 'count' && stage === 'play') play('start')
    if (before.current === 'play' && stage === 'over') {
      if (won && rung && mine) saveRung(rung.id, mine.lives)
      if (won) mark('thang-dau')
      play(won ? 'win' : 'lose')
      navigator.vibrate?.(won ? [40, 60, 40, 60, 120] : 200)
    }
    before.current = stage
  }, [stage, won, rung, mine])
  const { has } = mine ?? {}
  useEffect(() => { if (has) setNote(`${GOODS[has].name}: ${GOODS[has].text.toLowerCase()}`) }, [has])

  const full = (mine?.charge ?? 0) > 0.9
  useEffect(() => { if (full) learn('charge') }, [full])
  const [first] = useState(() => !loadRungs()[LADDER[0].id])
  const lesson = first && rung === LADDER[0] && stage === 'play' ? LESSONS.find(([id]) => !did.includes(id))?.[1] : null

  const fighting = ready && me >= 0 && (stage === 'play' || stage === 'count')
  const away = ring.code ? ring.people.filter((p) => p.phase !== 'build') : []
  const last = rung ? LADDER.indexOf(rung) === LADDER.length - 1 : false
  const waiting = stage === 'wait' || ring.halted
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      onMenu={() => setMenu(true)}
      friends={!!ring.code}
      urgent={line === 'over' ? 'Chủ phòng đã đóng phòng' : line === 'full' ? 'Phòng đã đủ bốn người' : line !== 'live' && 'Mất kết nối, đang nối lại'}
      status={ready && stage !== 'wait' ? ball ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-1 text-center" role="group" aria-label={`Tỉ số ${duel.score[0]} – ${duel.score[1]}`}>
          {[0, 1].map((t) => (
            <div key={t} className={cx('min-w-0 rounded-xl border-b-4 bg-black/65 px-2 py-1', t === 1 && 'order-last')} style={{ borderColor: seats[t]?.color }}>
              <p className="truncate text-xs font-medium">{seats.filter((_, i) => teamOf(i) === t).map((s) => `${KINDS[s.animal].icon} ${s === seats[me] ? 'Bạn' : s.name}`).join(' ')}</p>
              <p className="font-mono text-2xl font-bold leading-7">{duel.score[t]}</p>
            </div>
          ))}
          <p className={cx('flex items-center rounded-xl bg-black/65 px-2 font-mono text-sm', clock <= 10 && 'text-[#FCA5A5]')}>{clock > 0 ? `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, '0')}` : 'Thêm giờ'}</p>
        </div>
      ) : (
        <ul className="grid auto-cols-fr grid-flow-col gap-1" aria-label="Người đấu">
          {seats.map((s, i) => {
            const f = duel.fighters[i]
            if (!f) return null
            const out = f.doing === 'gone'
            return (
              <li key={i} className={cx('min-w-0 rounded-xl border-b-4 bg-black/65 px-1 py-1 text-center transition-opacity', out && 'opacity-40')} style={{ borderColor: s.color }} aria-label={`${s.name}: thương ${Math.round(f.hurt)} phần trăm, còn ${f.lives} mạng`}>
                <p className="truncate text-xs font-medium">{KINDS[s.animal].icon} {i === me ? 'Bạn' : s.name}</p>
                <p className={cx('font-mono text-base font-bold leading-5', f.hurt >= 100 && 'text-[#FCA5A5]')}>{Math.round(f.hurt)}%</p>
                <p aria-hidden className="text-[10px] leading-3 tracking-widest">{'●'.repeat(f.lives)}<span className="text-white/35">{'○'.repeat(LIVES - f.lives)}</span></p>
              </li>
            )
          })}
        </ul>
      ) : null}
    >
      {ready && (
        <div className="pointer-events-none absolute inset-x-0 top-[max(6.5rem,15%)] z-[1] flex flex-col items-center gap-2 px-5 text-center [@media(max-height:500px)]:top-[5.5rem]" role="status">
          {waiting && !menu && !covered ? (
            <Pill>{ring.code && ring.people.length < 2 && seats.length < 2 ? <>Đang chờ bạn vào phòng <span className="font-mono">{ring.code}</span></> : away.length ? `Chờ ${away.map((p) => p.name).join(', ')} quét tờ giấy` : 'Chờ một chút…'}</Pill>
          ) : stage === 'count' ? (
            <>
              <p className="font-display text-6xl font-bold" style={{ textShadow: '0 2px 12px rgba(0,0,0,0.8)' }}>{Math.max(1, counted)}</p>
              <Pill>{ball ? `Húc bóng vào gôn ${seats[1 - team]?.name ?? 'đối thủ'}. Ai được ${GAME.goals} bàn trước thì thắng` : rung ? rung.text : duel.ground !== 'thuong' ? `${GROUND[duel.ground].icon} ${GROUND[duel.ground].text}` : 'Đẩy mọi người ra khỏi tờ giấy. Càng bị thương càng bay xa'}</Pill>
            </>
          ) : me < 0 && stage === 'play' ? <Pill>Bạn vào đấu từ ván sau</Pill>
            : stage === 'play' && duel.nextTear < 3 && duel.half(duel.tears + 1).x < duel.half().x ? <Pill alert>Sắp xé mép giấy, vào giữa mau!</Pill>
            : duel.pause > 0 && stage === 'play' ? <p className="font-display text-5xl font-bold" style={{ textShadow: '0 2px 12px rgba(0,0,0,0.8)' }}>{duel.events.some((e) => e.what === 'goal' && e.who === team) || me < 0 ? 'VÀO!' : 'Thủng lưới!'}</p>
            : mine?.doing === 'gone' && stage === 'play' ? <Pill>Bạn hết mạng rồi, xem nốt nhé</Pill>
            : lesson ? <Pill alert>{lesson}</Pill>
            : note && <Pill>{note}</Pill>}
        </div>
      )}

      {fighting && !menu && !covered && (
        <>
          <Stick right={left} onMove={(x, up) => { stick.current = { x, up }; if (x || up) learn('go') }} />
          <div className={cx('absolute bottom-0 flex items-end gap-3 p-4', left ? 'left-0 flex-row-reverse' : 'right-0')} style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))', [left ? 'paddingLeft' : 'paddingRight']: `max(1rem, env(safe-area-inset-${left ? 'left' : 'right'}))` }}>
            <Press label="Lướt" rest={mine ? mine.dashRest / 1.1 : 0} onHold={(on) => { buttons.current.dash = on; if (on) learn('dash') }} className="mb-1 h-16 w-16 bg-black/60 text-sm" />
            <Press label={ball ? 'Sút' : 'Đánh'} hint={ball ? 'giữ để sút mạnh' : 'giữ để tụ lực'} fill={mine?.charge} onHold={(on) => { buttons.current.hit = on; if (on) learn('hit') }} className="h-24 w-24 bg-accent text-lg" />
          </div>
        </>
      )}

      {ready && stage === 'over' && !covered && !menu && (
        <div className="absolute inset-x-0 bottom-0 p-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          <div className="mx-auto max-w-md rounded-2xl bg-black/80 p-5 text-center" role="alert">
            <p className="font-display text-2xl font-bold">{duel.winner === 'draw' ? 'Hoà!' : won ? (ball && seats.length > 2 ? 'Đội bạn thắng!' : 'Bạn thắng!') : `${ball && seats.length > 2 ? 'Đội ' : ''}${seats[duel.winner as number]?.name ?? 'Máy'} thắng`}</p>
            {ball && <p className="mt-1 font-mono text-3xl font-bold">{ours} – {theirs}</p>}
            {rung && <p className="mt-1 text-2xl" aria-label={won && mine ? `${mine.lives} trên ${LIVES} sao` : 'Chưa có sao'}>{[1, 2, 3].map((n) => <span key={n} aria-hidden className={won && mine && mine.lives >= n ? '' : 'opacity-30 grayscale'}>⭐</span>)}</p>}
            <p className="mt-1 text-sm text-white/80">{rung ? (won ? 'Mỗi mạng còn lại được một sao' : 'Lướt để né lúc nó vung tay, rồi đánh trả') : ball ? `Trận dài ${Math.round(duel.time)} giây` : mine ? `Bạn đánh rơi ${mine.out} lần, trận dài ${Math.round(duel.time)} giây` : ''}</p>
            {ring.code && <p className="mt-2 font-mono text-sm">{seats.filter((s) => s.id).map((s) => `${s.name} ${s.wins}`).join(' · ')}</p>}
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={onExit} className={SECONDARY}>Thoát</button>
              {rung && won && !last ? (
                <>
                  <button type="button" onClick={() => ring.again()} className={SECONDARY}>Đấu lại</button>
                  <button type="button" onClick={onRung} className={PRIMARY}>Trận tiếp</button>
                </>
              ) : <button type="button" onClick={() => ring.again()} className={PRIMARY}>Ván nữa</button>}
            </div>
          </div>
        </div>
      )}

      {menu && (
        <MenuSheet onClose={() => setMenu(false)}>
          {ring.code && <Invite code={ring.code} game="dau-giay" title="Đấu Trên Giấy" text={`Vào phòng ${ring.code} đấu với mình`} />}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={SECONDARY} aria-pressed={sound} onClick={() => { setSound(!sound); setLoud(!sound) }}>Âm thanh: {sound ? 'bật' : 'tắt'}</button>
            <button type="button" className={SECONDARY} aria-pressed={left} onClick={() => { setLeft(!left); try { localStorage.setItem(HAND, left ? 'phai' : 'trai') } catch { /* Then only for now. */ } }}>Nút Đánh: bên {left ? 'trái' : 'phải'}</button>
            <PlaceButton camera={camera} onDone={() => setMenu(false)} />
            {!ring.code && <button type="button" className={SECONDARY} onClick={() => { ring.again(); setMenu(false) }}>Đấu lại từ đầu</button>}
          </div>
          {session && <SessionPanel session={session} startedAt={startedAt} game="Đấu Trên Giấy" played={`ván ${ring.round}`} />}
        </MenuSheet>
      )}
    </CameraScreen>
  )
}

/** Put the thumb down anywhere on the left: the stick comes to the thumb. */
const REACH = 52
function Stick({ right, onMove }: { right: boolean; onMove: (x: number, up: number) => void }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const knob = useRef<HTMLSpanElement>(null)
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  const latest = useRef(onMove)
  latest.current = onMove
  useEffect(() => () => latest.current(0, 0), [])
  const move = (e: PointerEvent) => {
    const o = from.current
    if (!o || o.id !== e.pointerId) return
    const [dx, dy] = [e.clientX - o.x, e.clientY - o.y]
    const n = Math.hypot(dx, dy)
    const k = n > REACH ? REACH / n : 1
    if (knob.current) knob.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`
    // The stick follows a thumb that wanders off.
    if (n > REACH * 1.5) { o.x += dx * (1 - (REACH * 1.5) / n); o.y += dy * (1 - (REACH * 1.5) / n) }
    onMove((dx * k) / REACH, (-dy * k) / REACH)
  }
  const end = (e: PointerEvent) => {
    if (from.current?.id !== e.pointerId) return
    from.current = null
    setAt(null)
    onMove(0, 0)
  }
  return (
    <div
      data-testid="stick"
      className={cx('absolute bottom-0 top-1/4 w-1/2', right ? 'right-0' : 'left-0')}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (from.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        const box = e.currentTarget.getBoundingClientRect()
        setAt({ x: e.clientX - box.left, y: e.clientY - box.top })
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <span aria-hidden className={cx('absolute flex h-28 w-28 items-center justify-center rounded-full border-2 border-white/40 bg-black/30', !at && (right ? 'bottom-6 right-5' : 'bottom-6 left-5'))} style={at ? { left: at.x - 56, top: at.y - 56 } : undefined}>
        <span ref={knob} key={at ? 'on' : 'off'} className="h-12 w-12 rounded-full bg-white/85" />
      </span>
    </div>
  )
}

/** Down and up, never a click. `fill` and `rest` are 0..1. */
function Press({ label, hint, fill = 0, rest = 0, onHold, className }: { label: string; hint?: string; fill?: number; rest?: number; onHold: (on: boolean) => void; className: string }) {
  const [down, setDown] = useState(false)
  const latest = useRef(onHold)
  latest.current = onHold
  const set = (on: boolean) => { setDown(on); latest.current(on) }
  useEffect(() => () => latest.current(false), [])
  return (
    <button
      type="button"
      aria-label={hint ? `${label}, ${hint}` : label}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(true) }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) set(true) } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') set(false) }}
      className={cx('relative shrink-0 overflow-hidden rounded-full border-2 border-white/30 font-display font-bold transition-transform', FOCUS, down && 'scale-95 border-white', className)}
      style={{ touchAction: 'none' }}
    >
      <span aria-hidden className="absolute inset-x-0 bottom-0 bg-white/35" style={{ height: `${fill * 100}%` }} />
      <span aria-hidden className="absolute inset-x-0 top-0 bg-black/55" style={{ height: `${Math.min(1, rest) * 100}%` }} />
      <span className="relative">{label}{hint && <span className="block text-[10px] font-medium leading-3 text-white/90">{hint}</span>}</span>
    </button>
  )
}
