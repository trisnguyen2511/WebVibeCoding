// What is drawn over the camera picture: blocks, their shadow on the real floor, and the block about to be placed.
import * as THREE from 'three'
import type { Frame } from '@/lib/games/ar/engine'
import { PERSON_COLORS, type Friend } from '@/lib/games/ar/site'
import { aim, BLOCKS, cellOf, keyOf, kind, shines, type Aim, type Cell, type World } from '@/lib/games/ar/world'
import { cellsOf, facing, lit, placed, sweep, sweepTo, type Stamp, type Sweep, type Tool } from '@/lib/games/ar/build'
import { aimAt, todoOf, type Todo } from '@/lib/games/ar/blueprint'
import { falling, growth } from '@/lib/games/ar/grow'
import { loadPets, PETS, Pets, type PetKind } from '@/lib/games/ar/pets'
import { FAR } from '@/lib/games/ar/mini'
import { smooth } from '@/lib/games/ar/graphics'
import { Pace } from '@/lib/games/ar/pace'
import { boxes, splinter } from './boxes'
import { dough, lightOn, tone } from './dough'
import { blockSkins, hue } from './textures'
import { aimed, lookThrough, nameTag, same } from './view'
import { heart, petShape } from './pet-figures'
import { thingOf, thingShape } from './small-things'
import { WatchScene } from './watch-scene'
import type { Watch, WatchEvent } from '@/lib/games/ar/watch'

/** Metres, and blocks: how far away one can build. */
const REACH_METRES = 14
const REACH_BLOCKS = 30
/** How long a new cell has to stay under the crosshair before the ghost block goes there. */
const AIM_MS = 70

export interface SceneView {
  setWorld(world: World, size: number): void
  setBrush(type: number): void
  render(frame: Frame): void
  /** Call when somebody came, left or moved; they glide to the new place. */
  setFriends(friends: Friend[]): void
  /** What the middle of the screen points at, as of the last frame. */
  aimed(): Aim | null
  /** `stamp`: what the tool `do` puts down. */
  setTool(tool: Tool, stamp: Stamp | null): void
  /** Starts a wall or a floor at what the middle of the screen points at; false when there is nothing. */
  begin(breaking: boolean): boolean
  /** The sweep so far, in blocks. */
  sweeping(): Cell[] | null
  /** Ends it and returns what it covered. */
  finish(): Cell[] | null
  /** The ready-made thing where it would stand now. */
  stampAt(): [Cell, number][] | null
  /** The phone, in blocks. */
  eye(): readonly number[] | null
  /** Which way it looks. */
  gaze(): readonly number[]
  /** What is to be built, as a ghost to fill in; null: whatever one likes. */
  plan(plan: World | null): void
  /** Colours fly up from it. */
  cheer(plan: World): void
  night(on: boolean): void
  /** The house as a model, this many times smaller: one reaches further, and the sheet looks larger next to it. */
  toy(times: number): void
  /** The house builds itself again from nothing (`still`: no falling; `rest`: seconds to look at it afterwards), or stands there at once. */
  grow(on: boolean, still?: boolean, rest?: number): void
  /** Blocks lying so far while it does; null: it does not. */
  grown(): number | null
  /** A night watch is on: nothing can be built, there is something else to aim at. */
  guard(watch: Watch | null): void
  watched(events: WatchEvent[]): void
  /** Throws light at a spot on the screen (-1..1, up is +; null: the middle). Null: not ready. */
  shoot(at: readonly [number, number] | null): { hit: number | null; events: WatchEvent[] } | null
  /** Whoever is out of sight: which way to turn. */
  pointers(): { angle: number; danger: boolean }[]
  /** Animals walking about. */
  readonly pets: Pets
  resize(): void
  dispose(): void
}

/** How much of a block's edge is rounded off, and how far its sides seem to bulge. */
const SOFT = 0.085
const BULGE = 0.3
/**
 * A block of clay. The sun never moves and blocks never turn, so the light on each side is known beforehand and painted
 * on: no lighting to work out for every pixel. Sides share one draw call, then top, then bottom; these two roll over the edge.
 */
