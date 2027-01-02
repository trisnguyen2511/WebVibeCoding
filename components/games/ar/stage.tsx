'use client'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FOCUS, SECONDARY } from '@/components/tool-ui'
import { mark } from '@/lib/games/ar/daily'
import { Shrink } from '@/lib/games/ar/mini'
import type { Frame, Session } from '@/lib/games/ar/engine'
import { difference, NONE, undone, type Change, type Look, type Person, type Site } from '@/lib/games/ar/site'
import { cellsOfPlan, keepPlan, loadPlans, modelOf, modelOfDay, planDone, roomFor, todoOf, type Model, type Plan } from '@/lib/games/ar/blueprint'
import { clearing, facing, filling, STAMPS, THING_STAMPS, type Tool } from '@/lib/games/ar/build'
import { MOST_PETS, PET, PETS, savePets, type PetKind } from '@/lib/games/ar/pets'
import { BLOCKS, isSmall, keyOf, MAX_BLOCKS, roofless, SIZES, type Size } from '@/lib/games/ar/world'
import { CameraScreen, Crosshair, cx, HoldButton, MenuSheet, Pill, PlaceButton, returnNote, SessionPanel, useCamera } from './camera'
import { Invite } from './invite'
import { PlanBar, PlanDone, PlanSheet } from './plan-panel'
import { FriendTags } from './people'
import { createScene, type SceneView } from './scene'
import { Shelf } from './shelf'
import { canFilm } from './film'
import { clack } from '@/lib/games/ar/domino-sound'
import { Melody, TUNES } from '@/lib/games/ar/domino-tunes'
import { play, wake } from '@/lib/games/ar/war-sound'
import { blockSkins } from './textures'
import { useSite } from './use-site'
import { pointAt, WatchPanel, type Vigil } from './watch-panel'
import { giftOf, loadNights, opensAt, saveNight, type Watch, type WatchEvent } from '@/lib/games/ar/watch'

export const sizeLabel = (s: Size) => (s === 1 ? '1 m' : `${s * 100} cm`)
const TOOL: [Tool, string][] = [['khoi', 'Từng khối'], ['tuong', 'Tường'], ['san', 'Sàn'], ['do', 'Đồ sẵn']]
const HOW: Record<Tool, string> = {
  khoi: 'Ngắm rồi bấm Đặt, giữ để xây liên tục',
  tuong: 'Giữ Đặt ở chân tường, lia máy lên và sang bên rồi thả',
  san: 'Giữ Đặt ở một góc, lia máy tới góc kia rồi thả. Trần nhà cũng vậy',
  do: 'Ngắm chỗ trống rồi bấm Đặt. Mặt trước quay về phía bạn',
}
const NIGHT = 0.62

