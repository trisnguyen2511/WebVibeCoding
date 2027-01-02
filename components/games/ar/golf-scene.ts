// Gôn Quanh Phòng — the hole drawn over the camera picture.
import * as THREE from 'three'
import type { Frame } from '@/lib/games/ar/engine'
import { BALL, CUP, placeOf, preview, slopeOf, type Hole, type Happening } from '@/lib/games/ar/golf'
import { SIZES, type Other, type Round, type Size } from '@/lib/games/ar/golf-round'
import { smooth } from '@/lib/games/ar/graphics'
import { Pace } from '@/lib/games/ar/pace'
import { splinter } from './boxes'
import type { View } from './camera'
import { arrows, cloth, crate, golfBall, ground, lawn, peg, pole, RIM, ripples, sail } from './golf-figures'
import { lookThrough, nameTag, turned, warm } from './view'

export interface GolfView extends View {
  show(round: Round, size: Size): void
  /** What a finger pulling this way (up is away from the player) stands for; power 0..1, null: nobody is aiming. */
  aim(pull: { x: number; up: number; power: number } | null): number
  happened(what: Happening): void
}

const SLAB = 0.3
/** An A4 sheet and a bit, in metres. */
const SHEET = [0.25, 0.34]
const DOTS = 24
const CHIPS = 120

