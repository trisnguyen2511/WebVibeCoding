// Xây Khối AR — the printed sheet: what is on the paper, and where.
//
// The sheet is the shared origin of every phone, so its layout is a contract: changing a code, a size or a position
// makes every sheet already printed useless. Lengths are in centimetres on A4 paper.
//
// Six big markers rather than many small ones: lying on the floor, the sheet must still be readable by someone standing.

export const PAGE_MM = { w: 210, h: 297 } as const
/** Sheet units (centimetres) to metres. */
export const METRES = 0.01

export const MARKER_COLS = 2
export const MARKER_ROWS = 3
/** Marker centres are 9 cm apart and the black square is 8 cm wide, so there is always white paper around it. */
export const MARKER_PITCH = 9
export const MARKER_SIZE = 8
/** 5×5 code bits inside a one-module black frame. */
export const MARKER_BITS = 5
export const MARKER_MODULES = MARKER_BITS + 2

/**
 * One 25-bit code per marker (bit y*5+x, 1 = white), at least CODE_DISTANCE bits apart from each other and from
 * themselves in every rotation — so a couple of misread bits still name the right marker, the right way up.
 */
export const CODES: readonly number[] = [0x0018bbd, 0x1bd1ac6, 0x1772ab4, 0x03f49af, 0x058536a, 0x09e7770]
export const CODE_DISTANCE = 9

/** Centre of a marker, from the middle of the sheet: x to the right, y down the page. */
export function markerCenter(id: number): { x: number; y: number } {
  const col = id % MARKER_COLS
  const row = Math.floor(id / MARKER_COLS)
  return { x: (col - (MARKER_COLS - 1) / 2) * MARKER_PITCH, y: (row - (MARKER_ROWS - 1) / 2) * MARKER_PITCH }
}

/** Corners of a marker's black square, clockwise from its top left as printed. */
export function markerCorners(id: number): [number, number][] {
  const { x, y } = markerCenter(id)
  const h = MARKER_SIZE / 2
  return [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]
}

export interface Rect { x: number; y: number; w: number; h: number }

/** Every black rectangle of the sheet in millimetres from the page's top left: runs of black modules, row by row. */
export function matRects(): Rect[] {
  const bit = (MARKER_SIZE * 10) / MARKER_MODULES
  const rects: Rect[] = []
  CODES.forEach((code, id) => {
    const c = markerCenter(id)
    const left = PAGE_MM.w / 2 + (c.x - MARKER_SIZE / 2) * 10
    const top = PAGE_MM.h / 2 + (c.y - MARKER_SIZE / 2) * 10
    for (let row = 0; row < MARKER_MODULES; row++) {
      let start = -1
      for (let col = 0; col <= MARKER_MODULES; col++) {
        const black = col < MARKER_MODULES && isBlack(code, col, row)
        if (black && start < 0) start = col
        if (!black && start >= 0) {
          rects.push({ x: left + start * bit, y: top + row * bit, w: (col - start) * bit, h: bit })
          start = -1
        }
      }
    }
  })
  return rects
}

/** Is this module of a marker black? The frame always is. */
export function isBlack(code: number, col: number, row: number): boolean {
  if (col === 0 || row === 0 || col === MARKER_MODULES - 1 || row === MARKER_MODULES - 1) return true
  return ((code >> ((row - 1) * MARKER_BITS + (col - 1))) & 1) === 0
}

/** The sheet as a one-page A4 PDF, drawn with plain rectangles so it prints sharp at any size. */
export function matPdf(): string {
  const pt = 72 / 25.4
  const n = (v: number) => v.toFixed(3)
  // Neighbouring rows overlap by a hair: some printers and viewers draw a white line between touching rectangles.
  const lap = 0.05
  const draw = matRects().map((r) => `${n(r.x * pt)} ${n((PAGE_MM.h - r.y - r.h - lap) * pt)} ${n(r.w * pt)} ${n((r.h + lap) * pt)} re`).join('\n')
  // Standard PDF fonts have no Vietnamese letters, so the caption goes without accents.
  const line = (size: number, y: number, text: string) => `BT /F1 ${size} Tf ${n(20 * pt)} ${n(y * pt)} Td (${text}) Tj ET`
  const content = ['0 g', draw, 'f', '0.35 g', line(9, 11, 'Xay Khoi AR - dat to giay nam phang duoi san, mat in huong len. In dung kho A4, ti le 100%.')].join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(PAGE_MM.w * pt)} ${n(PAGE_MM.h * pt)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => {
    const at = pdf.length
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
    return at
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  return `${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
}
