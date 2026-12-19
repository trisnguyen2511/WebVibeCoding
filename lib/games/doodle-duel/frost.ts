// ❄️ Kính Đóng Băng — the screen frosts over; wipe it with your hand.
// The overlay keeps a coarse grid of cells so we know how much is clear.

export const FROST = {
  cols: 10,
  rows: 16,
  /** Wipe radius in screen px. */
  radius: 42,
  /** Fraction of cells that must be clear to melt the rest. */
  clearAt: 0.6,
  /** The frosted band, as fractions of screen height (keeps the HP bars and cards readable). */
  top: 0.1,
  bottom: 0.8,
}

export interface FrostGrid {
  cols: number
  rows: number
  /** 1 = frosted, 0 = wiped. */
  cells: number[]
}

export function frostGrid(cols = FROST.cols, rows = FROST.rows): FrostGrid {
  return { cols, rows, cells: Array.from({ length: cols * rows }, () => 1) }
}

/** Wipes every cell whose centre is within r of (x, y) on a w×h screen; returns how many were cleared. */
export function wipeFrost(g: FrostGrid, x: number, y: number, r: number, w: number, h: number): number {
  const cw = w / g.cols
  const ch = h / g.rows
  let n = 0
  for (let row = 0; row < g.rows; row++) {
    for (let col = 0; col < g.cols; col++) {
      const i = row * g.cols + col
      if (!g.cells[i]) continue
      if (Math.hypot((col + 0.5) * cw - x, (row + 0.5) * ch - y) <= r + Math.min(cw, ch) / 2) {
        g.cells[i] = 0
        n++
      }
    }
  }
  return n
}

export function frostClearedFraction(g: FrostGrid): number {
  return g.cells.filter((c) => c === 0).length / g.cells.length
}
