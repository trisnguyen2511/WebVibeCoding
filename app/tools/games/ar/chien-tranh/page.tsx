'use client'
import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Chip, Panel, PRIMARY, Switch } from '@/components/tool-ui'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import { Missions, upNext, type MissionSet } from '@/components/games/ar/war-missions'
import { useNewDay } from '@/components/games/ar/use-new-day'
import { iconOf, losesTo, MAP_ICON, MODE, ROLE } from '@/components/games/ar/war-names'
import type { Seat } from '@/lib/games/ar/seat'
import { AGES, BEATS, FIGHTERS, SINCE, SPEC } from '@/lib/games/ar/war'
import { LEVELS, type Level } from '@/lib/games/ar/war-bot'
import { battleOf, CHAPTERS, dailyOf, dayOf, loadBest, loadStars, MISSIONS, PUZZLE_SETS, PUZZLES, streakOf, SURVIVAL, type Stars } from '@/lib/games/ar/war-campaign'
import { award, loadRecord, MEDALS, type Career } from '@/lib/games/ar/war-medals'
import { LANDS, MAPS } from '@/lib/games/ar/war-maps'
import { BUDGETS, DUELS, enterWar, LENGTHS, loadTaste, TOGETHER, War, type Length } from '@/lib/games/ar/war-room'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/war-stage').then((m) => m.WarStage), { ssr: false })

const LENGTH: Record<Length, [string, string]> = {
  0.8: ['80 cm', 'Vừa bàn học, lính cao khoảng 2,5 cm'],
  1.35: ['1,35 m', 'Vừa bàn ăn, lính cao khoảng 4 cm'],
  2: ['2 m', 'Trải ra sàn cho thoải mái đi lại, lính cao khoảng 6 cm'],
}
const LEVEL: Record<Level, [string, string]> = {
  de: ['Dễ', 'Máy nghĩ chậm và kiếm ít vàng hơn bạn'],
  vua: ['Vừa', 'Máy biết chọn quân khắc quân của bạn và đi chiếm mỏ'],
  kho: ['Khó', 'Máy phản ứng nhanh, bắn nỏ chuẩn. Cần đủ thợ mỏ và chọn đúng quân'],
}

const ARMY_LEVEL: Record<Level, string> = { de: 'Quân của máy ít vàng hơn bạn một phần tư', vua: 'Quân của máy nhiều vàng hơn bạn một chút', kho: 'Quân của máy nhiều vàng hơn bạn một phần ba' }

type Way = 'chien-dich' | 'xep-quan' | 'tu-do'
const LISTS = {
  'chien-dich': { all: MISSIONS, sets: CHAPTERS.map((c, i): MissionSet => ({ ...c, name: `Chương ${i + 1}: ${c.name}` })), intro: 'Đánh 16 màn, màn nào cũng có cách chơi riêng' },
  'xep-quan': { all: PUZZLES, sets: PUZZLE_SETS as readonly MissionSet[], intro: 'Quân địch đã đứng sẵn. Xếp quân của bạn rồi bấm Đánh, càng ít vàng càng nhiều sao' },
}

const STEPS = [
  'Đặt tờ giấy nằm phẳng giữa bàn, dọc theo chỗ bạn đứng. Bấm vào trận, đưa tờ giấy vào khung và giữ yên một giây là sân hiện ra',
  'Mua thợ mỏ để có vàng, mua lính khắc với lính địch. Kéo nút mua ra sân thì lính ra lò chạy thẳng tới đó',
  'Chạm vào lính rồi chạm chỗ muốn đến, hoặc kéo thẳng tới. Chạm hai lần để chọn hết loại đó, khoanh một vòng để chọn cả nhóm',
  'Giữ các mỏ vàng ngoài sân để có thêm vàng và chiến công ⭐. Chiến công dùng để lên đời hoặc tung tuyệt chiêu',
  'Chạm vào lính địch để bắn nỏ. Nút Nâng cấp dùng vàng để tăng vũ khí, giáp, nỏ và vá thành',
  'Xếp quân là kiểu chơi khác: chọn loại lính rồi chạm hoặc quét trên nửa sân của bạn, chạm vào lính để lấy lại vàng, xong thì bấm Đánh',
  'Sinh tồn: cứ hai đợt được chọn một trong ba thẻ thưởng. Chơi với bạn thì chọn Cùng giữ thành trong phòng, hai người chung một thành',
  'Trận phá thành kéo quá 6 phút rưỡi thì cả hai thành tự sập dần. Bên giữ nhiều mỏ hơn sập chậm hơn',
]

