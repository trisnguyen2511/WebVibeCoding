'use client'
// Real Action — the phone as a controller. Made to be used without looking: one or two huge buttons, or none at all.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Field, FIELD, Panel, PRIMARY, QUIET } from '@/components/tool-ui'
import { normalizeRoomCode } from '@/lib/games/p2p'
import { SKIP } from '@/lib/games/real-action/mime'
import { KNOBS } from '@/lib/games/real-action/ship'
import { readTilt } from '@/lib/games/real-action/sumo'
import { readLull, TRY_LULL } from '@/lib/games/real-action/lull'
import { anyGame, KINDS, LONG_CUP_GAMES, LISTED, TOGETHER, NEWEST, isCrew, LONG_TRIP_GAMES, MOST_STARS, starsOf, TRIP_GAMES, SIDED, SIDE_NAMES, TEAM_NAMES, crewTitle, type Kind, bestKey, CUP_GAMES, GAMES, seconds, scoreText, thickness, TEAMS, type GameId, type Size } from '@/lib/games/real-action/games'
import { leanTo, wayOf } from '@/lib/games/real-action/mind'
import { readX, type Landed } from '@/lib/games/real-action/fruit'
import { SPOKEN, type Answer } from '@/lib/games/real-action/orders'
import type { Pull } from '@/lib/games/real-action/rope'
import type { Blown } from '@/lib/games/real-action/drum'
import { POUR_FROM } from '@/lib/games/real-action/tea'
import { Motion, unlockBeeps, vibrates } from '@/lib/games/real-action/motion'
import { Pad } from '@/lib/games/real-action/pad'
import type { Line } from '@/lib/games/real-action/fishing'
import { distance, FALL_STEPS } from '@/lib/games/real-action/lights'
import { readWalk } from '@/lib/games/real-action/balance'
import { AIR_FROM } from '@/lib/games/real-action/pump'
import { TRY_PUMPS, TRY_STEPS, TRY_BEAST, TRY_SWINGS, TRY_TAPS, TRY_TURNS } from '@/lib/games/real-action/pace'
import { dialRoom, loadFace, loadKid, loadName, myId, PhoneLine, saveMe } from '@/lib/games/real-action/room'
import { MAX_PLAYERS, NAME_MAX, tidyName, type Seat, type TvSays } from '@/lib/games/real-action/wire'
import { useWakeLock } from '@/lib/use-wake-lock'
import { hand, title } from './fonts'
import { Award, type Merit } from './award'
import { Feel } from './feel'
import { Gesture } from './gesture'
import { DOTS, FACES, PAGE } from './look'
import { Bun, Portrait } from './portrait'

