// Web AR — the night in place of the room: stars, a moon, hills along the horizon and a dark floor the game lies on. One
// picture-filling triangle and no textures, so that it costs less than what it hides.
import type { Frame } from '@/lib/games/ar/engine'

/** Soft things need no sharper pixels than this. */
const SHARP = 1.5
/** Metres between the lines on the floor. */
const LINES = { bàn: 0.1, sàn: 0.5 }

const CORNERS = `#version 300 es
in vec2 at;
uniform vec4 lens;
uniform mat3 turn;
out vec3 way;
void main() {
  way = turn * vec3((at.x + lens.z) / lens.x, (at.y + lens.w) / lens.y, -1.0);
  gl_Position = vec4(at, 0.0, 1.0);
}`

const PAINT = `#version 300 es
precision highp float;
in vec3 way;
uniform vec3 eye;
uniform float lines;
out vec4 color;

const vec3 TOP = vec3(0.018, 0.018, 0.050);
const vec3 LOW = vec3(0.085, 0.062, 0.180);
const vec3 GLOW = vec3(0.420, 0.270, 0.780);
const vec3 HILL = vec3(0.026, 0.021, 0.064);
const vec3 FLOOR = vec3(0.075, 0.066, 0.140);
const vec3 MOON = normalize(vec3(-0.50, 0.42, -0.76));

float chance(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float stars(vec3 d, float many, float rare) {
  vec3 p = d * many;
  vec3 cell = floor(p);
  float luck = chance(cell);
  if (luck < rare) return 0.0;
  vec3 spot = vec3(chance(cell + 7.1), chance(cell + 13.7), chance(cell + 21.3)) * 0.6 + 0.2;
  float off = length(p - cell - spot);
  return smoothstep(0.17, 0.0, off) * (0.35 + 0.65 * chance(cell + 3.3));
}
float line(vec2 at, vec2 wide) {
  vec2 near = abs(fract(at - 0.5) - 0.5) / wide;
  // Far away the lines would run into each other: there they fade instead.
  return (1.0 - min(min(near.x, near.y), 1.0)) * (1.0 - smoothstep(0.12, 0.5, max(wide.x, wide.y)));
}

vec3 above(vec3 d) {
  float side = atan(d.x, -d.z);
  float hills = 0.036 + 0.018 * sin(side * 3.0 + 1.0) + 0.011 * sin(side * 7.0 + 2.2) + 0.005 * sin(side * 19.0);
  vec3 sky = mix(LOW, TOP, smoothstep(0.0, 0.55, d.y)) + GLOW * exp(-abs(d.y) * 9.0) * 0.85;
  if (d.y > 0.03) sky += vec3(0.90, 0.88, 1.0) * (1.2 * stars(d, 42.0, 0.80) + 0.7 * stars(d, 90.0, 0.84)) * smoothstep(0.03, 0.30, d.y);
  float moon = dot(d, MOON);
  if (moon > 0.6) {
    sky += vec3(0.55, 0.50, 0.85) * (0.30 * pow(moon, 260.0) + 0.10 * pow(moon, 24.0));
    sky = mix(sky, vec3(0.93, 0.92, 1.0) * (0.93 + 0.07 * sin(d.x * 90.0) * sin(d.y * 110.0)), smoothstep(0.99905, 0.99925, moon));
  }
  return mix(HILL + GLOW * 0.20 * exp(-max(d.y, 0.0) * 40.0), sky, smoothstep(-0.0025, 0.0025, d.y - hills));
}

/** The floor is where the sheet lies, and is brightest around it. */
vec3 below(vec2 at, vec2 thin, float far) {
  float wide = 0.5 + lines * 2.4;
  float lit = exp(-dot(at, at) / (wide * wide));
  vec3 ground = FLOOR * (0.42 + 1.35 * lit) + GLOW * line(at / lines, thin) * (0.11 + 0.24 * lit);
  return mix(ground, HILL + GLOW * 0.20, 1.0 - exp(-far * 0.11));
}

void main() {
  vec3 d = normalize(way);
  float down = max(-d.y, 1e-4);
  vec2 at = eye.xz + d.xz / down * max(eye.y, 0.05);
  // Asked for here, for every pixel: only then does it mean anything.
  vec2 thin = max(fwidth(at / lines), 1e-5);
  // One or the other, and both only where they meet: most pixels have half the work.
  float up = smoothstep(-0.0015, 0.0015, d.y);
  vec3 c = vec3(0.0);
  if (up > 0.0) c += up * above(d);
  if (up < 1.0) c += (1.0 - up) * below(at, thin, length(d.xz) / down);
  // A hair of noise, or the dark would show in bands.
  c += (chance(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0;
  color = vec4(c, 1.0);
}`

export class Sky {
  private gl: WebGL2RenderingContext | null
  private at: { lens: WebGLUniformLocation | null; turn: WebGLUniformLocation | null; eye: WebGLUniformLocation | null; lines: WebGLUniformLocation | null } | null = null
  private last = ''
  private lost = (e: Event) => { e.preventDefault(); this.at = null }
  private back = () => { this.start() }

  constructor(private canvas: HTMLCanvasElement, private where: 'sàn' | 'bàn') {
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
    canvas.addEventListener('webglcontextlost', this.lost)
    canvas.addEventListener('webglcontextrestored', this.back)
    this.start()
  }

  private start() {
    const { gl } = this
    this.last = ''
    if (!gl || gl.isContextLost()) return
    const program = gl.createProgram()
    if (!program) return
    for (const [kind, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, PAINT]] as const) {
      const part = gl.createShader(kind)
      if (!part) return
      gl.shaderSource(part, text)
      gl.compileShader(part)
      gl.attachShader(program, part)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const at = gl.getAttribLocation(program, 'at')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    const spot = (name: string) => gl.getUniformLocation(program, name)
    this.at = { lens: spot('lens'), turn: spot('turn'), eye: spot('eye'), lines: spot('lines') }
  }

  /** False: this phone cannot draw it, so the room has to stay. */
  get works() { return !!this.at }

  draw({ eye, lens, kept }: Frame) {
    const { gl, at, canvas } = this
    if (!gl || !at || !eye) return
    const dpr = Math.min(window.devicePixelRatio || 1, SHARP)
    const [w, h] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)]
    if (!w || !h) return
    // Held still, it is the same picture again.
    const key = [w, h, lens.x, lens.y, lens.cx, lens.cy, ...eye.p, ...eye.R].map((v) => v.toFixed(4)).join()
    if (key === this.last && !kept) return
    this.last = key
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    gl.uniform4f(at.lens, lens.x, lens.y, lens.cx, lens.cy)
    gl.uniformMatrix3fv(at.turn, true, eye.R as unknown as Float32List)
    gl.uniform3f(at.eye, eye.p[0], eye.p[1], eye.p[2])
    gl.uniform1f(at.lines, LINES[this.where])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.removeEventListener('webglcontextrestored', this.back)
    this.at = null
  }
}
