// Real Action — what a phone knows and says while it is a controller. The screen in `phone.tsx` only shows this.
import { buzz, Motion } from './motion'
import { distance, GRACE_MS, lightAt, lights, type Change, type Light } from './lights'
import { Angler, LINES, type Line } from './fishing'
import { cueOf, judge, POT_MS, type Blow } from './pots'
import { Basket, drops, packX, type Landed } from './fruit'
import { beatAt, Puller, type Pull } from './rope'
import { Pour } from './tea'
import { TRY_FISH, TRY_LEANS, TRY_POUR, TRY_STEPS, TRY_SWINGS, TRY_TAPS, TRY_TURNS } from './pace'
import { PhoneLine } from './room'
import type { PhoneSays, TvSays, Wish } from './wire'

type Sensor = Pick<Motion, 'turns' | 'shaky' | 'steps' | 'moving' | 'swings' | 'swungAt' | 'reset' | 'learn' | 'degrees' | 'level' | 'lean'>

export class Pad {
  turns = 0
  count = 0
  ms: number | null = null
  ready = false
  shaky = false
  /** The race is on, by this phone's clock. */
  live = false
  /** Đèn Xanh Đèn Đỏ, by this phone's clock. */
  light: Light = 'xanh'
  /** When last caught. */
  caughtAt = -Infinity
  /** Đập Niêu: what came of the swing. */
  blow: Blow | null = null
  /** Câu Cá: the line of this phone. */
  angler: Angler | null = null
  private pour: Pour | null = null
  private puller: Puller | null = null
  private basket: Basket | null = null
  /** Hứng Quả: what came down last, and when. */
  landed: Landed | null = null
  private landedAt = 0
  /** Kéo Co: beats felt so far. */
  private heard = 0
  private felt: Line = 'wait'
  private struckAt = 0
  private lamps: Change[] = []
  /** Caught during this red already, and what was counted while nothing should be. */
  private caughtIn = -1
  private heldBack = 0
  private seen = 0
  private wish: PhoneSays['wish'] = null
  private part = ''
  private learning = false
  private rank = 0

  constructor(readonly id: string, readonly name: string, readonly line: PhoneLine, private motion: Sensor, private face: number | null = null) {}

  /** Another animal, if nobody has it. */
  be(face: number) {
    if (this.tv?.people.some((p) => p.face === face)) return
    this.face = face
    buzz(25)
    this.tick()
  }

  get tv(): TvSays | null { return this.line.tv }
  get me() { return this.tv?.people.find((p) => p.id === this.id) ?? null }
  get captain() { return this.tv?.captain === this.id }

  ask(what: Wish) {
    this.wish = { n: (this.wish?.n ?? 0) + 1, what }
    this.tick()
  }

  private get counting() { return this.tv?.game === 'dem-chim' && !!this.me?.playing && (this.tv.phase === 'try' ? !this.ready : this.live && this.ms === null) }

