'use client'
// Real Action — the TV: one room, one show, and one of two pictures. Runs in the old browsers inside TVs, so the page
// around the picture keeps to plain CSS (no flex gap, no inset, no dvh) and everything works with the arrows and OK of a remote.
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isAnimal, MAX_PLAYERS } from '@/lib/games/real-action/wire'
import { loadRoom, loadTv, online, saveRoom, saveTv, TvRoom } from '@/lib/games/real-action/room'
import { Show, type Best, type Kept } from '@/lib/games/real-action/show'
import { Sound } from '@/lib/games/real-action/sound'
import { useWakeLock } from '@/lib/use-wake-lock'
import { isTall, WHISTLE, type Stage } from './look'

export type Mode = 'nhe' | 'manh'
const MODES: readonly { id: Mode; icon: string; name: string; text: string }[] = [
  { id: 'nhe', icon: '📺', name: 'Máy nhẹ', text: 'Điện thoại, máy tính bảng, trình duyệt có sẵn trong TV. Hình 2D, ưu tiên mượt.' },
  { id: 'manh', icon: '💻', name: 'Máy mạnh', text: 'Laptop hoặc PC cắm HDMI, điện thoại đời mới. Hình 3D, có ánh sáng và bóng đổ.' },
]
const BUTTON = 'rounded-2xl border-4 border-transparent bg-white font-display font-semibold text-black focus:border-accent-soft focus:outline-none'
const SMALL = 'mr-1.5 mt-2 min-h-[40px] rounded-xl border-2 border-white/40 bg-black/20 px-2.5 py-1 font-medium lg:mr-3 lg:mt-3 lg:px-5 lg:py-3 text-white focus:border-white focus:bg-accent focus:outline-none'

/** A TV's own browser says so; a computer has a mouse and can draw 3D. A phone could, but would get hot. */
function guess(): Mode {
  if (/TV|Web0S|Tizen|BRAVIA|AFT|CrKey|HbbTV|VIDAA|Android|iPhone|iPad/i.test(navigator.userAgent)) return 'nhe'
  return document.createElement('canvas').getContext('webgl2') ? 'manh' : 'nhe'
}

function fullScreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
  if (document.fullscreenElement) return
  if (el.requestFullscreen) void el.requestFullscreen().catch(() => undefined)
  else el.webkitRequestFullscreen?.()
}

/** An iPhone cannot. */
const canFill = () => !!document.documentElement.requestFullscreen || 'webkitRequestFullscreen' in document.documentElement

/** Left and right on a remote move between buttons. */
function arrows(e: React.KeyboardEvent<HTMLElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!step) return
  const all = Array.from(e.currentTarget.querySelectorAll('button'))
  const next = all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]
  e.preventDefault()
  next?.focus()
}

function bestFrom(raw: Record<string, unknown>): Record<string, Best> {
  const out: Record<string, Best> = {}
  for (const key of Object.keys(raw)) {
    const b = raw[key] as Partial<Best> | null
    if (b && typeof b.ms === 'number' && typeof b.name === 'string') out[key] = { ms: b.ms, name: b.name }
  }
  return out
}
function peopleFrom(raw: unknown): Kept {
  const list = Array.isArray(raw) ? (raw as Partial<Kept['people'][number]>[]) : []
  return { people: list.flatMap((p) => (p && typeof p.id === 'string' && typeof p.name === 'string' && isAnimal(p.face) && typeof p.points === 'number' ? [{ id: p.id, name: p.name, face: p.face, points: p.points }] : [])) }
}