const PATH = '/tools/games/real-action/tay-cam'
/** Ink on paper, every corner a little different. */
const CARD = 'rounded-[28px_22px_30px_20px] border-4 border-[#1F1A20] text-[#1F1A20]'
const RING = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1F1A20]/50'
const LIGHT = `${CARD} ${RING} ${title.className} min-h-[64px] w-full bg-[#FFD84A] px-4 text-xl active:bg-[#FFC21A]`
const GLASS = `${CARD} ${RING} bg-white min-h-[60px] w-full px-4 text-lg font-bold active:bg-[#FFF2BF]`
const WORDS = `${title.className} text-4xl [text-wrap:balance]`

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
function Animals({ mine, taken = [], onPick }: { mine: number | null; taken?: readonly { face: number; name: string }[]; onPick: (face: number) => void }) {
  return (
    <div className="grid w-full grid-cols-4 gap-2" role="radiogroup" aria-label="Chọn nhân vật">
      {FACES.map((f, i) => {
        const owner = taken.find((t) => t.face === i), on = mine === i
        return (
          <button key={f.name} type="button" role="radio" aria-checked={on} disabled={!!owner} onClick={() => onPick(i)}
            className={`${hand.className} ${RING} flex min-h-[100px] flex-col items-center justify-center rounded-[22px_18px_24px_16px] border-4 px-1 py-1.5 transition-transform active:scale-95 disabled:active:scale-100 ${on ? 'border-[#1F1A20]' : 'border-[#1F1A20]/20'}`}
            style={{ background: f.back }}>
            <span className={owner ? 'opacity-40' : ''}><Portrait who={i} mood={on ? 'happy' : 'calm'} size={60} /></span>
            <span className="max-w-full truncate text-xs font-bold text-[#1F1A20]">{owner ? owner.name : f.name}</span>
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
    const made = new Pad(myId(), joined.name, new PhoneLine(dialRoom(joined.code), () => undefined), motion, loadFace(), loadKid())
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
    unlockBeeps()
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
            <Animals mine={face} onPick={(f) => { setFace(f); saveMe({ face: f }) }} />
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
    <div className={`${hand.className} flex h-full select-none flex-col font-medium text-[#1F1A20] transition-colors`} style={{ backgroundColor: colour, backgroundImage: DOTS, backgroundSize: '22px 22px', overscrollBehavior: 'none', WebkitTouchCallout: 'none', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} onContextMenu={(e) => e.preventDefault()}>
      {top}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">{children}</div>
    </div>
  )
}
const Middle = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>

function Controller({ pad, motion, leave }: { pad: Pad; motion: Motion; leave: () => void }) {
  const { tv, me, line } = pad
  // As it was when the cup ended, whoever leaves later; still there when the others play on.
  const won = useRef<{ step: string; merit: Merit } | null>(null)
  const colour = PAGE
  const exit = <button type="button" onClick={leave} className="min-h-[44px] rounded-xl px-3 text-sm font-bold underline underline-offset-4">Rời phòng</button>

  if (line.state === 'full') return <Screen colour={colour}><Middle><p className="text-2xl font-semibold" role="alert">Phòng đủ 4 người rồi</p><p>Có chỗ trống là bạn tự vào ngay, cứ để máy mở.</p>{exit}</Middle></Screen>
  if (!tv || !me) return (
    <Screen colour={colour}><Middle>
      <p className="text-2xl font-semibold" role="status">{line.slow ? 'Chưa thấy TV' : 'Đang nối với TV…'}</p>
      {line.slow && <p>Kiểm tra TV còn mở phòng này không và mã phòng có đúng không. Máy vẫn đang thử tiếp.</p>}
      {exit}
    </Middle></Screen>
  )
  const mate = me.team === null ? null : tv.people.find((p) => p.id !== me.id && p.team === me.team)
  if (tv.phase === 'board' && tv.cup?.final && me.playing && won.current?.step !== tv.step) won.current = { step: tv.step, merit: { name: me.name, face: me.face, honour: me.title, points: tv.cup.trip ?? me.cup, rank: me.rank, team: me.team !== null, mate: mate?.name ?? null, stars: tv.cup.trip === null ? undefined : tv.cup.of * 3 } }
  const award = won.current && <Award key={won.current.step} merit={won.current.merit} look={GLASS} />
  const head = (
    <div className="flex items-center gap-2 border-b-4 border-[#1F1A20] px-4 py-2" style={{ background: FACES[me.face].back }}>
      {tv.phase === 'lobby' || tv.phase === 'board' ? <button type="button" aria-label="Nhảy trên TV" onClick={() => pad.hop()} className={`${RING} rounded-full transition-transform active:-translate-y-2`}><Portrait who={me.face} size={44} /></button> : <Portrait who={me.face} size={44} />}
      <p className="min-w-0 flex-1 truncate text-lg font-semibold">{me.team !== null && <span aria-label={TEAMS[me.team].name}>{TEAMS[me.team].mark} </span>}{me.name}{mate && <span className="block truncate text-sm font-medium">cùng đội {mate.name}</span>}</p>
      {line.state === 'lost' ? <p role="status" className="rounded-lg bg-white px-3 py-2 text-sm font-bold">Mất kết nối, đang nối lại…</p> : tv.phase === 'lobby' || tv.phase === 'board' || !me.playing ? exit : pad.captain && <Stop onStop={() => pad.ask({ k: 'menu' })} />}
    </div>
  )
  const others = tv.people.filter((p) => p.id !== pad.id)
  const animals = <Animals mine={me.face} taken={others} onPick={(f) => { pad.be(f); saveMe({ face: f }) }} />
  const body = (children: ReactNode) => <Screen colour={colour} top={head}>{children}</Screen>
  const lead = tv.people.find((p) => p.id === tv.captain)

  if (tv.phase === 'lobby' || (tv.phase === 'board' && !me.playing)) {
    if (!pad.captain) return body(<Middle><button type="button" aria-label="Cho nhân vật nhảy" onClick={() => pad.hop()} className={`${RING} rounded-[40px] transition-transform active:-translate-y-4`}><Portrait who={me.face} mood="happy" size={130} /></button><p className={WORDS}>Vào rồi!</p><p className="text-lg">Chờ {lead?.name ?? 'bạn'} chọn game</p><p className="mt-4 text-sm">Trong lúc chờ: lắc máy hay chạm vào nhân vật là nó nhảy trên TV</p>{award}<Likes pad={pad} />{animals}<Kid pad={pad} /><Feel motion={motion} card={CARD} /></Middle>)
    return body(
      <div className="space-y-2.5">
        <p className={`${title.className} text-2xl`}>Bạn chọn game nhé</p>
        {award}
        <Asked pad={pad} size={1} />
        <Setup pad={pad} animals={animals} />
        <Menu pad={pad} alone={tv.people.length < 2} last={tv.game} />
        <Feel motion={motion} card={CARD} />
      </div>
    )
  }
  if (!me.playing) return body(<Middle><p className="text-2xl font-semibold">Đang có ván rồi</p><p>Xong ván này là bạn được vào.</p></Middle>)
  if (tv.phase === 'board') return body(
    <>
      <Middle>
        <Portrait who={me.face} mood={me.rank === 1 ? 'happy' : 'sad'} size={170} />
        <p className={WORDS}>{tv.people.filter((p) => p.playing).length > 1 ? (tv.cup?.final && tv.cup.trip !== null ? 'Hết hành trình!' : TOGETHER.includes(tv.game) ? crewTitle(tv.game, me.total ?? 0) : tv.people.every((p) => !p.playing || p.rank === 1) ? 'Hoà nhau!' : me.rank === 1 ? (tv.cup?.final ? (me.team !== null ? 'Đội bạn vô địch!' : 'Bạn vô địch!') : 'Bạn thắng!') : `Hạng ${me.rank}`) : 'Xong rồi!'}</p>
        {tv.cup?.final && me.title && <p className={`${title.className} text-2xl text-[#B3264F]`}>{me.title}</p>}
        {tv.cup && <Standing cup={tv.cup} me={me} people={tv.people} />}
        {!tv.cup?.final && tv.game === 'quan-giay' && <p className="font-mono text-xl">{pad.ms !== null ? `${seconds(pad.ms)} giây` : `${thickness(pad.turns, tv.goal).toFixed(1)} mm`}</p>}
        {!tv.cup?.final && tv.game === 'den-do' && <p className="text-xl">{pad.ms !== null && <span className="font-mono">{seconds(pad.ms)} giây, </span>}{pad.count ? `bị bắt ${pad.count} lần` : 'không bị bắt lần nào'}</p>}
        {!tv.cup?.final && tv.game === 'bung-pho' && <p className="text-xl">{pad.ms !== null && <span className="font-mono">{seconds(pad.ms)} giây, </span>}{pad.waiter?.spills ? `đổ ${pad.waiter.spills} tô` : 'không đổ giọt nào'}</p>}
        {!tv.cup?.final && tv.game === 'ru-ngu' && <p className="font-mono text-xl">{pad.ms !== null ? `${seconds(pad.ms)} giây` : `ngủ được ${Math.floor(pad.turns)}%`}</p>}
        {!tv.cup?.final && tv.game === 'di-day' && <p className="text-xl">{pad.ms !== null && <span className="font-mono">{seconds(pad.ms)} giây, </span>}{pad.walker?.falls ? `rơi ${pad.walker.falls} lần` : 'không rơi lần nào'}</p>}
        {!tv.cup?.final && tv.game === 'cau-ca' && <p className="font-mono text-xl">{pad.ms !== null ? `${seconds(pad.ms)} giây` : `${Math.floor(pad.turns)}/${tv.goal} con cá`}</p>}
        {!tv.cup?.final && (tv.rounds > 1 || tv.game === 'hung-qua' || tv.game === 'nem-vong' || tv.game === 'huc-vang' || TOGETHER.includes(tv.game) || tv.game === 'mochi-bao' || tv.game === 'nhay-day' || tv.game === 'chuyen-bom' || tv.game === 'go-trong') && typeof me.total === 'number' && <p className="font-mono text-xl" data-testid="total">{scoreText(tv.game, me.total)}</p>}
        {!!tv.gained && tv.book && <p className="text-lg font-bold" data-testid="gained">Sổ sao thêm {tv.gained} <span aria-hidden>⭐</span>, được <span className="font-mono">{starsOf(tv.book)}/{MOST_STARS}</span></p>}
        <p className="text-lg">{me.points} điểm cả buổi</p>
        {tv.cup?.final && award}
      </Middle>
      {pad.captain ? (
        <div className="space-y-3">
          {!tv.cup && <Asked pad={pad} size={tv.size} />}
          <button type="button" className={LIGHT} onClick={() => pad.ask({ k: 'again' })}>{!tv.cup ? 'Chơi lại' : tv.cup.final ? (tv.cup.trip !== null ? 'Đi chuyến nữa' : 'Đấu giải nữa') : tv.cup.at + 1 < tv.cup.of ? 'Game tiếp theo' : tv.cup.trip !== null ? 'Xem tổng kết' : 'Xem ai vô địch'}</button>
          {!tv.cup && <button type="button" className={GLASS} onClick={() => surprise(pad, GAMES.map((g) => g.id), tv.game, tv.size)}><span aria-hidden>🎲 </span>Game khác bất kỳ</button>}
          <button type="button" className={GLASS} onClick={() => pad.ask({ k: 'menu' })}>{tv.cup && !tv.cup.final ? (tv.cup.trip !== null ? 'Dừng hành trình' : 'Dừng giải') : 'Đổi game'}</button>
        </div>
      ) : <><p className="pb-3 text-center">{tv.cup && !tv.cup.final ? 'TV tự sang game tiếp theo' : `Chờ ${lead?.name ?? 'bạn'} chọn ván tiếp`}</p>{(!tv.cup || tv.cup.final) && <Likes pad={pad} />}</>}
    </>
  )
  if (tv.phase === 'reveal') return body(<Middle><Portrait who={me.face} mood="happy" size={150} /><p className={WORDS}>Nhìn lên TV!</p></Middle>)
  if (tv.game === 'den-do') return <Screen colour={pad.live ? LIGHTS[pad.light].colour : colour} top={head}><Run pad={pad} motion={motion} /></Screen>
  if (tv.game === 'cau-ca') return <Screen colour={pad.live && pad.ms === null ? WATER[pad.angler?.line ?? 'wait'].colour : colour} top={head}><Fishing pad={pad} motion={motion} /></Screen>
  if (tv.game === 'nhay-day') return <Screen colour={pad.down ? '#FF7F70' : colour} top={head}><Skip pad={pad} motion={motion} /></Screen>
  if (tv.game === 'mochi-bao') return <Screen colour={pad.answer === 'fooled' || pad.answer === 'late' ? '#FF7F70' : pad.answer ? '#7FDD8A' : colour} top={head}><Obey pad={pad} motion={motion} /></Screen>
  if (tv.game === 'bung-pho') return <Screen colour={pad.waiter?.waiting ? '#FF7F70' : colour} top={head}><Carry pad={pad} motion={motion} /></Screen>
  if (tv.game === 'ru-ngu') return <Screen colour={pad.live && pad.ms === null ? HUSH[pad.hush].colour : colour} top={head}><Lull pad={pad} motion={motion} /></Screen>
  if (tv.game === 'di-day') return <Screen colour={pad.hangs ? '#FF7F70' : colour} top={head}><Balance pad={pad} motion={motion} /></Screen>
  if (tv.game === 'bom-bong') return <Screen colour={pad.count === 2 ? '#FF7F70' : colour} top={head}><Pump pad={pad} motion={motion} /></Screen>
  if (tv.game === 'chuyen-bom') return <Screen colour={pad.bombed ? '#FF7F70' : colour} top={head}><Shake pad={pad} motion={motion} /></Screen>
  if (tv.game === 'nho-dieu') return <Screen colour={pad.myTurn ? (pad.dancer?.last === 'wrong' ? '#FF7F70' : '#7FDD8A') : colour} top={head}><Recall pad={pad} motion={motion} /></Screen>
  if (tv.game === 'go-trong') return body(<Drum pad={pad} motion={motion} />)
  if (tv.game === 'hung-qua' || tv.game === 'cheo-thuyen') return body(<Fruit pad={pad} motion={motion} />)
  if (tv.game === 'me-cung') return pad.live && tv.crew?.maze && tv.crew.maze.driver !== pad.id ? <Screen colour={colour} top={head}><MazeMap pad={pad} /></Screen> : body(<Roller pad={pad} motion={motion} />)
  if (tv.game === 'hop-y') return body(pad.live ? <MindCards pad={pad} motion={motion} /> : <Roller pad={pad} motion={motion} />)
  if (tv.game === 'nghieng-mam' || tv.game === 'bat-ma' || tv.game === 'but-chung' || tv.game === 'da-bong') return body(<Roller pad={pad} motion={motion} />)
  if (tv.game === 'dien-xem') { const m = pad.mime; return <Screen colour={m?.shown && !m.mine && m.chosen !== null ? (m.chosen === m.answer ? '#7FDD8A' : '#FF7F70') : m?.mine ? '#FFD84A' : colour} top={head}><Mime pad={pad} /></Screen> }
  if (isCrew(tv.game) && tv.game !== 'keo-co') return <Screen colour={pad.myMove ? (tv.crew?.act === 'trai' || tv.crew?.act === 'phai' ? '#FFB184' : '#7FDD8A') : colour} top={head}><Crew pad={pad} motion={motion} /></Screen>
  if (tv.game === 'huc-vang') return <Screen colour={pad.fallen ? '#FF7F70' : colour} top={head}><Roller pad={pad} motion={motion} /></Screen>
  if (tv.game === 'nem-vong') return body(<Toss pad={pad} motion={motion} />)
  if (tv.game === 'keo-co') return body(<Tug pad={pad} motion={motion} />)
  if (tv.game === 'rot-tra') return body(<Tea pad={pad} motion={motion} />)
  if (tv.game === 'dap-nieu') return body(<Pots pad={pad} motion={motion} />)
  return body(tv.game === 'dem-chim' ? <Birds pad={pad} /> : <Paper pad={pad} motion={motion} />)
}

/** How far the cup has come, and where one stands in it. */
function Standing({ cup, me, people }: { cup: NonNullable<TvSays['cup']>; me: Seat; people: readonly Seat[] }) {
  const { teams } = cup, ahead = people.filter((p) => p.playing && p.cup > me.cup).length
  if (cup.trip !== null) return <p className="text-lg font-bold" data-testid="standing">{cup.final ? '' : `Game ${cup.at + 1}/${cup.of}, `}cả đội có {cup.trip}/{cup.of * 3} sao</p>
  return (
    <div className="text-lg">
      <p>{cup.final ? 'Giải đấu kết thúc' : `Giải đấu, game ${cup.at + 1}/${cup.of}`}</p>
      {teams && me.team !== null ? <p className="font-bold" data-testid="standing">Đội bạn {teams[me.team]}, đội kia {teams[1 - me.team]}</p>
        : !cup.final && <p className="font-bold" data-testid="standing">{me.cup} điểm, {ahead ? `đang hạng ${ahead + 1}` : 'đang dẫn đầu'}</p>}
      {cup.at + 2 === cup.of && <p>Ván tới là ván cuối, điểm nhân đôi</p>}
    </div>
  )
}

const CUP_SIZES = ['Dễ', 'Vừa', 'Khó'] as const
/** What this phone has seen tonight, in order. */
const tonight: GameId[] = []
const surprise = (pad: Pad, from: readonly GameId[], last: GameId, size: Size) => { tonight.push(last); pad.ask({ k: 'play', game: anyGame(from, tonight, Math.random()), size }) }
/** Who looks for team games goes on looking for them after this one. */
let lastKind: Kind | 'doi' | null = null
/** All there is to play, one line each; the one that is open shows its rule and its sizes. */
function Menu({ pad, alone, last }: { pad: Pad; alone: boolean; last: GameId }) {
  const [open, setOpen] = useState<GameId | 'cup' | 'trip' | null>(last)
  const [teams, setTeams] = useState(false)
  const [long, setLong] = useState(false)
  const [far, setFar] = useState(false)
  const [kind, setKindNow] = useState(lastKind), setKind = (k: typeof lastKind) => { lastKind = k; setKindNow(k) }
  const book = pad.tv?.book ?? {}
  const shown = LISTED.filter((g) => !kind || (kind === 'doi' ? isCrew(g.id) : g.kind === kind))
  const list: { id: GameId | 'cup' | 'trip'; icon: string; name: string; text: string; sizes: readonly [string, string, string]; pick: (size: Size) => void }[] = [
    { id: 'cup', icon: '🏆', name: 'Giải đấu', text: `Bốc thăm ${long ? LONG_CUP_GAMES : CUP_GAMES} game chơi liền nhau, ai nhiều điểm nhất thì nâng cúp${alone ? '. Chơi một mình thì có 2 bạn máy vào đấu cùng' : ''}`, sizes: CUP_SIZES, pick: (size) => pad.ask({ k: 'cup', size, teams, long }) },
    { id: 'trip', icon: '🗺️', name: 'Hành trình đồng đội', text: `Cả nhà một đội, chơi liền ${far ? LONG_TRIP_GAMES : TRIP_GAMES} game chung, xem gom được bao nhiêu trên ${(far ? LONG_TRIP_GAMES : TRIP_GAMES) * 3} sao. Một mình cũng đi được`, sizes: CUP_SIZES, pick: (size) => pad.ask({ k: 'cup', size, trip: true, long: far }) },
    ...shown.map((g) => ({ ...g, pick: (size: Size) => pad.ask({ k: 'play', game: g.id, size }) })),
  ]
  // In the size that suits everybody.
  const any = () => surprise(pad, shown.map((g) => g.id), last, 1)
  return (
    <div className="space-y-2.5">
      <button type="button" className={LIGHT} onClick={any}><span aria-hidden>🎲 </span>Chọn đại một game</button>
      <div role="group" aria-label="Loại game" className="grid grid-cols-4 gap-1.5">
        {[{ id: null, name: 'Tất cả' }, ...KINDS].map((k) => (
          <button key={k.name} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}
            className={`${RING} min-h-[44px] rounded-[18px_14px_20px_12px] border-[3px] border-[#1F1A20] px-0.5 text-[13px] font-bold leading-tight text-[#1F1A20] ${kind === k.id ? 'bg-[#FFD84A]' : 'bg-white'}`}>{k.name}</button>
        ))}
        <button type="button" aria-pressed={kind === 'doi'} onClick={() => setKind(kind === 'doi' ? null : 'doi')}
          className={`${RING} col-span-4 min-h-[44px] rounded-[18px_14px_20px_12px] border-[3px] border-[#1F1A20] px-2 text-[15px] font-bold text-[#1F1A20] ${kind === 'doi' ? 'bg-[#FFD84A]' : 'bg-[#CDEBFA]'}`}><span aria-hidden>🤝 </span>Chơi đồng đội</button>
      </div>
      {kind === 'doi' && <p className="text-center font-bold" data-testid="book">Sổ sao của cả nhà: <span className="font-mono">{starsOf(book)}/{MOST_STARS}</span> <span aria-hidden>⭐</span></p>}
      {list.filter((g) => g.id !== 'cup' || kind !== 'doi').map(({ id, icon, name, text, sizes, pick }) => (
        <section key={id} className={`${CARD} ${id === 'cup' ? 'bg-[#FFF2BF]' : id === 'trip' ? 'bg-[#CDEBFA]' : 'bg-white'}`} aria-label={name}>
          <h2>
            <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)} className={`${title.className} ${RING} flex min-h-[56px] w-full items-center gap-2 rounded-[24px] px-4 text-left text-xl`}>
              <span aria-hidden>{icon}</span><span className="flex-1">{name}{id !== 'cup' && id !== 'trip' && NEWEST.includes(id) && <span className="ml-2 inline-block -rotate-3 rounded-lg bg-[#B3264F] px-2 py-0.5 align-middle font-sans text-xs font-bold text-white">Mới</span>}{id !== 'cup' && id !== 'trip' && isCrew(id) && <span className="ml-1.5 inline-block rounded-lg border-2 border-[#1F1A20] bg-[#CDEBFA] px-1.5 align-middle font-sans text-xs font-bold"><span className="sr-only">Chơi </span>{SIDED.includes(id) ? '2 đội' : 'đội'}</span>}{id !== 'cup' && id !== 'trip' && starsOf(book, [id]) > 0 && <span className="ml-1.5 inline-block whitespace-nowrap align-middle font-mono text-xs font-bold">{starsOf(book, [id])}/9<span aria-hidden> ⭐</span><span className="sr-only"> sao</span></span>}</span>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden className={`transition-transform ${open === id ? 'rotate-180' : ''}`}><path d="M5 9l7 7 7-7" fill="none" stroke="#1F1A20" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </h2>
          {open === id && <div className="px-4 pb-4"><p className="text-sm">{text}</p>{id === 'cup' && <><Tick on={teams} turn={setTeams} name="Chia 2 đội" text="Bốc thăm 2 người một đội, thiếu người thì bạn máy vào" /><Tick on={long} turn={setLong} name={`Giải dài ${LONG_CUP_GAMES} game`} text="Khoảng 12 phút, thay vì khoảng 6 phút" /></>}{id === 'trip' && <Tick on={far} turn={setFar} name={`Đi xa ${LONG_TRIP_GAMES} game`} text="Khoảng 12 phút, thay vì khoảng 6 phút" />}<Sizes names={sizes} onPick={pick} best={id === 'cup' || id === 'trip' ? undefined : ([0, 1, 2] as const).map((size) => pad.tv?.best?.[bestKey(id, size)]).map((b) => b && { score: scoreText(id, b.ms), name: b.name })} stars={id === 'cup' || id === 'trip' || !TOGETHER.includes(id) ? undefined : ([0, 1, 2] as const).map((size) => book[bestKey(id, size)] ?? 0)} /></div>}
        </section>
      ))}
    </div>
  )
}

const Tick = ({ on, turn, name, text }: { on: boolean; turn: (on: boolean) => void; name: string; text: string }) => (
  <label className="mt-2 flex min-h-[44px] items-center gap-3 font-bold"><input type="checkbox" checked={on} onChange={(e) => turn(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#1F1A20]" /><span>{name}<span className="block text-xs font-medium">{text}</span></span></label>
)

function Sizes({ names, onPick, best, stars }: { stars?: readonly number[]; names: readonly [string, string, string]; onPick: (size: Size) => void; best?: readonly ({ score: string; name: string } | undefined)[] }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {names.map((s, i) => {
        const record = best?.[i]
        return (
          <div key={s} className="min-w-0 text-center">
            <button type="button" onClick={() => onPick(i as Size)} className={`${RING} min-h-[64px] w-full rounded-[20px_16px_22px_14px] border-[3px] border-[#1F1A20] bg-[#FFE9A8] px-1 text-sm font-bold leading-tight active:bg-[#FFD84A]`}>{s}</button>
            {!!stars?.[i] && <p className="mt-1 text-xs leading-none"><span className="sr-only">{stars[i]} trên 3 sao</span><span aria-hidden>{'⭐'.repeat(stars[i])}</span></p>}
            {record && <p className="mt-1 truncate text-xs" title={`Kỷ lục: ${record.score}, ${record.name}`}><span className="sr-only">Kỷ lục: </span><span className="font-mono font-bold">{record.score}</span><br />{record.name}</p>}
          </div>
        )
      })}
    </div>
  )
}

/** Players without a phone, for somebody who is alone or wants a fuller stage. */
function Bots({ pad }: { pad: Pad }) {
  const people = pad.tv?.people ?? [], n = people.filter((p) => p.bot).length, most = Math.min(3, MAX_PLAYERS - people.length + n)
  const step = (by: number, sign: string, label: string, off: boolean) => <button type="button" aria-label={label} disabled={off} onClick={() => pad.ask({ k: 'bots', n: n + by })} className={`${CARD} ${RING} ${title.className} h-12 w-14 bg-[#FFE9A8] text-2xl leading-none active:bg-[#FFD84A] disabled:opacity-35`}>{sign}</button>
  return (
    <div className={`${CARD} flex items-center gap-2 bg-white py-2 pl-4 pr-3`} role="group" aria-label="Bạn máy">
      <p className="min-w-0 flex-1 leading-tight"><span className="font-bold">Bạn máy</span><span className="block text-xs">TV chơi cùng, sức ngang bạn</span></p>
      {step(-1, '−', 'Bớt bạn máy', n < 1)}
      <p className="w-7 text-center font-mono text-2xl font-bold" aria-live="polite">{n}</p>
      {step(1, '+', 'Thêm bạn máy', n >= most)}
    </div>
  )
}

/** Whoever does not choose can still say what would be nice. */
function Likes({ pad }: { pad: Pad }) {
  const [open, setOpen] = useState(false)
  const like = pad.me?.like ?? null, mine = GAMES.find((g) => g.id === like)
  return (
    <section className={`${CARD} w-full bg-white text-left`} aria-label="Xin chơi game">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${RING} flex min-h-[64px] w-full items-center gap-3 rounded-[24px] px-4 py-2 text-left`}>
        <span aria-hidden className="text-2xl">{mine?.icon ?? '🙋'}</span>
        <span className="flex-1" aria-live="polite"><b className="block">{mine ? `Đang xin chơi ${mine.name}` : 'Xin chơi game'}</b><span className="block text-xs">{mine ? 'TV và người chọn đều thấy rồi' : 'Chọn game bạn thích, người chọn sẽ thấy ngay'}</span></span>
        <span className="text-sm underline underline-offset-4">{open ? 'Đóng' : mine ? 'Đổi' : 'Mở'}</span>
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-2 px-3 pb-3">
          {LISTED.map((g) => (
            <button key={g.id} type="button" aria-pressed={g.id === like} onClick={() => { pad.ask({ k: 'like', game: g.id === like ? null : g.id }); setOpen(g.id === like) }}
              className={`${RING} flex min-h-[48px] items-center gap-2 rounded-[18px_14px_20px_12px] border-[3px] border-[#1F1A20] px-2 text-left text-sm font-bold leading-tight ${g.id === like ? 'bg-[#FFD84A]' : 'bg-[#FFF2BF]'}`}><span aria-hidden>{g.icon}</span>{g.name}</button>
          ))}
        </div>
      )}
    </section>
  )
}

