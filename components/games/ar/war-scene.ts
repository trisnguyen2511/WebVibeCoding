// Chiến Tranh Trên Bàn — the battle drawn over the camera picture. Ten times a second a new picture of the field arrives
// (`Snap`); in between, soldiers walk on at the same pace, and what must have happened (somebody fell, a bolt landed) is
// worked out from what is different.
import * as THREE from 'three'
import { backdrop } from '@/lib/games/ar/backdrop'
import type { Frame } from '@/lib/games/ar/engine'
import { smooth } from '@/lib/games/ar/graphics'
import { Pace } from '@/lib/games/ar/pace'
import { multiply } from '@/lib/games/ar/pose'
import { aimAt, ARRAY, BOLT, BOSS, canLead, FIGHTERS, homeOf, MAX_ARMY, MAX_MINERS, MINES, POWER_KEEP_OFF, POWERS, SPEC, WALL, WIDE, type Age, type Fighter, type Mark, type Side } from '@/lib/games/ar/war'
import type { MapId } from '@/lib/games/ar/war-maps'
import { colorOf, type Snap, type UnitView } from '@/lib/games/ar/war-room'
import type { View } from './camera'
import { aimed, lookThrough, turned, warm } from './view'
import { Comic } from './facets'
import { castle, PERCH_X } from './war-forts'
import { beam, BOARD, dusk, half, horizon, mist, shade, SHADE, terrain } from './war-land'
import { arrow, bolt, chip, cloth, crossbow, ember, flag, flame, GATE, MINE, mine, plane, pole, puff, rock, shell } from './war-things'
import { DRESS, figures, JOINTS, type Figure, type Joint, type Model } from './war-troops'

export type Noise = 'clash' | 'fall' | 'shoot' | 'boom' | 'stone' | 'blast' | 'horn' | 'plane' | 'age'

/** The sheet under a thick cloth, or lying across the table: the player knows better. */
export interface Adjust { lift: number; turn: 0 | 1 | 2 | 3 }

export interface Picked { kind: Fighter; count: number; /** Not all of one kind. */ mixed: boolean }
/** Somewhere on the field. `power`: a great blow may fall here. */
export interface Spot { x: number; z: number; mine: boolean; power: boolean }

export type Side4 = 'trái' | 'phải' | 'trên' | 'dưới'
export interface WarView extends View {
  /** The newest picture of the field. */
  show(snap: Snap): void
  /** Whose castle is mine, and which of two I am who share one. */
  seat(side: Side, place: Side): void
  /** Where my crossbow would hit, as of the last frame. */
  mark(): Mark | null
  /** Put right by hand: metres up, and quarter turns. */
  adjust(a: Adjust): void
  /** Aim the great blow instead: a wide ring. */
  wide(on: boolean): void
  /**
   * Fingers; all spots on the screen are -1..1, up is +. `grab` takes hold of my soldiers under one: those of his kind
   * around him, with `near` everybody around, with `kind` all of his kind, with `one` only him. They stay picked until sent or let go of.
   */
  grab(x: number, y: number, who: 'one' | 'some' | 'near' | 'kind'): Picked | null
  /** Everybody of mine inside a line drawn with the finger. */
  lasso(path: readonly (readonly [number, number])[]): Picked | null
  /** The finger has them and moves. True over a mine. */
  drag(x: number, y: number): boolean
  /** Who goes where, if sent to this spot now. Null outside the field. */
  send(x: number, y: number): { ids: number[]; x: number; z: number } | null
  letGo(): void
  /** How many are still picked. */
  picked(): number
  /** The one of them under the finger, if he can be led by hand. */
  chief(): { id: number; kind: Fighter; age: Age } | null
  /** Where to turn to see the one led by hand; null: he is in the picture, or there is none. */
  strayed(): Side4 | null
  /** Which way on the field is this way on the screen? x to the right, y up, -1..1. */
  steer(x: number, y: number): { dx: number; dz: number }
  /** An enemy under the finger. */
  foe(x: number, y: number): Mark | null
  /** Shows a ring of this size (steps) under the finger, for somebody or something about to be put there. Null: no more. */
  place(at: readonly [number, number] | null, wide?: number): Spot | null
}

const SIDES = [0, 1] as const
const KINDS: readonly Figure[] = [...FIGHTERS, 'mo']
const AGE = [0, 1, 2] as const
/** Both armies, and whoever a battle of the campaign sends on top. */
const MANY = MAX_ARMY * 3
const SPLINTERS = 200
const PUFFS = 90
const FIRES = 40
const GLOWS = 90
/** How long a castle takes to rise into its next age. */
const RISE_MS = 1100
/** Least that is left to see of one's own castle when it stands before the field. */
const FADE = 0.96
const SHOTS = 48
const PARTY_MS = 5000
const DYING = 1.3

interface Mover extends UnitView { /** Shown at; on the way from `fx, fz` since `at`. */ px: number; pz: number; fx: number; fz: number; at: number; turn: number; want: number; /** Its last shot went off at. */ shot: number }
interface Fallen { side: Side; kind: Figure; age: Age; boss: boolean; x: number; z: number; turn: number; at: number }
interface Troop { model: Model; meshes: Record<Joint, THREE.InstancedMesh> }
/** Smoke, dust or fire: swells, goes through its colours and is gone. */
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; lasts: number; tones: readonly THREE.Color[] }
interface Splinter { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; color: THREE.Color }

