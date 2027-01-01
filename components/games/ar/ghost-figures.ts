// Săn Ma Quanh Phòng — ghosts made of little boxes. One unit tall, looking towards +z, the middle at the origin.
import * as THREE from 'three'
import type { GhostKind } from '@/lib/games/ar/ghost'
import { boxes, type Box } from './boxes'

const LOOK: Record<GhostKind, { body: string; shade: string; eye: string; halo: string }> = {
  thuong: { body: '#F4F6FF', shade: '#CBD3F5', eye: '#14142B', halo: '#A9B8FF' },
  nhat: { body: '#FFE0EF', shade: '#F5B5D3', eye: '#4A1030', halo: '#FF9CCB' },
  nhanh: { body: '#D5FBFF', shade: '#8FE3EF', eye: '#063A44', halo: '#5FE3FF' },
  giap: { body: '#E4EBD8', shade: '#B6C4A0', eye: '#1E2A12', halo: '#B7E07A' },
  tang: { body: '#D9C8FF', shade: '#AD90F0', eye: '#1E0B4A', halo: '#9F6BFF' },
  vang: { body: '#FFE27A', shade: '#F4B72E', eye: '#4A2E00', halo: '#FFD23F' },
  chua: { body: '#B49BFF', shade: '#7452D8', eye: '#FFF3B0', halo: '#8B5CFF' },
}
export const haloOf = (k: GhostKind) => LOOK[k].halo

export function ghost(kind: GhostKind): THREE.BufferGeometry {
  const { body, shade, eye } = LOOK[kind]
  const list: Box[] = [
    [0.62, 0.62, 0.54, 0, 0.08, 0, body],
    [0.5, 0.14, 0.42, 0, 0.46, 0, body],
    [0.3, 0.08, 0.26, 0, 0.56, 0, body],
    [0.66, 0.16, 0.58, 0, -0.2, 0, shade],
    // A ragged hem, long behind: it trails.
    ...[-0.27, -0.135, 0, 0.135, 0.27].flatMap((x, n): Box[] => {
      const down = n % 2 ? 0.2 : 0.1
      return [[0.132, down, 0.16, x, -0.27 - down / 2, 0.19, n % 2 ? shade : body], [0.132, down + 0.1, 0.16, x, -0.27 - down / 2 - 0.05, -0.19, n % 2 ? body : shade]]
    }),
    [0.52, 0.2, 0.26, 0, -0.34, -0.02, shade],
    [0.2, 0.16, 0.18, 0, -0.5, -0.12, shade],
    // Little arms.
    [0.14, 0.14, 0.24, -0.38, 0.02, 0.14, body], [0.14, 0.14, 0.24, 0.38, 0.02, 0.14, body],
  ]
  const big = kind === 'nhat' ? 0.17 : 0.13
  list.push([big, big * 1.35, 0.04, -0.15, 0.17, 0.275, eye], [big, big * 1.35, 0.04, 0.15, 0.17, 0.275, eye])
  if (kind !== 'chua') list.push([0.045, 0.06, 0.02, -0.12, 0.21, 0.3, '#FFFFFF'], [0.045, 0.06, 0.02, 0.18, 0.21, 0.3, '#FFFFFF'])
  if (kind === 'nhat') list.push([0.1, 0.05, 0.02, -0.24, 0.02, 0.275, '#FF7DB5'], [0.1, 0.05, 0.02, 0.24, 0.02, 0.275, '#FF7DB5'], [0.07, 0.05, 0.03, 0, -0.01, 0.275, eye])
  else if (kind === 'nhanh') list.push([0.2, 0.05, 0.03, 0, -0.02, 0.275, eye], [0.12, 0.1, 0.3, -0.16, 0.52, -0.2, shade], [0.12, 0.1, 0.3, 0.16, 0.52, -0.2, shade])
  else list.push([0.16, 0.13, 0.03, 0, -0.05, 0.275, eye], [0.08, 0.05, 0.02, 0, -0.08, 0.295, '#FF6B8A'])
  if (kind === 'giap') list.push([0.74, 0.2, 0.66, 0, 0.5, 0, '#8A93A6'], [0.64, 0.14, 0.56, 0, 0.66, 0, '#A2ABBD'], [0.4, 0.06, 0.1, 0.52, 0.48, 0, '#5B6376'])
  if (kind === 'vang') list.push([0.1, 0.1, 0.1, 0.3, 0.5, 0.1, '#FFFFFF'], [0.07, 0.07, 0.07, -0.34, 0.36, 0.2, '#FFFFFF'])
  if (kind === 'chua') {
    list.push([0.56, 0.1, 0.5, 0, 0.6, 0, '#F4B72E'])
    for (const [x, z] of [[-0.22, 0.19], [0, 0.21], [0.22, 0.19], [-0.22, -0.19], [0.22, -0.19]]) list.push([0.1, 0.18, 0.1, x, 0.72, z, '#FFD23F'])
    list.push([0.2, 0.06, 0.03, -0.15, 0.31, 0.28, '#2A1266'], [0.2, 0.06, 0.03, 0.15, 0.31, 0.28, '#2A1266'], [0.06, 0.07, 0.03, -0.06, -0.01, 0.295, '#FFFFFF'], [0.06, 0.07, 0.03, 0.06, -0.01, 0.295, '#FFFFFF'])
  }
  return boxes(list)
}
/** Somebody's phone, screen towards -z. */
export const phone = (color: string) => boxes([[0.085, 0.17, 0.014, 0, 0, 0, color], [0.072, 0.15, 0.004, 0, 0, 0.008, '#14141F'], [0.05, 0.05, 0.05, 0, -0.06, -0.03, '#3B2470']])

/** A soft round light. */
export function glow(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  if (g) {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,255,255,0.75)')
    r.addColorStop(0.45, 'rgba(255,255,255,0.22)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
  }
  return new THREE.CanvasTexture(c)
}
