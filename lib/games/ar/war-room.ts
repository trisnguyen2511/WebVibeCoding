// Chiến Tranh Trên Bàn — who plays whom. The screen only knows `War`: against the machine, as a room's host, or as its
// guest. The battle runs on one phone (the host's); the guest sends commands and gets a picture of the field ten times
// a second. Every picture is complete, so a lost one does not matter.
import type { HubLink, PeerHub, PeerLink } from '../p2p'
import { openLine, openRoom } from '../room-net'
import { Caller } from './caller'
import { loadRoad, socketOf, type Seat } from './seat'
import { PERSON_COLORS, tidyName, type Line, type Person, type Phase } from './site'
import { CARDS, turnOf, type Card, type Hand } from './war-cards'
import { MAPS, type MapId } from './war-maps'
import { Battle, FIGHTERS, MAX_ARMY, MINES, MODES, ORDERS, SHOTS, SPEC, STEP, UPGRADES, type Age, type Buy, type Claim, type Command, seeded, type Fighter, type Mode, type Order, type Setup, type Shot, type Side, type Tally, type Unit, type Upgrade } from './war'
import { Bot, LEVELS, SKILLS, type Level } from './war-bot'
import { SURVIVAL, type Mission } from './war-campaign'

/** Length of the battlefield in metres. */
export const LENGTHS = [0.8, 1.35, 2] as const
export type Length = (typeof LENGTHS)[number]
/** Indices into PERSON_COLORS, as everybody is known in the room. */
export const SIDE_COLORS = [0, 2] as const
/** On the field: red against blue, which can be told apart by everybody and by night as well. */
export const colorOf = (side: Side) => (side ? '#3F8AF5' : '#EE4631')

/** wait: not everybody is here yet; place: setting up armies; count: three, two, one. */
export type Stage = 'wait' | 'place' | 'count' | 'play' | 'over'
const STAGES: readonly Stage[] = ['wait', 'count', 'play', 'over', 'place']
const DOING: readonly Unit['doing'][] = ['walk', 'stand', 'hit']
const BUYS: readonly Buy[] = ['mo', ...FIGHTERS]

export interface CampView { gold: number; /** Gold a second. */ income: number; merit: number; age: Age; miners: number; /** 0..1 */ hp: number; order: Order; queue: Buy[]; /** 0..1 of the first in the queue. */ done: number; /** Seconds until the crossbow, the great blow and the masons are ready. */ reload: number; rest: number; mending: number; up: Record<Upgrade, number>; /** Whom the player leads himself (0: nobody), and seconds until his great blow. */ lead: number; slash: number; /** Counts only in the race for the mines. */ points: number; /** Done setting up the army. */ ready: boolean; tally: Tally }
export interface UnitView { id: number; side: Side; kind: Fighter; age: Age; x: number; z: number; /** 0..1 */ hp: number; doing: Unit['doing']; boss: boolean }
export type ShotView = Pick<Shot, 'id' | 'side' | 'what' | 'age' | 'x0' | 'z0' | 'x1' | 'z1' | 'from' | 'to'>
export interface Snap {
  n: number
  stage: Stage
  /** Somebody is away or scanning: the battle stands still. */
  held: boolean
  /** Seconds of battle in a second, when not one. */
  rate?: number
  count: number
  time: number
  winner: Side | 'draw' | null
  length: Length
  map: MapId
  mode: Mode
  /** How long to hold out, where that is the aim. */
  last: number
  /** Which wave, where they never end; 0 before the first, -1 elsewhere. */
  wave: number
  /** Where the waves never end: cards held out now, and the ones in hand. */
  offer?: readonly Card[] | null
  hand?: Hand
  /** Two in one castle: who leads the soldier that is led by hand. */
  rider?: Side
  /** The mines out in the field. */
  mines: Claim[]
  camps: [CampView, CampView]
  units: UnitView[]
  shots: ShotView[]
}

// ── On the wire: plain numbers ────────────────────────────────

type Wire = [n: number, head: number[], a: number[], b: number[], units: number[], shots: number[]]
const r2 = (v: number) => Math.round(v * 100)

