'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { Clay } from '@/components/games/ar/clay'
import { ToolShell } from '@/components/tool-shell'
import { Panel, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { DominoMap } from '@/components/games/ar/domino-map'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import { useNewDay } from '@/components/games/ar/use-new-day'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { useWakeLock } from '@/lib/use-wake-lock'
import { dayOf } from '@/lib/games/ar/daily'
import type { Piece } from '@/lib/games/ar/domino'
import { dailyPuzzle } from '@/lib/games/ar/domino-daily'
import { fromCode, isOpen, loadFell, loadLayout, loadSize, loadStars, nextLevel, saveLayout, saveSize, toCode, type Stars } from '@/lib/games/ar/domino-keep'
import { LEVELS, type Level } from '@/lib/games/ar/domino-levels'
import { enterFloor, HostFloor, NoFriends, type Floor } from '@/lib/games/ar/domino-room'
import { TUNES } from '@/lib/games/ar/domino-tunes'
import { Yard, type Size } from '@/lib/games/ar/domino-yard'
import type { Seat } from '@/lib/games/ar/seat'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/domino-stage').then((m) => m.DominoStage), { ssr: false })

const SIZE: Record<Size, [string, string]> = {
  ban: ['Trên bàn', 'Quân cao 5 cm như domino thật, vừa một mặt bàn'],
  san: ['Trên sàn', 'Quân cao 13 cm, đi vài bước là rải được cả vòng quanh ghế'],
  lon: ['Khổng lồ', 'Quân cao 34 cm, chạy khắp phòng hoặc ngoài sân'],
}
const STEPS = [
  'Đặt tờ giấy lên bàn hoặc sàn, quét một lần. Không có giấy thì bấm "Không có tờ giấy"',
  'Vuốt ngón tay trên sàn để rải. Giữ yên ngón tay rồi đi quanh phòng, domino mọc theo chỗ bạn nhìn',
  'Vuốt bắt đầu từ quân cuối để nối dài, từ giữa hàng để rẽ nhánh',
  'Bấm Đẩy: quân có mũi tên trắng đổ trước. Đổ dở thì bấm Dựng lại rồi nối chỗ hở',
  'Thử thách: rung hết chuông, đừng làm vỡ bình hoa. Dùng càng ít quân càng nhiều sao',
]
const CARD = 'rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
type Loose = Omit<Piece, 'id'>[]
const alone = (): Floor => new NoFriends()
const together = (seat: Seat, name: string): Floor => enterFloor(seat, name, loadSize(), seat.host ? loadLayout() : [])

export default function DominoPage() {
  const lobby = useLobby('domino', alone, together)
  const { play: floor, seat, invited } = lobby
  const guest = !!seat && !seat.host
  const [known, setKnown] = useState<{ stars: Stars; fell: number; mine: Loose } | null>(null)
  const [level, setLevel] = useState<Level | null>(null)
  const [today, setToday] = useState<Level | null>(null)
  const [size, setSize] = useState<Size>('ban')
  const pickSize = (s: Size) => { setSize(s); saveSize(s); if (floor instanceof HostFloor) floor.resize(s) }
  const [tune, setTune] = useState(TUNES[1])
  const [yard, setYard] = useState<Yard | null>(null)
  const [gift, setGift] = useState<Loose | null>(null)
  const { copied, copy } = useCopyToClipboard()
  useWakeLock(!!yard)
  const look = useCallback(() => setKnown({ stars: loadStars(true), fell: loadFell(), mine: loadLayout() }), [])
  useEffect(() => {
    look()
    setSize(loadSize())
    const asked = new URLSearchParams(window.location.search)
    const puzzle = dailyPuzzle(dayOf())
    setToday(puzzle)
    if (asked.has('ngay')) setLevel(puzzle)
    setGift(fromCode(asked.get('hang')))
  }, [look])

  useNewDay(!yard, () => {
    const puzzle = dailyPuzzle(dayOf())
    if (level && level === today) setLevel(puzzle)
    setToday(puzzle)
  })

  // What friends build on the host's floor is the host's to keep.
  const keep = useCallback((y: Yard | null) => { if (y && !y.level && !guest) saveLayout(y.pieces) }, [guest])
  const start = async (pieces: Loose | null) => {
    wake()
    await prepare()
    setYard(seat && floor ? floor.yard : new Yard(level && !pieces ? level : null, pieces ?? known?.mine))
  }
  const exit = useCallback(() => {
    keep(yard)
    setYard(null)
    look()
  }, [yard, look, keep])
  // The phone may close the page at any moment.
  useEffect(() => {
    if (!yard) return
    const put = () => keep(yard)
    window.addEventListener('pagehide', put)
    return () => window.removeEventListener('pagehide', put)
  }, [yard, keep])

  // In a room the floor goes on growing while the host is out of the camera, and outlives it: written down now and then, and at the end.
  const host = !!seat?.host
  useEffect(() => {
    if (!floor || !host) return
    const put = () => saveLayout(floor.yard.pieces)
    const timer = setInterval(put, 5000)
    window.addEventListener('pagehide', put)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pagehide', put)
      put()
      look()
    }
  }, [floor, host, look])

  const at = level && !seat ? LEVELS.indexOf(level) : -1
  const next = () => {
    const to = LEVELS[at + 1]
    setLevel(to)
    setYard(new Yard(to))
  }
  const noGift = () => {
    setGift(null)
    window.history.replaceState(null, '', window.location.pathname)
  }
  const send = async () => {
    if (!known) return
    const url = `${window.location.origin}/tools/games/ar/domino?hang=${toCode(known.mine)}`
    if (navigator.share) await navigator.share({ title: 'Domino Quanh Phòng', text: `Đẩy thử hàng ${known.mine.length} quân domino mình xếp`, url }).catch(() => undefined)
    else copy(url)
  }
  const shownSize = guest && floor ? floor.size : size
  const friends = <TogetherPanel lobby={lobby} title="Xếp cùng bạn bè" text="Tới sáu người, mỗi người một máy, cùng quét một tờ giấy. Rải cùng lúc, mỗi người một màu, rồi một người đẩy cho tất cả cùng xem." create="Tạo phòng domino" alone="Không, tôi muốn xếp một mình" />
  return (
    <Clay>
      <ToolShell name="Domino Quanh Phòng" icon="🎲" description="Rải domino khắp phòng bằng một ngón tay, đẩy một cái cho đổ hết theo điệu nhạc">
        {!known ? <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" /> : (
          <div className="space-y-4">
            <PhonePanel />
            {invited && friends}
            {floor && seat && <RoomPanel lobby={lobby} title="Phòng domino" game="domino" gameName="Domino Quanh Phòng" call={(code) => `Vào phòng ${code} xếp domino với mình`} over="Chủ phòng đã đóng phòng." full="Phòng đã đủ sáu người." hostNote="Giữ máy này mở trong lúc chơi: hàng domino của cả phòng nằm trên máy của bạn." battle />}
            {gift && !seat && (
              <Panel title="Bạn bè gửi bạn một hàng domino">
                <div className="flex items-center gap-4">
                  <DominoMap pieces={gift} className="h-36 w-32 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-sm"><span className="font-mono">{gift.length}</span> quân{gift.some((p) => p.secret) && ', có hình giấu bên trong. Đổ xuống mới thấy'}</p>
                    <button type="button" className={`${PRIMARY} w-full`} onClick={() => { setLevel(null); noGift(); void start(gift) }}>Dựng lên rồi đẩy</button>
                    <button type="button" className={`${SECONDARY} w-full`} onClick={noGift}>Để sau</button>
                  </div>
                </div>
                {known.mine.length > 0 && <p className="mt-3 text-sm text-fg/80">Nó sẽ thay hàng {known.mine.length} quân bạn đang xếp.</p>}
              </Panel>
            )}
            <PaperPanel title="1. Tờ giấy định vị" text="Cùng tờ giấy với các game AR khác. In khổ A4, tỉ lệ 100%." />
            <Panel title={seat ? '2. Xếp chung' : '2. Chơi gì'}>
              <div className="space-y-4">
                {seat && <p className="text-sm text-fg/80">Cùng quét một tờ giấy rồi ai cũng rải được. Ai bấm Đẩy thì hàng đổ trên mọi máy. {guest ? <>Chủ phòng chọn cỡ <b className="text-fg">{SIZE[shownSize][0].toLowerCase()}</b>: {SIZE[shownSize][1].toLowerCase()}.</> : 'Hàng bạn đang xếp dở cũng vào phòng luôn.'}</p>}
                {!seat && <>
                <button type="button" aria-pressed={!level} onClick={() => setLevel(null)} className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${CARD} ${!level ? 'border-accent bg-accent/15' : 'border-border bg-background'}`}>
                  <span><span className="block font-semibold">🎨 Xếp tự do</span><span className="block text-sm text-fg/80">{known.mine.length ? `Đang có ${known.mine.length} quân, vào là xếp tiếp` : 'Tới 400 quân, xếp được tên bạn, mặt cười, trái tim'}</span></span>
                  <span className="shrink-0 text-right text-xs text-fg/75">Kỷ lục<span className="block font-mono text-base font-bold text-fg">{known.fell}</span></span>
                </button>
                {today && (
                  <button type="button" aria-pressed={level === today} onClick={() => setLevel(today)} className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${CARD} ${level === today ? 'border-accent bg-accent/15' : 'border-border bg-background'}`}>
                    <span><span className="block font-semibold">📅 Thử thách hôm nay</span><span className="block text-sm text-fg/80">{today.name}. Mỗi ngày một bài mới, ai cũng giống nhau</span></span>
                    <span className="shrink-0 text-sm" aria-label={`${known.stars[today.id] ?? 0} trên 3 sao`}><span aria-hidden>{'★'.repeat(known.stars[today.id] ?? 0) || 'Chưa giải'}</span></span>
                  </button>
                )}
                <div>
                  <p className="mb-2 text-sm text-fg/80">Thử thách rung chuông</p>
                  <div className="grid grid-cols-5 gap-2" role="group" aria-label="Chọn thử thách">
                    {LEVELS.map((l, i) => {
                      const open = isOpen(i, known.stars)
                      const got = known.stars[l.id] ?? 0
                      return (
                        <button key={l.id} type="button" disabled={!open} aria-pressed={l === level} aria-label={`Thử thách ${i + 1}: ${l.name}, ${open ? `${got} trên 3 sao` : 'chưa mở'}`} onClick={() => setLevel(l)} className={`flex min-h-[60px] flex-col items-center justify-center ${CARD} ${l === level ? 'border-accent bg-accent/15' : 'border-border bg-background'} ${open ? '' : 'opacity-45'}`}>
                          <span aria-hidden className="font-mono text-lg font-bold">{open ? i + 1 : '🔒'}</span>
                          <span aria-hidden className="h-4 text-[11px] leading-4">{'★'.repeat(got)}</span>
                        </button>
                      )
                    })}
                  </div>
                  {level && at >= 0 && <p className="mt-3 text-sm text-fg/80"><b className="text-fg">{level.name}.</b> {level.text}</p>}
                </div>
                </>}
                {!guest && <div>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label="Cỡ quân">
                    {(Object.keys(SIZE) as Size[]).map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => pickSize(s)} className={`min-h-[44px] rounded-lg text-sm transition-colors ${size === s ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg'}`}>{SIZE[s][0]}</button>)}
                  </div>
                  <p className="mt-2 text-sm text-fg/80">{SIZE[size][1]}</p>
                </div>}
                <div>
                  <p className="mb-2 text-sm text-fg/80">Mỗi quân đổ là một nốt nhạc</p>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Bài nhạc">
                    {TUNES.map((t) => <button key={t.id} type="button" aria-pressed={tune === t} onClick={() => setTune(t)} className={`min-h-[44px] px-3 text-sm ${CARD} ${tune === t ? 'border-accent bg-accent/15 font-semibold' : 'border-border bg-background'}`}><span aria-hidden className="mr-1.5">{t.icon}</span>{t.name}</button>)}
                  </div>
                </div>
                <button type="button" disabled={!!seat && floor?.line !== 'live'} onClick={() => void start(null)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{seat ? 'Vào xếp chung' : level ? at >= 0 ? `Vào thử thách ${at + 1}` : 'Vào thử thách hôm nay' : 'Bắt đầu xếp'}</button>
                {!seat && !level && !Object.keys(known.stars).length && <button type="button" onClick={() => setLevel(nextLevel(known.stars))} className={`${SECONDARY} w-full`}>Lần đầu chơi? Thử thách 1 dễ lắm</button>}
              </div>
            </Panel>
            {!seat && !invited && friends}
            {known.mine.length > 0 && !guest && (
              <Panel title="Hàng domino của bạn">
                <div className="flex items-center gap-4">
                  <DominoMap pieces={known.mine} className="h-36 w-32 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-sm text-fg/80">Bạn bè mở link là thấy đúng hàng này ở phòng mình, kể cả quả bóng và cái chuông.</p>
                    <button type="button" onClick={() => void send()} className={`${SECONDARY} w-full`}>{copied ? 'Đã chép link ✓' : 'Gửi cho bạn bè'}</button>
                  </div>
                </div>
              </Panel>
            )}
            <StepsPanel steps={STEPS} />
            <Credits sent="Trong phòng chung, các máy chỉ gửi nhau tên, các quân domino và chỗ ngón tay đang chạm. Hàng domino bạn gửi nằm hết trong link, không lưu ở đâu khác." />
          </div>
        )}
        {yard && <Stage yard={yard} floor={seat ? floor ?? undefined : undefined} size={shownSize} tune={tune} onExit={exit} onNext={at >= 0 && LEVELS[at + 1] ? next : null} />}
      </ToolShell>
    </Clay>
  )
}