/** What the others would like: one tap and it starts. */
function Asked({ pad, size }: { pad: Pad; size: Size }) {
  const people = (pad.tv?.people ?? []).filter((p) => p.here && !p.bot && p.like)
  const wanted = GAMES.filter((g) => people.some((p) => p.like === g.id))
  if (!wanted.length) return null
  return (
    <div className="space-y-2" role="group" aria-label="Game mọi người xin chơi">
      {wanted.map((g) => (
        <button key={g.id} type="button" onClick={() => pad.ask({ k: 'play', game: g.id, size })} className={`${CARD} ${RING} flex min-h-[60px] w-full items-center gap-3 bg-[#FFD84A] px-4 py-2 text-left`}>
          <span aria-hidden className="text-2xl">{g.icon}</span>
          <span className="flex-1"><span className="block text-sm">{people.filter((p) => p.like === g.id).map((p) => p.name).join(', ')} xin chơi</span><b className="block text-lg leading-tight">{g.name}</b></span>
          <span className="font-bold underline underline-offset-4">Chơi luôn</span>
        </button>
      ))}
    </div>
  )
}

/** Let somebody else choose. */
function Pass({ pad }: { pad: Pad }) {
  const others = (pad.tv?.people ?? []).filter((p) => p.here && !p.bot && p.id !== pad.id)
  if (!others.length) return null
  return (
    <div className={`${CARD} flex flex-wrap items-center gap-2 bg-white px-4 py-2`} role="group" aria-label="Nhường quyền chọn game">
      <span className="min-w-[7rem] flex-1 font-bold leading-tight">Nhường chọn game cho</span>
      {others.map((p) => <button key={p.id} type="button" onClick={() => pad.ask({ k: 'lead', id: p.id })} className={`${RING} flex min-h-[44px] max-w-full items-center gap-1.5 rounded-[18px_14px_20px_12px] border-[3px] border-[#1F1A20] bg-[#FFE9A8] py-0.5 pl-1.5 pr-3 font-bold active:bg-[#FFD84A]`}><Portrait who={p.face} size={30} /><span className="truncate">{p.name}</span></button>)}
    </div>
  )
}

