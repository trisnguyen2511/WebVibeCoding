'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { Clay } from '@/components/games/ar/clay'
import { ToolShell } from '@/components/tool-shell'
import { Panel, PRIMARY, Switch } from '@/components/tool-ui'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import { ANIMALS, GAME, GOODS, GROUND, GROUNDS, ITEMS, KINDS, LIVES } from '@/lib/games/ar/duel'
import { LEVELS, type Level } from '@/lib/games/ar/duel-bot'
import { LADDER, loadRungs, nextRung, openRung, type Rungs } from '@/lib/games/ar/duel-ladder'
import { enterRing, loadTaste, Ring, SIZES, type Size } from '@/lib/games/ar/duel-room'
import { HATS, nextHat } from '@/lib/games/ar/hats'
import { allStars } from '@/lib/games/ar/progress'
import type { Seat } from '@/lib/games/ar/seat'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/duel-stage').then((m) => m.DuelStage), { ssr: false })

const SIZE: Record<Size, [string, string]> = {
  1: ['Như tờ giấy', 'Sân to bằng đúng tờ A4, thú cao khoảng 4 cm. Hợp bàn nhỏ'],
  1.6: ['Gấp rưỡi', 'Sân dài nửa mét, thú cao khoảng 7 cm. Dễ nhìn hơn'],
  2.6: ['Trải ra sàn', 'Sân dài gần 80 cm, thú cao hơn 10 cm. Đứng quanh mà đánh'],
}
const LEVEL: Record<Level, string> = { de: 'Dễ', vua: 'Vừa', kho: 'Khó' }
const STEPS = [
  'Đặt tờ giấy nằm phẳng trên bàn. Bấm vào đấu rồi hướng máy vào tờ giấy, đưa qua lại cho đầy thanh quét',
  'Ngón trái đặt đâu cũng được ở nửa trái màn hình để di chuyển. Bấm Đánh để đấm, giữ lâu để tụ lực rồi thả',
  'Bị đánh càng nhiều thì phần trăm càng cao, và cú sau càng bay xa. Rơi khỏi giấy là mất một mạng',
  'Lướt để né đòn hoặc thoát khỏi mép giấy. Lúc đang lướt thì không ai đánh trúng',
  'Bóng giấy: húc bóng vào gôn đối phương, một đấu một hoặc hai đấu hai. Ở đây không ai rơi khỏi giấy',
  'Chạy vào món đồ rơi xuống để nhặt. Sau 35 giây, mép giấy bị xé dần nên đừng đứng ngoài rìa',
]
const alone = () => new Ring(loadTaste())
const together = (seat: Seat, name: string): Ring => enterRing(seat, name, loadTaste())

