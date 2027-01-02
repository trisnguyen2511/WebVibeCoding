'use client'
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type PointerEvent, type ReactNode } from 'react'
import { FOCUS, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { mark } from '@/lib/games/ar/daily'
import { COLORS, MOST } from '@/lib/games/ar/domino'
import { LONGEST, PICTURES, sizeOf } from '@/lib/games/ar/domino-art'
import { saveFell, saveStars } from '@/lib/games/ar/domino-keep'
import type { Floor } from '@/lib/games/ar/domino-room'
import { clack, set, struck } from '@/lib/games/ar/domino-sound'
import { Melody, TUNES, type Tune } from '@/lib/games/ar/domino-tunes'
import { PACE, RAINBOW, SHAPES, type Size, type Tool, type Yard } from '@/lib/games/ar/domino-yard'
import { play, setSound, soundOn } from '@/lib/games/ar/war-sound'
import { CameraScreen, cx, MenuSheet, Pill, PlaceButton, returnNote, SessionPanel, useCamera } from './camera'
import { createDominoScene, type DominoView } from './domino-scene'
import { useSite } from './use-site'

const THINGS: readonly [Tool, string, string][] = [['bong', '⚽', 'Bóng'], ['chuong', '🔔', 'Chuông'], ['phao', '🎉', 'Pháo'], ['binh', '🏺', 'Bình hoa']]
const Row = () => (
  <svg viewBox="0 0 32 32" className="mx-auto h-8 w-8">{[1, 2, 3, 4].map((i) => <rect key={i} x={i * 6.4 - 3} y={9} width={4} height={17} rx={1.2} fill={COLORS[i]} transform={`rotate(${i * 5 - 4} ${i * 6.4 - 1} 26)`} />)}</svg>
)
const TOOLS: readonly [Tool, ReactNode, string][] = [['rai', <Row key="rai" />, 'Rải'], ['xoa', '🧽', 'Xoá'], ['chu', <span key="chu" className="font-display font-bold">Aa</span>, 'Viết chữ'], ...PICTURES.map((p): [Tool, ReactNode, string] => [p.id, p.icon, p.name]), ...SHAPES.map((s): [Tool, ReactNode, string] => [s.id, s.icon, s.name]), ...THINGS]
const HOW: Partial<Record<Tool, string>> = {
  rai: 'Vuốt trên sàn, hoặc giữ ngón tay rồi đi tới đâu rải tới đó',
  xoa: 'Vuốt qua những quân muốn bỏ',
  chu: 'Gõ chữ rồi chạm xuống sàn, chữ quay về phía bạn',
  bong: 'Chạm xuống sàn. Domino đổ trúng thì bóng lăn đi',
  chuong: 'Chạm xuống sàn để đặt chuông',
  phao: 'Chạm xuống sàn. Domino đổ trúng thì pháo nổ',
  binh: 'Chạm xuống sàn để đặt bình hoa dễ vỡ',
}

export function DominoStage({ yard, floor, size, tune: first, onExit, onNext }: { yard: Yard; /** In a room. */ floor?: Floor; size: Size; tune: Tune; onExit: () => void; /** To the puzzle after this one. */ onNext: (() => void) | null }) {
  useSite(yard)
  useSite(floor ?? null)
  const [menu, setMenu] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [sound, setLoud] = useState(soundOn)
  const [tune, setTune] = useState(first)
  const [news, setNews] = useState<{ record: boolean } | null>(null)
  const finger = useRef<{ id: number; x: number; y: number; down: boolean } | null>(null)
  const melody = useRef(new Melody(first))
  const last = useRef(0)
  const count = useRef(0)
  const still = useRef(false)
  const camera = useCamera<DominoView>({
    name: 'Domino Quanh Phòng',
    where: size === 'ban' ? 'bàn' : 'sàn',
    create: createDominoScene,
    onFrame: (view, f) => {
      const now = performance.now()
      const dt = Math.min(0.1, (now - last.current) / 1000)
      last.current = now
      view.show(yard, size)
      if (f.eye && !still.current) {
        for (const h of yard.advance(dt * PACE[size])) {
          if (h.kind === 'quan') clack(h.loud, melody.current.next(now / 1000))
          else struck(h.kind)
          if (h.kind !== 'quan') navigator.vibrate?.(h.kind === 'phao' ? [20, 30, 60] : 25)
          view.happened(h)
        }
      }
      // The finger may rest while the phone moves: the line goes on all the same.
      const o = finger.current
      const at = o && f.eye && !still.current ? view.spot(o.x, o.y) : null
      if (o && at && yard.stage === 'build') {
        if (o.down) yard.move(at.x, at.z)
        else { o.down = true; const said = yard.down(at.x, at.z, at.turn); if (said) { play('no'); setNote(said) } }
        if (yard.pieces.length > count.current) set()
      }
      count.current = yard.pieces.length
      view.touch(at, yard.tool === 'xoa')
      if (floor) {
        floor.see(f.eye ? 'build' : 'scan')
        floor.point(yard.stage === 'build' ? at : null)
        view.hands(floor.hands)
      }
      view.render(f)
    },
    onReturn: (r) => { if (r.metres > 0.03) setNote(returnNote(r)) },
    // The yard outlives this camera: no stroke may stay open in it.
    onEnd: () => { finger.current = null; yard.up(); floor?.point(null); floor?.see('away') },
  })
  const { ready, session, startedAt, covered } = camera
  still.current = menu || covered

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 3500)
    return () => clearTimeout(timer)
  }, [note])

  const { stage, result, level, tool } = yard
  const before = useRef(stage)
  useEffect(() => {
    // A friend may have given the push.
    if (before.current !== 'run' && stage === 'run') { melody.current = new Melody(tune); setNote(null) }
    if (before.current !== 'done' && stage === 'done' && result) {
      mark('do-quan', result.fell)
      if (result.stars) mark('rung-chuong')
      if (level) {
        saveStars(level.id, result.stars)
        play(result.stars ? 'win' : 'lose')
        setNews({ record: false })
      } else {
        const record = saveFell(result.fell)
        if (!result.left && result.fell > 9) play('win')
        setNews({ record })
      }
      navigator.vibrate?.(result.left ? 60 : [40, 60, 120])
    }
    before.current = stage
  }, [stage, result, level, tune])
  const line = floor?.line
  useEffect(() => {
    if (line === 'over') setNote('Chủ phòng đã đóng phòng. Bạn chơi tiếp một mình được')
    else if (line === 'lost') setNote('Mất kết nối với phòng, đang nối lại…')
  }, [line])

  const { view } = camera
  const lift = useCallback(() => {
    const o = finger.current
    finger.current = null
    if (!o) return
    // Gone again before the next picture: a tap all the same.
    const at = o.down ? null : view.current?.spot(o.x, o.y)
    const said = at ? yard.down(at.x, at.z, at.turn) ?? yard.up() : o.down ? yard.up() : null
    if (said) { play('no'); setNote(said) }
  }, [yard, view])
  const pick = (t: Tool) => { yard.tool = t; yard.told(); setNote(HOW[t] ?? 'Chạm vào chỗ trống trên sàn để xếp cả hình') }
  const push = () => {
    lift()
    if (yard.push()) { setNote(null); navigator.vibrate?.(30) } else setNote('Rải vài quân đã nhé')
  }
  const building = ready && stage === 'build' && !covered
  const bells = level ? yard.pieces.filter((p) => p.kind === 'chuong').length : 0
  const rung = yard.run ? yard.pieces.filter((p) => p.kind === 'chuong' && yard.run?.falls.has(p.id)).length : 0
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      friends={!!floor}
      onMenu={() => setMenu(true)}
      status={ready ? (
        <div className="mx-auto flex w-fit items-center gap-3 rounded-2xl bg-black/65 px-4 py-1.5 text-center">
          {level && <Fact name="Chuông" value={`${rung}/${bells}`} />}
          {stage === 'build'
            ? level ? <Fact name="Còn" value={yard.stock - yard.used} /> : <Fact name="Quân" value={`${yard.dominoes}/${MOST}`} />
            : <Falling yard={yard} />}
          {level && <Fact name="3 sao" value={`≤ ${level.par[0]}`} />}
        </div>
      ) : null}
    >
      {building && !menu && <Finger finger={finger} onLift={lift} />}
      {ready && !menu && !covered && (
        <div className="pointer-events-none absolute inset-x-0 top-[max(5.25rem,13%)] flex justify-center px-5 text-center [@media(max-height:500px)]:top-[4.25rem]">
          {note ? <div role="status"><Pill>{note}</Pill></div> : building && yard.used === 0 && <Pill>{level ? <><b>{level.name}.</b> {level.text}</> : 'Vuốt ngón tay trên sàn để rải domino'}</Pill>}
        </div>
      )}
      {building && !menu && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-2.5 bg-gradient-to-t from-black/75 to-transparent pt-8 [&_button]:pointer-events-auto [@media(max-height:500px)]:space-y-1" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
          {!level && tool === 'chu' && (
            <label className="pointer-events-auto mx-auto flex w-[min(22rem,calc(100%-1.5rem))] items-center gap-3 rounded-2xl bg-black/65 py-1.5 pl-1.5 pr-4">
              <input aria-label="Chữ xếp bằng domino" className={cx('h-11 min-w-0 flex-1 rounded-xl border border-white/25 bg-transparent px-3 text-base font-semibold uppercase placeholder:normal-case placeholder:text-white/60', FOCUS)} value={yard.words} maxLength={LONGEST + 4} placeholder="Tên của bạn" enterKeyHint="done" autoComplete="off" onChange={(e) => { yard.words = e.target.value; yard.told() }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
              <span className="shrink-0 font-mono text-sm">{yard.art ? sizeOf(yard.art) : 0} quân</span>
            </label>
          )}
          {!level && (tool === 'chu' || PICTURES.some((p) => p.id === tool)) && (
            <div className="flex justify-center">
              <button type="button" aria-pressed={yard.secret} onClick={() => { yard.secret = !yard.secret; yard.told(); setNote(yard.secret ? 'Mặt trước toàn màu trắng, đổ xuống mới lộ hình' : 'Dựng lên là thấy hình luôn') }} className={cx('h-11 rounded-full border border-white/25 px-4 text-sm font-semibold', FOCUS, yard.secret ? 'bg-white text-black' : 'bg-black/60')}>🙈 Giấu hình</button>
            </div>
          )}
          {!level && tool !== 'xoa' && !PICTURES.some((p) => p.id === tool) && !THINGS.some(([t]) => t === tool) && (
            <div className="flex justify-center gap-0.5 px-3" role="group" aria-label="Màu domino">
              {[RAINBOW, ...COLORS.map((_, i) => i)].map((c) => (
                <button key={c} type="button" aria-label={c === RAINBOW ? 'Bảy màu' : `Màu ${c + 1}`} aria-pressed={yard.color === c} onClick={() => { yard.color = c; yard.told() }} className={cx('grid h-11 w-10 place-items-center rounded-full', FOCUS)}>
                  <span aria-hidden className={cx('block h-7 w-7 rounded-full border-2', yard.color === c ? 'border-white' : 'border-black/40')} style={{ background: c === RAINBOW ? `conic-gradient(${COLORS.slice(1).join(',')},${COLORS[1]})` : COLORS[c] }} />
                </button>
              ))}
            </div>
          )}
          {/* Lying on its side, a phone has no height to spare: tools and buttons share a row. */}
          <div className="space-y-2.5 [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:space-y-0">
            <div className={cx('pointer-events-auto flex min-w-0 flex-1 gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]', level && 'justify-center')} style={{ touchAction: 'pan-x' }} role="group" aria-label="Dụng cụ">
              {(level ? TOOLS.slice(0, 2) : TOOLS).map(([id, icon, name]) => (
                <button key={id} type="button" aria-pressed={tool === id} onClick={() => pick(id)} className={cx('w-[4.25rem] shrink-0 rounded-xl border-2 bg-black/60 p-1.5 text-center', FOCUS, tool === id ? 'border-white' : 'border-transparent')}>
                  <span aria-hidden className="block h-8 text-2xl leading-8">{icon}</span>
                  <span className="mt-0.5 block truncate text-xs">{name}</span>
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center justify-center gap-4 px-4 [@media(max-height:500px)]:gap-2">
              <button type="button" onClick={() => yard.undo()} disabled={!yard.canUndo} className={cx('h-14 w-20 rounded-full border border-white/25 bg-black/60 text-sm font-semibold disabled:opacity-40', FOCUS)}>Hoàn tác</button>
              <button type="button" onClick={push} className={cx('h-16 w-32 rounded-full border border-white/25 bg-accent font-display text-xl font-semibold', FOCUS)}>Đẩy!</button>
              {level
                ? <button type="button" aria-pressed={yard.hinting} onClick={() => { yard.hinting = !yard.hinting; yard.told() }} className={cx('h-14 w-20 rounded-full border border-white/25 text-sm font-semibold', FOCUS, yard.hinting ? 'bg-white text-black' : 'bg-black/60')}>Gợi ý</button>
                : <button type="button" onClick={() => yard.clear()} disabled={!yard.pieces.length} className={cx('h-14 w-20 rounded-full border border-white/25 bg-black/60 text-sm font-semibold disabled:opacity-40', FOCUS)}>Xoá hết</button>}
            </div>
          </div>
        </div>
      )}
      {ready && stage === 'done' && result && !menu && !covered && (
        <div className="absolute inset-x-0 bottom-0 z-[2] p-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          <div className="mx-auto max-w-md rounded-2xl bg-black/80 p-5 text-center" data-testid="card" role="alert">
            <p className="font-display text-2xl font-bold">{level ? verdict(yard) : result.left ? `Đổ ${result.fell} quân` : result.fell > 1 ? `Đổ sạch ${result.fell} quân!` : 'Một quân thôi à?'}</p>
            {level && !yard.shownHow && <p className="mt-1 text-2xl" aria-label={`${result.stars} trên 3 sao`}>{[1, 2, 3].map((n) => <span key={n} aria-hidden className={result.stars >= n ? '' : 'opacity-30 grayscale'}>⭐</span>)}</p>}
            <p className="mt-1 text-sm text-white/80">{told(yard)}{news?.record ? '. Kỷ lục mới của bạn!' : ''}</p>
            {floor && floor.people.length > 1 && <p className="mt-1 text-sm text-white/80">{floor.shares.map((s) => `${s.name} ${s.count}`).join(' · ')} quân</p>}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {level && !result.stars && !yard.shownHow && <button type="button" onClick={() => yard.showWay()} className={SECONDARY}>Xem cách làm</button>}
              <button type="button" onClick={() => { if (yard.shownHow) yard.clear(); else yard.again() }} className={level && result.stars && onNext ? SECONDARY : PRIMARY}>{yard.shownHow ? 'Tự làm' : 'Dựng lại'}</button>
              {level && result.stars > 0 && onNext && <button type="button" onClick={onNext} className={PRIMARY}>Thử thách tiếp</button>}
            </div>
          </div>
        </div>
      )}
      {menu && (
        <MenuSheet onClose={() => setMenu(false)}>
          <div>
            <p className="mb-1.5 text-sm text-fg/80">Domino đổ theo bài</p>
            <TunePicker value={tune} onPick={(t) => { setTune(t); melody.current = new Melody(t) }} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={SECONDARY} aria-pressed={sound} onClick={() => { setSound(!sound); setLoud(!sound) }}>Âm thanh: {sound ? 'bật' : 'tắt'}</button>
            {stage !== 'build' && <button type="button" className={SECONDARY} onClick={() => { yard.again(); setMenu(false) }}>Dựng lại</button>}
            {level && <button type="button" className={SECONDARY} onClick={() => { yard.clear(); setMenu(false) }}>Làm lại từ đầu</button>}
            <PlaceButton camera={camera} onDone={() => setMenu(false)} />
          </div>
          {session && <SessionPanel session={session} startedAt={startedAt} game="Domino Quanh Phòng" played={`${yard.dominoes} quân`} />}
        </MenuSheet>
      )}
    </CameraScreen>
  )
}

const verdict = (y: Yard) => {
  const r = y.result
  if (!r || !y.level) return ''
  if (r.broken) return 'Ôi, vỡ bình hoa rồi!'
  if (r.rung < r.bells) return r.rung ? `Mới rung ${r.rung}/${r.bells} chuông` : 'Chưa chuông nào rung'
  return y.shownHow ? 'Cách làm là vậy đó' : r.stars === 3 ? 'Tuyệt vời!' : 'Rung hết chuông rồi!'
}
const told = (y: Yard) => {
  const r = y.result
  if (!r) return ''
  if (y.level && r.stars > 0) return r.stars === 3 ? `Dùng ${y.used} quân` : `Dùng ${y.used} quân. ${r.stars === 2 ? `Ba sao cần ≤ ${y.level.par[0]}` : `Hai sao cần ≤ ${y.level.par[1]}`}`
  if (y.level && !r.left) return r.broken ? 'Thử đi vòng xa hơn một chút' : 'Hàng chưa tới chuông. Dựng lại rồi nối thêm nhé'
  return r.left ? `Còn ${r.left} quân đứng. Dựng lại rồi nối chỗ hở nhé` : `Trong ${r.seconds.toFixed(1).replace('.', ',')} giây`
}

/** The count goes up ten times a second while they fall. */
function Falling({ yard }: { yard: Yard }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setN(yard.run?.count ?? 0), 100)
    return () => clearInterval(timer)
  }, [yard])
  return <Fact name="Đã đổ" value={yard.result?.fell ?? n} />
}
const Fact = ({ name, value }: { name: string; value: ReactNode }) => (
  <span className="leading-tight"><span className="block text-[11px] text-white/75">{name}</span><span className="font-mono text-base font-bold">{value}</span></span>
)