export function toWire(s: Snap): Wire {
  const camp = (c: CampView) => [Math.floor(c.gold), c.miners, Math.ceil(c.hp * 1000), ORDERS.indexOf(c.order), r2(c.done), r2(c.reload), Math.floor(c.merit), c.age, r2(c.rest), r2(c.mending), r2(c.income), ...UPGRADES.map((u) => c.up[u]), c.tally.felled, c.tally.lost, c.tally.mines, Math.round(c.tally.aimed), Math.floor(c.points), c.ready ? 1 : 0, c.tally.bosses, c.lead, r2(c.slash), c.tally.hero, ...c.queue.map((q) => BUYS.indexOf(q))]
  return [
    s.n,
    [STAGES.indexOf(s.stage), s.held ? 1 : 0, s.count, r2(s.time), s.winner === null ? -1 : s.winner === 'draw' ? 2 : s.winner, LENGTHS.indexOf(s.length), MAPS.indexOf(s.map), MODES.indexOf(s.mode), s.last, s.wave, ...s.mines.flatMap((c) => [r2(c.flag), c.owner ?? -1]), ...(s.hand ? [s.rider ?? 0, ...CARDS.map((c) => s.hand?.[c] ?? 0), ...(s.offer ?? []).map((c) => CARDS.indexOf(c))] : [])],
    camp(s.camps[0]),
    camp(s.camps[1]),
    s.units.flatMap((u) => [u.id, u.side + 2 * FIGHTERS.indexOf(u.kind) + 16 * DOING.indexOf(u.doing) + 48 * u.age + (u.boss ? 144 : 0), r2(u.x), r2(u.z), r2(u.hp)]),
    s.shots.flatMap((h) => [h.id, h.side + 2 * SHOTS.indexOf(h.what) + 10 * h.age, r2(h.x0), r2(h.z0), r2(h.x1), r2(h.z1), r2(h.from), r2(h.to)]),
  ]
}

const numbers = (v: unknown, least: number): v is number[] => Array.isArray(v) && v.length >= least && v.length < 2000 && v.every((n) => typeof n === 'number' && Number.isFinite(n))

const asSide = (v: number): Side | null => (v === 0 || v === 1 ? v : null)
const asAge = (v: number): Age => (v === 1 || v === 2 ? v : 0)

/** Null for anything that is not a picture of a battle. */
export function fromWire(w: unknown): Snap | null {
  if (!Array.isArray(w)) return null
  const [n, head, a, b, us, hs] = w as unknown[]
  if (typeof n !== 'number' || !numbers(head, 10 + 2 * MINES.length) || !numbers(a, 24) || !numbers(b, 24) || !numbers(us, 0) || !numbers(hs, 0)) return null
  const stage = STAGES[head[0]]
  const length = LENGTHS[head[5]]
  const map = MAPS[head[6]]
  const mode = MODES[head[7]]
  const camp = (c: number[]): CampView => ({ gold: c[0], miners: c[1], hp: c[2] / 1000, order: ORDERS[c[3]] ?? 'giu', done: c[4] / 100, reload: c[5] / 100, merit: c[6], age: asAge(c[7]), rest: c[8] / 100, mending: c[9] / 100, income: c[10] / 100, up: { arms: c[11], armour: c[12], bow: c[13] }, tally: { felled: c[14], lost: c[15], mines: c[16], aimed: c[17], bosses: c[20], hero: c[23] }, points: c[18], ready: c[19] === 1, lead: c[21], slash: c[22] / 100, queue: c.slice(24, 30).flatMap((q) => BUYS[q] ?? []) })
  if (!stage || !length || !map || !mode) return null
  const units: UnitView[] = []
  for (let i = 0; i + 4 < us.length; i += 5) {
    const what = us[i + 1]
    const kind = FIGHTERS[Math.floor((what % 16) / 2)]
    const doing = DOING[Math.floor((what % 48) / 16)]
    if (kind && doing) units.push({ id: us[i], side: what % 2 ? 1 : 0, kind, doing, age: asAge(Math.floor((what % 144) / 48)), boss: what >= 144, x: us[i + 2] / 100, z: us[i + 3] / 100, hp: us[i + 4] / 100 })
  }
  const shots: ShotView[] = []
  for (let i = 0; i + 7 < hs.length; i += 8) {
    const what = SHOTS[Math.floor((hs[i + 1] % 10) / 2)]
    if (what) shots.push({ id: hs[i], side: hs[i + 1] % 2 ? 1 : 0, what, age: asAge(Math.floor(hs[i + 1] / 10)), x0: hs[i + 2] / 100, z0: hs[i + 3] / 100, x1: hs[i + 4] / 100, z1: hs[i + 5] / 100, from: hs[i + 6] / 100, to: hs[i + 7] / 100 })
  }
  const cards = head.slice(10 + 2 * MINES.length)
  const offer = cards.slice(1 + CARDS.length).flatMap((i) => CARDS[i] ?? [])
  const duo = cards.length > CARDS.length && { rider: asSide(cards[0]) ?? 0, hand: Object.fromEntries(CARDS.flatMap((c, i) => (cards[1 + i] ? [[c, cards[1 + i]]] : []))) as Hand, offer: offer.length ? offer : null }
  return { ...duo, n, stage, held: head[1] === 1, count: head[2], time: head[3] / 100, winner: head[4] === 2 ? 'draw' : asSide(head[4]), length, map, mode, last: head[8], wave: head[9], mines: MINES.map((_, i) => ({ flag: head[10 + 2 * i] / 100, owner: asSide(head[11 + 2 * i]) })), camps: [camp(a), camp(b)], units, shots }
}

