// Real Action — the phone's motion sensor, or a finger on the screen where there is none.
import { FingerSpin, Spin } from './spin'

type Asks = { requestPermission?: () => Promise<unknown> }

export class Motion {
  readonly finger = new FingerSpin()
  /** Counting a finger on the pad instead of the arm. */
  byFinger = false
  private spin = new Spin()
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
    if (!this.heard) this.byFinger = true
  }

  stop() {
    this.listening = false
    window.removeEventListener('devicemotion', this.read)
  }

  private read = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (!a || a.x === null || a.y === null || a.z === null) return
    this.heard = true
    this.spin.push({ x: a.x, y: a.y, z: a.z }, e.timeStamp || performance.now())
  }

  get hasSensor() { return this.heard }
  get turns() { return this.byFinger ? this.finger.turns : this.spin.turns }
  get shaky() { return !this.byFinger && this.spin.shaky }
  reset() {
    this.spin.reset()
    this.finger.reset()
  }
}

/** iPhones have no vibration for web pages; there it does nothing. */
export const buzz = (pattern: number | number[]) => { try { navigator.vibrate?.(pattern) } catch { /* not allowed yet */ } }