export function TunePicker({ value, onPick }: { value: Tune; onPick: (t: Tune) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Bài nhạc">
      {TUNES.map((t) => <button key={t.id} type="button" aria-pressed={value.id === t.id} onClick={() => onPick(t)} className={cx('min-h-[44px] rounded-xl border px-3 text-sm', FOCUS, value.id === t.id ? 'border-accent bg-accent/15 font-semibold' : 'border-border bg-background')}><span aria-hidden className="mr-1.5">{t.icon}</span>{t.name}</button>)}
    </div>
  )
}

/** The whole screen is the floor: where the finger is, looked at anew for every picture. */
function Finger({ finger, onLift }: { finger: MutableRefObject<{ id: number; x: number; y: number; down: boolean } | null>; onLift: () => void }) {
  const gone = useRef(onLift)
  gone.current = onLift
  useEffect(() => () => gone.current(), [])
  const at = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }
  }
  const end = (e: PointerEvent) => { if (finger.current?.id === e.pointerId) onLift() }
  return (
    <div
      data-testid="floor"
      className="absolute inset-0"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (finger.current) return
        // While somebody types, the first touch only puts the keyboard away: it has pushed everything out of place.
        if (document.activeElement instanceof HTMLInputElement) return document.activeElement.blur()
        e.currentTarget.setPointerCapture(e.pointerId)
        finger.current = { id: e.pointerId, ...at(e), down: false }
      }}
      onPointerMove={(e) => { if (finger.current?.id === e.pointerId) Object.assign(finger.current, at(e)) }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  )
}
