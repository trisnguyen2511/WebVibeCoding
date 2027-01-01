// Chiến Tranh Trên Bàn — the battle drawn over the camera picture. Ten times a second a new picture of the field arrives
// (`Snap`); in between, soldiers walk on at the same pace, and what must have happened (somebody fell, a bolt landed) is
// worked out from what is different.
import * as THREE from 'three'
import type { Frame } from '@/lib/games/ar/engine'
import { Pace } from '@/lib/games/ar/pace'
import { aimAt, homeOf, MAX_ARMY, MAX_MINERS, SPECS, WALL, type Mark, type Side } from '@/lib/games/ar/war'
import { colorOf, type Snap, type UnitView } from '@/lib/games/ar/war-room'
import type { View } from './camera'
import { aimed, lookThrough } from './view'
import { arrow, BOARD, bolt, BRICK, castle, crossbow, FLAG_AT, figures, flag, GATE, ground, JOINTS, MINE, mine, PERCH, splinter, type Brick, type Figure, type Joint } from './war-figures'

export type Noise = 'clash' | 'fall' | 'shoot' | 'boom' | 'stone'

export interface WarView extends View {
  /** The newest picture of the field. */
  show(snap: Snap): void
  /** Where my crossbow would hit, as of the last frame. */
  mark(): Mark | null
}

const SIDES = [0, 1] as const
const KINDS: readonly Figure[] = ['kiem', 'cung', 'lon', 'mo']
const MANY = MAX_ARMY * 2
const SPLINTERS = 160
const SHOTS = 48
const DYING = 1.3

interface Mover extends UnitView { /** Shown at; on the way from `fx, fz` since `at`. */ px: number; pz: number; fx: number; fz: number; at: number; turn: number; want: number }
interface Fallen { side: Side; kind: Figure; x: number; z: number; turn: number; at: number }
interface Splinter { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; color: THREE.Color }

