/** @jest-environment jsdom */
import { LOBBY_CUES, LobbyCue, shouldDuck, soundLength, soundPeak } from '@/lib/games/doodle-duel/weapon-fx'
import {
  LOBBY_CUE_HAPTIC,
  LOBBY_CUE_IDS,
  LOBBY_CUE_PRIORITY,
  UI_CUE_GAP_MS,
  UI_GESTURE_WINDOW_MS,
  gestureRecent,
  markUiGesture,
  newUiCueGate,
  playLobbyCue,
  recordUiCue,
  resetUiSfx,
  tapCueFor,
  uiCueAllowed,
} from '@/lib/games/doodle-duel/ui-sfx'
import { setMuted } from '@/lib/games/doodle-duel/sfx'

const EXPECTED: LobbyCue[] = ['tick', 'toggleOn', 'toggleOff', 'open', 'close', 'equip', 'claim', 'error']

describe('doodle-duel lobby cue recipes', () => {
  it('has every lobby cue', () => {
    expect([...LOBBY_CUE_IDS].sort()).toEqual([...EXPECTED].sort())
  })

  it('each cue is short, quiet and never ducks the music', () => {
    for (const cue of EXPECTED) {
      const s = LOBBY_CUES[cue]
      expect(s.length).toBeGreaterThan(0)
      expect(soundLength(s)).toBeLessThanOrEqual(0.5)
      expect(soundPeak(s)).toBeLessThanOrEqual(0.5)
      expect(shouldDuck(s)).toBe(false)
      for (const x of s) {
        expect(x.vol).toBeGreaterThan(0)
        expect(x.vol).toBeLessThanOrEqual(0.35)
        expect(x.dur).toBeGreaterThan(0)
        expect(x.dur).toBeLessThanOrEqual(0.5)
        for (const f of [x.f, x.to ?? x.f]) {
          expect(f).toBeGreaterThanOrEqual(30)
          expect(f).toBeLessThanOrEqual(12000)
        }
      }
    }
  })

  it('every cue sounds different and is its own static array (playSound dedupes by identity)', () => {
    const keys = EXPECTED.map((c) => JSON.stringify(LOBBY_CUES[c]))
    expect(new Set(keys).size).toBe(EXPECTED.length)
    expect(new Set(EXPECTED.map((c) => LOBBY_CUES[c])).size).toBe(EXPECTED.length)
    expect(LOBBY_CUES.tick).toBe(LOBBY_CUES.tick)
  })

  it('the tick is the shortest, softest cue; toggle up rises and toggle down falls', () => {
    const tickLen = soundLength(LOBBY_CUES.tick)
    for (const c of EXPECTED) if (c !== 'tick') expect(soundLength(LOBBY_CUES[c])).toBeGreaterThan(tickLen)
    const last = (c: LobbyCue) => LOBBY_CUES[c][LOBBY_CUES[c].length - 1]
    expect(last('toggleOn').f).toBeGreaterThan(LOBBY_CUES.toggleOn[0].f)
    expect(last('toggleOff').f).toBeLessThan(LOBBY_CUES.toggleOff[0].f)
  })

  it('haptic buzzes stay a tick (≤ 10 ms) and plain ticks do not buzz', () => {
    expect(LOBBY_CUE_HAPTIC.tick).toBeNull()
    for (const c of EXPECTED) {
      const ms = LOBBY_CUE_HAPTIC[c]
      if (ms !== null) expect(ms).toBeLessThanOrEqual(10)
    }
  })
})

describe('doodle-duel tap → cue', () => {
  const html = (markup: string): HTMLElement => {
    document.body.innerHTML = markup
    return document.body.firstElementChild as HTMLElement
  }

  it('plain buttons / chips / tabs tick, also when the tap lands on an inner span', () => {
    const b = html('<button><span id="in">Chip</span></button>')
    expect(tapCueFor(b)).toBe('tick')
    expect(tapCueFor(document.getElementById('in'))).toBe('tick')
    expect(tapCueFor(html('<div role="tab">Tab</div>'))).toBe('tick')
  })

  it('switches play up / down by their state before the tap', () => {
    expect(tapCueFor(html('<button role="switch" aria-checked="false">x</button>'))).toBe('toggleOn')
    expect(tapCueFor(html('<button role="switch" aria-checked="true">x</button>'))).toBe('toggleOff')
  })

  it('data-sfx picks a cue or silences one; disabled taps bonk', () => {
    expect(tapCueFor(html('<button data-sfx="equip">Đeo</button>'))).toBe('equip')
    expect(tapCueFor(html('<div data-sfx="none"><button><i id="i">x</i></button></div>').querySelector('#i'))).toBeNull()
    expect(tapCueFor(html('<button data-sfx="bogus">x</button>'))).toBe('tick')
    expect(tapCueFor(html('<button disabled>x</button>'))).toBe('error')
    expect(tapCueFor(html('<div role="button" aria-disabled="true">x</div>'))).toBe('error')
  })

  it('non-controls and text / range inputs play nothing', () => {
    expect(tapCueFor(html('<p>text</p>'))).toBeNull()
    expect(tapCueFor(html('<input type="range" />'))).toBeNull()
    expect(tapCueFor(null)).toBeNull()
  })
})

describe('doodle-duel UI cue gate', () => {
  it('one tap plays one cue: a more important cue beats the tick, never the other way', () => {
    let g = recordUiCue(newUiCueGate(), 1000, 'open')
    expect(uiCueAllowed(g, 1005, 'tick')).toBe(false)
    expect(uiCueAllowed(g, 1005, 'close')).toBe(false)
    expect(uiCueAllowed(g, 1005, 'equip')).toBe(true)
    g = recordUiCue(newUiCueGate(), 1000, 'tick')
    expect(uiCueAllowed(g, 1010, 'open')).toBe(true)
    expect(uiCueAllowed(g, 1010, 'tick')).toBe(false)
    expect(uiCueAllowed(g, 1000 + UI_CUE_GAP_MS, 'tick')).toBe(true)
  })

  it('priorities: tick lowest, rewards highest', () => {
    for (const c of EXPECTED) if (c !== 'tick') expect(LOBBY_CUE_PRIORITY[c]).toBeGreaterThan(LOBBY_CUE_PRIORITY.tick)
    expect(LOBBY_CUE_PRIORITY.claim).toBeGreaterThan(LOBBY_CUE_PRIORITY.open)
  })

  it('cues need a real press just before them (nothing on page load)', () => {
    expect(gestureRecent(-1e9, 500)).toBe(false)
    expect(gestureRecent(400, 500)).toBe(true)
    expect(gestureRecent(0, UI_GESTURE_WINDOW_MS + 1)).toBe(false)
    setMuted(true) // no AudioContext in jsdom; the gate still decides
    resetUiSfx()
    expect(playLobbyCue('open', 100)).toBe(false)
    markUiGesture(200)
    expect(playLobbyCue('open', 210)).toBe(true)
    // Strict-mode remount / same tap: close + open again are swallowed.
    expect(playLobbyCue('close', 215)).toBe(false)
    expect(playLobbyCue('tick', 220)).toBe(false)
    expect(playLobbyCue('tick', 210 + UI_CUE_GAP_MS + 1)).toBe(true)
    resetUiSfx()
  })
})
