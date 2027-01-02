// Pháo Hoa Quanh Phòng — the sparks over the camera picture. A burst is written down once; from then on the graphics chip
// works out by itself where every spark is, so a sky full of them costs the phone next to nothing.
import * as THREE from 'three'
import type { Frame } from '@/lib/games/ar/engine'
import { COLORS, dice, REACH, RISE, SIZES, sparksOf, type Flash, type Rocket, type Size } from '@/lib/games/ar/fireworks'
import { Pace } from '@/lib/games/ar/pace'
import type { View } from './camera'
import { aimed, lookThrough, warm } from './view'

export interface FireworksView extends View {
  size(next: Size): void
  /** Where a rocket has to start to burst at this spot of the screen (0..1 from the top left), or from the floor there. */
  spot(x: number, y: number): { x: number; z: number; y?: number } | null
  /** Where the player stands and looks: `yaw` as in Sky.play; `up`: how steeply, -1..1. */
  stand(): { x: number; z: number; yaw: number; up: number } | null
  /** Which way to turn to see what stands here, or null if it can be seen. */
  turn(at: { x: number; z: number }): 'trái' | 'phải' | null
  happened(flash: Flash): void
}

const MOST = 12000
/** Dots in a word. */
const DOTS = 420
/** Points along the way of a rocket. */
const TAIL = 40
const LIGHTS = 5

const VERTEX = `
attribute vec3 aGo; attribute vec4 aWhen; attribute vec4 aLook;
uniform float uNow; uniform float uPixels; uniform float uScale;
varying vec3 vColor; varying float vGlow;
void main() {
  float t = uNow - aWhen.x - aWhen.z;
  float k = t / aWhen.y;
  if (t < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vGlow = 0.0; return; }
  vec3 at = position + aGo * (1.0 - exp(-3.4 * t));
  at.y -= aWhen.w * t * t * 0.42;
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * seen;
  gl_PointSize = clamp(aLook.w * uScale * uPixels * projectionMatrix[1][1] / -seen.z, 1.5, 90.0);
  float blink = k > 0.55 ? 0.55 + 0.45 * sin(uNow * 38.0 + position.x * 91.0 + aGo.x * 733.0 + aGo.y * 517.0) : 1.0;
  vGlow = pow(1.0 - k, 0.75) * blink;
  vColor = mix(vec3(1.0), aLook.rgb, smoothstep(0.0, 0.22, t));
}`
const FRAGMENT = `
varying vec3 vColor; varying float vGlow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float soft = exp(-r * r * 3.2) - 0.04;
  if (soft <= 0.0) discard;
  float core = smoothstep(0.45, 0.0, r);
  vec3 c = (vColor + core * 0.55) * soft * vGlow;
  // Added to what is behind, with just enough cover to be seen in a bright room.
  gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * 0.55);
}`

