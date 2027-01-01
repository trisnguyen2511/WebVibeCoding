// Bàn Xây AR — the printed mat: what is on the paper, and where.
//
// The mat is the shared origin of every phone in the room, so its layout is a contract: changing a code, a size or a
// position makes every sheet already printed useless. Lengths here are in cells (one block); printed on A4 a cell is
// 16 mm, but nothing depends on that — a bigger print or a tablet screen works the same.

/** Board size in cells: across the page, down the page, and up. */
export const SIZE_X = 12
export const SIZE_Z = 15
export const SIZE_Y = 12

/** Millimetres per cell on an A4 sheet. */
export const CELL_MM = 16
export const PAGE_MM = { w: 210, h: 297 } as const

export const MARKER_COLS = 4
export const MARKER_ROWS = 5
/** Marker centres are 3 cells apart; the black square is 2.5 cells wide, so there is always white paper around it. */
export const MARKER_PITCH = 3
export const MARKER_SIZE = 2.5
/** 5×5 code bits inside a one-module black frame. */
export const MARKER_BITS = 5
export const MARKER_MODULES = MARKER_BITS + 2

/**
 * One 25-bit code per marker (bit y*5+x, 1 = white), at least CODE_DISTANCE bits apart from each other and from
 * themselves in every rotation — so a couple of misread bits still name the right marker, the right way up.
 */
export const CODES: readonly number[] = [
  0x0018bbd, 0x1bd1ac6, 0x1772ab4, 0x03f49af, 0x058536a,
  0x09e7770, 0x1180fe7, 0x1453c2f, 0x188ce59, 0x064ab52,
  0x0d93e14, 0x0fd26ae, 0x084febe, 0x1f24171, 0x042cae1,
  0x1e07428, 0x1f14483, 0x1c59bf0, 0x1c5525d, 0x12ab052,
]
export const CODE_DISTANCE = 9

/** Centre of a marker, in cells from the middle of the mat: x to the right, y down the page. */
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

/** Every black rectangle of the mat in millimetres from the page's top left: runs of black modules, row by row. */
export function matRects(): Rect[] {
  const module = (MARKER_SIZE * CELL_MM) / MARKER_MODULES
  const rects: Rect[] = []
  CODES.forEach((code, id) => {
    const c = markerCenter(id)
    const left = PAGE_MM.w / 2 + (c.x - MARKER_SIZE / 2) * CELL_MM
    const top = PAGE_MM.h / 2 + (c.y - MARKER_SIZE / 2) * CELL_MM
    for (let row = 0; row < MARKER_MODULES; row++) {
      let start = -1
      for (let col = 0; col <= MARKER_MODULES; col++) {
        const black = col < MARKER_MODULES && isBlack(code, col, row)
        if (black && start < 0) start = col
        if (!black && start >= 0) {
          rects.push({ x: left + start * module, y: top + row * module, w: (col - start) * module, h: module })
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

/** The mat as a one-page A4 PDF, drawn with plain rectangles so it prints sharp at any size. */
export function matPdf(): string {
  const pt = 72 / 25.4
  const n = (v: number) => v.toFixed(3)
  // Neighbouring rows overlap by a hair: some printers and viewers draw a white line between touching rectangles.
  const lap = 0.05
  const draw = matRects().map((r) => `${n(r.x * pt)} ${n((PAGE_MM.h - r.y - r.h - lap) * pt)} ${n(r.w * pt)} ${n((r.h + lap) * pt)} re`).join('\n')
  // Standard PDF fonts have no Vietnamese letters, so the caption goes without accents.
  const line = (size: number, y: number, text: string) => `BT /F1 ${size} Tf ${n(25 * pt)} ${n(y * pt)} Td (${text}) Tj ET`
  const content = [
    '0 g', draw, 'f',
    line(13, 280, 'Ban Xay AR'),
    '0.35 g',
    line(9, 274, 'Dat giay phang giua ban. Moi dien thoai cung nhin vao to giay nay.'),
    line(9, 14, 'In tren giay A4 trang, muc den. Khong dung giay bong.'),
  ].join('\n')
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
