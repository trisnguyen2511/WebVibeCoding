// Đồ hoạ Mới: the HUD card list keeps each card's name label under its 3D
// stone tablet (the scene reports the slabs' screen rects in rt.tabletScreen).
// DOM-only helpers for battle.tsx's follow loop, kept apart so they can be tested.

import { labelBand, labelBottom, labelCentreX } from '@/lib/games/doodle-duel/tablet-layout'

export interface SlabRect {
  x: number
  y: number
  w: number
  h: number
}

function listItems(row: HTMLElement): HTMLElement[] {
  return (Array.from(row.children) as HTMLElement[]).filter((el) => el.getAttribute('role') === 'listitem')
}

/** Move each card of `row` (inside `root`) under its slab; a card whose slab isn't on screen is hidden. */
export function placeTabletLabels(row: HTMLElement, root: HTMLElement, screen: readonly (SlabRect | null)[] | undefined): void {
  const a = row.getBoundingClientRect()
  const b = root.getBoundingClientRect()
  const rowTop = a.top - b.top
  const band = labelBand(rowTop, row.offsetHeight, b.height)
  const items = listItems(row)
  for (let i = 0; i < 4 && i < items.length; i++) {
    const li = items[i]
    const t = screen?.[i] ?? null
    const cx = t ? t.x + t.w / 2 : -1
    // A slab turned out of view (party aim) takes its label with it.
    if (!t || cx < 0 || cx > b.width) {
      li.style.opacity = '0'
      continue
    }
    const left = a.left - b.left + li.offsetLeft
    const bottom = rowTop + li.offsetTop + li.offsetHeight
    const label = li.lastElementChild as HTMLElement | null
    const labelH = label?.offsetHeight || 20
    const want = labelBottom(t.y + t.h, labelH, band)
    // A slab half out of view (your set gliding round while you turn): keep its label readable on screen.
    const x = labelCentreX(cx, label?.offsetWidth ?? 0, b.width)
    li.style.transform = `translate(${Math.round(x - (left + li.offsetWidth / 2))}px, ${Math.round(want - bottom)}px)`
    li.style.opacity = ''
  }
}

/**
 * Back to the old renderer (the toggle, or the new one failed to start): its
 * cards sit in the strip again — drop the follow offsets and un-hide cards
 * whose slab never showed.
 */
export function clearTabletLabels(row: HTMLElement | null): void {
  if (!row) return
  for (const li of listItems(row)) {
    li.style.transform = ''
    li.style.opacity = ''
  }
}
