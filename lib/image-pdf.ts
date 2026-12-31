// Photos into one PDF, written by hand: no library. The pure writer comes first (unit-tested), canvas work below.
import { fitWithin, turned, type Turn } from '@/lib/image-process'

/** A4 in PDF points (1/72 inch). */
export const A4 = { w: 595.28, h: 841.89 }
/** Points in a millimetre. */
export const MM = 72 / 25.4

/** `auto` is A4 turned the way each picture lies; `fit` makes the page the picture itself, no margins. */
export type Paper = 'a4-portrait' | 'a4-landscape' | 'auto' | 'fit'
export interface PdfOptions {
  paper: Paper
  /** White space on every side, in points. Ignored by `fit`. */
  margin: number
}
export interface PdfPage { jpeg: Uint8Array; width: number; height: number }
/** Page size and where the picture sits on it, in points, measured from the bottom-left corner as PDF does. */
export interface Layout { pageW: number; pageH: number; x: number; y: number; w: number; h: number }

const round2 = (n: number) => Math.round(n * 100) / 100

/** The picture as large as the margins allow, same shape, in the middle of the page. Small pictures are enlarged. */
export function pageLayout(width: number, height: number, { paper, margin }: PdfOptions): Layout {
  const landscape = paper === 'a4-landscape' || ((paper === 'auto' || paper === 'fit') && width > height)
  const pageW = landscape ? A4.h : A4.w
  const pageH = landscape ? A4.w : A4.h
  if (paper === 'fit') {
    // As large as an A4 sheet lying the same way, so it prints at a sensible size.
    const k = Math.min(pageW / width, pageH / height)
    const w = round2(width * k)
    const h = round2(height * k)
    return { pageW: w, pageH: h, x: 0, y: 0, w, h }
  }
  // A margin can never eat the whole sheet.
  const m = Math.min(Math.max(0, Number.isFinite(margin) ? margin : 0), pageW / 3)
  const k = Math.min((pageW - 2 * m) / width, (pageH - 2 * m) / height)
  const w = round2(width * k)
  const h = round2(height * k)
  return { pageW, pageH, x: round2((pageW - w) / 2), y: round2((pageH - h) / 2), w, h }
}

/** Colour channels of a JPEG (1 grey, 3 colour, 4 CMYK), read from its frame header. 3 when it cannot be found. */
export function jpegChannels(jpeg: Uint8Array): number {
  let i = 2
  while (i + 9 < jpeg.length && jpeg[i] === 0xff) {
    const marker = jpeg[i + 1]
    if (marker === 0xff) { i++; continue } // padding
    // SOF0…SOF15, except the three that are tables.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return jpeg[i + 9]
    if (marker === 0xda) break // picture data starts: no frame header before it
    i += 2 + ((jpeg[i + 2] << 8) | jpeg[i + 3])
  }
  return 3
}

type Chunk = string | Uint8Array

/**
 * Every piece of the file in order. Strings are plain ASCII, so a chunk's length is its byte length and the
 * cross-reference table can be worked out without copying a single picture.
 */
