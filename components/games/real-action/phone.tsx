'use client'
// Real Action — the phone as a controller. Made to be used without looking: one or two huge buttons, or none at all.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Field, FIELD, Panel, PRIMARY, QUIET } from '@/components/tool-ui'
import { normalizeRoomCode } from '@/lib/games/p2p'
import { GAMES, seconds, thickness } from '@/lib/games/real-action/games'
import { Motion } from '@/lib/games/real-action/motion'
import { Pad } from '@/lib/games/real-action/pad'
import { distance, FALL_STEPS } from '@/lib/games/real-action/lights'
import { TRY_STEPS, TRY_SWINGS, TRY_TAPS, TRY_TURNS } from '@/lib/games/real-action/pace'
import { dialRoom, loadFace, loadName, myId, PhoneLine, saveMe } from '@/lib/games/real-action/room'
import { NAME_MAX, tidyName } from '@/lib/games/real-action/wire'
import { useWakeLock } from '@/lib/use-wake-lock'
import { FACES } from './look'
import { Portrait } from './portrait'

const PATH = '/tools/games/real-action/tay-cam'
const BIG = 'min-h-[60px] w-full rounded-2xl px-4 font-display text-lg font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80'
const LIGHT = `${BIG} bg-white text-black active:bg-white/80`
const GLASS = `${BIG} border-2 border-white/60 bg-black/20 text-white active:bg-black/40`

/** Name and room. Ends with a fresh page on purpose: after typing, an iPhone that is shaken offers to undo the typing. */
export function JoinForm({ code = '', name = '' }: { code?: string; name?: string }) {
  const [who, setWho] = useState(name)
  const [room, setRoom] = useState(code)
  const target = normalizeRoomCode(room)
  const ok = !!target && !!tidyName(who)
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault()
      if (!ok) return
      saveMe({ name: tidyName(who) })
      const url = `${PATH}?phong=${target}`
      if (`${window.location.pathname}${window.location.search}` === url) window.location.reload()
      else window.location.assign(url)
    }}>
      <Field label="Tên của bạn">
        <input className={FIELD} value={who} maxLength={NAME_MAX} onChange={(e) => setWho(e.target.value)} placeholder="Ví dụ: Tí" autoComplete="nickname" />
      </Field>
      <Field label="Mã phòng trên TV">
        <input className={`${FIELD} font-mono text-lg uppercase tracking-widest`} value={room} maxLength={8} onChange={(e) => setRoom(e.target.value.toUpperCase())} placeholder="ABCD" autoCapitalize="characters" autoComplete="off" />
      </Field>
      <button type="submit" disabled={!ok} className={`${PRIMARY} w-full`}>Tiếp tục</button>
    </form>
  )
}

