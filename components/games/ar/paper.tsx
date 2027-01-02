'use client'
import { useEffect, useRef, useState } from 'react'
import { Portal } from '@/components/portal'
import { PRIMARY } from '@/components/tool-ui'
import { matPdf, matRects, PAGE_MM, SHEETS } from '@/lib/games/ar/mat'
import { saveFile } from '@/lib/save-file'
import { useWakeLock } from '@/lib/use-wake-lock'

/** A sheet as a picture, the same rectangles the PDF prints. `trim`: millimetres of white left off all around. */
export function Paper({ className, sheet = 0, trim = { x: 0, y: 0 }, width }: { className?: string; sheet?: number; trim?: { x: number; y: number }; width?: number }) {
  return (
    <svg viewBox={`${trim.x} ${trim.y} ${PAGE_MM.w - trim.x * 2} ${PAGE_MM.h - trim.y * 2}`} style={width ? { width } : undefined} className={className} role="img" aria-label="Tờ giấy định vị" shapeRendering="crispEdges">
      <rect width={PAGE_MM.w} height={PAGE_MM.h} fill="#FFFFFF" />
      {matRects(sheet).map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h + 0.05} fill="#000000" />)}
    </svg>
  )
}

export const savePaper = () => saveFile(new File([matPdf()], 'giay-dinh-vi-ar.pdf', { type: 'application/pdf' }))

const TRIM = { x: 14, y: 12.5 }
const WIDE = PAGE_MM.w - TRIM.x * 2
const TALL = PAGE_MM.h - TRIM.y * 2
const PHONE = 1
const TABLET = 2
/** Real millimetres in one CSS pixel. No browser tells, but devices of a kind hardly differ. */
const PHONE_MM = 0.166
const BIG_MM = 0.195

/** Which sheet goes on a screen with this much room (CSS pixels), how wide to draw it, and what part of its true size that is. */
export function sheetFor(w: number, h: number, phone: boolean): { sheet: number; width: number; part: number } {
  const room = Math.min(w / WIDE, h / TALL) // CSS pixels per millimetre of A4
  const mm = phone ? PHONE_MM : BIG_MM
  const of = (sheet: number) => (room * mm) / SHEETS[sheet].size
  const sheet = !phone && of(TABLET) > 0.85 ? TABLET : PHONE
  const part = Math.min(1, of(sheet))
  return { sheet, width: (WIDE * SHEETS[sheet].size * part) / mm, part }
}

/** The sheet on another device's screen, lying where the paper would: nobody touches it, so it must not fall asleep. */
export function PaperScreen({ close }: { close(): void }) {
  const [awake, setAwake] = useState(true)
  const [fit, setFit] = useState<ReturnType<typeof sheetFor> | null>(null)
  const room = useRef<HTMLDivElement>(null)
  useWakeLock(true, setAwake)
  useEffect(() => {
    const box = room.current
    if (!box) return
    const measure = () => setFit(sheetFor(box.clientWidth, box.clientHeight, Math.min(window.innerWidth, window.innerHeight) < 600))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    return () => watch.disconnect()
  }, [])
  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex flex-col items-center bg-white p-3 text-black landscape:max-lg:flex-row" data-testid="paper">
        <div ref={room} className="flex min-h-0 w-full min-w-0 flex-1 items-center justify-center self-stretch overflow-hidden">
          {fit && <Paper sheet={fit.sheet} trim={TRIM} width={fit.width} className="shrink-0" />}
        </div>
        <div className="flex w-full max-w-md items-center justify-between gap-3 pt-2 landscape:max-lg:w-64 landscape:max-lg:flex-col landscape:max-lg:items-start">
          <div className="space-y-1 text-sm">
            {fit && fit.part < 0.7
              ? <p className="font-semibold">Xoay dọc máy để tờ giấy đủ to.</p>
              : <p>Đặt máy nằm ngửa, đừng dời khi đang chơi. Sân vẫn to như dùng giấy A4.</p>}
            <p role="status" className={awake ? undefined : 'font-semibold'}>{awake ? 'Màn hình luôn sáng khi để trang này mở.' : 'Chạm vào màn hình một lần để nó không tự tắt. Vẫn còn dòng này thì vào Cài đặt, tắt tự động khoá và tiết kiệm pin.'}</p>
          </div>
          <button type="button" onClick={close} className={`${PRIMARY} shrink-0`}>Đóng</button>
        </div>
      </div>
    </Portal>
  )
}