/** For small hands: the same games with a kinder measure, for this player only. */
function Kid({ pad }: { pad: Pad }) {
  return (
    <button type="button" role="switch" aria-checked={pad.kid} onClick={() => { pad.beKid(!pad.kid); saveMe({ kid: pad.kid }) }} className={`${CARD} ${RING} flex min-h-[64px] w-full items-center gap-3 bg-white px-4 py-2 text-left`}>
      <span aria-hidden className="text-3xl">🐣</span>
      <span className="flex-1"><b className="block">Chế độ bé</b><span className="block text-xs">Nới tay cho bé chơi ngang người lớn, không tính kỷ lục</span></span>
      <span aria-hidden className={`relative h-8 w-14 shrink-0 rounded-full border-[3px] border-[#1F1A20] transition-colors ${pad.kid ? 'bg-[#8FD08A]' : 'bg-[#E8E2EA]'}`}><span className={`absolute left-0.5 top-0.5 h-[22px] w-[22px] rounded-full border-[3px] border-[#1F1A20] bg-white transition-transform ${pad.kid ? 'translate-x-6' : ''}`} /></span>
    </button>
  )
}

/** The captain sees the games first: everything else is one row, and opens on a tap. */
function Setup({ pad, animals }: { pad: Pad; animals: ReactNode }) {
  const [open, setOpen] = useState<'animal' | 'kid' | 'bots' | 'pass' | null>(null)
  const people = pad.tv?.people ?? [], bots = people.filter((p) => p.bot).length, others = people.some((p) => p.here && !p.bot && p.id !== pad.id)
  const tab = (id: NonNullable<typeof open>, picture: ReactNode, name: string, now: string) => (
    <button key={id} type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)} className={`${CARD} ${RING} flex min-h-[84px] min-w-0 flex-1 flex-col items-center justify-center px-1 py-1.5 text-center leading-tight ${open === id ? 'bg-[#FFD84A]' : 'bg-white'}`}>
      <span aria-hidden className="flex h-8 items-center text-2xl">{picture}</span>
      <b className="text-[13px]">{name}</b> <span className="text-xs">{now}</span>
    </button>
  )
  return (
    <div className="space-y-2.5">
      <div className="flex gap-2">
        {tab('animal', <Portrait who={pad.me?.face ?? 0} size={34} />, 'Nhân vật', 'Đổi')}
        {tab('kid', '🐣', 'Chế độ bé', pad.kid ? 'Đang bật' : 'Tắt')}
        {tab('bots', '🤖', 'Bạn máy', bots ? `${bots} bạn` : 'Thêm')}
        {others && tab('pass', '🙌', 'Nhường', 'Cho bạn')}
      </div>
      {open === 'animal' ? animals : open === 'kid' ? <Kid pad={pad} /> : open === 'bots' ? <Bots pad={pad} /> : open === 'pass' ? <Pass pad={pad} /> : null}
    </div>
  )
}

/** The captain need not wait forever for somebody who went to the kitchen. */
/** Ends the game for everybody. Has to be held: a thumb gets there by accident when the arm swings. */
const HOLD_MS = 1000
function Stop({ onStop }: { onStop: () => void }) {
  const [held, setHeld] = useState(false)
  const stop = useRef(onStop)
  useEffect(() => { stop.current = onStop })
  useEffect(() => {
    if (!held) return
    const t = setTimeout(() => { setHeld(false); stop.current() }, HOLD_MS)
    return () => clearTimeout(t)
  }, [held])
  const off = () => setHeld(false)
  return (
    <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => setHeld(true)} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onClick={(e) => { if (e.detail === 0) onStop() }}
      className={`${RING} relative min-h-[44px] overflow-hidden rounded-xl border-2 border-[#1F1A20]/40 bg-white/60 px-3 text-sm font-bold`}>
      <span aria-hidden className="absolute inset-y-0 left-0 bg-[#FF9C8C]" style={{ width: held ? '100%' : 0, transition: held ? `width ${HOLD_MS}ms linear` : 'none' }} />
      <span className="relative">Giữ để dừng</span>
    </button>
  )
}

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
  return [finger, (on) => { motion.use(on); setFinger(on) }]
}
function Swap({ finger, motion, turnTo, words }: { finger: boolean; motion: Motion; turnTo: (on: boolean) => void; words: string }) {
  if (finger) return motion.hasSensor ? <button type="button" className={GLASS} onClick={() => turnTo(false)}>Chơi bằng cảm biến</button> : null
  return <button type="button" className={GLASS} onClick={() => turnTo(true)}>{words}</button>
}

