'use client'
import { useEffect, useRef } from 'react'
import { cellOf, isSmall, keyOf, kind, type World } from '@/lib/games/ar/world'
import { paintThing, thingOf } from './small-things'
import { blockSkins } from './textures'

/** The building seen from its front corner, drawn with the same skins as in the game. */
export function HousePicture({ blocks, className }: { blocks: World; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current
    const g = el?.getContext('2d')
    if (!el || !g || !blocks.size) return
    const cells = Array.from(blocks, ([key, type]) => ({ at: cellOf(key), type }))
    // One block: 2 wide, 1 deep and 1 more for its height… in the slanted picture.
    const flat = ([x, y, z]: readonly number[]) => [x - z, (x + z) / 2 - y * 1.15] as const
    const ends = cells.flatMap(({ at: [x, y, z] }) => [flat([x, y + 1, z]), flat([x + 1, y, z + 1]), flat([x + 1, y, z]), flat([x, y, z + 1])])
    const [l, t, r, b] = [Math.min(...ends.map((e) => e[0])), Math.min(...ends.map((e) => e[1])), Math.max(...ends.map((e) => e[0])), Math.max(...ends.map((e) => e[1]))]
    const { width, height } = el
    const k = Math.min((width - 8) / (r - l), (height - 8) / (b - t), 40)
    const skins = blockSkins()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, width, height)
    const wide = skins[0].side.width - 1
    cells.sort((p, q) => p.at[0] + p.at[1] + p.at[2] - q.at[0] - q.at[1] - q.at[2])
    for (const { at: [x, y, z], type } of cells) {
      const side = (corner: readonly number[], u: readonly number[], v: readonly number[], skin: HTMLCanvasElement, dark: number) => {
        const [ox, oy] = flat(corner)
        const [ux, uy] = flat(u)
        const [vx, vy] = flat(v)
        // A hair more than its place, or the background shines through the joints.
        g.setTransform((ux * k) / wide, (uy * k) / wide, (vx * k) / wide, (vy * k) / wide, width / 2 + (ox - (l + r) / 2) * k, height / 2 + (oy - (t + b) / 2) * k)
        g.drawImage(skin, 0, 0)
        if (!dark) return
        g.fillStyle = `rgb(74 38 52 / ${dark})`
        g.fillRect(0, 0, wide + 1, wide + 1)
      }
      const open = (a: number, c: number, d: number) => {
        const other = blocks.get(keyOf([a, c, d]))
        return other === undefined || (other !== type && (SEEN.has(other) || isSmall(other)))
      }
      const list = thingOf.get(type)
      if (list) {
        g.setTransform(1, 0, 0, 1, 0, 0)
        paintThing(g, list, ([a, b2, c]) => { const [px, py] = flat([x + 0.5 + a, y + b2, z + 0.5 + c]); return [width / 2 + (px - (l + r) / 2) * k, height / 2 + (py - (t + b) / 2) * k] }, k)
        continue
      }
      const skin = skins[type]
      const clear = SEEN.has(type)
      if (open(x, y + 1, z)) side([x, y + 1, z], [1, 0, 0], [0, 0, 1], skin.top, 0)
      if (open(x, y, z + 1)) side([x, y + 1, z + 1], [1, 0, 0], [0, -1, 0], skin.side, clear ? 0 : 0.16)
      if (open(x + 1, y, z)) side([x + 1, y + 1, z + 1], [0, 0, -1], [0, -1, 0], skin.side, clear ? 0 : 0.36)
    }
  }, [blocks])
  return <canvas ref={canvas} width={224} height={224} aria-hidden className={className} />
}
/** Glass and water: what is behind them shows. */
const SEEN = new Set([kind('glass'), kind('water')])
