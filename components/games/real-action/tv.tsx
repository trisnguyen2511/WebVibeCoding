'use client'
// Real Action — the TV: one room, one show, and the picture in one of two qualities. Runs in the old browsers inside TVs, so the page
// around the picture keeps to plain CSS (no flex gap, no inset, no dvh) and everything works with the arrows and OK of a remote.
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { isAnimal, MAX_PLAYERS } from '@/lib/games/real-action/wire'
import { loadRoom, loadTv, online, saveRoom, saveTv, TvRoom } from '@/lib/games/real-action/room'
import { Show, type Best, type Kept } from '@/lib/games/real-action/show'
import { tipsOf } from '@/lib/games/real-action/tips'
import { Sound } from '@/lib/games/real-action/sound'
import { useWakeLock } from '@/lib/use-wake-lock'
import { hand, title } from './fonts'
import { DOTS, isTall, PAGE, WHISTLE, type Stage } from './look'
import { Portrait } from './portrait'

export type Mode = 'nhe' | 'manh'
const MODES: readonly { id: Mode; who: number; name: string; text: string }[] = [
  { id: 'nhe', who: 6, name: 'Máy nhẹ', text: 'Điện thoại, máy tính bảng, trình duyệt có sẵn trong TV. Hình vừa đủ nét, ưu tiên mượt.' },
  { id: 'manh', who: 1, name: 'Máy mạnh', text: 'Laptop hoặc PC cắm HDMI, điện thoại đời mới. Hình nét hơn, nét sáp rung nhẹ như phim vẽ tay.' },
]
const CARD = 'rounded-[28px_22px_30px_20px] border-4 border-[#1F1A20] text-[#1F1A20] focus:bg-[#FFD84A] focus:outline-none'
/** A phone lying on its side as the TV: the code goes beside the QR, or the buttons fall off the screen. */
const LOW = '[@media(max-height:480px)]:inline-flex [@media(max-height:480px)]:items-center'
const SMALL = `${CARD} mr-1.5 mt-2 min-h-[40px] bg-white px-2.5 py-1 font-bold lg:mr-3 lg:mt-3 lg:px-5 lg:py-3`

/** A TV's own browser says so; everything else is a computer. */
function guess(): Mode {
  if (/TV|Web0S|Tizen|BRAVIA|AFT|CrKey|HbbTV|VIDAA|Android|iPhone|iPad/i.test(navigator.userAgent)) return 'nhe'
  return 'manh'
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
  const sound = useRef<Sound | null>(null)
  useEffect(() => {
    const before = loadTv().mode
    setHint(before === 'nhe' || before === 'manh' ? before : guess())
    const made = sound.current = new Sound(WHISTLE)
    made.music = loadTv().music
    return () => made.close()
  }, [])

  const choose = (next: Mode) => {
    sound.current?.unlock()
    fullScreen()
    saveTv({ ...loadTv(), mode: next })
    setMode(next)
  }

  if (mode && sound.current) return <Picture mode={mode} sound={sound.current} onSwitch={() => choose(mode === 'nhe' ? 'manh' : 'nhe')} />
  const sorted = hint === 'nhe' ? MODES : [MODES[1], MODES[0]]
  return (
    <div className={`fixed left-0 top-0 h-full w-full overflow-auto text-[#1F1A20] ${hand.className} font-medium`} style={{ backgroundColor: PAGE, backgroundImage: DOTS, backgroundSize: '26px 26px' }} onKeyDown={arrows}>
      <div className="text-center" style={{ padding: '7vmin 6vw' }}>
        <h1 className={`${title.className} text-[#E23D28]`} style={{ fontSize: 'max(32px, 9vmin)', lineHeight: 1.1 }}>Real Action</h1>
        <p style={{ fontSize: 'max(16px, 3.4vmin)', marginTop: '2vmin' }}>Màn hình này là sân khấu, điện thoại là tay cầm. Máy này thuộc loại nào?</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-8" style={{ marginTop: '5vmin' }}>
          {sorted.map((m) => (
            <button key={`${hint}-${m.id}`} type="button" autoFocus={m.id === hint} onClick={() => choose(m.id)} className={`${CARD} bg-white text-center`} style={{ padding: '4vmin 2vw' }}>
              <span className="flex justify-center"><Portrait who={m.who} mood="happy" size={220} wide="max(96px, 20vmin)" /></span>
              <span className={`${title.className} block`} style={{ fontSize: 'max(24px, 5.4vmin)', marginTop: '1.5vmin' }}>{m.name}</span>
              <span className="block" style={{ fontSize: 'max(15px, 3vmin)', marginTop: '1.5vmin' }}>{m.text}</span>
              <span className="block font-bold text-[#B8402C]" style={{ fontSize: 'max(14px, 2.8vmin)', marginTop: '1.5vmin' }}>{m.id === hint ? 'Hợp với máy này' : '\u00a0'}</span>
            </button>
          ))}
        </div>
        <p style={{ fontSize: 'max(14px, 2.8vmin)', marginTop: '4vmin' }}>Chọn nhầm cũng không sao, đổi lại được ở phòng chờ.</p>
      </div>
    </div>
  )
}

