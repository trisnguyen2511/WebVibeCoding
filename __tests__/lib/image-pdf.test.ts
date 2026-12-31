import { A4, MM, buildPdf, byteCap, jpegChannels, pageLayout, pdfFileName, pdfOverhead, pdfSize, squeezePages, type Paper, type PdfPage } from '@/lib/image-pdf'

/** Bytes shaped like a JPEG: start marker, a frame header saying how many colour channels, then noise. */
function fakeJpeg(length: number, channels = 3, seed = 1): Uint8Array {
  const bytes = new Uint8Array(Math.max(length, 24))
  let x = seed
  for (let i = 0; i < bytes.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; bytes[i] = (x >> 16) & 0xff }
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x10, channels], 0)
  bytes.set([0xff, 0xd9], bytes.length - 2)
  return bytes
}
const page = (width: number, height: number, length = 300, seed = 1): PdfPage => ({ jpeg: fakeJpeg(length, 3, seed), width, height })
/** One byte, one character: the only safe way to look at a binary file as text. */
const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('')
const A4_PORTRAIT = { paper: 'a4-portrait' as Paper, margin: 0 }

/** Reads the file back the way a PDF reader starts: from the end, through the cross-reference table. */
function readXref(text: string): { offsets: number[]; size: number } {
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)?.[1])
  const table = text.slice(start)
  const count = Number(/^xref\n0 (\d+)\n/.exec(table)?.[1])
  const lines = table.slice(table.indexOf('\n', 5) + 1).match(/\d{10} \d{5} [nf] \n/g) ?? []
  return { offsets: lines.slice(0, count).map((l) => Number(l.slice(0, 10))), size: Number(/\/Size (\d+)/.exec(table)?.[1]) }
}
const mediaBoxes = (text: string) => Array.from(text.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g), (m) => [Number(m[1]), Number(m[2])])
const matrices = (text: string) => Array.from(text.matchAll(/q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm \/Im0 Do Q/g), (m) => m.slice(1, 5).map(Number))