export function createWarScene(canvas: HTMLCanvasElement, home: Side, onNoise: (n: Noise) => void): WarView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: smooth(), powerPreference: 'high-performance' })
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
  const comic = keep(new Comic())
  const painted = comic.paint

  const shadow = keep(new THREE.CanvasTexture(shade()))
  const under = new THREE.Mesh(keep(new THREE.PlaneGeometry(BOARD.long + SHADE * 2, BOARD.wide + SHADE * 2)), keep(new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false })))
  under.rotation.x = -Math.PI / 2
  table.add(under)
  /** The lie of the land, each half in every age: made anew only when the next battle is fought somewhere else. */
  let land: { map: MapId; mines: boolean; halves: { mesh: THREE.Mesh; fires: readonly (readonly [number, number, number])[] }[][]; things: THREE.Mesh } | null = null
  const lay = (map: MapId, mines: boolean) => {
    if (land?.map === map && land.mines === mines) return
    clearLand()
    const grounds = AGE.map((age) => half(map, age))
    const halves = SIDES.map((side) => grounds.map(({ shape, fires }, age) => {
      const mesh = new THREE.Mesh(shape, painted)
      mesh.rotation.y = side ? Math.PI : 0
      mesh.visible = age === (forts[side]?.age ?? 0)
      field.add(mesh)
      return { mesh, fires: side ? fires.map(([x, y, z]) => [-x, y, -z] as const) : fires }
    }))
    const things = new THREE.Mesh(terrain(map, mines), painted)
    field.add(things)
    land = { map, mines, halves, things }
  }
  const clearLand = () => {
    for (const { mesh } of land?.halves.flat() ?? []) { mesh.geometry.dispose(); mesh.removeFromParent() }
    land?.things.geometry.dispose()
    land?.things.removeFromParent()
    land = null
  }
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

  const models = SIDES.map((side) => figures(DRESS[side]))
  // By side, age and kind. A kind missing from an age (miners never change) borrows the one before.
  const troops = models.map((ages) => ages.map((byKind) => Object.fromEntries(KINDS.flatMap((kind) => {
    const model = byKind[kind]
    return model ? [[kind, { model, meshes: Object.fromEntries(JOINTS.map((j) => [j, instanced(keep(model.parts[j]), painted, MANY)])) as Record<Joint, THREE.InstancedMesh> }]] : []
  })) as Partial<Record<Figure, Troop>>))
  const troop = (side: Side, age: Age, kind: Figure) => troops[side][age][kind] ?? troops[side][0][kind]
  const everyTroop = troops.flatMap((ages) => ages.flatMap((byKind) => Object.values(byKind).flatMap((t) => JOINTS.map((j) => t.meshes[j]))))

  const plate = keep(new THREE.PlaneGeometry(1, 1))
  const bars = instanced(plate, keep(new THREE.MeshBasicMaterial({ color: 0x08080e, depthTest: false, transparent: true })), MANY)
  const fills = instanced(plate, keep(new THREE.MeshBasicMaterial({ depthTest: false, transparent: true })), MANY)
  bars.renderOrder = 8
  fills.renderOrder = 9

  const arrows = instanced(keep(arrow()), painted, SHOTS)
  const bolts = instanced(keep(bolt()), painted, SHOTS)
  const rocks = instanced(keep(rock()), painted, SHOTS)
  const embers = instanced(keep(ember()), painted, SHOTS)
  const shells = instanced(keep(shell()), painted, SHOTS)
  const planes = SIDES.map((side) => instanced(keep(plane(DRESS[side])), painted, 2))
  // Where something is about to come down.
  const warnings = instanced(disc, keep(new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, opacity: 0.4, depthWrite: false })), SHOTS)
  warnings.renderOrder = 2
  const chips = instanced(keep(chip()), painted, SPLINTERS)
  const puffs = instanced(keep(puff()), painted, PUFFS)
  const fires = instanced(keep(flame()), painted, FIRES)
  const glows = instanced(plate, keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(halo())), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })), GLOWS)
  glows.renderOrder = 4

  const forts = SIDES.map((side) => {
    const dress = DRESS[side]
    const group = new THREE.Group()
    group.position.set(homeOf(side) + (side ? 1 : -1), 0, 0)
    group.rotation.y = side ? Math.PI : 0
    field.add(group)
    const see = keep(comic.sieve())
    const walls = AGE.map((age) => {
      const made = castle(dress, age)
      const mesh = new THREE.Mesh(keep(made.shape), see)
      mesh.visible = age === 0
      group.add(mesh)
      return { ...made, mesh }
    })
    const bows = AGE.map((age) => keep(crossbow(dress, age)))
    const bow = new THREE.Mesh(bows[0], painted)
    const banner = new THREE.Mesh(keep(flag(dress)), see)
    const all = walls[0].chunks.length
    bow.position.set(PERCH_X, walls[0].roof(all), 0)
    banner.position.set(...walls[0].mast(all))
    const pit = new THREE.Mesh(keep(mine()), painted)
    pit.position.set(side ? -MINE[0] : MINE[0], 0, MINE[1])
    group.add(bow, banner)
    field.add(pit)
    return { group, see, walls, bows, bow, banner, pieces: all, age: 0 as Age, /** When it reached this age; 0: it was so from the start. */ rose: 0 }
  })
  lay('dong', true)

  // A new age: a pillar of light out of the castle and a ring that runs out over the field.
  const light = new THREE.CylinderGeometry(5.2, 4.4, 1, 20, 1, true).translate(0, 0.5, 0)
  light.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: light.attributes.position.count }, (_, i) => (light.attributes.position.getY(i) > 0.5 ? [1, 0.8, 0.4, 0] : [1, 0.8, 0.4, 0.42])).flat(), 4))
  const pillar = new THREE.Mesh(keep(light), keep(new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })))
  const wave = new THREE.Mesh(keep(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffd65a, transparent: true, depthWrite: false })))
  wave.position.y = 0.07
  wave.renderOrder = 3
  pillar.renderOrder = 5
  pillar.visible = wave.visible = false
  field.add(pillar, wave)

  // Behind it all, when there is no room to be seen.
  const far = new THREE.Group()
  far.visible = false
  scene.add(far)
  const pale = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.BackSide }))
  const views = AGE.map((age) => {
    const view = new THREE.Group()
    const sky = new THREE.Mesh(keep(dusk(age)), pale)
    sky.renderOrder = -10
    sky.frustumCulled = false
    const low = new THREE.Mesh(keep(mist(age)), pale)
    low.renderOrder = -9
    const hills = new THREE.Mesh(keep(horizon(age)), painted)
    hills.scale.y = 0.8
    view.add(sky, hills, low)
    view.visible = age === 0
    far.add(view)
    return view
  })
  const ray = keep(beam())
  const rays = [-0.5, -0.12, 0.3, 0.75].map((a) => {
    const mesh = new THREE.Mesh(ray, keep(new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })))
    mesh.position.set(Math.cos(a) * 38, 1, Math.sin(a) * 38)
    views[2].add(mesh)
    return mesh
  })

  const [ore, mast, sheet] = [keep(mine()), keep(pole()), [...SIDES.map((side) => keep(cloth(colorOf(side)))), keep(cloth('#F3F1EA'))]]
  const outposts = new THREE.Group()
  field.add(outposts)
  const sheets = MINES.map((at) => {
    // At the edge of the field, out of everybody's way.
    const edge = Math.sign(at.z) * (WIDE + 0.75)
    const heap = new THREE.Mesh(ore, painted)
    heap.position.set(at.x, 0, edge)
    heap.rotation.y = at.z < 0 ? Math.PI : 0
    const post = new THREE.Mesh(mast, painted)
    post.position.set(at.x - 1.15, 0, edge)
    const flown = new THREE.Mesh(sheet[2], painted)
    flown.position.copy(post.position)
    flown.rotation.y = Math.PI / 2
    outposts.add(heap, post, flown)
    return flown
  })

  // Soldiers being dragged: a ring under each, steps to where the finger points, and a ring there.
  const white = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false }))
  const hoop = keep(new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2))
  const picked = instanced(hoop, white, MANY)
  const trail = instanced(disc, white, 24)
  picked.renderOrder = trail.renderOrder = 6
  const target = new THREE.Mesh(hoop, keep(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false })))
  target.renderOrder = 7
  field.add(target)

  // Whom a player leads by hand: a ring, and an arrow over his head.
  const leaders = SIDES.map((side) => {
    const color = keep(new THREE.MeshBasicMaterial({ color: colorOf(side), transparent: true, opacity: 0.95, depthTest: false }))
    const under = new THREE.Mesh(hoop, color)
    const over = new THREE.Mesh(keep(new THREE.ConeGeometry(0.2, 0.34, 4).rotateX(Math.PI)), color)
    under.renderOrder = over.renderOrder = 6
    const both = new THREE.Group().add(under, over)
    both.visible = false
    field.add(both)
    return { both, under, over, color }
  })

  // Setting up an army: how far forward one may go.
  const front = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.1, WIDE * 2 + 1).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false })))
  front.renderOrder = 5
  front.visible = false
  field.add(front)

  let mySide = home
  let mySeat = home
  const seat = (side: Side, place: Side) => {
    mySide = side
    mySeat = place
    front.material.color.set(colorOf(side))
    front.position.set(homeOf(side) < 0 ? -ARRAY.apart : ARRAY.apart, 0.03, 0)
  }
  seat(home, home)
  /** The soldier I lead by hand; 0 for none, or when the friend in my castle has one. */
  const myLead = (s: Snap) => (s.rider === undefined || s.rider === mySeat ? s.camps[mySide].lead : 0)

  // Where the crossbow will hit.
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.78, 1, 28).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, opacity: 0.9 })))
  ring.renderOrder = 7
  field.add(ring)

  const movers = new Map<number, Mover>()
  let fallen: Fallen[] = []
  let flying: Splinter[] = []
  let clouds: Puff[] = []
  /** The newest blast lights up what is around it. */
  const flash = { x: 0, y: 0, z: 0, at: -1e9, far: 0 }
  let snap: Snap | null = null
  let snapAt = 0
  let gap = 100
  let mark: Mark | null = null
  let big = false
  /** `finger` null: picked, and waiting to be told where to. */
  /** The one under the finger when they were picked. */
  let first = 0
  let held: { ids: Set<number>; finger: readonly [number, number] | null } | null = null
  let placing: { finger: readonly [number, number]; wide: number } | null = null
  let sentTo: { x: number; z: number; at: number } | null = null
  let last: Frame | null = null
  let eye: [number, number, number] = [0, 0, 0]
  const pace = new Pace()
  let set: Adjust = { lift: 0, turn: 0 }
  /** Fireworks after a victory. */
  let party: { until: number; next: number } | null = null
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const burst = (x: number, y: number, z: number, color: string, n: number, force: number, size = 0.1) => {
    for (let i = 0; i < n && flying.length < SPLINTERS; i++) {
      const a = Math.random() * Math.PI * 2
      const v = force * (0.4 + Math.random() * 0.6)
      flying.push({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: force * (0.7 + Math.random()), size: size * (0.6 + Math.random() * 0.8), left: 0.5 + Math.random() * 0.5, color: new THREE.Color(color) })
    }
  }

  const cloud = (x: number, y: number, z: number, n: number, { size, lasts, spread, up, tones }: { size: number; lasts: number; spread: number; up: number; tones: readonly THREE.Color[] }) => {
    for (let i = 0; i < n && clouds.length < PUFFS; i++) {
      const a = Math.random() * Math.PI * 2
      const v = spread * Math.random()
      const time = lasts * (0.7 + Math.random() * 0.6)
      clouds.push({ x: x + Math.cos(a) * v * 0.15, y, z: z + Math.sin(a) * v * 0.15, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.5 + Math.random() * 0.8), size: size * (0.7 + Math.random() * 0.6), left: time, lasts: time, tones })
    }
  }
  const dust = (x: number, y: number, z: number, n = 4, size = 0.34) => cloud(x, y, z, n, { size, lasts: 0.7, spread: 1.4, up: 0.9, tones: DUST })
  const blast = (x: number, z: number, size: number) => {
    cloud(x, 0.3, z, calm ? 3 : 6, { size: size * 0.55, lasts: 0.55, spread: 1.7 * size, up: 1.7, tones: FIRE })
    cloud(x, 0.6, z, calm ? 1 : 3, { size: size * 0.5, lasts: 1.3, spread: 0.7, up: 1.5, tones: SMOKE })
    Object.assign(flash, { x, y: 0.9, z, at: performance.now(), far: 5 * size + 1.5 })
  }

  const standing = (side: Side, hp: number, age: Age, quiet: boolean) => {
    const fort = forts[side]
    const { chunks, mesh, roof, mast } = fort.walls[age]
    const n = Math.round(chunks.length * (hp <= 0 ? 0.12 : 0.35 + 0.65 * hp))
    const before = fort.pieces
    const evolved = age !== fort.age
    if (n === before && !evolved) return
    fort.walls[fort.age].mesh.visible = false
    fort.age = age
    fort.pieces = n
    mesh.visible = true
    mesh.geometry.setDrawRange(0, n ? chunks[n - 1].until : 0)
    fort.bow.geometry = fort.bows[age]
    // What stood on the gate comes down with it.
    fort.bow.position.y = roof(n)
    fort.banner.position.set(...mast(n))
    land?.halves[side].forEach(({ mesh: ground }, i) => { ground.visible = i === age })
    const { x } = fort.group.position
    const flip = side ? -1 : 1
    if (evolved) {
      fort.rose = 0
      // Not at the start of a new battle, when everybody goes back to the first age.
      if (age === 0 || quiet) return
      fort.rose = performance.now()
      for (let z = -4; z <= 4; z++) { dust(x + flip * 1.4, 0.3, z, calm ? 1 : 3, 0.6); burst(x, 2.5, z, z % 2 ? '#F2C230' : colorOf(side), 7, 5, 0.2) }
      Object.assign(flash, { x: x + flip * 2, y: 3, z: 0, at: fort.rose, far: 8 })
      onNoise('age')
      return
    }
    if (n > before) return
    chunks.slice(n, Math.min(before, n + 5)).forEach((b) => {
      const [bx, bz] = [x + b.x * flip, b.z * flip]
      burst(bx, b.y, bz, b.color, 9, 2.2, 0.34)
      dust(bx, b.y, bz, 3, 0.55)
      dust(bx + flip * 0.8, 0.3, bz, 2, 0.5)
    })
    if (hp <= 0) {
      for (const z of [-3, 0, 3]) blast(x, z, 2)
      burst(x, 2, 0, '#F2C230', 30, 5.5, 0.24)
    }
    onNoise('stone')
  }

  const show = (next: Snap) => {
    const now = performance.now()
    lay(next.map, next.mode !== 'quan')
    const era = next.camps[mySide].age
    views.forEach((view, age) => { view.visible = age === era })
    outposts.visible = next.mode !== 'quan'
    front.visible = next.stage === 'place'
    const fresh = !snap || next.time < snap.time
    // How often pictures come decides how fast to walk from one to the next.
    if (!fresh && now - snapAt < 400) gap += (now - snapAt - gap) * 0.15
    if (fresh) {
      held = null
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
      if (u.hp > before + 0.02) burst(u.x, 1, u.z, '#86EFAC', 3, 0.8, 0.09)
      movers.set(u.id, { ...u, px: old?.px ?? u.x, pz: old?.pz ?? u.z, fx: old?.px ?? u.x, fz: old?.pz ?? u.z, at: now, turn: old?.turn ?? (u.side ? Math.PI : 0), want: face, shot: old?.shot ?? 0 })
      if (u.hp < before - 0.005) {
        burst(u.x, u.kind === 'lon' ? 1.2 : 0.7, u.z, u.kind === 'xe' ? '#F2C230' : '#F4F6F8', 2, 1.2, 0.07)
        onNoise('clash')
      }
    }
    movers.forEach((u, id) => {
      if (here.has(id)) return
      movers.delete(id)
      // Taken back while setting up, or gone with the battle before.
      if (next.stage === 'wait' || next.stage === 'place') return
      fallen.push({ side: u.side, kind: u.kind, age: u.age, boss: u.boss, x: u.px, z: u.pz, turn: u.turn, at: now })
      const heavy = u.kind === 'lon' || u.kind === 'xe' || u.kind === 'ngua'
      burst(u.px, 0.5, u.pz, colorOf(u.side), heavy ? 14 : 6, heavy ? 2.4 : 1.7)
      dust(u.px, 0.2, u.pz, heavy ? 4 : 2, heavy ? 0.5 : 0.26)
      if (u.age === 2 && (u.kind === 'xe' || u.kind === 'lon' || u.kind === 'ngua')) blast(u.px, u.pz, u.kind === 'ngua' ? 0.8 : 1.3)
      if (u.boss) {
        burst(u.px, 1.5, u.pz, '#F2C230', 46, 4.6, 0.22)
        onNoise('blast')
      }
      onNoise('fall')
    })
    if (!fresh && snap) {
      const were = new Set(snap.shots.map((s) => s.id))
      for (const s of next.shots) {
        if (were.has(s.id)) continue
        if (s.what === 'bolt') {
          forts[s.side].bow.rotation.y = Math.atan2(-(s.z1 - s.z0), s.x1 - s.x0) - (s.side ? Math.PI : 0)
          onNoise('shoot')
        } else if (s.what === 'stone') {
          movers.forEach((u) => { if (u.kind === 'xe' && u.side === s.side && Math.hypot(u.x - s.x0, u.z - s.z0) < 0.35) u.shot = now })
          if (s.age === 2) cloud(s.x0 + (s.side ? -1.8 : 1.8), 0.9, s.z0, 3, { size: 0.3, lasts: 0.35, spread: 0.9, up: 0.5, tones: FIRE })
          onNoise(s.age === 2 ? 'boom' : 'shoot')
        } else if (s.what === 'rain') onNoise('horn')
        else if (s.what === 'plane') onNoise('plane')
      }
      const still = new Set(next.shots.map((s) => s.id))
      for (const s of snap.shots) {
        if (still.has(s.id) || s.what === 'arrow' || s.what === 'plane') continue
        const fire = s.age === 2 && s.what !== 'bolt'
        const lava = s.what === 'rain' && s.age === 0
        const arrowRain = s.what === 'rain' && s.age === 1
        burst(s.x1, 0.15, s.z1, '#8A6A42', arrowRain ? 4 : 11, fire ? 3.4 : 2.4, 0.14)
        if (fire || lava) blast(s.x1, s.z1, s.what === 'rain' ? 1.25 : 0.9)
        else if (!arrowRain) dust(s.x1, 0.15, s.z1)
        onNoise(fire || lava ? 'blast' : arrowRain ? 'clash' : 'boom')
      }
    }
    for (const side of SIDES) {
      const u = movers.get(next.camps[side].lead)
      if (fresh || !u || !snap || next.camps[side].slash < snap.camps[side].slash + 1) continue
      u.shot = now
      burst(u.px, 0.5, u.pz, '#F2C230', 26, 3.6, 0.15)
      dust(u.px, 0.2, u.pz, 6, 0.4)
      onNoise('blast')
    }
    for (const side of SIDES) standing(side, next.camps[side].hp, next.camps[side].age, fresh)
    if (snap?.stage === 'play' && next.stage === 'over' && next.winner !== 'draw' && !calm) party = { until: now + PARTY_MS, next: now }
    if (next.stage !== 'over') party = null
    snap = next
    snapAt = now
  }

  /** One figure: body, legs and arm, each turned on its own joint. `fall` 0..1 tips it over, below 0 is a jump. */
  const pose = (side: Side, age: Age, kind: Figure, x: number, z: number, turn: number, step: number, swing: number, fall: number, kick = 0, big = 1) => {
    const known = troop(side, age, kind)
    if (!known) return
    const { model, meshes } = known
    const s = model.size * big
    root.compose(v.set(x, (typeof model.gait === 'number' && model.gait > 0 ? Math.abs(Math.sin(step)) * 0.05 * s : 0) + (fall < 0 ? -fall : -Math.max(0, fall - 1) * 0.4) * s, z), q.setFromEuler(e.set(0, turn, Math.max(0, Math.min(1, fall)) * 1.5, 'YXZ')), scale.setScalar(s))
    const i = meshes.body.count
    if (i >= MANY) return
    const at = (joint: Joint, px: number, py: number, pz: number, rz: number) => {
      const mesh = meshes[joint]
      mesh.setMatrixAt(i, m.makeRotationZ(rz).setPosition(px, py, pz).premultiply(root))
      mesh.count = i + 1
    }
    const roll = model.gait === 'roll'
    const stride = typeof model.gait === 'number' ? Math.sin(step) * model.gait : -step
    at('body', 0, 0, 0, model.manner === 'swing' || model.manner === 'throw' ? (swing - model.rest) * -0.07 : 0)
    at('left', 0, model.hip, model.stance, stride)
    at('right', 0, model.hip, -model.stance, roll ? stride : -stride)
    const [ax, ay, az] = model.shoulder
    at('arm', ax - kick, ay, az, swing)
    if (fall < 1 && shadows.count < shadows.instanceMatrix.count) shadows.setMatrixAt(shadows.count++, m.makeScale((kind === 'xe' || kind === 'ngua' ? 1.05 : kind === 'lon' ? (age ? 0.75 : 1.15) : 0.36) * s, 1, (kind === 'xe' || kind === 'lon' ? 0.75 : 0.36) * s).setPosition(x, 0.015, z))
  }

  /** Soft light around something that burns. */
  const shine = (x: number, y: number, z: number, size: number, color: string, much = 1) => {
    if (glows.count >= GLOWS) return
    glows.setMatrixAt(glows.count, m.compose(v.set(x, y, z), camera.quaternion, scale.setScalar(size)))
    glows.setColorAt(glows.count++, tint.set(color).multiplyScalar(much))
  }
  const burn = (x: number, y: number, z: number, size: number, now: number, seed: number) => {
    const beat = calm ? 1 : 1 + Math.sin(now / 70 + seed * 2.3) * 0.14 + Math.sin(now / 43 + seed) * 0.08
    if (fires.count < FIRES) fires.setMatrixAt(fires.count++, m.compose(v.set(x, y, z), q.setFromEuler(e.set(0, calm ? seed : now / 600 + seed, 0)), scale.set(size * (2 - beat), size * beat, size * (2 - beat))))
    shine(x, y + size * 0.4, z, size * 4.4 * beat, '#FF8A3A', night ? 0.75 : 0.2)
  }
  let night = false

  const crowd = [shadows, bars, fills, arrows, bolts, rocks, embers, shells, warnings, picked, trail, ...planes, chips, puffs, fires, glows]
  const draw = (dt: number, now: number) => {
    if (!snap) return
    const running = snap.stage === 'play' && !snap.held && !snap.offer
    const clock = snap.time + (running ? Math.min(0.25, (now - snapAt) / 1000) * (snap.rate ?? 1) : 0)
    for (const mesh of everyTroop) mesh.count = 0
    shadows.count = bars.count = fills.count = arrows.count = bolts.count = rocks.count = embers.count = shells.count = warnings.count = fires.count = glows.count = puffs.count = planes[0].count = planes[1].count = 0
    const facingMe = camera.quaternion.setFromRotationMatrix(camera.matrix)

    movers.forEach((u) => {
      const k = Math.min(1, (now - u.at) / (gap * 1.1))
      u.px = u.fx + (u.x - u.fx) * k
      u.pz = u.fz + (u.z - u.fz) * k
      const off = Math.atan2(Math.sin(u.want - u.turn), Math.cos(u.want - u.turn))
      u.turn += off * Math.min(1, dt * 10)
      const spec = SPEC[u.age][u.kind]
      const model = troop(u.side, u.age, u.kind)?.model
      if (!model) return
      const beat = ((clock / spec.every + u.id * 0.37) % 1)
      // Raise slowly, strike quickly.
      const since = (now - u.shot) / 1000
      const cheer = !calm && snap?.stage === 'over' && snap.winner === u.side
      const swing = cheer && model.manner !== 'gun' ? 2.6 + Math.sin(now / 90 + u.id) * 0.3
        : model.manner === 'gun' ? 0
        : model.manner === 'lob' ? (since < 0.18 ? -1.25 - (since / 0.18) * 2.1 : -3.35 + Math.min(1, (since - 0.18) / 1.6) * 2.1)
        : u.doing !== 'hit' || !running ? model.rest : model.manner === 'throw' ? (beat < 0.65 ? 2.1 + (beat / 0.65) * 0.7 : 2.8 - ((beat - 0.65) / 0.35) * 2.2) : model.manner === 'aim' ? 1.5 : model.manner === 'thrust' ? 1.55 : beat < 0.65 ? 0.3 + (beat / 0.65) * 1.9 : 2.2 - ((beat - 0.65) / 0.35) * 2.6
      pose(u.side, u.age, u.kind, u.px, u.pz, u.turn, u.doing === 'walk' && running ? clock * spec.speed * (model.gait === 'roll' ? 3.4 : 6.5) + u.id : 0, swing, cheer ? -Math.abs(Math.sin(now / 190 + u.id * 1.7)) * 0.4 : 0, model.manner === 'gun' ? 0.22 * Math.max(0, 1 - since * 3) : model.manner === 'thrust' && u.doing === 'hit' && running ? (u.age === 2 ? 0.2 : -0.35) * Math.max(0, 1 - Math.abs(beat - 0.2) * 6) : 0, u.boss ? BOSS.size : 1)
      // Fire at the muzzle.
      if (u.age === 2 && u.doing === 'hit' && running && model.manner === 'thrust' && beat > 0.16 && beat < 0.3) {
        const [out, up, aside] = u.kind === 'lon' ? [1.5, 1.6, 0.7] : [1.15, 0.78, 0.2]
        const s = u.boss ? BOSS.size : 1
        const [c, n] = [Math.cos(u.turn), Math.sin(u.turn)]
        shine(u.px + (out * c + aside * n) * s, up * s, u.pz + (-out * n + aside * c) * s, (u.kind === 'lon' ? 1.5 : 0.85) * s, '#FFC04A', 1.2)
      }
      if (u.hp < 0.995 && bars.count < MANY) {
        const tall = model.tall * (u.boss ? BOSS.size : 1)
        const { size } = model
        const wide = u.boss ? 2.4 : u.kind === 'lon' ? 1.4 : u.kind === 'xe' || u.kind === 'ngua' ? 0.9 : 0.6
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
      pose(f.side, f.age, f.kind, f.x, f.z, f.turn, 0, 0.4, t < 0.35 ? t / 0.35 : 1 + Math.max(0, t - 0.8) * 2, 0, f.boss ? BOSS.size : 1)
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
        pose(side, 0, 'mo', x, z, digging ? -Math.PI / 2 : u < 0.7 ? back : back + Math.PI, digging || !running ? 0 : clock * 9 + i, digging && running ? 0.9 + Math.sin(clock * 7 + i) * 0.9 : 0.1, 0)
      }
    }

    for (const s of snap.shots) {
      const early = clock < s.from
      const t = Math.min(1, Math.max(0, (clock - s.from) / (s.to - s.from)))
      if (s.what === 'plane') {
        const mesh = planes[s.side]
        if (mesh.count < 2) mesh.setMatrixAt(mesh.count++, m.makeRotationY(s.x1 < s.x0 ? Math.PI : 0).setPosition(s.x0 + (s.x1 - s.x0) * t, 5.2, s.z0))
        continue
      }
      if (s.what === 'rain' && warnings.count < SHOTS) warnings.setMatrixAt(warnings.count++, m.makeScale(0.4, 1, 0.4).setPosition(s.x1, 0.03, s.z1))
      const mesh = s.what === 'bolt' ? bolts : s.what === 'arrow' || (s.what === 'rain' && s.age === 1) ? arrows : s.age === 2 ? shells : s.what === 'rain' ? embers : rocks
      if (early || mesh.count >= SHOTS) continue
      if (s.what === 'rain') {
        const high = s.age === 2 ? 5 : 8
        q.setFromUnitVectors(side1.set(1, 0, 0), v.set(s.x1 - s.x0, -high * 2 * Math.max(0.2, t), s.z1 - s.z0).normalize())
        const [x, y, z] = [s.x0 + (s.x1 - s.x0) * t, high * (1 - t * t) + 0.15, s.z0 + (s.z1 - s.z0) * t]
        mesh.setMatrixAt(mesh.count++, m.compose(v.set(x, y, z), q, scale.setScalar(s.age === 1 ? 1.7 : 1.5)))
        if (s.age === 2) continue
        // Stones out of a volcano, arrows dipped in burning pitch.
        shine(x, y, z, s.age ? 1 : 2.6, '#FF8A3A', 0.9)
        if (s.age === 0 && !calm && Math.random() < dt * 16) cloud(x, y + 0.4, z, 1, { size: 0.34, lasts: 0.5, spread: 0.3, up: 0.6, tones: FIRE })
        continue
      }
      const far = Math.hypot(s.x1 - s.x0, s.z1 - s.z0)
      const [y0, y1, hill] = s.what === 'bolt' ? [forts[s.side].bow.position.y + 0.6, 0.2, far * 0.05] : s.what === 'stone' ? (s.age === 2 ? [0.9, 0.2, far * 0.02] : [2.4, 0.2, far * 0.3]) : s.age === 2 ? [0.78, 0.7, 0] : [0.85, 0.6, far * 0.16]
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
    clouds = clouds.filter((c) => (c.left -= dt) > 0)
    for (const c of clouds) {
      const t = 1 - c.left / c.lasts
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.z += c.vz * dt
      c.vx *= 1 - 2.4 * dt
      c.vz *= 1 - 2.4 * dt
      const size = c.size * (t < 0.25 ? 0.35 + (t / 0.25) * 0.65 : 1) * (t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1)
      puffs.setMatrixAt(puffs.count, m.makeRotationY(c.lasts * 20 + t).scale(scale.setScalar(Math.max(0.01, size))).setPosition(c.x, c.y, c.z))
      const k = Math.min(c.tones.length - 1.001, t * (c.tones.length - 1))
      puffs.setColorAt(puffs.count++, tint.copy(c.tones[Math.floor(k)]).lerp(c.tones[Math.floor(k) + 1], k % 1))
    }

    if (party && snap.winner !== null && snap.winner !== 'draw') {
      if (now > party.until) party = null
      else if (now > party.next) {
        party.next = now + 280
        const gold = Math.random() < 0.4
        burst((Math.random() * 2 - 1) * WALL * 0.8, 3.5 + Math.random() * 2.5, (Math.random() * 2 - 1) * WIDE, gold ? '#F2C230' : colorOf(snap.winner), 16, 3.2, 0.17)
      }
    }

    pillar.visible = wave.visible = false
    forts.forEach((f, side) => {
      const hp = snap && snap.mode !== 'quan' ? snap.camps[side].hp : 1
      f.banner.visible = hp > 0.05
      f.banner.rotation.y = Math.sin(now / 420 + side) * 0.25
      f.bow.visible = hp > 0 && snap?.mode !== 'quan'
      const { x } = f.group.position
      const flip = side ? -1 : 1
      // Up out of the ground with a bounce.
      const t = f.rose ? (now - f.rose) / RISE_MS : 2
      const grown = t >= 1 || calm ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2
      f.group.scale.set(1, Math.max(0.05, grown), 1)
      if (t < 1.5) {
        const k = t / 1.5
        pillar.visible = true
        pillar.position.set(x, 0, 0)
        pillar.scale.set(1 - k * 0.3, 20 * Math.min(1, k * 3), 1 - k * 0.3)
        pillar.material.opacity = (1 - k) ** 1.3
        wave.visible = !calm
        wave.position.x = x
        wave.scale.setScalar(2 + k * 24)
        wave.material.opacity = (1 - k) * 0.8
      }
      f.walls[f.age].flames.forEach(({ x: fx, y, z, size, needs }, i) => { if (f.pieces >= needs && f.see.uniforms.fade.value < 0.5) burn(x + fx * flip, y * grown, z * flip, size, now, side * 7 + i * 3) })
      land?.halves[side][f.age].fires.forEach(([fx, y, fz], i) => burn(fx, y, fz, 0.5, now, side * 5 + i))
      // Beaten down, it burns in more and more places.
      if (hp < 0.6) for (let i = 0; i < (hp < 0.3 ? 4 : 2); i++) {
        const b = f.walls[f.age].chunks[(i * 5 + 3) % Math.max(1, f.pieces)]
        burn(x + b.x * flip, b.y * 0.8, b.z * flip, 1.1, now, side * 3 + i * 4)
        if (!calm && Math.random() < dt * 1.6) cloud(x + b.x * flip, b.y + 1, b.z * flip, 1, { size: 0.7, lasts: 2, spread: 0.3, up: 1.6, tones: SMOKE })
      }
      comic.lamp(side, x + flip * 2.6, 1.9, 0, 8 + (calm ? 0 : Math.sin(now / 90 + side) * 0.35))
    })
    const gone = (now - flash.at) / 600
    if (gone < 1) { shine(flash.x, flash.y, flash.z, flash.far * 1.1 * (1 - gone * 0.5), '#FFB04A', (1 - gone) ** 2); comic.lamp(2, flash.x, flash.y + 0.6, flash.z, flash.far * (1 - gone) + 0.01) }
    else comic.lamp(2, 0, 0, 0, 0)
    // White while nobody has it, then it goes up in the colour of whoever takes it.
    snap.mines.forEach(({ flag: f, owner }, i) => {
      const whose = owner ?? (f > 0.05 ? 0 : f < -0.05 ? 1 : null)
      sheets[i].geometry = sheet[whose ?? 2]
      sheets[i].position.y = 0.55 + 1.6 * Math.min(1, Math.abs(f))
      sheets[i].rotation.y = Math.PI / 2 + Math.sin(now / 380 + i) * 0.22
    })
    hand(now)

    for (const mesh of [...crowd, ...everyTroop]) {
      mesh.visible = mesh.count > 0
      if (!mesh.count) continue
      // Only what is in use goes to the graphics chip: most of these have room for far more.
      fresh(mesh.instanceMatrix, mesh.count)
      if (mesh.instanceColor) fresh(mesh.instanceColor, mesh.count)
    }
  }

  /** Where a spot on the screen meets the ground, in steps. Null beside the field. */
  const groundAt = (finger: readonly [number, number]): Spot | null => {
    if (!last?.eye) return null
    const d = aimed(last.eye, last.lens, finger)
    if (d[1] > -0.02) return null
    const t = -eye[1] / d[1]
    const [x, z] = [eye[0] + d[0] * t, eye[2] + d[2] * t]
    // A finger on a castle looks past it: that means the castle.
    if (Math.abs(x) > WALL + 4 || Math.abs(z) > WIDE + 1.6) return null
    const at = snap?.mode === 'quan' ? undefined : MINES.find((c) => Math.hypot(c.x - x, c.z - z) < 1.3)
    const spot = at ?? { x: Math.max(-WALL, Math.min(WALL, x)), z: Math.max(-WIDE, Math.min(WIDE, z)) }
    return { x: spot.x, z: spot.z, mine: !!at, power: Math.abs(x) <= WALL && Math.abs(spot.x - homeOf((1 - mySide) as Side)) >= POWER_KEEP_OFF }
  }

  const hoopAt = (spot: Spot, size: number, color: string, clear = 1) => {
    target.visible = true
    target.position.set(spot.x, 0.05, spot.z)
    target.scale.setScalar(size)
    target.material.color.set(color)
    target.material.opacity = clear
  }

  const hand = (now: number) => {
    leaders.forEach(({ both, under, over, color }, side) => {
      const u = snap?.stage === 'play' ? movers.get(snap.camps[side].lead) : undefined
      both.visible = !!u
      if (!u) return
      color.color.set(side !== mySide ? colorOf(side as Side) : snap && myLead(snap) ? '#F2C230' : '#FFFFFF')
      const big = (u.kind === 'lon' ? 2.1 : u.kind === 'ngua' || u.kind === 'xe' ? 1.6 : 1) * (u.boss ? BOSS.size : 1)
      both.position.set(u.px, 0, u.pz)
      under.position.y = 0.06
      under.scale.setScalar(0.62 * big)
      over.position.y = 1.3 * big + 0.6 + (calm ? 0 : Math.sin(now / 200) * 0.08)
      over.rotation.y = now / 700
    })
    picked.count = trail.count = 0
    target.visible = false
    const ghost = sentTo ? 1 - (now - sentTo.at) / 900 : 0
    if (sentTo && ghost > 0) hoopAt({ ...sentTo, mine: false, power: false }, 0.5 + ghost * 0.6, '#FFFFFF', ghost)
    if (placing) {
      // The phone moves as well as the finger.
      const spot = groundAt(placing.finger)
      if (spot) hoopAt(spot, placing.wide > 1.2 ? placing.wide : spot.mine ? 1.5 : placing.wide, placing.wide > 1.2 ? (spot.power ? '#F59E0B' : '#52525B') : spot.mine ? '#F2C230' : '#FFFFFF')
    }
    if (!held) return
    const spot = held.finger && groundAt(held.finger)
    let [n, mx, mz] = [0, 0, 0]
    // Breathing while they wait for a word.
    const swell = held.finger ? 1 : 1 + Math.sin(now / 130) * 0.1
    for (const id of Array.from(held.ids)) {
      const u = movers.get(id)
      if (!u) { held.ids.delete(id); continue }
      n++
      mx += u.px
      mz += u.pz
      const size = 0.55 * swell * (u.kind === 'lon' ? 2 : u.kind === 'xe' || u.kind === 'ngua' ? 1.5 : 1) * (u.boss ? BOSS.size : 1)
      if (picked.count < MANY) picked.setMatrixAt(picked.count++, m.makeScale(size, 1, size).setPosition(u.px, 0.05, u.pz))
    }
    if (!spot || !n) return
    const [x, z] = [mx / n, mz / n]
    const steps = Math.min(24, Math.floor(Math.hypot(spot.x - x, spot.z - z) / 0.45))
    for (let i = 1; i < steps; i++) trail.setMatrixAt(trail.count++, m.makeScale(0.08, 1, 0.08).setPosition(x + ((spot.x - x) * i) / steps, 0.05, z + ((spot.z - z) * i) / steps))
    hoopAt(spot, spot.mine ? 1.5 : 0.9, spot.mine ? '#F2C230' : '#FFFFFF')
  }

  /** Where somebody is seen on the screen, or null behind the camera. */
  const onScreen = (u: Mover): [number, number] | null => {
    v.set(u.px, 0.5, u.pz).applyMatrix4(field.matrixWorld).project(camera)
    return v.z > 1 ? null : [v.x, v.y]
  }
  /** The soldier of that side nearest to the finger, as seen on screen. */
  const nearest = ([x, y]: readonly [number, number], side: Side, reach: number): Mover | null => {
    let best: Mover | null = null
    let near = reach
    movers.forEach((u) => {
      const at = u.side === side && onScreen(u)
      if (!at) return
      const d = Math.hypot(((at[0] - x) * canvas.clientWidth) / 2, ((at[1] - y) * canvas.clientHeight) / 2)
      if (d < near) { near = d; best = u }
    })
    return best
  }
  const pick = (group: Mover[], kind: Fighter): Picked => {
    held = { ids: new Set(group.map((u) => u.id)), finger: null }
    first = group[0]?.id ?? 0
    return { kind, count: group.length, mixed: group.some((u) => u.kind !== kind) }
  }

  const point = (frame: Frame) => {
    mark = null
    if (frame.eye && snap && snap.stage !== 'over') mark = aimAt(eye, aimed(frame.eye, frame.lens), Array.from(movers.values()).filter((u) => u.side !== mySide).map((u) => ({ id: u.id, kind: u.kind, x: u.px, z: u.pz })), mySide)
    ring.visible = !!mark && snap?.stage === 'play' && snap.mode !== 'quan' && !placing && !myLead(snap)
    if (!mark || !snap) return
    const foe = mark.id === undefined ? undefined : movers.get(mark.id)
    ring.position.set(mark.x, 0.04, mark.z)
    if (big) {
      ring.scale.setScalar(POWERS[snap.camps[mySide].age].wide + 0.5)
      ring.material.color.set(mark.power ? '#F59E0B' : '#52525B')
      ring.material.opacity = 0.95
      return
    }
    ring.scale.setScalar(foe ? SPEC[foe.age][foe.kind].body + 0.25 : 0.75)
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
  warm(renderer, scene, camera, [fills, chips, puffs, glows])

  return {
    show,
    mark: () => mark,
    wide: (on) => { big = on },
    adjust: (a) => { set = a },
    grab: (x, y, who) => {
      const touched = nearest([x, y], mySide, 46)
      if (!touched) return null
      if (who === 'one') return pick([touched], touched.kind)
      const far = who === 'kind' ? Infinity : who === 'near' ? 3 : 2
      return pick(Array.from(movers.values()).filter((u) => u.side === mySide && (who === 'near' || u.kind === touched.kind) && Math.hypot(u.px - touched.px, u.pz - touched.pz) < far).sort((a, b) => Number(b === touched) - Number(a === touched)), touched.kind)
    },
    lasso: (path) => {
      const group = Array.from(movers.values()).filter((u) => {
        const at = u.side === mySide && onScreen(u)
        return at && inside(at, path)
      })
      return group.length ? pick(group, group[0].kind) : null
    },
    drag: (x, y) => {
      if (!held) return false
      held.finger = [x, y]
      return !!groundAt(held.finger)?.mine
    },
    send: (x, y) => {
      const spot = groundAt([x, y])
      const ids = Array.from(held?.ids ?? [])
      if (!spot || !ids.length) return null
      held = null
      sentTo = { x: spot.x, z: spot.z, at: performance.now() }
      return { ids, x: spot.x, z: spot.z }
    },
    letGo: () => { held = null },
    picked: () => held?.ids.size ?? 0,
    chief: () => {
      const u = held?.ids.has(first) ? movers.get(first) : undefined
      return u && canLead(u) ? { id: u.id, kind: u.kind, age: u.age } : null
    },
    seat,
    strayed: () => {
      const u = snap && movers.get(myLead(snap))
      if (!u) return null
      v.set(u.px, 0.5, u.pz).applyMatrix4(field.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      const aside = v.x < 0 ? 'trái' : 'phải'
      if (v.z > -0.01) return aside
      v.applyMatrix4(camera.projectionMatrix)
      // The buttons cover the lowest part.
      return Math.abs(v.x) > 1 ? aside : v.y > 0.95 ? 'trên' : v.y < -0.45 ? 'dưới' : null
    },
    steer: (x, y) => {
      const way = turned(last?.eye ?? null, x, y)
      return { dx: way.x, dz: way.z }
    },
    foe: (x, y) => {
      const u = nearest([x, y], (1 - mySide) as Side, 52)
      return u && { x: u.px, z: u.pz, id: u.id, ok: Math.abs(u.px - homeOf(mySide)) <= BOLT.range, power: false }
    },
    place: (at, wide = 0.9) => {
      placing = at && { finger: at, wide }
      return at && groundAt(at)
    },
    resize,
    render: (seen) => {
      const now = performance.now()
      // Lifting and turning the board is the same as lowering and turning the phone; then nobody else has to know.
      const frame = seen.eye && (set.lift || set.turn) ? { ...seen, eye: moved(seen.eye, set) } : seen
      last = frame
      if (frame.eye && pace.add(frame.dtMs)) resize()
      scene.visible = !!frame.eye
      if (frame.eye && snap) {
        const size = snap.length / BOARD.long
        table.scale.setScalar(size)
        lookThrough(camera, frame.eye, frame.lens)
        const { p } = frame.eye
        eye = [p[0] / size, p[1] / size - BOARD.thick, p[2] / size]
        night = backdrop() === 'dem'
        far.visible = night
        if (night) {
          far.rotation.y = mySide ? Math.PI : 0
          rays.forEach((r, i) => r.rotation.set(Math.sin(now / 2600 + i * 2) * 0.35 * (calm ? 0 : 1), 0, 0.25 * Math.sin(now / 3300 + i)))
        }
        comic.tune(size, frame.lens.y, canvas.clientHeight, night)
        // Whichever castle stands between the eye and the field gives way.
        forts.forEach((f, side) => {
          const out = (eye[0] - f.group.position.x) * (side ? 1 : -1)
          const { tall } = f.walls[f.age]
          // How high the line to the ground before the gate passes over the castle.
          const over = out > 0 ? (eye[1] * 4) / (out + 4) : tall
          const aside = Math.max(0, Math.abs(eye[2]) - 5) / 6
          f.see.uniforms.fade.value = FADE * Math.max(0, Math.min(1, (1 - over / tall) * 2.2)) * Math.max(0, 1 - aside)
        })
        draw(frame.dtMs / 1000, now)
        point(frame)
      }
      renderer.render(scene, camera)
    },
    dispose: () => {
      clearLand()
      used.forEach((x) => x.dispose())
      renderer.dispose()
    },
  }
}

const fresh = (a: THREE.InstancedBufferAttribute, count: number) => {
  a.clearUpdateRanges()
  a.addUpdateRange(0, count * a.itemSize)
  a.needsUpdate = true
}

/** Is a point within a line drawn around it? (Counts how often one crosses the line going right.) */
function inside([x, y]: readonly [number, number], path: readonly (readonly [number, number])[]): boolean {
  let is = false
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [[ax, ay], [bx, by]] = [path[i], path[j]]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) is = !is
  }
  return is
}

function moved({ p, R }: NonNullable<Frame['eye']>, { lift, turn }: Adjust): NonNullable<Frame['eye']> {
  const [c, n] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn]
  const spin = [c, 0, -n, 0, 1, 0, n, 0, c]
  return { p: [c * p[0] - n * p[2], p[1] - lift, n * p[0] + c * p[2]], R: multiply(spin, R) }
}

/** Whoever strikes looks at the nearest enemy, or at the castle. */
function facing(u: UnitView, all: readonly UnitView[]): number {
  let x = u.side ? -WALL - 1 : WALL + 1
  let z = u.z
  let near = SPEC[u.age][u.kind].reach + 0.8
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
const tones = (...list: string[]) => list.map((c) => new THREE.Color(c))
const FIRE = tones('#FFF6CC', '#FFC94A', '#FF7A2A', '#B5412E', '#4E4458').map((c, i) => (i < 3 ? c.multiplyScalar(1.5) : c))
const SMOKE = tones('#6E6678', '#8C8698', '#A9A4B4')
const DUST = tones('#E2C79A', '#CDB28A', '#BBA589')

/** A soft round light. */
function halo(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  if (!g) return c
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [at, much] of [[0, 1], [0.2, 0.55], [0.5, 0.16], [1, 0]]) fill.addColorStop(at, `rgba(255,255,255,${much})`)
  g.fillStyle = fill
  g.fillRect(0, 0, 64, 64)
  return c
}
