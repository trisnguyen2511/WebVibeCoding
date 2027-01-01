'use client'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Panel, PRIMARY, Switch } from '@/components/tool-ui'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import type { Seat } from '@/lib/games/ar/seat'
import { LEVELS, type Level } from '@/lib/games/ar/war-bot'
import { enterWar, LENGTHS, loadTaste, War, type Length } from '@/lib/games/ar/war-room'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/war-stage').then((m) => m.WarStage), { ssr: false })

const LENGTH: Record<Length, [string, string]> = {
  0.6: ['60 cm', 'Vừa bàn học, lính cao khoảng 2,5 cm'],
  1: ['1 m', 'Vừa bàn ăn, lính cao khoảng 4 cm'],
  1.5: ['1,5 m', 'Bàn lớn hoặc trải ra sàn, lính cao khoảng 6 cm'],
}
const LEVEL: Record<Level, [string, string]> = {
  de: ['Dễ', 'Máy nghĩ chậm và kiếm ít vàng hơn bạn'],
  vua: ['Vừa', 'Máy biết chọn quân khắc quân của bạn, đôi lúc'],
  kho: ['Khó', 'Máy phản ứng nhanh, bắn nỏ chuẩn. Cần đủ thợ mỏ và chọn đúng quân'],
}

const STEPS = [
  'Đặt tờ giấy nằm phẳng giữa bàn, dọc theo chỗ bạn đứng. Sân trải sang hai bên trái và phải của tờ giấy',
  'Bấm vào trận, hướng máy vào tờ giấy rồi đưa máy qua lại cho đầy thanh quét',
  'Mua thợ mỏ để có nhiều vàng hơn, mua lính để đánh. Lính kiếm thắng lính cung, lính cung thắng khổng lồ, khổng lồ thắng lính kiếm',
  'Ra lệnh cho cả đội: Thủ là lùi về thành, Giữ là đứng giữa sân nhà, Tấn công là tràn lên phá thành',
  'Ngắm vòng tròn vào lính địch rồi bấm Bắn, giữ nút để bắn liên tục. Đi vòng quanh bàn hoặc cúi xuống để ngắm cho dễ',
  'Phá sập thành địch là thắng. Sau 6 phút cả hai thành tự sập dần, nên đừng thủ mãi',
]

const alone = () => new War(loadTaste())
const together = (seat: Seat, name: string): War => enterWar(seat, name, loadTaste())

export default function ChienTranhPage() {
  const lobby = useLobby('chien-tranh', alone, together)
  const { play: war, seat, invited } = lobby
  const [playing, setPlaying] = useState(false)

  const start = async () => {
    wake()
    await prepare()
    setPlaying(true)
  }

  const guest = !!seat && !seat.host
  const inside = war?.line === 'live' || war?.line === 'lost'
  const friends = !seat && (
    <TogetherPanel lobby={lobby} title="Đấu với bạn" text="Hai người, hai điện thoại, cùng quét một tờ giấy trên bàn. Chủ phòng ở thành cam, khách ở thành xanh." create="Tạo phòng đấu" alone="Không, tôi muốn đấu với máy" />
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
          <PaperPanel title="1. Tờ giấy định vị" where="bàn" text={seat ? 'Hai người dùng chung một tờ đang nằm trên bàn. Chưa có thì in khổ A4, tỉ lệ 100%.' : 'Cùng tờ giấy với Xây Nhà. In khổ A4, tỉ lệ 100%, đặt giữa bàn.'} />

          {!guest && !invited && (
            <Panel title="2. Sân đấu">
              <div className="space-y-4">
                <div>
                  <p className="mb-1.5 text-sm text-fg/80">Chiều dài sân</p>
                  <Switch label="Chiều dài sân" value={String(war.length)} options={LENGTHS.map((l) => [String(l), LENGTH[l][0]] as const)} onChange={(v) => war.setTaste({ length: LENGTHS.find((l) => String(l) === v) })} />
                  <p className="mt-2 text-sm text-fg/80">{LENGTH[war.length][1]}</p>
                </div>
                {!seat && (
                  <div>
                    <p className="mb-1.5 text-sm text-fg/80">Máy chơi</p>
                    <Switch label="Máy chơi" value={war.level} options={LEVELS.map((l) => [l, LEVEL[l][0]] as const)} onChange={(level) => war.setTaste({ level })} />
                    <p className="mt-2 text-sm text-fg/80">{LEVEL[war.level][1]}</p>
                  </div>
                )}
              </div>
            </Panel>
          )}

          {!invited && (
            <Panel title={guest ? '2. Vào trận' : '3. Vào trận'}>
              <div className="space-y-2.5">
                <button type="button" disabled={!!seat && !inside} onClick={() => void start()} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{seat ? 'Vào trận' : 'Đấu với máy'}</button>
                <p className="text-sm text-fg/80">Cất ly nước và đồ dễ vỡ khỏi bàn, vì lính ảo che mất đồ thật trên màn hình.</p>
              </div>
            </Panel>
          )}

          {!invited && friends}
          <StepsPanel steps={STEPS} />
          <Credits sent="Khi đấu hai người, các máy chỉ gửi nhau tên, lệnh và vị trí lính." />
        </div>
      )}
      {playing && war && <Stage war={war} onExit={() => setPlaying(false)} />}
    </ToolShell>
  )
}