describe('buildPdf', () => {
  it('writes a file a reader can open: header, end marker, and offsets that point at each object', () => {
    const pdf = buildPdf([page(1000, 1500), page(1600, 900, 5000, 7), page(800, 800, 77, 9)], A4_PORTRAIT)
    const text = latin1(pdf)
    expect(text.startsWith('%PDF-1.')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    const { offsets, size } = readXref(text)
    expect(size).toBe(2 + 3 * 3 + 1) // catalog, page tree, three objects a page, and the free entry 0
    expect(offsets).toHaveLength(size)
    expect(text.slice(text.lastIndexOf('xref\n0 '), text.lastIndexOf('xref\n0 ') + 40)).toContain('0000000000 65535 f \n')
    for (let id = 1; id < size; id++) expect(text.slice(offsets[id], offsets[id] + `${id} 0 obj\n`.length)).toBe(`${id} 0 obj\n`)
    expect(text).toContain('/Type /Catalog /Pages 2 0 R')
    expect(text).toContain('/Count 3 /Kids [3 0 R 6 0 R 9 0 R]')
    expect((text.match(/\/Type \/Page /g) ?? []).length).toBe(3)
  })

  it('stores each JPEG byte for byte, bytes above 127 included, with its exact length', () => {
    const pages = [page(1000, 1500, 4096, 3), page(640, 480, 999, 11)]
    expect(pages[0].jpeg.some((b) => b >= 0x80)).toBe(true)
    const pdf = buildPdf(pages, A4_PORTRAIT)
    const text = latin1(pdf)
    const { offsets } = readXref(text)
    pages.forEach((p, n) => {
      const at = offsets[5 + n * 3]
      const head = text.slice(at, text.indexOf('stream\n', at))
      expect(head).toContain(`/Length ${p.jpeg.length} `)
      expect(head).toContain(`/Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`)
      const from = text.indexOf('stream\n', at) + 7
      expect(Array.from(pdf.subarray(from, from + p.jpeg.length))).toEqual(Array.from(p.jpeg))
      expect(text.slice(from + p.jpeg.length, from + p.jpeg.length + 17)).toBe('\nendstream\nendobj')
    })
    // The length of the drawing instructions is exact too.
    for (const m of Array.from(text.matchAll(/<< \/Length (\d+) >>\nstream\n(q [^\n]+ Q)\nendstream/g))) expect(m[2].length).toBe(Number(m[1]))
  })

  it('gives every page the paper asked for', () => {
    const pages = [page(1000, 1500), page(1600, 900)]
    expect(mediaBoxes(latin1(buildPdf(pages, { paper: 'a4-portrait', margin: 0 })))).toEqual([[595.28, 841.89], [595.28, 841.89]])
    expect(mediaBoxes(latin1(buildPdf(pages, { paper: 'a4-landscape', margin: 0 })))).toEqual([[841.89, 595.28], [841.89, 595.28]])
    expect(mediaBoxes(latin1(buildPdf(pages, { paper: 'auto', margin: 20 })))).toEqual([[595.28, 841.89], [841.89, 595.28]])
    // "fit": the page is the picture, as large as an A4 lying the same way.
    const fit = mediaBoxes(latin1(buildPdf(pages, { paper: 'fit', margin: 50 })))
    expect(fit[0][0] / fit[0][1]).toBeCloseTo(1000 / 1500, 3)
    expect(fit[1]).toEqual([841.89, 473.56])
    expect(matrices(latin1(buildPdf(pages, { paper: 'fit', margin: 50 })))[1]).toEqual([841.89, 473.56, 0, 0])
  })

  it('scales a picture to sit inside the margins, same shape, in the middle, the right way up', () => {
    const margin = 10 * MM
    // Wide picture on an upright page: the width is what limits it.
    const [w1, h1, x1, y1] = matrices(latin1(buildPdf([page(2000, 1000)], { paper: 'a4-portrait', margin })))[0]
    expect(w1).toBeCloseTo(A4.w - 2 * margin, 1)
    expect(h1).toBeCloseTo((A4.w - 2 * margin) / 2, 1)
    expect(x1).toBeCloseTo(margin, 1)
    expect(y1).toBeCloseTo((A4.h - h1) / 2, 1)
    // Tall picture on a page lying down: the height limits it.
    const [w2, h2, x2, y2] = matrices(latin1(buildPdf([page(1000, 2000)], { paper: 'a4-landscape', margin })))[0]
    expect(h2).toBeCloseTo(A4.w - 2 * margin, 1)
    expect(w2).toBeCloseTo((A4.w - 2 * margin) / 2, 1)
    expect(y2).toBeCloseTo(margin, 1)
    expect(x2).toBeCloseTo((A4.h - w2) / 2, 1)
    // Both numbers positive: nothing mirrored or upside down.
    for (const n of [w1, h1, w2, h2]) expect(n).toBeGreaterThan(0)
  })

  it('refuses nothing to print, things that are not JPEG and pictures without a size', () => {
    expect(() => buildPdf([], A4_PORTRAIT)).toThrow('Chưa có trang nào')
    expect(() => buildPdf([{ jpeg: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), width: 10, height: 10 }], A4_PORTRAIT)).toThrow('Trang 1 không phải ảnh JPEG')
    expect(() => buildPdf([page(10, 10), { jpeg: new Uint8Array(0), width: 10, height: 10 }], A4_PORTRAIT)).toThrow('Trang 2')
    for (const bad of [0, -5, NaN, Infinity]) expect(() => buildPdf([page(bad, 100)], A4_PORTRAIT)).toThrow('không có kích thước')
  })

  it('handles 50 pages, and knows the size before building', () => {
    const pages = Array.from({ length: 50 }, (_, n) => page(800 + n, 1200 - n, 2000 + n * 37, n + 1))
    const pdf = buildPdf(pages, { paper: 'auto', margin: 28 })
    const text = latin1(pdf)
    const { offsets, size } = readXref(text)
    expect(size).toBe(153)
    for (let id = 1; id < size; id++) expect(text.startsWith(`${id} 0 obj\n`, offsets[id])).toBe(true)
    expect(text).toContain('/Count 50 ')
    expect(mediaBoxes(text)).toHaveLength(50)
    expect(pdfSize(pages, { paper: 'auto', margin: 28 })).toBe(pdf.length)
    expect(pdfSize([], A4_PORTRAIT)).toBe(0)
  })

  it('never adds more around the pictures than pdfOverhead says', () => {
    for (const count of [1, 3, 50]) {
      for (const paper of ['a4-portrait', 'a4-landscape', 'auto', 'fit'] as Paper[]) {
        const heavy = fakeJpeg(3_000_000) // one picture shared by every page: only its length matters here
        const pages = Array.from({ length: count }, (_, n) => ({ jpeg: heavy, width: 12345 + n, height: 9876 }))
        const pictures = pages.reduce((s, p) => s + p.jpeg.length, 0)
        expect(pdfSize(pages, { paper, margin: 56.69 }) - pictures).toBeLessThanOrEqual(pdfOverhead(count))
      }
    }
  })

  it('names the colour space after the JPEG it holds', () => {
    expect(jpegChannels(fakeJpeg(100, 1))).toBe(1)
    expect(jpegChannels(fakeJpeg(100, 3))).toBe(3)
    expect(jpegChannels(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 1, 2, 3, 4, 5, 6]))).toBe(3)
    expect(latin1(buildPdf([{ jpeg: fakeJpeg(100, 1), width: 10, height: 10 }], A4_PORTRAIT))).toContain('/ColorSpace /DeviceGray ')
    expect(latin1(buildPdf([{ jpeg: fakeJpeg(100, 4), width: 10, height: 10 }], A4_PORTRAIT))).toContain('/ColorSpace /DeviceCMYK /Decode [1 0 1 0 1 0 1 0] ')
  })
})

