'use client'
// Web AR — a photo of the room with the game in it: the camera's picture and the game's, one on top of the other.
// It stays on this phone unless the player shares it.
import { useEffect, useMemo, useState } from 'react'
import { PRIMARY, SECONDARY } from '@/components/tool-ui'

/** Pixels on the long side: enough for any screen, small enough to send. */
const LONG = 1920

/** Has to run right after both have drawn, in the same turn: their pictures are gone afterwards. */
/** `dim`: 0..1, how much darker than it is the room looks in the game. */
export function compose(layers: readonly HTMLCanvasElement[], name: string, dim = 0): HTMLCanvasElement | null {
  const top = layers[layers.length - 1]
  const [w, h] = [top.clientWidth, top.clientHeight]
  if (!w || !h) return null
  const k = Math.min(LONG / Math.max(w, h), 3)
  const out = document.createElement('canvas')
  out.width = Math.round(w * k)
  out.height = Math.round(h * k)
  const g = out.getContext('2d')
  if (!g) return null
  layers.forEach((layer, i) => {
    g.drawImage(layer, 0, 0, out.width, out.height)
    if (i || !dim) return
    g.fillStyle = `rgba(4,6,24,${dim})`
    g.fillRect(0, 0, out.width, out.height)
  })
  const size = Math.round(out.width * 0.036)
  g.font = `600 ${size}px "Space Grotesk", sans-serif`
  g.textAlign = 'right'
  g.shadowColor = 'rgba(0,0,0,0.8)'
  g.shadowBlur = size * 0.5
  g.fillStyle = '#FAFAFA'
  g.fillText(name, out.width - size, out.height - size)
  return out
}

export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', 0.9))

export function PhotoSheet({ photo, name, onClose }: { photo: Blob; name: string; onClose: () => void }) {
  const url = useMemo(() => URL.createObjectURL(photo), [photo])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const [file] = useState(() => new File([photo], `${name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.jpg`, { type: 'image/jpeg' }))
  const shares = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/85 p-5" role="dialog" aria-modal="true" aria-label="Ảnh vừa chụp">
      {/* eslint-disable-next-line @next/next/no-img-element -- made on this phone a moment ago */}
      <img src={url} alt="Ảnh vừa chụp" className="min-h-0 max-w-full shrink rounded-2xl border border-white/25" style={{ maxHeight: '72%' }} />
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onClose} className={SECONDARY}>Chơi tiếp</button>
        <a href={url} download={file.name} className={`${SECONDARY} inline-flex items-center`}>Lưu ảnh</a>
        {shares && <button type="button" onClick={() => void navigator.share({ files: [file], title: name }).catch(() => undefined)} className={PRIMARY}>Chia sẻ</button>}
      </div>
      <p className="text-center text-xs text-white/70">Ảnh chỉ nằm trên máy này cho tới khi bạn gửi đi.</p>
    </div>
  )
}
