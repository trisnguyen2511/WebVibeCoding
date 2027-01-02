// What every view over the camera picture needs: looking through the phone's own lens, and name tags.
import * as THREE from 'three'
import type { Vec3 } from '@/lib/games/ar/anchor'
import type { Frame } from '@/lib/games/ar/engine'

const NEAR = 0.03
const FAR = 200

/** Puts the camera where the phone is. Its `matrixAutoUpdate` must be off. */
export function lookThrough(camera: THREE.PerspectiveCamera, { p, R }: NonNullable<Frame['eye']>, lens: Frame['lens']) {
  camera.matrix.set(R[0], R[1], R[2], p[0], R[3], R[4], R[5], p[1], R[6], R[7], R[8], p[2], 0, 0, 0, 1)
  camera.matrixWorldNeedsUpdate = true
  camera.projectionMatrix.set(lens.x, 0, lens.cx, 0, 0, lens.y, lens.cy, 0, 0, 0, -(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR), 0, 0, -1, 0)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

/** Which way a spot on the screen looks (-1..1, up is +); the crosshair in the middle, which need not be the middle of the lens. */
export function aimed({ R }: NonNullable<Frame['eye']>, lens: Frame['lens'], [x, y]: readonly [number, number] = [0, 0]): Vec3 {
  const a = [(x + lens.cx) / lens.x, (y + lens.cy) / lens.y, -1]
  const n = Math.hypot(...a)
  return [0, 1, 2].map((i) => (R[i * 3] * a[0] + R[i * 3 + 1] * a[1] + R[i * 3 + 2] * a[2]) / n) as Vec3
}

/** A way on the screen (up is away from the player) laid down on the table: works looking across it as well as straight down. */
export function turned(eye: Frame['eye'], x: number, up: number): { x: number; z: number } {
  if (!eye) return { x, z: -up }
  const { R } = eye
  const [ux, uz] = [R[1] - R[2], R[7] - R[8]]
  const n = Math.hypot(ux, uz) || 1
  const [fx, fz] = [ux / n, uz / n]
  return { x: fx * up - fz * x, z: fz * up + fx * x }
}

/**
 * Gets everything in the scene ready to be drawn, hidden things too. Otherwise the game halts for a moment the first time
 * something appears. `coloured`: what will give each of its pieces a colour of its own, which makes it another program.
 */
export function warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, coloured: readonly THREE.InstancedMesh[] = []) {
  const white = new THREE.Color(1, 1, 1)
  for (const mesh of coloured) if (!mesh.instanceColor) mesh.setColorAt(0, white)
  renderer.compile(scene, camera)
}

/** A name that shows through walls: finding each other matters more than hiding. */
/** One sign as big as a hand, always facing the camera. */
export function emoji(sign: string): THREE.Sprite {
  const image = document.createElement('canvas')
  image.width = image.height = 128
  const g = image.getContext('2d')
  if (g) {
    g.font = '96px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(sign, 64, 70)
  }
  const map = new THREE.CanvasTexture(image)
  map.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true }))
  sprite.scale.setScalar(0.15)
  return sprite
}

export function nameTag(name: string, color: string): THREE.Sprite {
  const image = document.createElement('canvas')
  image.width = 256
  image.height = 64
  const g = image.getContext('2d')
  if (g) {
    g.font = '600 34px Inter, system-ui, sans-serif'
    const w = Math.min(252, g.measureText(name).width + 36)
    g.fillStyle = color
    g.beginPath()
    // Not on iOS 15.
    if (typeof g.roundRect === 'function') g.roundRect(128 - w / 2, 4, w, 56, 28)
    else g.rect(128 - w / 2, 4, w, 56)
    g.fill()
    g.fillStyle = '#08080E'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(name, 128, 34, 224)
  }
  const map = new THREE.CanvasTexture(image)
  map.colorSpace = THREE.SRGBColorSpace
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }))
  label.renderOrder = 10
  return label
}

/** Seen from the same place, give or take what nobody can see. */
export function same(a: Frame, b: Frame): boolean {
  if (!a.eye || !b.eye) return a.eye === b.eye
  const { eye } = b
  return a.steady === b.steady && a.lens.x === b.lens.x && a.lens.y === b.lens.y && a.lens.cx === b.lens.cx && a.lens.cy === b.lens.cy
    && a.eye.p.every((v, i) => Math.abs(v - eye.p[i]) < 1e-4) && a.eye.R.every((v, i) => Math.abs(v - eye.R[i]) < 1e-4)
}
