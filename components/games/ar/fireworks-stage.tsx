'use client'
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react'
import { FIELD, FOCUS, SECONDARY } from '@/components/tool-ui'
import { mark } from '@/lib/games/ar/daily'
import { addCount, COUNTDOWN, KINDS, MESSAGE_MAX, saveMessage, tidyMessage, toMidnight, type Kind, type Size } from '@/lib/games/ar/fireworks'
import { GuestParty, type Party } from '@/lib/games/ar/fireworks-room'
import { heard } from '@/lib/games/ar/fireworks-sound'
import { setSound, soundOn } from '@/lib/games/ar/war-sound'
import { CameraScreen, cx, MenuSheet, Pill, PlaceButton, returnNote, SessionPanel, useCamera } from './camera'
import { canFilm } from './film'
import { createFireworksScene, type FireworksView } from './fireworks-scene'
import { useSite } from './use-site'

/** Seconds between rockets while the finger stays down. */
const AGAIN = 0.42
/** The show stands this far in front of the player, in heights of a burst. */
/** Looking further down than this, the show waits: it would begin behind the player's back. On a table it is below anyway. */
const DOWN = -0.35
/** The words come last: they are of another sort. */
const MENU = [...KINDS.filter((k) => k.id !== 'chu'), ...KINDS.filter((k) => k.id === 'chu')]
const AHEAD: Record<Size, number> = { ban: 1.5, phong: 1.9, troi: 1.7 }

const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':')

