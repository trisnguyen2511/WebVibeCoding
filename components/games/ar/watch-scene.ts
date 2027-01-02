// Xây Nhà Quanh Mình — what one sees of a night watch: the fire, what comes out of the dark, and the light thrown at it.
// Everything in blocks, inside the yard.
import * as THREE from 'three'
import { FLAMES, FOE_KINDS, FOES, NIGHT, type FoeKind, type Watch, type WatchEvent } from '@/lib/games/ar/watch'
import { boxes, splinter, type Box } from './boxes'
import { dough } from './dough'

const GLOW = '#FFE14D'
const face = (x: number, y: number, z: number, s: number): Box[] => [[0.09, s * 1.25, s * 1.15, x, y, z, GLOW, 'cau'], [0.09, s * 1.25, s * 1.15, x, y, -z, GLOW, 'cau'], [0.08, s * 0.6, s * 3.2, x, y - s * 1.9, 0, '#1B0B33', 'cau']]
/** Looking along +x, standing on the ground, as wide as `bulk` says. */
const SHAPE: Record<FoeKind, Box[]> = {
  bun: [[0.72, 0.5, 0.72, 0, 0.25, 0, '#5DB06C'], [0.5, 0.2, 0.5, 0, 0.58, 0, '#78C886'], [0.14, 0.12, 0.14, -0.1, 0.72, 0.1, '#7ACB86'], ...face(0.37, 0.34, 0.17, 0.12)],
  chay: [[0.5, 0.34, 0.34, 0, 0.3, 0, '#7A66C4'], [0.24, 0.3, 0.3, 0.24, 0.42, 0, '#9480DC'], [0.3, 0.1, 0.1, -0.36, 0.38, 0, '#9480DC'], [0.08, 0.16, 0.08, 0.2, 0.62, 0.1, '#7A66C4'], [0.08, 0.16, 0.08, 0.2, 0.62, -0.1, '#7A66C4'], [0.08, 0.16, 0.3, 0.14, 0.08, 0, '#5A48A0'], [0.08, 0.16, 0.3, -0.16, 0.08, 0, '#5A48A0'], ...face(0.365, 0.45, 0.08, 0.07)],
  to: [[1.1, 0.8, 1.1, 0, 0.4, 0, '#C0705C'], [0.84, 0.42, 0.84, 0, 1.0, 0, '#D98B76'], [0.18, 0.34, 0.18, -0.1, 1.36, 0.24, '#6FB05F'], [0.16, 0.24, 0.16, 0.06, 1.3, -0.22, '#6FB05F'], [0.3, 0.3, 0.24, 0.4, 0.4, 0.58, '#A05646'], [0.3, 0.3, 0.24, 0.4, 0.4, -0.58, '#A05646'], ...face(0.56, 0.6, 0.25, 0.18)],
  // The wings are what beats: along z.
  doi: [[0.34, 0.26, 0.26, 0, 0.34, 0, '#6E5FA8'], [0.2, 0.2, 0.22, 0.2, 0.44, 0, '#8C7BD0'], [0.06, 0.12, 0.06, 0.18, 0.6, 0.08, '#6E5FA8'], [0.06, 0.12, 0.06, 0.18, 0.6, -0.08, '#6E5FA8'], [0.24, 0.05, 0.34, -0.02, 0.42, 0.28, '#A695E8'], [0.24, 0.05, 0.34, -0.02, 0.42, -0.28, '#A695E8'], [0.16, 0.05, 0.24, -0.06, 0.46, 0.56, '#D3C6FF'], [0.16, 0.05, 0.24, -0.06, 0.46, -0.56, '#D3C6FF'], ...face(0.305, 0.47, 0.06, 0.06)],
}
const LOGS: Box[] = [[0.7, 0.13, 0.13, 0, 0.07, 0.12, '#6B4526'], [0.7, 0.13, 0.13, 0, 0.07, -0.12, '#5A3A20'], [0.13, 0.13, 0.7, 0.08, 0.19, 0, '#7A5230'], [0.16, 0.1, 0.16, 0.36, 0.05, 0.3, '#8A8A96'], [0.16, 0.1, 0.16, -0.36, 0.05, 0.3, '#77778A'], [0.16, 0.1, 0.16, 0.36, 0.05, -0.3, '#77778A'], [0.16, 0.1, 0.16, -0.36, 0.05, -0.3, '#8A8A96']]
/** Little cubes going up, from light to red, each over and over. */
const FLAMELETS = 26
const HEAT = ['#FFF0A8', '#FFD04A', '#F9982E', '#EE5A2A', '#A8321E'].map((c) => new THREE.Color(c))
const SPARKS = 90
/** A bolt of light is on its way for this long. */
const FLIGHT = 110