  private hops = 0
  private shaken = 0
  /** The animal on the TV jumps. */
  hop(now = Date.now()) {
    this.hops++
    buzz(25)
    this.line.tick(this.says, now)
  }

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
        this.light = 'xanh'
        this.blow = null
        this.caughtIn = -1
        this.caughtAt = -Infinity
        this.heldBack = this.seen = 0
        this.lamps = tv?.game === 'den-do' ? lights(tv.seed, tv.size) : []
        this.angler = tv?.game === 'cau-ca' && racing ? new Angler(tv.seed, tv.size) : null
        this.felt = 'wait'
        this.struckAt = -1
        this.pour = tv?.game === 'rot-tra' && racing ? new Pour(tv.size) : null
        this.puller = tv?.game === 'keo-co' && racing ? new Puller(tv.size) : null
        this.heard = 0
        this.basket = tv?.game === 'hung-qua' && racing ? new Basket(drops(tv.seed, tv.size)) : null
        this.landed = null
        this.motion.level()
        this.motion.reset()
        if (tv?.game === 'dap-nieu' || tv?.game === 'keo-co') { if (tv.phase === 'try') this.motion.learn(true); else if (this.learning) this.motion.learn(false) }
        this.learning = tv?.phase === 'try'
      } else this.live = false
      if (tv?.phase === 'reveal') buzz([60, 50, 160])
    }
    if (tv && this.me?.playing) {
      if (racing && !this.live && now >= this.line.goAt) {
        this.live = true
        this.motion.reset()
        this.motion.level()
        buzz(120)
      }
      if (tv.game === 'quan-giay' && (tv.phase === 'try' || this.live)) {
        this.shaky = this.motion.shaky
        if (this.ms === null) this.turns = Math.min(this.motion.turns, racing ? tv.goal : TRY_TURNS)
        if (tv.phase === 'try' && !this.ready && this.turns >= TRY_TURNS) { this.ready = true; buzz(60) }
        if (this.live && this.ms === null && this.turns >= tv.goal) { this.ms = now - this.line.goAt; buzz([80, 40, 80, 40, 200]) }
      } else this.shaky = false
      if (tv.game === 'den-do' && (tv.phase === 'try' || this.live)) this.run(now)
      if (tv.game === 'dap-nieu' && (tv.phase === 'try' || this.live)) this.hit()
      if (tv.game === 'cau-ca' && (tv.phase === 'try' || this.live)) this.fish(now)
      if (tv.game === 'rot-tra' && (tv.phase === 'try' || this.live)) this.tea(now)
      if (tv.game === 'hung-qua' && (tv.phase === 'try' || this.live)) this.gather(now)
      if (tv.game === 'keo-co') { if (tv.phase === 'try') this.hit(); else if (this.live) this.tug(now) }
    }
    // Between games a swing of the arm is a jump.
    if (this.motion.swings !== this.shaken) {
      if (this.motion.swings > this.shaken && tv && (tv.phase === 'lobby' || tv.phase === 'board')) this.hop(now)
      this.shaken = this.motion.swings
    }
    // Somebody was quicker: do not keep waiting for that animal.
    if (tv && this.me && tv.people.some((p) => p.id !== this.id && p.face === this.face)) this.face = this.me.face
    const rank = this.me?.rank ?? 0
    if (rank !== this.rank) {
      this.rank = rank
      if (rank === 1) buzz([100, 60, 100, 60, 300])
    }
    this.line.tick(this.says, now)
  }

  private run(now: number) {
    const { tv } = this
    if (!tv || this.ms !== null) return
    const steps = this.motion.steps
    if (tv.phase === 'try') {
      this.turns = Math.min(steps, TRY_STEPS)
      if (!this.ready && this.turns >= TRY_STEPS) { this.ready = true; buzz(60) }
      return
    }
    const ms = now - this.line.goAt, lamp = lightAt(this.lamps, ms)
    if (lamp.light !== this.light) {
      this.light = lamp.light
      if (this.light !== 'xanh') buzz(this.light === 'vang' ? 40 : [90, 40, 90])
    }
    // On red no step counts, not even in the time that is forgiven.
    if (this.light === 'do') this.heldBack += steps - this.seen
    this.seen = steps
    if (this.light === 'do' && ms - lamp.at > GRACE_MS && this.caughtIn !== lamp.at && this.motion.moving) {
      this.caughtIn = lamp.at
      this.caughtAt = now
      this.count++
      buzz([200, 60, 200])
    }
    this.turns = steps - this.heldBack
    if (distance(this.turns, this.count) >= tv.goal) { this.ms = ms; buzz([80, 40, 80, 40, 200]) }
  }

  private hit() {
    const { tv, motion } = this
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') {
      const before = this.turns
      this.turns = Math.min(motion.swings, TRY_SWINGS)
      if (this.turns > before) buzz(60)
      if (this.turns >= TRY_SWINGS) this.ready = true
    } else if (motion.swings) {
      const cue = cueOf(tv.seed, tv.size, tv.round), ms = Math.max(0, motion.swungAt - this.line.goAt)
      if (ms > cue.pot + POT_MS) return
      this.ms = ms
      this.blow = judge(ms, cue).blow
      buzz(this.blow === 'hit' ? 140 : [60, 50, 60, 50, 60])
    }
  }

  private fish(now: number) {
    const { tv, motion, angler } = this
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') {
      // First the strike, then the winding.
      if (this.struckAt < 0) {
        if (!motion.swings) return
        this.struckAt = motion.turns
        buzz(60)
      }
      this.turns = Math.min(TRY_FISH, 1 + Math.max(0, motion.turns - this.struckAt))
      if (!this.ready && this.turns >= TRY_FISH) { this.ready = true; buzz(60) }
      return
    }
    if (!angler) return
    angler.tick(now - this.line.goAt, motion.swings, motion.turns)
    this.turns = angler.done
    this.count = LINES.indexOf(angler.line)
    this.ms = angler.ms
    if (angler.line === this.felt) return
    this.felt = angler.line
    const feel: Partial<Record<Line, number | number[]>> = { nibble: 35, bite: [220, 40, 220, 40, 220, 40, 220], reel: 60, land: [60, 40, 140], early: [60, 50, 60], gone: [60, 50, 60] }
    const pattern = feel[angler.line]
    if (pattern) buzz(pattern)
  }

  /** Kéo Co: how the latest pull was. */
  get pull(): Pull { return this.puller?.last ?? 'none' }
  private tug(now: number) {
    const { tv, motion, puller } = this
    if (!tv || !puller || tv.phase !== 'play') return
    // The beat can be felt as well as heard.
    const { n } = beatAt(tv.size, now - this.line.goAt)
    if (n > this.heard) { this.heard = n; buzz(30) }
    if (!puller.tick(motion.swings, motion.swungAt - this.line.goAt)) return
    this.turns = puller.power
    this.count = puller.code
    if (puller.last === 'clean') buzz(90)
  }

  /** Hứng Quả: fruit in the basket. */
  get got() { return this.basket?.got ?? 0 }
  private gather(now: number) {
    const { tv, motion, basket } = this, x = motion.lean
    if (!tv || this.ms !== null) return
    this.count = packX(x)
    if (tv.phase === 'try') {
      if (this.turns < 1 && x < -0.6) { this.turns = 1; buzz(60) }
      if (this.turns === 1 && x > 0.6) { this.turns = TRY_LEANS; this.ready = true; buzz(60) }
      return
    }
    if (!basket) return
    for (const what of basket.tick(now - this.line.goAt, x)) {
      if (what === 'dodged') continue
      this.landed = what
      this.landedAt = now
      buzz(what === 'caught' ? 30 : what === 'lost' ? [50, 40, 50] : [200, 60, 200])
    }
    if (now - this.landedAt > 700) this.landed = null
    this.turns = basket.lost
    this.ms = basket.ms
  }

  private tea(now: number) {
    const { tv, motion, pour } = this
    if (!tv || this.ms !== null) return
    this.count = Math.round(Math.min(99, motion.degrees))
    if (tv.phase === 'try') {
      if (this.turns < 1 && this.count > 50) { this.turns = 1; buzz(60) }
      if (this.turns === 1 && this.count < 22) { this.turns = TRY_POUR; this.ready = true; buzz(60) }
      return
    }
    if (!pour) return
    const before = Math.floor(this.turns / 10)
    pour.tick(now - this.line.goAt, motion.degrees)
    this.turns = pour.level
    // One can feel how much has gone in.
    if (Math.floor(this.turns / 10) > before) buzz(20)
    if (pour.ms !== null) { this.ms = pour.ms; buzz(this.turns > 100 ? [60, 50, 60, 50, 60] : 90) }
  }

  get says(): PhoneSays {
    return {
      t: 'phone', id: this.id, name: this.name, face: this.face, step: this.tv?.step ?? '', ready: this.ready, turns: Math.round(this.turns * 100) / 100,
      shaky: this.shaky, count: this.count, ms: this.ms === null ? null : Math.round(this.ms), wish: this.wish, hops: this.hops,
    }
  }

  /** All that the screen shows, as one string: redraw when it changes. */
  get look() {
    return JSON.stringify([this.line.state, this.line.slow, { ...this.tv, startsIn: 0 }, this.count, this.ms, this.ready, this.live, this.light, Date.now() - this.caughtAt < 900, this.shaky, Math.round(this.turns * 20)])
  }

  leave() { this.line.close(this.says) }
}