export function Tv() {
  const [mode, setMode] = useState<Mode | null>(null)
  const [hint, setHint] = useState<Mode>('nhe')
  const [failed, setFailed] = useState(false)
  const sound = useRef<Sound | null>(null)
  useEffect(() => {
    const before = loadTv().mode
    setHint(before === 'nhe' || before === 'manh' ? before : guess())
    const made = sound.current = new Sound(WHISTLE)
    return () => made.close()
  }, [])

  const choose = (next: Mode) => {
    sound.current?.unlock()
    fullScreen()
    saveTv({ ...loadTv(), mode: next })
    setFailed(false)
    setMode(next)
  }
  const fallBack = useCallback(() => { setFailed(true); setMode('nhe') }, [])

  if (mode && sound.current) return <Picture mode={mode} sound={sound.current} failed={failed} onSwitch={() => choose(mode === 'nhe' ? 'manh' : 'nhe')} onFail={fallBack} />
  const sorted = hint === 'nhe' ? MODES : [MODES[1], MODES[0]]
  return (
    <div className="fixed left-0 top-0 h-full w-full overflow-auto bg-[#5B2BC4] text-white" onKeyDown={arrows}>
      <div className="text-center" style={{ padding: '7vmin 6vw' }}>
        <h1 className="font-display font-bold" style={{ fontSize: 'max(32px, 9vmin)', lineHeight: 1.1 }}>Real Action</h1>
        <p style={{ fontSize: 'max(16px, 3.4vmin)', marginTop: '2vmin' }}>Màn hình này là sân khấu, điện thoại là tay cầm. Máy này thuộc loại nào?</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-8" style={{ marginTop: '5vmin' }}>
          {sorted.map((m) => (
            <button key={`${hint}-${m.id}`} type="button" autoFocus={m.id === hint} onClick={() => choose(m.id)} className={`${BUTTON} text-center`} style={{ padding: '4vmin 2vw' }}>
              <span className="block" style={{ fontSize: 'max(40px, 11vmin)', lineHeight: 1.1 }}>{m.icon}</span>
              <span className="block" style={{ fontSize: 'max(24px, 5.4vmin)', marginTop: '1.5vmin' }}>{m.name}</span>
              <span className="block font-sans font-normal text-black/75" style={{ fontSize: 'max(15px, 3vmin)', marginTop: '1.5vmin' }}>{m.text}</span>
              <span className="block font-sans font-semibold text-accent" style={{ fontSize: 'max(14px, 2.8vmin)', marginTop: '1.5vmin' }}>{m.id === hint ? 'Hợp với máy này' : '\u00a0'}</span>
            </button>
          ))}
        </div>
        <p style={{ fontSize: 'max(14px, 2.8vmin)', marginTop: '4vmin' }}>Chọn nhầm cũng không sao, đổi lại được ở phòng chờ.</p>
      </div>
    </div>
  )
}

async function open(mode: Mode, host: HTMLElement, lost: () => void): Promise<Stage> {
  // Each picture is its own download: a TV never fetches the 3D one.
  if (mode === 'manh') return new (await import('./solid/stage')).SolidStage(host, lost)
  return new (await import('./flat/stage')).FlatStage(host)
}