/** A guest's command as it arrived: believed only as far as it makes sense. */
function asCommand(v: unknown): Command | null {
  if (!v || typeof v !== 'object') return null
  const { c, what, to, x, z, id, ids, age, dx, dz, card } = v as Record<string, unknown>
  const who = Array.isArray(ids) ? ids.slice(0, MAX_ARMY * 2).filter((i): i is number => typeof i === 'number') : null
  if (c === 'buy') return BUYS.includes(what as Buy) ? { c, what: what as Buy, ...(Number.isFinite(x) && Number.isFinite(z) ? { x: x as number, z: z as number } : {}) } : null
  if (c === 'order') return ORDERS.includes(to as Order) ? { c, to: to as Order } : null
  if (c === 'age' || c === 'mend' || c === 'auto' || c === 'ready') return { c }
  if (c === 'slash') return { c }
  if (c === 'pick') return CARDS.includes(card as Card) ? { c, card: card as Card } : null
  if (c === 'lead') return id === null || Number.isSafeInteger(id) ? { c, id: id as number | null } : null
  if (c === 'steer') return Number.isFinite(dx) && Number.isFinite(dz) ? { c, dx: dx as number, dz: dz as number } : null
  if (c === 'lift') return { c, ...(who && { ids: who }) }
  if (c === 'up') return UPGRADES.includes(what as Upgrade) ? { c, what: what as Upgrade } : null
  if ((c !== 'fire' && c !== 'power' && c !== 'move' && c !== 'put') || !Number.isFinite(x) || !Number.isFinite(z)) return null
  if (c === 'power') return { c, x: x as number, z: z as number }
  if (c === 'put') return FIGHTERS.includes(what as Fighter) && (age === 0 || age === 1 || age === 2) ? { c, what: what as Fighter, age, x: x as number, z: z as number } : null
  if (c === 'move') return who ? { c, ids: who, x: x as number, z: z as number } : null
  return { c, x: x as number, z: z as number, ...(typeof id === 'number' ? { id } : {}) }
}

// ── What this phone remembers ─────────────────────────────────

const KEY = 'wv-ar-chien-tranh'
export const DUELS = ['thanh', 'mo', 'quan'] as const
/** What two in a room can play: against each other, or in one castle against the waves. */
export const TOGETHER = [...DUELS, 'tru'] as const
/** Gold for an army. */
export const BUDGETS = [600, 1200, 2000] as const
export type Budget = (typeof BUDGETS)[number]
/** The machine's army has this much more or less gold: one sees it before setting up one's own. */
const EDGE: Record<Level, number> = { de: 0.75, vua: 1.05, kho: 1.35 }
export interface Taste { length: Length; level: Level; map: MapId; mode: (typeof TOGETHER)[number]; budget: Budget }
export function loadTaste(): Taste {
  let raw: Partial<Record<keyof Taste, unknown>> = {}
  try {
    raw = (JSON.parse(localStorage.getItem(KEY) ?? 'null') as typeof raw | null) ?? {}
  } catch { /* broken or blocked: the usual */ }
  return { length: LENGTHS.find((l) => l === raw.length) ?? 1.35, level: LEVELS.find((l) => l === raw.level) ?? 'de', map: MAPS.find((m) => m === raw.map) ?? 'dong', mode: TOGETHER.find((m) => m === raw.mode) ?? 'thanh', budget: BUDGETS.find((b) => b === raw.budget) ?? 1200 }
}
function saveTaste(t: Taste) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t))
  } catch { /* private mode */ }
}