function Picture({ mode, sound, onSwitch }: { mode: Mode; sound: Sound; onSwitch: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const [code, setCode] = useState('')
  const [lobby, setLobby] = useState({ on: true, people: 0, reachable: null as boolean | null })
  const [loud, setLoud] = useState(sound.on)
  const [tune, setTune] = useState(sound.music)
  const [full, setFull] = useState(false)
  const [tip, setTip] = useState('')
  const [tall, setTall] = useState(false)
  const evening = useRef<{ show: Show; work: () => number } | null>(null)
  useWakeLock(true)

  // The room outlives a change of picture: nobody has to join again.
  useEffect(() => {
    const kept = loadRoom()
    const show = new Show(Date.now(), undefined, peopleFrom(kept.people))
    show.best = bestFrom(loadTv().best)
    show.book = loadTv().book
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
      const state = JSON.stringify([show.kept.people, show.best, show.book])
      if (state !== saved) {
        saved = state
        saveRoom(kept.code, show.kept.people)
        saveTv({ ...loadTv(), best: show.best, book: show.book })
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
    if (!lobby.on) return
    let n = 0
    const next = () => { const tips = tipsOf(evening.current?.show.best ?? {}, evening.current?.show.book); setTip(tips[n++ % tips.length]) }
    next()
    const timer = setInterval(next, 7000)
    return () => clearInterval(timer)
  }, [lobby.on])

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
      stage?.draw(show, now)
      frame = requestAnimationFrame(loop)
    }
    void import('./mochi/stage').then(({ MochiStage }) => {
      if (ended) return
      stage = new MochiStage(el, mode === 'manh')
      frame = requestAnimationFrame(loop)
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
  }, [mode, sound])

  const link = code && typeof window !== 'undefined' ? `${window.location.origin}/tools/games/real-action/tay-cam?phong=${code}` : ''
  return (
    <div ref={host} className={`fixed left-0 top-0 h-full w-full overflow-hidden bg-white ${hand.className}`} data-testid="tv" data-mode={mode}>
      {lobby.on && (
        <div className={`absolute left-0 top-0 z-10 overflow-auto font-bold text-[#1F1A20] ${tall ? 'h-[64%] w-full text-center' : 'h-full w-[42%]'}`} style={{ padding: tall ? '5vmin 5vw 0' : '4vmin 2vw 2vmin 4vw' }} onKeyDown={arrows}>
          <h1 className={`${title.className} text-[#E23D28]`} style={{ fontSize: 'max(22px, 6vmin)', lineHeight: 1.1 }}>Real Action</h1>
          <p style={{ fontSize: 'max(14px, 2.8vmin)', marginTop: '1vmin' }}>Quét mã bằng điện thoại để lấy tay cầm</p>
          <div className={`inline-block ${tall ? '' : LOW} rounded-[28px_22px_30px_20px] border-4 border-[#1F1A20] bg-white text-center`} style={{ padding: '1.6vmin', marginTop: '2vmin' }}>
            <div style={tall ? { width: '56vmin', height: '56vmin', maxWidth: '26vh', maxHeight: '26vh', margin: '0 auto' } : { width: '34vmin', height: '34vmin', margin: '0 auto', flexShrink: 0 }}>{link && <QRCodeSVG value={link} style={{ width: '100%', height: '100%' }} bgColor="#FFFFFF" fgColor="#08080E" />}</div>
            <div className={tall ? '' : '[@media(max-height:480px)]:ml-3'}>
              <p style={{ fontSize: 'max(14px, 2.6vmin)', marginTop: '1vmin' }}>
                Mã phòng <span className="font-mono font-bold" style={{ fontSize: 'max(26px, 6vmin)', letterSpacing: '0.12em', marginLeft: '0.6vw' }} data-testid="room-code">{code}</span>
              </p>
              <p role="status" style={{ fontSize: 'max(13px, 2.5vmin)', marginTop: '0.2vmin', maxWidth: '44vmin' }}>
                {lobby.reachable === false ? 'Không nối được mạng. Kiểm tra Wi-Fi rồi tải lại trang.'
                  : !online ? 'Bản chạy thử: chỉ thấy tab cùng trình duyệt này.'
                  : lobby.people === 0 ? 'Đang chờ người chơi đầu tiên…'
                  : lobby.people < MAX_PLAYERS ? `Còn ${MAX_PLAYERS - lobby.people} chỗ trống` : 'Đủ 4 người rồi'}
              </p>
            </div>
          </div>
          <div style={{ fontSize: 'max(13px, 2.3vmin)', marginTop: '0.6vmin' }}>
            {!full && canFill() && <button type="button" autoFocus className={SMALL} onClick={() => { sound.unlock(); fullScreen() }}>Phóng to</button>}
            <button type="button" className={SMALL} onClick={() => { sound.unlock(); sound.on = !sound.on; setLoud(sound.on) }}>{loud ? 'Tắt tiếng' : 'Bật tiếng'}</button>
            {loud && <button type="button" className={SMALL} onClick={() => { sound.unlock(); sound.music = !sound.music; setTune(sound.music); saveTv({ ...loadTv(), music: sound.music }) }}>{tune ? 'Tắt nhạc' : 'Bật nhạc'}</button>}
            <button type="button" className={SMALL} onClick={onSwitch}>Sang {mode === 'nhe' ? 'máy mạnh' : 'máy nhẹ'}</button>
          </div>
          {!tall && tip && <p data-testid="tip" className="hidden [@media(min-height:600px)]:inline-block rounded-[20px_16px_22px_14px] border-4 border-[#1F1A20] bg-white" style={{ fontSize: 'max(13px, 2.4vmin)', marginTop: '2vmin', padding: '1vmin 2vmin' }}>{tip}</p>}
        </div>
      )}
    </div>
  )
}
