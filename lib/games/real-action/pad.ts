// Real Action — what a phone knows and says while it is a controller. The screen in `phone.tsx` only shows this.
import { buzz, Motion } from './motion'
import { distance, FALL_STEPS, GRACE_MS, lightAt, lights, type Change, type Light } from './lights'
import { Angler, LINES, type Line } from './fishing'
import { cueOf, judge, POT_MS, type Blow } from './pots'
import { Basket, drops, packX, readDown, type Landed } from './fruit'
import { beatAt, Puller, type Pull } from './rope'
import { Pour } from './tea'
import { Listener, orders, packOrder, readOrder, swung, type Move } from './orders'
import { jumperOf, packSkip, readSkip, ropeTurns, type Jumper } from './skip'
import { packWalk, readWalk, Walker } from './balance'
import { Cradle, feelOf, LULL_GOAL, packLull, Rocking, TRY_LULL, TRY_WANT } from './lull'
import { Balloon, rubberOf } from './pump'
import { packShakes } from './bomb'
import { Dancer, danceOf } from './dance'
import { ducksOf, reachOf, Thrower } from './ring'
import { packPick, SKIP } from './mime'
import { packTilt } from './sumo'
import { Drummer, songEnd, songOf, type Blown } from './drum'
import { KID } from './kid'
import { packTray, readTray, Waiter } from './tray'
import { TRY_FISH, TRY_HOPS, TRY_LEANS, TRY_ORDERS, TRY_ROLLS, TRY_POUR, TRY_PUMPS, TRY_STEPS, TRY_SWINGS, TRY_BEAST, TRY_TAPS, TRY_TURNS } from './pace'
import { loadArms, PhoneLine, saveArms } from './room'
import { SWING } from './stride'
import { SIDED, TOGETHER, type GameId } from './games'
import type { PhoneSays, TvSays, Wish } from './wire'

