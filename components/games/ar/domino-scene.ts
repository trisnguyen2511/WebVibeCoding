// Domino Quanh Phòng — the pieces drawn over the camera picture.
import * as THREE from 'three'
import { COLORS, MOST, ROUND, THICK, WIDE, type Hit, type Kind, type Piece } from '@/lib/games/ar/domino'
import type { Hand } from '@/lib/games/ar/domino-room'
import { FAR, SIZES, type Size, type Yard } from '@/lib/games/ar/domino-yard'
import type { Frame } from '@/lib/games/ar/engine'
import { smooth } from '@/lib/games/ar/graphics'
import { Pace } from '@/lib/games/ar/pace'
import { splinter } from './boxes'
import type { View } from './camera'
import { dough, tone } from './dough'
import { ball, bell, cannon, domino, vase, wall } from './domino-figures'
import { ripples } from './golf-figures'
import { aimed, lookThrough, nameTag, warm } from './view'

export interface DominoView extends View {
  show(yard: Yard, size: Size): void
  /** Where on the floor a spot of the screen is (0..1 from the top left), in pieces. Null: that is the sky. */
  spot(x: number, y: number): { x: number; z: number; /** From there towards the one who looks. */ turn: number } | null
  /** The finger is down here. */
  touch(at: { x: number; z: number } | null, wide: boolean): void
  /** Friends' fingers on the floor. */
  hands(list: readonly Hand[]): void
  happened(hit: Hit): void
}

const CHIPS = 220
/** Seconds for a new piece to stand up. */
const GROW = 0.2
const DOTS = 120