function chunks(pages: PdfPage[], options: PdfOptions): Chunk[] {
  if (pages.length === 0) throw new Error('Chưa có trang nào')
  pages.forEach((p, n) => {
    if (p.jpeg.length < 4 || p.jpeg[0] !== 0xff || p.jpeg[1] !== 0xd8) throw new Error(`Trang ${n + 1} không phải ảnh JPEG`)
    if (!(p.width >= 1) || !(p.height >= 1) || !Number.isFinite(p.width) || !Number.isFinite(p.height)) throw new Error(`Trang ${n + 1} không có kích thước`)
  })
  // The second line is four bytes above 127: it tells programs that move the file around it is not text.
  const out: Chunk[] = ['%PDF-1.4\n', new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])]
  const offsets: number[] = []
  let at = 9 + 6
  const add = (chunk: Chunk) => { out.push(chunk); at += chunk.length }
  const open = (id: number, body: string) => { offsets[id] = at; add(`${id} 0 obj\n${body}`) }

  // 1 catalog, 2 page tree, then three objects a page: the page, what is drawn on it, the picture.
  const pageId = (n: number) => 3 + n * 3
  open(1, '<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  open(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, n) => `${pageId(n)} 0 R`).join(' ')}] >>\nendobj\n`)
  pages.forEach((p, n) => {
    const id = pageId(n)
    const l = pageLayout(p.width, p.height, options)
    open(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${l.pageW} ${l.pageH}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>\nendobj\n`)
    // A picture is a 1 × 1 square with its top up: stretch it to size and move it into place. No flip needed.
    const draw = `q ${l.w} 0 0 ${l.h} ${l.x} ${l.y} cm /Im0 Do Q`
    open(id + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream\nendobj\n`)
    const channels = jpegChannels(p.jpeg)
    // Four-channel JPEGs from photo software store their inks inverted.
    const colour = channels === 1 ? '/DeviceGray' : channels === 4 ? '/DeviceCMYK /Decode [1 0 1 0 1 0 1 0]' : '/DeviceRGB'
    open(id + 2, `<< /Type /XObject /Subtype /Image /Width ${Math.round(p.width)} /Height ${Math.round(p.height)} /ColorSpace ${colour} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`)
    add(p.jpeg)
    add('\nendstream\nendobj\n')
  })

  const count = pageId(pages.length)
  const xref = at
  // Every line of the table is exactly 20 bytes.
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`
  for (let id = 1; id < count; id++) table += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  add(table)
  add(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return out
}

/** One PDF, one picture a page, each JPEG stored byte for byte as it was given. */
export function buildPdf(pages: PdfPage[], options: PdfOptions): Uint8Array<ArrayBuffer> {
  const parts = chunks(pages, options)
  const file = new Uint8Array(parts.reduce((sum, c) => sum + c.length, 0))
  let at = 0
  for (const part of parts) {
    if (typeof part === 'string') for (let i = 0; i < part.length; i++) file[at + i] = part.charCodeAt(i)
    else file.set(part, at)
    at += part.length
  }
  return file
}

/** How heavy `buildPdf` would make the file, without building it. */
export function pdfSize(pages: PdfPage[], options: PdfOptions): number {
  return pages.length === 0 ? 0 : chunks(pages, options).reduce((sum, c) => sum + c.length, 0)
}

/** More than the file adds around the pictures: what a size limit must leave aside. */
export const pdfOverhead = (pageCount: number): number => 256 + pageCount * 512

/**
 * The heaviest a picture may be so that all of them weigh `budget` bytes together: light pictures keep
 * their weight, and what they leave is split evenly between the heavy ones. Infinity when everything fits.
 */
export function byteCap(sizes: number[], budget: number): number {
  const sorted = sizes.slice().sort((a, b) => a - b)
  let left = Math.max(0, budget)
  for (let k = 0; k < sorted.length; k++) {
    const fair = left / (sorted.length - k)
    if (sorted[k] > fair) return Math.floor(fair)
    left -= sorted[k]
  }
  return Infinity
}

/**
 * Brings pictures that are too heavy together under `budget` bytes. Only the heavy ones are touched: a small
 * receipt is not blurred to make room for a large photo. They are taken in turn, and whatever one of them
 * does not use of its allowance goes to those after it.
 * `squeeze(index, maxBytes)` makes that picture lighter and says how heavy it ended up. Gives the new total.
 */
export async function squeezePages(sizes: number[], budget: number, squeeze: (index: number, maxBytes: number) => Promise<number>): Promise<number> {
  let left = budget
  let total = 0
  for (let i = 0; i < sizes.length; i++) {
    const cap = byteCap(sizes.slice(i), left)
    const used = sizes[i] <= cap ? sizes[i] : await squeeze(i, Math.max(1, cap))
    total += used
    left -= used
  }
  return total
}

/** A safe file name ending in .pdf; "tai-lieu.pdf" when nothing usable was typed. */
export function pdfFileName(typed: string): string {
  const base = typed
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[. ]+$/, '')
    .slice(0, 120)
  return `${base || 'tai-lieu'}.pdf`
}

// ---- Canvas work (browser only) ----

export interface PageSource {
  /** Size at scale 1, after turning and after shrinking to the longest side asked for. */
  w: number
  h: number
  encode: (scale: number, quality: number) => Promise<Blob>
  close: () => void
}

/**
 * Opens a picture for drawing as a PDF page. Every encode goes through a canvas onto white, so see-through
 * areas do not turn black and nothing of the original file (place, camera, date) is carried along.
 */
export async function openPageSource(file: Blob, turn: Turn, maxSide: number): Promise<PageSource> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => { throw new Error('Không đọc được ảnh này') })
    const sourceW = img.naturalWidth
    const sourceH = img.naturalHeight
    if (!sourceW || !sourceH) throw new Error('Ảnh không có kích thước')
    const whole = turned(sourceW, sourceH, turn)
    const full = fitWithin(whole.w, whole.h, maxSide)
    const encode = async (scale: number, quality: number): Promise<Blob> => {
      const w = Math.max(1, Math.round(full.w * scale))
      const h = Math.max(1, Math.round(full.h * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Trình duyệt không xử lý được ảnh này')
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, w, h)
      ctx.imageSmoothingQuality = 'high'
      // Read from the end: turn the picture about its middle, then scale to the output.
      ctx.scale(w / whole.w, h / whole.h)
      ctx.translate(whole.w / 2, whole.h / 2)
      ctx.rotate((turn * Math.PI) / 180)
      ctx.drawImage(img, -sourceW / 2, -sourceH / 2)
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
      canvas.width = canvas.height = 0 // iOS keeps canvas memory until the size is zeroed
      if (!blob || blob.type !== 'image/jpeg') throw new Error('Ảnh quá lớn với trình duyệt này')
      return blob
    }
    return { w: full.w, h: full.h, encode, close: () => URL.revokeObjectURL(url) }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}
