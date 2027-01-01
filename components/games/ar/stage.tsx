'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FOCUS, SECONDARY } from '@/components/tool-ui'
import type { Frame, Session } from '@/lib/games/ar/engine'
import { difference, NONE, undone, type Change, type Look, type Person, type Site } from '@/lib/games/ar/site'
import { BLOCKS, keyOf, MAX_BLOCKS, roofless, SIZES, type Size } from '@/lib/games/ar/world'
import { CameraScreen, Crosshair, cx, HoldButton, MenuSheet, Pill, returnNote, SessionPanel, useCamera } from './camera'
import { Invite } from './invite'
import { FriendTags } from './people'
import { createScene, type SceneView } from './scene'
import { blockSkins } from './textures'
import { useSite } from './use-site'

export const sizeLabel = (s: Size) => (s === 1 ? '1 m' : `${s * 100} cm`)
export function Stage({ site, me, onExit }: { site: Site; /** My id in the room. */ me: string | null; onExit: () => void }) {
  useSite(site)
  const { world, size, line } = site
  const [can, setCan] = useState({ place: false, take: false })
  const [brush, setBrush] = useState(3)
  const [note, setNote] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  /** What this phone did, latest last. Undo takes back my own work, not a friend's. */
  const past = useRef<Change[][]>([])
  const moves = useRef(-1)
  const camera = useCamera<SceneView>({
    name: 'Xây Nhà Quanh Mình',
    where: 'sàn',
    create: (canvas) => {
      moves.current = -1
      return createScene(canvas)
    },
    onFrame: (view, f) => {
      if (site.moves !== moves.current) {
        moves.current = site.moves
        view.setFriends(site.friends())
      }
      view.render(f)
      const aimed = view.aimed()
      site.see(f.eye ? 'build' : 'scan', f.eye && lookFrom(f.eye, aimed?.place ?? null))
      const next = { place: !!aimed?.place, take: !!aimed?.hit }
      setCan((now) => (now.place === next.place && now.take === next.take ? now : next))
    },
    onReturn: (r) => setNote(returnNote(r)),
    onEnd: () => site.see('away', null),
  })
  const { attempt, view: scene, hud, session } = camera

  useEffect(() => { scene.current?.setWorld(world, size) }, [world, size, attempt, scene])
  useEffect(() => { scene.current?.setBrush(brush) }, [brush, attempt, scene])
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
  }, [brush, change, scene, site])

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

  const building = camera.ready
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      onMenu={() => setMenu(true)}
      urgent={line === 'over' ? 'Chủ phòng đã đóng phòng. Nhà chung nằm trên máy chủ phòng' : line === 'full' ? 'Phòng đã đủ người' : line !== 'live' && 'Mất kết nối với phòng, đang nối lại. Bạn vẫn xây tiếp được'}
      status={note ? <Pill>{note}</Pill> : building && hud.sheetSeen && <Pill>Đang thấy tờ giấy</Pill>}
    >
        <div className="absolute inset-x-0 top-0 pt-20" style={{ marginTop: 'env(safe-area-inset-top)', pointerEvents: 'none' }}><FriendTags friends={friends} /></div>
        {building && <Crosshair on={can.place || can.take} />}
        {building && (
          <div className="absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black/70 to-transparent pt-8" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
            <div className="flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" style={{ touchAction: 'pan-x' }} role="group" aria-label="Loại khối">
              {BLOCKS.map((b, i) => <BlockButton key={b.id} type={i} name={b.name} on={brush === i} onPick={() => setBrush(i)} />)}
            </div>
            <div className="flex items-center justify-center gap-5 px-4">
              <HoldButton label="Phá khối" disabled={!can.take} onAct={() => act('break')} className="h-16 w-16 bg-black/60 text-sm">Phá</HoldButton>
              <HoldButton label="Đặt khối" disabled={!can.place} onAct={() => act('place')} className="h-20 w-20 bg-accent text-lg">Đặt</HoldButton>
              <button type="button" onClick={undo} disabled={!past.current.length} className={cx('h-16 w-16 rounded-full border border-white/25 bg-black/60 text-sm font-semibold disabled:opacity-40', FOCUS)}>Hoàn tác</button>
            </div>
          </div>
        )}

        {menu && session && (
          <Menu
            session={session}
            startedAt={camera.startedAt}
            site={site}
            onHouse={() => { change(difference(world, roofless())); setMenu(false) }}
            onClear={() => { change(difference(world, new Map())); setMenu(false) }}
            onRescan={() => { session.rescan(); setMenu(false) }}
            onClose={() => setMenu(false)}
          />
        )}
    </CameraScreen>
  )
}

/** Where the phone is and which way it points (three.js cameras look along their own -Z). */
const lookFrom = ({ p, R }: NonNullable<Frame['eye']>, place: readonly [number, number, number] | null): Look => ({ p, d: [-R[2], -R[5], -R[8]], cell: place && keyOf([...place]) })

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
  const { size, boss, code, people } = site
  const count = site.world.size
  const [sure, setSure] = useState<'house' | 'clear' | null>(null)
  return (
    <MenuSheet onClose={onClose}>
        {code && <Invite code={code} game="xay-nha" title="Xây Nhà Quanh Mình" text={`Vào phòng ${code} xây nhà chung với mình`} />}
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
