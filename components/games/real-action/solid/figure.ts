// Real Action, 3D picture — the animals as vinyl toys. One unit is 100 units of the flat picture, so both stand
// equally tall: feet on 0, top of the head near 4.3. They face +z.
import * as THREE from 'three'
import { FACES, type Mood } from '../look'

const INK = new THREE.MeshPhysicalMaterial({ color: '#14141F', roughness: 0.15, clearcoat: 1 })
const WHITE = new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.3, clearcoat: 0.6 })
const PINK = new THREE.MeshStandardMaterial({ color: '#FF8FA8', roughness: 0.7 })
const MOUTH = new THREE.MeshStandardMaterial({ color: '#8E2440', roughness: 0.6 })
const INNER = new THREE.MeshStandardMaterial({ color: '#4A2A1A', roughness: 0.8 })
const ball = new THREE.SphereGeometry(1, 40, 28)
const HEAD_Y = 3.25
const UPPER = 0.95, FORE = 0.95
const UP = new THREE.Vector3(0, 1, 0)

export interface Pose {
  mood: Mood
  /** From the middle of the feet, in the animal's own space. */
  left: THREE.Vector3
  right: THREE.Vector3
  hop?: number
  lean?: number
  /** −1…1 each way. */
  lookX?: number
  lookY?: number
  blink?: boolean
}

interface Arm { upper: THREE.Mesh; fore: THREE.Mesh; elbow: THREE.Mesh; hand: THREE.Mesh; side: 1 | -1 }

export class Figure {
  readonly group = new THREE.Group()
  private body = new THREE.Group()
  private head = new THREE.Group()
  private eyes: Record<Mood, THREE.Group>
  private mouths: Record<Mood, THREE.Object3D>
  private arms: Arm[]
  private own: { dispose(): void }[] = []

