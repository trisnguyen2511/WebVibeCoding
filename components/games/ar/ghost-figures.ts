// Săn Ma Quanh Phòng — ghosts made of balls of clay. One unit tall, looking towards +z, the middle at the origin.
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
  deo: { body: '#BDF3CF', shade: '#74D8A0', eye: '#0C3B24', halo: '#63E6A0' },
  con: { body: '#D8FBE3', shade: '#8FE5B3', eye: '#0C3B24', halo: '#63E6A0' },
  ninja: { body: '#8F8BB5', shade: '#5F5B87', eye: '#14142B', halo: '#8C95FF' },
}
export const haloOf = (k: GhostKind) => LOOK[k].halo

export function ghost(kind: GhostKind): THREE.BufferGeometry {
  const { body, shade, eye } = LOOK[kind]
  const list: Box[] = [
    [0.7, 0.9, 0.64, 0, 0.12, 0, body, 'vien'],
    // A hem of dabs all around, and a tail: it trails.
    ...Array.from({ length: 8 }, (_, n): Box => {
      const a = (n / 8) * Math.PI * 2
      return [0.27, n % 2 ? 0.34 : 0.26, 0.27, Math.cos(a) * 0.23, n % 2 ? -0.28 : -0.24, Math.sin(a) * 0.2, n % 2 ? shade : body, 'cau']
    }),
    [0.3, 0.3, 0.3, 0, -0.36, -0.06, shade, 'cau'],
    [0.18, 0.2, 0.18, 0.02, -0.53, -0.14, shade, 'cau'],
    // Little arms.
    [0.17, 0.17, 0.27, -0.37, 0.0, 0.12, body, 'cau'], [0.17, 0.17, 0.27, 0.37, 0.0, 0.12, body, 'cau'],
  ]
  const big = kind === 'nhat' || kind === 'con' ? 0.17 : 0.13
  /** Something on the face; it lies as far forward as the face does there. */
  const on = (x: number, y: number, w: number, h: number, color: string, out = 0, deep = 0.06) => list.push([w, h, deep, x, y, out + 0.31 * Math.sqrt(Math.max(0, 1 - (x / 0.35) ** 2 - (Math.max(0, y - 0.22) / 0.35) ** 2)), color, 'cau'])
  for (const s of [-1, 1]) {
    on(0.145 * s, 0.17, big, big * 1.4, eye)
    if (kind !== 'chua') on(0.145 * s + 0.025, 0.215, 0.045, 0.055, '#FFFFFF', 0.025, 0.04)
    if (kind !== 'nhanh' && kind !== 'giap' && kind !== 'ninja') on(0.24 * s, 0.05, 0.11, 0.07, kind === 'nhat' ? '#FF7DB5' : '#FF9E9E')
  }
  if (kind === 'nhat') on(0, 0.03, 0.08, 0.06, eye)
  else if (kind === 'nhanh') { on(0, 0.0, 0.2, 0.05, eye); for (const s of [-1, 1]) list.push([0.14, 0.13, 0.34, 0.17 * s, 0.5, -0.16, shade, 'cau']) } else if (kind !== 'ninja') { on(0, -0.03, 0.17, 0.14, kind === 'chua' ? '#2A1266' : eye); on(0, -0.065, 0.09, 0.055, '#FF8FA0', 0.02, 0.05) }
  if (kind === 'giap') list.push([0.8, 0.2, 0.74, 0, 0.42, 0, '#8A93A6', 'tru'], [0.68, 0.5, 0.64, 0, 0.5, 0, '#A2ABBD', 'cau'], [0.44, 0.08, 0.14, 0.5, 0.42, 0, '#5B6376'], [0.14, 0.14, 0.14, 0, 0.76, 0, '#F4B72E', 'cau'])
  if (kind === 'deo' || kind === 'con') {
    // Two knobs, as if it were about to come apart already.
    for (const s of [-1, 1]) list.push([0.12, 0.22, 0.12, 0.16 * s, 0.6, 0, shade, 'cau'], [0.2, 0.2, 0.2, 0.2 * s, 0.74, 0, '#FF9CCB', 'cau'])
  }
  if (kind === 'ninja') {
    // Only the eyes show.
    list.push([0.76, 0.3, 0.7, 0, -0.03, 0.005, shade, 'vien'], [0.75, 0.15, 0.69, 0, 0.36, 0, '#EE6A62', 'tru'])
    for (const s of [-1, 1]) list.push([0.1, 0.34, 0.07, 0.09 * s, 0.26, -0.4, '#EE6A62', 'vien'])
  }
  if (kind === 'vang') list.push([0.12, 0.12, 0.12, 0.3, 0.5, 0.1, '#FFFFFF', 'cau'], [0.08, 0.08, 0.08, -0.34, 0.4, 0.2, '#FFFFFF', 'cau'])
  if (kind === 'chua') {
    list.push([0.56, 0.15, 0.52, 0, 0.55, 0, '#F4B72E', 'tru'])
    for (const [x, z] of [[-0.21, 0.13], [0, 0.22], [0.21, 0.13], [-0.13, -0.18], [0.13, -0.18]]) list.push([0.12, 0.26, 0.12, x, 0.68, z, '#FFD23F', 'cau'])
    list.push([0.1, 0.1, 0.08, 0, 0.55, 0.26, '#EE6A62', 'cau'])
    on(-0.15, 0.3, 0.19, 0.055, '#2A1266'); on(0.15, 0.3, 0.19, 0.055, '#2A1266')
    on(-0.05, 0.01, 0.05, 0.07, '#FFFFFF', 0.025, 0.04); on(0.05, 0.01, 0.05, 0.07, '#FFFFFF', 0.025, 0.04)
  }
  return boxes(list, 0.05, 3)
}
/** Somebody's phone, screen towards -z. */
export const phone = (color: string) => boxes([[0.085, 0.17, 0.014, 0, 0, 0, color], [0.072, 0.15, 0.004, 0, 0, 0.008, '#14141F'], [0.05, 0.05, 0.05, 0, -0.06, -0.03, '#7C5CD0']], 0.01, 2)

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
