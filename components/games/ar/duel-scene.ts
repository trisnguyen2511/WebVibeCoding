// Đấu Trên Giấy — the fight drawn over the camera picture. Reads the rules' own state for every picture and only adds what
// the rules do not know: how an animal looks while it strikes, falls or waits.
import * as THREE from 'three'
import type { Frame } from '@/lib/games/ar/engine'
import { smooth } from '@/lib/games/ar/graphics'
import { Pace } from '@/lib/games/ar/pace'
import { BALL, GOODS, ITEMS, SHEET, type Animal, type Event, type Fighter, type Input, type Item } from '@/lib/games/ar/duel'
import type { Fighting, Ring } from '@/lib/games/ar/duel-room'
import { splinter } from './boxes'
import { animal, card, crumpled, fence, FLOAT, goalFrame, ink, net, paper, rim, squares, TRAY } from './duel-figures'
import type { View } from './camera'
import { dough } from './dough'
import { lookThrough, nameTag, turned, warm } from './view'
import { PERSON_COLORS } from '@/lib/games/ar/site'

export interface DuelView extends View {
  show(ring: Ring): void
  /** The stick as the player sees it (up is away from them), turned to the sheet. */
  turn(x: number, up: number): Pick<Input, 'x' | 'z'>
}

interface Body { seat: Fighting; mine: boolean; group: THREE.Group; lean: THREE.Group; paint: THREE.MeshBasicMaterial; feet: THREE.Mesh[]; fists: THREE.Mesh[]; ring: THREE.Mesh; tag: THREE.Sprite | null; has: THREE.Sprite; wide: number; x: number; z: number; face: number; step: number; flash: number; pop: number; made: { dispose(): void }[] }
interface Chip { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; color: THREE.Color }
const CHIPS = 160
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export function createDuelScene(canvas: HTMLCanvasElement, onEvent: (e: Event, mine: boolean) => void): DuelView {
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
  const painted = keep(dough({ vertexColors: true }, 1.6))
  const inkMap = keep(ink())
  inkMap.wrapS = inkMap.wrapT = THREE.RepeatWrapping
  const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(TRAY.x * 2, TRAY.z * 2).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: inkMap })))
  sea.position.y = 0.12
  table.add(sea, new THREE.Mesh(keep(rim()), painted))

  const field = new THREE.Group()
  field.position.y = FLOAT
  table.add(field)
  const face = keep(new THREE.MeshBasicMaterial({ map: keep(squares()) }))
  const edge = keep(new THREE.MeshBasicMaterial({ color: 0xcfc7b4 }))
  const dark = keep(new THREE.MeshBasicMaterial({ color: 0x0c1440, transparent: true, opacity: 0.45, depthWrite: false }))
  const sheet = new THREE.Mesh(new THREE.BufferGeometry(), face)
  const side = new THREE.Mesh(sheet.geometry, edge)
  const shade = new THREE.Mesh(sheet.geometry, dark)
  side.position.y = -0.22
  side.scale.set(1.004, 1, 1.004)
  shade.position.set(0.5, -FLOAT + 0.16, 0.5)
  field.add(sheet, side, shade)
  const circle = new THREE.Mesh(keep(new THREE.RingGeometry(2.7, 2.95, 40).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xe5636a, transparent: true, opacity: 0.7, depthWrite: false })))
  circle.position.y = 0.02
  field.add(circle)

  // What is torn off next, and what has just been.
  const red = keep(new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, depthWrite: false }))
  const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
  const warning = new THREE.Group()
  warning.position.y = 0.03
  const strips = new THREE.Group()
  const stripFace = keep(new THREE.MeshBasicMaterial({ color: 0xfbf8f0, transparent: true, side: THREE.DoubleSide }))
  for (let i = 0; i < 4; i++) { warning.add(new THREE.Mesh(flat, red)); strips.add(new THREE.Mesh(flat, stripFace)) }
  field.add(warning, strips)
  /** Places four strips around the inside of one rectangle, down to the next. */
  const frame = (g: THREE.Group, a: { x: number; z: number }, b: { x: number; z: number }) => {
    const [dx, dz] = [a.x - b.x, a.z - b.z]
    const at = [[0, b.z + dz / 2, a.x * 2, dz], [0, -b.z - dz / 2, a.x * 2, dz], [b.x + dx / 2, 0, dx, b.z * 2], [-b.x - dx / 2, 0, dx, b.z * 2]]
    g.children.forEach((m, i) => {
      m.position.set(at[i][0], 0, at[i][1])
      m.rotation.set(0, 0, 0)
      m.scale.set(Math.max(0.001, at[i][2]), 1, Math.max(0.001, at[i][3]))
    })
  }
  let tears = -1
  let tornAt = -9
  const cut = (ring: Ring, now: number) => {
    const { duel } = ring
    const fresh = tears >= 0 && duel.tears === tears + 1
    if (fresh) { frame(strips, duel.half(tears), duel.half()); tornAt = now }
    tears = duel.tears
    const { x, z } = duel.half()
    sheet.geometry.dispose()
    sheet.geometry = side.geometry = shade.geometry = paper(x, z, tears > 0)
    frame(warning, duel.half(), duel.half(tears + 1))
  }

  const disc = keep(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2))
  const shadowPaint = keep(new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false }))
  const hoop = keep(new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2))
  const power = new THREE.Mesh(hoop, keep(new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, opacity: 0.8, depthWrite: false })))
  const splash = new THREE.InstancedMesh(hoop, keep(new THREE.MeshBasicMaterial({ color: 0x9db6ff, transparent: true, opacity: 0.8, depthWrite: false })), 12)
  const gusts = new THREE.InstancedMesh(hoop, keep(new THREE.MeshBasicMaterial({ color: 0x7c3aed, transparent: true, opacity: 0.55, depthWrite: false })), 6)
  const powers = [0, 1, 2, 3].map(() => power.clone())
  powers.forEach((p) => field.add(p))
  const waves: { mesh: THREE.InstancedMesh; x: number; z: number; at: number; big: number; long: number }[] = []
  const chips = new THREE.InstancedMesh(keep(splinter()), painted, CHIPS)
  for (const mesh of [splash, gusts, chips]) { mesh.frustumCulled = false; mesh.count = 0; keep(mesh) }
  table.add(splash)
  field.add(gusts, chips)
  const bits: Chip[] = []

  const cards = Object.fromEntries(ITEMS.map((i) => [i, keep(new THREE.SpriteMaterial({ map: keep(card(GOODS[i].icon)), depthTest: true }))])) as Record<Item, THREE.SpriteMaterial>
  const falling = [0, 1, 2, 3, 4].map(() => {
    const s = new THREE.Sprite(cards.tay)
    const shadow = new THREE.Mesh(disc, shadowPaint)
    shadow.position.y = 0.03
    field.add(s, shadow)
    return { s, shadow }
  })

  // Oil lies about in puddles; the wind is seen by what it blows along.
  const OILS = [[-5, -8, 3.4], [4.5, -4, 2.6], [-3, 3.5, 2.9], [5, 9, 3.3], [-6, 11, 1.8], [7, 2.5, 1.6]] as const
  const oil = keep(new THREE.InstancedMesh(disc, keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.38, depthWrite: false })), OILS.length))
  OILS.forEach(([ox, oz, big], i) => oil.setMatrixAt(i, new THREE.Matrix4().makeScale(big, 1, big * 0.7).setPosition(ox, 0.012, oz)))
  oil.frustumCulled = false
  const STREAKS = 16
  const streaks = keep(new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 0.08, 0.26)), keep(new THREE.MeshBasicMaterial({ color: 0x6ba6e0, transparent: true, opacity: 0.7, depthWrite: false })), STREAKS))
  streaks.frustumCulled = false
  field.add(oil, streaks)
  const blowing = (r: Ring, now: number) => {
    const { wind, ground } = r.duel
    const { x, z } = r.duel.half()
    // No puddle hangs in the air where the sheet has been torn off.
    oil.visible = ground === 'dau'
    oil.count = oil.visible ? OILS.filter(([ox, oz, big]) => Math.abs(ox) + big < x + 1 && Math.abs(oz) + big < z + 1).length : 0
    const k = Math.hypot(wind.x, wind.z)
    streaks.visible = k > 0.05
    if (!streaks.visible) return
    const turn = Math.atan2(-wind.z, wind.x)
    const [long, wide] = wind.x ? [SHEET.x, SHEET.z] : [SHEET.z, SHEET.x]
    for (let i = 0; i < STREAKS; i++) {
      // Each in its own lane, all the way across and then again.
      const t = (calm ? i * 0.37 : now * (0.9 + (i % 4) * 0.17) + i * 0.37) % 1
      const along = (t * 2 - 1) * (long + 3)
      const across = (((i * 7) % STREAKS) / (STREAKS - 1) - 0.5) * 2 * wide
      const a = Math.sin(t * Math.PI) * k
      q.setFromEuler(spin.set(0, turn, 0))
      v.set(wind.x ? Math.sign(wind.x) * along : across, 0.5 + (i % 5) * 0.9, wind.x ? across : Math.sign(wind.z) * along)
      streaks.setMatrixAt(i, m.compose(v, q, s.set(0.2 + a * 4.2, a, a)))
    }
    streaks.instanceMatrix.needsUpdate = true
  }

  // Football: the ball, pencils around the sheet, a goal at either end.
  const pitch = new THREE.Group()
  const ball = new THREE.Mesh(keep(crumpled()), painted)
  ball.scale.setScalar(BALL.size)
  const under = new THREE.Mesh(disc, shadowPaint)
  under.scale.setScalar(BALL.size)
  const mesh = keep(net())
  mesh.repeat.set(10, 4)
  const netPaint = keep(new THREE.MeshBasicMaterial({ map: mesh, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
  const netting = keep(new THREE.PlaneGeometry(BALL.goal * 2, Math.hypot(3, 2.4)))
  pitch.add(ball, under, new THREE.Mesh(keep(fence(SHEET.x, SHEET.z, BALL.goal)), painted))
  for (const end of [0, 1]) {
    // The far goal belongs to those who play from the far end.
    const goal = new THREE.Group()
    const back = new THREE.Mesh(netting, netPaint)
    back.position.set(0, 1.5, -1.2)
    back.rotation.x = Math.atan2(2.4, 3)
    goal.add(new THREE.Mesh(keep(goalFrame(BALL.goal, PERSON_COLORS[end ? 0 : 1])), painted), back)
    goal.position.z = end ? SHEET.z + 0.3 : -SHEET.z - 0.3
    goal.rotation.y = end ? Math.PI : 0
    pitch.add(goal)
  }
  pitch.visible = false
  field.add(pitch)
  const at = { x: 0, z: 0 }
  const roll = new THREE.Quaternion()
  const axis = new THREE.Vector3()
  const rolling = (r: Ring, dt: number) => {
    const { ball: real } = r.duel
    pitch.visible = !!real
    if (!real) return
    const moving = r.stage === 'play' && !r.halted
    if (moving) { at.x += real.vx * dt; at.z += real.vz * dt }
    const far = Math.hypot(real.x - at.x, real.z - at.z)
    const k = far > 6 ? 1 : ease(20, dt)
    at.x += (real.x - at.x) * k
    at.z += (real.z - at.z) * k
    const speed = Math.hypot(real.vx, real.vz)
    if (moving && speed > 0.1) ball.quaternion.premultiply(roll.setFromAxisAngle(axis.set(real.vz / speed, 0, -real.vx / speed), (speed * dt) / BALL.size))
    ball.position.set(at.x, BALL.size * 0.95, at.z)
    under.position.set(at.x, 0.035, at.z)
  }

  let bodies: Body[] = []
  const clear = () => {
    bodies.forEach((b) => { b.group.removeFromParent(); b.made.forEach((x) => x.dispose()) })
    bodies = []
  }
  const build = (seat: Fighting, kind: Animal, mine: boolean, named: boolean, f: Fighter): Body => {
    const made: { dispose(): void }[] = []
    const own = <T extends { dispose(): void }>(x: T) => { made.push(x); return x }
    const shape = animal(kind, seat.color, seat.hat)
    own(shape.body); own(shape.foot); own(shape.fist)
    const paint = own(dough({ vertexColors: true }, 1.6))
    const group = new THREE.Group()
    const lean = new THREE.Group()
    const feet = [1, -1].map(() => new THREE.Mesh(shape.foot, paint))
    const fists = [1, -1].map(() => new THREE.Mesh(shape.fist, paint))
    lean.add(new THREE.Mesh(shape.body, paint), ...feet, ...fists)
    const shadow = new THREE.Mesh(disc, shadowPaint)
    shadow.position.y = 0.03
    shadow.scale.setScalar(1.15)
    const ring = new THREE.Mesh(hoop, own(new THREE.MeshBasicMaterial({ color: seat.color, transparent: true, opacity: mine ? 1 : 0.55, depthWrite: false })))
    ring.position.y = 0.04
    ring.scale.setScalar(mine ? 1.65 : 1.4)
    const has = new THREE.Sprite(cards.tay)
    has.scale.setScalar(1.1)
    has.visible = false
    group.add(lean, shadow, ring, has)
    let tag: THREE.Sprite | null = null
    if (named && !mine) {
      tag = nameTag(seat.name, seat.color)
      own(tag.material)
      if (tag.material.map) own(tag.material.map)
      tag.scale.set(4.4, 1.1, 1)
      tag.position.y = 5
      group.add(tag)
    }
    field.add(group)
    return { seat, mine, group, lean, paint, feet, fists, ring, tag, has, wide: shape.wide, x: f.x, z: f.z, face: f.face, step: 0, flash: 0, pop: 0, made }
  }

  let ring: Ring | null = null
  let key = ''
  let heard = 0
  let clock = 0
  let eye: NonNullable<Frame['eye']> | null = null
  let last = 0
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const spin = new THREE.Euler()
  const v = new THREE.Vector3()
  const s = new THREE.Vector3()

  const burst = (x: number, y: number, z: number, n: number, fast: number, color: string) => {
    for (let i = 0; i < n && bits.length < CHIPS; i++) {
      const a = Math.random() * 7
      const out = fast * (0.4 + Math.random() * 0.6)
      bits.push({ x, y, z, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: fast * (0.5 + Math.random()), size: 0.14 + Math.random() * 0.24, left: 0.5 + Math.random() * 0.5, color: new THREE.Color(i % 2 ? '#FFFFFF' : color) })
    }
  }
  const hear = (r: Ring, now: number) => {
    for (const e of r.events) {
      if (e.id <= heard) continue
      heard = e.id
      const b = bodies[e.who]
      onEvent(e, !!b?.mine)
      const color = b?.seat.color ?? '#FFFFFF'
      if (e.what === 'blow' || e.what === 'strong') {
        const strong = e.what === 'strong'
        burst(e.x, 1.6, e.z, strong ? 22 : 9, strong ? 14 : 8, color)
        if (b) b.flash = strong ? 1 : 0.6
        if (strong) waves.push({ mesh: gusts, x: e.x, z: e.z, at: now, big: 3.4, long: 0.3 })
      } else if (e.what === 'out') {
        waves.push({ mesh: splash, x: e.x, z: e.z, at: now + 0.45, big: 2.4, long: 0.7 }, { mesh: splash, x: e.x, z: e.z, at: now + 0.6, big: 3.4, long: 0.8 })
      } else if (e.what === 'gust') waves.push({ mesh: gusts, x: e.x, z: e.z, at: now, big: 7.5, long: 0.45 })
      else if (e.what === 'pick') burst(e.x, 1, e.z, 8, 6, '#A78BFA')
      else if (e.what === 'dash') burst(e.x, 0.2, e.z, 5, 4, '#E8E2D2')
      else if (e.what === 'back' && b) b.pop = 1
      else if (e.what === 'kick') burst(e.x, 0.6, e.z, 6, 6, '#E8E2D2')
      else if (e.what === 'goal') {
        for (let i = 0; i < 5; i++) burst(e.x + (i - 2) * 1.6, 2, e.z, 14, 13, PERSON_COLORS[e.who] ?? '#FFFFFF')
        waves.push({ mesh: gusts, x: e.x, z: e.z, at: now, big: 6, long: 0.6 })
      }
    }
  }

  const pose = (b: Body, f: Fighter, r: Ring, now: number, dt: number) => {
    const scored = r.duel.pause > 0 && r.events.some((e) => e.what === 'goal' && e.who === f.id % 2)
    const won = (r.stage === 'over' && r.duel.wins(f.id)) || scored
    const moving = r.stage === 'play' && !r.halted
    if (moving) { b.x += f.vx * dt; b.z += f.vz * dt }
    const far = Math.hypot(f.x - b.x, f.z - b.z)
    const k = far > 6 ? 1 : ease(20, dt)
    b.x += (f.x - b.x) * k
    b.z += (f.z - b.z) * k
    b.face += near(f.face - b.face) * ease(22, dt)
    b.flash = Math.max(0, b.flash - dt * 5)
    b.pop = Math.max(0, b.pop - dt * 3)
    const { group, lean, feet, fists } = b
    group.visible = f.doing !== 'gone' && (f.safe < 0.25 || f.doing === 'dash' || calm || Math.floor(now * 12) % 3 > 0 || r.stage !== 'play')
    if (!group.visible) return
    const speed = Math.hypot(f.vx, f.vz)
    b.step += speed * dt * 1.5
    const walk = f.doing === 'free' ? Math.min(1, speed / 6) : 0
    const swing = Math.sin(b.step) * walk
    group.position.set(b.x, 0, b.z)
    lean.position.set(0, Math.abs(Math.cos(b.step)) * 0.22 * walk, 0)
    lean.rotation.set(0, -b.face, 0)
    lean.scale.setScalar(1 + b.pop * 0.5 * Math.sin(b.pop * 9))
    const idle = calm ? 0 : Math.sin(now * 3 + f.id * 2) * 0.05
    feet.forEach((foot, i) => foot.position.set((i ? -swing : swing) * 0.5, 0.2 + Math.max(0, (i ? -1 : 1) * Math.cos(b.step)) * 0.3 * walk, (i ? -1 : 1) * b.wide * 0.32))
    // The right fist strikes, the left one keeps guard.
    let [reach, height, close] = [0.35 - f.charge * 1.5, 1.15 + idle + f.charge * 0.25, 0.2]
    if (f.doing === 'blow') {
      const t = Math.min(1, f.since / 0.09)
      reach = -0.6 + t * (f.has === 'but' ? 4.2 : 2.6)
      close = 0.2 - 0.2 * t
      lean.rotation.z = -0.25 * t
    } else if (f.doing === 'dash') {
      lean.rotation.z = -0.55
      reach = -0.9
    } else if (f.doing === 'stun') {
      lean.rotation.z = Math.min(0.6, speed * 0.03)
      lean.position.y += Math.max(0, Math.sin(Math.min(1, f.since * 4) * Math.PI)) * Math.min(1.5, speed * 0.06)
      reach = 0.9
      height = 1.9
    } else if (f.charge > 0 && !calm) lean.position.x = Math.sin(now * 60) * 0.06 * f.charge
    fists[0].position.set(reach, height, b.wide / 2 + close)
    fists[0].scale.setScalar(1 + f.charge * 0.6 + (f.has === 'tay' ? 0.35 : 0))
    fists[1].position.set(0.45 - swing * 0.3 + (f.doing === 'stun' ? 0.4 : 0), f.doing === 'stun' ? 1.9 : 1.15 - idle, -b.wide / 2 - 0.2)
    b.ring.visible = f.doing !== 'fall'
    if (f.doing === 'fall') {
      const t = f.since
      group.position.y = 3 * t - 14 * t * t
      lean.rotation.z = t * 7
      lean.scale.setScalar(Math.max(0.05, 1 - Math.max(0, t - 0.4) * 2))
      // Under the ink there is nothing to see any more.
      if (group.position.y < -3) group.visible = false
    } else group.position.y = 0
    if (won) {
      lean.position.y = calm ? 0 : Math.abs(Math.sin(now * 6)) * 1.4
      fists.forEach((fist, i) => fist.position.set(0.2, 2.9, (i ? -1 : 1) * (b.wide / 2 + 0.3)))
      if (!calm && Math.random() < dt * 22) burst(b.x + (Math.random() - 0.5) * 8, 7, b.z + (Math.random() - 0.5) * 8, 2, 3, ['#7C3AED', '#F59E0B', '#22C55E', '#38BDF8'][Math.floor(Math.random() * 4)])
    }
    b.paint.color.setScalar(1 + b.flash * 1.6 + (f.charge >= 1 && Math.sin(now * 30) > 0 ? 0.4 : 0))
    b.has.visible = !!f.has
    if (f.has) { b.has.material = cards[f.has]; b.has.position.y = b.tag ? 6.3 : 4.9 }
    const p = powers[f.id]
    if (p) {
      p.visible = f.charge > 0.02
      p.position.set(b.x + Math.cos(b.face) * 1.8, 0.05, b.z + Math.sin(b.face) * 1.8)
      p.scale.setScalar(0.5 + f.charge * 1.3)
    }
  }

  const pace = new Pace()
  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  resize()
  warm(renderer, scene, camera, [chips])

  return {
    show: (r) => { ring = r },
    turn: (x, up) => turned(eye, x, up),
    render: (f) => {
      const now = performance.now() / 1000
      const dt = Math.min(0.1, Math.max(0, now - last))
      last = now
      eye = f.eye
      if (f.eye && pace.add(f.dtMs)) resize()
      scene.visible = !!f.eye && !!ring
      if (!f.eye || !ring) return renderer.render(scene, camera)
      const r = ring
      lookThrough(camera, f.eye, f.lens)
      table.scale.setScalar(0.01 * r.size)
      const { duel, seats } = r
      const next = [r.round, r.me, ...seats.map((o) => `${o.id}${o.animal}${o.hat}${o.name}${o.color}`), duel.fighters.length].join()
      if (next !== key && seats.length === duel.fighters.length) {
        key = next
        clear()
        powers.forEach((p) => { p.visible = false })
        bodies = duel.fighters.map((o, i) => build(seats[i], o.animal, i === r.me, !!r.code, o))
        heard = r.events.reduce((n, e) => Math.max(n, e.id), 0)
        if (duel.time < 1) heard = 0
      }
      // A new fight counts its events from the start; with friends it may arrive after the new round has.
      if (duel.time < clock - 1) heard = 0
      clock = duel.time
      if (tears !== duel.tears) cut(r, now)
      hear(r, now)
      rolling(r, dt)
      blowing(r, now)
      face.color.set(duel.ground === 'dau' ? 0xf3dc9c : 0xffffff)
      bodies.forEach((b, i) => { if (duel.fighters[i]) pose(b, duel.fighters[i], r, now, dt) })

      if (!calm) inkMap.offset.set(Math.sin(now * 0.3) * 0.02, now * 0.006 % 1)
      const soon = duel.nextTear
      const { x, z } = duel.half()
      const after = duel.half(duel.tears + 1)
      warning.visible = r.stage === 'play' && soon < 3 && (after.x < x || after.z < z)
      red.opacity = calm ? 0.4 : 0.25 + 0.25 * Math.sin(now * 12)
      const gone = now - tornAt
      strips.visible = gone < 1.2
      if (strips.visible) {
        stripFace.opacity = Math.max(0, 1 - gone / 1.2)
        strips.children.forEach((o, i) => {
          const way = i % 2 ? -1 : 1
          if (i < 2) { o.position.z += way * dt * 3; o.rotation.x = way * gone * 1.6 } else { o.position.x += way * dt * 3; o.rotation.z = -way * gone * 1.6 }
          o.position.y = 0.4 * gone - 1.6 * gone * gone
        })
      }

      falling.forEach(({ s: sprite, shadow }, i) => {
        const t = duel.things[i]
        sprite.visible = shadow.visible = !!t
        if (!t) return
        const age = duel.time - t.at
        sprite.material = cards[t.what]
        sprite.scale.setScalar(2.2)
        const high = age < 0.6 ? (1 - (age / 0.6) ** 2) * 14 : 0
        sprite.position.set(t.x, 1.5 + high + (calm ? 0 : Math.sin(now * 3 + i) * 0.2), t.z)
        shadow.position.set(t.x, 0.03, t.z)
        shadow.scale.setScalar(Math.max(0.2, 1 - high / 16))
        // About to be blown away.
        if (age > 11) sprite.visible = Math.floor(now * 6) % 2 === 0
      })

      const counts = new Map<THREE.InstancedMesh, number>([[splash, 0], [gusts, 0]])
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i]
        const t = (now - w.at) / w.long
        if (t > 1) { waves.splice(i, 1); continue }
        const n = counts.get(w.mesh) ?? 0
        if (t < 0 || n >= w.mesh.instanceMatrix.count) continue
        const size = w.big * (0.2 + 0.8 * t)
        w.mesh.setMatrixAt(n, m.makeScale(size, 1, size).setPosition(w.x, w.mesh === splash ? 0.2 : 0.3, w.z))
        counts.set(w.mesh, n + 1)
      }
      counts.forEach((n, mesh) => { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true })

      let n = 0
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]
        b.left -= dt
        if (b.left <= 0) { bits.splice(i, 1); continue }
        b.vy -= 30 * dt
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
        if (b.y < 0.05 && Math.abs(b.x) < x && Math.abs(b.z) < z) { b.y = 0.05; b.vx *= 0.8; b.vz *= 0.8; b.vy = 0 }
        chips.setMatrixAt(n, m.compose(v.set(b.x, b.y, b.z), q.setFromEuler(spin.set(b.left * 9, b.left * 7, 0)), s.set(b.size, b.size * 0.25, b.size)))
        chips.setColorAt(n++, b.color)
      }
      chips.count = n
      chips.visible = n > 0
      chips.instanceMatrix.needsUpdate = true
      if (chips.instanceColor) chips.instanceColor.needsUpdate = true
      renderer.render(scene, camera)
    },
    resize,
    dispose: () => {
      clear()
      sheet.geometry.dispose()
      used.forEach((x) => x.dispose())
      renderer.dispose()
    },
  }
}
