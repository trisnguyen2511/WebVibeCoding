'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Clay } from '@/components/games/ar/clay'
import { ToolShell } from '@/components/tool-shell'
import { FIELD, Panel, PRIMARY, SECONDARY, Switch } from '@/components/tool-ui'
import { GolfMap } from '@/components/games/ar/golf-map'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import { useNewDay } from '@/components/games/ar/use-new-day'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { dayCourse } from '@/lib/games/ar/golf-day'
import { COURSES, type Course } from '@/lib/games/ar/golf-holes'
import { fromCode, holeName, loadOwn, MOST_OWN, newId, OWN, ownCourse as courseOf, parOf, saveOwn, toCode, toHole, type Own } from '@/lib/games/ar/golf-own'
import { forgetBest, loadBest, loadTaste, MOST_PLAYERS, openHole, Round, saveTaste, starsOf, type Best, type Size, type Taste } from '@/lib/games/ar/golf-round'
import { solveSoftly } from '@/lib/games/ar/golf-solve'
import { Alone, enterClub, HostClub, type Club } from '@/lib/games/ar/golf-room'
import type { Seat } from '@/lib/games/ar/seat'
import { PERSON_COLORS, tidyName } from '@/lib/games/ar/site'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/golf-stage').then((m) => m.GolfStage), { ssr: false })

const Editor = dynamic(() => import('@/components/games/ar/golf-editor').then((m) => m.GolfEditor), { ssr: false })

const SIZE: Record<Size, [string, string]> = {
  ban: ['Trên bàn', 'Sân dài khoảng nửa mét, tờ giấy nằm giữa bàn'],
  san: ['Trên sàn', 'Sân dài khoảng mét rưỡi, đứng nhìn xuống mà đánh'],
  phong: ['Cả phòng', 'Sân dài 3 tới 4 mét, phải đi quanh. Dọn chỗ trống trước nhé'],
}
const STEPS = [
  'Đặt tờ giấy nằm phẳng. Bấm Ra sân rồi hướng máy vào tờ giấy, đưa qua lại cho đầy thanh quét',
  'Đặt ngón tay bất kỳ đâu, kéo ra sau rồi thả. Kéo càng dài đánh càng mạnh, các chấm cho biết bóng sẽ lăn đi đâu',
  'Đứng phía sau bóng mà ngắm thì dễ nhất: kéo thẳng xuống là bóng đi thẳng lên',
  'Lỡ tay thì kéo ngón về chỗ cũ rồi thả, không tính gậy',
  'Xong một lỗ với ít gậy hơn số chuẩn được 3 sao. Rơi xuống nước thì thêm một gậy',
]

const alone = (): Club => new Alone()
const together = (seat: Seat, name: string): Club => enterClub(seat, name, loadTaste().size)

