// Real Action — the phone's motion sensor, or a finger on the screen where there is none.
import { FingerSpin, Spin } from './spin'
import { isApple, Roll } from './fruit'
import { Aim } from './ring'
import { calmed, Pitch } from './sumo'
import { loadHand, saveHand } from './room'
import { Flick, SOFT_PUSH, Stride, Taps } from './stride'
import { Buttons, type Held } from './orders'
import { Hop } from './skip'
import { Press, Tilt } from './tea'
import { Flat, Shaky } from './tray'

type Asks = { requestPermission?: () => Promise<unknown> }

export class Motion {
  readonly finger = new FingerSpin()
  /** Counting a finger on the pad instead of the arm. */
  byFinger = false
  readonly taps = new Taps()
  private spin = new Spin()
  private stride = new Stride()
  private soft = new Stride(SOFT_PUSH)
  private flick = new Flick()
  private tilt = new Tilt()
  readonly press = new Press()
  private flat = new Flat()
  /** The same for orders and dances, where nobody walks: it has to be quick. */
  private quick = new Flat(0.15)
  private shaking = new Shaky()
  readonly buttons = new Buttons()
  private roll = new Roll(loadHand().flipped ?? (typeof navigator !== 'undefined' && isApple(navigator.userAgent, navigator.maxTouchPoints)))
  private aim = new Aim()
  /** Where the hand pointed just before the latest swing, −1 left … 1 right. */
  aimed = 0
  private pitch = new Pitch()
  /** Where a finger holds the basket. */
  slide = 0
  /** And the same up and down, −1 up … 1 down. */
  slideY = 0
  swings = 0
  /** Date.now() of the last one. */
  swungAt = 0
  private feet = new Hop()
  /** Jumps, and Date.now() of when the last one left the floor. */
  hops = 0
  hoppedAt = 0
  /** The last one was the button. */
  tapped = false
  private heard = false
  private listening = false

  /** Call in the very tap that joins the room: iPhones refuse to ask later. */
  async start() {
    if (this.listening || typeof window === 'undefined') return
    if (typeof DeviceMotionEvent === 'undefined') { this.byFinger = true; return }
    // The answer does not matter: some browsers say no and send readings all the same. Readings are what counts.
    await (DeviceMotionEvent as unknown as Asks).requestPermission?.().catch(() => undefined)
    this.listening = true
    window.addEventListener('devicemotion', this.read)
    await new Promise((r) => setTimeout(r, 1200))
    if (!this.heard || loadHand().finger) this.byFinger = true
  }

  stop() {
    this.listening = false
    window.removeEventListener('devicemotion', this.read)
  }

  private read = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (!a || a.x === null || a.y === null || a.z === null) return
    this.heard = true
    const t = e.timeStamp || performance.now(), v = { x: a.x, y: a.y, z: a.z }
    this.spin.push(v, t)
    this.stride.push(v, t)
    this.soft.push(v, t)
    this.tilt.push(v, t)
    this.roll.push(v, t)
    this.aim.push(this.roll.lean, t)
    this.flat.push(v, t)
    this.quick.push(v, t)
    this.pitch.push(v, t)
    if (this.flick.push(v, t) && !this.byFinger) this.swing(this.aim.before(t) ?? 0)
    const up = this.feet.push(v, t)
    if (up !== null && !this.byFinger) this.hop(up)
  }

  /** `ago`: the feet left the floor so many ms before now. */
  hop(ago = 0, finger = false) { this.hops++; this.hoppedAt = Date.now() - ago; this.tapped = finger }

  swing(aimed = this.slide) {
    this.aimed = aimed
    this.swings++
    this.swungAt = Date.now()
  }

  /** Watch how hard the arm swings, or stop watching and go by it. */
  learn(on: boolean) { this.flick.learn(on) }
  /** How hard a swing has to be. */
  get needs() { return this.flick.needs }
  set needs(hard: number) { this.flick.needs = hard }

  get hasSensor() { return this.heard }
  get turns() { return this.byFinger ? this.finger.turns : this.spin.turns }
  get shaky() { return !this.byFinger && this.spin.shaky }
  get steps() { return this.byFinger ? this.taps.steps : this.stride.steps }
  /** The same while carrying a tray. */
  get softSteps() { return this.byFinger ? this.taps.steps : this.soft.steps }
  get moving() { return this.byFinger ? this.taps.moving(performance.now()) : this.stride.moving }
  get degrees() { return this.byFinger ? this.press.degrees(performance.now()) : this.tilt.degrees }
  /** Degrees away from lying flat. */
  get slope() { return this.byFinger ? this.shaking.degrees(performance.now()) : this.flat.degrees }
  /** Mochi Bảo: everything at once. */
  get held(): Held { return this.byFinger ? this.buttons.held(performance.now()) : { lean: this.lean, slope: this.quick.degrees, swings: this.swings } }
  /** A step with a finger. */
  step() { const t = performance.now(); this.taps.tap(t); this.shaking.tap(t) }
  /** For a phone that has left and right the other way round after all. */
  turnRound() { this.roll.flipped = !this.roll.flipped; saveHand({ flipped: this.roll.flipped }) }
  /** Finger or sensor, as somebody chose; a reloaded page remembers. */
  use(finger: boolean) { this.byFinger = finger; saveHand({ finger }); this.reset() }
  /** To the side, −1 left … 1 right. */
  get lean() { return this.byFinger ? this.slide : this.roll.lean }
  /** Húc Văng: to the sides, and away or towards oneself. */
  get steer() { return this.byFinger ? { x: this.slide, y: this.slideY } : { x: calmed(this.lean), y: calmed(this.pitch.tilt) } }
  /** The way it is held now counts as upright. */
  level() { this.tilt.level(); this.pitch.level() }
  reset() {
    this.swings = this.buttons.swings = this.hops = 0
    this.stride.reset()
    this.soft.reset()
    this.taps.reset()
    this.spin.reset()
    this.finger.reset()
  }
}

/** iPhones have no vibration for web pages: those beep instead. */
export const vibrates = () => typeof navigator !== 'undefined' && 'vibrate' in navigator
let voice: AudioContext | null = null
/** In the press that joins the room, or the phone stays silent. */
export function unlockBeeps() {
  if (vibrates()) return
  try {
    // Else the switch on the side of the phone silences web pages.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    if (!voice) {
      voice = new AudioContext()
      // A call or a locked screen puts it to sleep: wake it when they are back, and in any press.
      const wake = () => { if (voice && voice.state !== 'running') voice.resume().catch(() => undefined) }
      document.addEventListener('visibilitychange', wake)
      document.addEventListener('pointerdown', wake)
    }
    void voice.resume()
  } catch { /* then it is silent */ }
}
function beep(pattern: number | number[]) {
  if (!voice || voice.state !== 'running') return
  let at = voice.currentTime
  const ctx = voice, parts = typeof pattern === 'number' ? [pattern] : pattern
  parts.forEach((ms, i) => {
    if (i % 2 === 0) {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), end = at + Math.max(0.05, ms / 1000)
      osc.type = 'triangle'
      osc.frequency.value = ms > 100 ? 740 : 560
      gain.gain.setValueAtTime(0.3, at)
      gain.gain.exponentialRampToValueAtTime(0.001, end)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(at)
      osc.stop(end)
    }
    at += ms / 1000
  })
}
export const buzz = (pattern: number | number[]) => { try { if (vibrates()) navigator.vibrate(pattern); else beep(pattern) } catch { /* not allowed yet */ } }
