// Comic-book figures: everything is cut in flat faces, every face has one of three tones, and a thin dark line runs around
// each part. The line is part of the figure (the same part once more, turned inside out and a hair larger), so that a whole
// army with its lines costs no more draw calls than one without.
import * as THREE from 'three'

export type P3 = readonly [x: number, y: number, z: number]
export interface Place { rx?: number; ry?: number; rz?: number; /** No line around it: too small to need one, or hidden. */ bare?: boolean; /** Shines by itself. */ lamp?: boolean }
type Turn = readonly [number, number, number, number, number, number, number, number, number, number, number, number]

const INK = new THREE.Color('#15122B')
const SAME: Turn = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
/** First turned around z, then y, then x, then moved: as three.js does it. */
const turnOf = (x: number, y: number, z: number, { rx = 0, ry = 0, rz = 0 }: Place): Turn => {
  const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)]
  return [c * e, -c * f, d, x, a * f + b * e * d, a * e - b * f * d, -b * c, y, b * f - a * e * d, b * e + a * f * d, a * c, z]
}
const put = (t: Turn, [x, y, z]: P3): P3 => [t[0] * x + t[1] * y + t[2] * z + t[3], t[4] * x + t[5] * y + t[6] * z + t[7], t[8] * x + t[9] * y + t[10] * z + t[11]]
const after = (s: Turn, t: Turn): Turn => {
  const o: number[] = []
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(s[r * 4] * t[c] + s[r * 4 + 1] * t[c + 4] + s[r * 4 + 2] * t[c + 8] + (c === 3 ? s[r * 4 + 3] : 0))
  return o as unknown as Turn
}

const G = (1 + Math.sqrt(5)) / 2
const BALL: P3[] = ([[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]] as P3[]).map(([x, y, z]) => [x, y, z].map((v) => v / Math.hypot(1, G)) as unknown as P3)
const BALL_FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]

/** One thing that can come off a castle: where it is, its colour, and how much of the shape stands without it and what came after. */
export interface Chunk { x: number; y: number; z: number; color: string; until: number }

export class Clay {
  private at: number[] = []
  private up: number[] = []
  private hue: number[] = []
  private line: number[] = []
  private turn: Turn = SAME
  private tint = new THREE.Color()
  readonly chunks: Chunk[] = []

  get triangles() { return this.at.length / 9 }

  /** Everything made inside is moved, turned (around y, or tipped) and sized as one. */
  group(x: number, y: number, z: number, make: () => void, { ry = 0, rx = 0, rz = 0, size = 1 }: { ry?: number; rx?: number; rz?: number; size?: number } = {}) {
    const before = this.turn
    const t = turnOf(x, y, z, { rx, ry, rz })
    this.turn = after(before, t.map((v, i) => (i % 4 === 3 ? v : v * size)) as unknown as Turn)
    make()
    this.turn = before
    return this
  }

  /** Any closed shape: its corners, and faces that list them counterclockwise as seen from outside. */
  solid(corners: readonly P3[], faces: readonly (readonly number[])[], color: string, { bare, lamp }: Place = {}) {
    const ps = corners.map((p) => put(this.turn, p))
    const c = this.tint.set(color)
    const out = ps.map(() => [0, 0, 0])
    for (const f of faces) {
      let [nx, ny, nz] = [0, 0, 0]
      for (let i = 0; i < f.length; i++) {
        const [a, b] = [ps[f[i]], ps[f[(i + 1) % f.length]]]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
      }
      const n = Math.hypot(nx, ny, nz) || 1
      for (const i of f) { out[i][0] += nx / n; out[i][1] += ny / n; out[i][2] += nz / n }
      for (let i = 1; i < f.length - 1; i++) for (const k of [f[0], f[i], f[i + 1]]) {
        this.at.push(...ps[k])
        this.hue.push(c.r, c.g, c.b)
        this.line.push(0, 0, 0)
        if (lamp) this.up.push(0, 0, 0)
        else this.up.push(nx / n, ny / n, nz / n)
      }
    }
    if (bare || lamp) return this
    for (const o of out) { const n = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= n; o[1] /= n; o[2] /= n }
    for (const f of faces) for (let i = 1; i < f.length - 1; i++) for (const k of [f[0], f[i + 1], f[i]]) {
      this.at.push(...ps[k])
      this.hue.push(INK.r, INK.g, INK.b)
      this.up.push(0, 0, 0)
      this.line.push(...(out[k] as [number, number, number]))
    }
    return this
  }

  /** From one outline to another with as many corners; an outline of a single point makes a tip. `open`: without lids. */
  private loft(low: readonly P3[], high: readonly P3[], color: string, place: Place, open = false) {
    const n = low.length
    const tip = high.length === 1
    const sides = low.map((_, i) => { const j = (i + 1) % n; return tip ? [i, j, n] : [i, j, n + j, n + i] })
    const lids = open ? [] : [low.map((_, i) => n - 1 - i), ...(tip ? [] : [high.map((_, i) => n + i)])]
    return this.solid([...low, ...high], [...sides, ...lids], color, place)
  }

