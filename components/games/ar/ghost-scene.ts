// Săn Ma Quanh Phòng — ghosts, slime and beams drawn over the camera picture.
import * as THREE from 'three'
import type { Vec3 } from '@/lib/games/ar/anchor'
import type { Frame } from '@/lib/games/ar/engine'
import { CHARGE, GHOSTS, KINDS, TORCH, type Event, type GhostKind } from '@/lib/games/ar/ghost'
import { GEAR, type Gear } from '@/lib/games/ar/ghost-gear'
import type { Haunt, Spook } from '@/lib/games/ar/ghost-room'
import { smooth } from '@/lib/games/ar/graphics'
import { Pace } from '@/lib/games/ar/pace'
import { PERSON_COLORS } from '@/lib/games/ar/site'
import { boxes, splinter } from './boxes'
import type { View } from './camera'
import { dough } from './dough'
import { ghost, glow, haloOf, phone } from './ghost-figures'
import { aimed, emoji, lookThrough, nameTag, warm } from './view'

/** Something one cannot see: which way to turn the phone (0 is right, turning clockwise on the screen), and whether it hurts. */
export interface Pointer { angle: number; danger: boolean; gold: boolean }
export interface GhostView extends View {
  show(haunt: Haunt): void
  happened(e: Event): void
  /** Where the phone is and points, as of the last frame. */
  look(): { p: Vec3; d: Vec3 } | null
  pointers(): readonly Pointer[]
  /** -1 left, 1 right, and how near: for the ears. */
  heard(x: number, y: number, z: number): { pan: number; near: number }
}

const CHIPS = 140
const RINGS = 12
/** My own beam; those of friends have their colour. */
const MINE = '#A78BFA'
const SLIMES = 40
const IN = 0.35
interface Body { kind: GhostKind; group: THREE.Group; paint: THREE.MeshBasicMaterial; mesh: THREE.Mesh; halo: THREE.Sprite; x: number; y: number; z: number; shown: number; phase: number }
interface Leaving { body: Body; left: number; who: number }

