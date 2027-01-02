'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { Clay } from '@/components/games/ar/clay'
import { ToolShell } from '@/components/tool-shell'
import { Panel, PRIMARY } from '@/components/tool-ui'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import { useNewDay } from '@/components/games/ar/use-new-day'
import { GHOSTS, KINDS } from '@/lib/games/ar/ghost'
import { dayId, loadBook, loadRecord, loadStars, nextNight, nightOf, NIGHTS, openNight, starsOfDay, type Book, type Stars } from '@/lib/games/ar/ghost-nights'
import { alone, ENDLESS, enterHaunt, nameOf, type Haunt } from '@/lib/games/ar/ghost-room'
import type { Seat } from '@/lib/games/ar/seat'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/ghost-stage').then((m) => m.GhostStage), { ssr: false })

const STEPS = [
  'Đặt tờ giấy lên sàn hoặc bàn, bấm Vào đêm rồi quét nó một lần. Sau đó cứ nhìn quanh, không cần thấy tờ giấy nữa',
  'Đưa ma vào giữa vòng tròn rồi giữ ngón tay bất kỳ đâu để hút. Nó giằng qua giằng lại, lia máy theo nó',
  'Mũi tên ở mép màn hình chỉ chỗ ma đang nấp. Đeo tai nghe thì nghe được tiếng cười ở bên nào',
  'Ma đỏ lên là sắp ném nhầy. Bước sang bên để né, hoặc hút luôn cục nhầy. Trúng thì mất một tim',
  'Vòng ngoài đầy là máy nóng quá, phải nghỉ một chút. Bắt liên tiếp được nhân điểm tới 5 lần',
  'Chỉ nên bước vài bước và dọn chỗ trống trước khi chơi',
]
const CARD = 'rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const enter = (seat: Seat, name: string): Haunt => enterHaunt(seat, name)

