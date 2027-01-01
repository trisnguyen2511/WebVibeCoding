'use client'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import type { Session } from '@/lib/games/ar/engine'
import { AGE_COST, AGES, FIGHTERS, known, LIMIT, MAX_ARMY, MAX_MINERS, MAX_QUEUE, MEND, minerCost, POWERS, SINCE, SPEC, UPGRADE_COST, UPGRADES, type Age, type Buy, type Command, type Order, type Side } from '@/lib/games/ar/war'
import { SKILLS } from '@/lib/games/ar/war-bot'
import { colorOf, type Snap, type War } from '@/lib/games/ar/war-room'
import { play, setSound, soundOn } from '@/lib/games/ar/war-sound'
import { CameraScreen, Crosshair, cx, HoldButton, MenuSheet, Pill, returnNote, SessionPanel, useCamera } from './camera'
import { Invite } from './invite'
import { useSite } from './use-site'
import { AGE_ICON, iconOf, POWER_ICON, ROLE, UPGRADE } from './war-names'
import { createWarScene, type WarView } from './war-scene'

const nameOf = (b: Buy, age: Age) => (b === 'mo' ? 'Thợ mỏ' : SPEC[age][b].name)
const ORDER: [Order, string][] = [['thu', 'Thủ'], ['giu', 'Giữ'], ['cong', 'Tấn công']]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function WarStage({ war, onExit }: { war: War; onExit: () => void }) {
  useSite(war)
  const { snap, side, line } = war
  const [note, setNote] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  /** Upgrades instead of soldiers on the buttons. */
  const [shop, setShop] = useState(false)
  /** What the finger has hold of. */
  const [holding, setHolding] = useState<string | null>(null)
  const [dragged, setDragged] = useState(false)
  const hinted = useRef(false)
  const shown = useRef(-1)
  const seen = useRef<Snap | null>(null)
  const camera = useCamera<WarView>({
    create: (canvas) => {
      shown.current = -1
      return createWarScene(canvas, side, play)
    },
    onFrame: (view, f) => {
      if (war.snap.n !== shown.current) {
        shown.current = war.snap.n
        view.show(war.snap)
        const text = news(seen.current, war.snap, side, war.names)
        seen.current = war.snap
        if (text) setNote(text)
        else if (!dragged && !hinted.current && war.snap.stage === 'play' && war.snap.units.filter((u) => u.side === side).length >= 2) {
          hinted.current = true
          setNote('Chạm vào lính rồi kéo tới mỏ vàng để chiếm')
        }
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
    const timer = setTimeout(() => setNote(null), note.length > 32 ? 4500 : 2500)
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
  const price = (b: Buy) => (b === 'mo' ? minerCost(mine.miners + mine.queue.filter((q) => q === 'mo').length) : SPEC[mine.age][b].cost)
  const why = (b: Buy): string | null => {
    if (b === 'mo' ? mine.miners + mine.queue.filter((q) => q === 'mo').length >= MAX_MINERS : army + mine.queue.filter((q) => q !== 'mo').length >= MAX_ARMY) return b === 'mo' ? `Đủ ${MAX_MINERS} thợ mỏ rồi` : `Đủ ${MAX_ARMY} lính rồi`
    const most = b === 'mo' ? undefined : LIMIT[b]
    if (most && snap.units.filter((u) => u.side === side && u.kind === b).length + mine.queue.filter((q) => q === b).length >= most) return `Đủ ${most} ${nameOf(b, mine.age)} rồi`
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
  /** `blocked`: why not, besides gold. */
  const spend = (cost: number | undefined, full: string | null, cmd: Command, blocked: string | null = null) => {
    const no = cost === undefined ? full : blocked ?? (mine.gold < cost ? `Thiếu ${cost - mine.gold} vàng` : null)
    play(no ? 'no' : 'buy')
    if (no) return setNote(no)
    navigator.vibrate?.(10)
    war.do(cmd)
  }
  const strike = () => {
    const mark = view.current?.mark()
    if (!mark) return setNote('Hướng vòng tròn vào sân rồi thả tay')
    if (!mark.power) return setNote('Không thả sát thành địch được')
    navigator.vibrate?.([20, 30, 50])
    war.do({ c: 'power', x: mark.x, z: mark.z })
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
      {ready && stage === 'play' && <Hand view={view} onHold={setHolding} onDrop={(go) => { setDragged(true); play('tick'); navigator.vibrate?.(15); war.do({ c: 'move', ...go }) }} onMiss={() => setNote('Thả trong sân để lính đi tới đó')} />}
      {(holding || note) && ready && <div className="pointer-events-none absolute inset-x-0 top-[16%] flex justify-center px-6 text-center" role="status"><Pill>{holding ?? note}</Pill></div>}
      {playing && <Crosshair on />}

      {ready && (stage === 'play' || stage === 'count') && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/75 to-transparent px-3 pt-6 [&_button]:pointer-events-auto" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-mono text-sm" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
                <span className="text-lg font-bold" data-testid="gold">🪙 {mine.gold}</span>
                <span className="ml-1.5 text-white/85">+{Math.round(mine.income)}/giây · quân {army}/{MAX_ARMY}</span>
              </p>
              <div className="flex gap-2">
                <AgeButton merit={mine.merit} age={mine.age} onEvolve={() => { navigator.vibrate?.([30, 40, 60]); war.do({ c: 'age' }) }} onNo={(text) => { play('no'); setNote(text) }} />
                <button type="button" aria-pressed={shop} onClick={() => { play('tick'); setShop(!shop) }} className={cx('min-h-[44px] shrink-0 rounded-xl border border-white/20 px-3 text-sm font-semibold', FOCUS, shop ? 'bg-white text-black' : 'bg-black/60')}>{shop ? 'Mua lính' : 'Nâng cấp'}</button>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/20 bg-black/60 p-1" role="group" aria-label="Lệnh cho cả đội">
                {ORDER.map(([id, text]) => (
                  <button key={id} type="button" aria-pressed={mine.order === id} onClick={() => { play('tick'); war.do({ c: 'order', to: id }) }} className={cx('min-h-[44px] rounded-lg text-sm font-semibold', FOCUS, mine.order === id ? 'bg-white text-black' : 'text-white/85')}>{text}</button>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <PowerButton age={mine.age} merit={mine.merit} rest={mine.rest} onAim={(on) => view.current?.wide(on)} onStrike={strike} onNo={(text) => { play('no'); setNote(text) }} />
              <FireButton reload={mine.reload} onFire={fire} />
            </div>
          </div>
          {shop ? (
            <div className="grid grid-cols-4 gap-1.5">
              {UPGRADES.map((u) => {
                const [icon, name] = UPGRADE[u]
                const cost = UPGRADE_COST[mine.up[u]]
                return (
                  <Item key={u} icon={icon} name={name} price={cost} tall dim={cost === undefined || mine.gold < cost} label={cost === undefined ? `${name} đã tối đa` : `Nâng ${name}, ${cost} vàng`} onClick={() => spend(cost, `${name} đã tối đa`, { c: 'up', what: u })}>
                    <span className="block font-mono text-xs tracking-widest text-accent-soft" aria-hidden>{'●'.repeat(mine.up[u])}{'○'.repeat(UPGRADE_COST.length - mine.up[u])}</span>
                  </Item>
                )
              })}
              <Item icon="🧱" name="Vá thành" price={MEND.cost} tall dim={mine.gold < MEND.cost || mine.mending > 0 || mine.hp >= 1} label={`Vá thành, ${MEND.cost} vàng`} onClick={() => spend(MEND.cost, null, { c: 'mend' }, mine.hp >= 1 ? 'Thành đang nguyên vẹn' : mine.mending > 0 ? `Thợ xây nghỉ thêm ${Math.ceil(mine.mending)} giây` : null)}>
                <span className="block font-mono text-xs text-accent-soft">{mine.mending > 0 ? `${Math.ceil(mine.mending)} giây` : `+${MEND.part * 100}%`}</span>
              </Item>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {(['mo', ...FIGHTERS] as const).map((b) => {
                const waiting = mine.queue.filter((q) => q === b).length
                if (!known(b, mine.age) && b !== 'mo') {
                  return <Item key={b} icon="🔒" name={SPEC[SINCE[b]][b].name} dim label={`${SPEC[SINCE[b]][b].name}, mở ở thời ${AGES[SINCE[b]]}`} onClick={() => { play('no'); setNote(`Lên ${AGES[SINCE[b]]} để mở ${SPEC[SINCE[b]][b].name}`) }} />
                }
                return (
                  <Item key={b} icon={iconOf(b, mine.age)} name={nameOf(b, mine.age)} price={price(b)} dim={!!why(b)} label={`Mua ${nameOf(b, mine.age)}, ${price(b)} vàng`} done={mine.queue[0] === b ? mine.done : 0} onClick={() => buy(b)}>
                    {waiting > 0 && <span className="absolute right-0.5 top-0.5 rounded-full bg-accent px-1.5 font-mono text-xs font-bold">{waiting}</span>}
                  </Item>
                )
              })}
            </div>
          )}
        </div>
      )}

      {ready && !menu && <Notice war={war} snap={snap} side={side} onExit={onExit} />}

      {menu && session && <Menu war={war} session={session} startedAt={camera.startedAt} onRescan={() => { session.rescan(); setMenu(false) }} onClose={() => setMenu(false)} />}
    </CameraScreen>
  )
}

/** What is worth a line on the screen, out of what changed between two pictures. Also makes its sound. */
function news(a: Snap | null, b: Snap, side: Side, names: [string, string]): string | null {
  if (!a || b.stage !== 'play' || b.time < a.time) return null
  const other = (1 - side) as Side
  const [me, foe] = [b.camps[side], b.camps[other]]
  if (me.age > a.camps[side].age) {
    const fresh = FIGHTERS.filter((k) => SINCE[k] === me.age).map((k) => SPEC[me.age][k].name)
    return `Lên ${AGES[me.age]}! Có thêm ${fresh.join(', ')}`
  }
  const were = new Set(a.shots.map((s) => s.id))
  if (b.shots.some((s) => s.what === 'rain' && s.side === other && !were.has(s.id)) && !a.shots.some((s) => s.what === 'rain' && s.side === other)) return `${POWERS[foe.age].name} của địch! Kéo lính ra khỏi vùng đỏ`
  if (foe.age > a.camps[other].age) return `${names[other]} đã lên ${AGES[foe.age]}`
  for (let i = 0; i < b.mines.length; i++) {
    const c = b.mines[i]
    const was = a.mines[i].owner
    if (c.owner === was) continue
    if (c.owner === side) {
      play('flag')
      return 'Chiếm được mỏ vàng!'
    }
    if (was === side) {
      play('no')
      return 'Địch đang cướp mỏ của bạn'
    }
  }
  return null
}

/**
 * Fingers on the field: touch a soldier and drag. Those of his kind around him go along; holding still for a moment
 * first takes everybody nearby.
 */
function Hand({ view, onHold, onDrop, onMiss }: { view: RefObject<WarView>; onHold: (text: string | null) => void; onDrop: (go: { ids: number[]; x: number; z: number }) => void; onMiss: () => void }) {
  const finger = useRef<{ id: number; x: number; y: number; moved: boolean; who: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => {
    clearTimeout(timer.current)
    onHold(null)
  }, [onHold])
  const at = (e: React.PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
  }
  const end = () => {
    clearTimeout(timer.current)
    finger.current = null
    onHold(null)
  }
  return (
    <div
      data-testid="field"
      className="absolute inset-0"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (finger.current) return
        const spot = at(e)
        const got = view.current?.grab(...spot, false)
        if (!got) return
        e.currentTarget.setPointerCapture(e.pointerId)
        navigator.vibrate?.(8)
        finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, who: `${got.count} ${ROLE[got.kind][0].toLowerCase()}` }
        onHold(`${finger.current.who}: kéo tới chỗ muốn đến`)
        timer.current = setTimeout(() => {
          const all = finger.current && !finger.current.moved && view.current?.grab(...spot, true)
          if (!all || !finger.current) return
          navigator.vibrate?.(20)
          finger.current.who = `Cả nhóm ${all.count} lính`
          onHold(`${finger.current.who}: kéo tới chỗ muốn đến`)
        }, 450)
      }}
      onPointerMove={(e) => {
        const f = finger.current
        if (!f || f.id !== e.pointerId) return
        if (!f.moved && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 12) return
        f.moved = true
        const mine = view.current?.drag(...at(e))
        onHold(mine ? `${f.who}: thả để chiếm mỏ` : `${f.who}: thả tay là đi`)
      }}
      onPointerUp={(e) => {
        const f = finger.current
        if (!f || f.id !== e.pointerId) return
        const go = view.current?.drop()
        end()
        if (!f.moved) return
        if (go) onDrop(go)
        else onMiss()
      }}
      onPointerCancel={() => { view.current?.drop(); end() }}
    />
  )
}

/** One thing to buy. `done` 0..1 fills it from below. */
function Item({ icon, name, price, label, dim, tall, done = 0, onClick, children }: { icon: string; name: string; price?: number; label: string; dim: boolean; tall?: boolean; done?: number; onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cx('relative overflow-hidden rounded-xl border border-white/20 bg-black/60 px-1 py-1 text-center', FOCUS, tall ? 'min-h-[110px]' : 'min-h-[52px]', dim && 'text-white/60')}>
      {done > 0 && <span aria-hidden className="absolute inset-x-0 bottom-0 bg-white/20" style={{ height: `${done * 100}%` }} />}
      <span className="relative flex items-center justify-center gap-1">
        <span aria-hidden className={cx('text-lg leading-6', dim && 'opacity-60')}>{icon}</span>
        {price !== undefined && <span className="font-mono text-sm font-bold">{price}</span>}
      </span>
      <span className="relative block truncate text-xs">{name}</span>
      {children}
    </button>
  )
}

function AgeButton({ merit, age, onEvolve, onNo }: { merit: number; age: Age; onEvolve: () => void; onNo: (text: string) => void }) {
  const cost = AGE_COST[age]
  const ripe = cost !== undefined && merit >= cost
  const next = cost === undefined ? null : AGES[age + 1]
  return (
    <button
      type="button"
      data-testid="age"
      aria-label={next ? `Lên ${next}, cần ${cost} chiến công, đang có ${merit}` : `Đã ở thời ${AGES[age]}, đang có ${merit} chiến công`}
      onClick={() => (ripe ? onEvolve() : onNo(cost !== undefined ? `Cần thêm ${cost - merit} chiến công: đánh địch và giữ mỏ` : 'Đã ở thời cao nhất, dùng chiến công cho tuyệt chiêu'))}
      className={cx('relative min-h-[44px] min-w-0 flex-1 overflow-hidden rounded-xl border px-2 text-left', FOCUS, ripe ? 'animate-pulse border-white bg-accent motion-reduce:animate-none' : 'border-white/20 bg-black/60')}
    >
      {!ripe && cost !== undefined && <span aria-hidden className="absolute inset-y-0 left-0 bg-accent/50" style={{ width: `${(merit / cost) * 100}%` }} />}
      <span className="relative block font-mono text-xs font-bold">⭐ {merit}{cost !== undefined && `/${cost}`}</span>
      <span className="relative block truncate text-xs font-semibold">{next ? `Lên ${next}` : AGES[age]}</span>
    </button>
  )
}

/** Press to see how wide it falls, aim with the phone, let go to strike. */
function PowerButton({ age, merit, rest, onAim, onStrike, onNo }: { age: Age; merit: number; rest: number; onAim: (on: boolean) => void; onStrike: () => void; onNo: (text: string) => void }) {
  const { name, cost } = POWERS[age]
  const [aiming, setAiming] = useState(false)
  const ready = merit >= cost && rest <= 0.05
  const no = () => onNo(rest > 0.05 ? `${name} còn nghỉ ${Math.ceil(rest)} giây` : `${name} cần ${cost} chiến công`)
  const aim = (on: boolean) => { setAiming(on); onAim(on) }
  return (
    <button
      type="button"
      aria-label={`${name}, ${cost} chiến công`}
      aria-disabled={!ready}
      onPointerDown={(e) => {
        if (!ready) return no()
        e.currentTarget.setPointerCapture(e.pointerId)
        aim(true)
      }}
      onPointerUp={() => {
        if (!aiming) return
        aim(false)
        onStrike()
      }}
      onPointerCancel={() => aim(false)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (ready) onStrike(); else no() } }}
      className={cx('min-h-[52px] w-[84px] rounded-2xl border px-1 text-center', FOCUS, aiming ? 'border-white bg-white text-black' : ready ? 'border-white bg-black/70' : 'border-white/20 bg-black/60 text-white/60')}
      style={{ touchAction: 'none' }}
    >
      <span className="flex items-center justify-center gap-1"><span aria-hidden className={cx('text-lg leading-6', !ready && 'opacity-60')}>{POWER_ICON[age]}</span><span className="font-mono text-xs font-bold">{rest > 0.05 ? `${Math.ceil(rest)}s` : `⭐${cost}`}</span></span>
      <span className="block truncate text-xs">{name}</span>
    </button>
  )
}

/** Both castles and the clock, and who has which mine. */
function Score({ war }: { war: War }) {
  const { snap, names, side } = war
  const one = (s: Side) => (
    <div className="min-w-0 flex-1">
      <p className={cx('truncate text-xs', s === 1 && 'text-right', s === side ? 'font-bold' : 'text-white/85')}><span role="img" aria-label={AGES[snap.camps[s].age]}>{AGE_ICON[snap.camps[s].age]}</span> {names[s]}</p>
      <div className={cx('mt-1 flex h-2.5 overflow-hidden rounded-full bg-white/20', s === 0 && 'justify-start', s === 1 && 'justify-end')} role="meter" aria-label={`Thành ${names[s]}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(snap.camps[s].hp * 100)}>
        <div className="h-full rounded-full transition-[width]" style={{ width: `${snap.camps[s].hp * 100}%`, backgroundColor: colorOf(s) }} />
      </div>
    </div>
  )
  return (
    <div className="flex min-h-[48px] items-center gap-2.5 rounded-2xl bg-black/65 px-3 py-1.5 text-left">
      {one(0)}
      <div className="text-center">
        <span className="font-mono text-sm font-bold tabular-nums">{clock(snap.time)}</span>
        <span className="mt-0.5 flex justify-center gap-1" role="img" aria-label={`Mỏ vàng: bạn giữ ${snap.mines.filter((c) => c.owner === side).length}, địch giữ ${snap.mines.filter((c) => c.owner === 1 - side).length}`}>
          {snap.mines.map((c, i) => <span key={i} className="h-2 w-2 rounded-full border border-white/60" style={{ backgroundColor: c.owner === null ? 'transparent' : colorOf(c.owner) }} />)}
        </span>
      </div>
      {one(1)}
    </div>
  )
}

function FireButton({ reload, onFire }: { reload: number; onFire: () => void }) {
  const ready = reload <= 0.05
  return (
    <HoldButton label="Bắn nỏ" disabled={!ready} every={150} onAct={onFire} className="h-[80px] w-[80px] bg-accent text-lg">{ready ? 'Bắn' : <span className="font-mono text-base">{reload.toFixed(1)}</span>}</HoldButton>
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