type Sensor = Pick<Motion, 'turns' | 'shaky' | 'steps' | 'moving' | 'swings' | 'swungAt' | 'aimed' | 'steer' | 'reset' | 'learn' | 'degrees' | 'level' | 'lean' | 'needs' | 'slope' | 'softSteps' | 'held' | 'hops' | 'hoppedAt' | 'tapped'>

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
  /** Ném Vòng. */
  thrower: Thrower | null = null
  /** Nhớ Điệu. */
  dancer: Dancer | null = null
  private danceFrom = 0
  /** Gõ Trống. */
  private drummer: Drummer | null = null
  private songEnd = 0
  /** Bưng Phở. */
  waiter: Waiter | null = null
  /** Mochi Bảo, and when it last answered. */
  listener: Listener | null = null
  private answeredAt = -Infinity
  private slope = 90
  /** Nhảy Dây, and when it last tripped. */
  jumper: Jumper | null = null
  private trippedAt = -Infinity
  /** Đi Dây. */
  walker: Walker | null = null
  cradle: Cradle | null = null
  /** Bơm Bóng, and which warning has been felt. */
  balloon: Balloon | null = null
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
  /** Whose swing is being learnt, and how hard it was in which game. */
  private learning: GameId | null = null
  private arms = loadArms()
  /** Reloaded in the middle of a round: waiting for the TV to say how far we were, and then that. */
  private adrift = false
  private base = 0
  /** What a turn or a step is worth. */
  private arm = 1
  /** How far the pot leaned at most while trying. */
  private leaned = 0
  /** When trying began. */
  private triedAt = 0
  private rank = 0

  constructor(readonly id: string, readonly name: string, readonly line: PhoneLine, private motion: Sensor, private face: number | null = null, public kid = false) {}

  /** "Chế độ bé", from the next game on. */
  beKid(on: boolean) { this.kid = on; this.tick() }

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
    // The time, so that the wishes of a reloaded page are newer than those of the page before.
    this.wish = { n: Math.max(Date.now(), (this.wish?.n ?? 0) + 1), what }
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
    const { me } = this
    this.adrift = this.part === '' && tv?.phase === 'play' && !!me?.playing && me.was === null
    if (this.adrift) return this.line.tick(this.says, now)
    const was = this.part === '' && tv?.phase === 'play' && me?.playing ? me.was : null, falls = tv?.game === 'den-do' ? was?.count ?? 0 : 0
    // Where the TV counts, `turns` is no count but a moment; an old one must not come again.
    const base = tv?.crew || tv?.boats ? 0 : (was?.turns ?? 0) + falls * FALL_STEPS
    const part = tv ? `${tv.step}:${racing ? 'go' : tv.phase}` : ''
    if (part !== this.part) {
      this.part = part
      // Not 0 for a page that was reloaded on the way.
      const late = tv?.phase === 'play' ? Math.max(0, now - this.line.goAt) : 0
      this.swinging(tv)
      // The result stays on the phone while the TV reads it out.
      if (racing || tv?.phase === 'try') {
        this.base = this.turns = base
        this.count = tv?.game === 'dien-xem' ? 0 : tv?.game === 'nghieng-mam' || tv?.game === 'me-cung' || tv?.game === 'bat-ma' || tv?.game === 'but-chung' || tv?.game === 'hop-y' || tv?.game === 'da-bong' ? packTilt(0, 0) : tv?.game === 'hung-qua' || tv?.game === 'nem-vong' || (tv && (TOGETHER.includes(tv.game) || SIDED.includes(tv.game))) ? packX(0) : tv?.game === 'huc-vang' ? packTilt(0, 0) : was?.count ?? 0
        const kid = !!me?.kid
        this.arm = kid ? KID.arm : 1
        this.leaned = 0
        this.triedAt = now
        this.ms = was?.ms ?? null
        this.ready = this.live = false
        this.light = 'xanh'
        this.blow = tv?.game === 'dap-nieu' && was?.ms ? judge(was.ms, cueOf(tv.seed, tv.size, tv.round)).blow : null
        this.caughtIn = -1
        this.caughtAt = -Infinity
        this.heldBack = this.seen = 0
        this.lamps = tv?.game === 'den-do' ? lights(tv.seed, tv.size) : []
        this.angler = tv?.game === 'cau-ca' && racing ? new Angler(tv.seed, tv.size, Math.floor(base), late, kid ? KID.bite : 1) : null
        this.felt = 'wait'
        this.struckAt = -1
        this.pour = tv?.game === 'rot-tra' && racing ? new Pour(tv.size, base, late) : null
        this.puller = tv?.game === 'keo-co' && racing ? new Puller(tv.size, base, kid ? KID.beat : 1) : null
        this.heard = 0
        this.jumper = tv?.game === 'nhay-day' && racing ? jumperOf(ropeTurns(tv.seed, tv.size), kid, was ? { trips: was.turns, n: readSkip(was.count).n, from: late } : undefined) : null
        this.listener = tv?.game === 'mochi-bao' && racing ? new Listener(orders(tv.seed, tv.size), kid, was ? { total: was.turns, n: readOrder(was.count).n } : undefined) : null
        this.waiter = tv?.game === 'bung-pho' ? new Waiter(tv.size, kid ? KID.slip : 1, base, readTray(was?.count ?? 0).spills, late) : null
        this.basket = tv?.game === 'hung-qua' && racing ? new Basket(drops(tv.seed, tv.size), kid ? KID.basket : 1, { lost: base, down: was?.down ?? 0, from: late }) : null
        this.cradle = tv?.game === 'ru-ngu' && racing ? new Cradle(tv.seed, tv.size, kid ? KID.hush : 1, was?.turns ?? 0, 0, late) : null
        this.walker = tv?.game === 'di-day' && racing ? new Walker(tv.seed, tv.size, kid ? KID.sway : 1, base, readWalk(was?.count ?? 0).falls, late) : null
        this.balloon = tv?.game === 'bom-bong' && racing ? new Balloon(rubberOf(tv.seed, tv.size, tv.round), base, late) : null
        this.thrower = tv?.game === 'nem-vong' && racing ? new Thrower(ducksOf(tv.seed, tv.size), reachOf(tv.size) * (kid ? KID.basket : 1), base, was ? readDown(was.count) : 0) : null
        const dance = tv?.game === 'nho-dieu' && racing ? danceOf(tv.seed, tv.size, tv.round) : null
        this.dancer = dance ? new Dancer(dance, Math.floor(base), was?.count ?? 0) : null
        this.danceFrom = dance?.from ?? 0
        const song = tv?.game === 'go-trong' && racing ? songOf(tv.seed, tv.size) : null
        this.drummer = song ? new Drummer(song, kid ? KID.beat : 1, base, late) : null
        this.songEnd = song ? songEnd(song) : 0
        this.landed = null
        this.motion.level()
        this.motion.reset()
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
        if (this.ms === null) this.turns = Math.min(this.base + this.motion.turns * this.arm, racing ? tv.goal : TRY_TURNS)
        if (tv.phase === 'try' && !this.ready && this.turns >= TRY_TURNS) { this.ready = true; buzz(60) }
        if (this.live && this.ms === null && this.turns >= tv.goal) { this.ms = now - this.line.goAt; buzz([80, 40, 80, 40, 200]) }
      } else this.shaky = false
      if (tv.game === 'den-do' && (tv.phase === 'try' || this.live)) this.run(now)
      if (tv.game === 'dap-nieu' && (tv.phase === 'try' || this.live)) this.hit()
      if (tv.game === 'cau-ca' && (tv.phase === 'try' || this.live)) this.fish(now)
      if (tv.game === 'rot-tra' && (tv.phase === 'try' || this.live)) this.tea(now)
      if ((tv.game === 'hung-qua' || tv.game === 'cheo-thuyen') && (tv.phase === 'try' || this.live)) this.gather(now)
      if (tv.game === 'bung-pho' && (tv.phase === 'try' || this.live)) this.carry(now)
      if (tv.game === 'mochi-bao' && (tv.phase === 'try' || this.live)) this.obey(now)
      if (tv.game === 'nhay-day' && (tv.phase === 'try' || this.live)) this.skip(now)
      if (tv.game === 'ru-ngu' && (tv.phase === 'try' || this.live)) this.lull(now)
      if (tv.game === 'di-day' && (tv.phase === 'try' || this.live)) this.balance(now)
      if (tv.game === 'bom-bong' && (tv.phase === 'try' || this.live)) this.pump(now)
      if (tv.game === 'chuyen-bom' && (tv.phase === 'try' || this.live)) this.throwing(now)
      if (tv.game === 'nem-vong' && (tv.phase === 'try' || this.live)) this.toss(now)
      if ((tv.game === 'huc-vang' || tv.game === 'nghieng-mam' || tv.game === 'me-cung' || tv.game === 'bat-ma' || tv.game === 'but-chung' || tv.game === 'hop-y' || tv.game === 'da-bong') && (tv.phase === 'try' || this.live)) this.roll()
      if (tv.game === 'nho-dieu') { if (tv.phase === 'try') this.obey(now); else if (this.live) this.dancing(now) }
      if (tv.game === 'go-trong') { if (tv.phase === 'try') this.hit(); else if (this.live) this.drum(now) }
      if ((tv.game === 'tang-bong' || tv.game === 'danh-quai' || tv.game === 'xep-banh' || tv.game === 'keo-cua' || tv.game === 'phi-thuyen' || tv.game === 'thuyen-rong' || tv.game === 'bong-chuyen' || tv.game === 'ban-nhac') && (tv.phase === 'try' || this.live)) this.join()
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

  /** Every game goes by the arm it has seen; what was learnt in one is no measure for another. */
  private swinging(tv: TvSays | null) {
    if (this.learning) {
      this.motion.learn(false)
      if (this.ready) saveArms(this.arms = { ...this.arms, [this.learning]: this.motion.needs })
    }
    this.learning = tv?.phase === 'try' && (tv.game === 'dap-nieu' || SIDED.includes(tv.game) || tv.game === 'tang-bong' || tv.game === 'xep-banh' || tv.game === 'keo-cua' || tv.game === 'go-trong' || tv.game === 'nem-vong') ? tv.game : null
    if (this.learning) this.motion.learn(true)
    // Mochi Bảo never asks for more than usual, and for no more while playing than while trying.
    else if (tv?.game === 'mochi-bao' || tv?.game === 'nho-dieu' || tv?.game === 'danh-quai' || tv?.game === 'phi-thuyen') this.motion.needs = Math.min(SWING, this.arms['dap-nieu'] ?? SWING)
    else this.motion.needs = (tv && (tv.phase === 'count' || tv.phase === 'play') && this.arms[tv.game]) || SWING
  }

  private run(now: number) {
    const { tv } = this
    if (!tv || this.ms !== null) return
    const steps = this.motion.steps * this.arm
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
    this.turns = this.base + steps - this.heldBack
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
    angler.tick(now - this.line.goAt, motion.swings, motion.turns * this.arm)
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

  /** Nhớ Điệu: Mochi is done, now it is this player's turn. */
  get myTurn() { return this.live && !!this.dancer && this.ms === null && Date.now() - this.line.goAt >= this.danceFrom }
  private dancing(now: number) {
    const { dancer } = this
    if (!dancer || this.ms !== null) return
    if (dancer.tick(now - this.line.goAt, this.motion.held)) buzz(dancer.last === 'right' ? 60 : [150, 60, 150])
    this.turns = dancer.n
    this.count = dancer.slips
    this.ms = dancer.ms
  }

  /** Gõ Trống: how the latest blow was, and how many good ones in a row. */
  get blown(): Blown { return this.drummer?.last ?? 'none' }
  get streak() { return this.drummer?.streak ?? 0 }
  private drum(now: number) {
    const { motion, drummer } = this, { goAt } = this.line
    if (!drummer || this.ms !== null) return
    if (drummer.tick(now - goAt, motion.swings, motion.swungAt - goAt, motion.steps) && drummer.last !== 'miss') buzz(drummer.last === 'great' ? 70 : 25)
    this.turns = drummer.points
    this.count = drummer.code
    if (now - goAt >= this.songEnd) { this.ms = this.songEnd; buzz([80, 40, 200]) }
  }

  /** Hứng Quả: fruit in the basket. */
  get got() { return this.basket?.got ?? 0 }
  /** Húc Văng: lying below, waiting to come back. */
  get fallen() { const { tv } = this; return this.live && !!tv?.arena?.find((a) => a.id === this.id)?.out }
  private rolled = 0
  private bumps = 0
  private wasOut = false
  private roll() {
    const { tv, motion } = this, { x, y } = motion.steer
    if (!tv) return
    this.count = packTilt(x, y)
    if (tv.phase === 'try') {
      if (this.ready) return
      // All four ways, in any order; one bit for each.
      if (!this.turns) { this.rolled = 0; this.told = { move: '', got: 0, bad: 0 } }
      this.rolled |= (x < -0.55 ? 1 : 0) | (x > 0.55 ? 2 : 0) | (y < -0.55 ? 4 : 0) | (y > 0.55 ? 8 : 0)
      const ways = [1, 2, 4, 8].filter((w) => this.rolled & w).length
      if (ways > this.turns) buzz(60)
      this.turns = ways
      if (ways >= TRY_ROLLS) this.ready = true
      return
    }
    // Nghiêng Mâm: what the ball has met.
    if (tv.crew) { const { got, bad } = tv.crew; if (bad > this.told.bad) buzz([220, 60, 220]); else if (got > this.told.got) buzz(45); this.told = { move: '', got, bad }; return }
    const mine = tv.arena?.find((a) => a.id === this.id)
    if (!mine) { this.bumps = 0; this.wasOut = false; return }
    if (mine.out && !this.wasOut) buzz([220, 60, 220])
    else if (mine.bumps > this.bumps) buzz(70)
    this.bumps = mine.bumps
    this.wasOut = mine.out
  }
  /** Which ways are still to be shown while trying. */
  get ways() { const { rolled, turns } = this; return [1, 2, 4, 8].map((w) => turns > 0 && (rolled & w) > 0) }

  /** Ném Vòng. */
  private toss(now: number) {
    const { tv, motion, thrower } = this
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') { this.hit(); this.count = packX(motion.lean, Math.min(motion.swings, TRY_SWINGS)); return }
    if (!thrower) return
    const what = thrower.tick(now - this.line.goAt, motion.swings, motion.aimed)
    if (what) buzz(what === 'throw' ? 25 : what === 'hit' ? [60, 40, 90] : 15)
    this.turns = thrower.hits
    this.count = packX(thrower.aim(motion.lean), thrower.throws)
    this.ms = thrower.ms
  }

  /** The games of a whole crew: has this player something to do right now? */
  get myMove() { const { tv } = this; return this.live && !!tv?.crew && (tv.crew.act !== null || tv.crew.mine.includes(this.id)) }
  /** Diễn Đi Đoán Nào: the riddle there is, and what this player has to do with it. */
  get mime() { const { tv, id } = this, m = (this.live && tv?.crew?.mime) || null; return m && { ...m, mine: m.actor === id, chosen: m.taken[id] ?? null } }
  /** A word, or `SKIP`; while trying just that it works. */
  pick(n: number) {
    const { tv, mime } = this
    if (tv?.game !== 'dien-xem') return
    if (tv.phase === 'try') { this.turns = 1; this.ready = true; buzz(60) }
    else if (mime && !mime.shown && (n === SKIP || (mime.chosen === null && mime.open))) { this.count = packPick(mime.n, n); buzz(40) }
    this.tick()
  }
  /** Phi Thuyền Hô Hào: what this player is to shout, and at whom. */
  get shout() { const o = this.live ? this.tv?.crew?.orders?.find((q) => q.from === this.id) : undefined, to = o && this.tv?.people.find((p) => p.id === o.to); return o && to ? { name: to.name, face: to.face, act: o.act } : null }
  /** Đua Thuyền Rồng: my boat. */
  get boat() { return (this.live && this.tv?.boats?.[this.me?.side ?? 0]) || null }
  private told = { move: '', got: 0, bad: 0 }
  private join() {
    const { tv, motion } = this, x = motion.lean
    if (!tv) return
    this.count = packX(x)
    if (tv.phase === 'try') {
      this.told = { move: '', got: 0, bad: 0 }
      if (tv.game !== 'danh-quai' && tv.game !== 'phi-thuyen') return this.hit()
      if (this.ready) return
      const before = this.turns
      if (this.turns < 1 && x < -0.5) { this.turns = 1; this.seen = motion.swings }
      else if (this.turns === 1 && x > 0.5) { this.turns = 2; this.seen = motion.swings }
      else if (this.turns === 2 && motion.swings > this.seen && Math.abs(x) < 0.5) { this.turns = TRY_BEAST; this.ready = true }
      if (this.turns > before) buzz(60)
      return
    }
    // When the arm last came down, in seconds: the TV knows what that was good for.
    if (motion.swings) this.turns = Math.max(this.turns, (motion.swungAt - this.line.goAt) / 1000)
    const { crew } = tv, { boat, told } = this, move = this.myMove ? `${crew?.act ?? 'mine'}` : '', got = crew?.got ?? boat?.row ?? 0, bad = crew?.bad ?? 0
    if (move && move !== told.move) buzz(move === 'mine' ? 70 : 35)
    if (bad > told.bad) buzz([200, 60, 200])
    else if (got > told.got) buzz(40)
    this.told = { move, got, bad }
  }

  /** Chèo Thuyền: what this phone knows of already. */
  private rafted = { got: 0, bumps: 0 }
  private gather(now: number) {
    const { tv, motion, basket } = this, x = motion.lean
    if (!tv || this.ms !== null) return
    this.count = packX(x)
    if (tv.phase === 'try') {
      if (this.turns < 1 && x < -0.6) { this.turns = 1; buzz(60) }
      if (this.turns === 1 && x > 0.6) { this.turns = TRY_LEANS; this.ready = true; buzz(60) }
      return
    }
    if (tv.raft) {
      if (tv.raft.bumps > this.rafted.bumps) buzz([220, 60, 220])
      else if (tv.raft.got > this.rafted.got) buzz(30)
      this.rafted = tv.raft
    } else this.rafted = { got: 0, bumps: 0 }
    if (!basket) return
    for (const what of basket.tick(now - this.line.goAt, x)) {
      if (what === 'dodged') continue
      this.landed = what
      this.landedAt = now
      buzz(what === 'caught' ? 30 : what === 'lost' ? [50, 40, 50] : [200, 60, 200])
    }
    if (now - this.landedAt > 700) this.landed = null
    this.turns = basket.lost
    this.count = packX(x, basket.down)
    this.ms = basket.ms
  }

  /** What to show next while trying. */
  get wanted(): Move { return (['trai', 'phai', 'phang', 'dap'] as const)[Math.min(3, Math.floor(this.turns))] }
  /** The latest answer, for a moment. */
  get answer() { return Date.now() - this.answeredAt < 1100 ? this.listener?.last ?? null : null }
  /** Tripped over the rope a moment ago. */
  get down() { return Date.now() - this.trippedAt < 700 }
  private skip(now: number) {
    const { tv, motion, jumper } = this
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') {
      const before = this.turns
      this.turns = Math.min(motion.hops, TRY_HOPS)
      if (this.turns > before) buzz(60)
      if (this.turns >= TRY_HOPS) this.ready = true
      return
    }
    if (!jumper) return
    if (jumper.tick(now - this.line.goAt, motion.hops, motion.hoppedAt - this.line.goAt, motion.tapped)) { this.trippedAt = now; buzz([150, 60, 150]) }
    this.turns = jumper.trips
    this.count = packSkip(jumper)
    this.ms = jumper.ms
  }

  /** Ru Ngủ: how the rocking is right now, by word. */
  get hush() { return this.live && this.cradle ? this.cradle.feel : feelOf(this.rocking.pace, TRY_WANT) }
  private rocking = new Rocking()
  private rocked = 0
  private lull(now: number) {
    const { tv, motion, cradle } = this, x = motion.lean
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') {
      if (this.ready) return
      const dt = Math.min(0.1, Math.max(0, (now - this.rocked) / 1000))
      this.rocked = now
      this.rocking.tick(now, x)
      this.count = packLull(this.rocking.pace, x)
      // Two seconds of it, not necessarily in a row.
      if (feelOf(this.rocking.pace, TRY_WANT) === 'good') this.turns = Math.min(TRY_LULL, this.turns + dt)
      if (this.turns >= TRY_LULL) { this.ready = true; buzz(60) }
      return
    }
    if (!cradle) return
    const ms = now - this.line.goAt
    if (cradle.tick(ms, x)) this.caughtAt = now
    this.count = packLull(cradle.pace, x)
    this.turns = cradle.sleep
    // No buzzing before: that would shake the hand.
    if (cradle.sleep >= LULL_GOAL) { this.ms = ms; buzz([80, 40, 80, 40, 200]) }
  }

  /** Hanging from the wire. */
  get hangs() { return !!this.walker && this.live && this.walker.hangs(Date.now() - this.line.goAt) }
  private balance(now: number) {
    const { tv, motion, walker } = this, x = motion.lean
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') {
      if (this.turns < 1 && x < -0.5) { this.turns = 1; buzz(60) }
      if (this.turns === 1 && x > 0.5) { this.turns = TRY_LEANS; this.ready = true; buzz(60) }
      this.count = packWalk({ falls: 0, hangs: false, tilt: x * 0.8 })
      return
    }
    if (!walker) return
    const ms = now - this.line.goAt
    if (walker.tick(ms, x)) { this.caughtAt = now; buzz([200, 60, 200]) }
    this.count = packWalk({ falls: walker.falls, hangs: walker.hangs(ms), tilt: walker.tilt })
    this.turns = Math.min(walker.metres, tv.goal)
    if (walker.metres >= tv.goal) { this.ms = ms; buzz([80, 40, 80, 40, 200]) }
  }

  /** Bơm Bóng: the knot, before the hand has been still for long enough. */
  tie(now = Date.now()) { if (this.live) this.balloon?.tie(now - this.line.goAt); this.tick(now) }
  /** Chuyền Bom: it sticks to this phone, and how far it is from falling off, 0…1. */
  get bombed() { const { tv } = this; return this.live && !!tv?.bomb && tv.bomb.who === this.id && tv.bomb.landed }
  get loose() { const { tv } = this; return tv?.bomb && this.bombed ? Math.min(1, this.shakes / tv.bomb.needs) : 0 }
  private bombN = -1
  private bombFrom = 0
  private shakes = 0
  private ticked = 0
  private throwing(now: number) {
    const { tv, motion } = this
    if (!tv) return
    if (tv.phase === 'try') return this.pump(now)
    const n = tv.bomb?.n ?? 0
    // Only what is shaken while it is there.
    if (n !== this.bombN || !this.bombed) { if (n !== this.bombN && this.shakes) buzz(60); this.bombN = n; this.bombFrom = motion.steps; this.shakes = 0 }
    const before = this.shakes
    this.shakes = motion.steps - this.bombFrom
    this.count = packShakes(n, this.shakes)
    if (this.bombed && (this.shakes > before || now - this.ticked > 320)) { this.ticked = now; buzz(70) }
  }

  private trembled = 0
  private pump(now: number) {
    const { tv, motion, balloon } = this
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') {
      const before = Math.floor(this.turns)
      this.turns = Math.min(motion.steps, TRY_PUMPS)
      if (Math.floor(this.turns) > before) buzz(20)
      if (!this.ready && this.turns >= TRY_PUMPS) { this.ready = true; buzz(60) }
      return
    }
    if (!balloon) return
    const before = balloon.cm
    balloon.tick(now - this.line.goAt, motion.steps)
    this.turns = balloon.cm
    this.count = balloon.ms === null ? 0 : balloon.burst ? 2 : 1
    this.ms = balloon.ms
    if (this.ms !== null) { if (balloon.burst) { this.caughtAt = now; buzz(400) } else buzz([40, 40, 40]) }
    // The hand feels the rubber tremble.
    else if (balloon.strain > 0 && (balloon.cm > before || now - this.trembled > 450)) { this.trembled = now; buzz(40 + Math.round(balloon.strain * 90)) }
  }

  private obey(now: number) {
    const { tv, motion, listener } = this, { held } = motion
    if (!tv || this.ms !== null) return
    if (tv.phase === 'try') {
      const m = this.wanted, ok = m === 'trai' ? held.lean < -0.62 : m === 'phai' ? held.lean > 0.62 : m === 'phang' ? held.slope < 24 : swung(held, this.seen, this.slope)
      this.seen = held.swings
      this.slope = held.slope
      if (!ok || this.ready) return
      this.turns++
      buzz(60)
      if (this.turns >= TRY_ORDERS) this.ready = true
      return
    }
    if (!listener) return
    const answer = listener.tick(now - this.line.goAt, held)
    this.turns = listener.total
    this.count = packOrder(listener)
    this.ms = listener.ms
    if (!answer) return
    this.answeredAt = now
    if (answer !== 'held') buzz(answer === 'done' ? 50 : [150, 60, 150])
  }

  private carry(now: number) {
    const { tv, motion, waiter } = this
    if (!tv || !waiter || this.ms !== null) return
    const trying = tv.phase === 'try', ms = trying ? now - this.triedAt : now - this.line.goAt
    if (waiter.tick(ms, motion.softSteps * this.arm, motion.slope)) { this.caughtAt = now; buzz([200, 60, 200]) }
    this.count = packTray(waiter)
    this.turns = trying ? Math.min(waiter.steps, TRY_STEPS) : waiter.steps
    if (trying) { if (!this.ready && this.turns >= TRY_STEPS) { this.ready = true; buzz(60) } return }
    if (waiter.steps >= tv.goal) { this.ms = ms; buzz([80, 40, 80, 40, 200]) }
  }

  private tea(now: number) {
    const { tv, motion, pour } = this
    if (!tv || this.ms !== null) return
    this.count = Math.round(Math.min(99, motion.degrees))
    if (tv.phase === 'try') {
      if (this.turns < 1 && this.count > 50) { this.turns = 1; buzz(60) }
      this.leaned = Math.max(this.leaned, this.count)
      // Few hold it straight up when this begins: coming back a good way will do.
      if (this.turns === 1 && (this.count < 22 || this.count < this.leaned - 30)) { this.turns = TRY_POUR; this.ready = true; buzz(60) }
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
      t: 'phone', id: this.id, name: this.name, face: this.face, step: this.adrift ? '' : this.tv?.step ?? '', ready: this.ready, turns: Math.round(this.turns * 100) / 100,
      shaky: this.shaky, count: this.count, ms: this.ms === null ? null : Math.round(this.ms), wish: this.wish, hops: this.hops, kid: this.kid,
    }
  }

  /** All that the screen shows, as one string: redraw when it changes. */
  get look() {
    return JSON.stringify([this.line.state, this.line.slow, { ...this.tv, startsIn: 0 }, this.count, this.ms, this.ready, this.live, this.light, Date.now() - this.caughtAt < 900, this.shaky, Math.round(this.turns * 20), this.got, this.landed, this.answer, this.down, this.hangs, this.bombed, this.loose, this.blown, this.streak, this.myTurn, this.dancer?.last, this.thrower?.last, this.fallen, this.cradle?.feel, this.kid])
  }

  leave() { this.line.close(this.says) }
}
