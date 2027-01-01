'use client'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { FIELD, Panel, PRIMARY, SECONDARY, Switch } from '@/components/tool-ui'
import { GolfMap } from '@/components/games/ar/golf-map'
import { Credits, PaperPanel, PhonePanel, prepare, StepsPanel } from '@/components/games/ar/lobby'
import { COURSES } from '@/lib/games/ar/golf-holes'
import { loadBest, loadTaste, MOST_PLAYERS, openHole, Round, saveTaste, starsOf, type Best, type Size, type Taste } from '@/lib/games/ar/golf-round'
import { PERSON_COLORS, tidyName } from '@/lib/games/ar/site'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/golf-stage').then((m) => m.GolfStage), { ssr: false })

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

export default function GonPage() {
  const [taste, setTaste] = useState<Taste | null>(null)
  const [best, setBest] = useState<Best>({})
  const [course, setCourse] = useState(COURSES[0])
  const [chosen, setChosen] = useState<number | null>(null)
  const [way, setWay] = useState<'mot' | 'nhieu'>('mot')
  const [round, setRound] = useState<Round | null>(null)
  useEffect(() => {
    setTaste(loadTaste())
    setBest(loadBest())
  }, [])
  const change = (t: Partial<Taste>) => {
    if (!taste) return
    const next = { ...taste, ...t }
    setTaste(next)
    saveTaste(next)
  }
  const { holes } = course
  const fresh = holes.findIndex((h) => !best[h.id])
  const at = chosen ?? Math.max(0, fresh)
  const hole = holes[at]
  const begin = (from: number) => {
    const names = way === 'mot' ? ['Bạn'] : (taste?.names ?? []).map((n, i) => tidyName(n) || `Người ${i + 1}`)
    setRound(new Round(holes, names, way === 'mot' ? from : 0))
  }
  const start = async () => {
    wake()
    await prepare()
    begin(at)
  }
  return (
    <ToolShell name="Gôn Quanh Phòng" icon="⛳" description="Sân gôn mini hiện ngay trên bàn hoặc giữa sàn nhà. Kéo ngón tay để đánh, 1 tới 4 người">
      {!taste ? <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" /> : (
        <div className="space-y-4">
          <PhonePanel />
          <PaperPanel title="1. Tờ giấy định vị" where={taste.size === 'ban' ? 'bàn' : 'sàn'} text="Cùng tờ giấy với các game AR khác. In khổ A4, tỉ lệ 100%." />
          <Panel title="2. Chọn sân">
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Chọn sân">
                {COURSES.map((c) => (
                  <button key={c.id} type="button" aria-pressed={c === course} onClick={() => { setCourse(c); setChosen(null) }} className={`rounded-xl border px-1 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${c === course ? 'border-accent bg-accent/15' : 'border-border bg-background hover:border-accent/40'}`}>
                    <span aria-hidden className="block text-2xl">{c.icon}</span>
                    <span className="mt-1 block text-sm font-semibold">{c.name}</span>
                    <span className="block font-mono text-xs text-fg/75">{c.holes.reduce((n, h) => n + starsOf(h, best), 0)}/{c.holes.length * 3} ★</span>
                  </button>
                ))}
              </div>
              <Switch label="Mấy người" value={way} options={[['mot', 'Một mình'], ['nhieu', 'Chuyền máy']] as const} onChange={setWay} />
              {way === 'mot' ? (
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
                  <p className="text-sm text-fg/80">Mỗi người đánh xong một lỗ rồi đưa máy cho người kế. Sáu lỗ, ai ít gậy nhất thì thắng.</p>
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
            </div>
          </Panel>
          <Panel title="3. Ra sân">
            <div className="space-y-4">
              <div>
                <Switch label="Cỡ sân" value={taste.size} options={(Object.keys(SIZE) as Size[]).map((s) => [s, SIZE[s][0]] as const)} onChange={(size) => change({ size })} />
                <p className="mt-2 text-sm text-fg/80">{SIZE[taste.size][1]}</p>
              </div>
              <button type="button" onClick={() => void start()} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{way === 'mot' ? `Ra sân, lỗ ${at + 1}` : `Ra sân, ${taste.names.length} người`}</button>
            </div>
          </Panel>
          <StepsPanel steps={STEPS} />
          <Credits sent="Game này chạy hẳn trên máy bạn, không gửi gì đi." />
        </div>
      )}
      {round && taste && <Stage key={round.holes[0].id} round={round} size={taste.size} onExit={() => { setRound(null); setChosen(null); setBest(loadBest()) }} onAgain={() => begin(0)} />}
    </ToolShell>
  )
}
