// What is drawn over the camera picture: blocks, their shadow on the real floor, and the block about to be placed.
import * as THREE from 'three'
import type { Frame } from '@/lib/games/ar/engine'
import { aim, BLOCKS, cellOf, kind, type Aim, type World } from '@/lib/games/ar/world'
import { blockSkins } from './textures'

/** Metres, and blocks: how far away one can build. */
const REACH_METRES = 14
const REACH_BLOCKS = 30

export interface SceneView {
  setWorld(world: World, size: number): void
  setBrush(type: number): void
  render(frame: Frame): void
  /** What the middle of the screen points at, as of the last frame. */
  aimed(): Aim | null
  resize(): void
  dispose(): void
}

export function createScene(canvas: HTMLCanvasElement): SceneView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // The sun never moves: shadows only change when a block does.
  renderer.shadowMap.autoUpdate = false

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a890, 1.9))
  const sun = new THREE.DirectionalLight(0xfff2dc, 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.002
  sun.shadow.normalBias = 0.02
  scene.add(sun, sun.target)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.34 }))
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
  const box = new THREE.BoxGeometry(1, 1, 1)
  const textures: THREE.Texture[] = []
  const materials = blockSkins().map((skin, type) => {
    const clear = type === kind('glass')
    const make = (image: HTMLCanvasElement) => {
      const map = new THREE.CanvasTexture(image)
      map.colorSpace = THREE.SRGBColorSpace
      map.magFilter = THREE.NearestFilter
      map.anisotropy = 4
      textures.push(map)
      const glow = type === kind('lamp')
      return new THREE.MeshLambertMaterial({ map, transparent: clear, depthWrite: !clear, ...(glow && { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.7 }) })
    }
    const side = make(skin.side)
    return [side, side, make(skin.top), make(skin.bottom), side, side]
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

  let world: World = new Map()
  let size = 0.5
  let pointed: Aim | null = null

  function ghostly(m: THREE.MeshLambertMaterial) {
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
    renderer.shadowMap.needsUpdate = true
  }

  const resize = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    renderer.setPixelRatio(ratio)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  resize()

  return {
    resize,
    aimed: () => pointed,
    setBrush: (type) => {
      for (const m of ghost.material) m.dispose()
      ghost.material = materials[type].map((m) => ghostly(m))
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
          mesh.receiveShadow = true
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
    },
    render: ({ eye, lens, steady }) => {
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
        pointed = aim(world, [p[0] / size, p[1] / size, p[2] / size], dir, Math.min(REACH_BLOCKS, REACH_METRES / size))
        // Never wall the player in: no block where the phone is.
        const at = pointed?.place
        if (pointed && at && Math.abs(p[0] / size - at[0]) < 0.62 && Math.abs(p[2] / size - at[2]) < 0.62 && Math.abs(p[1] / size - at[1] - 0.5) < 0.62) pointed = { ...pointed, place: null }
      } else pointed = null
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
