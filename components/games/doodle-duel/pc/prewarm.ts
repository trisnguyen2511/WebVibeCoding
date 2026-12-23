// Shader pre-warm. PlayCanvas builds a shader the first time a material is
// drawn with a new mesh format / pass, which stalls that frame (on a phone,
// tens to hundreds of ms). Weapons only appear mid-fight, so without this the
// first cast, the first see-through shield and the first summoned creature
// each hitched once. During the loading screen and countdown we draw one of
// each kind, far too small to see, so every variant is compiled before the fight:
//   · a held item that casts a shadow (opponents' hands): opaque + glass, forward + shadow pass;
//   · your own see-through shield (the "ghost" look);
//   · a skinned creature (summons), and a skinned held one that casts a shadow;
//   · the shadow pass of arena props a little off-screen: for these frames the
//     sun's shadows reach much further, so props that only enter the shadow map
//     when the view moves (strafe, shake, turning in a party) compile now too.
// Cheap: a few cached item meshes that the match would build anyway; freed after WARM_FRAMES.

import * as pc from 'playcanvas'
import type { PcContext } from './types'
import { ItemView } from './weapons/item-view'

/** Frames the warm-up models stay drawn (async shader compiles get time to finish). */
export const WARM_FRAMES = 20

/** One item per shader variant the fight uses: [weapon id, look, casts a shadow]. */
export const WARM_ITEMS: readonly (readonly [string, 'held' | 'ghost' | 'creature', boolean])[] = [
  ['star-shield', 'held', true],
  ['star-shield', 'ghost', false],
  ['paper-dragon', 'creature', false],
  ['paper-dragon', 'held', true],
]

/** Sun shadow distance (m) while warming up. */
const WARM_SHADOW_DISTANCE = 70

export interface Prewarm {
  /** Call once per frame; returns true once done (then call destroy()). */
  step(): boolean
  destroy(): void
}

export function createPrewarm(ctx: PcContext): Prewarm {
  // In front of the eye (inside every frustum), scaled to well under a pixel.
  const root = new pc.Entity('prewarm')
  ctx.camera.addChild(root)
  root.setLocalPosition(0, 0, -0.5)
  root.setLocalScale(1e-4, 1e-4, 1e-4)
  const views: ItemView[] = []
  for (const [id, look, shadow] of WARM_ITEMS) {
    try {
      const v = new ItemView(ctx, root, ctx.masks.character, shadow)
      v.fxOn = false
      v.set(id, look)
      views.push(v)
    } catch {
      // A missing model must never block the match.
    }
  }
  const sun = ctx.app.root.findByName('sun')
  const light = sun instanceof pc.Entity && sun.light && sun.light.castShadows ? sun.light : null
  const shadowDistance = light ? light.shadowDistance : 0
  if (light) light.shadowDistance = Math.max(shadowDistance, WARM_SHADOW_DISTANCE)
  let frames = 0
  return {
    step() {
      frames++
      return frames >= WARM_FRAMES
    },
    destroy() {
      if (light) light.shadowDistance = shadowDistance
      for (const v of views) v.destroy()
      views.length = 0
      root.destroy()
    },
  }
}
