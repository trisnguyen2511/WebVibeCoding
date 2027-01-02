'use client'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { Clay } from '@/components/games/ar/clay'
import { ToolShell } from '@/components/tool-shell'
import { Panel, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { HousePicture } from '@/components/games/ar/house-picture-later'
import { Shelf } from '@/components/games/ar/shelf'
import { useNewDay } from '@/components/games/ar/use-new-day'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import { cellsOfPlan, clockOf, keepPlan, modelOfDay, timeOfDay, type Model } from '@/lib/games/ar/blueprint'
import { MOST_HOUSES, storeHouse } from '@/lib/games/ar/build'
import { houseFrom, type Gift } from '@/lib/games/ar/house-link'
import { enter, type Seat } from '@/lib/games/ar/seat'
import { difference, MAX_PEOPLE, Site } from '@/lib/games/ar/site'
import { wake } from '@/lib/games/ar/war-sound'
import { load, roofless, SIZES, type Size, type World } from '@/lib/games/ar/world'

const Stage = dynamic(() => import('@/components/games/ar/stage').then((m) => m.Stage), { ssr: false })

const SIZE_HINT: Record<Size, string> = {
  0.1: 'Mô hình nhỏ trên sàn hoặc trên bàn',
  0.25: 'Nhà mẫu rộng gần 2 m, vừa phòng nhỏ',
  0.5: 'Nhà mẫu rộng 3,5 m, bước vào trong được. Cần phòng rộng',
  1: 'Cỡ thật, nhà mẫu rộng 7 m. Nên chơi ngoài sân',
}

const STEPS = [
  'In tờ giấy, đặt nằm phẳng giữa sàn, dán mép nếu dễ bay',
  'Bấm Bắt đầu, cho phép camera và cảm biến',
  'Hướng máy vào tờ giấy, đưa máy qua lại vài giây cho đầy thanh quét',
  'Xong thì rời mắt khỏi giấy: ngắm vòng tròn giữa màn hình vào sàn hoặc vào khối, bấm Đặt. Giữ nút để xây liên tục',
  'Nút Tường và Sàn dựng cả mảng một lần: giữ Đặt ở góc đầu, lia máy tới góc cuối rồi thả. Nút Đồ sẵn có cây, cầu thang, bàn ghế, cả căn nhà nhỏ',
  'Đi vòng quanh nhà, nhìn lên xây nóc, rồi quay lại nhìn tờ giấy để xem nhà lệch bao nhiêu',
  'Bấm Canh đêm để thử nhà: quái bò tới dập đống lửa giữa nhà. Chạm vào chúng để xua, tường và đèn bạn dựng sẽ giữ giúp',
  'Xây chung: mọi người quét cùng một tờ giấy, đừng dời giấy khi đang chơi. Mỗi người có một màu, tên nổi trên máy của họ. Thấy nhà lệch nhau thì từng người nhìn lại tờ giấy',
]

const alone = () => new Site(load())
const together = (seat: Seat, name: string): Site => enter(seat, name, load())

export default function XayNhaPage() {
  const lobby = useLobby('xay-nha', alone, together)
  const { play: site, seat, invited } = lobby
  const guest = !!seat && !seat.host
  const [playing, setPlaying] = useState(false)
  /** A house a friend sent in a link. */
  const [gift, setGift] = useState<Gift | null>(null)
  const [full, setFull] = useState(false)
  const [today, setToday] = useState<{ model: Model; blocks: World; time: number | null } | null>(null)
  const [daily, setDaily] = useState(false)
  const look = () => {
    const model = modelOfDay()
    setToday((old) => ({ model, blocks: old?.model === model ? old.blocks : cellsOfPlan({ id: model.id, turn: 0, at: [0, 0, 0] }), time: timeOfDay() }))
  }
  useEffect(look, [playing])
  useNewDay(!playing, look)
  /** It has not been seen standing yet. */
  const [fresh, setFresh] = useState(false)
  useEffect(() => setGift(houseFrom(new URLSearchParams(window.location.search).get('nha'))), [])
  const noGift = () => {
    setGift(null)
    window.history.replaceState(null, '', window.location.pathname)
  }
  /** Another house stands there from now on: a plan begun in the old one would be drawn right through it. */
  const replace = (house: Parameters<typeof difference>[1]) => {
    site?.edit(difference(site.world, house))
    if (!guest) keepPlan(null)
  }
  const move = () => {
    if (!gift || !site) return
    // What stands there now is put away first, never lost.
    if (site.world.size && !storeHouse('Nhà đang xây dở', site.size, site.world)) return setFull(true)
    replace(gift.blocks)
    site.setSize(gift.size)
    setFresh(true)
    noGift()
  }

  const start = async (withHouse: boolean, ofDay = false) => {
    setDaily(ofDay)
    // Sound only works from a tap on.
    wake()
    await prepare()
    if (withHouse) replace(roofless())
    setPlaying(true)
  }

  const count = site?.world.size ?? 0
  const size: Size = site?.size ?? 0.5
  const inside = site?.line === 'live' || site?.line === 'lost'
  const friends = !seat && (
    <TogetherPanel lobby={lobby} title="Xây chung với bạn bè" text={`Tối đa ${MAX_PEOPLE} người, mỗi người một điện thoại, cùng quét một tờ giấy rồi xây chung một căn nhà.`} create="Tạo phòng xây chung" alone="Không, tôi muốn xây một mình" />
  )

  return (
    <Clay>
      <ToolShell name="Xây Nhà Quanh Mình" icon="🏠" description="Xây nhà khối ngay trên sàn phòng bạn, một mình hoặc cùng bạn bè">
        {!site ? (
          <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" />
        ) : (
          <div className="space-y-4">
            <PhonePanel />
            {invited && friends}
            {gift && !guest && (
              <Panel title="Bạn bè gửi bạn một căn nhà">
                <div className="flex items-center gap-4">
                  <HousePicture blocks={gift.blocks} className="h-36 w-36 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="break-words font-semibold">{gift.name}</p>
                    <p className="font-mono text-xs text-fg/75">{gift.blocks.size} khối · {gift.size * 100} cm</p>
                    <button type="button" className={`${PRIMARY} w-full`} onClick={move}>Nhận nhà</button>
                    <button type="button" className={`${SECONDARY} w-full`} onClick={noGift}>Để sau</button>
                  </div>
                </div>
                <p className="mt-3 text-sm text-fg/80" role="status">{full ? `Kho đã đủ ${MOST_HOUSES} nhà, xoá bớt một nhà rồi nhận lại` : count ? 'Nhà bạn đang xây sẽ được cất vào kho trước' : 'Nhận rồi bấm Xây tiếp, nó tự mọc lên ngay trong phòng bạn'}</p>
              </Panel>
            )}
            <RoomPanel
              lobby={lobby}
              title="Phòng xây chung"
              game="xay-nha"
              gameName="Xây Nhà Quanh Mình"
              call={(code) => `Vào phòng ${code} xây nhà chung với mình`}
              over="Chủ phòng đã đóng phòng. Nhà chung nằm trên máy chủ phòng."
              full={`Phòng đã đủ ${MAX_PEOPLE} người.`}
              hostNote="Giữ máy này mở trong lúc chơi: căn nhà nằm trên máy của bạn."
            />
            <PaperPanel title="1. Tờ giấy định vị" text={seat ? 'Cả phòng dùng chung một tờ đang nằm trên sàn. Chưa có thì một người in khổ A4, tỉ lệ 100%.' : 'In khổ A4, tỉ lệ 100%, đặt giữa sàn. Chỉ cần nhìn kỹ một lần lúc đầu.'} />

            {!seat && !invited && today && (
              <Panel title="Bản vẽ hôm nay" aside={<span className="font-mono text-sm text-fg">{today.time ? `✓ ${clockOf(today.time)}` : ''}</span>}>
                <div className="flex items-center gap-4">
                  <HousePicture key={today.model.id} blocks={today.blocks} className="h-28 w-28 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="font-semibold">{today.model.name}</p>
                    <p className="text-sm text-fg/80">{today.model.blocks.length} khối. Ai cũng cùng mẫu này, thi xem ai xây nhanh hơn.</p>
                    <button type="button" className={`${SECONDARY} w-full`} onClick={() => void start(false, true)}>{today.time ? 'Xây lại cho nhanh hơn' : 'Vào xây bản vẽ hôm nay'}</button>
                  </div>
                </div>
              </Panel>
            )}
            {!guest && !invited && (
              <Panel title="2. Cỡ khối">
                <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label="Cạnh một khối">
                  {SIZES.map((s) => (
                    <button key={s} type="button" aria-pressed={size === s} onClick={() => site.setSize(s)} className={`min-h-[44px] rounded-lg font-mono text-sm transition-colors ${size === s ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg'}`}>{s === 1 ? '1 m' : `${s * 100} cm`}</button>
                  ))}
                </div>
                <p className="mt-2.5 text-sm text-fg/80">{SIZE_HINT[size]}</p>
              </Panel>
            )}

            {!invited && <Panel title={guest ? '2. Xây' : '3. Xây'}>
              <div className="space-y-2.5">
                {guest ? (
                  <button type="button" disabled={!inside} onClick={() => void start(false)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{count ? `Vào xây cùng (${count} khối)` : 'Vào xây cùng'}</button>
                ) : (
                  <>
                    {count > 0 && <button type="button" onClick={() => void start(false)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>Xây tiếp ({count} khối)</button>}
                    <button type="button" onClick={() => void start(true)} className={`${count ? SECONDARY : PRIMARY} min-h-[52px] w-full text-base`}>{count ? 'Thay bằng nhà mẫu chưa nóc' : 'Bắt đầu với nhà mẫu chưa nóc'}</button>
                    {!count && <button type="button" onClick={() => void start(false)} className={`${SECONDARY} min-h-[52px] w-full text-base`}>Bắt đầu từ sàn trống</button>}
                  </>
                )}
                <p className="text-sm text-fg/80">Dọn chỗ trống và để ý xung quanh khi đi, vì khối ảo che mất đồ vật{seat ? ' và người' : ''} thật trên màn hình.</p>
              </div>
            </Panel>}

            {!guest && !invited && <Panel title="Nhà của bạn"><Shelf key={`${playing}${!gift}`} site={site} onOpen={() => keepPlan(null)} /></Panel>}
            {!invited && friends}
            <StepsPanel steps={STEPS} />
            <Credits sent="Khi xây chung, các máy chỉ gửi nhau tên, khối và chỗ đứng." />
          </div>
        )}
        {playing && site && <Stage site={site} me={seat?.id ?? null} rises={fresh} daily={daily} onExit={() => { setPlaying(false); setFresh(false) }} />}
      </ToolShell>
    </Clay>
  )
}