export function Stage({ site, me, rises, daily, onExit }: { /** Comes in for the blueprint of the day. */ daily: boolean; site: Site; /** My id in the room. */ me: string | null; /** A house just given: it builds itself the first time it is seen. */ rises: boolean; onExit: () => void }) {
  useSite(site)
  const { world, size, line } = site
  const [can, setCan] = useState({ place: false, take: false })
  const [brush, setBrush] = useState(3)
  const [tool, setTool] = useState<Tool>('khoi')
  const [stamp, setStamp] = useState(THING_STAMPS[0])
  /** Instead of the ready-made thing. */
  const [pet, setPet] = useState<PetKind | null>(null)
  const [night, setNight] = useState(false)
  /** Built as a model on the table, or standing in the middle of it. */
  const [mini, setMini] = useState(false)
  const shrink = useRef(new Shrink())
  const calm = useRef(false)
  useEffect(() => { calm.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches }, [])
  /** How large the wall or floor under the finger is. */
  const [swept, setSwept] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  /** The house is building itself, to look at; `film`: and it is filmed until it stands. */
  const [growing, setGrowing] = useState<{ film: boolean } | null>(null)
  /** What is being built after a plan; only on this phone, the blocks are everybody's. Alone it is still there next time. */
  const [plan, setPlan] = useState<Plan | null>(() => (site.code ? null : loadPlans().now))
  const spent = useRef(site.code ? 0 : loadPlans().now?.seconds ?? 0)
  const [choosing, setChoosing] = useState(false)
  const [finished, setFinished] = useState<{ model: Model; seconds: number; record: boolean } | null>(null)
  const wanted = useMemo(() => plan && cellsOfPlan(plan), [plan])
  const todo = useMemo(() => wanted && todoOf(wanted, world), [wanted, world])
  /** Keeping the fire alight for a night. */
  const seenWatch = useRef<Watch | null>(null)
  const [vigil, setVigil] = useState<Vigil | null>(null)
  const arrows = useRef<(HTMLDivElement | null)[]>([])
  const tune = useRef<{ melody: Melody; down: number; next: number } | null>(null)
  /** What this phone did, latest last. Undo takes back my own work, not a friend's. */
  const past = useRef<Change[][]>([])
  const moves = useRef(-1)
  const camera = useCamera<SceneView>({
    name: 'Xây Nhà Quanh Mình',
    where: 'sàn',
    dim: night || vigil ? NIGHT : 0,
    create: (canvas) => {
      moves.current = -1
      seenWatch.current = null
      return createScene(canvas)
    },
    onFrame: (view, real) => {
      view.toy(shrink.current.step(mini, size, real.dtMs, calm.current))
      const f = real.eye ? { ...real, eye: shrink.current.look(real.eye) } : real
      if (site.moves !== moves.current) {
        moves.current = site.moves
        view.setFriends(site.friends())
      }
      const w = site.watch
      if (w !== seenWatch.current) {
        // Begun or ended, here or on the host's phone.
        seenWatch.current = w
        view.guard(w)
        if (w) { play('horn'); setNote(null) }
        tell()
      }
      // With friends there it does not wait for one's menu.
      if (w && f.eye && (site.people.length > 1 || (!menu && !camera.covered))) {
        const events = w.step(site.world, Math.min(0.1, real.dtMs / 1000), view.pets.list.filter((p) => p.kind === 'cho'))
        if (events.length) heard(view, events)
      }
      view.render(f)
      if (counting.current && f.eye) spent.current += Math.min(0.1, real.dtMs / 1000)
      if (w) pointAt(arrows.current, view.pointers())
      const aimed = view.aimed()
      const t = tune.current
      if (t) {
        const down = view.grown()
        const now = performance.now()
        if (down === null) { tune.current = null; setGrowing(null); setNote(`Xong! Nhà của bạn có ${site.world.size} khối`); play('win') } else if (down > t.down && now >= t.next) {
          t.down = down
          t.next = now + 130
          clack(0.25, t.melody.next(now / 1000))
        }
      }
      const cells = view.sweeping()
      setSwept(cells && sizeOf(cells))
      site.see(f.eye ? 'build' : 'scan', f.eye && lookFrom(f.eye, (!w && aimed?.place) || null))
      const next = { place: !!aimed?.place, take: !!aimed?.hit }
      setCan((now) => (now.place === next.place && now.take === next.take ? now : next))
    },
    onReturn: (r) => setNote(returnNote(r)),
    onEnd: () => {
      if (scene.current) savePets(scene.current.pets.list)
      site.see('away', null)
    },
  })
  const { attempt, view: scene, hud, session } = camera

  useEffect(() => { scene.current?.setWorld(world, size) }, [world, size, attempt, scene])
  useEffect(() => { scene.current?.setBrush(brush) }, [brush, attempt, scene])
  useEffect(() => { scene.current?.setTool(plan ? 'khoi' : tool, pet ? null : stamp) }, [plan, tool, stamp, pet, attempt, scene])
  useEffect(() => { scene.current?.plan(wanted) }, [wanted, attempt, scene])
  const counting = useRef(false)
  counting.current = !!plan && !menu && !choosing && !camera.covered && !vigil && !growing
  const putAway = useCallback((next: Plan | null) => {
    setPlan(next)
    spent.current = 0
    if (!site.code) keepPlan(next && { ...next, seconds: 0 })
  }, [site])
  const draw = (model: Model) => {
    setChoosing(false)
    setFinished(null)
    const eye = scene.current?.gaze() ?? [0, 0, -1]
    const turn = facing(eye)
    const at = roomFor(site.world, model, turn)
    if (!at) return setNote('Quanh đây hết chỗ trống, xoá bớt nhà cũ rồi thử lại')
    putAway({ id: model.id, turn, at })
    setNote(at[0] || at[2] ? 'Bản vẽ nằm cạnh công trình cũ, đi quanh mà xây' : 'Ngắm vào chỗ mờ, giữ nút Xây')
  }
  useEffect(() => {
    if (!plan || !wanted || !todo || todo.left) return
    const model = modelOf(plan.id)
    const seconds = spent.current
    putAway(null)
    if (!model) return
    setFinished({ model, seconds, record: planDone(model.id, seconds) })
    scene.current?.cheer(wanted)
    play('win')
    navigator.vibrate?.([40, 60, 40, 60, 120])
  }, [plan, wanted, todo, putAway, scene])
  const asked = useRef(daily)
  useEffect(() => {
    if (!asked.current || !building || growing) return
    asked.current = false
    // One begun earlier is put aside, unless it is this one.
    if (plan?.id !== modelOfDay().id) draw(modelOfDay())
  })
  // Now and then, and on the way out: how long it has taken so far.
  const layer = todo?.layer
  useEffect(() => {
    if (!plan || site.code) return
    const write = () => keepPlan({ ...plan, seconds: spent.current })
    write()
    return () => { if (loadPlans().now) write() }
  }, [plan, layer, site])
  const dark = night || !!vigil
  useEffect(() => { scene.current?.night(dark) }, [dark, attempt, scene])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 5000)
    return () => clearTimeout(timer)
  }, [note])

  const grow = (film: boolean) => {
    wake()
    setMenu(false)
    setNote(null)
    // The film goes on for a moment over the finished house.
    scene.current?.grow(true, calm.current, film ? 1.8 : 0)
    if (scene.current?.grown() === null) return
    tune.current = { melody: new Melody(TUNES[1]), down: 0, next: 0 }
    setGrowing({ film })
    if (film && !camera.filming) camera.roll()
  }
  const show = useRef(grow)
  show.current = grow
  const stand = () => scene.current?.grow(false)
  const latest = useRef(camera)
  latest.current = camera
  const filmed = useRef(false)
  useEffect(() => {
    if (growing) { filmed.current = growing.film; return }
    if (!filmed.current) return
    filmed.current = false
    if (latest.current.filming) latest.current.roll()
  }, [growing])

  /** The block that the night just held has opened. */
  const gift = useRef<string | null>(null)
  const tell = () => {
    const w = site.watch
    if (!w?.over) gift.current = null
    setVigil(w && { night: w.night, hp: w.hp, left: w.left, felled: w.felled, over: w.over, gift: gift.current })
  }
  /** What a moment of the night sounds like, and how it ended. */
  const heard = (view: SceneView, events: WatchEvent[]) => {
    const w = site.watch
    if (!w) return
    view.watched(events)
    for (const { e } of events) {
      if (e === 'rise') play('tick')
      else if (e === 'gnaw') play('stone')
      else if (e === 'hurt') play('clash')
      else if (e === 'gone') play('fall')
      else if (e === 'bite') { play('boom'); navigator.vibrate?.([60, 40, 60]) } else if (e === 'won') {
        // A friend's nights do not count for the house on this phone.
        if (site.boss) { gift.current = giftOf(w.night, loadNights()); saveNight(w.night) }
        mark('canh-dem')
        play('win')
        navigator.vibrate?.([40, 60, 40, 60, 120])
      } else play('lose')
    }
    tell()
  }
  const guard = (n: number | null) => {
    wake()
    setMenu(false)
    setNote(null)
    if (!site.guard(n)) setNote('Chừa một ô trống gần tờ giấy để nhóm lửa đã')
  }
  const shoot = (at: [number, number] | null) => {
    const view = scene.current
    const shot = view?.shoot(at)
    if (!shot) return
    if (shot.hit !== null) site.hit(shot.hit)
    play('shoot')
    navigator.vibrate?.(8)
    // The picture has them already; here it is only the noise and the numbers.
    for (const { e } of shot.events) play(e === 'gone' ? 'fall' : 'clash')
    tell()
  }

  const change = useCallback((changes: Change[]) => {
    const done = site.edit(changes)
    if (done.length) past.current = [...past.current.slice(-49), done]
    mark('khoi', done.filter((c) => c.to !== NONE).length)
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
  }, [brush, change, scene, site])

  /** Several blocks at once: what a sweep covered, or something ready-made. */
  const many = (what: 'place' | 'break', cells: readonly (readonly [[number, number, number], number])[]) => {
    const eye = scene.current?.eye()
    if (!eye || !cells.length) return
    const changes = what === 'break' ? clearing(site.world, cells.map(([c]) => c)) : filling(site.world, cells, eye)
    if (!changes.length) return setNote(what === 'break' ? 'Ở đó không có khối nào' : site.world.size >= MAX_BLOCKS ? `Đã đủ ${MAX_BLOCKS} khối` : 'Chỗ này hết ô trống rồi')
    if (!change(changes)) return
    navigator.vibrate?.(25)
    setNote(what === 'break' ? `Đã phá ${changes.length} khối` : `Đã đặt ${changes.length} khối`)
  }
  const putReady = () => {
    const view = scene.current
    if (!pet) return many('place', view?.stampAt() ?? [])
    const at = view?.aimed()?.place
    if (!view || !at) return
    if (!view.pets.add(pet, at)) return setNote(`Nuôi tối đa ${MOST_PETS} con thôi`)
    navigator.vibrate?.(25)
    savePets(view.pets.list)
    setNote(`${PET[pet].name} đã vào nhà. Lại gần nhìn thì nó mừng`)
  }
  /** The next block of the plan, whichever kind it is. */
  const fill = () => {
    const cell = scene.current?.aimed()?.place
    const key = cell && keyOf(cell)
    const to = key === null || key === undefined ? undefined : wanted?.get(key)
    if (key === null || key === undefined || to === undefined) return
    const from = site.world.get(key) ?? NONE
    if (from === NONE && site.world.size >= MAX_BLOCKS) return setNote(`Đã đủ ${MAX_BLOCKS} khối`)
    if (!change([{ key, from, to }])) return
    navigator.vibrate?.(10)
    play('tick')
  }
  const sweeps = tool === 'tuong' || tool === 'san'
  const begin = (what: 'place' | 'break') => { if (scene.current?.begin(what === 'break')) navigator.vibrate?.(12) }
  const finish = (what: 'place' | 'break', keep: boolean) => {
    const cells = scene.current?.finish()
    setSwept(null)
    if (keep && cells) many(what, cells.map((c) => [c, brush] as const))
  }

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
  // Whoever leaves the game leaves no night behind.
  useEffect(() => () => { if (site.boss) site.guard(null) }, [site])

  const ready = camera.ready
  const building = ready && !vigil
  const held = loadNights()
  const due = useRef(rises)
  useEffect(() => {
    if (!building || camera.covered || !due.current) return
    due.current = false
    show.current(false)
  }, [building, camera.covered])
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      onMenu={() => setMenu(true)}
      friends={!!site.code}
      urgent={line === 'over' ? 'Chủ phòng đã đóng phòng. Nhà chung nằm trên máy chủ phòng' : line === 'full' ? 'Phòng đã đủ người' : line !== 'live' && 'Mất kết nối với phòng, đang nối lại. Bạn vẫn xây tiếp được'}
      status={swept ? <Pill>{swept}</Pill> : note ? <Pill>{note}</Pill> : building && hud.sheetSeen && !vigil && <Pill>Đang thấy tờ giấy</Pill>}
    >
        <div className="absolute inset-x-0 top-0 pt-20" style={{ marginTop: 'env(safe-area-inset-top)', pointerEvents: 'none' }}>{!vigil && <FriendTags friends={friends} />}</div>
        {ready && vigil && <WatchPanel waits={!site.boss && site.people[0]?.phase !== 'build'} vigil={vigil} arrows={arrows} boss={site.boss} onShoot={shoot} onStop={() => guard(null)} onBuild={() => guard(null)} onAgain={() => guard(vigil.over === 'won' ? vigil.night + 1 : vigil.night)} />}
        {building && growing && (
          <div className="absolute inset-x-0 bottom-0 flex justify-center" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
            <button type="button" onClick={stand} className={cx('min-h-[48px] rounded-full border border-white/25 bg-black/60 px-6 text-sm font-semibold', FOCUS)}>Dựng xong luôn</button>
          </div>
        )}
        {building && !growing && <Crosshair on={can.place || can.take} />}
        {building && !growing && plan && todo && <PlanBar model={modelOf(plan.id) as Model} todo={todo} place={can.place} take={can.take} onPlace={fill} onTake={() => act('break')} onStop={() => putAway(null)} />}
        {building && !growing && finished && !choosing && <PlanDone {...finished} onMore={() => setChoosing(true)} onGrow={() => { setFinished(null); grow(false) }} onClose={() => setFinished(null)} />}
        {building && !growing && !plan && !finished && (
          <div className="absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black/70 to-transparent pb-[max(1rem,env(safe-area-inset-bottom))] pt-8 [@media(max-height:350px)]:space-y-1 [@media(max-height:350px)]:pb-2">
            {tool === 'do' ? (
              <div className="flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" style={{ touchAction: 'pan-x' }} role="group" aria-label="Đồ dựng sẵn">
                {THING_STAMPS.map((s) => <BlockButton key={s.id} type={s.blocks[0][1]} name={s.name} on={!pet && stamp === s} locked={false} onPick={() => { setStamp(s); setPet(null) }} />)}
                {STAMPS.map((s) => (
                  <button key={s.id} type="button" aria-pressed={!pet && stamp === s} onClick={() => { setStamp(s); setPet(null) }} className={cx('w-[4.5rem] shrink-0 rounded-xl border-2 bg-black/60 p-1.5 text-center', FOCUS, !pet && stamp === s ? 'border-white' : 'border-transparent')}>
                    <span aria-hidden className="block h-9 text-2xl leading-9">{s.icon}</span>
                    <span className="mt-1 block truncate text-xs [@media(max-height:350px)]:sr-only">{s.name}</span>
                  </button>
                ))}
                {PETS.map((k) => (
                  <button key={k} type="button" aria-pressed={pet === k} onClick={() => setPet(k)} className={cx('w-[4.5rem] shrink-0 rounded-xl border-2 bg-accent/60 p-1.5 text-center', FOCUS, pet === k ? 'border-white' : 'border-transparent')}>
                    <span aria-hidden className="block h-9 text-2xl leading-9">{PET[k].icon}</span>
                    <span className="mt-1 block truncate text-xs [@media(max-height:350px)]:sr-only">{PET[k].name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" style={{ touchAction: 'pan-x' }} role="group" aria-label="Loại khối">
                {BLOCKS.map((b, i) => !isSmall(i) && <BlockButton key={b.id} type={i} name={b.name} on={brush === i} locked={opensAt(i) > held} onPick={() => (opensAt(i) > held ? setNote(`Giữ được lửa qua đêm ${opensAt(i)} thì mở khối ${b.name}`) : setBrush(i))} />)}
              </div>
            )}
            <div className="space-y-3 [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:justify-between [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:space-y-0">
            <div className="mx-3 grid grid-cols-4 gap-1 rounded-xl border border-white/20 bg-black/60 p-1 [@media(max-height:500px)]:w-96" role="group" aria-label="Cách xây">
              {TOOL.map(([id, name]) => (
                <button key={id} type="button" aria-pressed={tool === id} onClick={() => { setTool(id); setNote(HOW[id]) }} className={cx('min-h-[44px] rounded-lg text-sm font-semibold', FOCUS, tool === id ? 'bg-white text-black' : 'text-white/85')}>{name}</button>
              ))}
            </div>
            <div className="flex items-center justify-center gap-5 px-4">
              {sweeps ? (
                <>
                  <SweepButton label="Phá cả vùng" disabled={!can.take} onBegin={() => begin('break')} onEnd={(keep) => finish('break', keep)} className="h-16 w-16 bg-black/60 text-sm">Phá</SweepButton>
                  <SweepButton label="Đặt cả vùng" disabled={!can.place} onBegin={() => begin('place')} onEnd={(keep) => finish('place', keep)} className="h-20 w-20 bg-accent text-lg">Đặt</SweepButton>
                </>
              ) : (
                <>
                  <HoldButton label="Phá khối" disabled={!can.take} onAct={() => act('break')} className="h-16 w-16 bg-black/60 text-sm">Phá</HoldButton>
                  {tool === 'do'
                    ? <button type="button" aria-label={pet ? `Thả ${PET[pet].name}` : `Đặt ${stamp.name}`} aria-disabled={!can.place} onClick={putReady} className={cx('h-20 w-20 shrink-0 rounded-full border border-white/25 bg-accent font-display text-lg font-semibold', FOCUS, !can.place && 'opacity-40')}>{pet ? 'Thả' : 'Đặt'}</button>
                    : <HoldButton label="Đặt khối" disabled={!can.place} onAct={() => act('place')} className="h-20 w-20 bg-accent text-lg">Đặt</HoldButton>}
                </>
              )}
              <button type="button" onClick={undo} disabled={!past.current.length} className={cx('h-16 w-16 rounded-full border border-white/25 bg-black/60 text-xs font-semibold disabled:opacity-40', FOCUS)}>Hoàn tác</button>
            </div>
            </div>
          </div>
        )}

        {building && !growing && !camera.covered && !menu && (
          <button type="button" aria-pressed={mini} onClick={() => { setMini(!mini); navigator.vibrate?.(20); setNote(mini ? 'Bạn đang đứng trong nhà, kích thước thật' : 'Mô hình thu nhỏ: ngồi một chỗ mà xây') }} className={cx('absolute left-3 top-[max(13rem,30%)] z-[1] flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 px-3.5 text-sm font-semibold [@media(max-height:500px)]:top-[4.75rem]', FOCUS, mini ? 'bg-accent' : 'bg-black/50')} style={{ left: 'max(0.75rem, env(safe-area-inset-left))' }}>
            <span aria-hidden>{mini ? '🏠' : '🔍'}</span>{mini ? 'Vào trong nhà' : 'Thu nhỏ'}
          </button>
        )}
        {building && !growing && !plan && !camera.covered && !menu && (
          <button type="button" onClick={() => setChoosing(true)} className={cx('absolute left-3 top-[calc(max(13rem,30%)+6.5rem)] z-[1] flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-3.5 text-sm font-semibold [@media(min-height:501px)_and_(max-height:640px)]:left-44 [@media(min-height:501px)_and_(max-height:640px)]:top-[max(13rem,30%)] [@media(max-height:500px)]:left-44 [@media(max-height:500px)]:top-[4.75rem]', FOCUS)} style={{ marginLeft: 'max(0px, calc(env(safe-area-inset-left) - 0.75rem))' }}>
            <span aria-hidden>📐</span>Bản vẽ
          </button>
        )}
        {choosing && <PlanSheet onPick={draw} onClose={() => setChoosing(false)} />}
        {building && !growing && !plan && !camera.covered && !menu && site.boss && (
          <button type="button" onClick={() => guard(loadNights() + 1)} className={cx('absolute left-3 top-[calc(max(13rem,30%)+3.25rem)] z-[1] flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-3.5 text-sm font-semibold [@media(max-height:500px)]:left-72 [@media(max-height:500px)]:top-[4.75rem]', FOCUS)} style={{ marginLeft: 'max(0px, calc(env(safe-area-inset-left) - 0.75rem))' }}>
            <span aria-hidden>🔥</span>Canh đêm
          </button>
        )}
        {menu && session && (
          <Menu
            session={session}
            startedAt={camera.startedAt}
            site={site}
            pets={scene.current?.pets.list.length ?? 0}
            onPets={() => { scene.current?.pets.clear(); savePets([]); setMenu(false) }}
            guarding={!!vigil}
            night={night}
            onNight={() => { setNight(!night); setMenu(false) }}
            onEdit={change}
            onGrow={grow}
            onHouse={() => { change(difference(world, roofless())); if (plan) putAway(null); setMenu(false) }}
            onShelf={() => { if (plan) putAway(null); setMenu(false) }}
            onClear={() => { change(difference(world, new Map())); setMenu(false) }}
            place={<PlaceButton camera={camera} onDone={() => setMenu(false)} />}
            onClose={() => setMenu(false)}
          />
        )}
    </CameraScreen>
  )
}

const sizeOf = (cells: readonly (readonly number[])[]) => {
  const [w, h, d] = [0, 1, 2].map((i) => Math.abs(cells[cells.length - 1][i] - cells[0][i]) + 1)
  return `${Math.max(w, d)} × ${h > 1 ? h : Math.min(w, d)} · ${cells.length} khối`
}

/** Down where it starts, up where it ends. */
function SweepButton({ label, disabled, onBegin, onEnd, className, children }: { label: string; disabled: boolean; onBegin: () => void; onEnd: (keep: boolean) => void; className: string; children: string }) {
  const down = useRef(false)
  const end = (keep: boolean) => {
    if (!down.current) return
    down.current = false
    onEnd(keep)
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); down.current = true; onBegin() }}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
      onLostPointerCapture={() => end(false)}
      className={cx('shrink-0 rounded-full border border-white/25 font-display font-semibold transition-opacity', FOCUS, disabled && 'opacity-40', className)}
      style={{ touchAction: 'none' }}
    >
      {children}
    </button>
  )
}