/** All the animals, four to a row. Those of the others carry their names. */
function Animals({ mine, taken = [], onPick, light = false }: { mine: number | null; taken?: readonly { face: number; name: string }[]; onPick: (face: number) => void; light?: boolean }) {
  return (
    <div className="grid w-full grid-cols-4 gap-2" role="radiogroup" aria-label="Chọn nhân vật">
      {FACES.map((f, i) => {
        const owner = taken.find((t) => t.face === i), on = mine === i
        return (
          <button key={f.name} type="button" role="radio" aria-checked={on} disabled={!!owner} onClick={() => onPick(i)}
            className={`flex min-h-[92px] flex-col items-center justify-center rounded-2xl border-[3px] px-1 py-1.5 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 disabled:active:scale-100 ${light ? 'focus-visible:ring-accent/50' : 'focus-visible:ring-white/80'} ${on ? (light ? 'border-accent' : 'border-white') : 'border-transparent'}`}
            style={{ background: f.back }}>
            <span className={owner ? 'opacity-40' : ''}><Portrait who={i} mood={on ? 'happy' : 'calm'} size={54} /></span>
            <span className="max-w-full truncate text-xs font-semibold text-black">{owner ? owner.name : f.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Phone() {
  const [start, setStart] = useState<{ code: string | null; name: string } | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [joined, setJoined] = useState<{ code: string; name: string } | null>(null)
  const [pad, setPad] = useState<Pad | null>(null)
  const [face, setFace] = useState<number | null>(null)
  const [motion] = useState(() => new Motion())
  const [, redraw] = useState('')
  useWakeLock(!!pad)

  useEffect(() => {
    setStart({ code: normalizeRoomCode(new URLSearchParams(window.location.search).get('phong') ?? ''), name: loadName() })
    setFace(loadFace())
    return () => motion.stop()
  }, [motion])

  useEffect(() => {
    if (!joined) return
    const made = new Pad(myId(), joined.name, new PhoneLine(dialRoom(joined.code), () => undefined), motion, loadFace())
    setPad(made)
    const timer = setInterval(() => { made.tick(); redraw(made.look) }, 66)
    return () => {
      clearInterval(timer)
      // The seat is free at once. A reload does not come by here and gets its seat back.
      made.leave()
      setPad(null)
    }
  }, [joined, motion])

  const enter = (code: string, name: string) => {
    void motion.start().then(() => redraw(`sensor ${motion.byFinger}`))
    // Android: no address bar, no turning over, no swipe that leaves the page. iPhones have none of this.
    const el = document.documentElement
    if (el.requestFullscreen && window.matchMedia('(pointer: coarse)').matches)
      void el.requestFullscreen().then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('portrait')).catch(() => undefined)
    setJoined({ code, name })
  }
  const leave = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    setJoined(null)
  }

  if (pad) return <ToolShell name="Tay cầm" icon="🎮" fullBleed hideHeader><Controller pad={pad} motion={motion} leave={leave} /></ToolShell>
  return (
    <ToolShell name="Tay cầm" icon="🎮" description="Real Action">
      <div className="mx-auto max-w-md">
        {!start ? null : !start.code || !start.name || renaming ? (
          <Panel title="Vào phòng"><JoinForm code={start.code ?? ''} name={start.name} /></Panel>
        ) : (
          <Panel title={`Phòng ${start.code}`} aside={<button type="button" className={QUIET} onClick={() => setRenaming(true)}>Đổi tên</button>}>
            <p className="mb-3 text-lg text-fg">Chào <b>{start.name}</b>, chọn nhân vật nhé!</p>
            <Animals light mine={face} onPick={(f) => { setFace(f); saveMe({ face: f }) }} />
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-fg/80">
              <li>Nắm thật chắc điện thoại, có dây đeo thì đeo vào tay.</li>
              <li>Đứng cách nhau một sải tay và cách xa đồ dễ vỡ.</li>
              <li>Máy hỏi quyền cảm biến chuyển động thì chọn Cho phép.</li>
            </ul>
            <button type="button" className={`${PRIMARY} mt-5 min-h-[60px] w-full text-lg`} onClick={() => start.code && enter(start.code, start.name)}>Vào chơi</button>
          </Panel>
        )}
      </div>
    </ToolShell>
  )
}

function Screen({ colour, children, top }: { colour: string; children: ReactNode; top?: ReactNode }) {
  return (
    <div className="flex h-full select-none flex-col text-white" style={{ background: colour, overscrollBehavior: 'none', WebkitTouchCallout: 'none', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} onContextMenu={(e) => e.preventDefault()}>
      {top}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">{children}</div>
    </div>
  )
}
const Middle = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>

function Controller({ pad, motion, leave }: { pad: Pad; motion: Motion; leave: () => void }) {
  const { tv, me, line } = pad
  const colour = me ? FACES[me.face].dark : '#3B1D82'
  const exit = <button type="button" onClick={leave} className="min-h-[44px] rounded-xl px-3 text-sm font-medium text-white/90 underline underline-offset-4">Rời phòng</button>

  if (line.state === 'full') return <Screen colour={colour}><Middle><p className="text-2xl font-semibold" role="alert">Phòng đủ 4 người rồi</p><p>Có chỗ trống là bạn tự vào ngay, cứ để máy mở.</p>{exit}</Middle></Screen>
  if (!tv || !me) return (
    <Screen colour={colour}><Middle>
      <p className="text-2xl font-semibold" role="status">{line.slow ? 'Chưa thấy TV' : 'Đang nối với TV…'}</p>
      {line.slow && <p>Kiểm tra TV còn mở phòng này không và mã phòng có đúng không. Máy vẫn đang thử tiếp.</p>}
      {exit}
    </Middle></Screen>
  )
  const head = (
    <div className="flex items-center gap-2 px-4 pt-3">
      <Portrait who={me.face} size={44} />
      <p className="min-w-0 flex-1 truncate text-lg font-semibold">{me.name}</p>
      {line.state === 'lost' ? <p role="status" className="rounded-lg bg-black/40 px-3 py-2 text-sm">Mất kết nối, đang nối lại…</p> : (tv.phase === 'lobby' || tv.phase === 'board' || !me.playing) && exit}
    </div>
  )
  const others = tv.people.filter((p) => p.id !== pad.id)
  const animals = <Animals mine={me.face} taken={others} onPick={(f) => { pad.be(f); saveMe({ face: f }) }} />
  const body = (children: ReactNode) => <Screen colour={colour} top={head}>{children}</Screen>
  const lead = tv.people.find((p) => p.id === tv.captain)

  if (tv.phase === 'lobby' || (tv.phase === 'board' && !me.playing)) {
    if (!pad.captain) return body(<Middle><Portrait who={me.face} mood="happy" size={130} /><p className="text-2xl font-semibold">Vào rồi!</p><p className="text-lg">Chờ {lead?.name ?? 'bạn'} chọn game</p><p className="mt-4 text-sm">Trong lúc chờ, đổi nhân vật cũng được</p>{animals}</Middle>)
    return body(
      <div className="space-y-4">
        <p className="text-xl font-semibold">Bạn chọn game nhé</p>
        <Dress who={me.face}>{animals}</Dress>
        {GAMES.map((g) => (
          <section key={g.id} className="rounded-2xl bg-black/25 p-4" aria-label={g.name}>
            <h2 className="font-display text-xl font-semibold">{g.icon} {g.name}</h2>
            <p className="mt-1 text-sm text-white/90">{g.text}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {g.sizes.map((s, i) => (
                <button key={s} type="button" onClick={() => pad.ask({ k: 'play', game: g.id, size: i as 0 | 1 | 2 })} className="min-h-[64px] rounded-xl bg-white px-1 text-sm font-semibold leading-tight text-black active:bg-white/80 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80">{s}</button>
              ))}
            </div>
          </section>
        ))}
      </div>
    )
  }
  if (!me.playing) return body(<Middle><p className="text-2xl font-semibold">Đang có ván rồi</p><p>Xong ván này là bạn được vào.</p></Middle>)
  if (tv.phase === 'board') return body(
    <>
      <Middle>
        <Portrait who={me.face} mood={me.rank === 1 ? 'happy' : 'sad'} size={170} />
        <p className="font-display text-4xl font-bold">{tv.people.filter((p) => p.playing).length > 1 ? (me.rank === 1 ? 'Bạn thắng!' : `Hạng ${me.rank}`) : 'Xong rồi!'}</p>
        {tv.game === 'quan-giay' && <p className="font-mono text-xl">{pad.ms !== null ? `${seconds(pad.ms)} giây` : `${thickness(pad.turns, tv.goal).toFixed(1)} mm`}</p>}
        {tv.game === 'den-do' && <p className="text-xl">{pad.ms !== null && <span className="font-mono">{seconds(pad.ms)} giây, </span>}{pad.count ? `bị bắt ${pad.count} lần` : 'không bị bắt lần nào'}</p>}
        <p className="text-lg">{me.points} điểm cả buổi</p>
      </Middle>
      {pad.captain ? (
        <div className="space-y-3">
          <button type="button" className={LIGHT} onClick={() => pad.ask({ k: 'again' })}>Chơi lại</button>
          <button type="button" className={GLASS} onClick={() => pad.ask({ k: 'menu' })}>Đổi game</button>
        </div>
      ) : <p className="pb-4 text-center">Chờ {lead?.name ?? 'bạn'} chọn ván tiếp</p>}
    </>
  )
  if (tv.phase === 'reveal') return body(<Middle><p className="font-display text-3xl font-bold">Nhìn lên TV!</p></Middle>)
  if (tv.game === 'den-do') return <Screen colour={pad.live ? LIGHTS[pad.light].colour : colour} top={head}><Run pad={pad} motion={motion} /></Screen>
  if (tv.game === 'dap-nieu') return body(<Pots pad={pad} motion={motion} />)
  return body(tv.game === 'dem-chim' ? <Birds pad={pad} /> : <Paper pad={pad} motion={motion} />)
}

/** The captain sees the games first; the animals open on a tap. */
function Dress({ who, children }: { who: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl bg-black/25 px-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80">
        <Portrait who={who} size={36} />
        <span className="flex-1 font-medium">Nhân vật: {FACES[who].name}</span>
        <span className="text-sm underline underline-offset-4">{open ? 'Đóng' : 'Đổi'}</span>
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  )
}

/** The captain need not wait forever for somebody who went to the kitchen. */
function StartAnyway({ pad }: { pad: Pad }) {
  const [late, setLate] = useState(false)
  useEffect(() => { const t = setTimeout(() => setLate(true), 8000); return () => clearTimeout(t) }, [])
  if (!late || !pad.captain || pad.tv?.phase !== 'try') return null
  return <button type="button" className={GLASS} onClick={() => pad.ask({ k: 'now' })}>Bắt đầu luôn, không chờ nữa</button>
}

/** Sensor or finger, and the button that changes it. */
function useFinger(motion: Motion): [boolean, (on: boolean) => void] {
  const [finger, setFinger] = useState(motion.byFinger)
  const auto = motion.byFinger
  useEffect(() => { if (auto) setFinger(true) }, [auto])
  return [finger, (on) => { motion.byFinger = on; motion.reset(); setFinger(on) }]
}
function Swap({ finger, motion, turnTo, words }: { finger: boolean; motion: Motion; turnTo: (on: boolean) => void; words: string }) {
  if (finger) return motion.hasSensor ? <button type="button" className={GLASS} onClick={() => turnTo(false)}>Chơi bằng cảm biến</button> : null
  return <button type="button" className={GLASS} onClick={() => turnTo(true)}>{words}</button>
}

const LIGHTS = {
  xanh: { colour: '#15803D', word: 'CHẠY!' },
  vang: { colour: '#A15C00', word: 'SẮP ĐỎ!' },
  do: { colour: '#B91C1C', word: 'ĐỨNG IM!' },
} as const

function Run({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  const goal = trying ? TRY_STEPS : pad.tv?.goal || 1
  const gone = trying ? pad.turns : Math.min(goal, Math.floor(distance(pad.turns, pad.count)))
  const caught = pad.live && Date.now() - pad.caughtAt < 900
  const words = pad.ms !== null ? 'Về đích!'
    : trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Chạm thử 6 cái' : 'Chạy tại chỗ thử 6 bước')
    : !pad.live ? 'Chuẩn bị…' : caught ? `Bị bắt, lùi ${FALL_STEPS} bước` : LIGHTS[pad.light].word
  return (
    <>
      <Middle>
        <p className="font-display text-4xl font-bold" role="status">{words}</p>
        <p className="font-mono text-6xl font-bold" data-testid="steps">{gone}<span className="text-2xl font-medium">/{goal}</span></p>
        <div className="h-4 w-full max-w-xs overflow-hidden rounded-full bg-black/30"><div className="h-full rounded-full bg-white" style={{ width: `${(gone / goal) * 100}%` }} /></div>
        {trying && !pad.ready && <p className="text-base">{finger ? 'Đèn xanh chạm liên tục, đèn đỏ bỏ tay ra' : 'Cầm chắc máy, vung tay như đang chạy. Đèn đỏ thì đứng im như tượng'}</p>}
      </Middle>
      {finger && pad.ms === null && !(trying && pad.ready) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.taps.tap(performance.now()); pad.tick() }}
          className="mb-3 min-h-[220px] w-full rounded-3xl bg-white font-display text-4xl font-bold text-black active:bg-white/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black">CHẠM!</button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const BLOWS = { hit: 'Trúng rồi!', early: 'Sớm quá!', bee: 'Ui da, tổ ong!', asleep: 'Ngủ quên!' } as const

function Pots({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  const words = pad.blow ? BLOWS[pad.blow]
    : trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Chạm thử 2 cái' : 'Vung tay thử 2 lần')
    : !pad.live ? `Hiệp ${(pad.tv?.round ?? 0) + 1}, chuẩn bị…` : 'Nhìn TV, chờ niêu'
  return (
    <>
      <Middle>
        <p className="font-display text-4xl font-bold" role="status">{words}</p>
        {trying && <p className="font-mono text-6xl font-bold">{Math.floor(pad.turns)}<span className="text-2xl font-medium">/{TRY_SWINGS}</span></p>}
        {!pad.blow && !(trying && pad.ready) && <p className="text-base">{finger ? 'Niêu hiện ra thì chạm, tổ ong thì đừng' : 'Cầm thật chắc, vung như đập niêu. Tổ ong thì giữ tay yên'}</p>}
      </Middle>
      {finger && !pad.blow && !(trying && pad.ready) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.swing(); pad.tick() }}
          className="mb-3 min-h-[260px] w-full rounded-3xl bg-white font-display text-5xl font-bold text-black active:bg-white/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black">ĐẬP!</button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

function Paper({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  const words = pad.ms !== null ? 'Hết giấy rồi!'
    : trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Vuốt tròn thử 3 vòng' : pad.shaky ? 'Xoay tròn, đừng lắc' : 'Xoay tay thử 3 vòng')
    : !pad.live ? 'Chuẩn bị…' : pad.shaky ? 'Xoay tròn, đừng lắc!' : finger ? 'VUỐT TRÒN!' : 'XOAY!'
  const done = trying ? pad.turns / TRY_TURNS : pad.turns / (pad.tv?.goal || 1)
  return (
    <>
      <Middle>
        <p className="font-display text-3xl font-bold" role="status">{words}</p>
        <Wheel done={done} ok={trying ? pad.ready : pad.ms !== null} finger={finger} motion={motion} />
        {trying && !pad.ready && !finger && <p className="text-base">Nắm chắc máy rồi cuộn tay như đang quấn len</p>}
      </Middle>
      {trying && (
        <div className="space-y-3">
          {!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Vuốt màn hình" />}
          <StartAnyway pad={pad} />
        </div>
      )}
    </>
  )
}

/** Shows how far along; also the pad for a finger that goes round. */
function Wheel({ done, ok, finger, motion }: { done: number; ok: boolean; finger: boolean; motion: Motion }) {
  const ref = useRef<HTMLDivElement>(null)
  const move = useCallback((e: React.PointerEvent) => {
    const b = ref.current?.getBoundingClientRect()
    if (finger && b) motion.finger.move(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2)
  }, [finger, motion])
  const size = finger ? 300 : 210, r = 44, round = 2 * Math.PI * r
  return (
    <div ref={ref} data-testid="wheel" style={{ width: size, height: size, touchAction: 'none' }}
      onPointerDown={(e) => { motion.finger.lift(); e.currentTarget.setPointerCapture(e.pointerId); move(e) }} onPointerMove={move} onPointerUp={() => motion.finger.lift()}>
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <circle cx="50" cy="50" r={r} fill={ok ? '#1E9E4A' : 'rgba(0,0,0,0.25)'} stroke="rgba(255,255,255,0.35)" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#FFFFFF" strokeWidth="8" strokeDasharray={round} strokeDashoffset={round * (1 - Math.min(1, done))} transform="rotate(-90 50 50)" />
        {ok ? <path d="M32 51l13 13 24-27" fill="none" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          : <path d="M69 41a21 21 0 1 0 2 15M70 27v15H55" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
    </div>
  )
}

function Birds({ pad }: { pad: Pad }) {
  const { tv } = pad
  const trying = tv?.phase === 'try'
  const done = trying ? pad.ready : pad.ms !== null
  const off = done || (!trying && !pad.live)
  const press = (act: () => void) => ({
    // At the touch, not at the release: this is a race.
    onPointerDown: (e: React.PointerEvent) => { if (e.button === 0) act() },
    onKeyDown: (e: React.KeyboardEvent) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); act() } },
  })
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" style={{ touchAction: 'none' }}>
      <div className="flex min-h-[76px] items-center justify-between gap-3">
        <p className="text-lg font-medium" role="status">
          {done ? 'Xong, nhìn lên TV!' : trying ? 'Bấm nút +1 ba lần rồi bấm Xong' : pad.live ? 'Đếm trên TV' : `Câu ${(tv?.round ?? 0) + 1}, chuẩn bị…`}
        </p>
        <p className="font-mono text-6xl font-bold" data-testid="count">{pad.count}</p>
      </div>
      <button type="button" disabled={off} {...press(() => pad.plus())} className="min-h-[140px] flex-[3] rounded-3xl bg-white font-display text-7xl font-bold text-black active:bg-white/70 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black">+1</button>
      <div className="flex min-h-[96px] flex-1 gap-3">
        <button type="button" disabled={off || !pad.count} {...press(() => pad.again())} className="w-24 rounded-3xl border-2 border-white/60 bg-black/20 text-sm font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80">Đếm lại</button>
        <button type="button" disabled={off || pad.count < (trying ? TRY_TAPS : 1)} {...press(() => pad.done())} className="flex-1 rounded-3xl bg-black/50 font-display text-3xl font-bold active:bg-black/70 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80">Xong</button>
      </div>
      <StartAnyway pad={pad} />
    </div>
  )
}
