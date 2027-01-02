// Real Action, 3D picture — birds and what is not a bird, each one unit long and looking along +x.
import * as THREE from 'three'
import type { Flyer } from '@/lib/games/real-action/birds'

const TINTS = [['#353A5C', '#4C5380'], ['#8A5A3A', '#B5805A'], ['#DB3A41', '#F26D70']] as const

export interface Model { group: THREE.Group; /** −1…1. */ flap(k: number): void }

export class Flock {
  private own: { dispose(): void }[] = []
  private ball = this.keep(new THREE.SphereGeometry(1, 28, 20))
  private beak = this.keep(new THREE.ConeGeometry(0.06, 0.17, 20))
  private tail: THREE.BufferGeometry
  private wing: THREE.BufferGeometry
  private orange = this.paint('#F5A623')
  private white = this.paint('#FFFFFF')
  private black = this.paint('#14141F')
  private skins = TINTS.map(([a, b]) => [this.paint(a), this.paint(b)] as const)
  private red = this.paint('#E23B3B', 0.2)
  private stem = this.paint('#6B4226')
  private leaf = this.paint('#4CAF50')
  private violet = this.paint('#8B5CF6')
  private rose = this.paint('#F9A8D4')
  private appleShape = this.keep(new THREE.LatheGeometry(new THREE.SplineCurve([[0, -0.3], [0.13, -0.36], [0.32, -0.2], [0.4, 0.04], [0.32, 0.25], [0.13, 0.27], [0, 0.19]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36), 36))
  private stick = this.keep(new THREE.CylinderGeometry(0.022, 0.03, 0.24, 8))
  private paper: THREE.BufferGeometry

  constructor() {
    const flat = (points: [number, number][], thick: number) => {
      const shape = new THREE.Shape()
      shape.moveTo(...points[0])
      shape.splineThru(points.slice(1).map(([x, y]) => new THREE.Vector2(x, y)))
      return this.keep(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 20 }))
    }
    // In the x–y plane, root along x; turned flat when it is mounted.
    this.wing = flat([[0.15, 0], [0.1, 0.24], [-0.12, 0.44], [-0.24, 0.4], [-0.2, 0.18], [-0.16, 0], [0.15, 0]], 0.02)
    this.tail = flat([[0.08, 0.03], [-0.24, 0.12], [-0.27, 0], [-0.24, -0.12], [0.08, -0.03], [0.08, 0.03]], 0.02)
    const g = this.paper = this.keep(new THREE.BufferGeometry())
    const nose = [0.5, 0, 0], left = [-0.45, 0.09, 0.36], right = [-0.45, 0.09, -0.36], foldL = [-0.45, 0.06, 0.05], foldR = [-0.45, 0.06, -0.05], keel = [-0.36, -0.2, 0]
    g.setAttribute('position', new THREE.Float32BufferAttribute([nose, left, foldL, nose, foldR, right, nose, foldL, keel, nose, keel, foldR].flat(), 3))
    g.computeVertexNormals()
  }

  private keep<T extends { dispose(): void }>(x: T): T { this.own.push(x); return x }
  private paint(color: string, roughness = 0.45) { return this.keep(new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.3, side: THREE.DoubleSide })) }

  make({ kind, tint }: Pick<Flyer, 'kind' | 'tint'>): Model {
    const group = new THREE.Group()
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
      const mesh = new THREE.Mesh(g, m)
      mesh.position.set(x, y, z)
      mesh.scale.set(sx, sy, sz)
      group.add(mesh)
      return mesh
    }
    if (kind === 'apple') {
      add(this.appleShape, this.red)
      add(this.stick, this.stem, 0.02, 0.28, 0).rotation.z = -0.25
      add(this.ball, this.leaf, 0.14, 0.33, 0, 0.13, 0.025, 0.07).rotation.z = 0.35
      return { group, flap: () => undefined }
    }
    if (kind === 'plane') {
      add(this.paper, this.white)
      group.rotation.x = 0.35
      return { group, flap: () => undefined }
    }
    if (kind === 'butterfly') {
      // Looks at us, so that the wings open and close to the sides.
      add(this.ball, this.black, 0, 0, 0, 0.045, 0.24, 0.045)
      const sides = ([1, -1] as const).map((s) => {
        const side = new THREE.Group()
        for (const [m, y, r, w] of [[this.violet, 0.15, 0.23, 0.24], [this.rose, -0.17, 0.17, 0.17]] as const) {
          const wing = new THREE.Mesh(this.ball, m)
          wing.position.set(s * w, y, 0)
          wing.scale.set(w, r, 0.015)
          side.add(wing)
        }
        group.add(side)
        return { s, side }
      })
      return { group, flap: (k) => { for (const { s, side } of sides) side.rotation.y = -s * (0.35 + 0.35 * k) } }
    }
    const [body, light] = this.skins[tint]
    add(this.ball, body, -0.02, 0, 0, 0.28, 0.17, 0.17).rotation.z = 0.12
    add(this.ball, body, 0.24, 0.12, 0, 0.145)
    add(this.ball, light, 0.06, -0.04, 0, 0.2, 0.13, 0.155)
    add(this.beak, this.orange, 0.42, 0.11, 0).rotation.z = -Math.PI / 2
    for (const s of [1, -1]) { add(this.ball, this.white, 0.305, 0.16, s * 0.105, 0.042); add(this.ball, this.black, 0.322, 0.163, s * 0.132, 0.024) }
    const tail = add(this.tail, body, -0.23, 0.02, 0)
    tail.rotation.set(Math.PI / 2, 0.12, 0)
    const wings = ([1, -1] as const).map((s) => {
      const hinge = new THREE.Group()
      hinge.position.set(0, 0.07, s * 0.1)
      const wing = new THREE.Mesh(this.wing, light)
      wing.rotation.x = (s * Math.PI) / 2
      hinge.add(wing)
      group.add(hinge)
      return { s, hinge }
    })
    return { group, flap: (k) => { for (const { s, hinge } of wings) hinge.rotation.x = -s * (0.35 + 0.65 * k) } }
  }

  close() { for (const o of this.own) o.dispose() }
}
