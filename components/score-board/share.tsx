'use client'
import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { Rounds } from '@/components/score-board/rounds'
import { PRIMARY, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { boardText, type ScoreBoard } from '@/lib/score-board'
import { SHARE_PARAM, encodeResult, type SharedResult } from '@/lib/score-share'
import { formatMoney } from '@/lib/split-bill'

/** Phones open the share sheet, computers copy the link. The link itself holds the whole result. */
export function ShareResult({ board, skipped = 0, link, className }: { board: ScoreBoard; skipped?: number; link?: string; className: string }) {
  const { copied, copy } = useCopyToClipboard(2500)
  async function share() {
    const url = link ?? `${window.location.origin}${window.location.pathname}?${SHARE_PARAM}=${encodeResult(board, Date.now())}`
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: `Kết quả ${board.name}`, text: boardText(board, formatMoney, skipped), url })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    await copy(url)
  }
  return <button type="button" onClick={() => void share()} className={className}><Share2 size={16} aria-hidden="true" /><span aria-live="polite">{copied ? 'Đã copy link' : 'Chia sẻ'}</span></button>
}

/** What opens from a shared link: the result, read only, before anything of this phone's own. */
export function SharedView({ result, link, onKeep, onClose }: { result: SharedResult; link: string; onKeep: () => boolean; onClose: () => void }) {
  const { board, at, skipped } = result
  const [full, setFull] = useState(false)
  return (
    <div className="mx-auto max-w-2xl px-4 py-5">
      <div className="mb-4">
        <h2 className="break-words font-display text-2xl font-semibold text-fg">{board.name}</h2>
        <p className="mt-1 text-sm text-fg/70">Kết quả được chia sẻ lúc {new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric', year: 'numeric' })}</p>
      </div>
      <Rounds board={board} skipped={skipped} link={link} />
      {skipped > 0 && <p className="mt-3 text-xs text-fg/60">Ván dài nên {skipped} ván đầu được cộng chung vào dòng Trước đó, tổng điểm vẫn đủ.</p>}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setFull(!onKeep())} className={PRIMARY}>Chơi tiếp trên máy này</button>
        <button type="button" onClick={onClose} className={SECONDARY}>Về bàn của tôi</button>
        {full && <p role="alert" className="text-sm text-red-400 [[data-theme=light]_&]:text-red-700">Máy này đã đủ số bàn, xóa bớt một bàn rồi mở lại link.</p>}
      </div>
    </div>
  )
}