export function createDominoScene(canvas: HTMLCanvasElement): DominoView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: smooth(), powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false
  const used: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => { used.push(x); return x }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const floor = new THREE.Group()
  scene.add(floor)

  const painted = keep(dough({ vertexColors: true }))
  const lit = keep(dough())
  const dark = keep(new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.26, depthWrite: false }))
  const see = (color: number, opacity: number) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }))
  const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
  const disc = keep(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2))
  const hoop = keep(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2))

  const row = keep(new THREE.InstancedMesh(keep(domino()), lit, MOST + 20))
  // A white coat over all but the back: what lies on its face shows its colour.
  const coats = keep(new THREE.InstancedMesh(keep(domino().scale(1.05, 1.012, 1.02).translate(0, 0, 0.012)), keep(dough({ color: tone(COLORS[0]) })), MOST + 20))
  const shades = keep(new THREE.InstancedMesh(flat, dark, MOST + 20))
  const chips = keep(new THREE.InstancedMesh(keep(splinter()), painted, CHIPS))
  const dots = keep(new THREE.InstancedMesh(disc, see(0xa78bfa, 0.9), DOTS))
  for (const m of [row, coats, shades, chips, dots]) { m.frustumCulled = false; m.count = 0; floor.add(m) }
  const shapes: Record<Exclude<Kind, 'quan'>, THREE.BufferGeometry> = { bong: keep(ball()), chuong: keep(bell()), phao: keep(cannon()), binh: keep(vase()) }
  const things = new Map<number, { mesh: THREE.Mesh; shade: THREE.Mesh; since: number; hit: number }>()

  const wet = keep(ripples())
  const wetPaint = keep(new THREE.MeshBasicMaterial({ map: wet, transparent: true, opacity: 0.9 }))
  const walls = new THREE.Group()
  floor.add(walls)
  let made: THREE.BufferGeometry[] = []
  const pen = new THREE.Mesh(hoop, see(0xffffff, 0.9))
  const needle = new THREE.Mesh(keep(new THREE.ConeGeometry(0.2, 0.42, 4).rotateX(Math.PI)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })))
  const path = new THREE.Mesh(keep(new THREE.ConeGeometry(0.16, 0.4, 3).rotateX(Math.PI / 2)), see(0xffffff, 0.9))
  floor.add(pen, needle, path)
  pen.visible = false

  const friends = new Map<string, { hoop: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; tag: THREE.Sprite }>()
  const colors = COLORS.map(tone)
  let yard: Yard | null = null
  let size: Size = 'ban'
  let frame: Frame | null = null
  let last = 0
  let shown = -1
  let stage = ''
  /** When a piece was first seen, to let it grow. */
  let born = new Map<number, number>()
  let growing = 0
  const [m, n, turn, v, s] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()]
  const spin = new THREE.Euler()
  const roll = new THREE.Vector3()

  const bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; color: THREE.Color }[] = []
  const burst = (x: number, y: number, z: number, count: number, fast: number, high: number, list: readonly string[]) => {
    for (let i = 0; i < count && bits.length < CHIPS; i++) {
      const a = Math.random() * 7
      const out = fast * Math.random()
      bits.push({ x, y, z, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: high * (0.5 + Math.random() * 0.5), size: 0.07 + Math.random() * 0.1, left: 1 + Math.random(), color: new THREE.Color(list[i % list.length]) })
    }
  }

  const build = (y: Yard) => {
    walls.clear()
    made.forEach((g) => g.dispose())
    made = []
    for (const w of y.walls) {
      const [wide, deep] = [w.x1 - w.x0, w.z1 - w.z0]
      const shape = w.low ? new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2) : wall(wide, deep)
      if (w.low) {
        // The same size of ripples in every puddle.
        const uv = shape.getAttribute('uv')
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * wide) / 2, (uv.getY(i) * deep) / 2)
      }
      made.push(shape)
      const mesh = new THREE.Mesh(shape, w.low ? wetPaint : painted)
      mesh.position.set((w.x0 + w.x1) / 2, w.low ? 0.01 : 0, (w.z0 + w.z1) / 2)
      walls.add(mesh)
      if (w.low) continue
      const under = new THREE.Mesh(flat, dark)
      under.scale.set(wide + 0.1, 1, deep + 0.1)
      under.position.set(mesh.position.x - 0.12, 0.006, mesh.position.z - 0.1)
      walls.add(under)
    }
    const way = y.level?.way ?? []
    hint.length = 0
    way.forEach((stroke) => stroke.slice(1).forEach(([x, z], i) => {
      const [a, b] = stroke[i]
      const count = Math.max(1, Math.round(Math.hypot(x - a, z - b) / 0.34))
      for (let k = 0; k < count; k++) hint.push([a + ((x - a) * k) / count, b + ((z - b) * k) / count])
    }))
  }
  const hint: [number, number][] = []

  const put = (y: Yard, t: number) => {
    let i = 0
    growing = 0
    const here = new Map<number, number>()
    // A whole picture at once stands up row after row.
    const many = y.pieces.length - born.size > 60
    let fresh = 0
    let hidden = 0
    for (const p of y.pieces) {
      const since = born.get(p.id) ?? t + (many ? fresh++ * 0.003 : 0)
      here.set(p.id, since)
      const k = calm ? 1 : Math.max(0.001, Math.min(1, (t - since) / GROW))
      if (k < 1) growing++
      if (p.kind !== 'quan' || i >= MOST + 20) continue
      const f = y.run?.falls.get(p.id)
      const a = f?.a ?? 0
      const way = p.yaw + (f?.dir === -1 ? Math.PI : 0)
      // Falls over its lower edge.
      const [fx, fz] = [Math.sin(way), Math.cos(way)]
      const edge = THICK / 2
      const [sin, cos] = [Math.sin(a), Math.cos(a)]
      const off = edge - edge * cos
      turn.setFromEuler(spin.set(a, way, 0, 'YXZ'))
      const grown = k < 1 ? k * (1.3 - 0.3 * k) : 1
      m.compose(v.set(p.x + fx * off, edge * sin, p.z + fz * off), turn, s.set(1, grown, 1))
      row.setMatrixAt(i, m)
      // On the way down it slips off, unseen: lying down, its edge would cover half the colour.
      if (p.secret && a < 1) coats.setMatrixAt(hidden++, m.scale(s.set(1, Math.min(1, (1 - a) / 0.4), 1)))
      row.setColorAt(i, colors[p.color] ?? colors[0])
      // Its shadow: from the foot to below the top edge, a bit away from the light.
      const long = THICK * cos + sin + 0.06
      n.makeRotationY(way).setPosition(p.x + fx * (sin / 2) - 0.05, 0.004, p.z + fz * (sin / 2) - 0.035)
      shades.setMatrixAt(i, m.copy(n).scale(s.set(WIDE + 0.06 + 0.05 * cos, 1, long)))
      i++
    }
    born = here
    row.count = shades.count = i
    coats.count = hidden
    coats.visible = hidden > 0
    coats.instanceMatrix.needsUpdate = true
    row.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true
    if (row.instanceColor) row.instanceColor.needsUpdate = true
  }

  const others = (y: Yard, t: number) => {
    const there = new Set<number>()
    for (const p of y.pieces) {
      if (p.kind === 'quan') continue
      there.add(p.id)
      let o = things.get(p.id)
      if (!o) {
        o = { mesh: new THREE.Mesh(shapes[p.kind], painted), shade: new THREE.Mesh(disc, dark), since: t, hit: 0 }
        o.shade.scale.setScalar(ROUND[p.kind] * 1.05)
        floor.add(o.mesh, o.shade)
        things.set(p.id, o)
      }
      const touched = y.run?.falls.has(p.id) ?? false
      if (!touched) o.hit = 0
      else if (!o.hit) o.hit = t
      const since = o.hit ? t - o.hit : 0
      const k = calm ? 1 : Math.min(1, (t - o.since) / GROW)
      o.mesh.scale.setScalar(k)
      let [x, z] = [p.x, p.z]
      if (p.kind === 'bong') {
        const at = y.run?.balls.get(p.id)
        if (at) [x, z] = [at.x, at.z]
        const [dx, dz] = [x - o.mesh.position.x, z - o.mesh.position.z]
        const far = Math.hypot(dx, dz)
        if (far > 1e-4 && far < 1) o.mesh.quaternion.premultiply(turn.setFromAxisAngle(roll.set(dz / far, 0, -dx / far), far / ROUND.bong))
        o.mesh.position.set(x, ROUND.bong, z)
      } else {
        const shake = o.hit && since < 1.6 && !calm ? Math.sin(since * 34) * Math.exp(-since * 3) * (p.kind === 'chuong' ? 0.4 : 0.15) : 0
        o.mesh.rotation.set(0, 0, shake)
        o.mesh.position.set(x, 0, z)
      }
      o.mesh.visible = !(p.kind === 'binh' && touched)
      o.shade.visible = o.mesh.visible
      o.shade.position.set(x - 0.05, 0.005, z - 0.035)
    }
    things.forEach((o, id) => {
      if (there.has(id)) return
      floor.remove(o.mesh, o.shade)
      things.delete(id)
    })
  }

  const pace = new Pace()
  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  resize()
  warm(renderer, scene, camera, [row, chips])

  return {
    show: (y, next) => {
      if (y !== yard) { build(y); born = new Map(y.pieces.map((p: Piece) => [p.id, -9])); shown = -1 }
      if (next !== size) shown = -1
      yard = y
      size = next
    },
    spot: (x, y) => {
      if (!frame?.eye) return null
      const { p } = frame.eye
      const d = aimed(frame.eye, frame.lens, [x * 2 - 1, 1 - y * 2])
      if (d[1] > -0.02) return null
      const t = -p[1] / d[1]
      const at = { x: (p[0] + d[0] * t) / SIZES[size], z: (p[2] + d[2] * t) / SIZES[size] }
      return Math.hypot(at.x, at.z) > FAR * 1.5 ? null : { ...at, turn: Math.atan2(p[0] / SIZES[size] - at.x, p[2] / SIZES[size] - at.z) }
    },
    touch: (at, wide) => {
      pen.visible = !!at
      if (at) pen.position.set(at.x, 0.03, at.z)
      pen.scale.setScalar(wide ? 0.5 : 0.3)
    },
    hands: (list) => {
      friends.forEach((f, key) => {
        // Only hidden: the finger will be back for the next piece.
        if (!list.some((h) => h.id + h.name === key)) f.hoop.visible = f.tag.visible = false
      })
      for (const h of list) {
        let f = friends.get(h.id + h.name)
        if (!f) {
          f = { hoop: new THREE.Mesh(hoop, new THREE.MeshBasicMaterial({ color: h.color, transparent: true, depthWrite: false })), tag: nameTag(h.name, h.color) }
          f.hoop.scale.setScalar(0.4)
          f.hoop.position.set(h.x, 0.035, h.z)
          f.tag.scale.set(2.4, 0.6, 1)
          floor.add(f.hoop, f.tag)
          friends.set(h.id + h.name, f)
        } else if (!f.hoop.visible) {
          f.hoop.position.set(h.x, 0.035, h.z)
          f.hoop.visible = f.tag.visible = true
        }
        // Seven messages a second, smoothed.
        f.hoop.position.x += (h.x - f.hoop.position.x) * 0.25
        f.hoop.position.z += (h.z - f.hoop.position.z) * 0.25
        f.tag.position.set(f.hoop.position.x, 1.9, f.hoop.position.z)
      }
    },
    happened: (hit) => {
      if (hit.kind === 'phao') burst(hit.x, 0.6, hit.z, 110, 3, 9, ['#7C3AED', '#F59E0B', '#22C55E', '#38BDF8', '#EC4899', '#FFFFFF'])
      else if (hit.kind === 'chuong') burst(hit.x, 0.5, hit.z, 12, 2, 4, ['#FFE08A', '#F5B82E'])
      else if (hit.kind === 'binh') burst(hit.x, 0.3, hit.z, 34, 3, 4, ['#4F8FD9', '#FFFFFF', '#EC4899', '#3E8E41'])
    },
    render: (f) => {
      const t = performance.now() / 1000
      const dt = Math.min(0.1, Math.max(0, t - last))
      last = t
      frame = f
      if (f.eye && pace.add(f.dtMs)) resize()
      scene.visible = !!f.eye && !!yard
      if (!f.eye || !yard) return renderer.render(scene, camera)
      lookThrough(camera, f.eye, f.lens)
      floor.scale.setScalar(SIZES[size])
      // Four hundred pieces are only looked at again when one of them moves.
      if (yard.changes !== shown || yard.stage !== stage || yard.stage === 'run' || growing) {
        shown = yard.changes
        stage = yard.stage
        put(yard, t)
      }
      others(yard, t)
      const { first } = yard
      needle.visible = !!first && yard.stage === 'build'
      if (first) needle.position.set(first.x, 1.5 + (calm ? 0 : Math.sin(t * 4) * 0.12), first.z)
      needle.rotation.y = t
      path.visible = needle.visible
      if (first) {
        path.position.set(first.x - Math.sin(first.yaw) * 0.55, 0.05, first.z - Math.cos(first.yaw) * 0.55)
        path.rotation.y = first.yaw
      }
      dots.visible = yard.hinting && yard.stage === 'build'
      if (dots.visible) {
        dots.count = Math.min(DOTS, hint.length)
        for (let i = 0; i < dots.count; i++) {
          const k = 0.06 + (calm ? 0 : 0.035 * Math.max(0, Math.sin(t * 5 - i * 0.35)))
          dots.setMatrixAt(i, m.makeScale(k, 1, k).setPosition(hint[i][0], 0.02, hint[i][1]))
        }
        dots.instanceMatrix.needsUpdate = true
      }
      if (!calm) wet.offset.set(Math.sin(t * 0.5) * 0.1, (t * 0.05) % 1)

      let c = 0
      for (let i = bits.length - 1; i >= 0; i--) {
        const o = bits[i]
        o.left -= dt
        if (o.left <= 0) { bits.splice(i, 1); continue }
        o.vy -= 12 * dt
        // Paper does not drop like a stone.
        if (o.vy < -2.4) o.vy = -2.4
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt
        if (o.y < 0.02) { o.y = 0.02; o.vx *= 0.8; o.vz *= 0.8; o.vy = 0 }
        chips.setMatrixAt(c, m.compose(v.set(o.x, o.y, o.z), turn.setFromEuler(spin.set(o.left * 9, o.left * 7, 0)), s.set(o.size, o.size * 0.2, o.size)))
        chips.setColorAt(c++, o.color)
      }
      chips.count = c
      chips.visible = c > 0
      chips.instanceMatrix.needsUpdate = true
      if (chips.instanceColor) chips.instanceColor.needsUpdate = true
      renderer.render(scene, camera)
    },
    resize,
    dispose: () => {
      made.forEach((g) => g.dispose())
      used.forEach((x) => x.dispose())
      friends.forEach((f) => { f.hoop.material.dispose(); f.tag.material.map?.dispose(); f.tag.material.dispose() })
      renderer.dispose()
    },
  }
}