export default function GonPage() {
  const lobby = useLobby('gon', alone, together)
  const { play: club, seat, invited } = lobby
  const [playing, setPlaying] = useState(false)
  const [taste, setTaste] = useState<Taste | null>(null)
  const [best, setBest] = useState<Best>({})
  const [mineId, setMineId] = useState(COURSES[0].id)
  const [own, setOwn] = useState<Own[]>([])
  /** What is on the drawing board: an old one, or `new`. */
  const [drawing, setDrawing] = useState<Own | 'new' | null>(null)
  const [gift, setGift] = useState<Pick<Own, 'name' | 'cells'> | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const { copied, copy } = useCopyToClipboard()
  const ownCourse = useMemo<Course>(() => courseOf(own), [own])
  /** Only on the phone: the server lives in another time zone. */
  const [daily, setDaily] = useState<Course | null>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const [way, setWay] = useState<'mot' | 'nhieu'>('mot')
  const [round, setRound] = useState<Round | null>(null)
  useEffect(() => {
    setTaste(loadTaste())
    setBest(loadBest())
    setOwn(loadOwn())
    const asked = new URLSearchParams(window.location.search)
    setGift(fromCode(asked.get('san')))
    const c = dayCourse()
    setDaily(c)
    if (c && asked.has('ngay')) setMineId(c.id)
  }, [])
  useNewDay(!playing, () => {
    const c = dayCourse()
    if (c && mineId === daily?.id) setMineId(c.id)
    setDaily(c)
  })
  const change = (t: Partial<Taste>) => {
    if (!taste) return
    const next = { ...taste, ...t }
    setTaste(next)
    saveTaste(next)
    if (t.size && club instanceof HostClub) club.setting({ size: t.size })
  }
  const guest = !!seat && !seat.host
  const course = seat && club ? club.course : mineId === OWN ? ownCourse : mineId === daily?.id ? daily : COURSES.find((c) => c.id === mineId) ?? COURSES[0]
  const size = seat && club ? club.size : taste?.size ?? 'ban'
  const pick = (c: Course) => {
    setMineId(c.id)
    setChosen(null)
    if (club instanceof HostClub) club.setting({ course: c })
  }
  // Drawn on while the room is open: the friends get the new one.
  useEffect(() => { if (club instanceof HostClub && club.course.id === OWN) club.setting({ course: ownCourse.holes.length ? ownCourse : COURSES[0] }) }, [club, ownCourse])
  const exit = useCallback(() => {
    setPlaying(false)
    setRound(null)
    setChosen(null)
    setBest(loadBest())
  }, [])
  // The host has chosen another course, or this phone is going out for the first time.
  const shared = playing && seat ? club?.round ?? null : null
  const out = !!shared
  useEffect(() => { if (playing && seat && club && !out) club.play() }, [playing, seat, club, out])
  const { holes } = course
  const fresh = holes.findIndex((h) => !best[h.id])
  const at = chosen ?? Math.max(0, fresh)
  const hole = holes[at]
  const keep = (list: Own[], chosenId?: string) => {
    const kept = list.slice(0, MOST_OWN)
    setOwn(kept)
    setSaid(saveOwn(kept) ? null : 'Máy không cho lưu, tắt trang là mất lỗ vừa vẽ')
    setMineId(OWN)
    const i = kept.findIndex((o) => o.id === chosenId)
    setChosen(i < 0 ? null : i)
  }
  const drawn = (o: Own) => {
    setDrawing(null)
    // Drawn anew: the old record was for something else.
    forgetBest(o.id)
    setBest(loadBest())
    keep(own.some((x) => x.id === o.id) ? own.map((x) => (x.id === o.id ? o : x)) : [...own, o], o.id)
  }
  const shelved = course === ownCourse ? own[at] : undefined
  const share = async () => {
    if (!shelved) return
    const url = `${window.location.origin}/tools/games/ar/gon?san=${toCode(shelved)}`
    if (navigator.share) await navigator.share({ title: 'Gôn Quanh Phòng', text: `Thử đánh lỗ "${shelved.name}" mình tự vẽ, chuẩn ${shelved.par} gậy`, url }).catch(() => undefined)
    else copy(url)
  }
  const scores = daily?.holes.map((h) => best[h.id] ?? 0) ?? []
  const boast = async () => {
    if (!daily) return
    const [sum, par] = [scores.reduce((n, s) => n + s, 0), daily.holes.reduce((n, h) => n + h.par, 0)]
    const text = `Gôn hôm nay: ${scores.join(' + ')} = ${sum} gậy (chuẩn ${par}). Bạn đánh được mấy gậy?`
    const url = `${window.location.origin}/tools/games/ar/gon?ngay`
    if (navigator.share) await navigator.share({ title: 'Gôn Quanh Phòng', text, url }).catch(() => undefined)
    else copy(`${text} ${url}`)
  }
  const noGift = () => {
    setGift(null)
    window.history.replaceState(null, '', window.location.pathname)
  }
  const take = async () => {
    if (!gift) return
    const id = newId()
    const same = own.find((o) => o.cells === gift.cells)
    noGift()
    if (same) return keep(own, same.id)
    const o: Own = { ...gift, name: holeName(gift.name), id, par: 3 }
    const way = await solveSoftly(toHole(o), 5, () => false)
    keep([...own, { ...o, par: way ? parOf(way.length) : 5 }], id)
  }
  const stopDrawing = useCallback(() => setDrawing(null), [])
  const begin = (from: number) => {
    const names = way === 'mot' ? ['Bạn'] : (taste?.names ?? []).map((n, i) => tidyName(n) || `Người ${i + 1}`)
    setRound(new Round(holes, names, way === 'mot' ? from : 0))
  }
  const start = async () => {
    wake()
    await prepare()
    if (seat) setPlaying(true)
    else begin(at)
  }
  const inside = club?.line === 'live' || club?.line === 'lost'
  const friends = !seat && (
    <TogetherPanel lobby={lobby} title="Mỗi người một máy" text="Tới sáu người, cùng quét một tờ giấy rồi đánh cùng lúc, thấy bóng của nhau lăn trên sân." create="Tạo phòng gôn" alone="Không, tôi muốn chơi một mình" />
  )
  return (
    <Clay>
      <ToolShell name="Gôn Quanh Phòng" icon="⛳" description="Sân gôn mini hiện ngay trên bàn hoặc giữa sàn nhà. Kéo ngón tay để đánh, một mình hoặc cùng bạn bè">
        {!taste ? <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" /> : (
          <div className="space-y-4">
            <PhonePanel />
            {invited && friends}
            {gift && (
              <Panel title="Bạn được thách một lỗ gôn">
                <div className="flex items-center gap-4">
                  <GolfMap hole={toHole({ ...gift, id: 'x', par: 3 })} className="h-36 w-28 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="font-semibold">{gift.name}</p>
                    <button type="button" disabled={own.length >= MOST_OWN} className={`${PRIMARY} w-full`} onClick={() => void take()}>{own.length >= MOST_OWN ? `Đã đủ ${MOST_OWN} lỗ` : 'Nhận lỗ này'}</button>
                    <button type="button" className={`${SECONDARY} w-full`} onClick={noGift}>Để sau</button>
                  </div>
                </div>
              </Panel>
            )}
            <RoomPanel lobby={lobby} title="Phòng gôn" game="gon" gameName="Gôn Quanh Phòng" call={(code) => `Vào phòng ${code} đánh gôn với mình`} over="Chủ phòng đã đóng phòng." full="Phòng đã đủ sáu người." hostNote="Giữ máy này mở trong lúc chơi: điểm của cả phòng nằm trên máy của bạn." battle />
            <PaperPanel title="1. Tờ giấy định vị" text="Cùng tờ giấy với các game AR khác. In khổ A4, tỉ lệ 100%." />
            {guest && <Panel title="2. Sân đấu"><p className="text-sm text-fg">Chủ phòng chọn <b>{course.name}</b>, {SIZE[size][0].toLowerCase()}. {SIZE[size][1]}</p></Panel>}
            {!invited && !guest && <Panel title="2. Chọn sân">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Chọn sân">
                  {[...(daily ? [daily] : []), ...COURSES, ...(seat && !own.length ? [] : [ownCourse])].map((c) => (
                    <button key={c.id} type="button" aria-pressed={c === course} onClick={() => pick(c)} className={`rounded-xl border px-1 py-3 text-center transition-colors ${c === daily && seat && !own.length ? 'col-span-2' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${c === course ? 'border-accent bg-accent/15' : 'border-border bg-background hover:border-accent/40'}`}>
                      <span aria-hidden className="block text-2xl">{c.icon}</span>
                      <span className="mt-1 block text-sm font-semibold">{c.name}</span>
                      <span className="block font-mono text-xs text-fg/75">{c === ownCourse ? `${own.length}/${MOST_OWN} lỗ` : `${c.holes.reduce((n, h) => n + starsOf(h, best), 0)}/${c.holes.length * 3} ★`}</span>
                    </button>
                  ))}
                </div>
                {!seat && <Switch label="Mấy người" value={way} options={[['mot', 'Một mình'], ['nhieu', 'Chuyền máy']] as const} onChange={setWay} />}
                {!hole ? <p className="text-sm text-fg/80">Vẽ lỗ của riêng bạn: đặt tường, hồ nước, cối xay, đường hầm. Máy sẽ đánh thử để tính số gậy chuẩn, rồi bạn gửi link thách bạn bè.</p> : seat ? <div className="grid grid-cols-6 gap-2">{holes.map((h) => <GolfMap key={h.id} hole={h} className="h-16 w-full" />)}</div> : way === 'mot' ? (
                  <>
                    <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Chọn lỗ">
                      {holes.map((h, i) => {
                        const open = openHole(holes, i, best)
                        const got = starsOf(h, best)
                        return (
                          <button key={h.id} type="button" disabled={!open} aria-pressed={i === at} aria-label={`Lỗ ${i + 1}: ${h.name}, ${open ? `${got} trên 3 sao` : 'chưa mở'}`} onClick={() => setChosen(i)} className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${i === at ? 'border-accent bg-accent/15' : 'border-border bg-background'} ${open ? '' : 'opacity-45'}`}>
                            <span aria-hidden className="font-mono text-lg font-bold">{open ? i + 1 : '🔒'}</span>
                            <span aria-hidden className="h-4 text-[11px] leading-4">{'★'.repeat(got)}</span>
                          </button>
                        )
                      })}
                    </div>
                    <div className="flex items-center gap-4">
                      <GolfMap hole={hole} className="h-36 w-28 shrink-0" />
                      <div className="min-w-0">
                      <p className="font-semibold">Lỗ {at + 1}: {hole.name}</p>
                      <p className="mt-1 text-sm text-fg/80">{hole.text}. Chuẩn {hole.par} gậy{best[hole.id] ? `, tốt nhất của bạn ${best[hole.id]}` : ''}</p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-6 gap-2">{holes.map((h) => <GolfMap key={h.id} hole={h} className="h-16 w-full" />)}</div>
                    <p className="text-sm text-fg/80">Mỗi người đánh xong một lỗ rồi đưa máy cho người kế. {holes.length} lỗ, ai ít gậy nhất thì thắng.</p>
                    {taste.names.map((n, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span aria-hidden className="h-4 w-4 shrink-0 rounded-full" style={{ background: PERSON_COLORS[i] }} />
                        <input className={FIELD} value={n} maxLength={16} aria-label={`Tên người ${i + 1}`} placeholder={`Người ${i + 1}`} autoComplete="off" onChange={(e) => change({ names: taste.names.map((o, j) => (j === i ? e.target.value : o)) })} />
                        {taste.names.length > 2 && <button type="button" aria-label={`Bớt người ${i + 1}`} className={`${SECONDARY} shrink-0`} onClick={() => change({ names: taste.names.filter((_, j) => j !== i) })}>Bớt</button>}
                      </div>
                    ))}
                    {taste.names.length < MOST_PLAYERS && <button type="button" className={`${SECONDARY} w-full`} onClick={() => change({ names: [...taste.names, ''] })}>Thêm người</button>}
                  </div>
                )}
                {course === daily && way === 'mot' && !seat && (scores.every(Boolean)
                  ? <button type="button" className={`${SECONDARY} min-h-[48px] w-full`} onClick={() => void boast()}>{copied ? 'Đã chép ✓' : 'Khoe kết quả hôm nay'}</button>
                  : <p className="text-sm text-fg/80">Ba lỗ mới mỗi ngày, ai cũng được sân giống nhau. Đánh xong cả ba thì khoe số gậy với bạn bè.</p>)}
                {course === ownCourse && (
                  <div className="space-y-2">
                    {said && <p className="text-sm font-medium" role="alert">{said}</p>}
                    <button type="button" disabled={own.length >= MOST_OWN} className={`${hole ? SECONDARY : PRIMARY} min-h-[48px] w-full`} onClick={() => setDrawing('new')}>{own.length >= MOST_OWN ? `Đã đủ ${MOST_OWN} lỗ, xoá bớt để vẽ thêm` : hole ? 'Vẽ lỗ mới' : 'Vẽ lỗ đầu tiên'}</button>
                    {shelved && way === 'mot' && (
                      <div className="grid grid-cols-3 gap-2">
                        <button type="button" className={SECONDARY} onClick={() => setDrawing(shelved)}>Sửa</button>
                        <button type="button" className={SECONDARY} onClick={() => void share()}>{copied ? 'Đã chép link' : 'Gửi bạn bè'}</button>
                        <button type="button" className={SECONDARY} onClick={() => { if (window.confirm(`Xoá lỗ "${shelved.name}"?`)) { forgetBest(shelved.id); keep(own.filter((o) => o !== shelved)) } }}>Xoá</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Panel>}
            {!invited && <Panel title="3. Ra sân">
              <div className="space-y-4">
                {!guest && <div>
                  <Switch label="Cỡ sân" value={size} options={(Object.keys(SIZE) as Size[]).map((s) => [s, SIZE[s][0]] as const)} onChange={(size) => change({ size })} />
                  <p className="mt-2 text-sm text-fg/80">{SIZE[size][1]}</p>
                </div>}
                <button type="button" disabled={seat ? !inside : !hole} onClick={() => void start()} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{seat ? 'Ra sân' : way === 'mot' ? `Ra sân, lỗ ${at + 1}` : `Ra sân, ${taste.names.length} người`}</button>
              </div>
            </Panel>}
            {!invited && friends}
            <StepsPanel steps={STEPS} />
            <Credits sent="Khi mỗi người một máy, các máy chỉ gửi nhau tên, vị trí bóng và số gậy." />
          </div>
        )}
        {round && taste && !seat && <Stage key={round.holes[0].id} round={round} size={taste.size} onExit={exit} onAgain={() => begin(0)} />}
        {drawing && <Editor from={drawing === 'new' ? null : drawing} onClose={stopDrawing} onSave={drawn} />}
        {shared && club && <Stage round={shared} size={club.size} club={club} onExit={exit} onAgain={() => shared.next()} />}
      </ToolShell>
    </Clay>
  )
}
