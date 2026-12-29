// A round as one picture: situation on top, meme below. Made to be thrown into the group chat.
import { cardById, cardImage } from './cards'

export function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  // A single word wider than the picture is cut into pieces that fit.
  const words = text.split(' ').flatMap((w) => (g.measureText(w).width > width ? w.match(/.{1,16}/g) ?? [] : [w]))
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (line && g.measureText(next).width > width) {
      lines.push(line)
      line = word
    } else line = next
  }
  return line ? [...lines, line] : lines
}

export async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

/** The app's heading font, once it is ready to be drawn. */
export async function canvasFont(): Promise<(size: number, weight?: number) => string> {
  await document.fonts?.ready
  const family = getComputedStyle(document.body).getPropertyValue('--font-space-grotesk') || getComputedStyle(document.body).fontFamily
  return (size, weight = 700) => `${weight} ${size}px ${family}, sans-serif`
}

export async function toJpeg(canvas: HTMLCanvasElement, name: string): Promise<File> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9))
  if (!blob) throw new Error('canvas')
  return new File([blob], name, { type: 'image/jpeg' })
}

export async function roundPicture(p: { situation: string; card: string; plain: boolean; text: string | null; name: string; note: string }): Promise<File> {
  const img = await loadImage(cardImage(p.card))
  const font = await canvasFont()
  const W = 1080
  const pad = 64
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d')
  if (!g) throw new Error('canvas')
  g.font = font(48)
  const top = wrap(g, p.situation, W - pad * 2)
  g.font = font(56)
  const quote = p.plain ? [] : wrap(g, p.text ?? cardById(p.card)?.text ?? '', W - pad * 4)
  const scale = Math.min((W - pad * 3) / img.width, 760 / img.height)
  const iw = img.width * scale
  const ih = img.height * scale
  const cardY = pad + top.length * 62 + 36
  const cardH = ih + 48 + quote.length * 66 + 40
  canvas.width = W
  canvas.height = Math.round(cardY + cardH + 130)

  g.fillStyle = '#08080E'
  g.fillRect(0, 0, W, canvas.height)
  g.textBaseline = 'top'
  g.fillStyle = '#FAFAFA'
  g.font = font(48)
  top.forEach((l, i) => g.fillText(l, pad, pad + i * 62))
  g.fillStyle = '#FFFFFF'
  g.beginPath()
  g.roundRect(pad, cardY, W - pad * 2, cardH, 36)
  g.fill()
  g.drawImage(img, (W - iw) / 2, cardY + 28, iw, ih)
  g.fillStyle = '#08080E'
  g.font = font(56)
  g.textAlign = 'center'
  quote.forEach((l, i) => g.fillText(l, W / 2, cardY + ih + 52 + i * 66))
  g.font = font(34)
  g.fillStyle = '#A78BFA'
  g.textAlign = 'left'
  g.fillText(p.name, pad, canvas.height - 88)
  g.textAlign = 'right'
  g.fillText(p.note, W - pad, canvas.height - 88)

  return toJpeg(canvas, 'meme-kho-do.jpg')
}
