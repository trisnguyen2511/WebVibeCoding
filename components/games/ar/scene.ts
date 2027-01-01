// What is drawn over the camera picture: blocks, their shadow on the real floor, and the block about to be placed.
import * as THREE from 'three'
import type { Frame } from '@/lib/games/ar/engine'
import { PERSON_COLORS, type Friend } from '@/lib/games/ar/site'
import { aim, BLOCKS, cellOf, kind, type Aim, type World } from '@/lib/games/ar/world'
import { Pace } from '@/lib/games/ar/pace'
import { blockSkins } from './textures'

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
  resize(): void
  dispose(): void
}

/**
 * The sun never moves and blocks never turn, so the light on each side is known beforehand and painted on: no lighting
 * to work out for every pixel. Sides share one draw call, then top, then bottom.
 */
function litBox(): THREE.BoxGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1)
  // BoxGeometry's order: +x, -x, +y (top), -y (bottom), +z, -z; four corners and six indices each.
  const light = [0.8, 0.54, 1.12, 0.34, 0.68, 0.5]
  box.setAttribute('color', new THREE.Float32BufferAttribute(light.flatMap((v) => Array.from({ length: 12 }, () => v)), 3))
  const index = Array.from(box.index!.array)
  box.setIndex([0, 1, 4, 5, 2, 3].flatMap((face) => index.slice(face * 6, face * 6 + 6)))
  box.clearGroups()
  box.addGroup(0, 24, 0)
  box.addGroup(24, 6, 1)
  box.addGroup(30, 6, 2)
  return box
}