// ── Against the machine ───────────────────────────────────────

const COUNT = 3
/** Time to read what the battle is about. */
const BRIEFING = 6
/** Two people set up their armies within this time. */
const PLACING = 90
const PUZZLE_SEED = 1
/** A picture of the field every this many steps. */
const SNAP_EVERY = 2

export class War {
  readonly code: string | null = null
  /** Decides size, level and when to play again. */
  readonly boss: boolean = true
  line: Line = 'live'
  silent = false
  people: Person[] = []
  /** Which castle is mine, and, where two share one, which of the two I am. */
  side: Side = 0
  readonly seat: Side = 0
  level: Level
  length: Length
  map: MapId
  mode: Taste['mode']
  budget: Budget
  /** A battle of the campaign instead of a free one. In a room only the waves without end. */
  mission: Mission | null = null
  snap: Snap
  protected phase: Phase = 'away'
  private battle: Battle
  protected bot: Bot | null = null
  protected rider: Side = 0
  private stage: Stage = 'wait'
  private count = COUNT
  private n = Date.now()
  private last = Date.now()
  private owed = 0
  private steps = 0
  private paused = false
  /** Twice as fast, for who plays alone. */
  fast = false
  private told = 0
  /** Armies as they were set up last, to start from in the next round. */
  private arrays: [Command[], Command[]] = [[], []]
  private ears = new Set<() => void>()
  private clock: ReturnType<typeof setInterval> | undefined

