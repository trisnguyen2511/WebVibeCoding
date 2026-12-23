// The four stone tablets in front of the player (PlayCanvas renderer) show the
// player's cards. They are DISPLAY ONLY — never buttons: drawing works exactly as
// before. This maps the game state to what each tablet should look like, using
// the same rules as the HUD card row (hud-format.ts cardBlock). Pure.

import { GameState, getFighter, hasStatus, isSlotReady } from './engine'
import { CardBlock, cardBlock } from './hud-format'
import { GlyphId } from './glyphs'
import { getWeapon } from './weapons'

export interface TabletView {
  weaponId: string
  glyph: GlyphId
  /** The card is dealt (not spinning). */
  ready: boolean
  /** Why it can't be drawn now (null = it can). */
  block: CardBlock | null
  /** Dimmed: cooldown / stun / still being dealt / match not running. */
  dim: boolean
  /** The live drawing currently looks like this card. */
  matched: boolean
  /** Game time the card becomes ready (changes when it is re-dealt). */
  readyAt: number
}

/** Tablet views for the player's hand (empty when the player is missing). */
export function tabletViews(state: GameState, playerId: string, matchSlot: number | null): TabletView[] {
  const f = getFighter(state, playerId)
  if (!f) return []
  const cdLeft = f.drawReadyAt > state.time && state.phase === 'fight' ? f.drawReadyAt - state.time : null
  const stunned = hasStatus(state, f, 'stun')
  return f.cards.map((slot, i) => {
    const ready = isSlotReady(state, slot)
    const block = cardBlock({ phase: state.phase, ready, stunned, cooldownLeft: cdLeft })
    return {
      weaponId: slot.weaponId,
      glyph: getWeapon(slot.weaponId).glyph,
      ready,
      block,
      dim: block !== null && block !== 'countdown',
      matched: matchSlot === i,
      readyAt: slot.readyAt,
    }
  })
}

/** A slot was re-dealt (new weapon, or the same weapon dealt again): play the sink-and-rise. */
export function wasRedealt(prev: Pick<TabletView, 'weaponId' | 'readyAt'> | undefined, next: Pick<TabletView, 'weaponId' | 'readyAt'>): boolean {
  if (!prev) return false
  return prev.weaponId !== next.weaponId || next.readyAt > prev.readyAt + 1
}

/** Glow multiplier of a tablet face: matched cards blaze, blocked ones dim. */
export function tabletGlow(v: Pick<TabletView, 'dim' | 'matched' | 'ready'>): number {
  if (v.matched) return 2.4
  if (!v.ready) return 0.25
  return v.dim ? 0.35 : 1
}
