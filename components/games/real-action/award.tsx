'use client'
import { useEffect, useState } from 'react'
import { fetchFonts, hand, title } from './fonts'
import { FACES } from './look'
import { box, Crayon, INK, mix } from './mochi/crayon'
import { friend } from './mochi/friends'
import { trophy, twinkle } from './mochi/things'

export interface Merit { name: string; face: number; /** "Mắt đại bàng"; may be empty. */ honour: string; points: number; rank: number; /** Two against two. */ team: boolean; /** The other one of the team. */ /** Hành trình đồng đội: out of so many stars; `points` are the stars. */ stars?: number; mate: string | null }
const W = 1080, H = 1350

const placed = ({ rank, team }: Merit) => (rank === 1 ? (team ? 'Đội vô địch' : 'Vô địch') : team ? 'Đội về nhì' : `Hạng ${rank}`)

/** The certificate, made on this phone and sent nowhere. */
export function draw(canvas: HTMLCanvasElement, m: Merit) {
  canvas.width = W; canvas.height = H
  const c = canvas.getContext('2d')
  if (!c) return
  const pen = new Crayon(c), { back, main } = FACES[m.face]
  pen.sky(W, H, back)
  pen.shape(box(50, 50, W - 100, H - 100, 46), '#FFFDF6', 10, 4, true)
  pen.line(box(84, 84, W - 168, H - 168, 30).concat([[114, 84]]), 5, mix(main, '#8F7FB0', 0.3), 2)
  const write = (s: string, y: number, size: number, fill: string, head = false) => {
    const words = s.normalize('NFC')
    let px = size
    const face = () => { c.font = head ? `800 ${px}px ${title.style.fontFamily}, sans-serif` : `700 ${px}px ${hand.style.fontFamily}, sans-serif` }
    for (face(); c.measureText(words).width > W - 240 && px > 24; face()) px -= 4
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = fill
    c.fillText(words, W / 2, y)
  }
  write('Giấy khen', 190, 120, '#E4604F', true)
  write(m.stars ? 'Hành trình đồng đội Real Action' : 'Giải đấu Real Action', 290, 46, INK)
  friend(pen, m.face, W / 2, 770, 1.7, 0, { mood: 'happy', arms: [0.9, 0.9] }, false)
  if (m.rank === 1) { c.save(); c.translate(W / 2 + 300, 780); c.scale(1.15, 1.15); trophy(pen); c.restore() }
  for (const [x, y, r] of [[190, 440, 40], [890, 430, 52], [185, 610, 26], [925, 560, 28]] as const) twinkle(pen, x, y, r)
  write(m.name, 890, 110, INK, true)
  write(m.honour || 'Chơi hết mình', 1000, 72, '#B3264F', true)
  write(m.stars ? `Cả đội gom được ${m.points}/${m.stars} sao` : `${placed(m)} · ${m.points} điểm${m.mate ? ` · cùng ${m.mate}` : ''}`, 1096, 50, INK)
  write(new Date().toLocaleDateString('vi-VN', { day: 'numeric', month: 'long', year: 'numeric' }), 1186, 40, mix(INK, '#FFFFFF', 0.25))
}

/** What one goes home with after a cup: a picture to keep or to send. */
export function Award({ merit, look }: { merit: Merit; /** The buttons of the page around it. */ look: string }) {
  const [open, setOpen] = useState(false)
  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null)
  const [trouble, setTrouble] = useState(false)
  const { name, face, honour, points, rank, team, mate, stars } = merit
  useEffect(() => {
    if (!open) return
    let gone = false, url = ''
    fetchFonts(() => {
      if (gone) return
      const canvas = document.createElement('canvas')
      draw(canvas, { name, face, honour, points, rank, team, mate, stars })
      canvas.toBlob((blob) => {
        if (gone) return
        if (!blob) { setTrouble(true); return }
        url = URL.createObjectURL(blob)
        setPicture({ file: new File([blob], 'giay-khen-real-action.png', { type: 'image/png' }), url })
      }, 'image/png')
    })
    return () => { gone = true; if (url) URL.revokeObjectURL(url); setPicture(null) }
  }, [open, name, face, honour, points, rank, team, mate, stars])

  const save = ({ file, url }: { file: File; url: string }) => {
    const keep = () => { const a = document.createElement('a'); a.href = url; a.download = file.name; a.click() }
    if (!navigator.canShare?.({ files: [file] })) { keep(); return }
    // Closing the sheet again is no error.
    navigator.share({ files: [file], title: 'Giấy khen Real Action' }).catch((e: unknown) => { if (!(e instanceof DOMException && e.name === 'AbortError')) keep() })
  }
  if (!open) return <button type="button" className={look} onClick={() => setOpen(true)}><span aria-hidden>📜 </span>Nhận giấy khen</button>
  return (
    <div className="w-full space-y-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn on this phone; an <img> can be held down to save it */}
      {picture ? <img src={picture.url} alt={`Giấy khen của ${name}${honour ? `, ${honour}` : ''}`} width={W} height={H} onContextMenu={(e) => e.stopPropagation()} style={{ WebkitTouchCallout: 'default' }} className="mx-auto h-auto w-full max-w-[300px] select-auto rounded-2xl" />
        : <p role="status" className="py-10 text-center">{trouble ? 'Máy này không vẽ được ảnh, bạn chụp màn hình giúp nhé' : 'Đang vẽ giấy khen…'}</p>}
      {picture && <button type="button" className={look} onClick={() => save(picture)}>Gửi hoặc lưu ảnh</button>}
    </div>
  )
}
