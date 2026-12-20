'use client'
import { useEffect, useState } from 'react'
import { Profile } from '@/lib/games/doodle-duel/achievements'
import { PlayerCard, buildPlayerCard } from '@/lib/games/doodle-duel/player-card'
import { RankState } from '@/lib/games/doodle-duel/rank'
import { BACKDROP_IN, FOCUS, SHEET_IN, TAP } from './ui'

const W = 1080
const H = 1350
const PALETTE = { bg: '#08080E', surface: '#0F0F1A', border: '#1A1A2E', accent: '#7C3AED', soft: '#A78BFA', text: '#FAFAFA', muted: '#71717A' }
const DISPLAY = '"Space Grotesk", "Inter", system-ui, sans-serif'
const MONO = '"JetBrains Mono", ui-monospace, monospace'

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Draw the card onto a 1080×1350 canvas (portrait, good for stories and chats). */
function drawCard(c: PlayerCard, name: string): string {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d')
  if (!ctx) return ''
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#120a2a')
  bg.addColorStop(0.55, PALETTE.bg)
  bg.addColorStop(1, '#1a0f33')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // Glow behind the tier badge.
  const glow = ctx.createRadialGradient(W / 2, 360, 20, W / 2, 360, 420)
  glow.addColorStop(0, 'rgba(124,58,237,0.45)')
  glow.addColorStop(1, 'rgba(124,58,237,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, 800)
  ctx.strokeStyle = PALETTE.accent
  ctx.lineWidth = 6
  roundRect(ctx, 24, 24, W - 48, H - 48, 48)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = PALETTE.soft
  ctx.font = `700 34px ${MONO}`
  ctx.fillText('DOODLE DUEL · THẺ CHIẾN BINH', W / 2, 100)
  ctx.fillStyle = PALETTE.text
  ctx.font = `700 78px ${DISPLAY}`
  ctx.fillText(name, W / 2, 190)
  ctx.font = `600 46px ${DISPLAY}`
  ctx.fillStyle = PALETTE.soft
  ctx.fillText(c.title, W / 2, 265)

  ctx.font = '180px sans-serif'
  ctx.fillText(c.tier.emoji, W / 2, 420)
  ctx.fillStyle = PALETTE.text
  ctx.font = `700 56px ${DISPLAY}`
  ctx.fillText(`Hạng ${c.tier.name}`, W / 2, 545)
  ctx.fillStyle = PALETTE.muted
  ctx.font = `500 32px ${MONO}`
  ctx.fillText(`${c.points} điểm · ${c.achievements.done}/${c.achievements.total} thành tựu · ${c.bosses.beaten}/${c.bosses.total} trùm`, W / 2, 605)

  // Stats grid: 3 × 2.
  const gx = 72
  const gw = (W - gx * 2 - 2 * 24) / 3
  c.stats.forEach((s, i) => {
    const x = gx + (i % 3) * (gw + 24)
    const y = 670 + Math.floor(i / 3) * 170
    ctx.fillStyle = PALETTE.surface
    roundRect(ctx, x, y, gw, 146, 28)
    ctx.fill()
    ctx.strokeStyle = PALETTE.border
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillStyle = PALETTE.text
    ctx.font = `700 46px ${MONO}`
    ctx.fillText(s.value, x + gw / 2, y + 60)
    ctx.fillStyle = PALETTE.muted
    ctx.font = `500 28px ${DISPLAY}`
    ctx.fillText(s.label, x + gw / 2, y + 112)
  })

  // Favourite weapon.
  const fy = 1030
  ctx.fillStyle = 'rgba(124,58,237,0.16)'
  roundRect(ctx, gx, fy, W - gx * 2, 120, 28)
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.fillStyle = PALETTE.text
  ctx.font = '72px sans-serif'
  ctx.fillText(c.favorite?.weapon.emoji ?? '✏️', gx + 30, fy + 62)
  ctx.fillStyle = PALETTE.muted
  ctx.font = `500 28px ${DISPLAY}`
  ctx.fillText('Món tủ', gx + 140, fy + 38)
  ctx.fillStyle = PALETTE.text
  ctx.font = `700 40px ${DISPLAY}`
  ctx.fillText(c.favorite ? `${c.favorite.weapon.name} × ${c.favorite.count}` : 'Chưa vẽ món nào', gx + 140, fy + 82)

  // Latest badges.
  ctx.textAlign = 'center'
  ctx.fillStyle = PALETTE.text
  ctx.font = '64px sans-serif'
  const bw = 120
  const bx = W / 2 - ((c.badges.length - 1) * bw) / 2
  c.badges.forEach((b, i) => ctx.fillText(b.emoji, bx + i * bw, 1225))
  ctx.fillStyle = PALETTE.muted
  ctx.font = `500 26px ${MONO}`
  ctx.fillText(new Date().toLocaleDateString('vi-VN'), W / 2, 1295)
  return cv.toDataURL('image/png')
}

/** Lobby button: build the card image, then download or share it (plus the 📊 Thống kê opener when `onStats` is given). */
export function PlayerCardButton({ profile, rank, onStats }: { profile: Profile; rank: RankState; onStats?: () => void }) {
  const [img, setImg] = useState<string | null>(null)
  const [name, setName] = useState('Chiến binh')
  useEffect(() => {
    if (!img) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setImg(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [img])
  const open = (n: string) => setImg(drawCard(buildPlayerCard(profile, rank), n.trim() || 'Chiến binh'))
  const share = async () => {
    if (!img) return
    try {
      const blob = await (await fetch(img)).blob()
      const file = new File([blob], 'doodle-duel-the-chien-binh.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Thẻ Chiến Binh Doodle Duel' })
        return
      }
    } catch {
      // Share cancelled or not supported: fall back to download.
    }
    const a = document.createElement('a')
    a.href = img
    a.download = 'doodle-duel-the-chien-binh.png'
    a.click()
  }
  return (
    <>
      {onStats && (
        <button
          type="button"
          onClick={onStats}
          aria-haspopup="dialog"
          className={`mt-2 min-h-[48px] w-full rounded-2xl border border-accent/50 bg-accent/10 py-2.5 text-[13px] font-semibold text-accent-soft transition hover:bg-accent/20 ${FOCUS} ${TAP}`}
        >
          📊 Thống kê của bạn
        </button>
      )}
      <button
        onClick={() => open(name)}
        className={`mt-2 min-h-[48px] w-full rounded-2xl border border-accent/50 bg-accent/10 py-2.5 text-[13px] font-semibold text-accent-soft transition hover:bg-accent/20 ${FOCUS} ${TAP}`}
      >
        📸 Tạo thẻ chiến binh để khoe
      </button>
      {img && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm ${BACKDROP_IN}`} onClick={() => setImg(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thẻ chiến binh"
            className={`max-h-full w-full max-w-sm overflow-y-auto rounded-3xl border border-border bg-surface p-4 ${SHEET_IN}`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt="Thẻ chiến binh" className="w-full rounded-2xl" />
            <label className="mt-3 block text-[11px] text-fg/70">
              Tên trên thẻ
              <input
                value={name}
                maxLength={18}
                onChange={(e) => {
                  setName(e.target.value)
                  open(e.target.value)
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-fg outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent-soft"
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setImg(null)} className={`min-h-[44px] rounded-xl border border-border py-2.5 text-sm font-semibold text-fg/80 ${FOCUS} ${TAP}`}>
                Đóng
              </button>
              <button onClick={share} className={`min-h-[44px] rounded-xl bg-accent py-2.5 text-sm font-bold text-white ${FOCUS} ${TAP}`}>
                Chia sẻ / Tải về
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