export function FireworksStage({ party, size, show, onExit }: { party: Party; size: Size; /** Starts with the show. */ show: boolean; onExit: () => void }) {
  const { sky, line } = party
  useSite(sky)
  useSite(party)
  const [menu, setMenu] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [sound, setLoud] = useState(soundOn)
  const [dark, setDark] = useState(true)
  const [kind, setKind] = useState<Kind>('cuc')
  const [message, setMessage] = useState(sky.message)
  const [tried, setTried] = useState(false)
  const finger = useRef<{ id: number; x: number; y: number; next: number } | null>(null)
  const last = useRef(0)
  const still = useRef(false)
  /** Waiting for the player to look up. */
  const due = useRef<'show' | 'film' | 'count' | 'now' | null>(show ? 'show' : null)
  const stage = useRef({ x: 0, z: 0 })
  const [turn, setTurn] = useState<'up' | 'trái' | 'phải' | null>(null)
  const counted = useRef(sky.mine)
  const shown = useRef<{ kind: Kind; size: Size }>({ kind, size })
  shown.current = { kind, size }
  /** Waiting for midnight, and how many seconds are left. */
  const [midnight, setMidnight] = useState(false)
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (!midnight) return
    const look = () => {
      const s = toMidnight(new Date())
      setLeft(Math.ceil(s))
      // Only on time: whoever comes back from another app a minute late has missed it.
      if (s <= COUNTDOWN && s > COUNTDOWN - 1.5) { due.current = 'now'; setMidnight(false) }
    }
    look()
    const timer = setInterval(look, 100)
    return () => clearInterval(timer)
  }, [midnight])
  const begin = useCallback((view: FireworksView, how: 'show' | 'film' | 'count' | 'now') => {
    const s = view.stand()
    // Midnight waits for nobody.
    if (!s || (how !== 'now' && s.up < DOWN && shown.current.size !== 'ban')) return false
    const far = AHEAD[shown.current.size]
    stage.current = { x: s.x + Math.sin(s.yaw) * far, z: s.z - Math.cos(s.yaw) * far }
    sky.play(true, { ...stage.current, yaw: s.yaw }, how === 'count' || how === 'now')
    return true
  }, [sky])
  const [whole, setWhole] = useState(false)
  const roll = useRef<() => void>(() => undefined)
  const film = useRef<() => void>(() => undefined)
  const camera = useCamera<FireworksView>({
    name: 'Pháo Hoa Quanh Phòng',
    where: size === 'ban' ? 'bàn' : 'sàn',
    dim: dark ? 0.55 : 0.12,
    create: createFireworksScene,
    onFrame: (view, f) => {
      const now = performance.now()
      const dt = Math.min(0.1, (now - last.current) / 1000)
      last.current = now
      view.size(shown.current.size)
      if (due.current === 'now') {
        // Behind a menu until it was too late.
        const s = toMidnight(new Date())
        if (s > COUNTDOWN || s < COUNTDOWN - 3) due.current = null
      }
      if (f.eye && !still.current) {
        if (due.current && begin(view, due.current)) {
          if (due.current === 'film') { setWhole(true); film.current() }
          due.current = null
        }
        // React only hears of it when it is another one.
        setTurn(due.current ? 'up' : sky.show !== null ? view.turn(stage.current) : null)
        const o = finger.current
        if (o && now >= o.next) {
          o.next = now + AGAIN * 1000
          const at = view.spot(o.x, o.y)
          if (at) sky.launch(shown.current.kind, at.x, at.z, { y: at.y })
        }
        for (const e of party.advance(dt)) {
          view.happened(e)
          heard(e)
          if (e.what === 'burst') navigator.vibrate?.(18)
        }
      }
      view.render(f)
      party.see(f.eye ? 'build' : 'scan')
    },
    onReturn: (r) => { if (r.metres > 0.03) setNote(returnNote(r)) },
    onEnd: () => {
      finger.current = null
      party.see('away')
    },
  })
  const { ready, session, startedAt, covered, view } = camera
  still.current = menu || covered
  roll.current = camera.roll
  // It may be filming already.
  film.current = () => { if (!camera.filming) camera.roll() }

  const { count, mine } = sky
  const tell = useCallback(() => {
    const n = sky.mine - counted.current
    counted.current = sky.mine
    addCount(n)
    mark('ban-phao', n)
  }, [sky])
  // Ten at a time, and when one leaves: no need to write every one of them down.
  useEffect(() => { if (mine - counted.current >= 10) tell() }, [mine, tell])
  useEffect(() => tell, [tell])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 3500)
    return () => clearTimeout(timer)
  }, [note])

  const playing = sky.show !== null
  const friends = party.people.filter((p) => p.phase === 'build').length
  // A film of the show ends with the show.
  const { filming } = camera
  useEffect(() => {
    if (!whole || playing) return
    setWhole(false)
    if (filming) roll.current()
  }, [whole, playing, filming])
  const lift = () => {
    const o = finger.current
    finger.current = null
    // Gone again before the next picture: a tap all the same.
    const at = o && !o.next ? view.current?.spot(o.x, o.y) : null
    if (at) sky.launch(kind, at.x, at.z, { y: at.y })
  }
  const write = (text: string) => {
    const m = tidyMessage(text)
    setMessage(m)
    sky.message = m
    saveMessage(m.trim())
  }
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      onMenu={() => setMenu(true)}
      friends={!!party.code}
      urgent={line === 'lost' ? 'Mất kết nối với phòng, đang nối lại…' : line === 'over' ? 'Chủ phòng đã đóng phòng. Bạn vẫn bắn tiếp được' : null}
      status={ready && !playing ? <div className="mx-auto w-fit rounded-2xl bg-black/65 px-4 py-1.5 leading-tight"><span className="block text-[11px] text-white/75">{friends > 1 ? `${friends} người · đã nổ` : 'Đã nổ'}</span><span className="font-mono text-base font-bold">{count}</span></div> : null}
    >
      {ready && !menu && !covered && <Finger finger={finger} onDown={() => setTried(true)} onLift={lift} />}
      {ready && !menu && !covered && (
        <div className="pointer-events-none absolute inset-x-0 top-[max(5.25rem,13%)] flex justify-center px-5 text-center [@media(max-height:500px)]:top-[4.25rem]" role="status">
          {turn ? <Pill>{turn === 'up' ? '⬆ Ngước máy lên, pháo hoa nổ trước mặt bạn' : turn === 'trái' ? '⬅ Pháo hoa ở bên trái' : 'Pháo hoa ở bên phải ➡'}</Pill> : note ? <Pill>{note}</Pill> : midnight && !playing ? <Pill>Còn <span className="font-mono font-bold">{clock(left)}</span> tới 0 giờ</Pill> : !tried && !playing && !count && <Pill>Chạm lên trời để bắn, giữ ngón tay để bắn liên tục</Pill>}
        </div>
      )}
      {ready && !menu && !covered && (playing
        ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
            <button type="button" onClick={() => sky.play(false)} className={cx('pointer-events-auto h-11 rounded-full border border-white/25 bg-black/50 px-5 text-sm font-semibold', FOCUS)}>Dừng trình diễn</button>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-2.5 bg-gradient-to-t from-black/75 to-transparent pt-8 [&_button]:pointer-events-auto [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:space-y-0" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
            <div className="pointer-events-auto flex min-w-0 flex-1 gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" style={{ touchAction: 'pan-x' }} role="group" aria-label="Loại pháo hoa">
              {MENU.map(({ id, icon, name }) => (
                <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={cx('w-[4.5rem] shrink-0 rounded-xl border-2 bg-black/60 p-1.5 text-center', FOCUS, kind === id ? 'border-white' : 'border-transparent')}>
                  <span aria-hidden className="block h-8 text-2xl leading-8">{icon}</span>
                  <span className="mt-0.5 block truncate text-xs">{name}</span>
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center justify-center gap-3 px-4">
              <button type="button" onClick={() => { due.current = 'show' }} className={cx('h-16 rounded-full border border-white/25 whitespace-nowrap bg-accent px-7 font-display text-lg font-semibold', FOCUS)}>Trình diễn</button>
              {canFilm() && !filming && <button type="button" aria-label="Quay cả màn" onClick={() => { due.current = 'film' }} className={cx('h-16 whitespace-nowrap rounded-full border border-white/25 bg-black/60 px-4 text-sm font-semibold', FOCUS)}><span aria-hidden>🎬</span> Quay</button>}
              <button type="button" aria-label="Đếm ngược" onClick={() => { due.current = 'count' }} className={cx('grid h-16 w-16 shrink-0 place-items-center rounded-full border border-white/25 bg-black/60 font-mono text-sm font-bold', FOCUS)}><span aria-hidden className="leading-none">3·2·1</span></button>
            </div>
          </div>
        ))}
      {menu && (
        <MenuSheet onClose={() => setMenu(false)}>
          <label className="block">
            <span className="mb-1.5 block text-sm text-fg/80">Lời chúc nở trên trời</span>
            <input className={FIELD} value={message} maxLength={MESSAGE_MAX} onChange={(e) => write(e.target.value)} placeholder="Chúc mừng năm mới" enterKeyHint="done" />
          </label>
          {/* With friends one phone counts for everybody. */}
          {!(party instanceof GuestParty) && <div>
            <button type="button" className={SECONDARY} aria-pressed={midnight} onClick={() => { setMidnight(!midnight); setMenu(false); setNote(midnight ? 'Đã bỏ hẹn giờ' : 'Đúng 10 giây trước 0 giờ thì tự đếm ngược. Để màn này mở nhé') }}>Hẹn đếm ngược lúc 0 giờ: {midnight ? 'bật' : 'tắt'}</button>
          </div>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={SECONDARY} aria-pressed={dark} onClick={() => setDark(!dark)}>Phòng tối: {dark ? 'bật' : 'tắt'}</button>
            <button type="button" className={SECONDARY} aria-pressed={sound} onClick={() => { setSound(!sound); setLoud(!sound) }}>Âm thanh: {sound ? 'bật' : 'tắt'}</button>
            <PlaceButton camera={camera} onDone={() => setMenu(false)} />
          </div>
          {session && <SessionPanel session={session} startedAt={startedAt} game="Pháo Hoa Quanh Phòng" played={`${count} quả`} />}
        </MenuSheet>
      )}
    </CameraScreen>
  )
}

/** The whole screen is the sky. */
function Finger({ finger, onDown, onLift }: { finger: MutableRefObject<{ id: number; x: number; y: number; next: number } | null>; onDown: () => void; onLift: () => void }) {
  useEffect(() => () => { finger.current = null }, [finger])
  const at = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }
  }
  const end = (e: PointerEvent) => { if (finger.current?.id === e.pointerId) onLift() }
  return (
    <div
      data-testid="sky"
      className="absolute inset-0"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (finger.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        finger.current = { id: e.pointerId, ...at(e), next: 0 }
        onDown()
      }}
      onPointerMove={(e) => { if (finger.current?.id === e.pointerId) Object.assign(finger.current, at(e)) }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  )
}
