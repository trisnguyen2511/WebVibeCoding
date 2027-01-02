'use client'
// Looking for the sheet, the way one scans a QR code: a frame to put it in, an outline that snaps onto it, and a word
// about what is wrong when it takes long.
import { useEffect, useState } from 'react'
import { FOCUS } from '@/components/tool-ui'
import type { Hud } from './camera'

const SNAG = {
  dark: ['💡', 'Hơi tối quá', 'Bật thêm đèn, hoặc xoay người để bóng bạn không che tờ giấy.'],
  far: ['🔍', 'Lại gần thêm chút nữa', 'Tờ giấy nên to khoảng bằng khung.'],
  part: ['📄', 'Cho cả tờ giấy vào khung', 'Đừng để tay, ly hay mép màn hình che mất các ô đen.'],
} as const
/** Ms without the sheet before anything more than "put it in the frame" is said. */
const SLOW = 9000

export function ScanGuide({ hud: { page, snag, scan, sheetSeen }, friends, onFree }: { hud: Hud; friends?: boolean; onFree: () => void }) {
  const [slow, setSlow] = useState(false)
  const [stuck, setStuck] = useState<keyof typeof SNAG | null>(null)
  useEffect(() => {
    if (sheetSeen) return
    const timer = setTimeout(() => setSlow(true), SLOW)
    return () => clearTimeout(timer)
  }, [sheetSeen])
  // One bad picture is no reason to say anything.
  useEffect(() => {
    const timer = setTimeout(() => setStuck(sheetSeen ? null : snag), snag && !sheetSeen ? 700 : 300)
    return () => clearTimeout(timer)
  }, [snag, sheetSeen])
  useEffect(() => { if (sheetSeen) navigator.vibrate?.(20) }, [sheetSeen])

  const [icon, title, text] = sheetSeen ? ['✅', 'Thấy tờ giấy rồi, giữ yên', 'Sân hiện ra ngay đây.']
    : stuck ? SNAG[stuck]
    : slow ? ['📄', 'Vẫn chưa thấy tờ giấy', 'Đặt tờ giấy nằm phẳng, đủ sáng, nhìn từ cách khoảng nửa mét. Tờ giấy trên màn hình thì vặn sáng lên.']
    : ['📄', 'Đưa tờ giấy vào khung', 'Chỉ cần thấy cả tờ giấy trong hình, không phải đi qua đi lại.']
  const line = page?.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ')
  return (
    <div data-testid="scan-guide">
      {line && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon points={line} className="fill-accent/30 stroke-white" strokeWidth={4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center gap-4 p-4 pt-20 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:pl-20 [@media(max-height:500px)]:pt-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <div className="flex min-h-0 w-full flex-1 items-center justify-center self-stretch">
          <div aria-hidden className={`relative aspect-[210/297] h-full max-h-[22rem] transition-opacity motion-reduce:transition-none ${line ? 'opacity-0' : ''}`}>
            {['left-0 top-0 rounded-tl-2xl border-l-4 border-t-4', 'right-0 top-0 rounded-tr-2xl border-r-4 border-t-4', 'bottom-0 left-0 rounded-bl-2xl border-b-4 border-l-4', 'bottom-0 right-0 rounded-br-2xl border-b-4 border-r-4'].map((c) => <span key={c} className={`absolute h-12 w-12 border-white ${c}`} />)}
            <span className="absolute inset-6 animate-pulse rounded-lg border-2 border-dashed border-white/50 motion-reduce:animate-none" />
          </div>
        </div>
        <div className="pointer-events-auto w-full max-w-md shrink-0 rounded-2xl bg-black/75 p-4 text-center [@media(max-height:500px)]:max-w-[19rem]">
          <div role="status">
            <p className="font-display text-lg font-semibold"><span aria-hidden>{icon}</span> {title}</p>
            <p className="mt-1 text-sm text-white/80">{text}</p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Tiến độ quét" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(scan * 100)}>
            <div className="h-full rounded-full bg-accent-soft transition-[width] motion-reduce:transition-none" style={{ width: `${scan * 100}%` }} />
          </div>
          {!sheetSeen && <button type="button" onClick={onFree} className={`mt-3 min-h-[44px] w-full rounded-xl border border-white/30 px-3 text-sm font-semibold ${FOCUS}`}>{friends ? 'Không có tờ giấy? Chỉ hợp khi ở xa nhau' : 'Không có tờ giấy? Chơi luôn'}</button>}
        </div>
      </div>
    </div>
  )
}