export default function GhostPage() {
  const lobby = useLobby<Haunt>('san-ma', alone, enter)
  const { play: haunt, seat, invited } = lobby
  const [playing, setPlaying] = useState(false)
  const [known, setKnown] = useState<{ stars: Stars; book: Book; record: number; day: string; dayStars: number } | null>(null)
  const look = useCallback(() => setKnown({ stars: loadStars(), book: loadBook(), record: loadRecord(), day: dayId(), dayStars: starsOfDay() }), [])
  useEffect(look, [look])
  // From the page with everything there is today.
  useEffect(() => { if (haunt && !haunt.code && new URLSearchParams(window.location.search).has('ngay')) haunt.choose(dayId()) }, [haunt])
  useNewDay(!playing, () => {
    if (haunt && !haunt.code && haunt.night === known?.day) haunt.choose(dayId())
    look()
  })
  const exit = useCallback(() => {
    setPlaying(false)
    look()
    // The next evening begins at the next night, unless friends are in the middle of this one.
    if (haunt && !haunt.code) haunt.choose(haunt.night === ENDLESS ? ENDLESS : haunt.picture.over === 'win' ? nextNight(loadStars()).id : haunt.night)
  }, [haunt, look])
  const start = async () => {
    wake()
    await prepare()
    setPlaying(true)
  }
  const guest = !!seat && !seat.host
  const inside = haunt?.line === 'live' || haunt?.line === 'lost'
  const friends = !seat && <TogetherPanel lobby={lobby} title="Săn cùng bạn bè" text="Tới bốn người, cùng quét một tờ giấy rồi đứng cạnh nhau bắt chung một bầy ma. Hai máy cùng hút một con thì nhanh gấp đôi." create="Tạo phòng săn ma" alone="Không, tôi muốn chơi một mình" />
  const night = haunt ? NIGHTS.find((n) => n.id === haunt.night) : undefined
  const tonight = known && nightOf(known.day)
  const reached = known ? NIGHTS.filter((_, i) => openNight(i, known.stars)).length : 1
  return (
    <Clay>
      <ToolShell name="Săn Ma Quanh Phòng" icon="👻" description="Phòng của bạn tối đi, ma bay quanh bốn phía. Điện thoại là đèn pin kiêm máy hút ma">
        {!known || !haunt ? <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" /> : (
          <div className="space-y-4">
            <PhonePanel />
            {invited && friends}
            <RoomPanel lobby={lobby} title="Phòng săn ma" game="san-ma" gameName="Săn Ma Quanh Phòng" call={(code) => `Vào phòng ${code} bắt ma với mình`} over="Chủ phòng đã đóng phòng." full="Phòng đã đủ bốn người." hostNote="Giữ máy này mở trong lúc chơi: bầy ma nằm trên máy của bạn." battle />
            <PaperPanel title="1. Tờ giấy định vị" text="Cùng tờ giấy với các game AR khác. In khổ A4, tỉ lệ 100%." />
            {!invited && (
              <Panel title="2. Chọn đêm">
                <div className="space-y-4">
                  {guest ? <p className="text-sm text-fg">Chủ phòng chọn <b>{nameOf(haunt.night)}</b>.</p> : (
                    <>
                      <div className="grid grid-cols-5 gap-2" role="group" aria-label="Chọn đêm">
                        {NIGHTS.map((n, i) => {
                          const open = i < reached
                          const got = known.stars[n.id] ?? 0
                          const on = haunt.night === n.id
                          return (
                            <button key={n.id} type="button" disabled={!open} aria-pressed={on} aria-label={`Đêm ${i + 1}: ${n.name}, ${open ? `${got} trên 3 sao` : 'chưa mở'}`} onClick={() => haunt.choose(n.id)} className={`flex min-h-[60px] flex-col items-center justify-center ${CARD} ${on ? 'border-accent bg-accent/15' : 'border-border bg-background'} ${open ? '' : 'opacity-45'}`}>
                              <span aria-hidden className="font-mono text-lg font-bold">{open ? i + 1 : '🔒'}</span>
                              <span aria-hidden className="h-4 text-[11px] leading-4">{'★'.repeat(got)}</span>
                            </button>
                          )
                        })}
                      </div>
                      {tonight && (
                        <button type="button" aria-pressed={haunt.night === tonight.id} onClick={() => haunt.choose(tonight.id)} className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${CARD} ${haunt.night === tonight.id ? 'border-accent bg-accent/15' : 'border-border bg-background'}`}>
                          <span><span className="block font-semibold">📅 Đêm hôm nay: {tonight.name}</span><span className="block text-sm text-fg/80">{tonight.text}</span></span>
                          <span className="shrink-0 text-sm" aria-label={`${known.dayStars} trên 3 sao`}><span aria-hidden>{'★'.repeat(known.dayStars) || 'Chưa qua'}</span></span>
                        </button>
                      )}
                      <button type="button" aria-pressed={haunt.night === ENDLESS} onClick={() => haunt.choose(ENDLESS)} className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${CARD} ${haunt.night === ENDLESS ? 'border-accent bg-accent/15' : 'border-border bg-background'}`}>
                        <span><span className="block font-semibold">🌙 Đêm không ngủ</span><span className="block text-sm text-fg/80">Ma tới mãi. Cứ ba đợt lại được chọn một món đồ cho máy hút</span></span>
                        <span className="shrink-0 text-right text-xs text-fg/75">Kỷ lục<span className="block font-mono text-base font-bold text-fg">{known.record}</span></span>
                      </button>
                    </>
                  )}
                  {night && (
                    <div>
                      <p className="font-semibold">Đêm {NIGHTS.indexOf(night) + 1}: {night.name}</p>
                      <p className="mt-1 text-sm text-fg/80">{night.text}</p>
                    </div>
                  )}
                  <button type="button" disabled={!!seat && !inside} onClick={() => void start()} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{night && !guest ? `Vào đêm ${NIGHTS.indexOf(night) + 1}` : 'Vào đêm'}</button>
                </div>
              </Panel>
            )}
            {!invited && friends}
            <Panel title="Sổ tay săn ma" aside={<span className="font-mono text-sm text-fg/75">{GHOSTS.filter((k) => known.book[k]).length}/{GHOSTS.length}</span>}>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {GHOSTS.map((k) => {
                  const n = known.book[k] ?? 0
                  return (
                    <li key={k} className="flex items-start gap-3 rounded-xl border border-border bg-background p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-surface text-xl" aria-hidden>{n ? '👻' : '❔'}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2"><b>{n ? KINDS[k].name : 'Chưa gặp'}</b>{n > 0 && <span className="shrink-0 font-mono text-sm">×{n}</span>}</span>
                        <span className="block text-sm text-fg/80">{n ? KINDS[k].text : 'Bắt được một con thì hiện ra ở đây'}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </Panel>
            <StepsPanel steps={STEPS} />
            <Credits sent="Khi chơi chung, các máy chỉ gửi nhau tên, chỗ đứng và hướng máy." />
          </div>
        )}
        {playing && haunt && <Stage haunt={haunt} onExit={exit} />}
      </ToolShell>
    </Clay>
  )
}
