// Real Action, 3D picture — Đập Niêu: a bamboo pole, and for everybody a rope with a clay pot or a hive on it.
// The plane z = 0 is the flat picture, 100 of its units to one here, so words fit both.
import * as THREE from 'three'
import type { Show } from '@/lib/games/real-action/show'
import { blowOf, ease, fair, onRope, type View } from '../look'
import { Figure, idle } from './figure'

interface Place { f: Figure; group: THREE.Group; stick: THREE.Mesh; rope: THREE.Mesh; pot: THREE.Group; hive: THREE.Group; shards: THREE.Mesh[]; bees: THREE.Group[] }
const UP = new THREE.Vector3(0, 1, 0)

export class Fair {
  readonly scene = new THREE.Scene()
  private lens = new THREE.PerspectiveCamera(22, 1, 1, 260)
  private places = new Map<string, Place>()
  private own: { dispose(): void }[] = []
  private ball = this.keep(new THREE.SphereGeometry(1, 32, 24))
  private rod = this.keep(new THREE.CylinderGeometry(1, 1, 1, 20))
  private clay = this.toy('#CE6F3E', 0.7)
  private claySides = this.toy('#CE6F3E', 0.7, THREE.DoubleSide)
  private cream = this.toy('#FFE2B0', 0.6)
  private wax = this.toy('#EDB23C', 0.5)
  private dark = this.toy('#3A2408', 0.8)
  private gold = this.toy('#FFC928', 0.35)
  private wing = this.keep(new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.75 }))
  private wood = this.toy('#B98A4E', 0.7)
  private cord = this.toy('#7A5A35', 0.9)
  private sweets = ['#FF5A7A', '#FFD34D', '#4FB6FF', '#5BD08A'].map((c) => this.toy(c, 0.3))
  private bamboo = this.toy('#A9C252', 0.45)
  private shape: THREE.BufferGeometry
  private band: THREE.BufferGeometry
  private chip: THREE.BufferGeometry
  private bars: THREE.Mesh[]
  private floor: THREE.Mesh
  private hills: THREE.Mesh[]

  constructor() {
    const sky = new THREE.Color('#FFE9B8')
    this.scene.background = sky
    const line = [[0, -0.55], [0.5, -0.5], [0.8, -0.18], [0.84, 0.14], [0.66, 0.42], [0.44, 0.52], [0.56, 0.66], [0.5, 0.66], [0.38, 0.5]].map(([x, y]) => new THREE.Vector2(x, y))
    this.shape = this.keep(new THREE.LatheGeometry(new THREE.SplineCurve(line).getPoints(40), 48))
    this.band = this.keep(new THREE.TorusGeometry(0.845, 0.035, 10, 60))
    this.chip = this.keep(new THREE.SphereGeometry(0.85, 6, 4, 0, 0.5, 1.1, 0.5))
    this.bars = [0, 1, 2].map(() => this.put(this.scene, this.rod, this.bamboo))
    this.floor = this.put(this.scene, this.keep(new THREE.PlaneGeometry(400, 200)), this.toy('#8CC46A', 1))
    this.floor.rotation.x = -Math.PI / 2
    this.hills = [0, 1, 2, 3].map((i) => { const m = this.put(this.scene, this.ball, this.toy(i % 2 ? '#E9B765' : '#F2C67B', 1)); m.castShadow = false; return m })
  }

  private keep<T extends { dispose(): void }>(x: T): T { this.own.push(x); return x }
  private toy(color: string, roughness: number, side: THREE.Side = THREE.FrontSide) { return this.keep(new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: roughness < 1 ? 0.35 : 0, side })) }
  private put(to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
    const mesh = new THREE.Mesh(g, m)
    mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz)
    mesh.castShadow = mesh.receiveShadow = true
    to.add(mesh)
    return mesh
  }

  private make(face: number): Place {
    const group = new THREE.Group(), f = new Figure(face), pot = new THREE.Group(), hive = new THREE.Group()
    this.put(pot, this.shape, this.claySides)
    for (const y of [0.02, 0.16]) this.put(pot, this.band, this.cream, 0, y, 0, y > 0.1 ? 0.99 : 1.005).rotation.x = Math.PI / 2
    for (const [y, r] of [[0.46, 0.42], [0.18, 0.7], [-0.14, 0.76], [-0.44, 0.48]]) this.put(hive, this.ball, this.wax, 0, y, 0, r, 0.27, r)
    this.put(hive, this.ball, this.dark, 0, -0.12, 0.66, 0.2, 0.18, 0.16)
    const bees = Array.from({ length: 5 }, () => {
      const b = new THREE.Group()
      this.put(b, this.ball, this.gold, 0, 0, 0, 0.17, 0.12, 0.12)
      for (const x of [-0.06, 0.04]) this.put(b, this.ball, this.dark, x, 0, 0, 0.025, 0.122, 0.122)
      for (const z of [-1, 1]) this.put(b, this.ball, this.wing, -0.02, 0.13, z * 0.07, 0.07, 0.12, 0.02)
      group.add(b)
      return b
    })
    const shards = Array.from({ length: 20 }, (_, i) => (i % 2 ? this.put(group, this.chip, this.claySides) : this.put(group, this.ball, this.sweets[(i / 2) % 4], 0, 0, 0, 0.13)))
    const stick = this.put(group, this.rod, this.wood), rope = this.put(group, this.rod, this.cord)
    group.add(f.group, pot, hive)
    this.scene.add(group)
    return { f, group, stick, rope, pot, hive, shards, bees }
  }

  draw(renderer: THREE.WebGLRenderer, show: Show, now: number, view: View) {
    const racers = show.racers, { ground, scale, spot } = fair(racers.length, view), t = now / 1000, { w, h } = view
    for (const [id, p] of Array.from(this.places)) {
      if (racers.find((q) => q.id === id)?.face === p.f.who) continue
      this.scene.remove(p.group)
      p.f.close()
      this.places.delete(id)
    }
    const y0 = (h - ground) / 100, bar = Math.max(150, ground - 800 * scale), top = (h - bar) / 100
    this.floor.position.y = y0
    this.hills.forEach((m, i) => { m.position.set((w / 100) * [0.08, 0.42, 0.75, 1.02][i], y0 - 1, -42 - i * 3); m.scale.set(w / 420 + 3, [4, 6, 4.6, 7][i], 6) })
    const [left, right, across] = this.bars
    for (const [m, x] of [[left, 0.34], [right, w / 100 - 0.34]] as const) { m.position.set(x, (y0 + top + 0.3) / 2, -0.4); m.scale.set(0.14, top + 0.3 - y0, 0.14) }
    across.rotation.z = Math.PI / 2
    across.position.set(w / 200, top, -0.4); across.scale.set(0.13, w / 100 + 2, 0.13)

    racers.forEach((p, i) => {
      let q = this.places.get(p.id)
      if (!q) this.places.set(p.id, q = this.make(p.face))
      const at = spot(i), it = onRope(p, show)
      q.group.position.set(at.x / 100, y0, 0)
      q.group.scale.setScalar(scale * (show.here(p) ? 1 : 0.85))
      const x = 1.75, y = 4.7, sway = it && it.broken < 0 ? Math.sin(t * 3 + i) * 0.07 : 0
      const drop = it ? y + (1 - ease(it.age / 90)) * 2 : (top - y0) / scale - 0.6
      const ceiling = (top - y0) / scale, end = drop + 0.6
      q.rope.position.set(x + sway / 2, (ceiling + end) / 2, 0); q.rope.scale.set(0.03, Math.max(0.01, ceiling - end), 0.03)
      q.pot.visible = it?.kind === 'pot' && it.broken < 0
      q.hive.visible = it?.kind === 'bee'
      for (const m of [q.pot, q.hive]) { m.position.set(x + sway, drop, 0); m.rotation.y = t * 0.8 }
      q.hive.rotation.set(0, 0, it && it.broken >= 0 ? Math.sin(it.broken / 60) * 0.25 * Math.exp(-it.broken / 500) : 0)
      const s = it?.kind === 'pot' && it.broken >= 0 ? it.broken / 1000 : -1
      q.shards.forEach((m, n) => {
        const a = n * 2.4, fast = 1.9 + ((n * 53) % 21) / 10, fall = y + Math.sin(a) * fast * s + 1.2 * s - 9 * s * s
        m.visible = s >= 0 && fall > 0.1
        if (m.visible) { m.position.set(x + Math.cos(a) * fast * s * 1.5, fall, Math.sin(n * 1.7) * s * 2.5); m.rotation.set(s * 7 + n, s * 5, 0) }
      })
      const hurt = p.blow === 'bee' && (show.phase === 'play' || show.phase === 'reveal')
      q.bees.forEach((b, n) => {
        b.visible = hurt || (it?.kind === 'bee' && it.broken < 0)
        if (hurt) b.position.set(Math.cos(t * 7 + n * 1.3) * 1.5, 3.3 + Math.sin(t * 9 + n * 2) * 0.7, Math.sin(t * 7 + n * 1.3) * 1.5)
        else b.position.set(x + Math.cos(t * 4 + n * 1.3) * 1.15, drop + Math.sin(t * 5 + n * 2) * 0.6, Math.sin(t * 4 + n * 1.3) * 1.15)
        b.rotation.y = -t * 5 - n
      })

      const swing = blowOf(p, show, now), a = 2.5 - swing * 2.35
      const hand = new THREE.Vector3(-0.95 + swing * 1.75, 3.5 + Math.sin(swing * Math.PI) * 0.4 - swing * 0.15, 0.95)
      const mood = hurt || p.blow === 'early' ? 'sad' : p.blow === 'hit' ? 'happy' : 'calm'
      idle(q.f, t, 'calm')
      q.f.pose({ mood, blink: (t * 0.9 + p.face) % 3.3 < 0.12, left: new THREE.Vector3(1.05, 1.2, 0.5), right: hand, lean: swing * 0.08, lookX: 0.5, lookY: -0.35 })
      q.f.group.rotation.y = 0
      const way = new THREE.Vector3(Math.cos(a), Math.sin(a), -0.35 * swing).normalize()
      q.stick.quaternion.setFromUnitVectors(UP, way)
      q.stick.position.copy(hand).addScaledVector(way, 0.75); q.stick.scale.set(0.085, 1.9, 0.085)
    })

    const lens = this.lens
    lens.aspect = w / h
    const away = h / 200 / Math.tan(THREE.MathUtils.degToRad(lens.fov / 2))
    lens.position.set(w / 200, h / 200, away)
    lens.lookAt(w / 200, h / 200, 0)
    lens.updateProjectionMatrix()
    renderer.render(this.scene, lens)
  }

  close() {
    for (const p of Array.from(this.places.values())) p.f.close()
    for (const o of this.own) o.dispose()
  }
}