interface Body { all: THREE.Group; x: number; y: number; z: number; kind: FoeKind; hurt: number; born: number }
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; size: number }

export class WatchScene {
  private watch: Watch | null = null
  private all = new THREE.Group()
  private fur = dough({ vertexColors: true })
  /** The same through a wall: dim, so that one knows who is behind it. */
  private seen = dough({ vertexColors: true, opacity: 0.38, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor })
  private shapes = Object.fromEntries(FOE_KINDS.map((k) => [k, boxes(SHAPE[k], 0.2, 3)])) as Record<FoeKind, THREE.BufferGeometry>
  private bodies = new Map<number, Body>()
  private logs = new THREE.Mesh(boxes(LOGS, 0.06, 2), dough({ vertexColors: true }))
  private cube = splinter()
  private flames = new THREE.InstancedMesh(this.cube, new THREE.MeshBasicMaterial(), FLAMELETS)
  private halo: THREE.Sprite
  private bolt = new THREE.Mesh(this.cube, new THREE.MeshBasicMaterial({ color: '#FFF6C8' }))
  private glow: THREE.Sprite
  private shot: { from: THREE.Vector3; to: THREE.Vector3; at: number } | null = null
  private sparks: Spark[] = []
  private dust = new THREE.InstancedMesh(this.cube, new THREE.MeshBasicMaterial(), SPARKS)
  private m = new THREE.Matrix4()
  private v = new THREE.Vector3()
  private flare = 0

  constructor(private yard: THREE.Group, soft: THREE.Texture, private calm: boolean) {
    const shine = () => new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.halo = shine()
    this.glow = shine()
    this.halo.material.opacity = 0.55
    this.flames.frustumCulled = false
    this.glow.scale.setScalar(0.9)
    this.dust.frustumCulled = false
    this.dust.count = 0
    for (let i = 0; i < SPARKS; i++) this.dust.setColorAt(i, new THREE.Color('#FFFFFF'))
    this.all.visible = false
    this.all.add(this.logs, this.flames, this.halo, this.bolt, this.glow, this.dust)
    yard.add(this.all)
  }

  get on() { return !!this.watch }

  set(watch: Watch | null) {
    this.watch = watch
    this.bodies.forEach((b) => this.all.remove(b.all))
    this.bodies.clear()
    this.sparks = []
    this.shot = null
    this.all.visible = !!watch
    if (!watch) return
    const [x, y, z] = watch.fire
    this.logs.position.set(x, y, z)
  }

  /** From and to in blocks. */
  throw(from: readonly number[], dir: readonly number[], to: readonly number[], now: number) {
    // Out of the hand, a little below the eye.
    this.shot = { from: new THREE.Vector3(from[0] + dir[0] * 0.6, from[1] + dir[1] * 0.6 - 0.35, from[2] + dir[2] * 0.6), to: new THREE.Vector3(to[0], to[1], to[2]), at: now }
  }

