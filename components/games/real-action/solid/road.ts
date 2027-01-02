// Real Action, 3D picture — Đèn Xanh Đèn Đỏ: a meadow with one lane each, seen from the side and a little from above.
import * as THREE from 'three'
import type { Player, Show } from '@/lib/games/real-action/show'
import { AIR, calmly, clamp, FACES, isTall, moodOf, oops, type Spot, type View } from '../look'
import { Figure, idle } from './figure'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export class Road {
  readonly scene = new THREE.Scene()
  private lens = new THREE.PerspectiveCamera(30, 1, 2, 200)
  private own: { dispose(): void }[] = []
  private runners = new Map<string, { f: Figure; lane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> }>()
  private strip: THREE.PlaneGeometry
  private finish: THREE.Mesh
  private arch = new THREE.Group()
  private air = new THREE.Color(AIR.xanh[1])

  constructor() {
    const keep = <T extends { dispose(): void }>(x: T): T => { this.own.push(x); return x }
    this.scene.background = this.air
    this.scene.fog = new THREE.Fog(this.air, 60, 130)
    const flat = (m: THREE.Mesh, y: number) => { m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; this.scene.add(m); return m }
    flat(new THREE.Mesh(keep(new THREE.PlaneGeometry(400, 400)), keep(new THREE.MeshStandardMaterial({ color: '#7CC486', roughness: 1 }))), 0)
    this.strip = keep(new THREE.PlaneGeometry(1, 1))
    const c = document.createElement('canvas')
    c.width = 32; c.height = 256
    const g = c.getContext('2d')
    if (g) for (let y = 0; y < 16; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#FFFFFF' : '#1B1B28'; g.fillRect(x * 16, y * 16, 16, 16) }
    const check = keep(new THREE.CanvasTexture(c))
    check.colorSpace = THREE.SRGBColorSpace
    check.magFilter = THREE.NearestFilter
    this.finish = flat(new THREE.Mesh(this.strip, keep(new THREE.MeshStandardMaterial({ map: check, roughness: 0.9 }))), 0.03)
    const post = keep(new THREE.CylinderGeometry(0.16, 0.16, 6.4, 24)), purple = keep(new THREE.MeshPhysicalMaterial({ color: '#7C3AED', roughness: 0.35, clearcoat: 0.6 }))
    const banner = new THREE.Mesh(keep(new THREE.BoxGeometry(0.18, 1, 1)), keep(new THREE.MeshStandardMaterial({ map: check, roughness: 0.8 })))
    banner.name = 'banner'
    banner.position.y = 5.9
    for (const s of [1, -1]) { const m = new THREE.Mesh(post, purple); m.position.y = 3.2; m.name = s === 1 ? 'near' : 'far'; m.castShadow = true; this.arch.add(m) }
    banner.castShadow = true
    this.arch.add(banner)
    this.scene.add(this.arch)
  }

  /** Draws it, and says where on the screen everybody is. */
  draw(renderer: THREE.WebGLRenderer, show: Show, now: number, view: View): Spot[] {
    const racers = show.racers, tall = isTall(view), n = racers.length
    for (const [id, r] of Array.from(this.runners)) {
      const p = racers.find((q) => q.id === id)
      if (p?.face === r.f.who) continue
      this.scene.remove(r.f.group, r.lane)
      r.f.close()
      r.lane.material.dispose()
      this.runners.delete(id)
    }
    // Half the way, and from one lane to the next.
    const half = tall ? 2.7 : 7.2, gap = tall ? 4.4 : n > 2 ? 3.3 : 4.6
    const zOf = (i: number) => (i - (n - 1) / 2) * gap
    const t = now / 1000
    const air = AIR[show.phase === 'play' ? show.light.light : 'xanh']
    this.air.lerp(new THREE.Color(air[show.phase === 'play' && show.light.light !== 'xanh' ? 0 : 1]), 0.18)

    racers.forEach((p, i) => {
      let r = this.runners.get(p.id)
      if (!r) {
        r = { f: new Figure(p.face), lane: new THREE.Mesh(this.strip, new THREE.MeshStandardMaterial({ color: FACES[p.face].floor, roughness: 0.95 })) }
        r.lane.rotation.x = -Math.PI / 2
        r.lane.receiveShadow = true
        this.scene.add(r.f.group, r.lane)
        this.runners.set(p.id, r)
      }
      r.lane.position.set(0, 0.015, zOf(i))
      r.lane.scale.set(half * 2 + 60, gap * 0.92, 1)
      this.pose(r.f, p, show, now, t)
      r.f.group.position.set(this.x(p, show, half) + (oops(p, show, now) && !calmly() ? Math.sin(t * 50) * 0.05 : 0), 0, zOf(i))
    })
    const deep = gap * n
    this.finish.position.set(half + 1.25, 0.03, 0)
    this.finish.scale.set(0.9, deep, 1)
    this.arch.position.x = half + 1.25
    const at = (name: string) => this.arch.getObjectByName(name)
    at('near')?.position.setZ(deep / 2)
    at('far')?.position.setZ(-deep / 2)
    at('banner')?.scale.set(1, 1, deep)

    const lens = this.lens
    lens.aspect = view.w / view.h
    const side = Math.tan(THREE.MathUtils.degToRad(lens.fov / 2)) * lens.aspect
    const away = Math.max(tall ? 34 : 21 + n * 1.2, (half + 2.1) / side + deep / 2)
    lens.position.set(0, away * (tall ? 0.52 : 0.44), away)
    lens.lookAt(0, tall ? 2.6 : 3.1, 0)
    lens.updateProjectionMatrix()
    lens.updateMatrixWorld()
    renderer.render(this.scene, lens)
    const onScreen = (p: THREE.Vector3) => { p.project(lens); return { x: ((p.x + 1) / 2) * view.w, y: ((1 - p.y) / 2) * view.h } }
    return racers.map((p, i) => {
      const x = this.x(p, show, half), feet = onScreen(v(x, 0, zOf(i))), head = onScreen(v(x, 4.4, zOf(i)))
      return { ...feet, scale: (feet.y - head.y) / 440 }
    })
  }

  private x(p: Player, show: Show, half: number) { return -half + half * 2 * (show.phase === 'try' ? 0 : clamp(p.shown / show.goal)) }

  private pose(f: Figure, p: Player, show: Show, now: number, t: number) {
    const sorry = oops(p, show, now), mood = sorry ? 'sad' : moodOf(p, show, now)
    f.group.scale.setScalar(show.here(p) ? 1 : 0.8)
    if (mood === 'happy' || (mood === 'sad' && !sorry)) return idle(f, t, mood)
    const going = !sorry && p.speed > 0.4, beat = p.shown * Math.PI, swing = going ? Math.sin(beat) : 0
    f.pose({
      mood, blink: (t * 0.9 + p.face) % 3.3 < 0.12, hop: going ? Math.abs(Math.cos(beat)) * 0.45 : 0, lean: going ? 0.2 : 0, lookY: sorry ? 0.8 : 0,
      left: v(0.95, 1.5 + Math.max(0, swing) * 0.5, 0.35 + swing * 0.9), right: v(-0.95, 1.5 + Math.max(0, -swing) * 0.5, 0.35 - swing * 0.9),
    })
    f.group.rotation.y = 1.05
  }

  close() {
    for (const r of Array.from(this.runners.values())) { r.f.close(); r.lane.material.dispose() }
    for (const o of this.own) o.dispose()
  }
}