/** Where the phone is and which way it points (three.js cameras look along their own -Z). */
const lookFrom = ({ p, R }: NonNullable<Frame['eye']>, place: readonly [number, number, number] | null): Look => ({ p, d: [-R[2], -R[5], -R[8]], cell: place && keyOf([...place]) })

let pictures: string[] | null = null
/** Painted once, not once for every button. */
const pictureOf = (type: number) => (pictures ??= blockSkins().map((s) => s.side.toDataURL()))[type]

function BlockButton({ type, name, on, locked, onPick }: { type: number; name: string; on: boolean; locked: boolean; onPick: () => void }) {
  const [url] = useState(() => pictureOf(type))
  return (
    <button type="button" aria-pressed={on} aria-label={locked ? `${name}, chưa mở` : undefined} onClick={onPick} className={cx('relative w-[4.5rem] shrink-0 rounded-xl border-2 bg-black/60 p-1.5 text-center', FOCUS, on ? 'border-white' : 'border-transparent')}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className={cx('mx-auto h-9 w-9 rounded-md', locked && 'opacity-35')} draggable={false} />
      {locked && <span aria-hidden className="absolute inset-x-0 top-2.5 text-lg">🔒</span>}
      <span className="mt-1 block truncate text-xs [@media(max-height:350px)]:sr-only">{name}</span>
    </button>
  )
}