export function clayBox(): THREE.BufferGeometry {
  const [at, uv, hue, index]: number[][] = [[], [], [], []]
  const groups: [number, number, number][] = []
  /** The corner `c` (each -1 or 1) where it belongs to the side along `axis`; the picture is the one of the side along `seen`. */
  const corner = (c: readonly number[], axis: number, seen: number) => {
    at.push(...c.map((v, k) => v * (k === axis ? 0.5 : 0.5 - SOFT)))
    const [x, y, z] = at.slice(-3)
    uv.push(...(seen === 1 ? [x + 0.5, 0.5 - z * c[1]] : seen === 0 ? [0.5 - z * c[0], y + 0.5] : [0.5 + x * c[2], y + 0.5]))
    hue.push(...lightOn(...(c.map((v, k) => (k === axis ? v : v * BULGE)) as [number, number, number])))
    return at.length / 3 - 1
  }
  /** Corners in any order round the piece; it looks away from the middle. */
  const piece = (...list: number[]) => {
    const p = (i: number) => new THREE.Vector3(...at.slice(i * 3, i * 3 + 3))
    const [a, b, c] = list.map(p)
    const out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c)) > 0
    for (let i = 1; i < list.length - 1; i++) index.push(list[0], ...(out ? [list[i], list[i + 1]] : [list[i + 1], list[i]]))
  }
  const part = (make: () => void) => { const from = index.length; make(); groups.push([from, index.length - from, groups.length]) }
  const round4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const
  part(() => {
    for (const [axis, s] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
      const c = (u: number, y: number) => (axis ? [u, y, s] : [s, y, u])
      piece(...round4.map(([u, y]) => corner(c(u, y), axis, axis)))
    }
    // The four upright edges go with the front and the back.
    for (const x of [1, -1]) for (const z of [1, -1]) piece(corner([x, 1, z], 0, 2), corner([x, -1, z], 0, 2), corner([x, -1, z], 2, 2), corner([x, 1, z], 2, 2))
  })
  for (const y of [1, -1]) part(() => {
    piece(...round4.map(([x, z]) => corner([x, y, z], 1, 1)))
    for (const s of [1, -1]) {
      piece(corner([s, y, 1], 1, 1), corner([s, y, -1], 1, 1), corner([s, y, -1], 0, 1), corner([s, y, 1], 0, 1))
      piece(corner([1, y, s], 1, 1), corner([-1, y, s], 1, 1), corner([-1, y, s], 2, 1), corner([1, y, s], 2, 1))
      for (const z of [1, -1]) piece(corner([s, y, z], 0, 1), corner([s, y, z], 1, 1), corner([s, y, z], 2, 1))
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(hue, 3))
  g.setIndex(index)
  groups.forEach((x) => g.addGroup(...x))
  return g
}

/** A block just put down lands, gives and stands: how tall and how wide it is after `t` (0..1). */
export function landing(t: number): readonly [number, number] {
  const back = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2
  const tall = 0.35 + 0.65 * back + 0.1 * Math.sin(t * Math.PI * 2) * (1 - t)
  return [tall, 1 + (1 - tall) * 0.3]
}
const LAND_MS = 260
/** Dust and crumbs: how many pieces at once, and how long they fly. */
const CRUMBS = 48
const CRUMB_MS = 420
/** More blocks than this at once simply stand there. */
const FEW = 40

export function createScene(canvas: HTMLCanvasElement): SceneView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: smooth(), powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // The sun never moves: shadows only change when a block does.
  renderer.shadowMap.autoUpdate = false

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false
  // Only there to cast the shadow on the floor.
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.002
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 3
  scene.add(sun, sun.target)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x3a2330, opacity: 0.36 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  // A thin frame where the sheet is believed to lie: whoever looks back at the paper sees any drift at a glance.
  const sheet = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.21, 0.297)), new THREE.LineBasicMaterial({ color: 0xa78bfa }))
  sheet.rotation.x = -Math.PI / 2
  sheet.position.y = 0.002
  scene.add(sheet)

  // Everything below is in blocks.
  const yard = new THREE.Group()
  scene.add(yard)
  const box = clayBox()
  const plainBox = new THREE.BoxGeometry(1, 1, 1)
  const textures: THREE.Texture[] = []
  // The small things bring their own shape, and their colours are in it.
  const things = new Map(Array.from(thingOf, ([type, list]) => [type, thingShape(list)]))
  const shapeOf = (type: number) => things.get(type) ?? box
  const materials = blockSkins().map((skin, type) => {
    if (things.has(type)) return [new THREE.MeshBasicMaterial({ vertexColors: true })]
    const clear = type === kind('glass') || type === kind('water')
    const make = (image: HTMLCanvasElement) => {
      const map = new THREE.CanvasTexture(image)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 2
      textures.push(map)
      const glow = shines(type)
      return new THREE.MeshBasicMaterial({ map, transparent: clear, depthWrite: !clear, vertexColors: !glow })
    }
    const side = make(skin.side)
    return [side, skin.top === skin.side ? side : make(skin.top), skin.bottom === skin.side ? side : make(skin.bottom)]
  })
  const meshes: (THREE.InstancedMesh | null)[] = BLOCKS.map(() => null)
  const place = new THREE.Matrix4()

  const ghost = new THREE.Mesh(shapeOf(0), materials[0].map((m) => ghostly(m)))
  const edges = new THREE.EdgesGeometry(plainBox)
  const outline = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xffffff }))
  const target = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x08080e }))
  outline.scale.setScalar(1.004)
  target.scale.setScalar(1.01)
  yard.add(ghost, outline, target)
  const grid = new THREE.GridHelper(9, 9, 0xffffff, 0xffffff)
  grid.material.transparent = true
  grid.material.opacity = 0.35
  yard.add(grid)

  // The others: a phone in their colour where they hold theirs, their name over it, and a frame around what they aim at.
  const body = boxes([[0.084, 0.164, 0.02, 0, 0, 0, '#FFFFFF'], [0.07, 0.146, 0.006, 0, 0, 0.0095, '#3A3144']], 0.012)
  const others = new Map<string, Other>()
  const look = new THREE.Vector3()
  const gone = (id: string, o: Other) => {
    scene.remove(o.phone, o.label)
    yard.remove(o.frame)
    o.phone.material.dispose()
    o.label.material.map?.dispose()
    o.label.material.dispose()
    o.frame.material.dispose()
    others.delete(id)
  }
  /** Moves everybody a bit closer to where they really are; true while somebody is still on the way. */
  const follow = (dtMs: number, eye: readonly number[]): boolean => {
    const k = 1 - Math.exp(-dtMs / 90)
    let moving = false
    others.forEach((o) => {
      if (o.phone.position.distanceToSquared(o.goal) > 1e-6 || o.phone.quaternion.angleTo(o.turn) > 0.004) {
        o.phone.position.lerp(o.goal, k)
        o.phone.quaternion.slerp(o.turn, k)
        moving = true
      }
      // Readable from across the room, not a poster from nearby.
      const far = Math.hypot(o.goal.x - eye[0], o.goal.y - eye[1], o.goal.z - eye[2])
      const tall = Math.min(0.4, Math.max(0.05, far * 0.05))
      o.label.scale.set(tall * 4, tall, 1)
      o.label.position.copy(o.phone.position)
      o.label.position.y += 0.12 + tall / 2
      // Somebody standing (nearly) where I stand would fill my screen.
      o.phone.visible = far > 0.25
      o.label.visible = far > 0.25
    })
    return moving
  }

  // A wall or a floor on the way, and something ready-made before it is put down.
  const spans = [0xa78bfa, 0xe5484d].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }))
  const span = new THREE.Mesh(plainBox, spans[0])
  const spanEdge = new THREE.LineSegments(edges, outline.material)
  span.add(spanEdge)
  span.visible = false
  const model = new THREE.Group()
  yard.add(span, model)
  const missing = new THREE.Group()
  yard.add(missing)
  let plan: World | null = null
  let todo: Todo | null = null
  let tool: Tool = 'khoi'
  let stamp: Stamp | null = null
  let turn = -1
  let going: Sweep | null = null
  let spot: readonly number[] | null = null
  let gaze: readonly number[] = [0, 0, -1]
  let times = 1
  const reachOf = () => (times > 1.5 ? FAR : Math.min(REACH_BLOCKS, REACH_METRES / size))
  /** `skins`: those of its own; what is missing from a plan shares a few that stay, or every block placed would cost a new shader. */
  const emptyModel = (group = model, skins = true) => {
    group.children.slice().forEach((o) => {
      group.remove(o)
      const mesh = o as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial[]>
      if (skins) mesh.material.forEach((x) => x.dispose())
      mesh.dispose()
    })
  }
  const hints = new Map<string, THREE.MeshBasicMaterial[]>()
  const hintOf = (type: number, faint: boolean) => {
    const key = `${type}${faint ? '-' : '+'}`
    const skins = hints.get(key) ?? materials[type].map((x) => { const m = ghostly(x); m.opacity = faint ? 0.1 : 0.5; return m })
    hints.set(key, skins)
    return skins
  }
  const showModel = () => {
    emptyModel()
    if (!stamp || turn < 0) return
    const cells: Cell[][] = BLOCKS.map(() => [])
    placed(stamp, turn).forEach(([c, type]) => cells[type].push(c))
    cells.forEach((list, type) => {
      if (!list.length) return
      const mesh = new THREE.InstancedMesh(shapeOf(type), materials[type].map((x) => ghostly(x)), list.length)
      mesh.frustumCulled = false
      list.forEach(([x, y, z], i) => mesh.setMatrixAt(i, place.makeTranslation(x, y + 0.5, z)))
      model.add(mesh)
    })
  }

  /** The layer being built clearly, what comes on top of it as a mere hint. */
  const showPlan = () => {
    emptyModel(missing, false)
    todo = plan && todoOf(plan, world)
    if (!todo) return
    for (const [list, faint] of [[todo.later, true], [todo.now, false]] as const) {
      const cells: Cell[][] = BLOCKS.map(() => [])
      list.forEach(([c, type]) => cells[type].push(c))
      cells.forEach((of, type) => {
        if (!of.length) return
        const mesh = new THREE.InstancedMesh(shapeOf(type), hintOf(type, faint), of.length)
        mesh.frustumCulled = false
        mesh.renderOrder = faint ? 1 : 2
        of.forEach(([x, y, z], i) => mesh.setMatrixAt(i, place.makeScale(0.94, 0.94, 0.94).setPosition(x, y + 0.5, z)))
        missing.add(mesh)
      })
    }
  }
  let ghosts = -1
  const paintGhost = (type: number) => {
    ghosts = type
    for (const m of ghost.material) m.dispose()
    ghost.geometry = shapeOf(type)
    ghost.material = materials[type].map((m) => ghostly(m))
  }
  let brush = 0

  // Night: blocks go dark but for what the lamps reach, and every lamp gets a halo and a pool of light on the floor.
  const soft = document.createElement('canvas')
  soft.width = soft.height = 64
  const paint = soft.getContext('2d')
  if (paint) {
    const round = paint.createRadialGradient(32, 32, 2, 32, 32, 32)
    round.addColorStop(0, 'rgba(255,214,140,0.85)')
    round.addColorStop(0.35, 'rgba(255,190,100,0.3)')
    round.addColorStop(1, 'rgba(255,170,80,0)')
    paint.fillStyle = round
    paint.fillRect(0, 0, 64, 64)
  }
  const softMap = new THREE.CanvasTexture(soft)
  textures.push(softMap)
  const halos = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: softMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  halos.frustumCulled = false
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 64)
  pools.frustumCulled = false
  halos.visible = pools.visible = false
  yard.add(halos, pools)
  // The animals: a body and four legs (or two) each; few enough to draw one by one.
  const pets = new Pets()
  loadPets().forEach(([k, at]) => pets.add(k, at))
  const fur = dough({ vertexColors: true })
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const watching = new WatchScene(yard, softMap, calm)
  const shapes = Object.fromEntries(PETS.map((k) => [k, petShape(k)])) as Record<PetKind, ReturnType<typeof petShape>>
  const heartMap = new THREE.CanvasTexture(heart())
  heartMap.colorSpace = THREE.SRGBColorSpace
  textures.push(heartMap)
  const love = new THREE.SpriteMaterial({ map: heartMap, transparent: true, depthWrite: false })
  const bodies = new Map<number, { all: THREE.Group; legs: THREE.Mesh[]; heart: THREE.Sprite }>()
  const showPets = (dtMs: number, now: number) => {
    pets.step(world, Math.min(0.1, dtMs / 1000), spot)
    if (spot) pets.pat(spot, gaze)
    bodies.forEach((b, id) => { if (!pets.list.some((o) => o.id === id)) { yard.remove(b.all); bodies.delete(id) } })
    for (const o of pets.list) {
      const shape = shapes[o.kind]
      let b = bodies.get(o.id)
      if (!b) {
        const all = new THREE.Group()
        const legs = shape.legs.map(([x, , z]) => { const leg = new THREE.Mesh(shape.leg, fur); leg.position.set(x, shape.hip, z); return leg })
        b = { all, legs, heart: new THREE.Sprite(love) }
        b.heart.scale.setScalar(0.3)
        all.add(new THREE.Mesh(shape.body, fur), ...legs, b.heart)
        yard.add(all)
        bodies.set(o.id, b)
      }
      const hop = o.moving ? Math.abs(Math.sin(o.step * (o.kind === 'tho' ? 5 : 9))) * (o.kind === 'tho' ? 0.22 : 0.03) : 0
      b.all.position.set(o.x, o.y + hop, o.z)
      b.all.rotation.y = -o.face
      b.legs.forEach((leg, i) => { leg.rotation.z = o.moving ? Math.sin(o.step * 9 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 : 0 })
      b.heart.visible = o.happy > 0
      b.heart.position.y = shape.tall + 0.25 + Math.sin(now / 200) * 0.04
    }
    fur.color.setScalar(dark ? 0.5 : 1)
  }
  let dark = false
  let guarding: Watch | null = null
  const tint = new THREE.Color()
  const shine = () => {
    floor.material.opacity = dark ? 0.16 : 0.36
    halos.visible = pools.visible = dark
    const glow = dark ? lit(world) : null
    const lamps: Cell[] = []
    meshes.forEach((mesh, type) => {
      if (!mesh) return
      if (!glow) {
        mesh.instanceColor = null
        return
      }
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, place)
        const c: Cell = [Math.round(place.elements[12]), Math.round(place.elements[13] - 0.5), Math.round(place.elements[14])]
        const k = glow(keyOf(c))
        mesh.setColorAt(i, shines(type) ? tint.set(0xffffff) : tint.setRGB(0.2 + 1.05 * k, 0.22 + 0.85 * k, 0.34 + 0.5 * k))
        if (shines(type)) lamps.push(c)
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
    if (!dark) return
    halos.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(([x, y, z]) => [x, y + 0.5, z]), 3))
    halos.material.size = 4.5 * size
    // Only lamps near the floor light it up; those on top of each other count once.
    const low = lamps.filter(([x, y, z], i) => y < 5 && lamps.findIndex((o) => o[0] === x && o[2] === z) === i).slice(0, 64)
    low.forEach(([x, y, z], i) => pools.setMatrixAt(i, place.makeScale(10 - y, 1, 10 - y).setPosition(x, 0.01 + i * 0.0005, z)))
    pools.count = low.length
    pools.instanceMatrix.needsUpdate = true
  }

  let world: World = new Map()
  let size = 0.5
  let pointed: Aim | null = null
  /** A new aim that has yet to prove it is not just the hand trembling between two cells. */
  let maybe: { at: string; since: number } | null = null
  const pace = new Pace()
  /** What the picture on screen was drawn for. */
  let drawn: Frame | null = null
  let stale = true

  function ghostly(m: THREE.MeshBasicMaterial) {
    const copy = m.clone()
    copy.transparent = true
    copy.opacity = 0.6
    copy.depthWrite = false
    return copy
  }

  // Blocks that are landing, and what flies up when one is put down or taken away.
  let fresh: { type: number; i: number; at: Cell }[] = []
  let landed = 0
  const crumbs = new THREE.InstancedMesh(splinter(), dough(), CRUMBS)
  crumbs.frustumCulled = false
  crumbs.count = 0
  yard.add(crumbs)
  let flying: { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; color: THREE.Color; since: number }[] = []
  const puff = ([x, y, z]: Cell, color: string, now: number, broken: boolean) => {
    for (let i = 0; i < (broken ? 9 : 7); i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random()
      const out = broken ? 0.25 : 0.5
      flying.push({ x: x + Math.cos(a) * out, y: y + (broken ? 0.2 + Math.random() * 0.6 : 0.06), z: z + Math.sin(a) * out, vx: Math.cos(a) * 1.3, vy: broken ? 1.5 + Math.random() * 1.5 : 0.7, vz: Math.sin(a) * 1.3, r: 0.07 + Math.random() * 0.06, color: tone(color), since: now })
    }
    flying = flying.slice(-CRUMBS)
  }
  /** Compares with what stood there. */
  const greet = (before: World, now: number) => {
    fresh = []
    if (calm || !before.size) return
    const gone = Array.from(before).filter(([key]) => !world.has(key))
    laid.forEach((keys, type) => keys.forEach((key, i) => { if (before.get(key) !== type) fresh.push({ type, i, at: cellOf(key) }) }))
    if (fresh.length > FEW || gone.length > FEW) { fresh = []; return }
    if (fresh.length) landed = now
    if (fresh.length < 7) fresh.forEach((f) => puff(f.at, '#F3E4CF', now, false))
    if (gone.length < 7) gone.forEach(([key, type]) => puff(cellOf(key), hue(type), now, true))
  }
  const land = (now: number) => {
    if (fresh.length) {
      const t = Math.min(1, (now - landed) / LAND_MS)
      const [tall, wide] = landing(t)
      const touched = new Set<number>()
      fresh.forEach(({ type, i, at: [x, y, z] }) => {
        meshes[type]?.setMatrixAt(i, place.makeScale(wide, tall, wide).setPosition(x, y + tall / 2, z))
        touched.add(type)
      })
      touched.forEach((type) => { const mesh = meshes[type]; if (mesh) mesh.instanceMatrix.needsUpdate = true })
      if (t === 1) fresh = []
      stale = true
    }
    if (flying.length) {
      flying = flying.filter((c) => now - c.since < CRUMB_MS)
      flying.forEach((c, i) => {
        const [t, s] = [(now - c.since) / CRUMB_MS, (now - c.since) / 1000]
        const r = c.r * (1 - t * t)
        crumbs.setMatrixAt(i, place.makeScale(r, r, r).setPosition(c.x + c.vx * s, Math.max(r / 2, c.y + c.vy * s - 5 * s * s), c.z + c.vz * s))
        crumbs.setColorAt(i, dark ? tint.copy(c.color).multiplyScalar(0.5) : c.color)
      })
      crumbs.count = flying.length
      crumbs.instanceMatrix.needsUpdate = true
      if (crumbs.instanceColor) crumbs.instanceColor.needsUpdate = true
      stale = true
    }
  }

  /** What lies where, by kind, as the meshes hold it. */
  let laid: number[][] = BLOCKS.map(() => [])
  let show: { since: number; still: boolean; total: number; spots: Cell[][]; at: number[][]; down: number; turn: number } | null = null
  /** What friends have built meanwhile. */
  let later: [World, number] | null = null
  /** Every block where it belongs. */
  const settle = () => {
    show = null
    bodies.forEach((b) => { b.all.visible = true })
    if (later) return setWorld(...later)
    laid.forEach((keys, type) => {
      const mesh = meshes[type]
      if (!mesh) return
      keys.forEach((key, i) => {
        const [x, y, z] = cellOf(key)
        mesh.setMatrixAt(i, place.makeTranslation(x, y + 0.5, z))
      })
      mesh.instanceMatrix.needsUpdate = true
    })
    renderer.shadowMap.needsUpdate = true
    shine()
    stale = true
  }
  const rise = (now: number) => {
    if (!show) return
    const time = (now - show.since) / 1000
    if (time > show.total) return settle()
    show.down = 0
    for (let type = 0; type < laid.length; type++) {
      const mesh = meshes[type]
      if (!mesh || !laid[type].length) continue
      const at = show.at[type]
      for (let i = 0; i < at.length; i++) {
        const [x, y, z] = show.spots[type][i]
        const f = falling(time, at[i])
        if (f.size && !f.up) show.down++
        mesh.setMatrixAt(i, place.makeScale(f.size, f.size, f.size).setPosition(x, y + 0.5 + (show.still ? 0 : f.up), z))
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    bodies.forEach((b) => { b.all.visible = false })
    halos.visible = pools.visible = false
    // The shadow may lag behind a little: it is drawn from scratch every time.
    if (show.turn++ % 3 === 0) renderer.shadowMap.needsUpdate = true
    stale = true
  }

  const sunlight = () => {
    // The shadow picture has to cover the whole building and not more, or shadows turn into mush.
    let far = 4
    for (const key of Array.from(world.keys())) {
      const [x, y, z] = cellOf(key)
      far = Math.max(far, Math.abs(x) + 2, Math.abs(z) + 2, y + 2)
    }
    const r = far * size * 1.3
    sun.position.set(r * 0.8, r * 2, r * 0.55)
    const c = sun.shadow.camera
    c.left = c.bottom = -r
    c.right = c.top = r
    c.near = 0.01
    c.far = r * 5
    c.updateProjectionMatrix()
    // No larger than the shadow can reach: every pixel of it costs.
    floor.scale.setScalar(far * size * 3)
    renderer.shadowMap.needsUpdate = true
  }

  const setWorld = (next: World, edge: number) => {
    if (show) { later = [next, edge]; return }
    later = null
    const before = world
    const same = size === edge
    world = next
    size = edge
    yard.scale.setScalar(edge)
    const cells: number[][] = BLOCKS.map(() => [])
    world.forEach((type, key) => cells[type].push(key))
    laid = cells
    cells.forEach((keys, type) => {
      let mesh = meshes[type]
      if (mesh && mesh.instanceMatrix.count < keys.length) {
        yard.remove(mesh)
        mesh.dispose()
        mesh = null
      }
      if (!mesh && keys.length) {
        mesh = new THREE.InstancedMesh(shapeOf(type), materials[type], Math.max(64, keys.length * 2))
        mesh.frustumCulled = false
        mesh.castShadow = type !== kind('glass') && type !== kind('water')
        yard.add(mesh)
      }
      meshes[type] = mesh
      if (!mesh) return
      keys.forEach((key, i) => {
        const [x, y, z] = cellOf(key)
        mesh.setMatrixAt(i, place.makeTranslation(x, y + 0.5, z))
      })
      mesh.count = keys.length
      mesh.instanceMatrix.needsUpdate = true
    })
    sunlight()
    shine()
    greet(same ? before : new Map(), performance.now())
    stale = true
  }

  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    stale = true
  }
  resize()

  return {
    resize,
    aimed: () => pointed,
    eye: () => spot,
    gaze: () => gaze,
    toy: (n) => {
      if (n === times) return
      times = n
      sheet.scale.setScalar(n)
      stale = true
    },
    guard: (w) => {
      if (w && show) settle()
      going = null
      watching.set(w)
      guarding = w
      stale = true
    },
    watched: (events) => events.forEach((e) => watching.happened(e, performance.now())),
    shoot: (at) => {
      if (!guarding || !spot) return null
      const dir = at && drawn?.eye ? aimed(drawn.eye, drawn.lens, at) : gaze
      const shot = guarding.shoot(spot, dir)
      if (!shot) return null
      watching.throw(spot, dir, shot.at, performance.now())
      shot.events.forEach((e) => watching.happened(e, performance.now()))
      return shot
    },
    pointers: () => watching.pointers(camera),
    pets,
    setTool: (next, thing) => {
      tool = next
      going = null
      if (stamp !== thing) { stamp = thing; showModel() }
      stale = true
    },
    begin: (breaking) => {
      const from = breaking ? pointed?.hit : pointed?.place
      if (!from || (tool !== 'tuong' && tool !== 'san')) return false
      going = sweep(tool, from, gaze)
      span.material = spans[breaking ? 1 : 0]
      stale = true
      return true
    },
    sweeping: () => going && cellsOf(going),
    finish: () => {
      const cells = going && cellsOf(going)
      going = null
      stale = true
      return cells
    },
    stampAt: () => (stamp && pointed?.place && turn >= 0 ? placed(stamp, turn, pointed.place) : null),
    grow: (on, still = false, rest = 0) => {
      if (!on) { if (show) settle(); return }
      const g = growth(world)
      if (!g.at.size) return
      going = null
      show = { since: performance.now(), still, total: g.total + rest, spots: laid.map((keys) => keys.map(cellOf)), at: laid.map((keys) => keys.map((key) => g.at.get(key) ?? 0)), down: 0, turn: 0 }
    },
    grown: () => show && show.down,
    night: (on) => {
      if (show) settle()
      dark = on
      shine()
      stale = true
    },
    setBrush: (type) => {
      brush = type
      stale = true
    },
    plan: (next) => {
      plan = next
      showPlan()
      stale = true
    },
    cheer: (of) => {
      if (calm) return
      const now = performance.now()
      const keys = Array.from(of)
      for (let i = 0; i < 6; i++) { const [key, type] = keys[Math.floor(Math.random() * keys.length)]; puff(cellOf(key), hue(type), now, true) }
    },
    setWorld: (next, edge) => {
      setWorld(next, edge)
      if (plan) showPlan()
    },
    setFriends: (friends) => {
      const here = new Set<string>()
      for (const f of friends) {
        if (!f.look || f.phase !== 'build') continue
        here.add(f.id)
        const { p, d, cell } = f.look
        let o = others.get(f.id)
        if (o && o.name !== f.name) {
          gone(f.id, o)
          o = undefined
        }
        const fresh = !o
        if (!o) {
          const color = PERSON_COLORS[f.color] ?? PERSON_COLORS[0]
          o = {
            name: f.name,
            phone: new THREE.Mesh(body, dough({ vertexColors: true, color: tone(color) })),
            label: nameTag(f.name, color),
            frame: new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color })),
            goal: new THREE.Vector3(),
            turn: new THREE.Quaternion(),
          }
          o.frame.scale.setScalar(1.02)
          scene.add(o.phone, o.label)
          yard.add(o.frame)
          others.set(f.id, o)
        }
        o.goal.set(p[0], p[1], p[2])
        o.turn.setFromRotationMatrix(place.lookAt(o.goal, look.set(p[0] + d[0], p[1] + d[1], p[2] + d[2]), camera.up))
        if (fresh) {
          o.phone.position.copy(o.goal)
          o.phone.quaternion.copy(o.turn)
        }
        o.frame.visible = cell !== null
        if (cell !== null) {
          const [x, y, z] = cellOf(cell)
          o.frame.position.set(x, y + 0.5, z)
        }
      }
      Array.from(others).forEach(([id, o]) => { if (!here.has(id)) gone(id, o) })
      stale = true
    },
    render: (frame) => {
      const { eye, lens, steady } = frame
      const now = performance.now()
      if (eye && pace.add(frame.dtMs)) resize()
      // The screen refreshes more often than the camera has a new picture: what is there already is still right.
      const moving = !!eye && follow(frame.dtMs, eye.p)
      const lively = !!eye && pets.list.length + bodies.size > 0 || !!guarding
      if (lively) showPets(frame.dtMs, now)
      if (eye && guarding) watching.render(now, Math.min(0.1, frame.dtMs / 1000))
      if (eye) { rise(now); land(now) }
      if (!frame.kept && !stale && !moving && !lively && !maybe && drawn && same(drawn, frame)) return
      const anew = stale
      stale = false
      drawn = frame
      scene.visible = !!eye
      if (eye) {
        const { p } = eye
        lookThrough(camera, eye, lens)
        const dir = aimed(eye, lens)
        spot = [p[0] / size, p[1] / size, p[2] / size]
        gaze = dir
        if (going) going = { ...going, end: sweepTo(going, spot, dir, reachOf()) }
        if (tool === 'do' && turn !== facing(dir)) { turn = facing(dir); showModel() }
        let next = aim(world, [p[0] / size, p[1] / size, p[2] / size], dir, reachOf())
        if (todo) next = aimAt(todo, spot as Cell, dir as Cell, reachOf(), next)
        // Never wall the player in: no block where the phone is.
        const at = next?.place
        if (next && at && Math.abs(p[0] / size - at[0]) < 0.62 && Math.abs(p[2] / size - at[2]) < 0.62 && Math.abs(p[1] / size - at[1] - 0.5) < 0.62) next = { ...next, place: null }
        const id = `${next?.hit}|${next?.place}`
        if (anew || id === `${pointed?.hit}|${pointed?.place}`) {
          pointed = next
          maybe = null
        } else if (maybe?.at !== id) maybe = { at: id, since: now }
        else if (now - maybe.since >= AIM_MS) {
          pointed = next
          maybe = null
        }
      } else {
        pointed = null
        maybe = null
        spot = null
      }
      const at = pointed?.place
      const type = (at && plan?.get(keyOf(at))) ?? brush
      if (type !== ghosts) paintGhost(type)
      missing.visible = !show && !guarding
      const free = !!at && steady && !going && !show && !guarding
      ghost.visible = free && tool !== 'do'
      outline.visible = free && !(tool === 'do' && stamp)
      model.visible = free && tool === 'do'
      if (at) model.position.set(at[0], at[1], at[2])
      span.visible = !!going
      if (going) {
        const { from, end } = going
        // A hair larger than the blocks it goes through.
        span.scale.set(...(from.map((v, i) => Math.abs(end[i] - v) + 1.02) as Cell))
        span.position.set((from[0] + end[0]) / 2, (from[1] + end[1]) / 2 + 0.5, (from[2] + end[2]) / 2)
      }
      if (at) {
        ghost.position.set(at[0], at[1] + 0.5, at[2])
        outline.position.copy(ghost.position)
      }
      const hit = pointed?.hit
      target.visible = !!hit && !(plan && at) && !going && !show && !guarding
      if (hit) target.position.set(hit[0], hit[1] + 0.5, hit[2])
      grid.visible = !!at && !hit && !show && !guarding
      if (at) grid.position.set(at[0], 0.004, at[2])
      renderer.render(scene, camera)
    },
    dispose: () => {
      Array.from(others).forEach(([id, o]) => gone(id, o))
      body.dispose()
      crumbs.material.dispose()
      crumbs.dispose()
      emptyModel()
      emptyModel(missing, false)
      hints.forEach((skins) => skins.forEach((m) => m.dispose()))
      watching.dispose()
      fur.dispose()
      love.dispose()
      PETS.forEach((k) => { shapes[k].body.dispose(); shapes[k].leg.dispose() })
      spans.forEach((x) => x.dispose())
      halos.geometry.dispose()
      halos.material.dispose()
      pools.geometry.dispose()
      pools.material.dispose()
      pools.dispose()
      for (const mesh of meshes) mesh?.dispose()
      for (const m of [...materials.flat(), ...ghost.material]) m.dispose()
      things.forEach((g) => g.dispose())
      for (const t of textures) t.dispose()
      for (const o of [floor, sheet, outline, target]) o.material.dispose()
      for (const g of [box, plainBox, crumbs.geometry, edges, floor.geometry, sheet.geometry]) g.dispose()
      grid.dispose()
      sun.dispose()
      renderer.dispose()
    },
  }
}

interface Other {
  name: string
  phone: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  label: THREE.Sprite
  frame: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>
  goal: THREE.Vector3
  turn: THREE.Quaternion
}
