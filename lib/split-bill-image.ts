import { formatMoney, settle, summarize, totalSpent, type Bill } from '@/lib/split-bill'
import { bankName } from '@/lib/vietqr'

const W = 1080
const PAD = 56
const IN = 40
const ROW = 68
const HEAD = 84

const BG = '#08080E'
const SURFACE = '#0F0F1A'
const BORDER = '#1A1A2E'
const TEXT = '#FAFAFA'
const SOFT = 'rgba(250,250,250,0.62)'
const ACCENT = '#A78BFA'

/** One buổi as a picture for the group chat: total, what each person paid and owes, who pays whom. */
export async function billImage(bill: Bill, now: Date): Promise<File | null> {
  const css = getComputedStyle(document.body)
  const font = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  const sans = font('--font-inter', 'sans-serif')
  const display = font('--font-space-grotesk', 'sans-serif')
  const mono = font('--font-jetbrains-mono', 'monospace')
  await Promise.all([`400 34px ${sans}`, `600 34px ${sans}`, `700 68px ${display}`, `700 76px ${mono}`, `600 34px ${mono}`].map((f) => document.fonts.load(f, 'Tổng 0đ').catch(() => [])))

  const rows = summarize(bill)
  const transfers = settle(rows)
  const member = (id: string) => bill.members.find((m) => m.id === id)
  const name = (id: string) => member(id)?.name ?? '?'
  const receivers = bill.members.filter((m) => m.bin && m.account && transfers.some((t) => t.to === m.id))

  const peopleTop = 392
  const peopleH = HEAD + 44 + rows.length * ROW + 20
  const payTop = peopleTop + peopleH + 28
  const payH = HEAD + Math.max(1, transfers.length) * ROW + 20
  const accTop = payTop + payH + 28
  const accH = receivers.length ? HEAD + receivers.length * ROW + 20 : 0
  const H = (receivers.length ? accTop + accH : payTop + payH) + PAD

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) return null

  /** Draws text cut with "…" so it never passes `max`; returns the width used. */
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
  const panel = (y: number, h: number, title: string, aside = '') => {
    g.fillStyle = SURFACE
    g.strokeStyle = BORDER
    g.lineWidth = 2
    g.beginPath()
    g.roundRect(PAD, y, W - PAD * 2, h, 32)
    g.fill()
    g.stroke()
    const w = aside ? text(aside, W - PAD - IN, y + 50, `400 28px ${sans}`, SOFT, 420, 'right') : 0
    text(title, PAD + IN, y + 50, `600 36px ${display}`, TEXT, W - PAD * 2 - IN * 2 - w - 24)
  }
  const line = (y: number) => {
    g.fillStyle = BORDER
    g.fillRect(PAD + IN, y, W - PAD * 2 - IN * 2, 2)
  }
  const left = PAD + IN
  const right = W - PAD - IN
  const inner = right - left

  g.fillStyle = BG
  g.fillRect(0, 0, W, H)
  text(bill.title || 'Chia tiền', PAD, 104, `700 68px ${display}`, TEXT, W - PAD * 2)
  text(`${now.toLocaleDateString('vi-VN')} · ${bill.members.length} người · ${bill.expenses.length} khoản chi`, PAD, 172, `400 34px ${sans}`, SOFT, W - PAD * 2)
  text('Tổng chi', PAD, 246, `400 30px ${sans}`, SOFT, 400)
  text(formatMoney(totalSpent(bill)), PAD, 316, `700 76px ${mono}`, ACCENT, W - PAD * 2)

  // Từng người: name, paid, own share. The two money columns keep a fixed width; the name takes what is left.
  const COL = 250
  panel(peopleTop, peopleH, 'Từng người')
  const headY = peopleTop + HEAD + 16
  text('Đã chi', right - COL, headY, `400 26px ${sans}`, SOFT, COL, 'right')
  text('Phần mình', right, headY, `400 26px ${sans}`, SOFT, COL, 'right')
  rows.forEach((r, i) => {
    const top = peopleTop + HEAD + 44 + i * ROW
    line(top)
    const y = top + ROW / 2 + 2
    text(formatMoney(r.share), right, y, `600 30px ${mono}`, TEXT, COL - 20, 'right')
    text(formatMoney(r.spent), right - COL, y, `400 30px ${mono}`, r.spent ? TEXT : SOFT, COL - 20, 'right')
    text(name(r.id), left, y, `600 34px ${sans}`, TEXT, inner - COL * 2 - 16)
  })

  // Ai trả ai: each name may use half of what the amount leaves, so a long one never pushes the other out.
  panel(payTop, payH, 'Ai trả ai', transfers.length ? `${transfers.length} lượt chuyển` : '')
  if (transfers.length === 0) text('Xong rồi, không ai nợ ai.', left, payTop + HEAD + ROW / 2, `400 34px ${sans}`, ACCENT, inner)
  transfers.forEach((t, i) => {
    const top = payTop + HEAD + i * ROW
    line(top)
    const y = top + ROW / 2 + 2
    const money = text(formatMoney(t.amount), right, y, `600 34px ${mono}`, ACCENT, 340, 'right')
    const arrow = 64
    const room = inner - money - 28 - arrow
    g.font = `600 34px ${sans}`
    const toW = Math.min(g.measureText(name(t.to)).width, room / 2)
    const fromW = text(name(t.from), left, y, `600 34px ${sans}`, TEXT, room - toW)
    text('→', left + fromW + arrow / 2, y, `400 34px ${sans}`, SOFT, arrow, 'center')
    text(name(t.to), left + fromW + arrow, y, `600 34px ${sans}`, TEXT, room - fromW)
  })

  if (receivers.length) {
    panel(accTop, accH, 'Tài khoản nhận')
    receivers.forEach((m, i) => {
      const top = accTop + HEAD + i * ROW
      line(top)
      const y = top + ROW / 2 + 2
      const acc = text(`${bankName(m.bin ?? '') ?? ''} ${m.account ?? ''}`, right, y, `600 30px ${mono}`, TEXT, 620, 'right')
      text(m.name, left, y, `600 34px ${sans}`, TEXT, inner - acc - 28)
    })
  }

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  // Plain letters: some apps drop or garble accents in file names
  const file = bill.title.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim().replace(/ +/g, '-')
  return blob && new File([blob], `chia-tien${file ? `-${file}` : ''}.png`, { type: 'image/png' })
}
