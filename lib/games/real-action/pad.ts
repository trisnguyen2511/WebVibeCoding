// Real Action — what a phone knows and says while it is a controller. The screen in `phone.tsx` only shows this.
import { buzz, Motion } from './motion'
import { TRY_TAPS, TRY_TURNS } from './pace'
import { PhoneLine } from './room'
import type { PhoneSays, TvSays, Wish } from './wire'

type Sensor = Pick<Motion, 'turns' | 'shaky' | 'reset'>

export class Pad {
  turns = 0
  count = 0
  ms: number | null = null
  ready = false
  shaky = false
  /** The race is on, by this phone's clock. */
  live = false
  private wish: PhoneSays['wish'] = null
  private part = ''
  private rank = 0

  constructor(readonly id: string, readonly name: string, readonly line: PhoneLine, private motion: Sensor) {}

  get tv(): TvSays | null { return this.line.tv }
  get me() { return this.tv?.people.find((p) => p.id === this.id) ?? null }
  get captain() { return this.tv?.captain === this.id }

  ask(what: Wish) {
    this.wish = { n: (this.wish?.n ?? 0) + 1, what }
    this.tick()
  }

  private get counting() { return this.tv?.game === 'dem-chim' && !!this.me?.playing && (this.tv.phase === 'try' ? !this.ready : this.live && this.ms === null) }

  plus() {
    if (!this.counting || this.count >= 99) return
    this.count++
    buzz(18)
    this.tick()
  }
  again() {
    if (!this.counting) return
    this.count = 0
    this.tick()
  }
  done(now = Date.now()) {
    if (!this.counting || this.count < 1) return
    if (this.tv?.phase === 'try') this.ready = this.count >= TRY_TAPS
    else this.ms = Math.max(0, now - this.line.goAt)
    buzz(60)
    this.tick(now)
  }

  /** About fifteen times a second, and at every press. */
  tick(now = Date.now()) {
    const { tv } = this
    const racing = tv?.phase === 'count' || tv?.phase === 'play'
    const part = tv ? `${tv.step}:${racing ? 'go' : tv.phase}` : ''
    if (part !== this.part) {
      this.part = part
      // The result stays on the phone while the TV reads it out.
      if (racing || tv?.phase === 'try') {
        this.turns = this.count = 0
        this.ms = null
        this.ready = this.live = false
        this.motion.reset()
      } else this.live = false
      if (tv?.phase === 'reveal') buzz([60, 50, 160])
    }
    if (tv && this.me?.playing) {
      if (racing && !this.live && now >= this.line.goAt) {
        this.live = true
        this.motion.reset()
        buzz(120)
      }
      if (tv.game === 'quan-giay' && (tv.phase === 'try' || this.live)) {
        this.shaky = this.motion.shaky
        if (this.ms === null) this.turns = Math.min(this.motion.turns, racing ? tv.goal : TRY_TURNS)
        if (tv.phase === 'try' && !this.ready && this.turns >= TRY_TURNS) { this.ready = true; buzz(60) }
        if (this.live && this.ms === null && this.turns >= tv.goal) { this.ms = now - this.line.goAt; buzz([80, 40, 80, 40, 200]) }
      } else this.shaky = false
    }
    const rank = this.me?.rank ?? 0
    if (rank !== this.rank) {
      this.rank = rank
      if (rank === 1) buzz([100, 60, 100, 60, 300])
    }
    this.line.tick(this.says, now)
  }

  get says(): PhoneSays {
    return {
      t: 'phone', id: this.id, name: this.name, step: this.tv?.step ?? '', ready: this.ready, turns: Math.round(this.turns * 100) / 100,
      shaky: this.shaky, count: this.count, ms: this.ms === null ? null : Math.round(this.ms), wish: this.wish,
    }
  }

  /** All that the screen shows, as one string: redraw when it changes. */
  get look() {
    return JSON.stringify([this.line.state, this.line.slow, { ...this.tv, startsIn: 0 }, this.count, this.ms, this.ready, this.live, this.shaky, Math.round(this.turns * 20)])
  }

  leave() { this.line.close(this.says) }
}
