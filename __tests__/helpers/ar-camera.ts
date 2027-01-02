// A pretend phone camera looking at the printed sheet from a known place: the tests know the right answer.
import { matRects, PAGE_MM, SHEETS } from '@/lib/games/ar/mat'
import { transpose, type Pose } from '@/lib/games/ar/pose'

const SCALE = 4 // mat picture: pixels per millimetre
const MW = PAGE_MM.w * SCALE
const MH = PAGE_MM.h * SCALE
const mats = SHEETS.map((_, sheet) => {
  const px = new Uint8Array(MW * MH).fill(235)
  for (const r of matRects(sheet))
    for (let y = Math.round(r.y * SCALE); y < Math.round((r.y + r.h) * SCALE); y++) px.fill(25, y * MW + Math.round(r.x * SCALE), y * MW + Math.round((r.x + r.w) * SCALE))
  return px
})

/** Camera at (x, y, height) in centimetres, looking at a point on the mat, rolled about its own axis. */
export function lookAt(from: [number, number, number], at: [number, number] = [0, 0], roll = 0): Pose {
  const eye = [from[0], from[1], -from[2]]
  const unit = (v: number[]) => { const n = Math.hypot(...v); return v.map((c) => c / n) }
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const fwd = unit([at[0] - eye[0], at[1] - eye[1], -eye[2]])
  const flat = Math.abs(fwd[2]) > 0.999
  const right0 = unit(cross(fwd, flat ? [0, -1, 0] : [0, 0, -1]))
  const down0 = cross(fwd, right0)
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  const right = right0.map((v, i) => v * c + down0[i] * s)
  const down = down0.map((v, i) => v * c - right0[i] * s)
  const R = [...right, ...down, ...fwd]
  const dot = (a: number[]) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2])
  return { R, t: [dot(right), dot(down), dot(fwd)] }
}

interface Shot { w: number; h: number; focal: number; noise?: number; seed?: number; shade?: number; cover?: (x: number, y: number) => boolean; /** Which sheet lies there, in its own size. */ sheet?: number }

/** What the camera sees: paper on a dark wooden table, with sensor noise and uneven light. */
export function photograph(pose: Pose, { w, h, focal, noise = 4, seed = 1, shade = 0.35, cover, sheet = 0 }: Shot): Uint8Array {
  const f = focal * Math.max(w, h)
  const B = transpose(pose.R)
  const eye = [0, 1, 2].map((i) => -(B[i * 3] * pose.t[0] + B[i * 3 + 1] * pose.t[1] + B[i * 3 + 2] * pose.t[2]))
  const out = new Uint8Array(w * h)
  const mat = mats[sheet]
  const size = SHEETS[sheet].size
  let s = seed * 7919 + 1
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5 }
  const N = 2
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      let sum = 0
      for (let k = 0; k < N * N; k++) {
        const u = (px + ((k % N) + 0.5) / N - w / 2) / f
        const v = (py + (Math.floor(k / N) + 0.5) / N - h / 2) / f
        const dz = B[6] * u + B[7] * v + B[8]
        let g = 120
        if (dz > 1e-6) {
          const far = -eye[2] / dz
          const x = eye[0] + (B[0] * u + B[1] * v + B[2]) * far
          const y = eye[1] + (B[3] * u + B[4] * v + B[5]) * far
          const mx = Math.floor(((x * 10) / size + PAGE_MM.w / 2) * SCALE)
          const my = Math.floor(((y * 10) / size + PAGE_MM.h / 2) * SCALE)
          if (cover?.(x, y)) g = 150
          else if (mx >= 0 && my >= 0 && mx < MW && my < MH) g = mat[my * MW + mx]
          else g = 70 + 25 * Math.sin(x * 1.3) * Math.sin(y * 0.2)
        }
        sum += g
      }
      const light = 1 - shade * (px / w)
      out[py * w + px] = Math.max(0, Math.min(255, (sum / (N * N)) * light + (rnd() + rnd()) * noise * 1.7))
    }
  }
  return out
}