  constructor(taste: Taste) {
    this.level = taste.level
    this.length = taste.length
    this.map = taste.map
    this.mode = taste.mode
    this.budget = taste.budget
    this.battle = new Battle(Math.random, this.plain())
    this.snap = this.picture()
  }

  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }

  get names(): [string, string] { return ['Bạn', 'Máy'] }

  /** A free battle as it was wished for. */
  private plain(): Partial<Setup> { return { map: this.map, mode: this.mode, ...(this.mode === 'quan' && { gold: [this.budget, this.budget] as [number, number] }) } }

  /** Is this the moment for orders? */
  private open() { return (this.stage === 'play' || this.stage === 'place') && !this.held() }

  /** Steering comes many times a second, and is seen soon enough by itself. */
  do(cmd: Command) { if (this.open() && this.battle.command(this.side, cmd) && cmd.c !== 'steer') this.publish(true) }

  /** What this phone is doing: in the lobby, scanning, or looking at the field. */
  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    this.run()
    this.publish(true)
  }

  /** The menu is open. Only alone: a friend should not have to wait for that. */
  pause(on: boolean) { this.paused = on }

  setTaste(t: Partial<Taste>) {
    const other = (t.map && t.map !== this.map) || (t.mode && t.mode !== this.mode) || (t.level && t.level !== this.level) || (t.budget && t.budget !== this.budget)
    if (t.length) this.length = t.length
    if (t.level) this.level = t.level
    if (t.map) this.map = t.map
    if (t.mode) this.mode = t.mode
    if (t.budget) this.budget = t.budget
    saveTaste({ length: this.length, level: this.level, map: this.map, mode: this.mode, budget: this.budget })
    // Longer or shorter on the table, it is still the same battle.
    if (other) {
      this.arrays = [[], []]
      this.reset()
    } else this.publish(true)
  }

  /** Null: back to free play. Starts from the beginning, whatever was going on. */
  choose(mission: Mission | null) {
    if (mission !== this.mission) this.arrays = [[], []]
    this.mission = mission
    this.again()
  }

  /** A new battle. */
  again() {
    this.battle = this.fresh()
    if (this.held()) this.stage = 'wait'
    else this.begin()
    this.publish(true)
  }

  /** Everybody is here. */
  private begin() {
    this.stage = this.battle.setup.mode === 'quan' ? 'place' : 'count'
    this.count = this.stage === 'place' ? PLACING : this.mission ? BRIEFING : COUNT
    if (this.stage === 'place') this.arrays.forEach((army, side) => army.forEach((cmd) => this.battle.command(side as Side, cmd)))
  }

  /** Everybody is set up: remember how, and go. */
  private march() {
    this.arrays = ([0, 1] as const).map((side) => (side && !this.code ? [] : this.battle.units.filter((u) => u.side === side).map((u) => ({ c: 'put', what: u.kind, age: u.age, x: u.x, z: u.z }) as const))) as [Command[], Command[]]
    this.stage = 'count'
    this.count = COUNT
  }

  close() {
    this.ears.clear()
    clearInterval(this.clock)
  }

  protected changed() {
    this.told = Date.now()
    this.ears.forEach((f) => f())
  }

  protected fresh(): Battle {
    const { mission } = this
    const level = mission?.level ?? this.level
    this.bot = new Bot(level, 1, Math.random, mission?.habits)
    // A puzzle is the same every time: what won once wins again.
    if (mission) return new Battle(mission.setup.mode === 'quan' ? seeded(PUZZLE_SEED) : Math.random, { pay: [1, SKILLS[level].pay], ...mission.setup, ...(this.code && { map: this.map }) })
    const b = new Battle(Math.random, { ...this.plain(), pay: [1, SKILLS[level].pay], ...(this.mode === 'quan' && { gold: [this.budget, Math.round(this.budget * EDGE[level])] as [number, number] }) })
    b.command(1, { c: 'auto' })
    return b
  }

  /** Somebody is missing. */
  protected held(): boolean { return this.phase !== 'build' || this.paused }

  /** The first battle, or one for a new opponent: nothing of the old one counts. */
  protected reset() {
    this.stage = 'wait'
    this.battle = this.fresh()
    this.publish(true)
  }

  protected command(side: Side, cmd: Command) { if (this.open()) this.battle.command(side, cmd) }

  /** Runs only while this phone is in the game; otherwise everything stands still anyway. */
  private run() {
    clearInterval(this.clock)
    if (this.phase === 'away') return
    this.last = Date.now()
    this.clock = setInterval(() => this.tick(), STEP * 1000)
  }

  private tick() {
    const now = Date.now()
    // A browser in the background calls once a second: better to slow down than to jump ahead.
    this.owed += Math.min(0.25, (now - this.last) / 1000)
    this.last = now
    while (this.owed >= STEP) {
      this.owed -= STEP
      if (!this.held()) this.step()
      if (++this.steps % SNAP_EVERY === 0) this.publish()
    }
  }

  /** Nobody can steer a soldier at twice the speed. */
  private rate() { return this.fast && !this.code && !this.battle.camps[this.side].lead ? 2 : 1 }
  private step() {
    if (this.stage === 'wait') {
      this.battle = this.fresh()
      this.begin()
    } else if (this.stage === 'place') {
      const { ready } = this.battle
      // Against the machine there is all the time in the world.
      if (this.code && (this.count -= STEP) <= 0) for (const side of [0, 1] as const) {
        if (!this.battle.army(side)) this.battle.command(side, { c: 'auto' })
        ready[side] = true
      }
      if (ready[0] && (ready[1] || !this.code)) this.march()
    } else if (this.stage === 'count') {
      this.count -= STEP
      if (this.count <= 0) this.stage = 'play'
    } else if (this.stage === 'play') {
      for (let i = this.rate(); i > 0 && this.battle.winner === null; i--) {
        if (this.battle.setup.mode !== 'quan') this.bot?.step(this.battle)
        this.battle.step()
      }
      if (this.battle.winner !== null) this.stage = 'over'
    }
  }

  protected publish(now = false) {
    const before = this.snap.stage
    this.snap = this.picture()
    this.sent()
    // The field is drawn from `snap` directly; buttons and numbers do not need ten updates a second.
    if (now || before !== this.snap.stage || Date.now() - this.told > 190) this.changed()
  }

  /** A new picture is ready. */
  protected sent() { /* nobody to send it to */ }

  private picture(): Snap {
    const { battle: b } = this
    const camp = (side: Side): CampView => {
      const c = b.camps[side]
      const first = c.queue[0]
      const whole = first ? (first.what === 'mo' ? 3 : SPEC[c.age][first.what].train) : 1
      return { gold: Math.floor(c.gold), miners: c.miners, hp: b.setup.mode === 'quan' ? b.left(side) : Math.max(0, c.hp / b.whole[side]), order: c.order, queue: c.queue.map((q) => q.what), done: first ? 1 - Math.max(0, first.left) / whole : 0, reload: c.reload, income: b.income(side), merit: Math.floor(c.merit), age: c.age, rest: c.rest, mending: c.mending, up: { ...c.up }, points: Math.floor(c.points), lead: c.lead?.id ?? 0, slash: c.slash, ready: b.ready[side], tally: { ...c.tally } }
    }
    return {
      n: ++this.n,
      stage: this.stage,
      held: this.held(),
      ...(b.setup.endless && { offer: b.offer, hand: { ...b.camps[0].hand }, ...(this.code && { rider: this.rider }) }),
      ...(this.rate() > 1 && { rate: this.rate() }),
      count: Math.max(1, Math.ceil(this.count)),
      time: b.time,
      winner: b.winner,
      length: this.length,
      map: b.setup.map,
      mode: b.setup.mode,
      last: b.setup.last,
      wave: b.setup.endless ? b.wave : -1,
      mines: b.mines.map((c) => ({ ...c })),
      camps: [camp(0), camp(1)],
      units: b.units.map(({ id, side, kind, age, x, z, hp, full, boss, doing }) => ({ id, side, kind, age, x, z, doing, boss, hp: hp / full })),
      shots: b.shots.map(({ id, side, what, age, x0, z0, x1, z1, from, to }) => ({ id, side, what, age, x0, z0, x1, z1, from, to })),
    }
  }
}