/** Where the ink of a word is: -1..1 along it, evenly thinned out. */
export function inkOf(word: string): [number, number][] {
  const c = document.createElement('canvas')
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return []
  const font = '700 64px "Space Grotesk", Inter, system-ui, sans-serif'
  g.font = font
  c.width = Math.ceil(g.measureText(word).width) + 16
  c.height = 104
  g.font = font
  g.textBaseline = 'middle'
  g.fillText(word, 8, 58)
  const d = g.getImageData(0, 0, c.width, c.height).data
  const at = (x: number, y: number) => d[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 128
  let ink = 0
  for (let i = 3; i < d.length; i += 4) if (d[i] > 128) ink++
  // Short words do not need as many, but every stroke has to stay a stroke.
  const gap = Math.max(3.2, Math.sqrt(ink / DOTS))
  const half = Math.max(c.width / 2, 110)
  const out: [number, number][] = []
  for (let y = gap / 2, row = 0; y < c.height; y += gap * 0.9, row++) for (let x = (row % 2) * gap * 0.5; x < c.width; x += gap) if (at(x, y)) out.push([(x - c.width / 2) / half, (c.height / 2 - y) / half])
  return out
}

export function createFireworksScene(canvas: HTMLCanvasElement): FireworksView {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const sky = new THREE.Group()
  scene.add(sky)

  const shape = new THREE.BufferGeometry()
  const column = (name: string, n: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(MOST * n), n)
    a.setUsage(THREE.DynamicDrawUsage)
    shape.setAttribute(name, a)
    return a
  }
  const [from, go, when, look] = [column('position', 3), column('aGo', 3), column('aWhen', 4), column('aLook', 4)]
  const paint = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uNow: { value: 0 }, uPixels: { value: 400 }, uScale: { value: 1 } },
  })
  const points = new THREE.Points(shape, paint)
  points.frustumCulled = false
  sky.add(points)

  // The light it throws on the floor.
  const glow = document.createElement('canvas')
  glow.width = glow.height = 64
  const g = glow.getContext('2d')
  if (g) {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgba(255,255,255,0.9)')
    fade.addColorStop(0.5, 'rgba(255,255,255,0.28)')
    fade.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 64, 64)
  }
  const soft = new THREE.CanvasTexture(glow)
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const lights = Array.from({ length: LIGHTS }, () => {
    const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 }))
    m.visible = false
    sky.add(m)
    return { m, since: -9 }
  })

  const colors = COLORS.map((c) => { const k = new THREE.Color(c).convertLinearToSRGB(); return [k.r, k.g, k.b] as const })
  const known = new Map<string, [number, number][]>()
  const rnd = dice(Date.now())
  let size: Size = 'phong'
  let frame: Frame | null = null
  let eye: NonNullable<Frame['eye']> | null = null
  let now = 0
  let last = 0
  let next = 0

  const room = (n: number) => {
    if (next + n > MOST) next = 0
    const at = next
    next += n
    for (const a of [from, go, when, look]) { a.addUpdateRange(at * a.itemSize, n * a.itemSize); a.needsUpdate = true }
    return at
  }
  const rise = (r: Rocket) => {
    const at = room(TAIL)
    for (let i = 0; i < TAIL; i++) {
      const s = i / (TAIL - 1)
      const wind = Math.sin(s * 9 + r.id) * 0.008
      from.setXYZ(at + i, r.x + wind, r.y * (1 - (1 - s) ** 2), r.z + wind)
      go.setXYZ(at + i, (rnd() - 0.5) * 0.02, -0.03 - rnd() * 0.05, (rnd() - 0.5) * 0.02)
      when.setXYZW(at + i, now, 0.3 + rnd() * 0.3, s * RISE, 0.1)
      look.setXYZW(at + i, 1, 0.72, 0.3, 0.02)
    }
  }
  const burst = (r: Rocket) => {
    let dots: [number, number][] = []
    if (r.word) {
      dots = known.get(r.word) ?? inkOf(r.word)
      known.set(r.word, dots)
    }
    const sparks = sparksOf(r, rnd, dots)
    const at = room(sparks.length)
    // Towards the player: words have to be read from where one stands.
    const s = SIZES[size]
    const [dx, dz] = eye ? [eye.p[0] / s - r.x, eye.p[2] / s - r.z] : [0, 1]
    const n = Math.hypot(dx, dz) || 1
    const [zx, zz] = [dx / n, dz / n]
    sparks.forEach((k, i) => {
      const [x, y, z] = k.to
      from.setXYZ(at + i, r.x, r.y, r.z)
      go.setXYZ(at + i, (x * zz + z * zx) * REACH, y * REACH, (-x * zx + z * zz) * REACH)
      when.setXYZW(at + i, now, k.life, k.late, k.fall)
      const [cr, cg, cb] = colors[k.color]
      look.setXYZW(at + i, cr, cg, cb, k.size * 0.03)
    })
    if (calm) return
    const light = lights.reduce((a, b) => (b.since < a.since ? b : a))
    light.since = now
    light.m.position.set(r.x, 0.005, r.z)
    light.m.scale.setScalar(1.7)
    light.m.material.color.set(COLORS[r.color])
  }

  const pace = new Pace()
  const resize = () => {
    renderer.setPixelRatio(Math.min(pace.sharpness, window.devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    paint.uniforms.uPixels.value = canvas.height / 2
  }
  resize()
  warm(renderer, scene, camera)

  return {
    size: (s) => { size = s },
    spot: (x, y) => {
      if (!frame?.eye) return null
      const { p } = frame.eye
      const s = SIZES[size]
      const d = aimed(frame.eye, frame.lens, [x * 2 - 1, 1 - y * 2])
      const flatly = Math.hypot(d[0], d[2]) || 1e-3
      // At the floor: from right there. Otherwise so far away that it bursts where the finger is, within reason.
      if (d[1] < -0.05) {
        const t = -p[1] / d[1]
        if (t * flatly < 2.6 * s) return { x: (p[0] + d[0] * t) / s, z: (p[2] + d[2] * t) / s }
      }
      const far = Math.min(2, Math.max(0.9, d[1] > 0.02 ? ((s - p[1]) / d[1] / s) * flatly : 1.5))
      return { x: p[0] / s + (d[0] / flatly) * far, z: p[2] / s + (d[2] / flatly) * far, y: Math.min(1.9, Math.max(0.55, p[1] / s + (d[1] / flatly) * far)) }
    },
    stand: () => {
      if (!frame?.eye) return null
      const d = aimed(frame.eye, frame.lens)
      const s = SIZES[size]
      // Straight down there is no "ahead": then what is up on the screen.
      const [fx, fz] = Math.hypot(d[0], d[2]) > 0.3 ? [d[0], d[2]] : [frame.eye.R[1], frame.eye.R[7]]
      return { x: frame.eye.p[0] / s, z: frame.eye.p[2] / s, yaw: Math.atan2(fx, -fz), up: d[1] }
    },
    turn: (at) => {
      if (!frame?.eye) return null
      const { p, R } = frame.eye
      const s = SIZES[size]
      const d = [at.x * s - p[0], s - p[1], at.z * s - p[2]]
      const [right, back] = [0, 2].map((c) => d[0] * R[c] + d[1] * R[3 + c] + d[2] * R[6 + c])
      if (back < 0 && Math.abs(right * frame.lens.x) < -back * 1.05) return null
      return right < 0 ? 'trái' : 'phải'
    },
    happened: ({ what, rocket }) => (what === 'up' ? rise(rocket) : burst(rocket)),
    render: (f) => {
      const t = performance.now() / 1000
      now += Math.min(0.1, Math.max(0, t - last))
      last = t
      frame = f
      if (f.eye) eye = f.eye
      if (f.eye && pace.add(f.dtMs)) resize()
      scene.visible = !!f.eye
      if (f.eye) {
        lookThrough(camera, f.eye, f.lens)
        sky.scale.setScalar(SIZES[size])
        paint.uniforms.uNow.value = now
        paint.uniforms.uScale.value = SIZES[size]
        for (const l of lights) {
          const k = (now - l.since) / 0.7
          l.m.visible = k < 1
          if (k < 1) l.m.material.opacity = 0.4 * (1 - k) ** 2
        }
      }
      renderer.render(scene, camera)
    },
    resize,
    dispose: () => {
      shape.dispose()
      paint.dispose()
      soft.dispose()
      flat.dispose()
      lights.forEach((l) => l.m.material.dispose())
      renderer.dispose()
    },
  }
}
