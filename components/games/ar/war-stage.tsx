'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FOCUS } from '@/components/tool-ui'
import { mark } from '@/lib/games/ar/daily'
import { AGES, atGate, blowHits, canLead, FIGHTERS, known, LIMIT, MAX_ARMY, MAX_MINERS, MAX_QUEUE, MEND, minerCost, POWERS, SINCE, SPEC, UPGRADE_COST, UPGRADES, WAVES, type Age, type Buy, type Command, type Mark, type Order, type Side } from '@/lib/games/ar/war'
import { saveBest, saveStars, starsFor, won } from '@/lib/games/ar/war-campaign'
import { award, count as tallied, loadRecord, saveCounts, type Medal } from '@/lib/games/ar/war-medals'
import { LESSONS, loadLearned, saveLearned, teach } from '@/lib/games/ar/war-lesson'
import type { Snap, UnitView, War } from '@/lib/games/ar/war-room'
import { play } from '@/lib/games/ar/war-sound'
import { turnOf } from '@/lib/games/ar/war-cards'
import { CameraScreen, Crosshair, cx, Pill, PlaceButton, returnNote, useCamera } from './camera'
import { useSite } from './use-site'
import { Offer } from './war-offer'
import { ArrayBar, ArrayHand, firstBrush } from './war-array'
import { Hand } from './war-hand'
import { Lead } from './war-lead'
import { AgeButton, AgeTrack, Dawn, FireButton, GLASS, Item, Portrait, PowerButton, Score, SHEET, type Finger } from './war-hud'
import { iconOf, UPGRADE } from './war-names'
import { Fixing, loadAdjust, loadLayout, Menu, Notice, saveAdjust, saveLayout } from './war-panels'
import { createWarScene, type WarView } from './war-scene'

const nameOf = (b: Buy, age: Age) => (b === 'mo' ? 'Thợ mỏ' : SPEC[age][b].name)
const ORDER: [Order, string][] = [['thu', 'Thủ'], ['giu', 'Giữ'], ['cong', 'Tấn công']]
/** Size in steps of the ring shown where a soldier dragged out of his button will go. */
const RECRUIT_RING = 0.9