// ── Two phones ────────────────────────────────────────────────

export type WarMsg =
  // guest → host
  | { k: 'join'; id: string; name: string }
  | { k: 'phase'; phase: Phase }
  /** Everything the host has not confirmed yet, oldest first. */
  | { k: 'do'; c: [number, Command][] }
  | { k: 'again'; time: number }
  | { k: 'bye' }
  // host → guest
  | { k: 'snap'; s: Wire; /** The last command dealt with. */ ack: number }
  | { k: 'who'; people: Person[] }
  | { k: 'full' }
  | { k: 'end' }

const isPhase = (v: unknown): v is Phase => v === 'away' || v === 'scan' || v === 'build'
const DROP_MS = 20000
const BEAT_MS = 1000
/** Commands wait this long for an answer before they are sent again. */
const RETRY_MS = 400
/** A line that breaks mends itself; only after this long is the whole thing started over. */
const HEALS_MS = 12000

const namesOf = (mission: Mission | null, host: string, guest: string): [string, string] => (mission ? [`${host} và ${guest}`, 'Quân địch'] : [host, guest])

export class HostWar extends War {
  readonly code: string
  private me: Person
  private guest: { person: Person; link: HubLink<WarMsg>; ack: number; lostAt: number | null } | null = null
  private beatTimer: ReturnType<typeof setInterval>

  constructor(taste: Taste, me: { id: string; name: string; code: string }, private hub: PeerHub<WarMsg>) {
    super(taste)
    this.code = me.code
    this.me = { id: me.id, name: tidyName(me.name) || 'Chủ phòng', color: SIDE_COLORS[0], phase: 'away' }
    this.people = [this.me]
    this.mission = taste.mode === 'tru' ? SURVIVAL : null
    this.reset()
    hub.onPeer((link) => {
      link.onMessage((m) => this.hear(link, m))
      link.onStatus((s) => {
        if (this.guest?.link !== link) return
        // A dead line is closed before a new one is tried: whoever really leaves says so.
        if (s === 'lost' || s === 'closed') this.guest.lostAt ??= Date.now()
        else this.guest.lostAt = null
      })
    })
    this.beatTimer = setInterval(() => this.beat(), BEAT_MS)
  }