  constructor(readonly who: number) {
    const c = FACES[who]
    const skin = (color: string) => {
      const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 })
      this.own.push(m)
      return m
    }
    const main = skin(c.main), dark = skin(c.dark), light = skin(c.light), limbs = c.limb ? skin(c.limb) : main
    const beak = who === 6 ? skin('#FF9A3D') : light
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
      const mesh = new THREE.Mesh(g, m)
      mesh.position.set(x, y, z)
      mesh.scale.set(sx, sy, sz)
      mesh.castShadow = mesh.receiveShadow = true
      to.add(mesh)
      if (g !== ball) this.own.push(g)
      return mesh
    }
    const both = (f: (s: 1 | -1) => void) => { f(-1); f(1) }

    // Body: a pear.
    const line = [[0, 0.1], [0.5, 0.12], [0.86, 0.36], [0.93, 0.8], [0.82, 1.4], [0.62, 2.0], [0.45, 2.45], [0, 2.6]].map(([x, y]) => new THREE.Vector2(x, y))
    add(this.body, new THREE.LatheGeometry(new THREE.SplineCurve(line).getPoints(40), 48), main)
    add(this.body, ball, light, 0, 1.0, 0.33, 0.62, 0.74, 0.64)
    both((s) => add(this.body, ball, who === 6 ? beak : dark, s * 0.45, 0.17, 0.22, 0.38, 0.2, 0.56))
    if (who === 0 || who === 1 || who === 7) {
      const path = new THREE.CatmullRomCurve3([[0, 0.6, -0.7], [0.3, 0.6, -1.3], [0.75, 1.1, -1.5], [0.85, 1.75, -1.35]].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
      if (who !== 1) { add(this.body, new THREE.TubeGeometry(path, 24, 0.13, 12), main); add(this.body, ball, dark, 0.85, 1.75, -1.35, 0.15) }
      else for (let i = 0; i <= 12; i++) { const at = path.getPoint(i / 12), r = 0.16 + Math.sin((i / 12) * Math.PI * 0.86) * 0.28; add(this.body, ball, i > 9 ? light : main, at.x, at.y, at.z, r) }
    } else if (who === 4 || who === 5) add(this.body, ball, who === 4 ? light : dark, 0, 0.75, -0.92, 0.27)
    else if (who === 6) { const tail = add(this.body, new THREE.ConeGeometry(0.3, 0.6, 24), main, 0, 0.95, -0.95, 1, 1, 0.5); tail.rotation.x = -0.9 } else if (who === 3) {
      const curl = Array.from({ length: 22 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.55) * 0.13, 0.85 + Math.sin(i * 0.55) * 0.13, -0.85 - i * 0.02))
      add(this.body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curl), 50, 0.05, 8), dark)
    }

    // Head.
    this.head.position.y = HEAD_Y
    this.body.add(this.head)
    add(this.head, ball, main, 0, 0, 0, 1.08, 0.97, 0.98)
    both((s) => {
      if (who === 0 || who === 1) {
        const tall = who === 1 ? 0.95 : 0.72
        const ear = add(this.head, new THREE.ConeGeometry(0.38, tall, 32, 1), main, s * 0.62, 0.86 + tall * 0.18, 0, 1, 1, 0.55)
        ear.rotation.z = -s * 0.32
        const inner = add(this.head, new THREE.ConeGeometry(0.23, tall * 0.68, 32, 1), who === 1 ? INNER : PINK, s * 0.62, 0.84 + tall * 0.17, 0.14, 1, 1, 0.4)
        inner.rotation.z = -s * 0.32
      } else if (who === 2) add(this.head, ball, main, s * 0.47, 0.78, 0.25, 0.37)
      else if (who === 4) {
        const ear = add(this.head, ball, main, s * 0.44, 1.25, -0.05, 0.25, 0.66, 0.16)
        const inner = add(this.head, ball, PINK, s * 0.44, 1.24, 0.07, 0.13, 0.46, 0.09)
        ear.rotation.z = inner.rotation.z = -s * 0.2
      } else if (who === 5) add(this.head, ball, dark, s * 0.74, 0.74, -0.02, 0.33, 0.33, 0.2)
      else if (who === 7) { add(this.head, ball, main, s * 1.06, 0.08, 0, 0.34, 0.36, 0.16); add(this.head, ball, light, s * 1.07, 0.08, 0.11, 0.2, 0.22, 0.1) }
      else if (who === 3) {
        const ear = add(this.head, ball, dark, s * 0.82, 0.68, 0.18, 0.34, 0.42, 0.12)
        ear.rotation.set(0.5, 0, -s * 0.7)
      }
    })
    if (who === 5) both((s) => { const patch = add(this.head, ball, dark, s * 0.42, 0.13, 0.79, 0.27, 0.33, 0.14); patch.rotation.set(-0.1, s * 0.42, s * 0.5) })
    if (who === 6) { for (const a of [-0.5, 0, 0.5]) { const tuft = add(this.head, ball, main, Math.sin(a) * 0.34, 1.02 + Math.cos(a) * 0.1, 0, 0.1, a ? 0.24 : 0.32, 0.1); tuft.rotation.z = -a } }
    if (who === 7) { both((s) => add(this.head, ball, light, s * 0.36, 0.12, 0.55, 0.42, 0.44, 0.42)); add(this.head, ball, light, 0, -0.38, 0.62, 0.66, 0.42, 0.44); both((s) => add(this.head, ball, dark, s * 0.08, -0.2, 1.03, 0.04, 0.05, 0.03)) }
    if (who === 1) both((s) => add(this.head, ball, light, s * 0.42, -0.32, 0.5, 0.56, 0.48, 0.5))
    if (who === 0) for (const s of [-1, 0, 1]) { const stripe = add(this.head, ball, dark, s * 0.22, 0.84 - Math.abs(s) * 0.03, 0.47, 0.05, 0.2, 0.06); stripe.rotation.x = -0.75 }
    both((s) => add(this.head, ball, PINK, s * 0.68, -0.22, 0.7, 0.15, 0.1, 0.06))
    if (who === 4 || who === 5) { add(this.head, ball, light, 0, -0.3, 0.8, 0.34, 0.22, 0.24); add(this.head, ball, who === 4 ? PINK : INK, 0, -0.18, 1.03, who === 5 ? 0.12 : 0.09, 0.08, 0.06) }
    if (who === 4) add(this.head, new THREE.BoxGeometry(0.17, 0.17, 0.05), WHITE, 0, -0.52, 0.97)
    if (who === 0) { add(this.head, ball, light, 0, -0.3, 0.8, 0.34, 0.22, 0.24); add(this.head, ball, PINK, 0, -0.18, 1.03, 0.09, 0.07, 0.06) }
    if (who === 1) { add(this.head, ball, light, 0, -0.28, 0.86, 0.3, 0.23, 0.34); add(this.head, ball, INK, 0, -0.16, 1.2, 0.11, 0.09, 0.08) }
    if (who === 3) { const snout = add(this.head, new THREE.CylinderGeometry(0.32, 0.36, 0.3, 40), light, 0, -0.18, 0.99, 1, 1, 0.78); snout.rotation.x = Math.PI / 2; both((s) => add(this.head, ball, dark, s * 0.11, -0.18, 1.14, 0.05, 0.09, 0.03)) }

    const eyeX = who === 2 ? 0.47 : 0.4, eyeY = who === 2 ? 0.82 : 0.16, eyeZ = who === 2 ? 0.6 : who === 5 || who === 7 ? 0.93 : 0.87
    if (who === 2) both((s) => add(this.head, ball, WHITE, s * eyeX, eyeY, eyeZ - 0.13, 0.25, 0.25, 0.12))
    const ink = who === 5 ? WHITE : INK
    const arc = new THREE.TorusGeometry(0.15, 0.045, 12, 24, Math.PI * 0.85)
    const bar = new THREE.CapsuleGeometry(0.042, 0.19, 6, 12)
    this.own.push(arc, bar)
    const pair = (f: (to: THREE.Group, s: 1 | -1) => void) => { const g = new THREE.Group(); both((s) => f(g, s)); this.head.add(g); return g }
    const round = (sad: boolean) => pair((g, s) => {
      add(g, ball, ink, s * eyeX, eyeY, eyeZ, 0.125, 0.17, 0.07)
      if (who === 5) add(g, ball, INK, s * eyeX, eyeY - 0.01, eyeZ + 0.045, 0.08, 0.11, 0.04)
      add(g, ball, WHITE, s * eyeX + 0.04, eyeY + 0.07, eyeZ + 0.065, 0.04)
      if (sad) { const b = new THREE.Mesh(bar, INK); b.position.set(s * eyeX, eyeY + 0.3, eyeZ - 0.02); b.rotation.z = Math.PI / 2 - s * 0.35; g.add(b) }
    })
    this.eyes = {
      calm: round(false), sad: round(true),
      happy: pair((g, s) => { const m = new THREE.Mesh(arc, ink); m.position.set(s * eyeX, eyeY - 0.04, eyeZ + 0.03); m.rotation.z = Math.PI * 0.075; g.add(m) }),
      busy: pair((g, s) => { for (const k of [1, -1]) { const m = new THREE.Mesh(bar, ink); m.position.set(s * eyeX, eyeY + k * 0.07, eyeZ + 0.03); m.rotation.z = Math.PI / 2 + s * k * 0.55; g.add(m) } }),
    }
    const mouthY = who === 2 ? -0.3 : who === 3 ? -0.6 : -0.46, mouthZ = who === 2 ? 0.9 : who === 3 ? 0.78 : who === 1 || who === 7 ? 1.04 : 0.96
    const line2 = (sad: boolean) => {
      const g = new THREE.TorusGeometry(who === 2 ? 0.34 : 0.17, 0.035, 10, 24, Math.PI * 0.7)
      const m = add(this.head, g, INK, 0, mouthY + (sad ? -0.14 : 0.13), mouthZ + (sad ? 0.1 : 0))
      m.rotation.z = sad ? Math.PI * 0.15 : Math.PI * 1.15
      return m
    }
    const open = (k: number) => add(this.head, ball, MOUTH, 0, mouthY - 0.02, mouthZ - 0.03, who === 2 ? 0.36 : 0.2, 0.17 * k, 0.09)
    if (who === 6) {
      // A beak, more or less open.
      const bill = (gape: number) => {
        const g = new THREE.Group()
        for (const [up, r] of [[1, 0.27], [-1, 0.21]]) { const b = add(g, new THREE.ConeGeometry(r, 0.46, 28), beak, 0, up * (0.05 + gape * 0.5), 1.08, 1, 1, 0.5); b.rotation.x = Math.PI / 2 - up * gape }
        g.position.y = -0.2
        this.head.add(g)
        return g
      }
      this.mouths = { calm: bill(0), sad: bill(0.04), happy: bill(0.32), busy: bill(0.2) }
    } else this.mouths = { calm: line2(false), sad: line2(true), happy: open(1.25), busy: open(0.9) }

    const limb = new THREE.CapsuleGeometry(0.21, 0.95, 8, 20)
    this.own.push(limb)
    this.arms = ([1, -1] as const).map((side) => {
      const make = (g: THREE.BufferGeometry, m: THREE.Material, r = 1) => { const mesh = new THREE.Mesh(g, m); mesh.scale.setScalar(r); mesh.castShadow = mesh.receiveShadow = true; this.body.add(mesh); return mesh }
      return { side, upper: make(limb, limbs), fore: make(limb, limbs), elbow: make(ball, limbs, 0.211), hand: make(ball, who === 5 ? limbs : light, 0.3) }
    })
    this.group.add(this.body)
  }

  pose(p: Pose) {
    this.body.position.y = p.hop ?? 0
    this.body.rotation.x = p.lean ?? 0
    this.head.rotation.set((p.lookY ?? 0) * 0.35, (p.lookX ?? 0) * 0.6, 0)
    for (const m of Object.keys(this.eyes) as Mood[]) {
      this.eyes[m].visible = m === p.mood
      this.mouths[m].visible = m === p.mood
    }
    this.eyes.calm.scale.y = p.blink ? 0.12 : 1
    this.eyes.calm.position.y = p.blink ? (this.who === 2 ? 0.72 : 0.14) : 0
    for (const arm of this.arms) this.reach(arm, arm.side === 1 ? p.left : p.right)
  }

  /** Two bones from the shoulder to the hand, elbow out and down. */
  private reach({ side, upper, fore, elbow, hand }: Arm, to: THREE.Vector3) {
    const from = new THREE.Vector3(side * 0.52, 2.12, 0.05)
    const way = to.clone().sub(from)
    const far = Math.min(way.length(), UPPER + FORE - 0.02)
    way.normalize()
    const end = from.clone().addScaledVector(way, far)
    const along = (UPPER * UPPER - FORE * FORE + far * far) / (2 * far)
    const out = Math.sqrt(Math.max(0, UPPER * UPPER - along * along))
    const pole = new THREE.Vector3(side * 0.9, -0.8, -0.2)
    pole.addScaledVector(way, -pole.dot(way)).normalize()
    const mid = from.clone().addScaledVector(way, along).addScaledVector(pole, out)
    const bone = (mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
      mesh.position.copy(a).add(b).multiplyScalar(0.5)
      mesh.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize())
      mesh.scale.set(1, a.distanceTo(b) / 1.05, 1)
    }
    bone(upper, from, mid)
    bone(fore, mid, end)
    elbow.position.copy(mid)
    hand.position.copy(end)
  }

  close() { for (const o of this.own) o.dispose() }
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Standing around: looks about, waves now and then, jumps when it has won. */
export function idle(f: Figure, seconds: number, mood: Mood) {
  const t = seconds + f.who * 1.7
  if (mood === 'happy') {
    const sway = Math.sin(t * 5) * 0.2
    f.pose({ mood, hop: Math.abs(Math.sin(t * 5)) * 0.7, left: v(1.15 + sway, 3.75, 0.25), right: v(-1.15 + sway, 3.75, 0.25), lookY: -0.3, lookX: Math.sin(t * 2.5) * 0.2 })
    f.group.rotation.y = Math.sin(t * 2.5) * 0.25
  } else if (mood === 'sad') {
    f.pose({ mood, left: v(0.9, 0.75, 0.35), right: v(-0.9, 0.75, 0.35), lean: 0.1, lookY: 0.75, lookX: Math.sin(t * 0.7) * 0.35 })
    f.group.rotation.y = 0
  } else {
    const wave = t % 7 < 1.6
    const breathe = Math.sin(t * 1.6) * 0.05
    f.pose({ mood, blink: (t * 0.9) % 3.1 < 0.12, left: v(1.05, 1.05 + breathe, 0.4), right: wave ? v(-1.3 + Math.sin(t * 14) * 0.22, 3.4, 0.35) : v(-1.05, 1.05 + breathe, 0.4), lookX: Math.sin(t * 0.5) * 0.6 })
    f.group.rotation.y = Math.sin(t * 0.5) * 0.15
  }
}
