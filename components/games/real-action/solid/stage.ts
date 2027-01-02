// Real Action — the 3D picture, for a laptop on HDMI: toys with real light and shadow. Words and numbers are the same
// as in the light picture and lie on a second canvas on top.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { place, type Flyer } from '@/lib/games/real-action/birds'
import type { Player, Show } from '@/lib/games/real-action/show'
import { drawHud } from '../hud'
import { clamp, FACES, groundOf, isTall, moodOf, panels, pop, row, sheet, shotOf, skyBox, unitOf, type Shot, type Spot, type Stage, type View } from '../look'
import { Figure, idle } from './figure'
import { Flock, type Model } from './flock'
import { PaperSet } from './paper-set'
import { Fair } from './fair'
import { Road } from './road'

const HALL = '#5B2BC4'
/** Where it looks, from how far, and how much from the side (radians: across, above). */
interface Look { at: THREE.Vector3; far: number; yaw: number; up: number }
const look = (x: number, y: number, far: number, yaw: number, up: number): Look => ({ at: new THREE.Vector3(x, y, 0), far, yaw, up })
const SHOTS: Record<Shot, Look> = {
  wide: look(2.55, 3.35, 18, 0.36, 0.14),
  roll: look(2.7, 3.5, 12.5, 0.24, 0.12),
  box: look(4.85, 5.1, 8.4, -0.35, 0.04),
  measure: look(2.15, 3.35, 9.2, 0.06, 0.06),
  result: look(1.5, 3, 16, 0.5, 0.1),
}

export class SolidStage implements Stage {
  private renderer: THREE.WebGLRenderer
  private gl: HTMLCanvasElement
  private hud: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private view: View = { w: 1920, h: 1080 }
  private last = 0
  private sharp = 1
  private slow = 0
  private env: THREE.Texture

  private papers = new THREE.Scene()
  private sun: THREE.DirectionalLight
  private lens = new THREE.PerspectiveCamera(30, 1, 2, 120)
  private sets = new Map<string, PaperSet>()
  private cams = new Map<string, Look & { shot: Shot }>()

  private hall = new THREE.Scene()
  private hallLens = new THREE.PerspectiveCamera(22, 1, 1, 200)
  private people = new Map<string, Figure>()
  private confetti: THREE.InstancedMesh

  private road = new Road()
  private fair = new Fair()