export default function DauGiayPage() {
  const lobby = useLobby('dau-giay', alone, together)
  const { play: ring, seat, invited } = lobby
  const [playing, setPlaying] = useState(false)
  const [way, setWay] = useState<'thang' | 'tu-do' | 'bong'>('thang')
  const [stars, setStars] = useState<Rungs>({})
  const [chosen, setChosen] = useState<string | null>(null)
  const [total, setTotal] = useState(0)
  const look = useCallback(() => { setStars(loadRungs()); setTotal(allStars()) }, [])
  useEffect(look, [look])
  const rung = LADDER.find((r) => r.id === chosen) ?? nextRung(stars)
  const ladder = !seat && way === 'thang'
  const guest = !!seat && !seat.host
  const ball = seat ? ring?.taste.sport === 'bong' : way === 'bong'
  const turnTo = (next: typeof way) => {
    setWay(next)
    if (next !== 'thang') ring?.setTaste({ sport: next === 'bong' ? 'bong' : 'danh' })
  }
  const hat = nextHat(total)
  const inside = ring?.line === 'live' || ring?.line === 'lost'

  const start = async () => {
    wake()
    if (!seat) ring?.choose(ladder ? rung : null)
    await prepare()
    setPlaying(true)
  }
  const friends = !seat && (
    <TogetherPanel lobby={lobby} title="Đấu với bạn" text="Hai tới bốn người, mỗi người một điện thoại, cùng quét một tờ giấy trên bàn." create="Tạo phòng đấu" alone="Không, tôi muốn đấu với máy" />
  )
  return (
    <Clay>
      <ToolShell name="Đấu Trên Giấy" icon="📄" description="Thú giấy đứng lên từ tờ A4, đẩy nhau rơi khỏi mép. Chơi với máy hoặc tới 4 người">
        {!ring ? <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" /> : (
          <div className="space-y-4">
            <PhonePanel />
            {invited && friends}
            <RoomPanel lobby={lobby} title="Phòng đấu" game="dau-giay" gameName="Đấu Trên Giấy" call={(code) => `Vào phòng ${code} đấu thú giấy với mình`} over="Chủ phòng đã đóng phòng." full="Phòng đã đủ bốn người." hostNote="Giữ máy này mở trong lúc đấu: trận đấu chạy trên máy của bạn." battle />
            <PaperPanel title="1. Tờ giấy định vị" text={seat ? 'Mọi người dùng chung một tờ đang nằm trên bàn. Chưa có thì in khổ A4, tỉ lệ 100%.' : 'Cùng tờ giấy với Xây Nhà và Chiến Tranh Trên Bàn. In khổ A4, tỉ lệ 100%.'} />

            <Panel title="2. Chọn thú">
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Chọn thú">
                {ANIMALS.map((a) => {
                  const on = ring.taste.animal === a
                  return (
                    <button key={a} type="button" aria-pressed={on} onClick={() => ring.setTaste({ animal: a })} className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${on ? 'border-accent bg-accent/15' : 'border-border bg-background hover:border-accent/40'}`}>
                      <span className="flex items-center gap-2 font-semibold"><span aria-hidden className="text-2xl">{KINDS[a].icon}</span>{KINDS[a].name}</span>
                      <span className="mt-1 block text-sm text-fg/80">{KINDS[a].text}</span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-4">
                <p className="mb-1.5 flex justify-between gap-3 text-sm text-fg/80"><span>Mũ cho thú</span><span className="font-mono">{total} ★</span></p>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Chọn mũ">
                  {HATS.map((h) => {
                    const open = total >= h.stars
                    const on = ring.taste.hat === h.id
                    return (
                      <button key={h.id} type="button" disabled={!open} aria-pressed={on} aria-label={open ? h.name : `${h.name}, cần ${h.stars} sao`} onClick={() => ring.setTaste({ hat: h.id })} className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${on ? 'border-accent bg-accent/15' : 'border-border bg-background'} ${open ? '' : 'opacity-50'}`}>
                        <span aria-hidden className="text-xl leading-7">{h.icon}</span>
                        <span aria-hidden className="text-xs">{open ? h.name : <span className="font-mono">{h.stars} ★</span>}</span>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-2 text-sm text-fg/80">{hat ? `Thêm ${hat.stars - total} sao nữa là có ${hat.name}. ` : ''}Sao ở mọi game AR đều tính.</p>
              </div>
            </Panel>

            {!invited && (
              <Panel title={guest ? '3. Vào đấu' : '3. Trận đấu'}>
                <div className="space-y-4">
                  {!seat && <Switch label="Chơi kiểu gì" value={way} options={[['thang', 'Leo thang'], ['tu-do', 'Tự do'], ['bong', 'Bóng giấy']] as const} onChange={turnTo} />}
                  {seat && !guest && <Switch label="Luật chơi" value={ring.taste.sport} options={[['danh', 'Đẩy khỏi giấy'], ['bong', 'Bóng giấy']] as const} onChange={(sport) => ring.setTaste({ sport })} />}
                  {ball && !guest && <p className="text-sm text-fg/80">Hai đầu tờ giấy là hai gôn. Chạy vào bóng để dắt, bấm Đánh để sút, giữ lâu thì sút mạnh. Được {GAME.goals} bàn trước là thắng, hết 2 phút ai hơn thì thắng.</p>}
                  {!guest && (
                    <div>
                      <p className="mb-1.5 text-sm text-fg/80">Cỡ sân</p>
                      <Switch label="Cỡ sân" value={String(ring.size)} options={SIZES.map((s) => [String(s), SIZE[s][0]] as const)} onChange={(v) => ring.setTaste({ size: SIZES.find((s) => String(s) === v) })} />
                      <p className="mt-2 text-sm text-fg/80">{SIZE[ring.size][1]}</p>
                    </div>
                  )}
                  {!guest && !ladder && (
                    <>
                      {!ball && (
                        <div>
                          <p className="mb-1.5 text-sm text-fg/80">Mặt sân</p>
                          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Mặt sân">
                            {GROUNDS.map((g) => (
                              <button key={g} type="button" aria-pressed={ring.taste.ground === g} onClick={() => ring.setTaste({ ground: g })} className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${ring.taste.ground === g ? 'border-accent bg-accent/15' : 'border-border bg-background'}`}>
                                <span aria-hidden className="text-xl leading-7">{GROUND[g].icon}</span>
                                <span className="text-xs font-semibold">{GROUND[g].name}</span>
                              </button>
                            ))}
                          </div>
                          <p className="mt-2 text-sm text-fg/80">{GROUND[ring.taste.ground].text}</p>
                        </div>
                      )}
                      <div>
                        <p className="mb-1.5 text-sm text-fg/80">{ball ? 'Mỗi đội' : seat ? 'Thêm máy cho vui' : 'Số đối thủ'}</p>
                        {ball
                          ? <Switch label="Mỗi đội" value={seat ? (ring.taste.fill === 2 ? '2' : '1') : ring.taste.foes > 1 ? '2' : '1'} options={[['1', '1 con'], ['2', '2 con']] as const} onChange={(v) => ring.setTaste(seat ? { fill: v === '2' ? 2 : 0 } : { foes: v === '2' ? 3 : 1 })} />
                          : seat
                          ? <Switch label="Thêm máy" value={String(ring.taste.fill)} options={[['0', 'Không'], ['1', '1 máy'], ['2', '2 máy']] as const} onChange={(v) => ring.setTaste({ fill: Number(v) as 0 | 1 | 2 })} />
                          : <Switch label="Số đối thủ" value={String(ring.taste.foes)} options={[['1', '1'], ['2', '2'], ['3', '3']] as const} onChange={(v) => ring.setTaste({ foes: Number(v) as 1 | 2 | 3 })} />}
                      </div>
                      {(!seat || ring.taste.fill > 0 || ball) && (
                        <div>
                          <p className="mb-1.5 text-sm text-fg/80">Máy chơi</p>
                          <Switch label="Máy chơi" value={ring.taste.level} options={LEVELS.map((l) => [l, LEVEL[l]] as const)} onChange={(level) => ring.setTaste({ level })} />
                        </div>
                      )}
                    </>
                  )}
                  {ladder && (
                    <>
                      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Các trận">
                        {LADDER.map((r, i) => {
                          const open = openRung(i, stars)
                          const on = rung.id === r.id
                          return (
                            <button key={r.id} type="button" disabled={!open} aria-pressed={on} aria-label={`Trận ${i + 1}: ${r.name}, ${open ? `${stars[r.id] ?? 0} trên ${LIVES} sao` : 'chưa mở'}`} onClick={() => setChosen(r.id)} className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${on ? 'border-accent bg-accent/15' : 'border-border bg-background'} ${open ? '' : 'opacity-45'}`}>
                              <span aria-hidden className="text-xl leading-7">{open ? KINDS[r.foes[0]].icon : '🔒'}</span>
                              <span aria-hidden className="font-mono text-xs">{open && stars[r.id] ? '★'.repeat(stars[r.id]) : i + 1}</span>
                            </button>
                          )
                        })}
                      </div>
                      <div>
                        <p className="font-semibold">Trận {LADDER.indexOf(rung) + 1}: {rung.name}</p>
                        <p className="mt-1 text-sm text-fg/80">{rung.text}. Mỗi mạng còn lại khi thắng được một sao</p>
                      </div>
                    </>
                  )}
                  <button type="button" disabled={!!seat && !inside} onClick={() => void start()} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{seat ? 'Vào đấu' : ladder ? `Vào trận ${LADDER.indexOf(rung) + 1}` : ball ? 'Đá với máy' : 'Đấu với máy'}</button>
                </div>
              </Panel>
            )}

            {!invited && friends}
            <StepsPanel steps={STEPS} />
            <Panel title="Đồ rơi xuống giấy">
              <ul className="divide-y divide-border">
                {ITEMS.map((i) => <li key={i} className="flex items-center gap-3 py-2.5 text-sm first:pt-0 last:pb-0"><span aria-hidden className="text-2xl">{GOODS[i].icon}</span><span><b>{GOODS[i].name}</b><span className="block text-fg/80">{GOODS[i].text}</span></span></li>)}
              </ul>
            </Panel>
            <Credits sent="Khi đấu nhiều người, các máy chỉ gửi nhau tên, nút bấm và vị trí của thú." />
          </div>
        )}
        {playing && ring && <Stage ring={ring} onExit={() => { setPlaying(false); setChosen(null); look() }} onRung={() => { const next = LADDER[LADDER.indexOf(rung) + 1]; if (!next) return; setChosen(next.id); look(); ring.choose(next) }} />}
      </ToolShell>
    </Clay>
  )
}
