import { cropRect, fitBytes, turned } from '@/lib/image-process'

describe('cropRect', () => {
  it('cuts the largest box of a ratio from the middle', () => {
    expect(cropRect(4000, 3000, 1)).toEqual({ x: 500, y: 0, w: 3000, h: 3000 })
    expect(cropRect(3000, 4000, 1)).toEqual({ x: 0, y: 500, w: 3000, h: 3000 })
    expect(cropRect(4000, 3000, 16 / 9)).toEqual({ x: 0, y: 375, w: 4000, h: 2250 })
    expect(cropRect(4000, 3000, 9 / 16)).toEqual({ x: 1156, y: 0, w: 1688, h: 3000 })
    expect(cropRect(1200, 1600, 3 / 4)).toEqual({ x: 0, y: 0, w: 1200, h: 1600 })
  })

  it('keeps everything when no ratio is asked, and never leaves the picture', () => {
    for (const ratio of [0, -1, NaN, Infinity]) expect(cropRect(800, 600, ratio)).toEqual({ x: 0, y: 0, w: 800, h: 600 })
    for (const [w, h] of [[1, 1], [1, 5000], [5000, 1], [333, 777]]) {
      for (const ratio of [1, 4 / 5, 3 / 4, 4 / 3, 16 / 9, 9 / 16, 1000, 0.001]) {
        const c = cropRect(w, h, ratio)
        expect(c.w >= 1 && c.h >= 1 && c.x >= 0 && c.y >= 0 && c.x + c.w <= w && c.y + c.h <= h).toBe(true)
      }
    }
  })
})

it('swaps the sides on a quarter turn only', () => {
  expect(turned(400, 300, 0)).toEqual({ w: 400, h: 300 })
  expect(turned(400, 300, 90)).toEqual({ w: 300, h: 400 })
  expect(turned(400, 300, 180)).toEqual({ w: 400, h: 300 })
  expect(turned(400, 300, 270)).toEqual({ w: 300, h: 400 })
})

describe('fitBytes', () => {
  /** A pretend encoder: bytes grow with pixels and with quality, like JPEG does. */
  const jpeg = (base: number) => {
    const calls: [number, number][] = []
    const encode = async (scale: number, quality: number) => { calls.push([scale, quality]); return new Blob([new Uint8Array(Math.round(base * scale * scale * (0.2 + quality)))]) }
    return { encode, calls }
  }

  it('leaves a picture alone when it already fits or no limit is set', async () => {
    const a = jpeg(100_000)
    expect(await fitBytes(a.encode, 0, 0.8, true)).toMatchObject({ scale: 1, quality: 0.8 })
    expect(await fitBytes(a.encode, 500_000, 0.8, true)).toMatchObject({ scale: 1, quality: 0.8 })
    expect(a.calls).toEqual([[1, 0.8], [1, 0.8]])
  })

  it('lowers quality before it touches the size, and keeps as much quality as fits', async () => {
    const { encode } = jpeg(1_000_000)
    const out = await fitBytes(encode, 800_000, 0.9, true)
    expect(out.scale).toBe(1)
    expect(out.blob.size).toBeLessThanOrEqual(800_000)
    // Full size at 0.6 is exactly the limit; the search must land just under it, not at the floor.
    expect(out.quality).toBeGreaterThan(0.55)
    expect(out.quality).toBeLessThanOrEqual(0.6)
  })

  it('makes the picture smaller when even the lowest quality is too heavy', async () => {
    const { encode } = jpeg(10_000_000)
    const out = await fitBytes(encode, 200_000, 0.8, true)
    expect(out.blob.size).toBeLessThanOrEqual(200_000)
    expect(out.scale).toBeLessThan(1)
    // Not shrunk far more than needed: at least 60% of the allowance is used.
    expect(out.blob.size).toBeGreaterThan(120_000)
  })

  it('shrinks a format without quality settings', async () => {
    const calls: number[] = []
    const png = async (scale: number) => { calls.push(scale); return new Blob([new Uint8Array(Math.round(4_000_000 * scale * scale))]) }
    const out = await fitBytes(png, 500_000, 0.8, false)
    expect(out.blob.size).toBeLessThanOrEqual(500_000)
    expect(out.quality).toBe(0.8)
    expect(out.scale).toBeGreaterThan(0.25)
    expect(calls.length).toBeLessThanOrEqual(4)
  })

  it('gives back the lightest attempt when the limit cannot be met', async () => {
    const stubborn = async () => new Blob([new Uint8Array(5000)])
    const out = await fitBytes(stubborn, 100, 0.8, true)
    expect(out.blob.size).toBe(5000)
  })

  it('never asks for more than a handful of encodes', async () => {
    for (const [base, limit] of [[50_000_000, 100_000], [2_000_000, 1_900_000], [300_000, 1000]]) {
      const { encode, calls } = jpeg(base)
      await fitBytes(encode, limit, 0.8, true)
      expect(calls.length).toBeLessThanOrEqual(16)
    }
  })
})