describe('pageLayout', () => {
  it('enlarges a small picture to fill the page and keeps a huge margin from swallowing the sheet', () => {
    expect(pageLayout(100, 100, { paper: 'a4-portrait', margin: 0 })).toEqual({ pageW: 595.28, pageH: 841.89, x: 0, y: 123.31, w: 595.28, h: 595.28 })
    const l = pageLayout(100, 100, { paper: 'a4-portrait', margin: 5000 })
    expect(l.w).toBeGreaterThan(100)
    expect(l.x + l.w).toBeLessThanOrEqual(l.pageW)
    for (const margin of [-10, NaN]) expect(pageLayout(100, 100, { paper: 'a4-portrait', margin }).x).toBe(0)
  })

  it('stays on the page for odd shapes', () => {
    for (const paper of ['a4-portrait', 'a4-landscape', 'auto', 'fit'] as Paper[]) {
      for (const [w, h] of [[1, 1], [1, 9000], [9000, 1], [4032, 3024], [3024, 4032]]) {
        const l = pageLayout(w, h, { paper, margin: 28.35 })
        expect(l.x >= 0 && l.y >= 0 && l.w > 0 && l.h > 0).toBe(true)
        expect(l.x + l.w).toBeLessThanOrEqual(l.pageW + 0.011)
        expect(l.y + l.h).toBeLessThanOrEqual(l.pageH + 0.011)
      }
    }
  })
})

describe('squeezePages', () => {
  it('leaves everything alone when it already fits', async () => {
    const squeeze = jest.fn(async () => 0)
    expect(byteCap([100, 200, 300], 600)).toBe(Infinity)
    expect(byteCap([], 0)).toBe(Infinity)
    expect(await squeezePages([100, 200, 300], 600, squeeze)).toBe(600)
    expect(squeeze).not.toHaveBeenCalled()
  })

  it('caps the heavy pictures evenly and leaves the light ones as they are', () => {
    expect(byteCap([4000, 1000, 5000], 5000)).toBe(2000) // 1000 + 2000 + 2000
    expect(byteCap([700_000, 26_000, 6000], 300_000)).toBe(268_000)
    expect(byteCap([500, 500], 600)).toBe(300)
    expect(byteCap([500, 500], 0)).toBe(0)
    expect(byteCap([500, 500], -100)).toBe(0)
  })

  it('touches only the heavy pages and passes what one saves on to the next', async () => {
    const asked: [number, number][] = []
    // An encoder that always lands a fifth under what it is allowed.
    const total = await squeezePages([4000, 1000, 5000], 5000, async (i, max) => { asked.push([i, max]); return Math.floor(max * 0.8) })
    expect(asked).toEqual([[0, 2000], [2, 2400]]) // page 2 is never squeezed; page 3 gets the 400 page 1 left
    expect(total).toBe(1600 + 1000 + 1920)
  })

  it('reports the real total when pages cannot get small enough', async () => {
    expect(await squeezePages([4000, 4000], 1000, async () => 900)).toBe(1800)
    expect(await squeezePages([4000, 4000], 0, async (_, max) => { expect(max).toBe(1); return 50 })).toBe(100)
  })
})

it('pdfFileName keeps Vietnamese names and drops what a file name cannot hold', () => {
  expect(pdfFileName('')).toBe('tai-lieu.pdf')
  expect(pdfFileName('   ')).toBe('tai-lieu.pdf')
  expect(pdfFileName('.pdf')).toBe('tai-lieu.pdf')
  expect(pdfFileName('Hồ sơ xin việc')).toBe('Hồ sơ xin việc.pdf')
  expect(pdfFileName('cccd.PDF')).toBe('cccd.pdf')
  expect(pdfFileName('a/b\\c:d*e?"f<g>h|i')).toBe('a b c d e f g h i.pdf')
  expect(pdfFileName('hoa-don\n\tthang 12. ')).toBe('hoa-don thang 12.pdf')
  expect(pdfFileName('x'.repeat(500))).toHaveLength(124)
})