export function WarStage({ war, onExit }: { war: War; onExit: () => void }) {
  useSite(war)
  const { snap, side, seat, line } = war
  const [note, setNote] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  /** Putting the board right by hand. */
  const [fixing, setFixing] = useState(false)
  const [adjust, setAdjust] = useState(loadAdjust)
  /** Upgrades instead of soldiers on the buttons. */
  const [shop, setShop] = useState(false)
  /** What the finger has hold of. */
  const [fast, setFast] = useState(war.fast)
  const quicken = (on: boolean) => { war.fast = on; setFast(on) }
  const [holding, setHolding] = useState<string | null>(null)
  /** Lessons for the first battles, against the machine only. */
  const [learned, setLearned] = useState(loadLearned)
  const [record, setRecord] = useState(false)
  const [medals, setMedals] = useState<readonly Medal[]>([])
  const [layout, setLayout] = useState(loadLayout)
  const [brush, setBrush] = useState(() => firstBrush(war))
  const [chief, setChief] = useState<ReturnType<WarView['chief']>>(null)
  const [away, setAway] = useState<ReturnType<WarView['strayed']>>(null)
  const did = useRef(new Set<string>())
  const shown = useRef(-1)
  const seen = useRef<Snap | null>(null)
  const camera = useCamera<WarView>({
    name: 'Chiến Tranh Trên Bàn',
    where: 'bàn',
    quick: true,
    create: (canvas) => {
      shown.current = -1
      return createWarScene(canvas, side, play)
    },
    onFrame: (view, f) => {
      view.seat(side, seat)
      if (war.snap.n !== shown.current) {
        shown.current = war.snap.n
        // What a friend is setting up stays a secret until both are done.
        view.show(war.code && war.snap.stage === 'place' ? { ...war.snap, units: war.snap.units.filter((u) => u.side === side) } : war.snap)
        const text = news(seen.current, war.snap, side, war.names)
        seen.current = war.snap
        if (text) setNote(text)
      }
      view.render(f)
      // React only hears of it when it is another one.
      setAway(view.strayed())
      war.see(f.eye ? 'build' : 'scan')
    },
    onReturn: (r) => { if (r.metres > 0.03) setNote(returnNote(r)) },
    onEnd: () => war.see('away'),
  })
  const { ready, view, session, covered } = camera

  useEffect(() => {
    war.pause(menu || fixing || covered)
    return () => war.pause(false)
  }, [menu, fixing, covered, war])
  useEffect(() => {
    view.current?.adjust(adjust)
    saveAdjust(adjust)
  }, [adjust, view, camera.attempt, session])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), note.length > 32 ? 4500 : 2500)
    return () => clearTimeout(timer)
  }, [note])

  const { stage, count, winner } = snap
  useEffect(() => { if (stage === 'count') play('tick') }, [stage, count])
  // The next puzzle may not have what was in hand for this one.
  const { mission } = war
  useEffect(() => setBrush(firstBrush(war)), [war, mission])
  const before = useRef(stage)
  /** How far a survival has come, for when one walks out of it or starts again. */
  const waves = useRef(0)
  const duo = useRef(!!war.code)
  useEffect(() => () => { if (waves.current) saveBest(waves.current, duo.current) }, [])
  useEffect(() => {
    if (before.current !== 'play' && stage === 'play') play('start')
    if (before.current === 'play' && stage !== 'play' && stage !== 'over' && waves.current) saveBest(waves.current, duo.current)
    if (before.current === 'play' && stage === 'over') {
      const { mission } = war
      if (mission && !war.code) saveStars(mission.id, starsFor(mission, war.snap))
      setRecord(war.snap.wave > 0 && saveBest(war.snap.wave, !!war.code))
      saveCounts(tallied(loadRecord().counts, war.snap, side, { mission, level: war.level, online: !!war.code }))
      setMedals(award(loadRecord()).fresh)
      const good = mission ? won(mission, war.snap, side) : winner === side
      mark('ha-linh', war.snap.camps[side].tally.felled)
      mark('tu-tay', war.snap.camps[side].tally.hero)
      if (good) mark('thang-tran')
      play(good ? 'win' : 'lose')
      navigator.vibrate?.(good ? [40, 60, 40, 60, 120] : 200)
    }
    before.current = stage
  }, [side, stage, war, winner])
  useEffect(() => { waves.current = snap.wave }, [snap.wave])

  const mine = snap.camps[side]
  const friend = war.people[1 - seat]?.name ?? 'Bạn của bạn'
  const top = war.mission?.setup.top?.[side] ?? 2
  const boss = snap.units.find((u) => u.boss && u.side !== side)
  const army = snap.units.reduce((n, u) => n + (u.side === side ? 1 : 0), 0)
  const price = (b: Buy) => (b === 'mo' ? minerCost(mine.miners + mine.queue.filter((q) => q === 'mo').length) : SPEC[mine.age][b].cost)
  const why = (b: Buy): string | null => {
    if (b === 'mo' ? mine.miners + mine.queue.filter((q) => q === 'mo').length >= MAX_MINERS : army + mine.queue.filter((q) => q !== 'mo').length >= MAX_ARMY) return b === 'mo' ? `Đủ ${MAX_MINERS} thợ mỏ rồi` : `Đủ ${MAX_ARMY} lính rồi`
    const most = b === 'mo' ? undefined : LIMIT[b]
    if (most && snap.units.filter((u) => u.side === side && u.kind === b).length + mine.queue.filter((q) => q === b).length >= most) return `Đủ ${most} ${nameOf(b, mine.age)} rồi`
    if (mine.queue.length >= MAX_QUEUE) return 'Đang chờ ra lính, từ từ nhé'
    return mine.gold < price(b) ? `Thiếu ${price(b) - mine.gold} vàng` : null
  }
  /** `at`: dragged out onto the field, to go there at once. */
  const buy = (b: Buy, at: Finger | null = null) => {
    const spot = at && view.current?.place(at, RECRUIT_RING)
    view.current?.place(null)
    const no = why(b) ?? (at && !spot ? 'Thả vào trong sân' : null)
    play(no ? 'no' : 'buy')
    if (no) return setNote(no)
    navigator.vibrate?.(10)
    war.do({ c: 'buy', what: b, ...(spot && { x: spot.x, z: spot.z }) })
    if (spot) setNote(`${nameOf(b, mine.age)} ra lò sẽ chạy thẳng tới đó`)
  }
  const carrying = useRef(false)
  const carry = (b: Buy, at: Finger) => {
    carrying.current = true
    const spot = view.current?.place(at, RECRUIT_RING)
    setHolding(spot ? `${nameOf(b, mine.age)}: thả ${spot.mine ? 'để ra chiếm mỏ' : 'để ra thẳng chỗ này'}` : 'Kéo vào trong sân')
  }
  /** `blocked`: why not, besides gold. */
  const spend = (cost: number | undefined, full: string | null, cmd: Command, blocked: string | null = null) => {
    const no = cost === undefined ? full : blocked ?? (mine.gold < cost ? `Thiếu ${cost - mine.gold} vàng` : null)
    play(no ? 'no' : 'buy')
    if (no) return setNote(no)
    navigator.vibrate?.(10)
    war.do(cmd)
  }
  const aimPower = (at: Finger | boolean) => {
    view.current?.wide(at === true)
    view.current?.place(typeof at === 'object' ? at : null, POWERS[mine.age].wide + 0.5)
  }
  const strike = (at: Finger | null) => {
    const spot = at ? view.current?.place(at, 1) : view.current?.mark()
    view.current?.place(null)
    if (!spot) return setNote(at ? 'Thả trong sân nhé' : 'Hướng vòng tròn vào sân rồi thả tay')
    if (!spot.power) return setNote('Không thả sát thành địch được')
    navigator.vibrate?.([20, 30, 50])
    war.do({ c: 'power', x: spot.x, z: spot.z })
  }
  /** At whatever was tapped, or else at whatever the phone points at. */
  const fire = useCallback((tapped?: Mark) => {
    const mark = tapped ?? view.current?.mark()
    if (war.snap.camps[side].reload > 0.05 || war.snap.stage !== 'play') return
    if (!mark) return setNote('Hướng vòng tròn vào bàn để ngắm')
    if (!mark.ok) return setNote('Xa quá tầm nỏ')
    navigator.vibrate?.(18)
    did.current.add('fire')
    war.do({ c: 'fire', x: mark.x, z: mark.z, ...(mark.id === undefined ? {} : { id: mark.id }) })
  }, [side, view, war])
  const send = useCallback((go: { ids: number[]; x: number; z: number }) => {
    play('tick')
    navigator.vibrate?.(15)
    did.current.add('move')
    war.do({ c: 'move', ...go })
  }, [war])

  // Another view knows nothing of who was picked.
  useEffect(() => setChief(null), [camera.attempt])

  // One soldier led by hand. His buttons take the place of the others until he falls or is let go of.
  const theirs = snap.rider !== undefined && snap.rider !== seat
  const led = theirs ? undefined : snap.units.find((u) => u.id === mine.lead)
  const act = useCallback((c: Command) => war.do(c), [war])
  const take = () => {
    if (!chief) return
    if (theirs && mine.lead) { play('no'); return setNote(`${friend} đang cầm một lính rồi`) }
    did.current.add('lead')
    play('horn')
    navigator.vibrate?.([20, 30, 20])
    view.current?.letGo()
    setHolding(null)
    setChief(null)
    war.do({ c: 'lead', id: chief.id })
  }
  // When he falls, whoever was nearest to him is one press away.
  const was = useRef<UnitView | null>(null)
  useEffect(() => {
    const u = was.current
    was.current = led ?? null
    if (!u || led || stage !== 'play' || snap.units.some((o) => o.id === u.id)) return
    const far = (o: UnitView) => Math.hypot(o.x - u.x, o.z - u.z)
    const next = snap.units.filter((o) => o.side === side && canLead(o)).sort((a, b) => far(a) - far(b))[0]
    setNote('Lính bạn cầm đã ngã')
    setChief(next ?? null)
  }, [led, stage, snap.units, side])
  // The other row of buttons comes up, and takes what was being dragged out of this one with it.
  useEffect(() => () => {
    if (!carrying.current) return
    carrying.current = false
    setHolding(null)
    view.current?.place(null)
  }, [mine.lead, stage, view])
  const waits = chief && !holding ? chief.id : null
  useEffect(() => {
    if (!waits) return
    const timer = setTimeout(() => setChief(null), 8000)
    return () => clearTimeout(timer)
  }, [waits])
  const slash = () => {
    if (mine.slash > 0.05 || !led) return
    if (!atGate(led) && !snap.units.some((u) => u.side !== side && blowHits(led, u))) return setNote('Lại gần địch hơn rồi hãy ra đòn')
    navigator.vibrate?.([15, 20, 40])
    war.do({ c: 'slash' })
  }

  // A new age is announced across the whole screen.
  const [dawn, setDawn] = useState<Age | null>(null)
  const aged = useRef<{ age: Age; time: number } | null>(null)
  useEffect(() => {
    const was = aged.current
    aged.current = { age: mine.age, time: snap.time }
    if (was && stage === 'play' && mine.age > was.age && snap.time >= was.time && snap.time > 0) setDawn(mine.age)
  }, [mine.age, snap.time, stage])
  useEffect(() => {
    if (dawn === null) return
    const timer = setTimeout(() => setDawn(null), 2200)
    return () => clearTimeout(timer)
  }, [dawn])

  const array = snap.mode === 'quan'
  const playing = ready && stage === 'play' && !array
  const placing = ready && stage === 'place' && !fixing
  const lesson = playing && !war.code ? teach(snap, side, did.current, learned) : null
  const fresh = lesson?.fresh.join()
  useEffect(() => {
    if (!fresh) return
    setLearned((old) => {
      const next = new Set([...Array.from(old), ...fresh.split(',')])
      saveLearned(next)
      return next
    })
  }, [fresh])
  const next = lesson?.next ?? null
  const buying = (lean: boolean) => (['mo', ...FIGHTERS] as const).map((b) => {
    const waiting = mine.queue.filter((q) => q === b).length
    if (!known(b, mine.age) && b !== 'mo') {
      return <Item key={b} lean={lean} icon="🔒" name={SPEC[SINCE[b]][b].name} dim label={`${SPEC[SINCE[b]][b].name}, mở ở thời ${AGES[SINCE[b]]}`} onClick={() => { play('no'); setNote(SINCE[b] > top ? `Màn này chưa có ${SPEC[SINCE[b]][b].name}` : `Lên ${AGES[SINCE[b]]} để mở ${SPEC[SINCE[b]][b].name}`) }} />
    }
    return (
      <Item key={b} lean={lean} icon={<Portrait who={b} age={mine.age} side={side} dim={!!why(b)} className={lean ? 'h-9 w-9' : 'h-10 w-10'} />} name={nameOf(b, mine.age)} price={price(b)} dim={!!why(b)} label={`Mua ${nameOf(b, mine.age)}, ${price(b)} vàng`} done={mine.queue[0] === b ? mine.done : 0} glow={next?.glow === b} onClick={() => buy(b)} {...(b !== 'mo' && { onCarry: (at: Finger) => carry(b, at), onPut: (at: Finger | null) => { carrying.current = false; setHolding(null); if (at) buy(b, at); else view.current?.place(null) } })}>
        {waiting > 0 && <span className="absolute right-0.5 top-0.5 rounded-full bg-accent px-1.5 font-mono text-xs font-bold">{waiting}</span>}
      </Item>
    )
  })
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      onMenu={() => setMenu(true)}
      friends={!!war.code}
      urgent={line === 'over' ? 'Chủ phòng đã đóng phòng' : line === 'full' ? 'Phòng đã đủ hai người' : line !== 'live' && 'Mất kết nối, đang nối lại. Trận đang chờ bạn'}
      status={ready ? <Score war={war} /> : null}
    >
      {playing && !fixing && <Hand view={view} onHold={setHolding} onChief={setChief} onSend={send} onFire={fire} onMiss={() => setNote('Chạm trong sân để lính đi tới đó')} />}
      {placing && !mine.ready && !snap.held && <ArrayHand view={view} war={war} brush={brush} onNote={setNote} />}
      {placing && !snap.held && <ArrayBar war={war} brush={brush} onBrush={setBrush} onNote={setNote} />}
      {ready && !fixing && (
        <div className="pointer-events-none absolute inset-x-0 top-[max(5.25rem,13%)] flex flex-col items-center gap-2 px-5 text-center [@media(max-height:500px)]:top-[4.25rem]">
          {placing && !holding && !note && !army && <div data-testid="how"><Pill>{war.mission ? war.mission.text : 'Chọn loại lính, rồi chạm hoặc quét ngón tay trên nửa sân của bạn'}</Pill></div>}
          {boss && (playing || placing || (array && stage === 'play')) && (
            <div className={cx('w-full max-w-xs rounded-full px-3 py-1.5', GLASS)} role="meter" aria-label={`Trùm ${SPEC[boss.age][boss.kind].name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(boss.hp * 100)}>
              <div className="flex items-center gap-2 text-xs font-semibold"><span>{iconOf(boss.kind, boss.age)} Trùm</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-white transition-[width]" style={{ width: `${boss.hp * 100}%` }} /></span></div>
            </div>
          )}
          {next && !holding && !led && (
            <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl bg-white py-1.5 pl-4 pr-1.5 text-left text-black shadow-lg" data-testid="lesson">
              <p className="text-sm font-medium"><span className="mr-1.5 font-mono text-xs text-black/60">{LESSONS.findIndex((l) => l.id === next.id) + 1}/{LESSONS.length}</span>{next.text}</p>
              <button type="button" onClick={() => { const all = new Set(LESSONS.map((l) => l.id)); saveLearned(all); setLearned(all) }} className={cx('min-h-[44px] shrink-0 rounded-xl px-3 text-sm text-black/70', FOCUS)}>Bỏ qua</button>
            </div>
          )}
          {led && playing && away && <div data-testid="away"><Pill>{{ trái: '⬅ Lính của bạn ở bên trái', phải: 'Lính của bạn ở bên phải ➡', trên: '⬆ Lính của bạn ở phía trên', dưới: '⬇ Lính của bạn ở phía dưới' }[away]}</Pill></div>}
          {(holding || note) && <div role="status"><Pill>{holding ?? note}</Pill></div>}
          {chief && playing && chief.id !== mine.lead && snap.units.some((u) => u.id === chief.id) && <button type="button" onClick={take} className={cx('pointer-events-auto min-h-[48px] rounded-full border border-white/25 bg-accent px-5 text-sm font-semibold', FOCUS)}><span aria-hidden>🎮</span> {holding ? 'Cầm quân' : 'Cầm tiếp'}: {SPEC[chief.age][chief.kind].name}</button>}
        </div>
      )}
      {playing && !fixing && !led && <Crosshair on />}
      {dawn !== null && playing && !menu && <Dawn key={dawn} age={dawn} />}
      {array && stage === 'play' && !war.code && !fixing && !menu && !covered && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          <button type="button" aria-pressed={fast} onClick={() => quicken(!fast)} className={cx('min-h-[48px] rounded-full border border-white/25 px-5 text-sm font-semibold', FOCUS, fast ? 'bg-accent' : 'bg-black/60')}>{fast ? '⏩ Đang tua ×2' : '⏩ Tua nhanh ×2'}</button>
        </div>
      )}
      {ready && fixing && <Fixing adjust={adjust} onChange={setAdjust} onDone={() => setFixing(false)} />}

      {playing && !fixing && led && <Lead view={view} unit={led} slash={mine.slash} left={layout.left} gold={mine.gold} felled={mine.tally.hero} onDo={act} onSlash={slash}>{buying(true)}</Lead>}
      {ready && !fixing && !array && !led && (stage === 'play' || stage === 'count') && (
        <div className={cx('pointer-events-none absolute inset-x-0 bottom-0 grid gap-x-3 gap-y-2 pt-3 [&_button]:pointer-events-auto', SHEET, layout.left ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_auto]')} style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', paddingLeft: 'max(0.75rem, env(safe-area-inset-left))', paddingRight: 'max(0.75rem, env(safe-area-inset-right))' }}>
            <div className={cx('col-span-2 [@media(max-height:500px)]:hidden', layout.left && 'order-first')}><AgeTrack age={mine.age} merit={mine.merit} top={top} /></div>
            <div className="min-w-0 space-y-2 self-end [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-end [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:space-y-0">
              <p className="shrink-0 font-mono text-sm" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
                <span className="text-lg font-bold" data-testid="gold">🪙 {mine.gold}</span>
                <span className="ml-1.5 text-white/85 [@media(max-height:500px)_and_(max-width:760px)]:ml-0 [@media(max-height:500px)_and_(max-width:760px)]:block [@media(max-height:500px)_and_(max-width:760px)]:text-xs">+{Math.round(mine.income)}/giây · quân {army}/{MAX_ARMY}</span>
              </p>
              <div className="flex gap-2 [@media(max-height:500px)]:flex-1">
                <AgeButton merit={mine.merit} age={mine.age} top={top} glow={next?.glow === 'age'} onEvolve={() => { navigator.vibrate?.([30, 40, 60]); war.do({ c: 'age' }) }} onNo={(text) => { play('no'); setNote(text) }} />
                <button type="button" aria-pressed={shop} onClick={() => { play('tick'); setShop(!shop) }} className={cx('min-h-[44px] shrink-0 rounded-2xl border border-white/15 px-3 text-sm font-semibold', FOCUS, shop ? 'bg-white text-black' : 'bg-white/10')}>{shop ? 'Mua lính' : 'Nâng cấp'}</button>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-2xl border border-white/15 bg-white/10 p-1 [@media(max-height:500px)]:w-60 [@media(max-height:500px)]:shrink-0 [@media(max-height:500px)_and_(max-width:760px)]:w-48 [&>button]:[@media(max-height:500px)_and_(max-width:760px)]:text-xs" role="group" aria-label="Lệnh cho cả đội">
                {ORDER.map(([id, text]) => (
                  <button key={id} type="button" aria-pressed={mine.order === id} onClick={() => { play('tick'); war.do({ c: 'order', to: id }) }} className={cx('min-h-[44px] rounded-xl text-sm font-semibold', FOCUS, mine.order === id ? 'bg-white text-black' : 'text-white/85', next?.glow === id && 'animate-pulse bg-accent motion-reduce:animate-none')}>{text}</button>
                ))}
              </div>
            </div>
            <div className={cx('flex flex-col items-center gap-2 self-end [@media(max-height:500px)]:row-span-2', layout.left && 'order-first')}>
              <PowerButton age={mine.age} merit={mine.merit} rest={mine.rest} onAim={aimPower} onStrike={strike} onNo={(text) => { play('no'); setNote(text) }} />
              <FireButton reload={mine.reload} onFire={() => fire()} />
            </div>
          {shop ? (
            <div className="col-span-2 grid grid-cols-4 gap-1.5 [@media(max-height:500px)]:col-span-1">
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
            <div className={cx('col-span-2 grid gap-1.5 [@media(max-height:500px)]:col-span-1 [@media(max-height:500px)]:grid-cols-8', layout.lean ? 'grid-cols-8' : 'grid-cols-4')}>{buying(layout.lean)}</div>
          )}
        </div>
      )}

      {ready && !menu && !fixing && <Notice war={war} snap={snap} side={side} record={record} medals={medals} onExit={onExit} />}

      {ready && !menu && !fixing && !covered && stage === 'play' && snap.offer && !(war.code && snap.held) && <Offer key={snap.wave} cards={snap.offer} hand={snap.hand ?? {}} wave={snap.wave} waits={war.code && turnOf(snap.hand ?? {}) !== seat ? friend : null} onPick={(card) => war.do({ c: 'pick', card })} />}

      {menu && session && <Menu war={war} fast={fast} onFast={quicken} layout={layout} onLayout={(l) => { setLayout(l); saveLayout(l) }} session={session} startedAt={camera.startedAt} onFix={() => { setFixing(true); setMenu(false) }} place={<PlaceButton camera={camera} onDone={() => setMenu(false)} />} onClose={() => setMenu(false)} />}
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
  if (b.wave > a.wave && b.wave > 0) {
    play('horn')
    return b.units.some((u) => u.boss && u.side === other) && b.wave % WAVES.boss === 0 ? `Đợt ${b.wave}: có trùm!` : `Đợt ${b.wave}`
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
