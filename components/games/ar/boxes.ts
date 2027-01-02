// Figures made of little boxes, in one piece and with the light painted on.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Size, middle, colour. */
export type Box = [w: number, h: number, d: number, x: number, y: number, z: number, color: string]

const LIGHT = [0.86, 0.7, 1.1, 0.5, 0.95, 0.78]

export function boxes(list: Box[]): THREE.BufferGeometry {
  const parts = list.map(([w, h, d, x, y, z, color]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z)
    const c = new THREE.Color(color)
    g.setAttribute('color', new THREE.Float32BufferAttribute(LIGHT.flatMap((v) => Array.from({ length: 4 }, () => [c.r * v, c.g * v, c.b * v]).flat()), 3))
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    return g
  })
  const all = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return all
}

/** Anything small and hard, in whatever colour: splinters, chips. */
export const splinter = () => boxes([[1, 1, 1, 0, 0, 0, '#FFFFFF']])