  private air = new THREE.Scene()
  private airLens = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 100)
  private flock = new Flock()
  private shown: readonly Flyer[] | 'try' | null = null
  private models: { f: Flyer; m: Model }[] = []
  private clouds: THREE.Group[] = []
  private own: { dispose(): void }[] = []

  constructor(host: HTMLElement, private lost: () => void) {
    this.gl = sheet(host)
    this.hud = sheet(host)
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, powerPreference: 'high-performance' })
    } catch (e) {
      this.gl.remove()
      this.hud.remove()
      throw e
    }
    const ctx = this.hud.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    this.ctx = ctx
    this.gl.addEventListener('webglcontextlost', this.lost)
    const { renderer } = this
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.autoClear = false
    const maker = new THREE.PMREMGenerator(renderer)
    this.env = maker.fromScene(new RoomEnvironment(), 0.04).texture
    maker.dispose()
    const keep = <T extends { dispose(): void }>(x: T): T => { this.own.push(x); return x }

    const light = (scene: THREE.Scene, size: number, at: [number, number, number]) => {
      scene.environment = this.env
      scene.environmentIntensity = 0.3
      scene.add(new THREE.HemisphereLight('#FFFFFF', '#C9B8A8', 0.85))
      const sun = new THREE.DirectionalLight('#FFF6E8', 1.75)
      sun.position.set(...at)
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      sun.shadow.radius = 5
      sun.shadow.normalBias = 0.03
      const c = sun.shadow.camera
      c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 60
      scene.add(sun, sun.target)
      return sun
    }
    this.sun = light(this.papers, 8, [-5, 13, 9])
    this.sun.target.position.set(2, 2.5, 0)

    const noon = light(this.road.scene, 17, [-7, 20, 13])
    noon.shadow.camera.far = 80
    light(this.fair.scene, 13, [4, 18, 16]).target.position.set(9, 4, 0)

    this.hall.background = new THREE.Color(HALL)
    this.hall.fog = new THREE.Fog(HALL, 34, 75)
    light(this.hall, 13, [4, 16, 14]).target.position.set(9, 3, 0)
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(300, 120)), keep(new THREE.MeshStandardMaterial({ color: '#7A45E0', roughness: 0.75 })))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    floor.name = 'floor'
    this.hall.add(floor)
    this.confetti = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.2, 0.11)), keep(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5 })), 160)
    this.confetti.frustumCulled = false
    const colours = [...FACES.map((f) => f.main), '#FFD34D'].map((c) => new THREE.Color(c))
    for (let i = 0; i < 160; i++) this.confetti.setColorAt(i, colours[i % colours.length])
    this.hall.add(this.confetti)

    light(this.air, 1, [-4, 20, 16]).castShadow = false
    const g = document.createElement('canvas')
    g.width = 4; g.height = 256
    const paint = g.getContext('2d')
    if (paint) {
      const fade = paint.createLinearGradient(0, 0, 0, 256)
      fade.addColorStop(0, '#7CC8F8'); fade.addColorStop(1, '#E6F7FF')
      paint.fillStyle = fade
      paint.fillRect(0, 0, 4, 256)
    }
    const blue = keep(new THREE.CanvasTexture(g))
    blue.colorSpace = THREE.SRGBColorSpace
    this.air.background = blue
    const puff = keep(new THREE.SphereGeometry(1, 28, 20)), cotton = keep(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 1, emissive: '#DDEEFB', emissiveIntensity: 0.45 }))
    for (let i = 0; i < 4; i++) {
      const cloud = new THREE.Group()
      for (const [x, y, r] of [[-1.1, 0, 0.7], [-0.35, 0.3, 0.95], [0.6, 0.15, 0.85], [1.35, -0.05, 0.6]]) { const b = new THREE.Mesh(puff, cotton); b.position.set(x, y, 0); b.scale.set(r, r * 0.8, r); cloud.add(b) }
      cloud.position.z = -30
      this.clouds.push(cloud)
      this.air.add(cloud)
    }
    this.resize()
  }

  resize() {
    const { innerWidth: w, innerHeight: h } = window
    const ratio = Math.min(window.devicePixelRatio || 1, 2) * this.sharp
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    const crisp = Math.min(window.devicePixelRatio || 1, 2)
    this.hud.width = Math.round(w * crisp)
    this.hud.height = Math.round(h * crisp)
  }

  close() {
    this.gl.removeEventListener('webglcontextlost', this.lost)
    for (const s of Array.from(this.sets.values())) s.close()
    for (const f of Array.from(this.people.values())) f.close()
    this.flock.close()
    this.road.close()
    this.fair.close()
    for (const o of this.own) o.dispose()
    this.confetti.dispose()
    this.env.dispose()
    this.renderer.dispose()
    this.gl.remove()
    this.hud.remove()
  }

  draw(show: Show, now: number) {
    const frame = this.last ? now - this.last : 16
    this.last = now
    this.slow = clamp(this.slow + (frame > 26 && frame < 400 ? 1 : -0.5), 0, 90)
    if (this.slow >= 85 && this.sharp > 0.6) {
      this.sharp *= 0.8
      this.slow = 0
      this.resize()
    }
    const k = unitOf(this.hud.width, this.hud.height)
    this.view = { w: this.hud.width / k, h: this.hud.height / k }
    const { renderer } = this
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight)
    renderer.clear()
    let spots: Spot[] | undefined
    if (show.phase === 'lobby' || show.phase === 'board') this.drawHall(show, now)
    else if (show.game === 'quan-giay') this.drawPapers(show, now, Math.min(0.1, frame / 1000))
    else if (show.game === 'den-do') spots = this.road.draw(renderer, show, now, this.view)
    else if (show.game === 'dap-nieu') this.fair.draw(renderer, show, now, this.view)
    else this.drawAir(show, now)
    this.ctx.setTransform(1, 0, 0, 1, 0, 0)
    this.ctx.clearRect(0, 0, this.hud.width, this.hud.height)
    this.ctx.setTransform(k, 0, 0, k, 0, 0)
    drawHud(this.ctx, show, now, this.view, spots)
  }

  /** One thing per player, made when they come and thrown away when they leave. */
  private cast<T extends { close(): void }>(all: Map<string, T>, people: readonly Player[], fits: (t: T, p: Player) => boolean, make: (p: Player) => T, drop: (t: T) => void) {
    for (const [id, t] of Array.from(all)) {
      const p = people.find((q) => q.id === id)
      if (p && fits(t, p)) continue
      drop(t)
      t.close()
      all.delete(id)
    }
    for (const p of people) if (!all.has(p.id)) all.set(p.id, make(p))
  }

  private drawHall(show: Show, now: number) {
    const { w, h } = this.view
    const spots = row(show, this.view)
    this.cast(this.people, spots.map((s) => s.p), (f, p) => f.who === p.face, (p) => { const f = new Figure(p.face); this.hall.add(f.group); return f }, (f) => this.hall.remove(f.group))
    const ground = (h - groundOf(show, this.view)) / 100
    for (const { p, x, scale } of spots) {
      const f = this.people.get(p.id)
      if (!f) continue
      f.group.position.set(x / 100, ground, 0)
      f.group.scale.setScalar(scale * (show.here(p) ? 1 : 0.8))
      idle(f, now / 1000, moodOf(p, show, now))
    }
    const floor = this.hall.getObjectByName('floor')
    if (floor) floor.position.y = ground
    this.confetti.visible = show.phase === 'board'
    if (this.confetti.visible) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1)
      const t = (now - show.since) / 1000
      for (let i = 0; i < 160; i++) {
        const r = (Math.sin(i * 127.1) * 43758.5) % 1, s = Math.abs(r)
        const fall = (t * (1.3 + s) + s * 12) % (h / 100 + 2.2)
        e.set(t * (2 + s * 3) + i, t * 2 + i, 0)
        m.compose(new THREE.Vector3((((i * 0.618) % 1) * w) / 100 + Math.sin(t * 2 + i) * 0.3, h / 100 + 0.7 - fall, -3 + (i % 7)), q.setFromEuler(e), one)
        this.confetti.setMatrixAt(i, m)
      }
      this.confetti.instanceMatrix.needsUpdate = true
    }
    // Chosen so that the plane z = 0 is exactly the screen of the flat picture.
    const lens = this.hallLens
    lens.aspect = w / h
    const away = h / 200 / Math.tan(THREE.MathUtils.degToRad(lens.fov / 2))
    lens.position.set(w / 200, h / 200, away)
    this.hall.fog = new THREE.Fog(HALL, away + 6, away + 47)
    lens.lookAt(w / 200, h / 200, 0)
    lens.updateProjectionMatrix()
    this.renderer.render(this.hall, lens)
  }

  private drawPapers(show: Show, now: number, dt: number) {
    const racers = show.racers
    this.cast(this.sets, racers, (s, p) => s.face === p.face, (p) => { const s = new PaperSet(p.face); this.papers.add(s.group); return s }, (s) => this.papers.remove(s.group))
    const { renderer, lens, view } = this
    const k = window.innerHeight / view.h
    renderer.setScissorTest(true)
    panels(racers.length, view).forEach((b, i) => {
      const p = racers[i]
      const set = this.sets.get(p.id)
      if (!set) return
      for (const s of Array.from(this.sets.values())) s.group.visible = s === set
      set.update(p, show, now)
      const back = FACES[p.face].back
      this.papers.background = new THREE.Color(back)
      // The floor melts into the background.
      this.papers.fog = new THREE.Fog(back, 15, 34)
      const cam = this.camera(p, show, now, dt, b.w / b.h < 0.75)
      // Narrow panels look from further away, so that the same things fit in.
      lens.aspect = b.w / b.h
      const far = cam.far * Math.max(1, 0.88 / lens.aspect)
      lens.position.set(cam.at.x + Math.sin(cam.yaw) * Math.cos(cam.up) * far, cam.at.y + Math.sin(cam.up) * far, Math.cos(cam.yaw) * Math.cos(cam.up) * far)
      this.papers.fog.near = far + 2
      this.papers.fog.far = far + 22
      lens.lookAt(cam.at)
      lens.updateProjectionMatrix()
      const x = b.x * k, y = (view.h - b.y - b.h) * k
      renderer.setViewport(x, y, b.w * k, b.h * k)
      renderer.setScissor(x, y, b.w * k, b.h * k)
      renderer.clear()
      renderer.render(this.papers, lens)
    })
    renderer.setScissorTest(false)
  }

  private camera(p: Player, show: Show, now: number, dt: number, narrow: boolean): Look {
    const asked = shotOf(p, show, now)
    // Three side by side: closer would cut the animal off.
    const shot = narrow && asked === 'roll' ? 'wide' : asked
    const to = SHOTS[shot]
    let cam = this.cams.get(p.id)
    if (!cam || (shot === 'measure' && cam.shot !== 'measure') || show.phase === 'try') this.cams.set(p.id, cam = { ...to, at: to.at.clone(), shot })
    const s = 1 - Math.exp(-dt * 3.5)
    cam.at.lerp(to.at, s)
    cam.far += (to.far - cam.far) * s
    cam.yaw += (to.yaw - cam.yaw) * s
    cam.up += (to.up - cam.up) * s
    cam.shot = shot
    return cam
  }

  private drawAir(show: Show, now: number) {
    const { w, h } = this.view
    const trying = show.phase === 'try'
    const want = trying ? 'try' : show.flyers
    if (this.shown !== want) {
      this.shown = want
      for (const { m } of this.models) this.air.remove(m.group)
      const list: readonly Flyer[] = trying ? ([0, 1, 2] as const).map((tint) => ({ kind: 'bird', tint, side: 1, x: 0, y: 0, size: 1, phase: tint, roam: 0 })) : show.flyers
      this.models = list.map((f) => { const m = this.flock.make(f); this.air.add(m.group); return { f, m } })
    }
    const box = skyBox(this.view)
    const t = (show.phase === 'reveal' ? show.since - show.startAt : now - show.startAt) / 1000
    this.models.forEach(({ f, m }, i) => {
      m.group.visible = show.phase !== 'count'
      const at = place(f, t)
      const spot = trying ? { x: w / 2 + (i - 1) * (isTall(this.view) ? 300 : 360), y: h / 2 - 40 + Math.sin(now / 500 + i) * 12 } : box.at(at.x, at.y)
      m.group.position.set(spot.x / 100, (h - spot.y) / 100, -i * 0.5)
      m.group.scale.setScalar(((trying ? (isTall(this.view) ? 220 : 270) : f.size * box.unit) / 100) * (trying ? 1 : pop(t * 4)))
      // Turned a little towards us; those that look left are turned right round.
      if (f.kind === 'bird' || f.kind === 'plane') m.group.rotation.set(f.kind === 'plane' ? 0.5 : 0.32, f.side === 1 ? -0.42 : Math.PI + 0.42, 0)
      else m.group.rotation.set(0.15, Math.sin(now / 900 + f.phase) * 0.4, f.side * 0.1)
      m.flap(Math.sin((now / 1000) * 9 + f.phase * 3))
    })
    this.clouds.forEach((c, i) => c.position.set((((i * 0.29 + now / 400000) % 1.2 - 0.1) * w) / 100, (h - 230 - ((i * 173) % 430)) / 100, -30))
    const lens = this.airLens
    lens.right = w / 100
    lens.top = h / 100
    lens.position.z = 20
    lens.updateProjectionMatrix()
    this.renderer.render(this.air, lens)
  }
}