export function createGolfScene(canvas: HTMLCanvasElement): GolfView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: smooth(), powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false
  const used: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => { used.push(x); return x }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const table = new THREE.Group()
  scene.add(table)
  const painted = keep(new THREE.MeshBasicMaterial({ vertexColors: true }))
  const twoSided = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
  const disc = keep(new THREE.CircleGeometry(1, 26).rotateX(-Math.PI / 2))
  const hoop = keep(new THREE.RingGeometry(0.8, 1, 30).rotateX(-Math.PI / 2))
  const see = (color: number, opacity: number) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }))
  const shadowPaint = see(0, 0.28)

  // ── The hole ──
  const place = new THREE.Group()
  table.add(place)
  const flow = keep(arrows())
  const flowPaint = keep(new THREE.MeshBasicMaterial({ map: flow, transparent: true, depthWrite: false }))
  const wet = keep(ripples())
  const wetPaint = keep(new THREE.MeshBasicMaterial({ map: wet, transparent: true }))
  const pegShape = keep(peg())
  const poleShape = keep(pole())
  const black = keep(new THREE.MeshBasicMaterial({ color: 0x0b1210 }))
  const rim = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }))
  const pipes = [see(0x7c3aed, 1), see(0xf59e0b, 1)]
  let made: { dispose(): void }[] = []
  let moving: THREE.Mesh[] = []
  let flag: THREE.Mesh | null = null
  let now: Hole | null = null
  let mid: readonly [number, number] = [0, 0]
  let builtFor: Size | null = null
  const build = (hole: Hole) => {
    now = hole
    builtFor = size
    place.clear()
    made.forEach((x) => x.dispose())
    made = []
    const own = <T extends { dispose(): void }>(x: T) => { made.push(x); return x }
    const { rows } = hole
    mid = [rows[0].length / 2, rows.length / 2]
    place.add(new THREE.Mesh(own(ground(hole)), twoSided))
    const under = new THREE.Mesh(flat, shadowPaint)
    under.position.set(0.25, -SLAB + 0.085, 0.25)
    under.scale.set(rows[0].length - 2 * (1 - RIM), 1, rows.length - 2 * (1 - RIM))
    place.add(under)
    const grass = new THREE.Mesh(own(lawn(Math.max(rows[0].length + 1, SHEET[0] / SIZES[size]), Math.max(rows.length + 1, SHEET[1] / SIZES[size]))), painted)
    grass.position.y = -SLAB
    place.add(grass)
    const cells = (test: (c: string) => boolean) => rows.flatMap((row, z) => Array.from(row).flatMap((c, x): { c: string; x: number; z: number }[] => (test(c) ? [{ c, x: x + 0.5 - mid[0], z: z + 0.5 - mid[1] }] : [])))
    const sheets = (list: { c: string; x: number; z: number }[], paint: THREE.Material, y: number) => {
      if (!list.length) return
      const mesh = own(new THREE.InstancedMesh(flat, paint, list.length))
      const m = new THREE.Matrix4()
      list.forEach(({ c, x, z }, i) => {
        const way = slopeOf(c)
        // The arrows on the picture point towards +z.
        mesh.setMatrixAt(i, m.makeRotationY(way ? Math.atan2(way[0], way[1]) : 0).setPosition(x, y, z))
      })
      mesh.frustumCulled = false
      place.add(mesh)
    }
    sheets(cells((c) => !!slopeOf(c)), flowPaint, 0.012)
    sheets(cells((c) => c === 'w'), wetPaint, -0.09)
    for (const { x, z } of cells((c) => c === 'o')) {
      const p = new THREE.Mesh(pegShape, painted)
      p.position.set(x, 0, z)
      place.add(p)
    }
    cells((c) => c === '1' || c === '2').forEach(({ x, z }, i) => {
      const [hoopy, hollow] = [new THREE.Mesh(hoop, pipes[i % 2]), new THREE.Mesh(disc, black)]
      hoopy.scale.setScalar(0.46)
      hollow.scale.setScalar(0.37)
      hoopy.position.set(x, 0.016, z)
      hollow.position.set(x, 0.014, z)
      place.add(hollow, hoopy)
    })
    const [cup] = cells((c) => c === 'H')
    const [hollow, edge, stick] = [new THREE.Mesh(disc, black), new THREE.Mesh(hoop, rim), new THREE.Mesh(poleShape, painted)]
    hollow.scale.setScalar(CUP)
    edge.scale.setScalar(CUP + 0.06)
    flag = new THREE.Mesh(own(cloth('#E5484D')), painted)
    hollow.position.set(cup.x, 0.014, cup.z)
    edge.position.set(cup.x, 0.016, cup.z)
    stick.position.set(cup.x, 0, cup.z)
    flag.position.copy(stick.position)
    place.add(hollow, edge, stick, flag)
    moving = (hole.movers ?? []).map((o) => {
      const mesh = new THREE.Mesh(own(o.kind === 'bar' ? sail(o.long) : crate(o)), painted)
      place.add(mesh)
      return mesh
    })
  }

  // ── The ball and the aiming ──
  const ball = new THREE.Mesh(new THREE.BufferGeometry(), painted)
  const shade = new THREE.Mesh(disc, shadowPaint)
  shade.scale.setScalar(BALL * 1.05)
  const halo = new THREE.Mesh(hoop, see(0xffffff, 0.9))
  const dotPaint = see(0xffffff, 0.95)
  const dots = keep(new THREE.InstancedMesh(disc, dotPaint, DOTS))
  const needle = new THREE.Mesh(keep(new THREE.ConeGeometry(0.17, 0.5, 3).rotateX(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.15, 1)), dotPaint)
  const chips = keep(new THREE.InstancedMesh(keep(splinter()), painted, CHIPS))
  for (const m of [dots, chips]) { m.frustumCulled = false; m.count = 0 }
  table.add(ball, shade, halo, dots, needle, chips)
  let color = ''
  const roll = new THREE.Quaternion()
  const axis = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const spin = new THREE.Euler()
  const [v, s] = [new THREE.Vector3(), new THREE.Vector3()]
  const bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; color: THREE.Color }[] = []
  const burst = (x: number, z: number, n: number, fast: number, colors: readonly string[]) => {
    for (let i = 0; i < n && bits.length < CHIPS; i++) {
      const a = Math.random() * 7
      const out = fast * (0.3 + Math.random() * 0.7)
      bits.push({ x, y: 0.2, z, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: fast * (0.8 + Math.random() * 1.2), size: 0.08 + Math.random() * 0.12, left: 0.6 + Math.random() * 0.7, color: new THREE.Color(colors[i % colors.length]) })
    }
  }

  // ── Friends' balls ──
  interface Friend { ball: THREE.Mesh; shade: THREE.Mesh; tag: THREE.Sprite; key: string; x: number; z: number; drop(): void }
  const friends = new Map<string, Friend>()
  const friendOf = (o: Other): Friend => {
    const key = `${o.name}${o.color}`
    const old = friends.get(o.id)
    if (old?.key === key) return old
    old?.drop()
    const shape = golfBall(o.color)
    const f: Friend = {
      ball: new THREE.Mesh(shape, painted), shade: new THREE.Mesh(disc, shadowPaint), tag: nameTag(o.name, o.color), key, x: o.x, z: o.z,
      drop: () => {
        table.remove(f.ball, f.shade, f.tag)
        shape.dispose()
        f.tag.material.map?.dispose()
        f.tag.material.dispose()
        friends.delete(o.id)
      },
    }
    f.ball.scale.setScalar(BALL)
    f.shade.scale.setScalar(BALL * 1.05)
    f.tag.scale.set(1.9, 0.475, 1)
    table.add(f.ball, f.shade, f.tag)
    friends.set(o.id, f)
    return f
  }
  const drawFriends = (others: readonly Other[], dt: number) => {
    friends.forEach((f, id) => { if (!others.some((o) => o.id === id)) f.drop() })
    for (const o of others) {
      const f = friendOf(o)
      const [dx, dz] = [o.x - f.x, o.z - f.z]
      // Ten messages a second, smoothed; a far jump is a tunnel or a new hole.
      const k = Math.hypot(dx, dz) > 2.5 ? 1 : 1 - Math.exp(-12 * dt)
      const [mx, mz] = [dx * k, dz * k]
      f.x += mx
      f.z += mz
      const far = Math.hypot(mx, mz)
      if (far > 1e-4) f.ball.quaternion.premultiply(roll.setFromAxisAngle(axis.set(mz / far, 0, -mx / far), far / BALL))
      const [x, z] = [f.x - mid[0], f.z - mid[1]]
      f.ball.position.set(x, BALL, z)
      f.shade.position.set(x + 0.04, 0.019, z + 0.04)
      f.tag.position.set(x, 0.95, z)
      f.ball.visible = f.shade.visible = f.tag.visible = !o.done
    }
  }

  let round: Round | null = null
  let size: Size = 'ban'
  let pull: { x: number; up: number; power: number } | null = null
  let eye: Frame['eye'] = null
  let last = 0
  let shown = ''
  let sunk = 0
  const angleOf = (p: { x: number; up: number }) => {
    const at = turned(eye, p.x, p.up)
    return Math.atan2(at.z, at.x)
  }

  const pace = new Pace()
  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  resize()
  warm(renderer, scene, camera, [chips])

  return {
    show: (r, next) => { round = r; size = next },
    aim: (next) => {
      pull = next
      return next ? angleOf(next) : 0
    },
    happened: (what) => {
      const b = round?.roll.ball
      if (!b) return
      const [x, z] = [b.x - mid[0], b.z - mid[1]]
      if (what === 'cup') burst(x, z, 70, 3.4, ['#7C3AED', '#F59E0B', '#22C55E', '#38BDF8', '#FFFFFF'])
      else if (what === 'water') burst(ball.position.x, ball.position.z, 26, 2, ['#9CCBFF', '#FFFFFF', '#3A86E6'])
      else if (what === 'peg') burst(x, z, 8, 1.6, ['#FF8A8A', '#FFFFFF'])
      else if (what === 'tunnel') burst(x, z, 14, 1.8, ['#A78BFA', '#F59E0B'])
    },
    render: (f) => {
      const t = performance.now() / 1000
      const dt = Math.min(0.1, Math.max(0, t - last))
      last = t
      eye = f.eye
      if (f.eye && pace.add(f.dtMs)) resize()
      scene.visible = !!f.eye && !!round
      if (!f.eye || !round) return renderer.render(scene, camera)
      lookThrough(camera, f.eye, f.lens)
      const r = round
      if (r.hole !== now || size !== builtFor) build(r.hole)
      table.scale.setScalar(SIZES[size])
      table.position.y = SLAB * SIZES[size]
      if (r.player.color !== color) {
        color = r.player.color
        ball.geometry.dispose()
        ball.geometry = golfBall(color)
      }
      const time = r.roll.time + r.ahead
      ;(r.hole.movers ?? []).forEach((o, i) => {
        const at = placeOf(o, time)
        moving[i].position.set(at.x - mid[0], 0, at.z - mid[1])
        moving[i].rotation.y = -at.turn
      })
      if (flag) flag.rotation.y = calm ? 0.3 : 0.3 + Math.sin(t * 2.3) * 0.18

      const { ball: b } = r.roll
      const [x, z] = [b.x + b.vx * r.ahead - mid[0], b.z + b.vz * r.ahead - mid[1]]
      const speed = Math.hypot(b.vx, b.vz)
      if (speed > 0.02) ball.quaternion.premultiply(roll.setFromAxisAngle(axis.set(b.vz / speed, 0, -b.vx / speed), (speed * dt) / BALL))
      const key = `${r.hole.id}${r.turn}${r.stage === 'done'}`
      if (key !== shown) { shown = key; sunk = 0 }
      // Shown by the machine, the ball comes back out.
      sunk = r.made ? Math.min(1, sunk + dt * 4) : 0
      ball.scale.setScalar(BALL)
      ball.position.set(x, BALL - sunk * 0.6, z)
      ball.visible = sunk < 1
      shade.visible = !sunk
      shade.position.set(x + 0.04, 0.02, z + 0.04)
      drawFriends(r.others, dt)
      const aiming = r.stage === 'aim' && !r.roll.moving
      halo.visible = aiming
      halo.position.set(x, 0.022, z)
      halo.scale.setScalar(0.36 + (calm ? 0 : Math.sin(t * 4) * 0.05))

      const strong = aiming && pull && pull.power > 0 ? { angle: angleOf(pull), power: pull.power } : r.planned
      needle.visible = !!strong
      dots.count = 0
      if (strong) {
        const a = strong.angle
        dotPaint.color.setHSL(0.33 - strong.power * 0.33, strong.power < 0.1 ? 0 : 0.95, 0.62)
        const path = preview(r.hole, [b.x, b.z], a, strong.power)
        path.slice(0, DOTS).forEach(([px, pz], i) => dots.setMatrixAt(i, m.makeScale(0.1 - i * 0.0025, 1, 0.1 - i * 0.0025).setPosition(px - mid[0], 0.03, pz - mid[1])))
        dots.count = Math.min(DOTS, path.length)
        dots.instanceMatrix.needsUpdate = true
        needle.position.set(x + Math.cos(a) * 0.6, 0.12, z + Math.sin(a) * 0.6)
        needle.rotation.y = -a
      }
      dots.visible = dots.count > 0

      if (!calm) { flow.offset.y = (t * 0.55) % 1; wet.offset.set(Math.sin(t * 0.5) * 0.1, (t * 0.05) % 1) }
      let n = 0
      for (let i = bits.length - 1; i >= 0; i--) {
        const o = bits[i]
        o.left -= dt
        if (o.left <= 0) { bits.splice(i, 1); continue }
        o.vy -= 11 * dt
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt
        if (o.y < 0.02) { o.y = 0.02; o.vx *= 0.8; o.vz *= 0.8; o.vy = 0 }
        chips.setMatrixAt(n, m.compose(v.set(o.x, o.y, o.z), q.setFromEuler(spin.set(o.left * 9, o.left * 7, 0)), s.set(o.size, o.size * 0.25, o.size)))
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
      made.forEach((x) => x.dispose())
      friends.forEach((f) => f.drop())
      ball.geometry.dispose()
      used.forEach((x) => x.dispose())
      renderer.dispose()
    },
  }
}