export function createGhostScene(canvas: HTMLCanvasElement): GhostView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: smooth(), powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false
  const used: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => { used.push(x); return x }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const shapes = new Map<GhostKind, THREE.BufferGeometry>()
  const shapeOf = (k: GhostKind) => {
    const old = shapes.get(k)
    if (old) return old
    const made = keep(ghost(k))
    shapes.set(k, made)
    return made
  }
  const light = keep(glow())
  const bodies = new Map<number, Body>()
  const leaving: Leaving[] = []
  const bodyOf = (g: Spook): Body => {
    const old = bodies.get(g.id)
    if (old) return old
    const paint = dough({ vertexColors: true, transparent: true })
    const mesh = new THREE.Mesh(shapeOf(g.kind), paint)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: light, color: haloOf(g.kind), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    halo.scale.setScalar(2.6)
    halo.renderOrder = -1
    const group = new THREE.Group()
    group.add(halo, mesh)
    scene.add(group)
    const b: Body = { kind: g.kind, group, paint, mesh, halo, x: g.x, y: g.y, z: g.z, shown: 0, phase: g.id * 1.7 }
    bodies.set(g.id, b)
    return b
  }
  const drop = (b: Body) => {
    scene.remove(b.group)
    b.paint.dispose()
    b.halo.material.dispose()
  }

  // One ghost that is never seen: with the last one gone, all it takes to draw them would be thrown away and made again for the next.
  const still = new THREE.Group()
  still.visible = false
  still.add(new THREE.Mesh(shapeOf(GHOSTS[0]), keep(dough({ vertexColors: true, transparent: true }))), new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))))
  scene.add(still)

  const painted = keep(dough({ vertexColors: true }))
  const goo = keep(new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 3)), keep(dough({ color: 0x9fdc6a }, 3)), SLIMES))
  const gooHalo = keep(new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 3)), keep(new THREE.MeshBasicMaterial({ color: 0x6fdc3a, transparent: true, opacity: 0.22, depthWrite: false })), SLIMES))
  const chips = keep(new THREE.InstancedMesh(keep(splinter()), painted, CHIPS))
  const hoop = keep(new THREE.TorusGeometry(1, 0.09, 5, 18))
  const rings = [0, 1, 2, 3].map(() => keep(new THREE.InstancedMesh(hoop, keep(new THREE.MeshBasicMaterial({ color: MINE, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })), RINGS)))
  for (const m of [goo, gooHalo, chips, ...rings]) { m.frustumCulled = false; m.count = 0; scene.add(m) }

  // ── Friends: a phone in the air with a name over it ──
  const friends = new Map<string, { all: THREE.Group; key: string; tag: THREE.Sprite; drop(): void }>()
  const friendOf = (id: string, name: string, color: string) => {
    const key = name + color
    const old = friends.get(id)
    if (old?.key === key) return old
    old?.drop()
    const shape = phone(color)
    const tag = nameTag(name, color)
    tag.scale.set(0.32, 0.08, 1)
    tag.position.y = 0.17
    const all = new THREE.Group()
    all.add(new THREE.Mesh(shape, painted), tag)
    scene.add(all)
    const f = { all, key, tag, drop: () => { scene.remove(all); shape.dispose(); tag.material.map?.dispose(); tag.material.dispose(); friends.delete(id) } }
    friends.set(id, f)
    return f
  }

  // ── Things to choose from: a soap bubble with the thing in it, its name below ──
  const ball = keep(new THREE.IcosahedronGeometry(0.15, 4))
  const skin = keep(dough({ color: '#FFF1DC', transparent: true, opacity: 0.3, depthWrite: false }, 2))
  const plate = keep(boxes([[0.24, 0.05, 0.24, 0, -0.1, 0, '#F6A04D', 'tru'], [0.17, 0.05, 0.17, 0, -0.065, 0, '#FBE3C0', 'tru']], 0.02, 2))
  const gifts = new Map<number, { all: THREE.Group; shell: THREE.Mesh; drop(): void; shown: number }>()
  const giftOf = (id: number, gear: Gear) => {
    const old = gifts.get(id)
    if (old) return old
    const all = new THREE.Group()
    const icon = emoji(GEAR[gear].icon)
    const tag = nameTag(GEAR[gear].name, '#FFF1DC')
    tag.scale.set(0.34, 0.085, 1)
    tag.position.y = -0.22
    const shell = new THREE.Mesh(ball, skin)
    shell.renderOrder = 2
    all.add(new THREE.Mesh(plate, painted), icon, shell, tag)
    scene.add(all)
    const made = { all, shell, shown: 0, drop: () => { scene.remove(all); for (const o of [icon, tag]) { o.material.map?.dispose(); o.material.dispose() } gifts.delete(id) } }
    gifts.set(id, made)
    return made
  }

  const bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; color: THREE.Color }[] = []
  const burst = (x: number, y: number, z: number, n: number, fast: number, colors: readonly string[]) => {
    for (let i = 0; i < n && bits.length < CHIPS; i++) {
      const [a, b] = [Math.random() * 7, Math.random() * 2 - 1]
      const out = fast * (0.3 + Math.random() * 0.7)
      const r = Math.sqrt(1 - b * b)
      bits.push({ x, y, z, vx: Math.cos(a) * r * out, vy: b * out + 0.3, vz: Math.sin(a) * r * out, size: 0.012 + Math.random() * 0.02, left: 0.4 + Math.random() * 0.6, color: new THREE.Color(colors[i % colors.length]) })
    }
  }

  let haunt: Haunt | null = null
  let here: { p: Vec3; d: Vec3 } | null = null
  let last = 0
  const out: Pointer[] = []
  const [m, q, v, s, from, to, dir] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const ahead = new THREE.Vector3(0, 0, 1)
  const spin = new THREE.Euler()
  const view = new THREE.Vector3()
  const back = new THREE.Matrix4()

  /** Rings running from the ghost into the phone. */
  const beam = (mesh: THREE.InstancedMesh, p: Vec3, d: Vec3, down: number, target: Body | null, t: number) => {
    from.set(p[0] + d[0] * 0.12, p[1] + d[1] * 0.12 - down, p[2] + d[2] * 0.12)
    if (target) to.set(target.x, target.y, target.z)
    else to.set(p[0] + d[0] * 2.2, p[1] + d[1] * 2.2, p[2] + d[2] * 2.2)
    dir.subVectors(to, from)
    const wide = target ? Math.min(0.16, KINDS[target.kind].size * 0.7) : 0.2
    q.setFromUnitVectors(ahead, v.copy(dir).normalize())
    for (let i = 0; i < RINGS; i++) {
      const k = 1 - (((calm ? 0 : t * 1.9) + i / RINGS) % 1)
      const swing = target ? Math.sin(k * 9 + t * 11) * 0.03 * k : 0
      v.copy(from).addScaledVector(dir, k * (target ? 0.78 : 1))
      v.x += swing
      v.y += Math.cos(k * 8 + t * 9) * Math.abs(swing)
      mesh.setMatrixAt(i, m.compose(v, q, s.setScalar(0.012 + wide * k * k)))
    }
    mesh.count = RINGS
    mesh.instanceMatrix.needsUpdate = true
  }

  const pace = new Pace()
  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  resize()
  warm(renderer, scene, camera, [chips])

  return {
    show: (next) => { haunt = next },
    look: () => here,
    pointers: () => out,
    heard: (x, y, z) => {
      if (!here) return { pan: 0, near: 1 }
      const a = v.set(x, y, z).applyMatrix4(back)
      const far = a.length() || 1
      return { pan: a.x / far, near: Math.max(0, Math.min(1, 1.5 - far / 2.5)) }
    },
    happened: (e) => {
      const colors = e.kind ? [haloOf(e.kind), '#FFFFFF', '#A78BFA'] : ['#8BE04E', '#C6FF8A', '#4C9A2A']
      if (e.what === 'caught') {
        const near = Array.from(bodies).filter(([, b]) => b.kind === e.kind).sort(([, a], [, b]) => Math.hypot(a.x - e.x, a.y - e.y, a.z - e.z) - Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z))[0]
        if (near) {
          bodies.delete(near[0])
          leaving.push({ body: near[1], left: IN, who: e.who })
        }
        burst(e.x, e.y, e.z, e.kind === 'chua' ? 70 : 22, e.kind === 'chua' ? 1.6 : 0.8, colors)
      } else if (e.what === 'got') burst(e.x, e.y, e.z, 40, 1.1, ['#FFD257', '#F6A04D', '#FFFFFF', '#A78BFA'])
      else if (e.what === 'pop' || e.what === 'coat') burst(e.x, e.y, e.z, 14, 0.7, colors)
      else if (e.what === 'in' || e.what === 'hide' || e.what === 'away') burst(e.x, e.y, e.z, 12, 0.5, colors)
    },
    render: (f) => {
      const t = performance.now() / 1000
      const dt = Math.min(0.1, Math.max(0, t - last))
      last = t
      if (f.eye && pace.add(f.dtMs)) resize()
      scene.visible = !!f.eye && !!haunt
      out.length = 0
      if (!f.eye || !haunt) {
        here = null
        return renderer.render(scene, camera)
      }
      lookThrough(camera, f.eye, f.lens)
      back.copy(camera.matrix).invert()
      const { p } = f.eye
      const d = aimed(f.eye, f.lens)
      here = { p: [p[0], p[1], p[2]], d }
      const { picture, me, seats, people, aims } = haunt

      const ids = new Set(picture.ghosts.map((g) => g.id))
      bodies.forEach((b, id) => { if (!ids.has(id)) { drop(b); bodies.delete(id) } })
      for (const g of picture.ghosts) {
        const b = bodyOf(g)
        const k = 1 - Math.exp(-14 * dt)
        b.x += (g.x + g.vx * 0.05 - b.x) * k
        b.y += (g.y + g.vy * 0.05 - b.y) * k
        b.z += (g.z + g.vz * 0.05 - b.z) * k
        // It hid and came out elsewhere.
        if (Math.hypot(g.x - b.x, g.y - b.y, g.z - b.z) > 0.9) { [b.x, b.y, b.z] = [g.x, g.y, g.z]; b.shown = 0 }
        const held = g.doing === 'held'
        const charge = g.doing === 'charge' ? Math.min(1, g.since / CHARGE) : 0
        const size = KINDS[g.kind].size * 2
        const shake = held && !calm ? Math.sin(t * 46 + b.phase) * 0.012 : 0
        b.group.position.set(b.x + shake, b.y + (calm ? 0 : Math.sin(t * 2.1 + b.phase) * 0.035), b.z)
        b.group.rotation.y = Math.atan2(p[0] - b.x, p[2] - b.z)
        b.group.rotation.z = held ? Math.sin(t * 19 + b.phase) * 0.16 : Math.sin(t * 1.3 + b.phase) * 0.07
        const small = 0.55 + 0.45 * g.hp
        b.group.scale.setScalar(size * small * (1 + charge * 0.16))
        b.mesh.scale.set(held ? 0.84 : 1, held ? 1.22 : 1 + Math.sin(t * 3 + b.phase) * 0.03, 1)
        const angle = Math.acos(Math.max(-1, Math.min(1, ((b.x - p[0]) * d[0] + (b.y - p[1]) * d[1] + (b.z - p[2]) * d[2]) / (Math.hypot(b.x - p[0], b.y - p[1], b.z - p[2]) || 1))))
        const want = g.doing === 'in' ? 0.5 : g.kind === 'tang' && !held && angle > TORCH ? 0.05 : 0.93
        b.shown += (want - b.shown) * (1 - Math.exp(-7 * dt))
        b.paint.opacity = b.shown
        // Red and throbbing: about to throw.
        const angry = charge && Math.min(1, charge * 1.6) * (calm ? 1 : 0.78 + 0.22 * Math.sin(t * 16))
        b.paint.color.setRGB(1, 1 - angry * 0.8, 1 - angry * 0.84)
        b.halo.material.color.set(charge ? '#FF4D4D' : haloOf(g.kind))
        b.halo.material.opacity = b.shown * (0.5 + charge * 0.5)
      }
      for (let i = leaving.length - 1; i >= 0; i--) {
        const o = leaving[i]
        o.left -= dt
        const at = o.who === me ? here : aims[o.who]
        if (o.left <= 0 || !at) { drop(o.body); leaving.splice(i, 1); continue }
        const k = 1 - o.left / IN
        const b = o.body
        b.group.position.set(b.x + (at.p[0] + at.d[0] * 0.15 - b.x) * k * k, b.y + (at.p[1] + at.d[1] * 0.15 - 0.1 - b.y) * k * k, b.z + (at.p[2] + at.d[2] * 0.15 - b.z) * k * k)
        b.group.scale.setScalar(KINDS[b.kind].size * 2 * 0.55 * (1 - k) + 0.005)
        b.group.rotation.z = k * 14
      }

      const open = new Set(picture.presents.map((o) => o.id))
      gifts.forEach((o, id) => { if (!open.has(id)) o.drop() })
      for (const o of picture.presents) {
        const b = giftOf(o.id, o.gear)
        b.shown += (1 - b.shown) * (1 - Math.exp(-8 * dt))
        // Drawn towards whoever sucks at it, and trembling.
        const pull = 1 - o.hp
        b.all.position.set(o.x + (p[0] - o.x) * pull * 0.3 + (calm ? 0 : Math.sin(t * 40 + o.id) * 0.008 * pull), o.y + (p[1] - o.y) * pull * 0.3 + (calm ? 0 : Math.sin(t * 1.8 + o.id * 2) * 0.02), o.z + (p[2] - o.z) * pull * 0.3)
        b.all.rotation.y = Math.atan2(p[0] - o.x, p[2] - o.z)
        b.all.scale.setScalar(b.shown * (1 - pull * 0.35))
        b.shell.scale.setScalar(1 + pull * 0.2)
      }

      // ── Slime ──
      const list = picture.slimes.slice(0, SLIMES)
      list.forEach((o, i) => {
        const w = calm ? 0 : Math.sin(t * 13 + o.id) * 0.012
        v.set(o.x, o.y, o.z)
        goo.setMatrixAt(i, m.compose(v, q.identity(), s.set(0.055 + w, 0.055 - w, 0.055 + w)))
        gooHalo.setMatrixAt(i, m.compose(v, q, s.setScalar(0.085 + w)))
      })
      for (const g of [goo, gooHalo]) { g.count = list.length; g.visible = list.length > 0; g.instanceMatrix.needsUpdate = true }

      // ── Beams and friends ──
      rings.forEach((r) => { r.count = 0 })
      picture.hunters.forEach((h, i) => {
        const mine = i === me
        const at = mine ? here : aims[i]
        if (!at || !h.on) return
        const target = picture.ghosts.find((g) => g.by === i)
        const mesh = rings[i]
        if (!mesh) return
        ;(mesh.material as THREE.MeshBasicMaterial).color.set(mine ? MINE : PERSON_COLORS[people.find((o) => o.id === seats[i])?.color ?? 0])
        beam(mesh, at.p, at.d, mine ? 0.11 : 0.02, target ? bodies.get(target.id) ?? null : null, t)
      })
      rings.forEach((r) => { r.visible = r.count > 0 })
      const around = new Set<string>()
      seats.forEach((id, i) => {
        const who = people.find((o) => o.id === id)
        const at = aims[i]
        if (i === me || !who || who.phase !== 'build' || !at) return
        around.add(id)
        const fr = friendOf(id, picture.hunters[i]?.hearts ? who.name : `${who.name} 💤`, PERSON_COLORS[who.color])
        fr.all.position.lerp(v.set(...at.p), 1 - Math.exp(-12 * dt))
        fr.all.quaternion.slerp(q.setFromUnitVectors(dir.set(0, 0, -1), to.set(...at.d)), 1 - Math.exp(-12 * dt))
        // Readable from across the room, small from nearby; right next to me they would hide the ghosts.
        const far = fr.all.position.distanceTo(v.set(...(f.eye?.p ?? at.p)))
        const tall = Math.min(0.14, Math.max(0.035, far * 0.045))
        fr.tag.scale.set(tall * 4, tall, 1)
        fr.tag.position.y = 0.11 + tall / 2
        fr.all.visible = far > 0.55
      })
      friends.forEach((o, id) => { if (!around.has(id)) o.drop() })

      // ── What is out of sight ──
      const point = (x: number, y: number, z: number, danger: boolean, gold: boolean) => {
        view.set(x, y, z).applyMatrix4(back)
        const depth = -view.z
        const [sx, sy] = [(f.lens.x * view.x) / Math.abs(depth || 1e-6), (f.lens.y * view.y) / Math.abs(depth || 1e-6)]
        if (depth > 0 && Math.abs(sx) < 0.95 && Math.abs(sy) < 0.9) return
        // Behind: the shorter way round is sideways, not over one's head.
        out.push({ angle: Math.atan2(depth > 0 ? -view.y : -view.y * 0.3, view.x || 1e-6), danger, gold })
      }
      picture.ghosts.forEach((g) => { if (g.kind !== 'tang' || g.doing === 'charge') point(g.x, g.y, g.z, g.doing === 'charge', g.kind === 'vang') })
      list.forEach((o) => point(o.x, o.y, o.z, true, false))
      picture.presents.forEach((o) => point(o.x, o.y, o.z, false, true))

      let n = 0
      for (let i = bits.length - 1; i >= 0; i--) {
        const o = bits[i]
        o.left -= dt
        if (o.left <= 0) { bits.splice(i, 1); continue }
        o.vy -= 0.8 * dt
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt
        chips.setMatrixAt(n, m.compose(v.set(o.x, o.y, o.z), q.setFromEuler(spin.set(o.left * 9, o.left * 7, 0)), s.setScalar(o.size)))
        chips.setColorAt(n++, o.color)
      }
      chips.count = n
      chips.visible = n > 0
      chips.instanceMatrix.needsUpdate = true
      if (chips.instanceColor) chips.instanceColor.needsUpdate = true
      renderer.render(scene, camera)
    },
    resize,
    dispose: () => {
      bodies.forEach(drop)
      leaving.forEach((o) => drop(o.body))
      friends.forEach((o) => o.drop())
      gifts.forEach((o) => o.drop())
      used.forEach((x) => x.dispose())
      renderer.dispose()
    },
  }
}