  happened(e: WatchEvent, now: number) {
    if (e.e === 'won' || e.e === 'lost') return
    const mid = e.y + FOES[e.kind].bulk
    if (e.e === 'hurt') {
      const near = Array.from(this.bodies.values()).find((b) => Math.hypot(b.all.position.x - e.x, b.all.position.z - e.z) < 0.6)
      if (near) near.hurt = now
      this.burst(e.x, mid, e.z, '#FFE98A', 5, 1.6)
    } else if (e.e === 'gone') this.burst(e.x, mid, e.z, { bun: '#7ACB86', chay: '#8F7BE0', to: '#C46A55', doi: '#D3C6FF' }[e.kind], e.kind === 'to' ? 20 : 11, 2.6)
    else if (e.e === 'bite') { this.flare = now; this.burst(e.x, 0.5, e.z, '#F2622E', 16, 3) } else this.burst(e.x, e.y + 0.1, e.z, e.e === 'rise' ? '#3A3350' : '#B9B2C8', 5, 1.2)
  }

  private burst(x: number, y: number, z: number, color: string, n: number, fast: number) {
    if (this.calm) n = Math.ceil(n / 3)
    const c = new THREE.Color(color)
    for (let i = 0; i < n; i++) {
      const turn = Math.random() * Math.PI * 2
      if (this.sparks.length >= SPARKS) this.sparks.shift()
      this.sparks.push({ x, y, z, vx: Math.cos(turn) * fast * (0.3 + Math.random() * 0.7), vy: fast * (0.5 + Math.random()), vz: Math.sin(turn) * fast * (0.3 + Math.random() * 0.7), left: 0.5 + Math.random() * 0.4, size: 0.07 + Math.random() * 0.08 })
      this.colours.push(c)
      if (this.colours.length > this.sparks.length) this.colours.shift()
    }
  }
  private colours: THREE.Color[] = []

  render(now: number, dt: number) {
    const { watch } = this
    if (!watch) return
    const alive = new Set<number>()
    for (const f of watch.foes) {
      alive.add(f.id)
      let b = this.bodies.get(f.id)
      if (!b) {
        const all = new THREE.Group()
        // After the walls, but before itself: nobody is seen through their own belly.
        const [body, shade] = [this.fur, this.seen].map((paint) => new THREE.Mesh(this.shapes[f.kind], paint))
        shade.renderOrder = 1
        body.renderOrder = 2
        all.add(body, shade)
        b = { all, x: f.x, y: f.y, z: f.z, kind: f.kind, hurt: 0, born: now }
        this.all.add(all)
        this.bodies.set(f.id, b)
      }
      const up = 1 - Math.max(0, f.rise) / NIGHT.rise
      const pain = Math.max(0, 1 - (now - b.hurt) / 180)
      const beat = now / (f.kind === 'chay' ? 75 : f.kind === 'to' ? 190 : f.kind === 'doi' ? 60 : 120) + f.id
      const squash = this.calm ? 0 : Math.sin(beat) * 0.1
      const gnaw = f.gnaw > 0 && !this.calm ? Math.max(0, Math.sin(now / 70)) * 0.12 : 0
      // Pictures from a friend's phone come ten times a second: glide from one to the next.
      const near = 1 - Math.exp(-dt * 14)
      b.x += (f.x - b.x) * near
      b.z += (f.z - b.z) * near
      b.y += (f.y - b.y) * near
      const flies = f.kind === 'doi'
      b.all.position.set(b.x + Math.cos(f.face) * gnaw, b.y + (flies ? squash : (up - 1) * FOES[f.kind].bulk * 2.2), b.z + Math.sin(f.face) * gnaw)
      b.all.rotation.y = -f.face
      b.all.scale.set((1 - squash) * (1 + pain * 0.3), (1 + squash) * (1 - pain * 0.35), (1 - squash) * (1 + pain * 0.3))
      // Out of nothing in the air, beating its wings.
      if (flies) b.all.scale.set(1, 1, 1 - squash * 2.5).multiplyScalar(Math.max(0.01, up) * (1 + pain * 0.3) * 1.5)
    }
    this.bodies.forEach((b, id) => { if (!alive.has(id)) { this.all.remove(b.all); this.bodies.delete(id) } })

    const [x, y, z] = watch.fire
    const strong = watch.over === 'lost' ? 0 : 0.45 + (0.55 * watch.hp) / FLAMES
    const hit = Math.max(0, 1 - (now - this.flare) / 350)
    const s = strong * (1 - hit * 0.6)
    this.flames.visible = s > 0
    for (let i = 0; i < FLAMELETS; i++) {
      // Golden angle: never two in the same place. Standing still for who would rather have it so.
      const age = ((this.calm ? 0 : now / 900) + i * 0.618) % 1
      const turn = i * 2.4 + (this.calm ? 0 : Math.sin(now / 300 + i) * 0.3)
      const out = 0.2 * (1 - age) * Math.sqrt((i % 7) / 6) * s
      const k = 0.17 * (1 - age * 0.85) * (0.5 + s / 2)
      this.flames.setMatrixAt(i, this.m.makeScale(k, k * 1.3, k).setPosition(x + Math.cos(turn) * out, y + 0.24 + age * 0.85 * s, z + Math.sin(turn) * out))
      this.flames.setColorAt(i, HEAT[Math.min(HEAT.length - 1, Math.floor((age + ((i % 7) / 6) * 0.25) * HEAT.length))])
    }
    this.flames.instanceMatrix.needsUpdate = true
    if (this.flames.instanceColor) this.flames.instanceColor.needsUpdate = true
    this.halo.visible = strong > 0
    this.halo.position.set(x, y + 0.7, z)
    this.halo.scale.setScalar(3 * strong * (1 + (this.calm ? 0 : Math.sin(now / 130) * 0.05)))

    const fly = this.shot && (now - this.shot.at) / FLIGHT
    this.bolt.visible = this.glow.visible = fly !== null && fly < 1
    if (this.shot && fly !== null && fly < 1) {
      this.v.lerpVectors(this.shot.from, this.shot.to, fly)
      this.bolt.position.copy(this.v)
      this.bolt.scale.setScalar(0.12)
      this.bolt.rotation.set(now / 60, now / 80, 0)
      this.glow.position.copy(this.v)
    }

    let n = 0
    this.sparks.forEach((s, i) => {
      s.left -= dt
      if (s.left <= 0) return
      s.vy -= 9 * dt
      s.x += s.vx * dt
      s.y = Math.max(0.03, s.y + s.vy * dt)
      s.z += s.vz * dt
      const k = s.size * Math.min(1, s.left * 4)
      this.dust.setMatrixAt(n, this.m.makeScale(k, k, k).setPosition(s.x, s.y, s.z))
      this.dust.setColorAt(n++, this.colours[i])
    })
    const keep = this.sparks.map((s) => s.left > 0)
    this.sparks = this.sparks.filter((_, i) => keep[i])
    this.colours = this.colours.filter((_, i) => keep[i])
    this.dust.count = n
    this.dust.instanceMatrix.needsUpdate = true
    if (this.dust.instanceColor) this.dust.instanceColor.needsUpdate = true
  }