function Picture({ mode, sound, failed, onSwitch, onFail }: { mode: Mode; sound: Sound; failed: boolean; onSwitch: () => void; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const [code, setCode] = useState('')
  const [lobby, setLobby] = useState({ on: true, people: 0, reachable: null as boolean | null })
  const [loud, setLoud] = useState(sound.on)
  const [full, setFull] = useState(false)
  const [tall, setTall] = useState(false)
  const evening = useRef<{ show: Show; work: () => number } | null>(null)
  useWakeLock(true)

  // The room outlives a change of picture: nobody has to join again.
  useEffect(() => {
    const kept = loadRoom()
    const show = new Show(Date.now(), undefined, peopleFrom(kept.people))
    show.best = bestFrom(loadTv().best)
    const room = new TvRoom(kept.code, show)
    setCode(kept.code)
    saveRoom(kept.code, show.kept.people)
    let sentAt = 0
    let saved = ''
    const work = () => {
      const now = Date.now()
      show.tick(now)
      if (now - sentAt < 45) return now
      sentAt = now
      room.tick(now)
      const on = show.phase === 'lobby', people = show.players.length, reachable = room.reachable
      setLobby((old) => (old.on === on && old.people === people && old.reachable === reachable ? old : { on, people, reachable }))
      const state = JSON.stringify([show.kept.people, show.best])
      if (state !== saved) {
        saved = state
        saveRoom(kept.code, show.kept.people)
        saveTv({ ...loadTv(), best: show.best })
      }
      return now
    }
    evening.current = { show, work }
    // The room stays open while the picture is loading or the tab is in the background.
    const slow = setInterval(work, 250)
    return () => {
      evening.current = null
      clearInterval(slow)
      room.close()
    }
  }, [])

  useEffect(() => {
    const el = host.current
    if (!el) return
    let stage: Stage | null = null
    let ended = false
    let frame = 0
    const loop = () => {
      const now = evening.current?.work(), show = evening.current?.show
      if (!show || now === undefined) return
      sound.follow(show, now)
      try {
        stage?.draw(show, now)
      } catch (e) {
        if (mode === 'nhe') throw e
        console.error(e)
        onFail()
        return
      }
      frame = requestAnimationFrame(loop)
    }
    open(mode, el, onFail).then((made) => {
      if (ended) return made.close()
      stage = made
      frame = requestAnimationFrame(loop)
    }, (e: unknown) => {
      console.error(e)
      if (!ended && mode === 'manh') onFail()
    })
    const resize = () => {
      setTall(isTall({ w: window.innerWidth, h: window.innerHeight }))
      stage?.resize()
    }
    const screen = () => { setFull(!!document.fullscreenElement); resize() }
    window.addEventListener('resize', resize)
    document.addEventListener('fullscreenchange', screen)
    screen()
    return () => {
      ended = true
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      document.removeEventListener('fullscreenchange', screen)
      stage?.close()
    }
  }, [mode, onFail, sound])

  const link = code && typeof window !== 'undefined' ? `${window.location.origin}/tools/games/real-action/tay-cam?phong=${code}` : ''
  return (
    <div ref={host} className="fixed left-0 top-0 h-full w-full overflow-hidden bg-[#5B2BC4]" data-testid="tv" data-mode={mode}>
      {lobby.on && (
        <div className={`absolute left-0 top-0 z-10 overflow-auto text-white ${tall ? 'h-[64%] w-full text-center' : 'h-full w-[42%]'}`} style={{ padding: tall ? '5vmin 5vw 0' : '4vmin 2vw 2vmin 4vw' }} onKeyDown={arrows}>
          <h1 className="font-display font-bold" style={{ fontSize: 'max(22px, 6vmin)', lineHeight: 1.1 }}>Real Action</h1>
          <p style={{ fontSize: 'max(14px, 2.8vmin)', marginTop: '1vmin' }}>Quét mã bằng điện thoại để lấy tay cầm</p>
          <div className="inline-block rounded-2xl bg-white" style={{ padding: '1.6vmin', marginTop: '2vmin' }}>
            <div style={tall ? { width: '56vmin', height: '56vmin', maxWidth: '28vh', maxHeight: '28vh' } : { width: '36vmin', height: '36vmin' }}>{link && <QRCodeSVG value={link} style={{ width: '100%', height: '100%' }} bgColor="#FFFFFF" fgColor="#08080E" />}</div>
          </div>
          <p style={{ fontSize: 'max(14px, 2.6vmin)', marginTop: '1.4vmin' }}>
            Mã phòng <span className="font-mono font-bold" style={{ fontSize: 'max(26px, 6vmin)', letterSpacing: '0.12em', marginLeft: '0.6vw' }} data-testid="room-code">{code}</span>
          </p>
          <p role="status" style={{ fontSize: 'max(13px, 2.5vmin)', marginTop: '0.6vmin' }}>
            {lobby.reachable === false ? 'Không nối được mạng. Kiểm tra Wi-Fi rồi tải lại trang.'
              : !online ? 'Bản chạy thử: chỉ thấy tab cùng trình duyệt này.'
              : lobby.people === 0 ? 'Đang chờ người chơi đầu tiên…'
              : lobby.people < MAX_PLAYERS ? `Còn ${MAX_PLAYERS - lobby.people} chỗ trống` : 'Đủ 4 người rồi'}
          </p>
          {failed && <p role="alert" style={{ fontSize: 'max(13px, 2.4vmin)', marginTop: '0.6vmin' }}>Máy này không chạy được hình 3D nên đã chuyển sang bản máy nhẹ.</p>}
          <div style={{ fontSize: 'max(13px, 2.3vmin)', marginTop: '0.6vmin' }}>
            {!full && canFill() && <button type="button" autoFocus className={SMALL} onClick={() => { sound.unlock(); fullScreen() }}>Phóng to</button>}
            <button type="button" className={SMALL} onClick={() => { sound.unlock(); sound.on = !sound.on; setLoud(sound.on) }}>{loud ? 'Tắt tiếng' : 'Bật tiếng'}</button>
            <button type="button" className={SMALL} onClick={onSwitch}>Sang {mode === 'nhe' ? 'máy mạnh' : 'máy nhẹ'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
