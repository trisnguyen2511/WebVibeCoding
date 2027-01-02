'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { Clay } from '@/components/games/ar/clay'
import { ToolShell } from '@/components/tool-shell'
import { Field, FIELD, Panel, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { Credits, PaperPanel, PhonePanel, prepare, RoomPanel, StepsPanel, TogetherPanel, useLobby } from '@/components/games/ar/lobby'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { loadCount, loadMessage, MESSAGE_MAX, saveMessage, tidyMessage, wordsOf, type Size } from '@/lib/games/ar/fireworks'
import { enterParty, HostParty, NoParty, type Party } from '@/lib/games/ar/fireworks-room'
import type { Seat } from '@/lib/games/ar/seat'
import { useWakeLock } from '@/lib/use-wake-lock'
import { wake } from '@/lib/games/ar/war-sound'

const Stage = dynamic(() => import('@/components/games/ar/fireworks-stage').then((m) => m.FireworksStage), { ssr: false })

const SIZE: Record<Size, [string, string]> = {
  ban: ['Trên bàn', 'Nổ cao nửa mét, ngồi yên một chỗ mà xem'],
  phong: ['Trong phòng', 'Nổ ngang tầm mắt, cao khoảng 1,7 mét'],
  troi: ['Ngoài trời', 'Nổ cao 9 mét, ngước máy lên trời. Hợp với sân rộng'],
}
const WISHES = ['Chúc mừng năm mới 2027', 'Chúc mừng sinh nhật', 'Cảm ơn bạn', 'Nhớ bạn quá']
const STEPS = [
  'Quét tờ giấy một lần, hoặc bấm "Không có tờ giấy" rồi nhắm vào sàn',
  'Chạm vào đâu trên trời thì pháo nổ ở đó, giữ ngón tay để bắn liên tục. Chạm xuống sàn thì pháo bay lên từ chỗ ấy',
  'Bấm Trình diễn để xem cả màn, lời chúc của bạn nở thành chữ ở giữa',
  'Bấm 3·2·1 để đếm ngược rồi nổ cả trời. Trong Tuỳ chọn có hẹn đếm ngược đúng 0 giờ',
  'Giữ nút 📷 để quay video gửi bạn bè',
]

const alone = (): Party => new NoParty()
const together = (seat: Seat, name: string): Party => enterParty(seat, name, 'phong')

export default function PhaoHoaPage() {
  const lobby = useLobby('phao-hoa', alone, together)
  const { play: party, seat, invited } = lobby
  const guest = !!seat && !seat.host
  const [ready, setReady] = useState(false)
  const [message, setMessage] = useState('')
  const [size, setSize] = useState<Size>('phong')
  const [count, setCount] = useState(0)
  const [gift, setGift] = useState<string | null>(null)
  const [playing, setPlaying] = useState<{ show: boolean } | null>(null)
  const { copied, copy } = useCopyToClipboard()
  useWakeLock(!!playing)
  useEffect(() => {
    setMessage(loadMessage() || WISHES[0])
    setCount(loadCount())
    setGift(tidyMessage(new URLSearchParams(window.location.search).get('loi')).trim() || null)
    setReady(true)
  }, [])
  // Read only once the stage is gone: it writes down the last few as it goes.
  useEffect(() => { if (!playing) setCount(loadCount()) }, [playing])
  const write = (m: string) => { setMessage(tidyMessage(m)); saveMessage(tidyMessage(m).trim()) }
  const start = async (show: boolean, text = message) => {
    wake()
    await prepare()
    if (!party) return
    party.sky.clear()
    party.sky.message = text.trim() || WISHES[0]
    setPlaying({ show })
  }
  const exit = useCallback(() => {
    party?.sky.clear()
    setPlaying(null)
    setMessage((m) => loadMessage() || m)
  }, [party])
  // A room opened after the size was chosen starts at that size.
  useEffect(() => { if (party instanceof HostParty) party.resize(size) }, [party, size])
  const noGift = () => {
    setGift(null)
    window.history.replaceState(null, '', window.location.pathname)
  }
  const send = async () => {
    const url = `${window.location.origin}/tools/games/ar/phao-hoa?loi=${encodeURIComponent(message.trim())}`
    if (navigator.share) await navigator.share({ title: 'Pháo Hoa Quanh Phòng', text: 'Có một màn pháo hoa gửi tới phòng bạn', url }).catch(() => undefined)
    else copy(url)
  }
  const words = wordsOf(message)
  const shown = guest && party ? party.size : size
  const lost = !!seat && party?.line !== 'live'
  const friends = <TogetherPanel lobby={lobby} title="Bắn cùng bạn bè" text="Tới sáu người, mỗi người một máy, cùng quét một tờ giấy. Ai bắn quả nào cả phòng đều thấy nổ đúng chỗ đó." create="Tạo phòng pháo hoa" alone="Không, tôi muốn bắn một mình" />
  return (
    <Clay>
      <ToolShell name="Pháo Hoa Quanh Phòng" icon="🎆" description="Bắn pháo hoa ngay trong phòng, lời chúc của bạn nở thành chữ trên trời">
        {!ready ? <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" /> : (
          <div className="space-y-4">
            <PhonePanel />
            {invited && friends}
            {party && seat && <RoomPanel lobby={lobby} title="Phòng pháo hoa" game="phao-hoa" gameName="Pháo Hoa Quanh Phòng" call={(code) => `Vào phòng ${code} bắn pháo hoa với mình`} over="Chủ phòng đã đóng phòng." full="Phòng đã đủ sáu người." hostNote="Giữ máy này mở trong lúc chơi: pháo của mọi người đi qua máy của bạn." />}
            {gift && !seat && (
              <Panel title="Có người gửi bạn một màn pháo hoa">
                <p className="text-sm text-fg/80">Trong màn pháo hoa có một lời nhắn. Tắt bớt đèn, mở lên xem nhé.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={`${PRIMARY} min-h-[52px] flex-1 text-base`} onClick={() => { noGift(); void start(true, gift) }}>Xem pháo hoa</button>
                  <button type="button" className={SECONDARY} onClick={noGift}>Để sau</button>
                </div>
              </Panel>
            )}
            <Panel title="1. Lời chúc" aside={count > 0 ? <span className="font-mono text-sm text-fg">{count} quả đã bắn</span> : undefined}>
              <Field label="Nở thành chữ trên trời">
                <input className={FIELD} value={message} maxLength={MESSAGE_MAX} onChange={(e) => write(e.target.value)} placeholder={WISHES[0]} enterKeyHint="done" />
              </Field>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Lời chúc gợi ý">
                {WISHES.map((w) => <button key={w} type="button" aria-pressed={message.trim() === w} onClick={() => write(w)} className={`min-h-[44px] rounded-xl border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${message.trim() === w ? 'border-accent bg-accent/15 font-semibold' : 'border-border bg-background'}`}>{w}</button>)}
              </div>
              {words.length > 1 && <p className="mt-2 text-sm text-fg/80">Nổ lần lượt: {words.map((w, i) => <span key={i}>{i > 0 && ' → '}<b className="font-mono text-fg">{w}</b></span>)}</p>}
            </Panel>
            <Panel title="2. Bắn ở đâu">
              {guest ? <p className="text-sm">Chủ phòng chọn: <b>{SIZE[shown][0]}</b></p> : <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label="Bắn ở đâu">
                {(Object.keys(SIZE) as Size[]).map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className={`min-h-[44px] rounded-lg text-sm transition-colors ${size === s ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg'}`}>{SIZE[s][0]}</button>)}
              </div>}
              <p className="mt-2 text-sm text-fg/80">{SIZE[shown][1]}</p>
              <div className="mt-4 space-y-2">
                {seat ? <button type="button" disabled={lost} onClick={() => void start(false)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>Vào bắn chung</button> : (
                  <>
                    <button type="button" onClick={() => void start(true)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>Xem màn trình diễn</button>
                    <button type="button" onClick={() => void start(false)} className={`${SECONDARY} min-h-[52px] w-full text-base`}>Tự tay bắn</button>
                  </>
                )}
                <button type="button" disabled={!message.trim()} onClick={() => void send()} className={`${SECONDARY} min-h-[52px] w-full text-base`}>{copied ? 'Đã chép link ✓' : 'Gửi màn này cho bạn bè'}</button>
              </div>
            </Panel>
            {!seat && !invited && friends}
            <PaperPanel title="Tờ giấy định vị" text="Cùng tờ giấy với các game AR khác. Không có cũng bắn được." />
            <StepsPanel steps={STEPS} />
            <Credits sent="Trong phòng chung, các máy chỉ gửi nhau tên và các quả pháo vừa bắn. Lời chúc bạn gửi nằm trong link, ai có link đều đọc được." />
          </div>
        )}
        {playing && party && <Stage party={party} size={shown} show={playing.show} onExit={exit} />}
      </ToolShell>
    </Clay>
  )
}