export function createScene(canvas: HTMLCanvasElement): SceneView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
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
  scene.add(sun, sun.target)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.34 }))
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
  const box = litBox()
  const textures: THREE.Texture[] = []
  const materials = blockSkins().map((skin, type) => {
    const clear = type === kind('glass')
    const make = (image: HTMLCanvasElement) => {
      const map = new THREE.CanvasTexture(image)
      map.colorSpace = THREE.SRGBColorSpace
      map.magFilter = THREE.NearestFilter
      textures.push(map)
      const glow = type === kind('lamp')
      return new THREE.MeshBasicMaterial({ map, transparent: clear, depthWrite: !clear, vertexColors: !glow })
    }
    return [make(skin.side), make(skin.top), make(skin.bottom)]
  })
  const meshes: (THREE.InstancedMesh | null)[] = BLOCKS.map(() => null)
  const place = new THREE.Matrix4()

  const ghost = new THREE.Mesh(box, materials[0].map((m) => ghostly(m)))
  const edges = new THREE.EdgesGeometry(box)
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
  const body = new THREE.BoxGeometry(0.08, 0.16, 0.012)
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

  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    stale = true
  }
  resize()

  return {
    resize,
    aimed: () => pointed,
    setBrush: (type) => {
      for (const m of ghost.material) m.dispose()
      ghost.material = materials[type].map((m) => ghostly(m))
      stale = true
    },
    setWorld: (next, edge) => {
      world = next
      size = edge
      yard.scale.setScalar(edge)
      const cells: number[][] = BLOCKS.map(() => [])
      world.forEach((type, key) => cells[type].push(key))
      cells.forEach((keys, type) => {
        let mesh = meshes[type]
        if (mesh && mesh.instanceMatrix.count < keys.length) {
          yard.remove(mesh)
          mesh.dispose()
          mesh = null
        }
        if (!mesh && keys.length) {
          mesh = new THREE.InstancedMesh(box, materials[type], Math.max(64, keys.length * 2))
          mesh.frustumCulled = false
          mesh.castShadow = type !== kind('glass')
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
      stale = true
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
            phone: new THREE.Mesh(body, new THREE.MeshBasicMaterial({ color })),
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
      if (!stale && !moving && !maybe && drawn && same(drawn, frame)) return
      const fresh = stale
      stale = false
      drawn = frame
      scene.visible = !!eye
      if (eye) {
        const { p, R } = eye
        camera.matrix.set(R[0], R[1], R[2], p[0], R[3], R[4], R[5], p[1], R[6], R[7], R[8], p[2], 0, 0, 0, 1)
        camera.matrixWorldNeedsUpdate = true
        const near = 0.03
        const far = 200
        camera.projectionMatrix.set(lens.x, 0, lens.cx, 0, 0, lens.y, lens.cy, 0, 0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near), 0, 0, -1, 0)
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()

        // The crosshair is the middle of the screen, which need not be the middle of the lens.
        const ahead: [number, number, number] = [lens.cx / lens.x, lens.cy / lens.y, -1]
        const dir = [0, 1, 2].map((i) => R[i * 3] * ahead[0] + R[i * 3 + 1] * ahead[1] + R[i * 3 + 2] * ahead[2]) as [number, number, number]
        let next = aim(world, [p[0] / size, p[1] / size, p[2] / size], dir, Math.min(REACH_BLOCKS, REACH_METRES / size))
        // Never wall the player in: no block where the phone is.
        const at = next?.place
        if (next && at && Math.abs(p[0] / size - at[0]) < 0.62 && Math.abs(p[2] / size - at[2]) < 0.62 && Math.abs(p[1] / size - at[1] - 0.5) < 0.62) next = { ...next, place: null }
        const id = `${next?.hit}|${next?.place}`
        if (fresh || id === `${pointed?.hit}|${pointed?.place}`) {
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
      }
      const at = pointed?.place
      ghost.visible = outline.visible = !!at && steady
      if (at) {
        ghost.position.set(at[0], at[1] + 0.5, at[2])
        outline.position.copy(ghost.position)
      }
      const hit = pointed?.hit
      target.visible = !!hit
      if (hit) target.position.set(hit[0], hit[1] + 0.5, hit[2])
      grid.visible = !!at && !hit
      if (at) grid.position.set(at[0], 0.004, at[2])
      renderer.render(scene, camera)
    },
    dispose: () => {
      Array.from(others).forEach(([id, o]) => gone(id, o))
      body.dispose()
      for (const mesh of meshes) mesh?.dispose()
      for (const m of [...materials.flat(), ...ghost.material]) m.dispose()
      for (const t of textures) t.dispose()
      for (const o of [floor, sheet, outline, target]) o.material.dispose()
      for (const g of [box, edges, floor.geometry, sheet.geometry]) g.dispose()
      grid.dispose()
      sun.dispose()
      renderer.dispose()
    },
  }
}

interface Other {
  name: string
  phone: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>
  label: THREE.Sprite
  frame: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>
  goal: THREE.Vector3
  turn: THREE.Quaternion
}

/** A name that shows through walls: finding each other matters more than hiding. */
function nameTag(name: string, color: string): THREE.Sprite {
  const image = document.createElement('canvas')
  image.width = 256
  image.height = 64
  const g = image.getContext('2d')
  if (g) {
    g.font = '600 34px Inter, system-ui, sans-serif'
    const w = Math.min(252, g.measureText(name).width + 36)
    g.fillStyle = color
    g.beginPath()
    g.roundRect(128 - w / 2, 4, w, 56, 28)
    g.fill()
    g.fillStyle = '#08080E'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(name, 128, 34, 224)
  }
  const map = new THREE.CanvasTexture(image)
  map.colorSpace = THREE.SRGBColorSpace
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }))
  label.renderOrder = 10
  return label
}

/** Seen from the same place, give or take what nobody can see. */
function same(a: Frame, b: Frame): boolean {
  if (!a.eye || !b.eye) return a.eye === b.eye
  const { eye } = b
  return a.steady === b.steady && a.lens.x === b.lens.x && a.lens.y === b.lens.y && a.lens.cx === b.lens.cx && a.lens.cy === b.lens.cy
    && a.eye.p.every((v, i) => Math.abs(v - eye.p[i]) < 1e-4) && a.eye.R.every((v, i) => Math.abs(v - eye.R[i]) < 1e-4)
}