  get names(): [string, string] { return namesOf(this.mission, this.me.name, this.guest?.person.name ?? 'Chưa có ai') }

  setTaste(t: Partial<Taste>) {
    if (t.mode) this.mission = t.mode === 'tru' ? SURVIVAL : null
    super.setTaste(t)
  }

  do(cmd: Command) { if (this.may(0, cmd)) super.do(cmd) }

  /** Two in one castle: cards are picked in turns, and only one of them leads a soldier by hand. */
  private may(seat: Side, cmd: Command): boolean {
    if (!this.mission) return true
    if (cmd.c === 'pick') return turnOf(this.snap.hand ?? {}) === seat
    if (cmd.c === 'steer' || cmd.c === 'slash') return this.rider === seat
    if (cmd.c !== 'lead') return true
    if (this.snap.camps[0].lead && this.rider !== seat) return false
    this.rider = seat
    return true
  }

  see(phase: Phase) {
    if (phase !== this.phase) {
      this.me = { ...this.me, phase }
      this.list()
    }
    super.see(phase)
  }

  pause() { /* the friend plays on */ }

  close() {
    super.close()
    clearInterval(this.beatTimer)
    this.hub.broadcast({ k: 'end' })
    this.hub.close()
  }

  protected held() { return this.phase !== 'build' || !this.guest || this.guest.lostAt !== null || this.guest.person.phase !== 'build' }
  protected fresh() {
    if (this.mission) return super.fresh()
    this.bot = null
    return new Battle(Math.random, { map: this.map, mode: this.mode, ...(this.mode === 'quan' && { gold: [this.budget, this.budget] as [number, number] }) })
  }
  protected sent() {
    const { guest } = this
    guest?.link.send({ k: 'snap', s: toWire(this.snap), ack: guest.ack }, { fast: true, key: 'snap' })
  }

  private hear(link: HubLink<WarMsg>, m: WarMsg) {
    if (m.k === 'join') return this.join(link, m)
    const { guest } = this
    if (guest?.link !== link) return
    guest.lostAt = null
    if (m.k === 'bye') this.left()
    else if (m.k === 'phase') {
      if (!isPhase(m.phase) || m.phase === guest.person.phase) return
      guest.person = { ...guest.person, phase: m.phase }
      this.list()
    } else if (m.k === 'do') {
      for (const [n, raw] of Array.isArray(m.c) ? m.c.slice(0, 50) : []) {
        if (typeof n !== 'number' || n <= guest.ack) continue
        guest.ack = n
        const cmd = asCommand(raw)
        if (cmd && this.may(1, cmd)) this.command(this.mission ? 0 : 1, cmd)
      }
      // While the host scans or waits no pictures go out by themselves.
      this.publish()
    } else if (m.k === 'again' && this.snap.stage === 'over' && Math.abs(m.time - this.snap.time) < 0.02) this.again()
  }

  private join(link: HubLink<WarMsg>, m: { id: string; name: string }) {
    if (typeof m.id !== 'string' || !m.id || m.id === this.me.id) return
    if (this.guest && this.guest.person.id !== m.id) return link.send({ k: 'full' })
    if (this.guest) {
      // The same phone on a fresh connection.
      const old = this.guest.link
      this.guest.link = link
      this.guest.lostAt = null
      if (old !== link) this.hub.drop(old)
    } else this.guest = { person: { id: m.id, name: tidyName(m.name) || 'Khách', color: SIDE_COLORS[1], phase: 'away' }, link, ack: 0, lostAt: null }
    this.list()
    this.publish(true)
  }

  private left() {
    this.guest = null
    this.list()
    this.reset()
  }

  private list() {
    this.people = [this.me, ...(this.guest ? [this.guest.person] : [])]
    this.guest?.link.send({ k: 'who', people: this.people })
    this.changed()
  }

  private beat() {
    const { guest } = this
    if (!guest) return
    if (guest.lostAt && Date.now() - guest.lostAt > DROP_MS) {
      this.hub.drop(guest.link)
      if (this.guest) this.left()
      return
    }
    guest.link.send({ k: 'who', people: this.people })
    if (this.phase === 'away') this.publish()
  }
}