function Menu({ session, startedAt, site, pets, onPets, guarding, night, onNight, onEdit, onGrow, onHouse, onShelf, onClear, place, onClose }: {
  session: Session
  startedAt: number
  site: Site
  pets: number
  onPets: () => void
  /** A night is on: nothing may change under it. */
  guarding: boolean
  night: boolean
  onNight: () => void
  onEdit: (c: Change[]) => void
  onGrow: (film: boolean) => void
  onHouse: () => void
  /** A house from the shelf stands there now. */
  onShelf: () => void
  onClear: () => void
  place: ReactNode
  onClose: () => void
}) {
  const { size, boss, code, people } = site
  const count = site.world.size
  const [sure, setSure] = useState<'house' | 'clear' | null>(null)
  return (
    <MenuSheet onClose={onClose}>
        {code && <Invite code={code} game="xay-nha" title="Xây Nhà Quanh Mình" text={`Vào phòng ${code} xây nhà chung với mình`} />}
        {guarding ? (
          <p className="text-sm text-fg/70">Đang canh đêm. Thôi canh rồi thì đổi được nhà, cỡ khối và kho nhà.</p>
        ) : boss ? (
          <div>
            <p className="mb-1.5 text-sm text-fg/80">Cạnh một khối</p>
            <SizePicker value={size} onChange={(s) => site.setSize(s)} />
          </div>
        ) : (
          <p className="text-sm text-fg/70">Cỡ khối, nhà mẫu và xoá hết do chủ phòng chọn.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {!guarding && boss && <button type="button" className={SECONDARY} onClick={() => (count && sure !== 'house' ? setSure('house') : onHouse())}>{sure === 'house' ? 'Thay công trình cũ?' : 'Nhà mẫu chưa nóc'}</button>}
          {!guarding && boss && <button type="button" className={SECONDARY} disabled={!count} onClick={() => (sure !== 'clear' ? setSure('clear') : onClear())}>{sure === 'clear' ? `Xoá ${count} khối?` : 'Xoá hết'}</button>}
          {!guarding && <button type="button" className={SECONDARY} aria-pressed={night} onClick={onNight}>{night ? 'Trở lại ban ngày' : 'Ban đêm'}</button>}
          {place}
          {!guarding && count > 0 && <button type="button" className={cx(SECONDARY, !canFilm() && 'col-span-2')} onClick={() => onGrow(false)}>Xem nhà tự mọc</button>}
          {!guarding && count > 0 && canFilm() && <button type="button" className={SECONDARY} onClick={() => onGrow(true)}><span aria-hidden>🎬</span> Quay nhà tự mọc</button>}
          {!guarding && pets > 0 && <button type="button" className={cx(SECONDARY, 'col-span-2')} onClick={onPets}>Cho {pets} con thú về</button>}
        </div>
        {!guarding && boss && <Shelf site={site} edit={onEdit} onOpen={onShelf} />}
        <SessionPanel session={session} startedAt={startedAt} game="Xây Nhà" played={`${count} khối ${sizeLabel(size)}${people.length > 1 ? `, ${people.length} người` : ''}`} />
    </MenuSheet>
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