const LIGHTS = {
  xanh: { colour: '#7FDD8A', word: 'CHẠY!' },
  vang: { colour: '#FFCF3D', word: 'SẮP ĐỎ!' },
  do: { colour: '#FF7F70', word: 'ĐỨNG IM!' },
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
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how="run" />}
        <p className="font-mono text-6xl font-bold" data-testid="steps">{gone}<span className="text-2xl font-medium">/{goal}</span></p>
        <div className="h-6 w-full max-w-xs overflow-hidden rounded-full border-4 border-[#1F1A20] bg-white"><div className="h-full bg-[#FF8F7C]" style={{ width: `${(gone / goal) * 100}%` }} /></div>
        {trying && !pad.ready && <p className="text-base">{finger ? 'Đèn xanh chạm liên tục, đèn đỏ bỏ tay ra' : 'Cầm chắc máy, vung tay như đang chạy. Đèn đỏ thì đứng im như tượng'}</p>}
      </Middle>
      {finger && pad.ms === null && !(trying && pad.ready) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.taps.tap(performance.now()); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[220px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">CHẠM!</span></button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

function Skip({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', busy = pad.ms === null && !(trying && pad.ready)
  const [finger, turnTo] = useFinger(motion)
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{pad.ms !== null ? 'Hết dây rồi!' : trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Bấm nhảy thử 2 cái' : 'Nhảy thử 2 cái') : !pad.live ? 'Nhìn dây trên TV…' : pad.down ? 'Vấp rồi!' : 'Nhìn dây mà nhảy!'}</p>
        {trying && busy && !finger && <Gesture how="jump" />}
        {pad.live && <p className="text-xl">{pad.turns ? `vấp ${pad.turns} lần` : 'chưa vấp lần nào'}</p>}
        {busy && <p className="text-base">{finger ? 'Dây sắp quét sát đất thì bấm' : trying ? 'Cầm chắc máy bằng hai tay, nhảy nhỏ thôi cũng được' : 'Nhảy nhỏ thôi. Máy không nhận thì bấm nút'}</p>}
      </Middle>
      {/* With the sensor too: nobody stands there helplessly for a whole round. */}
      {busy && (finger || !trying) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.hop(0, true); pad.tick() }} className={`${RING} ${title.className} relative mb-3 ${finger ? 'h-[38vh]' : 'h-[24vh]'} w-full text-5xl transition-transform active:scale-95`}>
          <Bun who={pad.me?.face ?? 0} glad={!pad.down} /><span className="relative">NHẢY!</span>
        </button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const ANSWER: Record<Answer, string> = { done: 'Nhanh lắm!', held: 'Khôn đó!', late: 'Chậm quá!', fooled: 'Bị lừa rồi!' }
const HOW = { trai: 'lean', phai: 'lean', phang: 'flat', dap: 'swing' } as const
function Obey({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  const words = pad.ms !== null ? 'Hết lệnh rồi!' : trying ? (pad.ready ? 'Chuẩn rồi!' : `Thử: ${SPOKEN[pad.wanted].toLowerCase()}`) : !pad.live ? 'Nhìn TV nhé…' : pad.answer ? ANSWER[pad.answer] : 'Nhìn TV!'
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how={HOW[pad.wanted]} />}
        {pad.live && <p className="font-mono text-3xl font-bold" data-testid="took">{seconds(pad.turns)}<span className="text-lg font-medium"> giây</span></p>}
        {pad.ms === null && !pad.ready && <p className="text-base">{`${finger ? 'TV bảo gì thì bấm nút đó' : 'Cầm máy dựng đứng, làm xong thì dựng lại ngay'}. Không có chữ "Mochi bảo" thì đứng yên`}</p>}
      </Middle>
      {finger && pad.ms === null && !(trying && pad.ready) && (
        <FourMoves pad={pad} motion={motion} />
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

/** The four moves for a finger. */
function FourMoves({ pad, motion }: { pad: Pad; motion: Motion }) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-3">
      {(['trai', 'phai', 'phang', 'dap'] as const).map((m) => (
        <button key={m} type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.buttons.press(m, performance.now()); pad.tick() }} className={`${CARD} ${RING} ${title.className} min-h-[92px] bg-[#FFE9A8] px-2 text-xl active:bg-[#FFC21A]`}>{SPOKEN[m]}</button>
      ))}
    </div>
  )
}

function Recall({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', { dancer, myTurn } = pad
  const [finger, turnTo] = useFinger(motion)
  const words = trying ? (pad.ready ? 'Chuẩn rồi!' : `Thử: ${SPOKEN[pad.wanted].toLowerCase()}`) : pad.ms !== null ? 'Xong, nhớ giỏi quá!' : !pad.live ? 'Nhìn TV nhé…' : !myTurn ? 'Nhìn và nhớ!' : dancer?.last === 'wrong' ? 'Sai rồi, thử lại!' : dancer?.n ? 'Đúng! Tiếp đi' : 'Tới bạn!'
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how={HOW[pad.wanted]} />}
        {myTurn && <p className="font-mono text-5xl font-bold">{dancer?.n ?? 0}<span className="text-2xl font-medium"> động tác đúng</span></p>}
        {pad.ms === null && !pad.ready && <p className="text-base">{finger ? 'Mochi múa xong thì bấm lại đúng thứ tự' : 'Mochi múa xong thì làm lại đúng thứ tự. Sau mỗi động tác, dựng máy thẳng lại'}</p>}
      </Middle>
      {finger && pad.ms === null && !(trying && pad.ready) && <FourMoves pad={pad} motion={motion} />}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

function Carry({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  const goal = trying ? TRY_STEPS : pad.tv?.goal || 1, gone = Math.min(goal, Math.floor(pad.turns))
  const { waiting, lean } = pad.waiter ?? { waiting: false, lean: 0 }
  const words = pad.ms !== null ? 'Bưng tới rồi!'
    : waiting ? (lean < 0.75 ? 'Đổ rồi, chờ tô khác' : 'Đổ rồi! Để máy phẳng lại')
    : trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Chạm thử 6 cái, đều tay' : 'Để máy phẳng, bước 6 bước')
    : !pad.live ? 'Để máy nằm phẳng…' : lean > 0.7 ? (finger ? 'Chậm thôi!' : 'Coi chừng đổ!') : 'Bưng đi!'
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how="flat" />}
        {(!trying || finger || pad.ready) && <span aria-hidden className="block text-8xl leading-none" style={{ transform: `rotate(${Math.min(1.3, lean) * 24}deg)`, opacity: waiting ? 0.25 : 1 }}>🍜</span>}
        <div aria-hidden className="h-5 w-full max-w-[220px] overflow-hidden rounded-full border-4 border-[#1F1A20] bg-white"><div className="h-full" style={{ width: `${Math.min(1, lean) * 100}%`, backgroundColor: lean > 0.7 ? '#F2645A' : '#8FD08A' }} /></div>
        <p className="font-mono text-4xl font-bold" data-testid="steps">{gone}<span className="text-xl font-medium">/{goal}</span></p>
        {trying && !pad.ready && <p className="text-base">{finger ? 'Chạm nhanh quá là sánh ra ngoài' : 'Đặt máy trên lòng bàn tay, màn hình ngửa lên. Thanh đỏ là sắp đổ'}</p>}
      </Middle>
      {finger && pad.ms === null && !(trying && pad.ready) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.step(); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[200px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">BƯỚC!</span></button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

/** What the line does, in words and as a colour one sees from the corner of the eye. */
const WATER: Record<Line, { colour: string; word: string }> = {
  wait: { colour: '#9ADCF7', word: 'Đợi cá cắn…' },
  nibble: { colour: '#9ADCF7', word: 'Đợi cá cắn…' },
  bite: { colour: '#FF7F70', word: 'GIẬT!' },
  reel: { colour: '#FFCF3D', word: 'QUAY DÂY!' },
  land: { colour: '#7FDD8A', word: 'Được cá rồi!' },
  early: { colour: '#E3DCE8', word: 'Sớm quá!' },
  gone: { colour: '#E3DCE8', word: 'Cá chạy mất!' },
}

function Fishing({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  const line = pad.angler?.line ?? 'wait', fish = Math.floor(pad.turns)
  const winding = trying ? pad.turns >= 1 : line === 'reel'
  const words = pad.ms !== null ? 'Đủ cá rồi!'
    : trying ? (pad.ready ? 'Chuẩn rồi!' : !winding ? (finger ? 'Chạm GIẬT một cái' : 'Giật cần thử một cái') : finger ? 'Giờ vuốt tròn 3 vòng' : 'Giờ xoay tay 3 vòng')
    : !pad.live ? 'Chuẩn bị…' : WATER[line].word
  const part = trying ? (pad.turns - 1) / TRY_TURNS : pad.turns - fish
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how={winding ? 'wind' : 'strike'} />}
        {!trying && <p className="font-mono text-5xl font-bold" data-testid="fish">{fish}<span className="text-2xl font-medium">/{pad.tv?.goal} con</span></p>}
        {winding && <Wheel done={part} ok={trying && pad.ready} finger={finger} motion={motion} />}
        {!winding && (trying || !pad.live) && <p className="text-base">{finger ? 'Phao chìm hẳn thì chạm, rồi vuốt tròn để kéo cá lên' : `Cầm chắc máy. Máy ${vibrates() ? 'rung mạnh' : 'kêu dồn'} là cá cắn: giật lên, rồi xoay tròn tay để quay dây`}</p>}
        {pad.live && pad.ms === null && line === 'wait' && <p className="text-base">Giữ yên tay, nhìn phao trên TV</p>}
      </Middle>
      {finger && !winding && pad.ms === null && (trying || (pad.live && line !== 'land')) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.swing(); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[240px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">GIẬT!</span></button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

function Tea({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  useEffect(() => () => motion.press.release(), [motion])
  const pouring = pad.count > POUR_FROM
  const words = pad.ms !== null ? (pad.turns > 100 ? 'Tràn rồi!' : 'Xong ly này!')
    : trying ? (pad.ready ? 'Chuẩn rồi!' : pad.turns < 1 ? (finger ? 'Giữ nút để rót thử' : 'Nghiêng máy rót thử') : finger ? 'Giờ thả tay ra' : 'Giờ dựng thẳng lại')
    : !pad.live ? `Ly ${(pad.tv?.round ?? 0) + 1}, chuẩn bị…` : pouring ? 'Đang rót…' : pad.turns > 2 ? 'Dừng rồi à?' : finger ? 'Giữ nút để rót' : 'Nghiêng để rót'
  const busy = pad.ms === null && !(trying && pad.ready)
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how="pour" />}
        {/* Leans as the pot on the TV does. */}
        <div aria-hidden className="my-4 text-8xl transition-transform duration-75" style={{ transform: `rotate(${busy ? Math.min(pad.count, 85) : 0}deg)` }}>🫖</div>
        {busy && <p className="text-base">{finger ? 'Giữ lâu thì chảy nhanh. Tới vạch đỏ trên TV thì thả tay' : 'Cầm máy thẳng đứng như cầm bình trà. Nghiêng nhiều chảy nhanh, tới vạch đỏ trên TV thì dựng lại'}</p>}
      </Middle>
      {finger && busy && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); motion.press.press(performance.now()); pad.tick() }} onPointerUp={() => motion.press.release()} onPointerCancel={() => motion.press.release()}
          className={`${title.className} ${RING} relative mb-3 min-h-[240px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">RÓT!</span></button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Giữ màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const CAME: Record<Landed, string> = { caught: 'Hứng được!', lost: 'Rớt mất rồi!', worm: 'Ui, sâu!', dodged: '' }
function Fruit({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', boat = pad.tv?.game === 'cheo-thuyen', it = boat ? 'thuyền' : 'rổ'
  const [finger, turnTo] = useFinger(motion)
  const rail = useRef<HTMLDivElement>(null)
  const x = readX(pad.count), busy = pad.ms === null && (trying ? !pad.ready : true)
  const words = pad.ms !== null ? 'Hết quả rồi!'
    : trying ? (pad.ready ? 'Chuẩn rồi!' : pad.turns < 1 ? (finger ? `Kéo ${it} sang trái` : 'Nghiêng máy sang trái') : finger ? 'Giờ kéo sang phải' : 'Giờ nghiêng sang phải')
    : !pad.live ? 'Chuẩn bị…' : boat ? 'Nhìn TV, cùng lái nào!' : (pad.landed && CAME[pad.landed]) || (finger ? 'Kéo rổ theo quả!' : 'Nghiêng theo quả!')
  const drag = (at: number) => {
    const box = rail.current?.getBoundingClientRect()
    if (!box || !finger) return
    motion.slide = Math.min(1, Math.max(-1, ((at - box.left) / box.width) * 2.4 - 1.2))
    pad.tick()
  }
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how="lean" />}
        {pad.live && <p className="font-mono text-4xl font-bold" data-testid="got">{boat ? pad.tv?.raft?.got ?? 0 : pad.got}<span className="text-xl font-medium"> {boat ? 'bông' : 'quả'}</span></p>}
        {busy && <p className="text-base">{finger ? 'Đặt ngón tay lên thanh dưới, kéo trái phải' : 'Cầm máy dọc bằng hai tay, nghiêng như lái xe. Không cần nghiêng nhiều'}</p>}
      </Middle>
      <div ref={rail} aria-hidden={!finger} style={{ touchAction: 'none' }} data-testid="rail"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e.clientX) }} onPointerMove={(e) => { if (e.buttons) drag(e.clientX) }}
        className={`relative mb-3 w-full overflow-hidden rounded-[40px] border-4 border-[#1F1A20] bg-white/60 ${finger ? 'h-[200px]' : 'h-[88px]'}`}>
        <span aria-hidden className="absolute top-1/2 text-6xl" style={{ left: `${50 + x * 40}%`, transform: 'translate(-50%, -50%)' }}>{boat ? '🛶' : '🧺'}</span>
      </div>
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Dùng ngón tay" />}{!pad.ready && !finger && <button type="button" className={GLASS} onClick={() => motion.turnRound()}>{boat ? 'Thuyền' : 'Rổ'} chạy ngược? Đổi chiều</button>}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const WAYS = ['trái', 'phải', 'tới', 'lui'] as const
function Roller({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try'
  const [finger, turnTo] = useFinger(motion)
  const pan = useRef<HTMLDivElement>(null)
  const { x, y } = readTilt(pad.count), ways = pad.ways, shared = pad.tv?.game === 'nghieng-mam', maze = pad.tv?.game === 'me-cung', torch = pad.tv?.game === 'bat-ma', draws = pad.tv?.game === 'but-chung', foot = pad.tv?.game === 'da-bong', side = pad.me?.side ?? 0, goals = pad.tv?.boats, lr = !!pad.tv?.crew?.pen?.flat.includes(pad.id), ud = !!pad.tv?.crew?.pen?.up.includes(pad.id)
  const words = trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Kéo bi đủ 4 phía' : 'Nghiêng đủ 4 phía') : !pad.live ? 'Giữ máy thoải mái…' : foot ? `Sút sang ${side ? 'TRÁI' : 'PHẢI'}!` : draws ? (lr && ud ? 'Lái bút đi nào!' : lr ? 'Bạn lái TRÁI PHẢI' : ud ? 'Bạn lái LÊN XUỐNG' : 'Cầm bút nào…') : torch ? 'Rọi đèn bắt ma!' : maze ? (pad.tv?.crew?.maze ? 'Bạn cầm đèn! Nghe đồng đội' : pad.tv?.crew?.mine.includes(pad.id) ? 'Bạn cầm đèn, đi nào!' : 'Xem ai cầm đèn…') : shared ? 'Cùng nghiêng nào!' : pad.fallen ? 'Văng rồi! Chờ chút…' : 'Húc đi!'
  const drag = (e: React.PointerEvent) => {
    const box = pan.current?.getBoundingClientRect()
    if (!box || !finger) return
    const at = (v: number, from: number, long: number) => Math.min(1, Math.max(-1, ((v - from) / long) * 2.6 - 1.3))
    motion.slide = at(e.clientX, box.left, box.width); motion.slideY = at(e.clientY, box.top, box.height)
    pad.tick()
  }
  // A torch stays where it was pointed.
  const stop = () => { if (!torch) motion.slide = motion.slideY = 0; pad.tick() }
  useEffect(() => () => { motion.slide = motion.slideY = 0 }, [motion])
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        <div ref={pan} data-testid="pan" aria-hidden={!finger} style={{ touchAction: 'none' }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e) }} onPointerMove={(e) => { if (e.buttons) drag(e) }} onPointerUp={stop} onPointerCancel={stop}
          className="relative h-[230px] w-[230px] rounded-full border-4 border-[#1F1A20] bg-[#FFE9B8]">
          {draws && pad.live && ([[lr, '◀', 'left-2 top-1/2 -translate-y-1/2'], [lr, '▶', 'right-2 top-1/2 -translate-y-1/2'], [ud, '▲', 'left-1/2 top-1 -translate-x-1/2'], [ud, '▼', 'bottom-1 left-1/2 -translate-x-1/2']] as const).map(([on, sign, at]) => on && <span key={sign} aria-hidden className={`absolute font-mono text-2xl font-bold ${at}`}>{sign}</span>)}
          <span aria-hidden className="absolute h-14 w-14 rounded-full border-4 border-[#1F1A20] bg-[#C9B6F2]" style={{ left: `${50 + x * 36}%`, top: `${50 + y * 36}%`, transform: 'translate(-50%, -50%)' }} />
        </div>
        {trying && !pad.ready && <p className="font-bold">{WAYS.map((w, i) => <span key={w} className={`mx-1.5 inline-block ${ways[i] ? 'line-through opacity-50' : ''}`}>{w}</span>)}</p>}
        {foot && <p className="text-lg font-bold">{TEAM_NAMES[side]}{pad.live && goals && <span className="ml-2 font-mono text-3xl" data-testid="got">{goals[0].m} : {goals[1].m}</span>}</p>}
        {(shared || maze || torch || draws) && pad.live && <p className="font-mono text-4xl font-bold" data-testid="got">{pad.tv?.crew?.got ?? 0}<span className="text-xl font-medium">{draws ? ' tim' : torch ? ' điểm' : maze ? ' mê cung' : ' kẹo'}</span></p>}
        {!pad.ready && <p className="text-base">{foot ? (finger ? 'Kéo ngón tay trong vòng tròn để chạy, chạm bóng là sút' : 'Cầm máy hơi ngửa, nghiêng về đâu chạy về đó. Chạm bóng là sút') : finger ? draws ? 'Kéo ngón tay trong vòng tròn, buông ra thì bút dừng' : torch ? 'Kéo ngón tay trong vòng tròn, đèn trên TV rọi theo' : 'Đặt ngón tay vào vòng tròn, kéo về phía muốn lăn' : draws ? 'Nghiêng theo chiều của mình, để máy phẳng thì bút dừng' : torch ? 'Cầm máy hơi ngửa. Chúi ra trước là rọi lên, ngả về mình là rọi xuống' : 'Cầm máy hơi ngửa. Chúi ra trước là lăn lên, ngả về mình là lăn xuống'}</p>}
      </Middle>
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Dùng ngón tay" />}{!pad.ready && !finger && <button type="button" className={GLASS} onClick={() => motion.turnRound()}>Trái phải bị ngược? Đổi chiều</button>}<StartAnyway pad={pad} /></div>}
    </>
  )
}

/** Tâm Đầu Ý Hợp: one card on each side; tilt to it, or press it. Only oneself sees which. */
function MindCards({ pad, motion }: { pad: Pad; motion: Motion }) {
  const mind = pad.tv?.crew?.mind, [, turnTo] = useFinger(motion), { x, y } = readTilt(pad.count), way = wayOf(x, y)
  const key = mind ? `${mind.n}${mind.again}` : ''
  useEffect(() => { motion.slide = motion.slideY = 0 }, [key, motion])
  // A card that was pressed is for this game only: the next one is played with the arm again.
  useEffect(() => { const sensors = !motion.byFinger; return () => { motion.slide = motion.slideY = 0; if (sensors && motion.byFinger && motion.hasSensor) motion.use(false) } }, [motion])
  if (!mind) return <Middle><p className={WORDS} role="status">Nhìn TV, câu hỏi tới kìa!</p></Middle>
  const take = (to: number) => { if (!motion.byFinger) turnTo(true); const at = leanTo(to); motion.slide = at.x; motion.slideY = at.y; pad.tick() }
  const on = !mind.shown && mind.left.includes(way) ? way : -1
  const words = mind.shown ? (mind.same ? 'Trùng ý rồi!' : 'Nhìn TV nào') : on >= 0 ? 'Suỵt, giữ yên!' : mind.again ? 'Chọn lại nào' : mind.ask
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        <div className="grid w-full max-w-[420px] grid-cols-2 gap-3">
          {[0, 3, 1, 2].map((w) => { const thing = mind.things[w], out = !mind.left.includes(w); return (
            <button key={w} type="button" disabled={out || mind.shown} aria-pressed={on === w} onClick={() => take(w)}
              className={`min-h-[92px] rounded-3xl border-4 border-[#1F1A20] px-2 py-2 text-lg font-bold leading-tight ${w === 0 || w === 2 ? 'col-span-2 mx-auto w-[62%]' : ''} ${on === w ? 'bg-[#FFC53D]' : 'bg-white'} ${out ? 'opacity-30' : ''}`}><span aria-hidden className="block text-3xl">{thing.icon}</span>{thing.name}</button>
          ) })}
        </div>
        <p className="font-mono text-3xl font-bold" data-testid="got">{pad.tv?.crew?.got ?? 0}<span className="text-lg font-medium"> tim</span></p>
        <p className="text-base">{motion.byFinger ? 'Chạm vào món cả nhà sẽ chọn, đừng nói ra' : 'Nghiêng máy về món cả nhà sẽ chọn rồi giữ yên, hoặc chạm vào nó'}</p>
      </Middle>
      {motion.byFinger && motion.hasSensor && <button type="button" className={GLASS} onClick={() => turnTo(false)}>Chơi bằng cảm biến</button>}
    </>
  )
}

/** Mê Cung Tối, for those who tell the way: the whole maze, and who walks in it. */
function MazeMap({ pad }: { pad: Pad }) {
  const crew = pad.tv?.crew, maze = crew?.maze
  if (!crew || !maze) return null
  const { plan, driver, x, y } = maze, { w, h, open, pits, exit } = plan, who = pad.tv?.people.find((p) => p.id === driver), mid = (c: number) => [(c % w) + 0.5, Math.floor(c / w) + 0.5] as const, [ex, ey] = mid(exit)
  const walls = open.map((bits, c) => { const i = c % w, j = Math.floor(c / w); return `${bits & 1 ? '' : `M${i + 1} ${j}V${j + 1}`}${bits & 2 ? '' : `M${i} ${j + 1}H${i + 1}`}` }).join('')
  return (
    <Middle>
      <p className={WORDS} role="status">Chỉ đường cho {who?.name ?? 'đồng đội'}!</p>
      <svg data-testid="map" role="img" aria-label="Bản đồ mê cung" viewBox={`-0.1 -0.1 ${w + 0.2} ${h + 0.2}`} className="w-full max-w-[420px] rounded-2xl bg-[#FFF0C2]">
        {pits.map((c) => { const [cx, cy] = mid(c); return <circle key={c} cx={cx} cy={cy} r={0.28} fill="#3A2C45" /> })}
        <rect x={ex - 0.28} y={ey - 0.32} width={0.56} height={0.64} rx={0.16} fill="#4DB868" stroke="#1F1A20" strokeWidth={0.05} />
        <text x={ex} y={ey + 0.08} textAnchor="middle" fontSize={0.24} fontWeight={700} fill="#1F1A20">RA</text>
        <path d={`M0 0H${w}M0 0V${h}${walls}`} fill="none" stroke="#1F1A20" strokeWidth={0.09} strokeLinecap="round" />
        <circle cx={x} cy={y} r={0.22} fill={who ? FACES[who.face].main : '#F2793C'} stroke="#1F1A20" strokeWidth={0.06} style={{ transition: 'cx 120ms linear, cy 120ms linear' }} />
      </svg>
      <p className="font-mono text-3xl font-bold" data-testid="got">{crew.got}<span className="text-lg font-medium"> mê cung</span></p>
      <p className="text-base">{pits.length ? 'Ô RA là cửa, vòng đen là hố. ' : 'Ô RA là cửa. '}TV chỉ thấy quanh ngọn đèn thôi, hãy nói cho bạn mình biết</p>
    </Middle>
  )
}

function Toss({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', busy = pad.ms === null && !(trying && pad.ready)
  const [finger, turnTo] = useFinger(motion)
  const rail = useRef<HTMLDivElement>(null)
  const last = pad.live ? pad.thrower?.last : null
  const words = pad.ms !== null ? 'Hết vịt rồi!' : trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Chạm vào thanh, ném thử 2 cái' : 'Nghiêng để ngắm, vung thử 2 cái') : !pad.live ? 'Chuẩn bị…' : last === 'hit' ? 'Trúng rồi!' : last === 'miss' ? 'Trượt mất!' : 'Ngắm rồi ném!'
  const toss = (at: number) => {
    const box = rail.current?.getBoundingClientRect()
    if (!box || !finger) return
    motion.slide = Math.min(1, Math.max(-1, ((at - box.left) / box.width) * 2.2 - 1.1))
    motion.swing()
    pad.tick()
  }
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how={pad.turns < 1 ? 'lean' : 'strike'} />}
        {trying && <p className="font-mono text-4xl font-bold">{Math.floor(pad.turns)}<span className="text-xl font-medium">/{TRY_SWINGS}</span></p>}
        {pad.live && <p className="font-mono text-5xl font-bold" data-testid="hits">{Math.floor(pad.turns)}<span className="text-2xl font-medium"> vịt</span></p>}
        {busy && <p className="text-base">{finger ? 'Chạm chỗ nào trên thanh là ném tới chỗ đó của hồ. Nhớ đón đầu vịt' : 'Nghiêng trái phải cho vòng mờ trên TV tới trước con vịt, giữ yên một chút rồi vung tay'}</p>}
      </Middle>
      <div ref={rail} aria-hidden={!finger} style={{ touchAction: 'none' }} data-testid="toss" onPointerDown={(e) => toss(e.clientX)}
        className={`relative mb-3 w-full overflow-hidden rounded-[40px] border-4 border-[#1F1A20] bg-[#A9D6F2] ${finger ? 'h-[200px]' : 'h-[88px]'}`}>
        <span aria-hidden className="absolute top-1/2 h-9 w-20 rounded-[50%] border-[9px] border-[#F0575F]" style={{ left: `${50 + readX(pad.count) * 42}%`, transform: 'translate(-50%, -50%)' }} />
      </div>
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Dùng ngón tay" />}{!pad.ready && !finger && <button type="button" className={GLASS} onClick={() => motion.turnRound()}>Ngắm bị ngược? Đổi chiều</button>}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const HUSH = { soft: { colour: '#CDEBFA', words: 'Mạnh thêm chút' }, good: { colour: '#8FD08A', words: 'Đúng rồi, giữ nhịp!' }, hard: { colour: '#FFD84A', words: 'Nhẹ tay lại' }, cry: { colour: '#FF7F70', words: 'Bé khóc! Nhẹ thôi!' } } as const
function Lull({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', busy = pad.ms === null && !(trying && pad.ready)
  const [finger, turnTo] = useFinger(motion)
  const rail = useRef<HTMLDivElement>(null)
  const { lean, pace } = readLull(pad.count)
  const words = pad.ms !== null ? 'Suỵt… bé ngủ rồi!' : trying ? (pad.ready ? 'Chuẩn rồi!' : pace > 0.35 ? HUSH[pad.hush].words : finger ? 'Kéo nôi qua lại' : 'Đung đưa máy qua lại') : !pad.live ? 'Chuẩn bị…' : HUSH[pad.hush].words
  const drag = (at: number) => {
    const box = rail.current?.getBoundingClientRect()
    if (!box || !finger) return
    motion.slide = Math.min(1, Math.max(-1, ((at - box.left) / box.width) * 2.4 - 1.2))
    pad.tick()
  }
  useEffect(() => () => { motion.slide = 0 }, [motion])
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && busy && !finger && <Gesture how="lean" />}
        {(trying || pad.live) && <p className="font-mono text-4xl font-bold" data-testid="sleep">{Math.floor(trying ? (pad.turns / TRY_LULL) * 100 : pad.turns)}<span className="text-xl font-medium">%</span></p>}
        {busy && <p className="text-base">{finger ? 'Đặt ngón tay lên thanh dưới, đưa qua đưa lại đều đều' : 'Cầm máy dọc bằng hai tay, nghiêng qua nghiêng lại đều đều. Nhìn kim trên TV'}</p>}
      </Middle>
      <div ref={rail} aria-hidden={!finger} style={{ touchAction: 'none' }} data-testid="rail"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e.clientX) }} onPointerMove={(e) => { if (e.buttons) drag(e.clientX) }}
        className={`relative mb-3 w-full overflow-hidden rounded-[40px] border-4 border-[#1F1A20] bg-white/60 ${finger ? 'h-[200px]' : 'h-[88px]'}`}>
        <span aria-hidden className="absolute top-1/2 text-6xl" style={{ left: `${50 + lean * 40}%`, transform: 'translate(-50%, -50%)' }}>{pad.ms !== null ? '😴' : '👶'}</span>
      </div>
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Dùng ngón tay" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

function Balance({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', busy = pad.ms === null && !(trying && pad.ready)
  const [finger, turnTo] = useFinger(motion)
  const { tilt } = readWalk(pad.count), close = pad.live && !pad.hangs && Math.abs(tilt) > 0.5
  const words = pad.ms !== null ? 'Qua dây rồi!'
    : trying ? (pad.ready ? 'Chuẩn rồi!' : pad.turns < 1 ? (finger ? 'Giữ nút bên trái' : 'Nghiêng máy sang trái') : finger ? 'Giờ giữ nút bên phải' : 'Giờ nghiêng sang phải')
    : !pad.live ? 'Giữ máy thẳng…' : pad.hangs ? 'Trượt chân!' : close ? (tilt < 0 ? 'Nghiêng phải!' : 'Nghiêng trái!') : 'Giữ thăng bằng!'
  const hold = (x: number) => ({ onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); motion.slide = x; pad.tick() }, onPointerUp: () => { motion.slide = 0; pad.tick() }, onPointerCancel: () => { motion.slide = 0 } })
  useEffect(() => () => { motion.slide = 0 }, [motion])
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && busy && !finger && <Gesture how="lean" />}
        {pad.live && <p className="font-mono text-4xl font-bold">{Math.floor(pad.turns)}<span className="text-xl font-medium">/{pad.tv?.goal} m</span></p>}
        {busy && <p className="text-base">{finger ? 'Đổ bên trái thì giữ nút phải, đổ bên phải thì giữ nút trái' : 'Cầm máy dọc bằng hai tay. Nhìn TV, đổ bên nào thì nghiêng nhẹ về bên kia'}</p>}
      </Middle>
      {finger && busy && (
        <div className="mb-3 grid grid-cols-2 gap-3">
          {([['Trái', -0.75], ['Phải', 0.75]] as const).map(([name, x]) => <button key={name} type="button" style={{ touchAction: 'none' }} {...hold(x)} className={`${RING} ${title.className} h-[34vh] rounded-[40px] border-4 border-[#1F1A20] bg-white text-4xl active:bg-[#FFD84A]`}>{name}</button>)}
        </div>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Dùng ngón tay" />}{!pad.ready && !finger && <button type="button" className={GLASS} onClick={() => motion.turnRound()}>Nghiêng bị ngược? Đổi chiều</button>}<StartAnyway pad={pad} /></div>}
    </>
  )
}

function Pump({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', busy = pad.ms === null && !(trying && pad.ready)
  const [finger, turnTo] = useFinger(motion)
  const tight = pad.live ? pad.balloon?.strain ?? 0 : 0, begun = pad.live && pad.turns > AIR_FROM
  const words = pad.count === 2 ? 'BÙM! Nổ rồi!' : pad.ms !== null ? 'Buộc xong!'
    : trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Bấm bơm thử 6 cái' : 'Lắc máy bơm thử 6 cái')
    : !pad.live ? `Quả ${(pad.tv?.round ?? 0) + 1}, chuẩn bị…` : tight > 0.6 ? 'Sắp nổ!' : tight ? 'Bóng run rồi!' : 'Bơm đi!'
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && busy && !finger && <Gesture how="pump" />}
        {trying && <p className="font-mono text-6xl font-bold">{Math.floor(pad.turns)}<span className="text-2xl font-medium">/{TRY_PUMPS}</span></p>}
        {pad.live && <p className="font-mono text-4xl font-bold">{Math.round(pad.turns)}<span className="text-xl font-medium"> cm</span></p>}
        {busy && <p className="text-base">{finger ? 'Bấm để bơm. Ngừng 2 giây là bóng tự buộc' : 'Lắc lên xuống như bơm xe. Ngừng tay 2 giây là bóng tự buộc'}</p>}
      </Middle>
      {finger && busy && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.taps.tap(performance.now()); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[200px] w-full rounded-[90px] pb-14 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">BƠM!</span></button>
      )}
      {begun && busy && <button type="button" className={LIGHT} onClick={() => pad.tie()}>Buộc bóng lại</button>}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

function Shake({ pad, motion }: { pad: Pad; motion: Motion }) {
  const { tv, bombed } = pad, trying = tv?.phase === 'try', busy = trying ? !pad.ready : true
  const [finger, turnTo] = useFinger(motion)
  const owner = tv?.bomb ? tv.people.find((p) => p.id === tv.bomb?.who) : undefined, coming = pad.live && !!owner && owner.id === pad.me?.id && !bombed
  const words = trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Bấm thử 6 cái' : 'Lắc máy thử 6 cái')
    : !pad.live ? 'Chuẩn bị…' : bombed ? 'LẮC MẠNH!' : coming ? 'Bom đang tới!' : owner ? `Bom ở chỗ ${owner.name}` : 'Chờ quả tiếp…'
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && busy && !finger && <Gesture how="pump" />}
        {trying && <p className="font-mono text-6xl font-bold">{Math.floor(pad.turns)}<span className="text-2xl font-medium">/{TRY_PUMPS}</span></p>}
        {bombed && <div className="h-8 w-56 overflow-hidden rounded-full border-4 border-[#1F1A20] bg-white"><div className="h-full bg-[#7FDD8A]" style={{ width: `${Math.round(pad.loose * 100)}%` }} /></div>}
        {busy && <p className="text-base">{finger ? 'Có bom thì bấm thật nhanh cho nó văng đi' : 'Có bom thì lắc lên xuống thật nhanh cho nó văng đi'}</p>}
      </Middle>
      {finger && busy && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.taps.tap(performance.now()); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[260px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">LẮC!</span></button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const STRUCK: Record<Blown, string> = { none: 'Chờ bánh tới…', miss: 'Hụt!', fair: 'Được!', great: 'Chuẩn!', roll: 'Lắc! Lắc!' }
function Drum({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', busy = !(trying && pad.ready) && pad.ms === null
  const [finger, turnTo] = useFinger(motion)
  const words = trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Chạm thử 2 cái' : 'Vung tay gõ thử 2 cái') : pad.ms !== null ? 'Hết bài rồi!' : !pad.live ? 'Nhìn lên TV…' : STRUCK[pad.blown]
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && busy && !finger && <Gesture how="strike" />}
        {trying && <p className="font-mono text-6xl font-bold">{Math.floor(pad.turns)}<span className="text-2xl font-medium">/{TRY_SWINGS}</span></p>}
        {pad.live && pad.streak > 1 && <p className="text-2xl font-bold">Liền {pad.streak} cái</p>}
        {busy && <p className="text-base">{finger ? 'Bánh chạm vòng tròn thì chạm một cái. Ổ bánh mì dài thì chạm liên tục' : 'Bánh chạm vòng tròn thì vung một cái. Ổ bánh mì dài thì lắc liên tục'}</p>}
      </Middle>
      {finger && busy && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.taps.tap(performance.now()); motion.swing(); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[260px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">TÙNG!</span></button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const PULLED: Record<Pull, string> = { none: 'Chờ chữ "dô"…', miss: 'Lệch nhịp!', soft: 'Được!', clean: 'Chuẩn!' }
function Tug({ pad, motion }: { pad: Pad; motion: Motion }) {
  const trying = pad.tv?.phase === 'try', over = !trying && !pad.live && pad.tv?.phase === 'play'
  const [finger, turnTo] = useFinger(motion)
  const mine = pad.tv?.people.filter((p) => p.playing && p.side === pad.me?.side && p.id !== pad.me?.id).map((p) => p.name) ?? []
  const words = trying ? (pad.ready ? 'Chuẩn rồi!' : finger ? 'Chạm thử 2 cái' : 'Giật tay thử 2 cái') : over ? 'Chờ chút…' : !pad.live ? 'Nắm chắc dây…' : PULLED[pad.pull]
  return (
    <>
      <Middle>
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how="tug" />}
        {trying ? <p className="font-mono text-6xl font-bold">{Math.floor(pad.turns)}<span className="text-2xl font-medium">/{TRY_SWINGS}</span></p>
          : <p className="text-xl">{pad.me?.side ? 'Bạn kéo về bên phải' : 'Bạn kéo về bên trái'}{mine.length ? `, cùng ${mine.join(' và ')}` : ''}</p>}
        {!(trying && pad.ready) && <p className="text-base">{finger ? 'Nghe "hò… dô!" trên TV. Chạm đúng chữ "dô!"' : `Máy ${vibrates() ? 'rung' : 'kêu'} theo nhịp. Giật mạnh một cái đúng chữ "dô!", đừng lắc liên tục`}</p>}
      </Middle>
      {finger && !(trying && pad.ready) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.swing(); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[260px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">DÔ!</span></button>
      )}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}<StartAnyway pad={pad} /></div>}
    </>
  )
}

const ACTS = { dap: 'ĐẬP!', trai: 'NÉ TRÁI!', phai: 'NÉ PHẢI!' } as const
const CREW_IDLE: Partial<Record<GameId, string>> = { 'tang-bong': 'Nhìn bóng trên TV', 'xep-banh': 'Chờ tới lượt', 'danh-quai': 'Thủ thế…', 'thuyen-rong': 'Chèo đều tay!', 'keo-cua': 'Bên kia kéo…', 'phi-thuyen': 'Giữ yên tay…', 'bong-chuyen': 'Nhìn bóng trên TV', 'ban-nhac': 'Nghe nhịp nào…' }
const CREW_HINT: Partial<Record<GameId, readonly [string, string]>> = {
  'tang-bong': ['Bóng rơi tới đầu bạn thì vung tay. Vung sớm quá là hụt', 'Bóng rơi tới đầu bạn thì chạm nút. Chạm sớm quá là hụt'],
  'xep-banh': ['Bánh tới ngay giữa tháp thì vung tay thả', 'Bánh tới ngay giữa tháp thì chạm nút'],
  'ban-nhac': ['Nốt của bạn rơi tới vòng tròn trên TV thì vung tay một cái', 'Nốt của bạn rơi tới vòng tròn trên TV thì chạm một cái'],
  'bong-chuyen': ['Bóng tới đầu bạn, vòng tròn khép lại thì vung tay', 'Bóng tới đầu bạn, vòng tròn khép lại thì chạm'],
  'phi-thuyen': ['Việc của bạn hiện trên máy người khác, hoặc trên TV. Nghe ai gọi tên thì làm theo', 'Việc của bạn hiện trên máy người khác, hoặc trên TV. Nghe ai gọi tên thì bấm nút đó'],
  'keo-cua': ['Tới lượt bên mình thì giật tay một cái, rồi chờ bên kia kéo lại', 'Tới lượt bên mình thì chạm một cái, rồi chờ bên kia kéo lại'],
  'danh-quai': ['Vòng tròn khép lại thì vung tay cùng lúc với cả nhà. Mũi tên chỉ bên nào thì nghiêng bên đó', 'Vòng tròn khép lại thì chạm ĐẬP. Mũi tên chỉ bên nào thì giữ nút bên đó'],
  'thuyen-rong': ['Mỗi cái vung là một nhịp chèo. Cùng đội vung cùng lúc thì thuyền mới lướt', 'Mỗi lần chạm là một nhịp chèo. Cùng đội chạm cùng lúc thì thuyền mới lướt'],
}
/** Tâng Bóng, Xếp Bánh, Đánh Quái and Đua Thuyền Rồng: the TV decides, the phone is the arm. */
function Crew({ pad, motion }: { pad: Pad; motion: Motion }) {
  const { tv, me, boat, myMove } = pad
  const [finger, turnTo] = useFinger(motion)
  if (!tv) return null
  const trying = tv.phase === 'try', { game, crew } = tv, ship = game === 'phi-thuyen', beast = ship || game === 'danh-quai', order = pad.shout, net = game === 'bong-chuyen', race = net || game === 'thuyen-rong'
  const mates = race ? tv.people.filter((p) => p.playing && p.side === me?.side && p.id !== me?.id).map((p) => p.name) : []
  const step = Math.min(2, Math.floor(pad.turns)), wanted = (['trai', 'phai', 'dap'] as const)[step]
  const words = trying ? (pad.ready ? 'Chuẩn rồi!' : beast ? (finger ? ['Giữ nút ◀', 'Giữ nút ▶', ship ? 'Chạm GẠT' : 'Chạm ĐẬP'] : ['Nghiêng trái', 'Nghiêng phải', 'Giờ vung tay!'])[step] : finger ? 'Chạm thử 2 cái' : 'Vung tay thử 2 cái')
    : !pad.live ? 'Chuẩn bị…' : myMove ? (crew?.act ? ACTS[crew.act] : ship ? (order ? 'Hô to lên!' : 'Nghe ngóng nào!') : game === 'keo-cua' ? 'KÉO!' : game === 'xep-banh' ? 'Tới lượt bạn!' : game === 'ban-nhac' ? 'Nốt của bạn!' : 'Bóng tới kìa!') : order ? 'Hô to lên!' : race && boat && boat.row > 1 ? `Đều tay x${boat.row}!` : CREW_IDLE[game]
  const lean = (x: number) => ({ onPointerDown: () => { motion.slide = x; pad.tick() }, onPointerUp: () => { motion.slide = 0; pad.tick() }, onPointerCancel: () => { motion.slide = 0 }, onPointerLeave: () => { motion.slide = 0 } })
  const key = `${title.className} ${RING} min-h-[200px] rounded-[40px] border-4 border-[#1F1A20] bg-white text-4xl active:bg-[#FFD84A]`
  return (
    <>
      <Middle>
        <p className={WORDS} role="status" data-testid="crew">{words}</p>
        {order && (
          <div data-testid="order" className="mx-auto w-full max-w-[340px] rounded-[32px] border-4 border-[#1F1A20] bg-white px-4 py-4 text-[#1F1A20]">
            <p className="text-2xl font-bold">Bảo {order.name}:</p>
            <p className={`${title.className} mt-1 text-4xl leading-tight`}>{KNOBS[order.act]}!</p>
          </div>
        )}
        {trying && !pad.ready && !finger && <Gesture how={beast && wanted !== 'dap' ? 'lean' : game === 'keo-cua' ? 'tug' : 'strike'} />}
        {trying && <p className="font-mono text-4xl font-bold">{Math.floor(pad.turns)}<span className="text-xl font-medium">/{beast ? TRY_BEAST : TRY_SWINGS}</span></p>}
        {race && <p className="text-xl font-bold">{(net ? TEAM_NAMES : SIDE_NAMES)[me?.side ?? 0]}{mates.length ? `, cùng ${mates.join(' và ')}` : ''}</p>}
        {pad.live && <p className="font-mono text-5xl font-bold" data-testid="got">{race ? boat?.m ?? 0 : crew?.got ?? 0}<span className="text-2xl font-medium">{net ? ' điểm' : race ? ' mét' : ship ? ' việc xong' : beast ? '% đòn' : game === 'keo-cua' ? ' khúc gỗ' : game === 'xep-banh' ? ' tầng' : game === 'ban-nhac' ? ' nốt' : ' cái'}</span></p>}
        {!(trying && pad.ready) && (ship ? !order : !myMove) && <p className="text-base">{CREW_HINT[game]?.[finger ? 1 : 0]}</p>}
      </Middle>
      {finger && !(trying && pad.ready) && (beast ? (
        <div className="mb-3 grid grid-cols-3 gap-2" style={{ touchAction: 'none' }}>
          <button type="button" aria-label="Né trái" className={key} {...lean(-1)}>◀</button>
          <button type="button" className={key} onPointerDown={() => { motion.slide = 0; motion.swing(); pad.tick() }}>{ship ? 'GẠT' : 'ĐẬP'}</button>
          <button type="button" aria-label="Né phải" className={key} {...lean(1)}>▶</button>
        </div>
      ) : (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.swing(); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[260px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={me?.face ?? 0} /><span className="relative">{game === 'keo-cua' ? 'KÉO!' : game === 'tang-bong' ? 'TÂNG!' : game === 'ban-nhac' ? 'TƯNG!' : net ? 'ĐÁNH!' : race ? 'CHÈO!' : 'THẢ!'}</span></button>
      ))}
      {trying && <div className="space-y-3">{!pad.ready && <Swap finger={finger} motion={motion} turnTo={turnTo} words="Không nhận? Chạm màn hình" />}{!pad.ready && !finger && beast && <button type="button" className={GLASS} onClick={() => motion.turnRound()}>Nghiêng bị ngược? Đổi bên</button>}<StartAnyway pad={pad} /></div>}
    </>
  )
}

/** Diễn Đi Đoán Nào: the secret word for one, four words to choose from for everybody else. */
function Mime({ pad }: { pad: Pad }) {
  const { mime, tv } = pad, trying = tv?.phase === 'try', word = mime?.options[mime.answer], actor = tv?.people.find((p) => p.id === mime?.actor)
  const words = trying ? (pad.ready ? 'Chuẩn rồi!' : 'Sẵn sàng chưa?') : !mime ? 'Chuẩn bị…' : mime.shown ? `Là ${word?.name}!` : mime.mine ? 'Bạn diễn!' : mime.chosen !== null ? 'Đã chọn, chờ mọi người' : !actor ? 'Đọc trên TV rồi đoán' : mime.open ? `${actor.name} diễn gì vậy?` : `Nhìn ${actor.name} diễn`
  return (
    <>
      <Middle>
        <p className={WORDS} role="status" data-testid="mime">{words}</p>
        {trying && <p className="text-base">Tới lượt thì máy bạn hiện một từ. Diễn bằng động tác, không nói. Người khác diễn thì bạn chọn từ đúng</p>}
        {mime?.mine && !mime.shown && word && (
          <div data-testid="word" className="mx-auto w-full max-w-[340px] rounded-[32px] border-4 border-[#1F1A20] bg-white px-4 py-4 text-[#1F1A20]">
            <p aria-hidden className="text-6xl">{word.icon}</p>
            <p className={`${title.className} mt-1 text-4xl leading-tight`}>{word.name}</p>
            <p className="mt-2 text-base">Gợi ý: {mime.act}</p>
          </div>
        )}
        {mime && !mime.mine && (mime.open || mime.shown) && (
          <div className="grid w-full grid-cols-2 gap-2">
            {mime.options.map((o, i) => (
              <button key={o.name} type="button" disabled={mime.chosen !== null || mime.shown} aria-pressed={mime.chosen === i} onPointerDown={(e) => { if (e.button === 0) pad.pick(i) }} onKeyDown={(e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pad.pick(i) } }}
                className={`${RING} min-h-[112px] rounded-[28px_22px_30px_20px] border-4 border-[#1F1A20] px-2 py-2 text-lg font-bold leading-tight text-[#1F1A20] ${mime.shown && i === mime.answer ? 'bg-[#7FDD8A]' : mime.chosen === i ? 'bg-[#FFD84A]' : 'bg-white'} ${(mime.shown && i !== mime.answer) || (mime.chosen !== null && mime.chosen !== i && !mime.shown) ? 'opacity-50' : ''}`}><span aria-hidden className="block text-4xl">{o.icon}</span>{o.name}</button>
            ))}
          </div>
        )}
        {mime && <p className="font-mono text-3xl font-bold" data-testid="got">{tv?.crew?.got ?? 0}<span className="text-xl font-medium"> từ đúng</span></p>}
      </Middle>
      {mime && !mime.shown && (mime.mine || !mime.actor) && <button type="button" className={GLASS} onClick={() => pad.pick(SKIP)}>Khó quá, đổi từ khác</button>}
      {trying && <div className="space-y-3">{!pad.ready && <button type="button" onClick={() => pad.pick(0)} className={`${CARD} ${RING} ${title.className} min-h-[84px] w-full bg-[#FFD84A] text-3xl active:bg-[#FFC21A]`}>Mình sẵn sàng</button>}<StartAnyway pad={pad} /></div>}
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
        <p className={WORDS} role="status">{words}</p>
        {trying && !pad.ready && !finger && <Gesture how="swing" />}
        {trying && <p className="font-mono text-6xl font-bold">{Math.floor(pad.turns)}<span className="text-2xl font-medium">/{TRY_SWINGS}</span></p>}
        {!pad.blow && !(trying && pad.ready) && <p className="text-base">{finger ? 'Niêu hiện ra thì chạm, tổ ong thì đừng' : 'Cầm thật chắc, vung như đập niêu. Tổ ong thì giữ tay yên'}</p>}
      </Middle>
      {finger && !pad.blow && !(trying && pad.ready) && (
        <button type="button" style={{ touchAction: 'none' }} onPointerDown={() => { motion.swing(); pad.tick() }}
          className={`${title.className} ${RING} relative mb-3 min-h-[260px] w-full rounded-[90px] pb-16 text-5xl transition-transform active:scale-95`}><Bun who={pad.me?.face ?? 0} /><span className="relative">ĐẬP!</span></button>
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
        <p className={`${title.className} text-3xl`} role="status">{words}</p>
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
        <circle cx="50" cy="50" r={r} fill={ok ? '#A6DB98' : '#FFFFFF'} stroke="#1F1A20" strokeWidth="11" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#FFFDF6" strokeWidth="6" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#FF8F7C" strokeWidth="6" strokeDasharray={round} strokeDashoffset={round * (1 - Math.min(1, done))} transform="rotate(-90 50 50)" />
        {ok ? <path d="M32 51l13 13 24-27" fill="none" stroke="#1F1A20" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          : <path d="M69 41a21 21 0 1 0 2 15M70 27v15H55" fill="none" stroke="#1F1A20" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />}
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
      <button type="button" disabled={off} {...press(() => pad.plus())} className={`${title.className} ${RING} relative min-h-[160px] flex-[3] rounded-[110px] pb-20 text-8xl transition-transform active:scale-95 disabled:opacity-40`}><Bun who={pad.me?.face ?? 0} glad={done} /><span className="relative">+1</span></button>
      <div className="flex min-h-[96px] flex-1 gap-3">
        <button type="button" disabled={off || !pad.count} {...press(() => pad.again())} className={`${CARD} ${RING} w-28 bg-white text-sm font-bold disabled:opacity-40`}>Đếm lại</button>
        <button type="button" disabled={off || pad.count < (trying ? TRY_TAPS : 1)} {...press(() => pad.done())} className={`${CARD} ${RING} ${title.className} flex-1 bg-[#FFD84A] text-3xl active:bg-[#FFC21A] disabled:opacity-40`}>Xong</button>
      </div>
      <StartAnyway pad={pad} />
    </div>
  )
}