export function createWarScene(canvas: HTMLCanvasElement, mySide: Side, onNoise: (n: Noise) => void): WarView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false
  const used: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => { used.push(x); return x }

  // Everything below is in steps; `table` shrinks it to the size on the table.
  const table = new THREE.Group()
  scene.add(table)
  const field = new THREE.Group()
  field.position.y = BOARD.thick
  table.add(field)
  const painted = keep(new THREE.MeshBasicMaterial({ vertexColors: true }))

  const grass = keep(new THREE.CanvasTexture(ground()))
  grass.colorSpace = THREE.SRGBColorSpace
  grass.magFilter = THREE.NearestFilter
  const earth = keep(new THREE.MeshBasicMaterial({ color: 0x5b4029 }))
  const earthDark = keep(new THREE.MeshBasicMaterial({ color: 0x46311f }))
  const top = keep(new THREE.MeshBasicMaterial({ map: grass }))
  const slab = new THREE.Mesh(keep(new THREE.BoxGeometry(BOARD.long, BOARD.thick, BOARD.wide)), [earthDark, earthDark, top, earthDark, earth, earth])
  slab.position.y = BOARD.thick / 2
  table.add(slab)
  const under = new THREE.Mesh(keep(new THREE.PlaneGeometry(BOARD.long + 0.8, BOARD.wide + 0.8)), keep(new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false })))
  under.rotation.x = -Math.PI / 2
  table.add(under)

  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, parent: THREE.Object3D = field) => {
    const mesh = keep(new THREE.InstancedMesh(geometry, material, count))
    mesh.frustumCulled = false
    mesh.count = 0
    parent.add(mesh)
    return mesh
  }

  // Shadows: a dark disc each.
  const disc = keep(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2))
  const shadows = instanced(disc, keep(new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false })), MANY * 2 + MAX_MINERS * 2)
  shadows.renderOrder = 1

  const models = SIDES.map((side) => figures(colorOf(side)))
  const troops = models.map((byKind) => Object.fromEntries(KINDS.map((kind) => [kind, Object.fromEntries(JOINTS.map((j) => [j, instanced(keep(byKind[kind].parts[j]), painted, MANY)]))])) as Record<Figure, Record<Joint, THREE.InstancedMesh>>)

  const plate = keep(new THREE.PlaneGeometry(1, 1))
  const bars = instanced(plate, keep(new THREE.MeshBasicMaterial({ color: 0x08080e, depthTest: false, transparent: true })), MANY)
  const fills = instanced(plate, keep(new THREE.MeshBasicMaterial({ depthTest: false, transparent: true })), MANY)
  bars.renderOrder = 8
  fills.renderOrder = 9

  const arrows = instanced(keep(arrow()), painted, SHOTS)
  const bolts = instanced(keep(bolt()), painted, SHOTS)
  const chips = instanced(keep(splinter()), painted, SPLINTERS)

  const brickShape = keep(splinter())
  const forts = SIDES.map((side) => {
    const color = colorOf(side)
    const group = new THREE.Group()
    group.position.set(homeOf(side) + (side ? 1 : -1), 0, 0)
    group.rotation.y = side ? Math.PI : 0
    field.add(group)
    const bricks = castle(color)
    const mesh = instanced(brickShape, painted, bricks.length, group)
    bricks.forEach((b, i) => {
      mesh.setMatrixAt(i, m.makeScale(BRICK, BRICK, BRICK).setPosition(b.x, b.y, b.z))
      mesh.setColorAt(i, tint.set(b.color))
    })
    mesh.count = bricks.length
    const bow = new THREE.Mesh(keep(crossbow(color)), painted)
    bow.position.set(...PERCH)
    const banner = new THREE.Mesh(keep(flag(color)), painted)
    banner.position.set(...FLAG_AT)
    const pit = new THREE.Mesh(keep(mine()), painted)
    pit.position.set(side ? -MINE[0] : MINE[0], 0, MINE[1])
    group.add(bow, banner)
    field.add(pit)
    return { group, bricks, mesh, bow, banner }
  })

  // Where the crossbow will hit.
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.78, 1, 28).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, opacity: 0.9 })))
  ring.renderOrder = 7
  field.add(ring)

  const movers = new Map<number, Mover>()
  let fallen: Fallen[] = []
  let flying: Splinter[] = []
  let snap: Snap | null = null
  let snapAt = 0
  let gap = 100
  let mark: Mark | null = null
  let eye: [number, number, number] = [0, 0, 0]
  const pace = new Pace()

  const burst = (x: number, y: number, z: number, color: string, n: number, force: number, size = 0.1) => {
    for (let i = 0; i < n && flying.length < SPLINTERS; i++) {
      const a = Math.random() * Math.PI * 2
      const v = force * (0.4 + Math.random() * 0.6)
      flying.push({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: force * (0.7 + Math.random()), size: size * (0.6 + Math.random() * 0.8), left: 0.5 + Math.random() * 0.5, color: new THREE.Color(color) })
    }
  }

  const standing = (side: Side, hp: number) => {
    const fort = forts[side]
    const n = Math.round(fort.bricks.length * (hp <= 0 ? 0.12 : 0.35 + 0.65 * hp))
    const before = fort.mesh.count
    if (n === before) return
    fort.mesh.count = n
    // What stood on the keep comes down with it.
    const roof = (at: readonly number[]) => fort.bricks.slice(0, n).reduce((top, b) => (Math.abs(b.x - at[0]) < 0.45 && Math.abs(b.z - at[2]) < 0.3 ? Math.max(top, b.y + BRICK / 2) : top), 0)
    fort.bow.position.y = roof(PERCH)
    fort.banner.position.y = roof(FLAG_AT)
    if (n > before) return
    const flip = side ? -1 : 1
    fort.bricks.slice(n, Math.min(before, n + 14)).forEach((b: Brick) => burst(fort.group.position.x + b.x * flip, b.y, b.z * flip, b.color, 2, 1.6, 0.26))
    if (hp <= 0) burst(fort.group.position.x, 1, 0, '#F2C230', 30, 4.5, 0.2)
    onNoise('stone')
  }

  const show = (next: Snap) => {
    const now = performance.now()
    const fresh = !snap || next.time < snap.time
    // How often pictures come decides how fast to walk from one to the next.
    if (!fresh && now - snapAt < 400) gap += (now - snapAt - gap) * 0.15
    if (fresh) {
      movers.clear()
      fallen = []
    }
    const here = new Set<number>()
    for (const u of next.units) {
      here.add(u.id)
      const old = movers.get(u.id)
      const dx = old ? u.x - old.px : 0
      const dz = old ? u.z - old.pz : 0
      const before = old?.hp ?? 1
      const face = u.doing === 'walk' && Math.hypot(dx, dz) > 0.03 ? Math.atan2(-dz, dx) : u.doing === 'hit' ? facing(u, next.units) : old?.want ?? (u.side ? Math.PI : 0)
      movers.set(u.id, { ...u, px: old?.px ?? u.x, pz: old?.pz ?? u.z, fx: old?.px ?? u.x, fz: old?.pz ?? u.z, at: now, turn: old?.turn ?? (u.side ? Math.PI : 0), want: face })
      if (u.hp < before - 0.005) {
        burst(u.x, u.kind === 'lon' ? 1.2 : 0.7, u.z, '#F4F6F8', 2, 1.2, 0.07)
        onNoise('clash')
      }
    }
    movers.forEach((u, id) => {
      if (here.has(id)) return
      movers.delete(id)
      if (next.stage === 'wait') return
      fallen.push({ side: u.side, kind: u.kind, x: u.px, z: u.pz, turn: u.turn, at: now })
      burst(u.px, 0.5, u.pz, colorOf(u.side), u.kind === 'lon' ? 14 : 6, u.kind === 'lon' ? 2.4 : 1.7)
      onNoise('fall')
    })
    if (!fresh && snap) {
      const were = new Set(snap.shots.map((s) => s.id))
      for (const s of next.shots) if (!were.has(s.id) && s.bolt) {
        forts[s.side].bow.rotation.y = Math.atan2(-(s.z1 - s.z0), s.x1 - s.x0) - (s.side ? Math.PI : 0)
        onNoise('shoot')
      }
      const still = new Set(next.shots.map((s) => s.id))
      for (const s of snap.shots) if (s.bolt && !still.has(s.id)) {
        burst(s.x1, 0.15, s.z1, '#8A6A42', 12, 2.4, 0.14)
        onNoise('boom')
      }
    }
    for (const side of SIDES) standing(side, next.camps[side].hp)
    snap = next
    snapAt = now
  }

  /** One figure: body, legs and arm, each turned on its own joint. `fall` 0..1 tips it over. */
  const pose = (side: Side, kind: Figure, x: number, z: number, turn: number, step: number, swing: number, fall: number) => {
    const model = models[side][kind]
    const s = model.size
    root.compose(v.set(x, Math.abs(Math.sin(step)) * 0.05 * s - Math.max(0, fall - 1) * 0.4 * s, z), q.setFromEuler(e.set(0, turn, Math.min(1, fall) * 1.5, 'YXZ')), scale.setScalar(s))
    const meshes = troops[side][kind]
    const i = meshes.body.count
    if (i >= MANY) return
    const at = (joint: Joint, px: number, py: number, pz: number, rz: number) => {
      const mesh = meshes[joint]
      mesh.setMatrixAt(i, m.makeRotationZ(rz).setPosition(px, py, pz).premultiply(root))
      mesh.count = i + 1
    }
    const stride = Math.sin(step) * 0.7
    at('body', 0, 0, 0, swing * -0.06)
    at('left', 0, model.hip, model.stance, stride)
    at('right', 0, model.hip, -model.stance, -stride)
    at('arm', ...model.shoulder, swing)
    if (fall < 1 && shadows.count < shadows.instanceMatrix.count) shadows.setMatrixAt(shadows.count++, m.makeScale(0.3 * s, 1, 0.3 * s).setPosition(x, 0.015, z))
  }

  const draw = (dt: number, now: number) => {
    if (!snap) return
    const running = snap.stage === 'play' && !snap.held
    const clock = snap.time + (running ? Math.min(0.25, (now - snapAt) / 1000) : 0)
    for (const side of SIDES) for (const kind of KINDS) for (const j of JOINTS) troops[side][kind][j].count = 0
    shadows.count = bars.count = fills.count = arrows.count = bolts.count = 0
    const facingMe = camera.quaternion.setFromRotationMatrix(camera.matrix)

    movers.forEach((u) => {
      const k = Math.min(1, (now - u.at) / (gap * 1.1))
      u.px = u.fx + (u.x - u.fx) * k
      u.pz = u.fz + (u.z - u.fz) * k
      const off = Math.atan2(Math.sin(u.want - u.turn), Math.cos(u.want - u.turn))
      u.turn += off * Math.min(1, dt * 10)
      const spec = SPECS[u.kind]
      const beat = ((clock / spec.every + u.id * 0.37) % 1)
      // Raise slowly, strike quickly.
      const swing = u.doing !== 'hit' || !running ? 0.15 : u.kind === 'cung' ? 1.5 : beat < 0.65 ? 0.3 + (beat / 0.65) * 1.9 : 2.2 - ((beat - 0.65) / 0.35) * 2.6
      pose(u.side, u.kind, u.px, u.pz, u.turn, u.doing === 'walk' && running ? clock * spec.speed * 6.5 + u.id : 0, swing, 0)
      if (u.hp < 0.995) {
        const { tall, size } = models[u.side][u.kind]
        const wide = u.kind === 'lon' ? 1.1 : 0.6
        v.set(u.px, tall * size + 0.22, u.pz)
        bars.setMatrixAt(bars.count, m.compose(v, facingMe, scale.set(wide + 0.08, 0.16, 1)))
        // Grows from the left edge as seen on screen.
        v.add(side1.set(-(wide * (1 - u.hp)) / 2, 0, 0).applyQuaternion(facingMe))
        fills.setMatrixAt(fills.count, m.compose(v, facingMe, scale.set(wide * u.hp, 0.09, 1)))
        fills.setColorAt(fills.count, tint.set(colorOf(u.side)))
        bars.count++
        fills.count++
      }
    })
    fallen = fallen.filter((f) => {
      const t = (now - f.at) / 1000
      if (t > DYING) return false
      pose(f.side, f.kind, f.x, f.z, f.turn, 0, 0.4, t < 0.35 ? t / 0.35 : 1 + Math.max(0, t - 0.8) * 2)
      return true
    })

    // Miners go back and forth by the clock; nobody can touch them.
    for (const side of SIDES) {
      const n = Math.min(MAX_MINERS, snap.camps[side].miners)
      const flip = side ? -1 : 1
      for (let i = 0; i < n; i++) {
        const t = (snap.time === 0 ? 0 : clock) / 7 + i / Math.max(1, n)
        const u = t % 1
        const digging = u < 0.4
        const there = u < 0.4 ? 1 : u < 0.68 ? 1 - (u - 0.4) / 0.28 : u < 0.72 ? 0 : (u - 0.72) / 0.28
        const spread = (i - (n - 1) / 2) * 0.4
        const x = (GATE[0] + (MINE[0] + spread - GATE[0]) * there) * flip
        const z = GATE[1] + (MINE[1] - 0.75 - GATE[1]) * there
        const back = Math.atan2(-(GATE[1] - MINE[1]), (GATE[0] - MINE[0]) * flip)
        pose(side, 'mo', x, z, digging ? -Math.PI / 2 : u < 0.7 ? back : back + Math.PI, digging || !running ? 0 : clock * 9 + i, digging && running ? 0.6 + Math.sin(clock * 7 + i) * 0.9 : 0.1, 0)
      }
    }

    for (const s of snap.shots) {
      const mesh = s.bolt ? bolts : arrows
      if (mesh.count >= SHOTS) continue
      const t = Math.min(1, Math.max(0, (clock - s.from) / (s.to - s.from)))
      const far = Math.hypot(s.x1 - s.x0, s.z1 - s.z0)
      const [y0, y1, hill] = s.bolt ? [PERCH[1] + 0.5, 0.2, far * 0.05] : [0.7, 0.5, far * 0.16]
      const y = y0 + (y1 - y0) * t + hill * 4 * t * (1 - t)
      const climb = y1 - y0 + hill * 4 * (1 - 2 * t)
      q.setFromUnitVectors(side1.set(1, 0, 0), v.set(s.x1 - s.x0, climb, s.z1 - s.z0).normalize())
      mesh.setMatrixAt(mesh.count++, m.compose(v.set(s.x0 + (s.x1 - s.x0) * t, y, s.z0 + (s.z1 - s.z0) * t), q, scale.setScalar(1)))
    }

    flying = flying.filter((c) => (c.left -= dt) > 0)
    flying.forEach((c, i) => {
      c.vy -= 9 * dt
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.z += c.vz * dt
      if (c.y < c.size / 2) {
        c.y = c.size / 2
        c.vy *= -0.3
        c.vx *= 0.6
        c.vz *= 0.6
      }
      chips.setMatrixAt(i, m.makeRotationY(c.left * 9).scale(scale.setScalar(c.size * Math.min(1, c.left * 4))).setPosition(c.x, c.y, c.z))
      chips.setColorAt(i, c.color)
    })
    chips.count = flying.length

    forts.forEach((f, side) => {
      const hp = snap?.camps[side].hp ?? 1
      f.banner.visible = hp > 0.05
      f.banner.rotation.y = Math.sin(now / 420 + side) * 0.25
      f.bow.visible = hp > 0
    })
    const meshes = [shadows, bars, fills, arrows, bolts, chips, ...SIDES.flatMap((s) => KINDS.flatMap((k) => JOINTS.map((j) => troops[s][k][j])))]
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.count) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  const point = (frame: Frame) => {
    mark = null
    if (frame.eye && snap && snap.stage !== 'over') mark = aimAt(eye, aimed(frame.eye, frame.lens), Array.from(movers.values()).filter((u) => u.side !== mySide).map((u) => ({ id: u.id, kind: u.kind, x: u.px, z: u.pz })), mySide)
    ring.visible = !!mark && snap?.stage === 'play'
    if (!mark || !snap) return
    const foe = mark.id === undefined ? undefined : movers.get(mark.id)
    ring.position.set(mark.x, 0.04, mark.z)
    ring.scale.setScalar(foe ? SPECS[foe.kind].body + 0.25 : 0.75)
    const ready = snap.camps[mySide].reload <= 0.05
    ring.material.color.set(!mark.ok ? '#52525B' : foe ? '#F87171' : '#FFFFFF')
    ring.material.opacity = ready || !mark.ok ? 0.95 : 0.45
    if (mark.ok) forts[mySide].bow.rotation.y = Math.atan2(-mark.z, mark.x - homeOf(mySide)) - (mySide ? Math.PI : 0)
  }

  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  resize()

  return {
    show,
    mark: () => mark,
    resize,
    render: (frame) => {
      const now = performance.now()
      if (frame.eye && pace.add(frame.dtMs)) resize()
      scene.visible = !!frame.eye
      if (frame.eye && snap) {
        const size = snap.length / BOARD.long
        table.scale.setScalar(size)
        lookThrough(camera, frame.eye, frame.lens)
        const { p } = frame.eye
        eye = [p[0] / size, p[1] / size - BOARD.thick, p[2] / size]
        draw(frame.dtMs / 1000, now)
        point(frame)
      }
      renderer.render(scene, camera)
    },
    dispose: () => {
      used.forEach((x) => x.dispose())
      renderer.dispose()
    },
  }
}

/** Whoever strikes looks at the nearest enemy, or at the castle. */
function facing(u: UnitView, all: readonly UnitView[]): number {
  let x = u.side ? -WALL - 1 : WALL + 1
  let z = u.z
  let near = SPECS[u.kind].reach + 0.8
  for (const o of all) {
    const d = Math.hypot(o.x - u.x, o.z - u.z)
    if (o.side !== u.side && d < near) {
      near = d
      x = o.x
      z = o.z
    }
  }
  return Math.atan2(-(z - u.z), x - u.x)
}

// Scratch space, so that nothing has to be thrown away sixty times a second.
const m = new THREE.Matrix4()
const root = new THREE.Matrix4()
const v = new THREE.Vector3()
const side1 = new THREE.Vector3()
const scale = new THREE.Vector3()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const tint = new THREE.Color()
