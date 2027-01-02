// Hats for the paper animals, in little boxes. Centimetres, as the animals.
import type { Animal } from '@/lib/games/ar/duel'
import type { Hat } from '@/lib/games/ar/hats'
import type { Box } from './boxes'

/** From the middle of the top of the head. */
const HAT: Record<Hat, readonly Box[]> = {
  khong: [],
  'non-la': [[2.6, 0.14, 2.6, 0, 0.07, 0, '#D9B36C'], [2.05, 0.2, 2.05, 0, 0.24, 0, '#E8C987'], [1.45, 0.22, 1.45, 0, 0.44, 0, '#D9B36C'], [0.9, 0.22, 0.9, 0, 0.65, 0, '#E8C987'], [0.38, 0.22, 0.38, 0, 0.86, 0, '#C79A4E']],
  'sinh-nhat': [[0.95, 0.3, 0.95, 0, 0.15, 0, '#F472B6'], [0.74, 0.3, 0.74, 0, 0.44, 0, '#FDE68A'], [0.52, 0.3, 0.52, 0, 0.73, 0, '#60A5FA'], [0.3, 0.3, 0.3, 0, 1.02, 0, '#F472B6'], [0.34, 0.34, 0.34, 0, 1.32, 0, '#FFFFFF']],
  'dau-bep': [[1.05, 0.5, 1.05, 0, 0.25, 0, '#F1F5F9'], [1.5, 0.5, 1.5, 0, 0.72, 0, '#FFFFFF'], [1.15, 0.28, 1.15, 0.05, 1.08, 0, '#F8FAFC']],
  ninja: [[1.62, 0.34, 1.98, 0.02, -0.14, 0, '#1E1B3A'], [0.06, 0.2, 0.7, 0.85, -0.14, 0, '#B8C0D6'], [0.5, 0.16, 0.22, -0.95, -0.16, 0.16, '#1E1B3A'], [0.5, 0.16, 0.22, -0.9, -0.42, -0.1, '#2A2650']],
  'cuop-bien': [[1.3, 0.34, 2.3, 0, 0.17, 0, '#1F1F2E'], [1, 0.42, 1.6, -0.05, 0.52, 0, '#2A2A3D'], [0.08, 0.34, 0.34, 0.5, 0.55, 0, '#FFFFFF'], [0.08, 0.1, 0.6, 0.51, 0.34, 0, '#FFFFFF'], [1.34, 0.08, 2.34, 0, 0.34, 0, '#D4AF37']],
  'phu-thuy': [[2.1, 0.14, 2.1, 0, 0.07, 0, '#3B1F7A'], [1.15, 0.4, 1.15, 0, 0.34, 0, '#4C2A99'], [1.2, 0.14, 1.2, 0, 0.22, 0, '#F4B72E'], [0.84, 0.42, 0.84, -0.06, 0.72, 0, '#4C2A99'], [0.54, 0.42, 0.54, -0.16, 1.1, 0, '#3B1F7A'], [0.3, 0.36, 0.3, -0.34, 1.42, 0, '#4C2A99']],
  'thien-than': [[1.3, 0.13, 0.2, 0, 1, 0.55, '#FFE27A'], [1.3, 0.13, 0.2, 0, 1, -0.55, '#FFE27A'], [0.2, 0.13, 0.9, 0.55, 1, 0, '#FFF0A8'], [0.2, 0.13, 0.9, -0.55, 1, 0, '#FFF0A8']],
  'vuong-mien': [[1.15, 0.28, 1.15, 0, 0.14, 0, '#F4B72E'], ...[[0.48, 0.48], [0.48, -0.48], [-0.48, 0.48], [-0.48, -0.48]].map(([x, z]): Box => [0.2, 0.5, 0.2, x, 0.5, z, '#FFD23F']), [0.2, 0.62, 0.2, 0.48, 0.56, 0, '#FFD23F'], [0.1, 0.18, 0.18, 0.6, 0.14, 0, '#EF4444']],
}
/** Where that is, and how much room there is for it. */
const CROWN: Record<Animal, readonly [x: number, y: number, size: number]> = { tho: [0.24, 2.74, 0.82], gau: [0.05, 2.87, 0.92], ech: [0.1, 2.98, 0.95], rong: [0.18, 2.76, 0.86] }
export function hatBoxes(kind: Animal, hat: Hat): Box[] {
  const [x, y, k] = CROWN[kind]
  // The ninja's band goes around the head, not on it.
  const s = hat === 'ninja' ? 1 : k
  return HAT[hat].map(([w, h, d, bx, by, bz, c]) => [w * s, h * s, d * s, (hat === 'ninja' ? 0 : x) + bx * s, (hat === 'ninja' ? Math.min(y, 2.74) : y) + by * s, bz * s, c])
}
