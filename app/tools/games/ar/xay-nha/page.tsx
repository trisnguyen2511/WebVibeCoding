'use client'
import dynamic from 'next/dynamic'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { Portal } from '@/components/portal'
import { ToolShell } from '@/components/tool-shell'
import { Panel, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { Paper, savePaper } from '@/components/games/ar/paper'
import { askMotion, loadEngine } from '@/lib/games/ar/engine'
import { load, roofless, save, SIZES, type Saved, type Size } from '@/lib/games/ar/world'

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
  'Đi vòng quanh nhà, nhìn lên xây nóc, rồi quay lại nhìn tờ giấy để xem nhà lệch bao nhiêu',
]

export default function XayNhaPage() {
  const [saved, setSaved] = useState<Saved | null>(null)
  const [playing, setPlaying] = useState(false)
  const [showPaper, setShowPaper] = useState(false)
  const [phone, setPhone] = useState(true)
  const [here, setHere] = useState('')

  useEffect(() => {
    setSaved(load())
    setPhone(window.matchMedia('(pointer: coarse)').matches)
    setHere(window.location.origin + window.location.pathname)
  }, [])

  const start = async (withHouse: boolean) => {
    // First of all, while still inside the tap: iPhones refuse to ask later. The engine explains what is missing.
    const asked = askMotion()
    loadEngine().catch(() => undefined)
    await asked
    if (withHouse && saved) setSaved({ ...saved, blocks: roofless() })
    setPlaying(true)
  }
  const pickSize = (size: Size) => {
    if (!saved) return
    setSaved({ ...saved, size })
    save({ ...saved, size })
  }

  const count = saved?.blocks.size ?? 0
  return (
    <ToolShell name="Xây Nhà Quanh Mình" icon="🏠" description="Xây nhà khối ngay trên sàn phòng bạn rồi đi vòng quanh">
      {!saved ? (
        <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" />
      ) : (
        <div className="space-y-4">
          {!phone && (
            <Panel title="Mở trên điện thoại để chơi">
              <div className="flex items-center gap-4">
                <div className="h-28 w-28 shrink-0 rounded-xl bg-white p-2">{here && <QRCodeSVG value={here} className="h-full w-full" bgColor="#FFFFFF" fgColor="#08080E" />}</div>
                <p className="text-sm text-fg/80">Game cần camera sau và cảm biến chuyển động. Quét mã bằng iPhone (Safari) hoặc Android (Chrome). Ở máy này bạn in tờ giấy được.</p>
              </div>
            </Panel>
          )}

          <Panel title="1. Tờ giấy định vị">
            <div className="flex items-start gap-4">
              <Paper className="w-24 shrink-0 rounded-md border border-border" />
              <div className="min-w-0 flex-1 space-y-3">
                <p className="text-sm text-fg/80">In khổ A4, tỉ lệ 100%, đặt giữa sàn. Chỉ cần nhìn kỹ một lần lúc đầu.</p>
                <button type="button" onClick={() => void savePaper()} className={SECONDARY}>Tải PDF để in</button>
                <button type="button" onClick={() => setShowPaper(true)} className="block min-h-[44px] text-left text-sm text-accent-soft underline underline-offset-4">Không có máy in? Hiện trên máy khác</button>
              </div>
            </div>
          </Panel>

          <Panel title="2. Cỡ khối">
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label="Cạnh một khối">
              {SIZES.map((s) => (
                <button key={s} type="button" aria-pressed={saved.size === s} onClick={() => pickSize(s)} className={`min-h-[44px] rounded-lg font-mono text-sm transition-colors ${saved.size === s ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg'}`}>{s === 1 ? '1 m' : `${s * 100} cm`}</button>
              ))}
            </div>
            <p className="mt-2.5 text-sm text-fg/80">{SIZE_HINT[saved.size]}</p>
          </Panel>

          <Panel title="3. Xây">
            <div className="space-y-2.5">
              {count > 0 && <button type="button" onClick={() => void start(false)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>Xây tiếp ({count} khối)</button>}
              <button type="button" onClick={() => void start(true)} className={`${count ? SECONDARY : PRIMARY} min-h-[52px] w-full text-base`}>{count ? 'Thay bằng nhà mẫu chưa nóc' : 'Bắt đầu với nhà mẫu chưa nóc'}</button>
              {!count && <button type="button" onClick={() => void start(false)} className={`${SECONDARY} min-h-[52px] w-full text-base`}>Bắt đầu từ sàn trống</button>}
              <p className="text-sm text-fg/80">Dọn chỗ trống và để ý xung quanh khi đi, vì khối ảo che mất đồ vật thật trên màn hình.</p>
            </div>
          </Panel>

          <Panel title="Cách chơi">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-fg/80 marker:font-mono marker:text-fg/60">
              {STEPS.map((s) => <li key={s}>{s}</li>)}
            </ol>
          </Panel>

          <p className="text-xs leading-relaxed text-fg/60">
            Hình camera chỉ xử lý trên máy bạn, không gửi đi đâu. Game dùng XR Engine do Niantic Spatial, Inc. phát triển. Copyright © 2026 Niantic Spatial, Inc. All rights reserved. Phần mềm này được dùng theo{' '}
            <a href="/noprecache/xr8/LICENSE" target="_blank" rel="noreferrer" className="underline underline-offset-2">XR Engine License Agreement</a>, cung cấp nguyên trạng, không kèm bảo đảm nào (mục 4 của thoả thuận).
          </p>
        </div>
      )}

      {playing && saved && <Stage size={saved.size} blocks={saved.blocks} onExit={() => { setPlaying(false); setSaved(load()) }} />}
      {showPaper && (
        <Portal>
          <div className="fixed inset-0 z-50 flex flex-col items-center bg-white p-3" data-testid="paper">
            <Paper className="min-h-0 w-full flex-1" />
            <div className="flex w-full max-w-md items-center justify-between gap-3 pt-2 text-black">
              <p className="text-sm">Đặt màn hình nằm ngửa trên sàn, chỉnh sáng vừa. Khối sẽ to nhỏ theo cỡ hình này.</p>
              <button type="button" onClick={() => setShowPaper(false)} className={`${PRIMARY} shrink-0`}>Đóng</button>
            </div>
          </div>
        </Portal>
      )}
    </ToolShell>
  )
}