  /** Those out of sight, nearest to the fire first: which way to turn, as an angle on the screen. */
  pointers(camera: THREE.PerspectiveCamera): { angle: number; danger: boolean }[] {
    const { watch, v } = this
    if (!watch || watch.over) return []
    return watch.foes.flatMap((f) => {
      v.set(f.x, f.y + FOES[f.kind].bulk, f.z).applyMatrix4(this.yard.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      const behind = v.z > -0.01
      const [x, y] = [v.x, v.y]
      v.applyMatrix4(camera.projectionMatrix)
      if (!behind && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) return []
      const far = Math.hypot(f.x - watch.fire[0], f.z - watch.fire[2])
      // Somebody behind one's back is to the side, never just above or below.
      return [{ angle: behind ? (x < 0 ? Math.PI : 0) : Math.atan2(-y, x), danger: far < 3.5, far }]
    }).sort((a, b) => a.far - b.far)
  }

  dispose() {
    this.set(null)
    this.yard.remove(this.all)
    for (const g of [...Object.values(this.shapes), this.cube, this.logs.geometry]) g.dispose()
    for (const o of [this.logs, this.flames, this.bolt, this.dust]) (o.material as THREE.Material).dispose()
    for (const o of [this.halo, this.glow]) o.material.dispose()
    this.fur.dispose()
    this.seen.dispose()
    this.dust.dispose()
    this.flames.dispose()
  }
}