  /** A box that stands on y; its top may be of another size and moved by `lean`. */
  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, place: Place & { w2?: number; d2?: number; lean?: number } = {}) {
    const { w2 = w, d2 = d, lean = 0 } = place
    const t = turnOf(x, y, z, place)
    const at = (a: number, b: number, c: number) => put(t, [a, b, c])
    const ring = (ww: number, dd: number, yy: number, l: number) => [at(-ww / 2 + l, yy, dd / 2), at(ww / 2 + l, yy, dd / 2), at(ww / 2 + l, yy, -dd / 2), at(-ww / 2 + l, yy, -dd / 2)]
    return this.loft(ring(w, d, 0, 0), ring(w2, d2, h, lean), color, place)
  }

  /** A pillar with n sides on y, or a cone. */
  post(r: number, r2: number, h: number, n: number, color: string, x = 0, y = 0, z = 0, place: Place & { open?: boolean } = {}) {
    const t = turnOf(x, y, z, place)
    const ring = (rr: number, yy: number) => Array.from({ length: n }, (_, i) => { const a = -((i + 0.5) / n) * Math.PI * 2; return put(t, [Math.cos(a) * rr, yy, Math.sin(a) * rr]) })
    return this.loft(ring(r, 0), r2 > 0.01 ? ring(r2, h) : [put(t, [0, h, 0])], color, place, place.open)
  }

  /** From one point to another, thick here and thin there. Its ends are open: they are meant to be inside something. */
  limb(a: P3, b: P3, r: number, r2: number, color: string, n = 4, place: Place = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const side = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const u = side.cross(d).normalize()
    const v = d.cross(u)
    const ring = (p: P3, rr: number) => Array.from({ length: n }, (_, i) => {
      const t = ((i + 0.5) / n) * Math.PI * 2
      const [c, s] = [Math.cos(t) * rr, Math.sin(t) * rr]
      return [p[0] + u.x * c + v.x * s, p[1] + u.y * c + v.y * s, p[2] + u.z * c + v.z * s] as P3
    })
    return this.loft(ring(a, r), r2 > 0.01 ? ring(b, r2) : [b], color, place, true)
  }

  /** Bends from point to point and gets thinner: horns, tusks, trunks, tails. */
  bend(points: readonly P3[], r: number, color: string, n = 4, place: Place = {}) {
    const last = points.length - 1
    for (let i = 0; i < last; i++) this.limb(points[i], points[i + 1], r * (1 - (i / last) * 0.85), i === last - 1 ? 0 : r * (1 - ((i + 1) / last) * 0.85), color, n, place)
    return this
  }

  /** Something round, in twenty faces. */
  gem(r: number, color: string, x = 0, y = 0, z = 0, size: P3 = [1, 1, 1], place: Place = {}) {
    const t = turnOf(x, y, z, { rx: 0.3, ry: 0.5, rz: 0.1, ...place })
    return this.solid(BALL.map((p) => put(t, [p[0] * r * size[0], p[1] * r * size[1], p[2] * r * size[2]])), BALL_FACES, color, place)
  }

  /** A flat shape cut out of a board: drawn in x and y, `thick` along z. */
  plate(drawn: readonly (readonly [number, number])[], thick: number, color: string, x = 0, y = 0, z = 0, place: Place = {}) {
    const t = turnOf(x, y, z, place)
    const shape = THREE.ShapeUtils.area(drawn.map(([a, b]) => new THREE.Vector2(a, b))) < 0 ? [...drawn].reverse() : drawn
    const n = shape.length
    const at = (zz: number) => shape.map(([a, b]) => put(t, [a, b, zz]))
    const cut = THREE.ShapeUtils.triangulateShape(shape.map(([a, b]) => new THREE.Vector2(a, b)), [])
    return this.solid([...at(-thick / 2), ...at(thick / 2)], [...shape.map((_, i) => { const j = (i + 1) % n; return [i, j, n + j, n + i] }), ...cut.map(([a, b, c]) => [c, b, a]), ...cut.map((f) => f.map((i) => i + n))], color, place)
  }

  /** What is made inside comes off in one piece, before everything made earlier. */
  chunk(color: string, make: () => void) {
    const from = this.at.length
    make()
    let [x, y, z] = [0, 0, 0]
    const n = (this.at.length - from) / 3
    for (let i = from; i < this.at.length; i += 3) { x += this.at[i]; y += this.at[i + 1]; z += this.at[i + 2] }
    this.chunks.push({ x: x / n, y: y / n, z: z / n, color, until: this.at.length / 3 })
    return this
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    for (const [name, list] of [['position', this.at], ['normal', this.up], ['color', this.hue], ['hull', this.line]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3))
    return g
  }
}

