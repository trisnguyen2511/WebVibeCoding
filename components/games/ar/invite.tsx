'use client'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { online } from '@/lib/games/ar/seat'

/** `game`: its slug; `text`: what the friend reads next to the link. */
export function Invite({ code, game, title, text }: { code: string; game: string; title: string; text: string }) {
  const [url, setUrl] = useState('')
  const { copied, copy } = useCopyToClipboard()
  useEffect(() => setUrl(`${window.location.origin}/tools/games/ar/${game}?phong=${code}`), [code, game])
  const share = () => {
    if (navigator.share) void navigator.share({ title, text, url }).catch(() => undefined)
    else copy(url)
  }
  return (
    <>
      <div className="flex items-center gap-4">
        <div className="h-28 w-28 shrink-0 rounded-xl bg-white p-2">{url && <QRCodeSVG value={url} className="h-full w-full" bgColor="#FFFFFF" fgColor="#08080E" />}</div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-fg/70">Mã phòng</p>
          <p className="font-mono text-3xl font-bold tracking-widest text-fg" data-testid="room-code">{code}</p>
          <button type="button" onClick={share} className={`${SECONDARY} mt-2`}>{copied ? 'Đã chép link ✓' : 'Gửi link mời'}</button>
        </div>
      </div>
      {!online && <p className="mt-3 text-sm text-fg/70">Bản chạy thử chưa nối mạng: chỉ các tab trong cùng trình duyệt này thấy nhau.</p>}
    </>
  )
}
