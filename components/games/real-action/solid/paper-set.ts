// Real Action, 3D picture — one player's Quấn Giấy: the animal, the roll around its arms, the strip and the holder.
// Lies exactly over the flat picture: x and y are its units divided by 100, the floor is y = 0.
import * as THREE from 'three'
import type { Player, Show } from '@/lib/games/real-action/show'
import { fullness } from '../hud'
import { amountOf, armAngle, ease, FACES, layer, moodOf, PAPER, WHISTLE } from '../look'
import { Figure } from './figure'

const ROLL = new THREE.Vector3(2.05, 2.75, 0)
const HOLDER = new THREE.Vector3(5.2, 5.7, 0)
const WIDE = 0.62
const CORE = 0.4
const outer = (amount: number) => CORE + 0.16 + amount * 1.28
/** The animal stands a little turned towards us. */
const TURN = 1.05

/** Faint quilting and torn-off edges. */
function paperTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  if (g) {
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 256, 256)
    g.strokeStyle = 'rgba(90,110,150,0.13)'; g.lineWidth = 3
    for (let i = -256; i < 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.moveTo(i + 256, 0); g.lineTo(i, 256); g.stroke() }
    g.strokeStyle = 'rgba(70,90,130,0.55)'; g.lineWidth = 4; g.setLineDash([12, 9]); g.beginPath(); g.moveTo(2, 0); g.lineTo(2, 256); g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
function spiralTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')
  if (g) {
    g.translate(256, 256)
    g.strokeStyle = 'rgba(60,80,120,0.35)'; g.lineWidth = 3
    g.beginPath()
    for (let a = 0; a < Math.PI * 2 * 14; a += 0.08) { const r = 60 + (a / (Math.PI * 28)) * 192; g.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
    g.stroke()
    g.lineWidth = 5
    for (let i = 0; i < 3; i++) { g.rotate((Math.PI * 2) / 3); g.beginPath(); g.moveTo(60, 0); g.lineTo(254, 0); g.stroke() }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export class PaperSet {
  readonly group = new THREE.Group()
  private own: { dispose(): void }[] = []
  private figure: Figure
  private roll = new THREE.Group()
  private skin: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>
  private layers: THREE.Mesh[] = []
  private marks: THREE.Mesh
  private strip: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  private left: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>
  private ruler = new THREE.Group()
  private arrow = new THREE.Group()
  private paint: Record<string, THREE.Color> = {}

  constructor(readonly face: number) {
    const c = FACES[face]
    const keep = <T extends { dispose(): void }>(x: T): T => { this.own.push(x); return x }
    const mesh = <G extends THREE.BufferGeometry, M extends THREE.Material>(g: G, m: M, to: THREE.Object3D = this.group) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; to.add(x); return x }
    for (const p of PAPER) this.paint[p.colour] = new THREE.Color(p.colour)

    this.figure = new Figure(face)
    this.figure.group.rotation.y = TURN
    this.group.add(this.figure.group)

    const ground = mesh(keep(new THREE.CircleGeometry(40, 48)), keep(new THREE.MeshStandardMaterial({ color: c.floor, roughness: 0.9 })))
    ground.rotation.x = -Math.PI / 2
    ground.castShadow = false

    // The roll lies along z: its end looks at us.
    const quilt = keep(paperTexture())
    const around = keep(quilt.clone())
    around.repeat.set(6, 1)
    this.roll.position.copy(ROLL)
    this.group.add(this.roll)
    this.skin = mesh(keep(new THREE.CylinderGeometry(1, 1, WIDE * 2, 72, 1, true)), keep(new THREE.MeshStandardMaterial({ map: around, roughness: 0.95, side: THREE.DoubleSide })), this.roll)
    this.skin.rotation.x = Math.PI / 2
    const disc = keep(new THREE.CircleGeometry(1, 72))
    // The first layer lies in front; 24 bits of depth tell them apart easily.
    PAPER.forEach((p, i) => {
      const m = keep(new THREE.MeshStandardMaterial({ color: p.colour, roughness: 0.95 }))
      const d = mesh(disc, m, this.roll)
      d.position.z = WIDE + (PAPER.length - i) * 0.006
      this.layers.push(d)
    })
    const back = mesh(disc, keep(new THREE.MeshStandardMaterial({ color: '#E8ECF2', side: THREE.BackSide })), this.roll)
    back.position.z = -WIDE
    this.layers.push(back)
    this.marks = mesh(disc, keep(new THREE.MeshBasicMaterial({ map: keep(spiralTexture()), transparent: true, depthWrite: false })), this.roll)
    this.marks.position.z = WIDE + 0.03
    this.marks.castShadow = false
    const hole = mesh(disc, keep(new THREE.MeshStandardMaterial({ color: '#3B4256', roughness: 1 })), this.roll)
    hole.scale.setScalar(CORE)
    hole.position.z = WIDE + 0.036

    const ribbon = keep(quilt.clone())
    ribbon.repeat.set(4, 1)
    this.strip = mesh(keep(new THREE.PlaneGeometry(1, 1, 28, 1)), keep(new THREE.MeshStandardMaterial({ map: ribbon, roughness: 0.95, side: THREE.DoubleSide })))
    this.strip.frustumCulled = false

    // The holder on its invisible wall.
    const hold = new THREE.Group()
    hold.position.copy(HOLDER)
    this.group.add(hold)
    const shape = new THREE.Shape()
    shape.moveTo(-0.95, -0.3)
    shape.quadraticCurveTo(-0.8, 0.72, 0.3, 0.72)
    shape.lineTo(0.95, 0.72)
    shape.lineTo(0.95, -1.15)
    shape.lineTo(0.78, -1.15)
    shape.lineTo(0.78, 0.5)
    shape.lineTo(0.3, 0.5)
    shape.quadraticCurveTo(-0.55, 0.5, -0.76, -0.3)
    shape.closePath()
    const plastic = keep(new THREE.MeshPhysicalMaterial({ color: c.main, roughness: 0.35, clearcoat: 0.6 }))
    const lid = mesh(keep(new THREE.ExtrudeGeometry(shape, { depth: WIDE * 2 + 0.5, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 32 })), plastic, hold)
    lid.position.z = -WIDE - 0.25
    for (const s of [1, -1]) {
      const cap = mesh(keep(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 30)), plastic, hold)
      cap.rotation.x = Math.PI / 2
      cap.position.set(0, -0.42, s * (WIDE + 0.14))
    }
    const tube = mesh(keep(new THREE.CylinderGeometry(0.22, 0.22, WIDE * 2 + 0.2, 36)), keep(new THREE.MeshStandardMaterial({ color: '#B98A5E', roughness: 1 })), hold)
    tube.rotation.x = Math.PI / 2
    tube.position.y = -0.42
    this.left = mesh(keep(new THREE.CylinderGeometry(1, 1, WIDE * 2, 56)), keep(new THREE.MeshStandardMaterial({ map: around, roughness: 0.95 })), hold)
    this.left.rotation.x = Math.PI / 2
    this.left.position.y = -0.42

    // The ruler: 30 mm are 1.28 units.
    const face2 = document.createElement('canvas')
    face2.width = 128; face2.height = 1024
    const g = face2.getContext('2d')
    if (g) {
      g.fillStyle = '#FFF6D6'; g.fillRect(0, 0, 128, 1024)
      g.strokeStyle = g.fillStyle = '#2A2D43'; g.lineWidth = 4
      for (let mm = 0; mm < 100; mm++) { const y = 1024 - (mm * 1.28 / 30 / 4.2) * 1024; g.beginPath(); g.moveTo(0, y); g.lineTo(mm % 10 ? (mm % 5 ? 28 : 46) : 72, y); g.stroke() }
    }
    const scale = keep(new THREE.CanvasTexture(face2))
    scale.colorSpace = THREE.SRGBColorSpace
    const edge = keep(new THREE.MeshPhysicalMaterial({ color: c.main, roughness: 0.3, clearcoat: 0.5 }))
    const bar = new THREE.Mesh(keep(new THREE.BoxGeometry(0.52, 4.2, 0.08)), [edge, edge, edge, edge, keep(new THREE.MeshStandardMaterial({ map: scale, roughness: 0.5 })), edge])
    bar.position.set(0.3, 2.1, WIDE + 0.12)
    bar.castShadow = true
    this.ruler.add(bar)
    this.group.add(this.ruler)
    const red = keep(new THREE.MeshPhysicalMaterial({ color: '#E02F2F', roughness: 0.3, clearcoat: 0.6 }))
    const tip = mesh(keep(new THREE.ConeGeometry(0.2, 0.42, 32)), red, this.arrow), shaft = mesh(keep(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 24)), red, this.arrow), line = mesh(keep(new THREE.BoxGeometry(0.66, 0.03, 0.03)), red, this.arrow)
    tip.rotation.z = shaft.rotation.z = Math.PI / 2
    tip.position.x = 0.85
    shaft.position.x = 1.3
    line.position.x = 0.32
    this.group.add(this.arrow)
  }

  update(p: Player, show: Show, now: number) {
    const t = now / 1000
    const trying = show.phase === 'try'
    const amount = trying ? 0.06 : fullness(p, show)
    const after = show.phase === 'reveal' ? (now - show.since) / 1000 : -1
    const mood = moodOf(p, show, now)
    const angle = trying ? (p.shown > 0.2 && !p.ready ? armAngle(p) : t * 5) : armAngle(p)
    const r = outer(amount)
    const colour = this.paint[layer(amount).colour]

    // Roll.
    this.skin.scale.set(r, 1, r)
    this.skin.rotation.y = angle
    this.skin.material.color.copy(colour)
    PAPER.forEach((q, i) => {
      const inside = i ? PAPER[i - 1].upTo : 0
      this.layers[i].visible = i === 0 || amount > inside
      this.layers[i].scale.setScalar(outer(Math.min(amount, q.upTo)))
    })
    this.layers[PAPER.length].scale.setScalar(r)
    this.marks.scale.setScalar(r)
    this.marks.rotation.z = -angle

    // Holder and strip.
    const rest = 0.24 + (1 - amount) * 0.42
    const empty = amount >= 1
    this.left.visible = this.strip.visible = !empty
    this.left.scale.set(rest, 1, rest)
    this.left.rotation.y = amountOf(p, show) * show.goal * 9
    this.left.material.color.copy(colour)
    if (!empty) this.hang(r, rest, t, p.speed)
    this.strip.material.color.copy(colour)

    // The animal. Its hands circle around each other, one on each side of the roll.
    const won = after > WHISTLE.result && p.rank === 1
    const hop = won ? Math.abs(Math.sin(t * 5)) * 0.45 : mood === 'busy' ? Math.abs(Math.sin(angle)) * 0.06 : 0
    const at = (side: 1 | -1) => {
      const a = -angle + (side === 1 ? 0 : Math.PI)
      const w = new THREE.Vector3(ROLL.x + Math.cos(a) * 0.15 - 0.12, ROLL.y + Math.sin(a) * 0.15 - hop, side * (WIDE + 0.16))
      return w.applyAxisAngle(new THREE.Vector3(0, 1, 0), -TURN)
    }
    const calm = after > WHISTLE.result
    this.figure.pose({
      // Facing +x, the animal's left is the far side.
      mood, left: at(-1), right: at(1), hop, lean: mood === 'busy' ? 0.07 : 0.02, blink: (t * 0.9 + p.face) % 3.3 < 0.12,
      lookX: calm ? -0.9 : 0.15, lookY: calm ? 0 : 0.3,
    })

    this.ruler.visible = after > WHISTLE.ruler
    this.arrow.visible = after > WHISTLE.touch
    const zero = ROLL.y + CORE + 0.16
    this.ruler.position.set(ROLL.x, zero + (1 - ease((after - WHISTLE.ruler) / (WHISTLE.touch - WHISTLE.ruler))) * 6, 0)
    this.arrow.position.set(ROLL.x, zero + (r - CORE - 0.16) * ease((after - WHISTLE.number) / (WHISTLE.known - WHISTLE.number)), WIDE + 0.2)
  }

  /** From the top of the roll to the one on the holder, sagging and fluttering. */
  private hang(r: number, rest: number, t: number, speed: number) {
    const a = new THREE.Vector3(ROLL.x - r * 0.1, ROLL.y + r * 0.995, 0), b = new THREE.Vector3(HOLDER.x + 0.05, HOLDER.y - 0.42 - rest, 0)
    const mid = a.clone().add(b).multiplyScalar(0.5)
    mid.y -= 0.5
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
    const pos = this.strip.geometry.attributes.position as THREE.BufferAttribute
    const n = 28
    const stir = Math.min(0.14, speed * 0.035)
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const q = curve.getPoint(u)
      const y = q.y + Math.sin(u * Math.PI) * Math.sin(u * 11 - t * 26) * stir
      pos.setXYZ(i, q.x, y, WIDE)
      pos.setXYZ(i + n + 1, q.x, y, -WIDE)
    }
    pos.needsUpdate = true
    this.strip.geometry.computeVertexNormals()
    if (this.strip.material.map) this.strip.material.map.offset.x = -(t * speed * 0.6) % 1
  }

  close() {
    this.figure.close()
    for (const o of this.own) o.dispose()
  }
}