/** Two in one castle is for rooms. */
const alone = () => {
  const taste = loadTaste()
  return new War({ ...taste, mode: taste.mode === 'tru' ? 'thanh' : taste.mode })
}
const together = (seat: Seat, name: string): War => enterWar(seat, name, loadTaste())

export default function ChienTranhPage() {
  const lobby = useLobby('chien-tranh', alone, together)
  const { play: war, seat, invited } = lobby
  const [playing, setPlaying] = useState(false)
  const [way, setWay] = useState<Way>('chien-dich')
  const [stars, setStars] = useState<Stars>({})
  const [chosen, setChosen] = useState<string | null>(null)
  const [best, setBest] = useState(0)
  const [bestTogether, setBestTogether] = useState(0)
  const [career, setCareer] = useState<Career | null>(null)
  const [medals, setMedals] = useState<ReadonlySet<string>>(new Set())
  const [today, setToday] = useState('')
  const look = () => {
    setStars(loadStars())
    setBest(loadBest())
    setBestTogether(loadBest(true))
    setToday(dayOf())
    const now = loadRecord()
    setCareer(now)
    setMedals(award(now).all)
  }
  useEffect(look, [])
  useNewDay(!playing, look)
  // From the page with everything there is today.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('ngay')
    if (asked === null) return
    setWay(asked === 'cau-do' ? 'xep-quan' : 'chien-dich')
    setChosen((asked === 'cau-do' ? dailyOf : battleOf)(dayOf()).id)
  }, [])
  const list = way === 'tu-do' ? null : LISTS[way]
  const daily = useMemo(() => (today ? dailyOf(today) : null), [today])
  const battle = useMemo(() => (today ? battleOf(today) : null), [today])
  const streak = streakOf(stars)
  const fought = streakOf(stars, undefined, 'tran')
  const extra: MissionSet[] = way === 'chien-dich' ? [...(battle ? [{ name: `Trận hôm nay: ${battle.name}`, missions: [battle], aside: fought ? `Đã thắng ${fought} ngày liền` : 'Mỗi ngày một luật lạ, ai cũng giống nhau' }] : []), { name: 'Sinh tồn', missions: [SURVIVAL], aside: best ? `Kỷ lục: đợt ${best}` : 'Đợt này nối đợt kia, trụ được bao lâu?' }]
    : way === 'xep-quan' && daily ? [{ name: 'Câu đố hôm nay', missions: [daily], aside: streak ? `Đã giải ${streak} ngày liền` : 'Mỗi ngày một câu mới, ai cũng giống nhau' }] : []
  const mission = list && ([...list.all, ...extra.flatMap((s) => s.missions)].find((m) => m.id === chosen) ?? upNext(list.all, stars))

  const start = async () => {
    wake()
    if (!seat) war?.choose(mission)
    await prepare()
    setPlaying(true)
  }

  const guest = !!seat && !seat.host
  const inside = war?.line === 'live' || war?.line === 'lost'
  const friends = !seat && (
    <TogetherPanel lobby={lobby} title="Chơi với bạn" text="Hai người, hai điện thoại, cùng quét một tờ giấy trên bàn. Đấu với nhau, hoặc cùng giữ một thành qua từng đợt quân." create="Tạo phòng đấu" alone="Không, tôi muốn đấu với máy" />
  )

  return (
    <ToolShell name="Chiến Tranh Trên Bàn" icon="⚔️" description="Mặt bàn thành chiến trường: nuôi quân, ra lệnh, tự ngắm nỏ và phá thành địch">
      {!war ? (
        <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" />
      ) : (
        <div className="space-y-4">
          <PhonePanel />
          {invited && friends}
          <RoomPanel
            lobby={lobby}
            title="Phòng đấu"
            game="chien-tranh"
            gameName="Chiến Tranh Trên Bàn"
            call={(code) => `Vào phòng ${code} đánh với mình một trận`}
            over="Chủ phòng đã đóng phòng."
            full="Phòng đã đủ hai người."
            hostNote="Giữ máy này mở trong lúc đánh: trận đấu chạy trên máy của bạn."
            battle
          />
          <PaperPanel title="1. Tờ giấy định vị" text={seat ? 'Hai người dùng chung một tờ đang nằm trên bàn. Chưa có thì in khổ A4, tỉ lệ 100%.' : 'Cùng tờ giấy với Xây Nhà. In khổ A4, tỉ lệ 100%, đặt giữa bàn.'} />

          {!guest && !invited && (
            <Panel title={seat ? '2. Sân đấu' : '2. Chọn trận'}>
              <div className="space-y-4">
                {!seat && <Switch label="Chơi kiểu gì" value={way} options={[['chien-dich', 'Chiến dịch'], ['xep-quan', 'Xếp quân'], ['tu-do', 'Trận tự do']] as const} onChange={setWay} />}
                {(seat || !list) && (
                  <>
                    <div>
                      <p className="mb-1.5 text-sm text-fg/80">Bản đồ</p>
                      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Bản đồ">
                        {MAPS.map((m) => <Chip key={m} on={war.map === m} onClick={() => war.setTaste({ map: m })}>{MAP_ICON[m]} {LANDS[m].name}</Chip>)}
                      </div>
                      <p className="mt-2 text-sm text-fg/80">{LANDS[war.map].text}</p>
                    </div>
                    <div>
                      <p className="mb-1.5 text-sm text-fg/80">Cách thắng</p>
                      {seat ? (
                        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Cách thắng">
                          {TOGETHER.map((m) => <Chip key={m} on={war.mode === m} onClick={() => war.setTaste({ mode: m })}>{m === 'tru' ? 'Cùng giữ thành' : MODE[m][0]}</Chip>)}
                        </div>
                      ) : <Switch label="Cách thắng" value={war.mode} options={TOGETHER.slice(0, DUELS.length).map((m) => [m, MODE[m][0]] as const)} onChange={(mode) => war.setTaste({ mode })} />}
                      <p className="mt-2 text-sm text-fg/80">{war.mode === 'tru' ? `Hai bạn chung một thành và một túi vàng, chống từng đợt quân kéo tới, thay phiên nhau chọn thẻ thưởng.${bestTogether ? ` Kỷ lục: đợt ${bestTogether}.` : ''}` : MODE[war.mode][1]}</p>
                    </div>
                    {war.mode === 'quan' && (
                      <div>
                        <p className="mb-1.5 text-sm text-fg/80">Vàng mỗi bên</p>
                        <Switch label="Vàng mỗi bên" value={String(war.budget)} options={BUDGETS.map((b) => [String(b), String(b)] as const)} onChange={(v) => war.setTaste({ budget: BUDGETS.find((b) => String(b) === v) })} />
                      </div>
                    )}
                  </>
                )}
                <div>
                  <p className="mb-1.5 text-sm text-fg/80">Chiều dài sân</p>
                  <Switch label="Chiều dài sân" value={String(war.length)} options={LENGTHS.map((l) => [String(l), LENGTH[l][0]] as const)} onChange={(v) => war.setTaste({ length: LENGTHS.find((l) => String(l) === v) })} />
                  <p className="mt-2 text-sm text-fg/80">{LENGTH[war.length][1]}</p>
                </div>
                {!seat && !list && (
                  <div>
                    <p className="mb-1.5 text-sm text-fg/80">Máy chơi</p>
                    <Switch label="Máy chơi" value={war.level} options={LEVELS.map((l) => [l, LEVEL[l][0]] as const)} onChange={(level) => war.setTaste({ level })} />
                    <p className="mt-2 text-sm text-fg/80">{war.mode === 'quan' ? ARMY_LEVEL[war.level] : LEVEL[war.level][1]}</p>
                  </div>
                )}
              </div>
            </Panel>
          )}

          {!invited && (
            <Panel title={guest ? '2. Vào trận' : '3. Vào trận'}>
              <div className="space-y-2.5">
                {!seat && list && mission
                  ? <Missions sets={[...extra.slice(0, 1), ...list.sets, ...extra.slice(1)]} intro={list.intro} stars={stars} chosen={mission} onChoose={(m) => setChosen(m.id)} onStart={() => void start()} />
                  : <button type="button" disabled={!!seat && !inside} onClick={() => void start()} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{seat ? 'Vào trận' : 'Đấu với máy'}</button>}
                <p className="text-sm text-fg/80">Cất ly nước và đồ dễ vỡ khỏi bàn, vì lính ảo che mất đồ thật trên màn hình.</p>
              </div>
            </Panel>
          )}

          {!invited && friends}
          <StepsPanel steps={STEPS} />
          <Panel title="Huy chương" aside={<span className="font-mono text-sm text-fg/80">{medals.size}/{MEDALS.length}</span>}>
            <ul className="grid grid-cols-2 gap-1.5">
              {MEDALS.map((m) => {
                const has = medals.has(m.id)
                const now = career ? Math.min(m.goal, m.have(career)) : 0
                return (
                  <li key={m.id} className={`rounded-xl border p-3 ${has ? 'border-accent bg-accent/15' : 'border-border bg-background'}`}>
                    <p className="flex items-center gap-2 text-sm font-semibold"><span aria-hidden className={has ? 'text-xl' : 'text-xl opacity-40 grayscale'}>{m.icon}</span>{m.name}{has && <span className="sr-only">, đã có</span>}</p>
                    <p className="mt-1 text-xs text-fg/70">{m.text}</p>
                    {!has && m.goal > 1 && <p className="mt-1 font-mono text-xs text-fg/80">{now}/{m.goal}</p>}
                  </li>
                )
              })}
            </ul>
          </Panel>
          <Panel title="Sổ quân">
            <ul className="divide-y divide-border">
              {FIGHTERS.map((k) => {
                const names = ([0, 1, 2] as const).filter((age) => age >= SINCE[k]).map((age) => SPEC[age][k].name)
                const weak = losesTo(k)
                return (
                  <li key={k} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <span aria-hidden className="text-2xl leading-8">{iconOf(k, 1)}</span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-semibold">{ROLE[k][0]} <span className="font-normal text-fg/80">· {names.join(' → ')}</span></p>
                      <p className="mt-0.5 text-fg/80">{ROLE[k][1]}{SINCE[k] > 0 && `. Mở ở thời ${AGES[SINCE[k]]}`}</p>
                      {(BEATS[k].length > 0 || weak.length > 0) && (
                        <p className="mt-1 text-fg/80">
                          {BEATS[k].length > 0 && <>Thắng <b className="text-fg">{BEATS[k].map((o) => ROLE[o][0]).join(', ')}</b></>}
                          {BEATS[k].length > 0 && weak.length > 0 && ' · '}
                          {weak.length > 0 && <>Thua <b className="text-fg">{weak.map((o) => ROLE[o][0]).join(', ')}</b></>}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </Panel>
          <Credits sent="Khi đấu hai người, các máy chỉ gửi nhau tên, lệnh và vị trí lính." />
        </div>
      )}
      {playing && war && <Stage war={war} onExit={() => { setPlaying(false); setChosen(null); look() }} />}
    </ToolShell>
  )
}