/** How many fires throw their light on things around them. */
export const LAMPS = 3

const CORNERS = `
attribute vec3 hull;
uniform float line;
uniform float size;
uniform vec3 sun;
uniform vec3 lit;
uniform vec3 dim;
uniform vec3 ember;
uniform vec4 lamps[${LAMPS}];
#ifdef SIEVE
uniform float fade;
#endif
varying vec3 paint;
void main() {
  vec4 at = vec4(position, 1.0);
  vec3 n = normal;
  vec3 h = hull;
  #ifdef USE_INSTANCING
    at = instanceMatrix * at;
    n = mat3(instanceMatrix) * n;
    h = mat3(instanceMatrix) * h;
  #endif
  vec3 own = color;
  #ifdef USE_INSTANCING_COLOR
    own *= instanceColor;
  #endif
  vec4 world = modelMatrix * at;
  vec4 seen = viewMatrix * world;
  paint = own;
  if (dot(hull, hull) > 0.0) {
    // As thin from nearby as from afar, but never thicker than suits a soldier seen from across the table.
    seen.xyz += normalize(mat3(viewMatrix) * mat3(modelMatrix) * h) * min(-seen.z * line, 0.06 * size);
  } else if (dot(normal, normal) > 0.0) {
    n = normalize(mat3(modelMatrix) * n);
    float d = dot(n, sun);
    float tone = 0.5 * smoothstep(-0.35, -0.1, d) + 0.5 * smoothstep(0.3, 0.55, d);
    vec3 light = mix(dim, lit, tone);
    vec3 spot = world.xyz / size;
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 to = lamps[i].xyz - spot;
      float near = max(0.0, 1.0 - dot(to, to) / (lamps[i].w * lamps[i].w + 0.001));
      light += ember * near * near * (0.35 + 0.65 * smoothstep(-0.1, 0.5, dot(n, normalize(to))));
    }
    paint = own * light;
  }
  gl_Position = projectionMatrix * seen;
  // What is hardly there needs no line: all of its corners in one spot, and nothing is drawn.
  #ifdef SIEVE
    if (fade > 0.4 && dot(hull, hull) > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #endif
}`

const PAINT = `
varying vec3 paint;
#ifdef SIEVE
uniform float fade;
#endif
void main() {
  // Seen through without having to be sorted: some of its points are simply left out.
  #ifdef SIEVE
    if (fade > 0.0) {
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (grain < fade) discard;
    }
  #endif
  gl_FragColor = vec4(paint, 1.0);
  #include <colorspace_fragment>
}`

/** Daylight, for a game that stands in a lit room, and the night that goes with the sky. */
const DAY = { lit: new THREE.Color(1.12, 1.08, 1.0), dim: new THREE.Color(0.5, 0.46, 0.6), ember: new THREE.Color(0.3, 0.16, 0.05) }
const NIGHT = { lit: new THREE.Color(0.86, 0.86, 1.08), dim: new THREE.Color(0.3, 0.29, 0.52), ember: new THREE.Color(1.5, 0.66, 0.22) }
/** Width of the line in CSS pixels: wide enough to hide most of the stairs along every edge where nothing smooths them. */
const LINE = 1.5

/** The one paint for everything in a scene. `sieve` gives a second one, whose things can be faded out. */
export class Comic {
  private shared = {
    line: { value: 0.001 }, size: { value: 1 }, sun: { value: new THREE.Vector3(-0.35, 0.8, 0.5).normalize() },
    lit: { value: DAY.lit.clone() }, dim: { value: DAY.dim.clone() }, ember: { value: DAY.ember.clone() },
    lamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  }
  readonly paint = this.make(false)

  private make(sieve: boolean) {
    return new THREE.ShaderMaterial({ vertexShader: CORNERS, fragmentShader: PAINT, vertexColors: true, defines: sieve ? { SIEVE: '' } : {}, uniforms: { ...this.shared, fade: { value: 0 } } })
  }
  sieve() { return this.make(true) }

  lamp(i: number, x: number, y: number, z: number, far: number) { this.shared.lamps.value[i].set(x, y, z, far) }

  /** Once per frame. `size`: metres per step; `focal`: the lens; `tall`: of the picture, in CSS pixels. */
  tune(size: number, focal: number, tall: number, night: boolean) {
    this.shared.size.value = size
    this.shared.line.value = (LINE * 2) / (focal * Math.max(1, tall))
    const to = night ? NIGHT : DAY
    this.shared.lit.value.copy(to.lit)
    this.shared.dim.value.copy(to.dim)
    this.shared.ember.value.copy(to.ember)
  }

  dispose() { this.paint.dispose() }
}
