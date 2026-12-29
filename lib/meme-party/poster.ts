// The whole match as one tall picture: the champion, the table, and the memes that won. For the group chat.
import { cardById, cardImage } from './cards'
import { canvasFont, loadImage, toJpeg, wrap } from './picture'
import type { EntryView, RoomView } from './types'

const W = 1080
const PAD = 64
/** More winners than this and the picture gets too long to look at. */
const MAX_CARDS = 9

export async function matchPoster(view: RoomView): Promise<File> {
  const winners = view.history.flatMap((h) => h.entries.filter((e) => e.winner).map((entry): { round: number; entry: EntryView } => ({ round: h.index, entry })))
  const best = [...winners].sort((a, b) => b.entry.votes - a.entry.votes || a.round - b.round).slice(0, MAX_CARDS).sort((a, b) => a.round - b.round)
  const [images, font] = await Promise.all([Promise.all(best.map((x) => loadImage(cardImage(x.entry.card)))), canvasFont()])
  const champs = view.scores.filter((s) => s.rank === 1)
  const rest = view.scores.filter((s) => s.rank !== 1)

  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d')
  if (!g) throw new Error('canvas')
  // Fewer cards, bigger cards. A last row that is not full sits in the middle.
  const cols = best.length <= 1 ? 1 : best.length === 2 || best.length === 4 ? 2 : 3
  const gap = 28
  const cw = best.length === 1 ? 560 : (W - PAD * 2 - gap * (cols - 1)) / cols
  const imgH = cw * 0.86
  const size = cols === 3 ? 26 : 34
  g.font = font(size)
  const lines = best.map((x) => (x.entry.plain && !x.entry.text ? [] : wrap(g, x.entry.text || (cardById(x.entry.card)?.text ?? ''), cw - 32).slice(0, 4)))
  const rows = Math.ceil(best.length / cols)
  const rowHeights = Array.from({ length: rows }, (_, r) => imgH + 40 + Math.max(1, ...lines.slice(r * cols, (r + 1) * cols).map((l) => l.length)) * (size + 8))
  const nameH = 58
  const title = champs.map((c) => c.name).join(' & ')
  const big = title.length > 18 ? 58 : 80
  g.font = font(big)
  const names = wrap(g, title, W - PAD * 2)
  const headH = 330 + names.length * 92 + 70
  const listH = rest.length * 76 + (rest.length ? 40 : 0)
  const cardsH = best.length ? 90 + rowHeights.reduce((sum, h) => sum + h + nameH + gap, 0) : 0
  canvas.width = W
  canvas.height = Math.round(headH + listH + cardsH + 100)

  g.fillStyle = '#08080E'
  g.fillRect(0, 0, W, canvas.height)
  const glow = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, 900)
  glow.addColorStop(0, 'rgba(124,58,237,0.55)')
  glow.addColorStop(1, 'rgba(124,58,237,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, 900)

  g.textBaseline = 'top'
  g.textAlign = 'center'
  const text = (t: string, x: number, y: number, px: number, color = '#FAFAFA') => { g.font = font(px); g.fillStyle = color; g.fillText(t, x, y) }
  text('MEME KHÓ ĐỠ', W / 2, 54, 34, '#A78BFA')
  text(champs.map((c) => c.avatar).join(' '), W / 2, 118, champs.length > 4 ? 84 : 130)
  text(champs.length > 1 ? 'Đồng vô địch' : 'Vua Khó Đỡ', W / 2, 272, 36, '#A78BFA')
  names.forEach((l, i) => text(l, W / 2, 324 + i * 92, big))
  const unit = view.history.every((h) => h.duel) ? 'điểm cười' : 'phiếu'
  if (champs[0]) text(`🏆 ${champs[0].wins} cúp · ${champs[0].votes} ${unit}`, W / 2, 330 + names.length * 92, 38, '#D4D4D8')

  let y = headH + 10
  for (const s of rest) {
    g.fillStyle = '#0F0F1A'
    g.beginPath()
    g.roundRect(PAD, y, W - PAD * 2, 66, 22)
    g.fill()
    g.textAlign = 'left'
    text(String(s.rank), PAD + 28, y + 16, 34, '#A1A1AA')
    text(`${s.avatar}  ${s.name}`, PAD + 84, y + 14, 36)
    g.textAlign = 'right'
    text(`${s.wins} cúp`, W - PAD - 28, y + 16, 34)
    y += 76
  }
  if (rest.length) y += 30

  if (best.length) {
    g.textAlign = 'center'
    text('Meme thắng từng ván', W / 2, y + 8, 40)
    y += 90
  }
  for (let r = 0; r < rows; r++) {
    const inRow = Math.min(cols, best.length - r * cols)
    const left = (W - inRow * cw - (inRow - 1) * gap) / 2
    for (let c = 0; c < inRow; c++) {
      const i = r * cols + c
      const x = left + c * (cw + gap)
      const h = rowHeights[r]
      g.fillStyle = '#FFFFFF'
      g.beginPath()
      g.roundRect(x, y, cw, h, 28)
      g.fill()
      const img = images[i]
      const room = lines[i].length ? imgH : h - 28
      const k = Math.min((cw - 28) / img.width, (room - 14) / img.height)
      g.drawImage(img, x + (cw - img.width * k) / 2, y + 14 + (room - 14 - img.height * k) / 2, img.width * k, img.height * k)
      g.textAlign = 'center'
      lines[i].forEach((l, n) => text(l, x + cw / 2, y + imgH + 14 + n * (size + 8), size, '#08080E'))
      g.save()
      g.beginPath()
      g.rect(x, y + h, cw, nameH)
      g.clip()
      text(`${best[i].entry.avatar} ${best[i].entry.name}`, x + cw / 2, y + h + 14, cols === 3 ? 26 : 32, '#D4D4D8')
      g.restore()
    }
    y += rowHeights[r] + nameH + gap
  }
  g.textAlign = 'center'
  text(new Date().toLocaleDateString('vi-VN'), W / 2, canvas.height - 66, 30, '#A1A1AA')
  return toJpeg(canvas, 'meme-kho-do-tong-ket.jpg')
}
