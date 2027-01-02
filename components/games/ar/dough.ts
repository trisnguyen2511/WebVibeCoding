// Modelling clay: the paint and the colours every AR game but Chiến Tranh is made with. The light is worked out in the
// paint itself — one soft warm lamp, a little of everything around, dents as from a thumb — so nothing
// needs lights in its scene and a whole house costs about as much as it did with flat colours.
import * as THREE from 'three'
import { graphics } from '@/lib/games/ar/graphics'

const DARK = [58, 43, 51]
const PALE = [255, 246, 232]
const mixed = new Map<string, THREE.Color>()
/** Any colour as clay has it: black is a warm brown, white is cream, and everything between comes closer together. */
export function tone(color: string): THREE.Color {
  const known = mixed.get(color)
  if (known) return known
  const c = new THREE.Color(color)
  const rgb = { r: 0, g: 0, b: 0 }
  c.getRGB(rgb, THREE.SRGBColorSpace)
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((v, i) => (DARK[i] + (PALE[i] - DARK[i]) * v) / 255)
  const gray = (r + g + b) / 3
  // Coming closer together has taken some of the colour away.
  const k = Math.max(r, g, b) - Math.min(r, g, b) > 0.16 ? 1.24 : 1
  const out = [r, g, b].map((v) => Math.min(1, Math.max(0, gray + (v - gray) * k)))
  c.setRGB(out[0], out[1], out[2], THREE.SRGBColorSpace)
  mixed.set(color, c)
  return c
}

const CLAY = `
varying vec3 vDoughN;
varying vec3 vDoughAt;
varying vec3 vDoughEye;
uniform float grain;
vec3 clay(vec3 own) {
  float far = length(vDoughN);
  // Without a side it shines by itself.
  if (far < 0.01) return own;
  vec3 q = vDoughAt * grain;
  vec3 dent = sin(q.yzx * 1.9 + 1.3 * sin(q.zxy * 2.1 + 1.6));
  vec3 n = normalize(vDoughN / far + 0.1 * dent);
  vec3 eye = normalize(vDoughEye);
  const vec3 sun = vec3(-0.3478, 0.7949, 0.4969);
  float d = dot(n, sun);
  vec3 light = mix(vec3(0.5, 0.41, 0.47), vec3(1.05, 1.0, 0.94), smoothstep(-0.75, 0.9, d));
  light += vec3(0.07, 0.05, 0.04) * max(0.0, -n.y);
  float rim = 1.0 - max(dot(n, eye), 0.0);
  float sheen = pow(max(dot(n, normalize(sun + eye)), 0.0), 14.0);
  return own * light + (own * 0.5 + 0.1) * (rim * rim * rim * 0.22) + sheen * 0.07;
}
`
/** The same light for a side that always looks this way: painted on, it costs nothing. */
export function lightOn(x: number, y: number, z: number): readonly [number, number, number] {
  const long = Math.hypot(x, y, z)
  const t = Math.min(1, Math.max(0, ((-0.3478 * x + 0.7949 * y + 0.4969 * z) / long + 0.75) / 1.65))
  const s = t * t * (3 - 2 * t)
  const under = Math.max(0, -y / long)
  return [0.5 + 0.55 * s + 0.07 * under, 0.41 + 0.59 * s + 0.05 * under, 0.47 + 0.47 * s + 0.04 * under]
}
/** The same worked out at the corners only, without the sheen. Hard to tell apart and much lighter on a phone. */
const QUICK = `
uniform float grain;
vec3 clay(vec3 n, vec3 q) {
  if (dot(n, n) < 0.0001) return vec3(1.0);
  n = normalize(n + 0.1 * sin(q.yzx * 1.9 + 1.3 * sin(q.zxy * 2.1 + 1.6)));
  return mix(vec3(0.5, 0.41, 0.47), vec3(1.05, 1.0, 0.94), smoothstep(-0.75, 0.9, dot(n, vec3(-0.3478, 0.7949, 0.4969)))) + vec3(0.07, 0.05, 0.04) * max(0.0, -n.y);
}
`
const before = (shader: string, mark: string, text: string) => shader.replace(mark, `${text}\n${mark}`)

/** A material whose colours are clay. `grain`: how close together the dents are, per unit of the shape's own size.
 *  Every pixel gets its own light only with the finest graphics. */
export function dough(params: THREE.MeshBasicMaterialParameters = {}, grain = 6): THREE.MeshBasicMaterial {
  const paint = new THREE.MeshBasicMaterial(params)
  if (graphics() !== 'net') {
    paint.onBeforeCompile = (shader) => {
      shader.uniforms.grain = { value: grain }
      shader.vertexShader = before(before(shader.vertexShader, 'void main() {', `varying vec3 vClay;${QUICK}`), '#include <fog_vertex>', `
      vec3 doughN = normal;
      #ifdef USE_INSTANCING
        doughN = mat3(instanceMatrix) * doughN;
      #endif
      doughN = mat3(modelMatrix) * doughN;
      float doughLong = length(doughN);
      vClay = clay(doughLong > 0.0 ? doughN / doughLong : vec3(0.0), position * grain);`)
      shader.fragmentShader = before(before(shader.fragmentShader, 'void main() {', 'varying vec3 vClay;'), '#include <opaque_fragment>', 'outgoingLight *= vClay;')
    }
    paint.customProgramCacheKey = () => 'dough-quick'
    return paint
  }
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain }
    shader.vertexShader = before(before(shader.vertexShader, 'void main() {', 'varying vec3 vDoughN;\nvarying vec3 vDoughAt;\nvarying vec3 vDoughEye;'), '#include <fog_vertex>', `
      vec3 doughN = normal;
      vec4 doughAt = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        doughN = mat3(instanceMatrix) * doughN;
        doughAt = instanceMatrix * doughAt;
      #endif
      doughN = mat3(modelMatrix) * doughN;
      // However small the thing is drawn.
      float doughLong = length(doughN);
      vDoughN = doughLong > 0.0 ? doughN / doughLong : vec3(0.0);
      vDoughAt = position;
      vDoughEye = cameraPosition - (modelMatrix * doughAt).xyz;`)
    shader.fragmentShader = before(before(shader.fragmentShader, 'void main() {', CLAY), '#include <opaque_fragment>', 'outgoingLight = clay(outgoingLight);')
  }
  paint.customProgramCacheKey = () => 'dough'
  return paint
}
/** The same paint once more, for something that is changed on its own. What a plain `clone` leaves out is the clay. */
export function again(paint: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  const copy = paint.clone()
  copy.onBeforeCompile = paint.onBeforeCompile
  copy.customProgramCacheKey = paint.customProgramCacheKey
  return copy
}
