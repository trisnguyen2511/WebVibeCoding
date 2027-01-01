'use client'
import { matPdf, matRects, PAGE_MM } from '@/lib/games/ar/mat'
import { saveFile } from '@/lib/save-file'

/** The sheet as a picture, the same rectangles the PDF prints. */
export function Paper({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${PAGE_MM.w} ${PAGE_MM.h}`} className={className} role="img" aria-label="Tờ giấy định vị" shapeRendering="crispEdges">
      <rect width={PAGE_MM.w} height={PAGE_MM.h} fill="#FFFFFF" />
      {matRects().map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h + 0.05} fill="#000000" />)}
    </svg>
  )
}

export const savePaper = () => saveFile(new File([matPdf()], 'giay-dinh-vi-ar.pdf', { type: 'application/pdf' }))