export class GuestWar extends War {
  readonly code: string
  readonly boss = false
  line: Line = 'dialing'
  side: Side = 1
  readonly seat: Side = 1
  private me: { id: string; name: string }
  private caller: Caller<WarMsg>
  private waiting: [number, Command][] = []
  /** Grows across reloads too: the host ignores numbers it has seen. */
  private nr = Date.now()
  private sentAt = 0
  private timer: ReturnType<typeof setInterval>
  private beats = 0

  constructor(taste: Taste, me: { id: string; name: string; code: string }, open: () => PeerLink<WarMsg>) {
    super(taste)
    this.code = me.code
    this.me = { id: me.id, name: tidyName(me.name) }
    this.snap = { ...this.snap, n: 0 }
    this.caller = new Caller(open, {
      hello: () => ({ k: 'join', ...this.me }),
      hear: (m) => this.hear(m),
      turned: () => {
        this.line = this.caller.line
        this.silent = this.caller.silent
        this.changed()
      },
    }, HEALS_MS)
    this.timer = setInterval(() => {
      if (!this.caller.tick()) return
      if (++this.beats % 2 === 0) this.caller.send({ k: 'phase', phase: this.phase })
      if (this.waiting.length && Date.now() - this.sentAt > RETRY_MS) this.pass()
    }, 500)
  }

  get names(): [string, string] { return namesOf(this.mission, this.people[0]?.name ?? 'Chủ phòng', this.me.name) }

  do(cmd: Command) {
    if ((this.snap.stage !== 'play' && this.snap.stage !== 'place') || this.snap.held || (this.snap.offer && cmd.c !== 'pick')) return
    // Only the latest word on where to run is worth anything.
    if (cmd.c === 'steer') this.waiting = this.waiting.filter(([, w]) => w.c !== 'steer')
    this.waiting.push([++this.nr, cmd])
    this.pass()
  }

  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    this.caller.send({ k: 'phase', phase })
    this.changed()
  }

  pause() { /* the host's battle */ }
  setTaste() { /* the host decides */ }
  again() { this.caller.send({ k: 'again', time: this.snap.time }) }

  close() {
    super.close()
    clearInterval(this.timer)
    this.caller.send({ k: 'bye' })
    this.caller.close()
  }

  private pass() {
    this.sentAt = Date.now()
    this.caller.send({ k: 'do', c: this.waiting.slice(0, 50) })
  }

  private hear(m: WarMsg) {
    if (m.k === 'snap') {
      const snap = fromWire(m.s)
      if (!snap || (this.line === 'live' && snap.n <= this.snap.n)) return
      const news = this.line !== 'live' || snap.stage !== this.snap.stage || snap.held !== this.snap.held || !snap.offer !== !this.snap.offer
      this.snap = snap
      this.length = snap.length
      this.map = snap.map
      this.mode = snap.mode
      this.mission = snap.mode === 'tru' ? SURVIVAL : null
      this.side = this.mission ? 0 : 1
      this.waiting = this.waiting.filter(([n]) => n > m.ack)
      if (this.line !== 'live') {
        this.caller.live()
        this.line = 'live'
        this.silent = false
        this.caller.send({ k: 'phase', phase: this.phase })
      }
      if (news || snap.n % 2 === 0) this.changed()
    } else if (m.k === 'who') {
      if (!Array.isArray(m.people)) return
      this.people = m.people.slice(0, 2).flatMap((p) => (p && typeof p.id === 'string' && Number.isInteger(p.color) && isPhase(p.phase) ? [{ id: p.id, name: tidyName(p.name), color: p.color, phase: p.phase }] : []))
      this.changed()
    } else if (m.k === 'end' || m.k === 'full') {
      this.people = []
      this.caller.end(m.k === 'end' ? 'over' : 'full')
    }
  }
}

export function enterWar(seat: Seat, name: string, taste: Taste): HostWar | GuestWar {
  const me = { id: seat.id, code: seat.code, name }
  // More places than players: a phone coming back before the host has noticed that it left, and one too many gets told so.
  return seat.host ? new HostWar(taste, me, openRoom<WarMsg>(socketOf(`war-${seat.code}`), { maxPeers: 6, road: loadRoad() })) : new GuestWar(taste, me, () => openLine<WarMsg>(socketOf(`war-${seat.code}`)))
}
