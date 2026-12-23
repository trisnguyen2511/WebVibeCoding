// Every opponent model builds on the shared rig: valid skin weights, no NaN
// geometry, the shared bone names first, and inside the per-look triangle budget.

import * as pc from 'playcanvas'
import { MeshBuilder } from '@/components/games/doodle-duel/pc/geo'
import { MODEL_IDS, ModelId } from '@/components/games/doodle-duel/pc/opponents/cast'
import { MODEL_BUILDERS } from '@/components/games/doodle-duel/pc/opponents/models'
import { BONE_NAMES } from '@/components/games/doodle-duel/pc/opponents/rig'

interface Built {
  tris: number
  verts: number
  maxBone: number
  badWeights: number
  nan: boolean
  minY: number
  maxY: number
}

const built = new Map<ModelId, Built>()

beforeAll(() => {
  const cap: { last: Built | null } = { last: null }
  jest.spyOn(MeshBuilder.prototype, 'build').mockImplementation(function (this: MeshBuilder) {
    let maxBone = 0
    let badWeights = 0
    for (let v = 0; v < this.vcount; v++) {
      let sum = 0
      for (let k = 0; k < 4; k++) {
        sum += this.bw[v * 4 + k]
        if (this.bw[v * 4 + k] > 0) maxBone = Math.max(maxBone, this.bi[v * 4 + k])
      }
      if (Math.abs(sum - 1) > 0.02) badWeights++
    }
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 1; i < this.p.length; i += 3) {
      minY = Math.min(minY, this.p[i])
      maxY = Math.max(maxY, this.p[i])
    }
    cap.last = { tris: this.idx.length / 3, verts: this.vcount, maxBone, badWeights, nan: this.p.some((x) => !Number.isFinite(x)), minY, maxY }
    return { mesh: { skin: null } as unknown as pc.Mesh, tris: cap.last.tris }
  })
  jest.spyOn(pc, 'Skin').mockImplementation(() => ({}) as pc.Skin)
  const device = {} as pc.GraphicsDevice
  for (const id of MODEL_IDS) {
    if (id === 'orin') continue // the phase-1 wizard (core palette; covered by the renderer tests)
    const m = MODEL_BUILDERS[id](device)
    const b = cap.last
    if (!b) throw new Error('no build for ' + id)
    built.set(id, { ...b, tris: m.tris })
    cap.last = null
  }
})

afterAll(() => jest.restoreAllMocks())

describe('doodle-duel opponent models', () => {
  const ids = MODEL_IDS.filter((id) => id !== 'orin')

  it('has a builder for every model', () => {
    for (const id of MODEL_IDS) expect(typeof MODEL_BUILDERS[id]).toBe('function')
  })

  it.each(ids)('%s: finite geometry with normalised skin weights on the rig', (id) => {
    const b = built.get(id)
    expect(b).toBeDefined()
    if (!b) return
    expect(b.nan).toBe(false)
    expect(b.badWeights).toBe(0)
    expect(b.maxBone).toBeLessThan(BONE_NAMES.length + 2)
    expect(b.minY).toBeGreaterThan(-0.05)
    expect(b.maxY).toBeLessThan(2.8)
  })

  it.each(ids)('%s: stays within the per-look triangle budget', (id) => {
    const b = built.get(id)
    expect(b).toBeDefined()
    if (!b) return
    expect(b.tris).toBeGreaterThan(3000)
    expect(b.tris).toBeLessThanOrEqual(16000)
    // eslint-disable-next-line no-console
    if (process.env.DD_TRIS) console.log(id, b.tris, b.verts)
  })
})
