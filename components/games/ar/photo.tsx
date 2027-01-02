'use client'
// Web AR — a photo of the room with the game in it: the camera's picture and the game's, one on top of the other.
// It stays on this phone unless the player shares it.
import { useEffect, useMemo, useState } from 'react'
import { PRIMARY, SECONDARY } from '@/components/tool-ui'

/** Pixels on the long side: enough for any screen, small enough to send. */
const LONG = 1920

/** Has to run right after both have drawn, in the same turn: their pictures are gone afterwards. `dim`: 0..1, how much darker than it is the room looks in the game. */
export function compose(layers: readonly HTMLCanvasElement[], name: string, dim = 0): HTMLCanvasElement | null {
  const out = sheetFor(layers, LONG)
  const g = out?.getContext('2d')
  if (!out || !g) return null
  paint(out, g, layers, name, dim)
  return out
}

/** An empty picture, shaped like the screen. Even sides: films want them. */
export function sheetFor(layers: readonly HTMLCanvasElement[], long: number): HTMLCanvasElement | null {
  const top = layers[layers.length - 1]
  const [w, h] = [top.clientWidth, top.clientHeight]
  if (!w || !h) return null
  const k = Math.min(long / Math.max(w, h), 3)
  const out = document.createElement('canvas')
  out.width = Math.round((w * k) / 2) * 2
  out.height = Math.round((h * k) / 2) * 2
  return out
}
export function paint(out: HTMLCanvasElement, g: CanvasRenderingContext2D, layers: readonly HTMLCanvasElement[], name: string, dim: number) {
  layers.forEach((layer, i) => {
    g.drawImage(layer, 0, 0, out.width, out.height)
    if (i || !dim) return
    g.fillStyle = `rgba(4,6,24,${dim})`
    g.fillRect(0, 0, out.width, out.height)
  })
  const size = Math.round(Math.min(out.width, out.height) * 0.036)
  g.save()
  g.font = `600 ${size}px "Space Grotesk", sans-serif`
  g.textAlign = 'right'
  g.shadowColor = 'rgba(0,0,0,0.8)'
  g.shadowBlur = size * 0.5
  g.fillStyle = '#FAFAFA'
  g.fillText(name, out.width - size, out.height - size)
  g.restore()
}

export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', 0.9))

const nameOf = (name: string, ending: string) => `${name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.${ending}`

/** A photo, or a film of a few seconds. */
export function PhotoSheet({ photo, name, hint, onClose }: { photo: Blob; name: string; hint?: string; onClose: () => void }) {
  const url = useMemo(() => URL.createObjectURL(photo), [photo])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const film = photo.type.startsWith('video/')
  const what = film ? 'Video vừa quay' : 'Ảnh vừa chụp'
  const [file] = useState(() => new File([photo], nameOf(name, film ? (photo.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'), { type: film ? photo.type.split(';')[0] : 'image/jpeg' }))
  const shares = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/85 p-5" role="dialog" aria-modal="true" aria-label={what}>
      {film
        ? <video src={url} aria-label={what} className="min-h-0 max-w-full shrink rounded-2xl border border-white/25" style={{ maxHeight: '72%' }} autoPlay loop muted playsInline controls />
        // eslint-disable-next-line @next/next/no-img-element -- made on this phone a moment ago
        : <img src={url} alt={what} className="min-h-0 max-w-full shrink rounded-2xl border border-white/25" style={{ maxHeight: '72%' }} />}
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onClose} className={SECONDARY}>Chơi tiếp</button>
        <a href={url} download={file.name} className={`${SECONDARY} inline-flex items-center`}>{film ? 'Lưu video' : 'Lưu ảnh'}</a>
        {shares && <button type="button" onClick={() => void navigator.share({ files: [file], title: name }).catch(() => undefined)} className={PRIMARY}>Chia sẻ</button>}
      </div>
      <p className="text-center text-xs text-white/70">{film ? 'Video' : 'Ảnh'} chỉ nằm trên máy này cho tới khi bạn gửi đi.{hint && !film ? ` ${hint}` : ''}</p>
    </div>
  )
}
