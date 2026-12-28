import { PLAYER_COLORS, payments, plain, roundNumbers, standings, type ScoreBoard } from '@/lib/score-board'
import { formatMoney } from '@/lib/split-bill'

const W = 1080
const PAD = 72

/** The result as a picture for a group chat: ranking, then who pays whom. */
export async function scoreImage(board: ScoreBoard, now: Date, skipped = 0): Promise<File | null> {
  const css = getComputedStyle(document.body)
  const font = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  const sans = font('--font-inter', 'sans-serif')
  const display = font('--font-space-grotesk', 'sans-serif')
  const mono = font('--font-jetbrains-mono', 'monospace')
  await Promise.all([`600 48px ${sans}`, `700 72px ${display}`, `700 56px ${mono}`].map((f) => document.fonts.load(f, 'Điểm 0').catch(() => [])))

  const rows = standings(board)
  const started = board.rounds.length > 0
  const pay = (board.pointValue > 0 && started && payments(board)) || []
  const rowH = rows.length > 8 ? 96 : 120
  const gap = 16
  const top = 250
  const payTop = top + rows.length * (rowH + gap) + 40
  const H = payTop + (pay.length ? 76 + pay.length * 64 : 0) + 40

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) return null
  const text = (s: string, x: number, y: number, f: string, color: string, max: number, align: CanvasTextAlign = 'left') => {
    g.font = f
    g.fillStyle = color
    g.textAlign = align
    g.textBaseline = 'middle'
    let out = s
    while (out.length > 1 && g.measureText(out === s ? s : `${out}…`).width > max) out = out.slice(0, -1)
    out = out === s ? s : `${out.trimEnd()}…`
    g.fillText(out, x, y)
    return g.measureText(out).width
  }

  g.fillStyle = '#08080E'
  g.fillRect(0, 0, W, H)
  const rounds = roundNumbers(board).size + skipped
  text(board.name, PAD, 110, `700 72px ${display}`, '#FAFAFA', W - PAD * 2)
  text(`${rounds ? `Sau ${rounds} ván, ` : ''}${now.toLocaleDateString('vi-VN')}`, PAD, 180, `400 36px ${sans}`, 'rgba(250,250,250,0.7)', W - PAD * 2)

  rows.forEach((r, i) => {
    const y = top + i * (rowH + gap)
    const color = PLAYER_COLORS[r.player.color] ?? PLAYER_COLORS[0]
    const ink = color.dark ? '#000000' : '#FFFFFF'
    g.fillStyle = color.bg
    g.beginPath()
    g.roundRect(PAD, y, W - PAD * 2, rowH, 28)
    g.fill()
    const mid = y + rowH / 2 + 2
    if (started) text(String(r.rank), PAD + 60, mid, `700 44px ${mono}`, ink, 80, 'center')
    const score = text(plain(r.total), W - PAD - 36, mid, `700 60px ${mono}`, ink, 420, 'right')
    text(`${started && r.rank === 1 ? '👑 ' : ''}${r.player.name}`, PAD + 120, mid, `600 48px ${sans}`, ink, W - PAD * 2 - 200 - score)
  })

  if (pay.length) {
    const name = (id: string) => board.players.find((p) => p.id === id)?.name ?? '?'
    text('Thanh toán', PAD, payTop + 20, `600 40px ${display}`, '#FAFAFA', 600)
    pay.forEach((t, i) => {
      const y = payTop + 92 + i * 64
      const w = text(formatMoney(t.amount), W - PAD, y, `600 38px ${mono}`, '#FAFAFA', 400, 'right')
      text(`${name(t.from)} → ${name(t.to)}`, PAD, y, `400 38px ${sans}`, 'rgba(250,250,250,0.85)', W - PAD * 2 - w - 30)
    })
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  // Plain letters: some apps drop or garble accents in file names
  const name = board.name.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim().replace(/ +/g, '-')
  return blob && new File([blob], `${name || 'ket-qua'}.png`, { type: 'image/png' })
}
