// Đấu bạn bè · 👀 Xem đối thủ vẽ: another player's live drawing glows in the
// air right in front of them, as a sigil the size of their screen. It is the
// same picture they see over their own view (readable, not mirrored), stood up
// between them and you. It replaces the small ink card that used to float over
// their head (the old renderer still uses that card).
//
// Data: rt.inkBoards (written by battle.tsx while the switch is on), keyed by
// fighter id. Points are in the drawer's card space (0..1 square, the screen's
// longer side = 1, x right, y down), so the drawer's screen centre is the sigil
// centre. Each stroke fades out with its age (DUEL_CONFIG.ink.fadeMs), and the
// whole drawing goes when its owner casts. No per-frame allocation.

import { getFighter } from '@/lib/games/doodle-duel/engine'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { inkStrokeAlpha } from '@/lib/games/doodle-duel/ink-sigil'
import { PLAYER_ID, Runtime } from '../../scene/runtime'
import type { PcContext, SceneLayer } from '../types'

/** HDR colours (additive): soft violet halo + near-white core; teammates in sky blue. */
const FOE_HALO: [number, number, number] = [0.62, 0.42, 1.25]
const FRIEND_HALO: [number, number, number] = [0.22, 0.72, 1.3]
const CORE: [number, number, number] = [1.5, 1.45, 1.7]

export function createInkSigilLayer(ctx: PcContext): SceneLayer {
  const fx = ctx.fx
  const cam = ctx.cam
  const G = DUEL_CONFIG.ink.sigil
  // the sigil's frame for the fighter being drawn
  let cx = 0
  let cy = 0
  let cz = 0
  let rx = 1
  let rz = 0
  let size = 1
  let halo = 0.1
  let core = 0.03
  // card point → world (same mapping as sigilOffset, inlined: no allocation)
  const wx = (x: number) => cx + rx * (x - 0.5) * size
  const wy = (y: number) => cy + (0.5 - y) * size
  const wz = (x: number) => cz + rz * (x - 0.5) * size

  return {
    update(rt: Runtime, _dt: number, now: number) {
      const boards = rt.inkBoards
      if (!boards) return
      const state = rt.state
      const me = getFighter(state, PLAYER_ID)
      for (const id in boards) {
        const board = boards[id]
        if (!board.strokes.length) continue
        const f = getFighter(state, id)
        if (!f || f.hp <= 0) continue
        // Stand the sigil up between them and you, facing you.
        let dx = cam.pos.x - f.body.x
        let dz = cam.pos.z - f.body.z
        const d = Math.hypot(dx, dz) || 1
        dx /= d
        dz /= d
        // Same numbers as inkSigilFrame(d), inlined (no allocation).
        const push = Math.min(G.ahead, d * 0.35)
        cx = f.body.x + dx * push
        cz = f.body.z + dz * push
        size = Math.max(G.size, G.perMetre * d)
        cy = Math.max(G.centreY, size / 2 + 0.05)
        halo = G.halo * size
        core = G.core * size
        // your right as you look at them
        rx = dz
        rz = -dx
        const friend = !!me && f.team === me.team
        const tint = friend ? FRIEND_HALO : FOE_HALO
        for (let s = 0; s < board.strokes.length; s++) {
          const st = board.strokes[s]
          const a = inkStrokeAlpha(st.at, now)
          if (a <= 0) continue
          let has = false
          let lx = 0
          let ly = 0
          let prev = -2
          for (let k = 0; k < st.chunks.length; k++) {
            const ch = st.chunks[k]
            // A lost chunk leaves a gap (as on the card).
            if (ch.c !== prev + 1) has = false
            prev = ch.c
            for (let i = 0; i < ch.pts.length; i++) {
              const x = ch.pts[i][0]
              const y = ch.pts[i][1]
              if (has) {
                const ax = wx(lx)
                const ay = wy(ly)
                const az = wz(lx)
                const bx = wx(x)
                const by = wy(y)
                const bz = wz(x)
                fx.segment(ax, ay, az, bx, by, bz, halo, tint[0] * a, tint[1] * a, tint[2] * a)
                fx.segment(ax, ay, az, bx, by, bz, core, CORE[0] * a, CORE[1] * a, CORE[2] * a)
              } else if (ch.pts.length === 1 && k === st.chunks.length - 1) {
                // a dot: the stroke has just begun
                fx.quad(wx(x), wy(y), wz(x), halo, halo, 'dot', tint[0] * a, tint[1] * a, tint[2] * a)
              }
              lx = x
              ly = y
              has = true
            }
          }
        }
      }
    },
    destroy() {},
  }
}
