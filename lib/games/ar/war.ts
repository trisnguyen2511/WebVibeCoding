import { deal, dealsAt, DEEP, GIFT, harder, type Card, type Hand } from './war-cards'
import { clear, inWoods, way, WOODS, type MapId } from './war-maps'

// Chiến Tranh Trên Bàn — the battle itself, without screen, network or clock of its own.
//
// The field is 26 steps long (x from -13 to 13) and a soldier about one step tall; how big that is on the table is
// somebody else's business. Side 0 lives on the left (-x), side 1 on the right. One phone runs this, 20 times a second.

export type Side = 0 | 1
/** Roles that stay the same through the ages: sword and shield, bow, spear, giant, rider, siege engine, medic. */
export const FIGHTERS = ['kiem', 'cung', 'giao', 'lon', 'ngua', 'xe', 'y'] as const
export type Fighter = (typeof FIGHTERS)[number]
export type Buy = Fighter | 'mo'
export const ORDERS = ['thu', 'giu', 'cong'] as const
export type Order = (typeof ORDERS)[number]

/** Stone, middle ages, modern times. */
export type Age = 0 | 1 | 2
export const AGES = ['Đồ đá', 'Trung cổ', 'Hiện đại'] as const
/** arms: everybody hits harder; armour: everybody takes less; bow: my own crossbow. */
export const UPGRADES = ['arms', 'armour', 'bow'] as const
export type Upgrade = (typeof UPGRADES)[number]

export type Command =
  /** With a spot: he goes there as soon as he is trained. */
  | { c: 'buy'; what: Buy; x?: number; z?: number }
  | { c: 'age' }
  | { c: 'up'; what: Upgrade }
  | { c: 'mend' }
  /** The age's great blow, on a spot of the ground. */
  | { c: 'power'; x: number; z: number }
  | { c: 'order'; to: Order }
  /** Dragged there by hand: they go and hold that spot until the next order. */
  | { c: 'move'; ids: readonly number[]; x: number; z: number }
  /** One's own hand on one soldier, until he falls or is let go of (null). */
  | { c: 'lead'; id: number | null }
  /** Where he runs, -1..1 along the field and across; good for a second. */
  | { c: 'steer'; dx: number; dz: number }
  /** His great blow. */
  | { c: 'slash' }
  /** At a spot on the ground, or at a soldier, who is then hit wherever he has got to. */
  | { c: 'fire'; x: number; z: number; id?: number }
  /** Setting up (mode 'quan'): somebody of any age, on one's own half. */
  | { c: 'put'; what: Fighter; age: Age; x: number; z: number }
  /** And taken back, for the same gold. Without ids: everybody. */
  | { c: 'lift'; ids?: readonly number[] }
  /** The machine sets up the rest of the gold. */
  | { c: 'auto' }
  | { c: 'ready' }
  /** One of the cards held out (survival). */
  | { c: 'pick'; card: Card }

export const STEP = 0.05
/** Where the castle walls stand, and how far soldiers spread sideways. */
export const WALL = 13
export const WIDE = 3
export const CASTLE_HP = 2200
export const MAX_ARMY = 18
export const MAX_MINERS = 6
/** A wall of engines would shoot everything before it arrives, a crowd of medics would make everybody immortal. */
export const LIMIT: Partial<Record<Fighter, number>> = { xe: 3, y: 2 }
export const MAX_QUEUE = 4
export const START_GOLD = 150
export const INCOME = 6
export const PER_MINER = 2
/** Seconds; from then on both castles crumble by themselves, so that every battle ends. */
export const CRUMBLE_AT = 390
/** Part of a whole castle, a second. */
const CRUMBLE = 1 / 90
/** Each mine out there props the castle up by this part, so sitting still loses against whoever goes out. */
const PROP = 0.12

/** Merit for the next age. Comes from fighting (won or lost), from the mines out there, and a little by itself. */
export const AGE_COST: readonly (number | undefined)[] = [80, 190]
const MERIT = { time: 0.45, kill: 0.1, loss: 0.045, mine: 0.12 }
/** Evolving patches the castle up by this part. */
const AGE_MEND = 0.15

export interface Spec { name: string; hp: number; hit: number; reach: number; every: number; speed: number; cost: number; train: number; splash: number; body: number; /** Against castle walls. */ siege: number }
const ROLES: Record<Fighter, Omit<Spec, 'name'>> = {
  kiem: { hp: 100, hit: 14, reach: 0.75, every: 0.8, speed: 1.7, cost: 60, train: 2.2, splash: 0, body: 0.28, siege: 0.3 },
  cung: { hp: 58, hit: 13, reach: 4.6, every: 1.2, speed: 1.4, cost: 60, train: 2.6, splash: 0, body: 0.28, siege: 0.35 },
  giao: { hp: 98, hit: 12, reach: 1.35, every: 1, speed: 1.5, cost: 60, train: 2.4, splash: 0, body: 0.28, siege: 0.5 },
  lon: { hp: 490, hit: 44, reach: 1.15, every: 1.7, speed: 0.95, cost: 200, train: 6.5, splash: 1, body: 0.55, siege: 1.3 },
  xe: { hp: 170, hit: 42, reach: 6.6, every: 3.2, speed: 0.8, cost: 170, train: 5.5, splash: 1, body: 0.5, siege: 3.2 },
  ngua: { hp: 165, hit: 19, reach: 0.95, every: 0.9, speed: 2.7, cost: 110, train: 3.4, splash: 0, body: 0.4, siege: 0.5 },
  // What he "hits" is given back to his own people.
  y: { hp: 80, hit: 23, reach: 2.2, every: 1.2, speed: 1.6, cost: 100, train: 4, splash: 0, body: 0.28, siege: 0 },
}
const NAMES: Record<Fighter, readonly [string, string, string]> = {
  kiem: ['Chuỳ gỗ', 'Lính kiếm', 'Đặc nhiệm'],
  cung: ['Ném lao', 'Lính cung', 'Xạ thủ'],
  lon: ['Ma mút', 'Khổng lồ', 'Rô-bốt'],
  giao: ['Giáo đá', 'Lính giáo', 'Chống tăng'],
  ngua: ['', 'Kỵ binh', 'Mô-tô'],
  xe: ['', 'Bắn đá', 'Xe tăng'],
  y: ['', '', 'Quân y'],
}
/** Later soldiers are worth more than they cost more: that is what evolving is for. */
const STRONGER = [1, 1.5, 2.15] as const
const DEARER = [1, 1.12, 1.26] as const
export const SPEC: readonly Record<Fighter, Spec>[] = ([0, 1, 2] as const).map((age) => Object.fromEntries(FIGHTERS.map((k) => {
  const r = ROLES[k]
  return [k, { ...r, name: NAMES[k][age], hp: Math.round(r.hp * STRONGER[age]), hit: r.hit * STRONGER[age], cost: Math.round((r.cost * DEARER[age]) / 5) * 5 }]
})) as Record<Fighter, Spec>)
/** When armies are set up, all ages at once: whoever is twice as strong costs twice as much. */
export const arrayCost = (what: Fighter, age: Age) => Math.round((ROLES[what].cost * STRONGER[age]) / 5) * 5
/** Every age brings somebody new. */
export const SINCE: Record<Fighter, Age> = { kiem: 0, cung: 0, giao: 0, lon: 0, ngua: 1, xe: 1, y: 2 }
export const known = (what: Buy, age: Age) => what === 'mo' || age >= SINCE[what]

/** Who should be sent against whom. The round: sword > bow > spear > giant > sword; riders run down what shoots, spears stop riders. */
export const BEATS: Record<Fighter, readonly Fighter[]> = { kiem: ['cung'], cung: ['giao'], giao: ['lon', 'ngua'], lon: ['kiem'], ngua: ['cung', 'xe'], xe: ['giao'], y: [] }
const EDGE: Partial<Record<`${Fighter}>${Fighter}`, number>> = { 'cung>kiem': 0.6, 'cung>giao': 2, 'cung>lon': 1.8, 'cung>ngua': 0.7, 'cung>xe': 0.6, 'giao>lon': 3.8, 'giao>ngua': 2.4, 'giao>kiem': 1.4, 'kiem>ngua': 0.8, 'kiem>xe': 1.8, 'ngua>cung': 1.3, 'ngua>xe': 2, 'lon>giao': 0.55, 'lon>ngua': 0.8, 'xe>kiem': 0.8, 'xe>cung': 0.8, 'xe>giao': 1.45, 'xe>ngua': 0.5 }
/** Goes for these first, even if somebody else stands a little nearer. */
const HUNTS: Partial<Record<Fighter, readonly Fighter[]>> = { ngua: ['cung', 'xe', 'y'], giao: ['lon', 'ngua'] }
const KEEN = 1.5
/** A rider's first blow after a run this long (seconds) counts this much more. Not against spears. */
const CHARGE = { after: 0.8, more: 2 }
/** How many hurt comrades a medic looks after at once. */
const PATIENTS = 3
export const edge = (by: Fighter, on: Fighter) => EDGE[`${by}>${on}`] ?? 1

export const BOLT = { hit: 42, splash: 0.75, every: 1.8, range: 17, speed: 20 }
/** Levels to buy, the gold for each, and what one level is worth. */
export const UPGRADE_COST = [100, 180, 280] as const
const WORTH = { arms: 0.12, armour: 0.12, bow: 0.25 }
const FASTER = 0.1
export const MEND = { cost: 120, part: 0.12, every: 20 }

/**
 * The soldier the player leads by hand hits harder and takes less, which is what the attention is worth. His blow strikes
 * everybody around him; an archer's or an engine's goes off as one big shot. `holds`: seconds he runs on without a word.
 */
export const LEAD = { hit: 1.1, harm: 0.8, holds: 1, every: 7, more: 1.7, wide: 0.7, /** Giants and engines are worth a whole group as they are. */ big: { hit: 1, harm: 1, more: 1.2 } }
const gain = (kind: Fighter) => (kind === 'lon' || kind === 'xe' ? LEAD.big : LEAD)
/** A medic has other things to do. */
export const canLead = (u: { kind: Fighter }) => u.kind !== 'y'

/** Would the great blow of the one led by hand hit him from there? And the castle? */
type Stood = { kind: Fighter; age: Age; x: number; z: number; boss: boolean }
export const blowHits = (u: Stood, o: Stood) => Math.hypot(o.x - u.x, o.z - u.z) - bodyOf(o) <= SPEC[u.age][u.kind].reach + (u.kind === 'cung' || u.kind === 'xe' ? 1 : LEAD.wide)
export const atGate = (u: Stood & { side: Side }) => Math.abs(homeOf(u.side === 0 ? 1 : 0) - u.x) <= SPEC[u.age][u.kind].reach + 0.1

/** One great blow per age. `count` strikes land within `wide` steps of the spot, one every `gap` seconds. */
export const POWERS = [
  { name: 'Mưa đá', cost: 75, count: 7, hit: 46, splash: 0.85, wide: 1.5, gap: 0.22 },
  { name: 'Mưa tên', cost: 80, count: 14, hit: 42, splash: 0.7, wide: 1.9, gap: 0.12 },
  { name: 'Không kích', cost: 115, count: 7, hit: 120, splash: 1.1, wide: 3, gap: 0.16 },
] as const
export const POWER_EVERY = 12
/** Nobody drops it on the other one's doorstep. */
export const POWER_KEEP_OFF = 3.5

/**
 * Gold mines out in the field: two in the middle, and one a little nearer to each side. Whoever stands at one alone for
 * a while owns it until the other side does the same. They bring gold, and merit, without miners.
 */
export const MINES: readonly { x: number; z: number }[] = [{ x: -6.5, z: -2.2 }, { x: 0, z: 2.2 }, { x: 0, z: -2.2 }, { x: 6.5, z: 2.2 }]
export const CLAIM = { near: 1.5, seconds: 2.5, gold: 2 }

/**
 * How a battle is won: bring the castle down, gather points at the mines, or hold out; the castle counts in all of these.
 * 'quan' is another game: both set up an army for the same gold, then watch them fight to the last man.
 */
export const MODES = ['thanh', 'mo', 'tru', 'quan'] as const
export type Mode = (typeof MODES)[number]
/** Points a second for every mine held, and how many win. */
export const POINTS = { mine: 1, win: 200 }

export interface Troop { side: Side; kind: Fighter; x: number; z: number; age?: Age; boss?: boolean; /** Goes for the castle, whatever the order. */ wild?: boolean; /** Guards the spot he starts on, whatever the order. */ stays?: boolean }
/** Armies that are set up by hand: how many, how far from the middle line, and when whoever is stronger has won. */
export const ARRAY = { most: 30, apart: 1.2, last: 120 }
/** What makes one battle different from another. Pairs are for side 0 and side 1. */
export interface Setup {
  map: MapId
  mode: Mode
  /** How quickly gold and merit come in (an easy machine earns less). */
  pay: [number, number]
  merit: [number, number]
  gold: [number, number]
  age: [Age, Age]
  /** Nobody gets further than this age. */
  top: [Age, Age]
  /** How strong the castles are. */
  walls: [number, number]
  /** Whom they can train; null: everybody. */
  only: [readonly Fighter[] | null, readonly Fighter[] | null]
  /** There from the beginning, or turning up later. */
  troops: readonly (Troop & { at?: number })[]
  /** Side 0 wins by lasting this long (mode 'tru'). */
  last: number
  /** Wave after wave, always stronger, until the castle falls (mode 'tru'). */
  endless: boolean
}
export const PLAIN: Setup = { map: 'dong', mode: 'thanh', pay: [1, 1], merit: [1, 1], gold: [START_GOLD, START_GOLD], age: [0, 0], top: [2, 2], walls: [1, 1], only: [null, null], troops: [], last: 180, endless: false }
/** Wave n (from 1) comes every `every` seconds and is worth this much gold; every `boss`th brings a boss. */
export const WAVES = { first: 15, every: 20, start: 110, more: 42, steeper: 2.4, boss: 7, ages: [9, 18], most: 34, /** From this wave on each one lives a little longer than the one before. */ tough: { from: 6, more: 0.045 } }
export const waveWorth = (n: number) => WAVES.start + WAVES.more * n + WAVES.steeper * n * n
/** A boss lives this much longer, hits this much harder and is this much bigger than others of his kind. */
export const BOSS = { hp: 5.5, hit: 1.5, size: 1.75 }

/** mulberry32: the same battle every time, where that matters. */
export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const minerCost = (have: number) => 50 + 20 * have

export interface Unit {
  id: number
  side: Side
  kind: Fighter
  /** The age he was trained in. */
  age: Age
  x: number
  z: number
  hp: number
  /** Unhurt he has this much. */
  full: number
  boss: boolean
  wild: boolean
  stays: boolean
  /** The line he keeps to when nobody is near. */
  lane: number
  /** Where the player put him by hand; null: he follows the order. */
  post: { x: number; z: number } | null
  /** Seconds left in which he thinks of nothing but getting there. */
  march: number
  wait: number
  /** Seconds on the move without a stop. */
  run: number
  doing: 'walk' | 'stand' | 'hit'
  /** The last blow he took came from the soldier the other player leads by hand. */
  duel: boolean
}
/** arrow: of a soldier; bolt: of the player's crossbow; stone: of an engine; rain: of a great blow; plane: harmless, only to be seen. */
export const SHOTS = ['arrow', 'bolt', 'stone', 'rain', 'plane'] as const
export type ShotKind = (typeof SHOTS)[number]
export interface Shot { id: number; side: Side; what: ShotKind; age: Age; x0: number; z0: number; x1: number; z1: number; /** Battle time; may still be to come. */ from: number; to: number; /** A soldier, 0 for the ground, -1 for the castle. */ target: number; hit: number; splash: number; /** From a soldier led by hand. */ led?: boolean }
export interface Camp {
  gold: number
  merit: number
  age: Age
  miners: number
  hp: number
  order: Order
  queue: { what: Buy; left: number; to?: { x: number; z: number } }[]
  /** Seconds until the crossbow, the great blow and the masons are ready again. */
  reload: number
  rest: number
  mending: number
  up: Record<Upgrade, number>
  /** Whom the player leads himself, where to, and for how long that word is good; seconds until his next great blow. */
  lead: { id: number; dx: number; dz: number; left: number } | null
  slash: number
  /** What has been picked up on the way (survival). */
  hand: Hand
  /** From holding mines; only counts in mode 'mo'. */
  points: number
  tally: Tally
}
/** What a side has done so far: soldiers felled and lost, mines taken, harm done by the crossbow and the great blows. */
export interface Tally { felled: number; lost: number; mines: number; aimed: number; bosses: number; /** By the soldier led by hand. */ hero: number }

const SIGHT = 4.5
/** How far from his post a soldier goes after somebody while holding a line. */
const LEASH = 3.5
/** Where "hold" is, from the middle: out of bowshot of the others doing the same. */
const HOLD = 4
/** With nobody in sight they run: a long field should not mean a long wait. */
const RUN = 1.45
/** How far a group put down in one spot spreads around it. */
const GROUP = 1.4
const bodyOf = (u: Pick<Unit, 'kind' | 'boss'>) => ROLES[u.kind].body * (u.boss ? BOSS.size : 1)
/** Seconds in which somebody sent off by hand thinks of nothing but getting there. */
const marchOf = (u: Pick<Unit, 'x' | 'z' | 'kind'>, to: { x: number; z: number }) => 0.5 + (1.4 * Math.hypot(to.x - u.x, to.z - u.z)) / ROLES[u.kind].speed
export const homeOf = (side: Side) => (side === 0 ? -WALL : WALL)
/** +1 towards the enemy. */
export const ahead = (side: Side) => (side === 0 ? 1 : -1)
const post = (order: Order, side: Side) => (order === 'thu' ? homeOf(side) + ahead(side) * 2.4 : -ahead(side) * HOLD)
/** Bows stay behind the swords. */
const BEHIND: Record<Fighter, number> = { kiem: 0, cung: 1.5, giao: 0.5, lon: -0.4, ngua: 0.8, xe: 2.6, y: 1.8 }

/** `flag` 1: all side 0's, -1: side 1's; in between it is being taken. */
export interface Claim { flag: number; owner: Side | null }

export class Battle {
  time = 0
  camps: [Camp, Camp]
  units: Unit[] = []
  shots: Shot[] = []
  winner: Side | 'draw' | null = null
  mines: Claim[] = MINES.map(() => ({ flag: 0, owner: null }))
  readonly setup: Setup
  /** What each castle has when it is whole. */
  readonly whole: [number, number]
  /** How many have come, where they never end. */
  wave = 0
  /** Cards held out to side 0. Everything waits until one is taken. */
  offer: readonly Card[] | null = null
  /** Done setting up. */
  ready: [boolean, boolean] = [false, false]
  /** What the armies were worth when it began, for how much is left of them. */
  private began: [number, number] | null = null
  private later: (Troop & { at?: number })[]
  private next = 1

  constructor(private rnd: () => number = Math.random, setup: Partial<Setup> = {}) {
    this.setup = { ...PLAIN, ...setup }
    const { walls, gold, age, troops } = this.setup
    this.whole = [CASTLE_HP * walls[0], CASTLE_HP * walls[1]]
    const camp = (side: Side): Camp => ({ gold: gold[side], merit: 0, age: age[side], miners: 0, hp: this.whole[side], points: 0, order: 'giu', queue: [], reload: 0, rest: 0, mending: 0, lead: null, slash: 0, hand: {}, up: { arms: 0, armour: 0, bow: 0 }, tally: { felled: 0, lost: 0, mines: 0, aimed: 0, bosses: 0, hero: 0 } })
    this.camps = [camp(0), camp(1)]
    this.later = [...troops]
    this.arrive()
  }

  /** Puts somebody on the field. */
  add(side: Side, kind: Fighter, x: number, z: number, { age = this.camps[side].age, boss = false, wild = false, stays = false, to = null, tough = 1 }: { age?: Age; boss?: boolean; wild?: boolean; stays?: boolean; to?: { x: number; z: number } | null; tough?: number } = {}): Unit {
    const full = SPEC[age][kind].hp * (boss ? BOSS.hp : 1) * tough
    const u: Unit = { id: this.next++, side, kind, age, x, z, hp: full, full, boss, wild, stays, lane: z, post: stays ? { x, z } : to, march: to ? marchOf({ x, z, kind }, to) : 0, wait: 0.3, run: 0, doing: 'walk', duel: false }
    this.units.push(u)
    return u
  }

  private arrive() {
    if (!this.later.length) return
    this.later = this.later.filter((t) => {
      if ((t.at ?? 0) > this.time) return true
      this.add(t.side, t.kind, t.x, t.z, t)
      return false
    })
  }

  /** May this side train him, in this age? */
  allowed(side: Side, what: Buy): boolean { return known(what, this.camps[side].age) && (what === 'mo' || (this.setup.only[side]?.includes(what) ?? true)) }

  army(side: Side) { return this.units.reduce((n, u) => n + (u.side === side ? 1 : 0), 0) }
  private coming(side: Side, what: 'mo' | 'army') { return this.camps[side].queue.reduce((n, q) => n + ((q.what === 'mo') === (what === 'mo') ? 1 : 0), 0) }
  price(side: Side, what: Buy) { return what === 'mo' ? minerCost(this.camps[side].miners + this.coming(side, 'mo')) : SPEC[this.camps[side].age][what].cost }

  canBuy(side: Side, what: Buy): boolean {
    const camp = this.camps[side]
    if (what !== 'mo' && this.units.filter((u) => u.side === side && u.kind === what).length + camp.queue.filter((q) => q.what === what).length >= (LIMIT[what] ?? Infinity)) return false
    const room = what === 'mo' ? camp.miners + this.coming(side, 'mo') < MAX_MINERS : this.army(side) + this.coming(side, 'army') < MAX_ARMY
    return room && this.allowed(side, what) && camp.queue.length < MAX_QUEUE && camp.gold >= this.price(side, what)
  }

  /** False when it cannot be done (any more). */
  command(side: Side, cmd: Command): boolean {
    if (this.winner !== null || (this.offer && cmd.c !== 'pick')) return false
    const camp = this.camps[side]
    if (this.setup.mode === 'quan' && !['put', 'lift', 'auto', 'ready', 'move'].includes(cmd.c)) return false
    if (cmd.c === 'pick') return this.pick(side, cmd.card)
    if (cmd.c === 'order') {
      camp.order = cmd.to
      for (const u of this.units) if (u.side === side && !u.stays) u.post = null
    } else if (cmd.c === 'move') return this.setup.mode === 'quan' ? this.shift(side, cmd.ids, cmd.x, cmd.z) : this.place(side, cmd.ids, cmd.x, cmd.z)
    else if (cmd.c === 'buy') {
      if (!this.canBuy(side, cmd.what)) return false
      camp.gold -= this.price(side, cmd.what)
      const to = cmd.what !== 'mo' && cmd.x !== undefined && cmd.z !== undefined && Math.abs(cmd.x) <= WALL && Math.abs(cmd.z) <= WIDE ? this.stands(cmd.x, cmd.z, cmd.what) : undefined
      camp.queue.push({ what: cmd.what, left: cmd.what === 'mo' ? 3 : SPEC[camp.age][cmd.what].train, ...(to && { to }) })
    } else if (cmd.c === 'age') {
      const cost = AGE_COST[camp.age]
      if (cost === undefined || camp.merit < cost || camp.age >= this.setup.top[side]) return false
      camp.merit -= cost
      camp.age = (camp.age + 1) as Age
      camp.hp = Math.min(this.whole[side], camp.hp + this.whole[side] * AGE_MEND)
    } else if (cmd.c === 'up') {
      const cost = UPGRADE_COST[camp.up[cmd.what]]
      if (cost === undefined || camp.gold < cost) return false
      camp.gold -= cost
      camp.up[cmd.what]++
    } else if (cmd.c === 'mend') {
      if (camp.gold < MEND.cost || camp.mending > 0 || camp.hp >= this.whole[side]) return false
      camp.gold -= MEND.cost
      camp.mending = MEND.every
      camp.hp = Math.min(this.whole[side], camp.hp + this.whole[side] * MEND.part)
    } else if (cmd.c === 'power') return this.power(side, cmd.x, cmd.z)
    else if (cmd.c === 'lead') return this.lead(side, cmd.id)
    else if (cmd.c === 'steer') {
      if (!camp.lead) return false
      const far = Math.max(1, Math.hypot(cmd.dx, cmd.dz))
      Object.assign(camp.lead, { dx: cmd.dx / far, dz: cmd.dz / far, left: LEAD.holds })
    } else if (cmd.c === 'slash') return this.slash(side)
    else if (cmd.c === 'put') return this.put(side, cmd.what, cmd.age, cmd.x, cmd.z)
    else if (cmd.c === 'lift') return this.lift(side, cmd.ids)
    else if (cmd.c === 'auto') return this.muster(side)
    else if (cmd.c === 'ready') {
      if (!this.army(side)) return false
      this.ready[side] = true
    }
    else {
      const foe = cmd.id === undefined ? undefined : this.units.find((u) => u.id === cmd.id && u.side !== side)
      const [x, z] = foe ? [foe.x, foe.z] : [cmd.x, cmd.z]
      const far = Math.abs(x - homeOf(side))
      if (camp.reload > 0 || far > BOLT.range || Math.abs(z) > WIDE + 1) return false
      camp.reload = (BOLT.every * (1 - FASTER * camp.up.bow)) / (1 + GIFT.no * (camp.hand.no ?? 0))
      this.shots.push({ id: this.next++, side, what: 'bolt', age: camp.age, x0: homeOf(side) - ahead(side), z0: 0, x1: x, z1: z, from: this.time, to: this.time + 0.25 + far / BOLT.speed, target: foe?.id ?? 0, hit: BOLT.hit * STRONGER[camp.age] * (1 + WORTH.bow * camp.up.bow), splash: BOLT.splash })
    }
    return true
  }

  /** Why somebody cannot be put there; null when he can. */
  cannot(side: Side, what: Fighter, age: Age, x: number): 'vàng' | 'chỗ' | 'đủ' | 'loại' | null {
    if (this.setup.mode !== 'quan' || this.time > 0 || age < SINCE[what] || !(this.setup.only[side]?.includes(what) ?? true) || age > this.setup.top[side]) return 'loại'
    if (x * ahead(side) > -ARRAY.apart || Math.abs(x) > WALL - 1) return 'chỗ'
    if (this.army(side) >= ARRAY.most || this.units.filter((u) => u.side === side && u.kind === what).length >= (LIMIT[what] ?? Infinity)) return 'đủ'
    return this.camps[side].gold < arrayCost(what, age) ? 'vàng' : null
  }

  private put(side: Side, what: Fighter, age: Age, x: number, z: number): boolean {
    if (this.ready[side] || this.cannot(side, what, age, x)) return false
    const at = this.stands(x, Math.max(-WIDE, Math.min(WIDE, z)), what)
    this.camps[side].gold -= arrayCost(what, age)
    this.add(side, what, at.x, at.z, { age })
    // Nobody on top of anybody.
    for (let i = 0; i < 8; i++) this.spread()
    return true
  }

  private lift(side: Side, ids?: readonly number[]): boolean {
    if (this.setup.mode !== 'quan' || this.time > 0 || this.ready[side]) return false
    const gone = this.units.filter((u) => u.side === side && !u.stays && (ids?.includes(u.id) ?? true))
    for (const u of gone) this.camps[side].gold += arrayCost(u.kind, u.age)
    this.units = this.units.filter((u) => !gone.includes(u))
    return gone.length > 0
  }

  /** Somebody already set up, put somewhere else. Once it has begun nobody interferes. */
  private shift(side: Side, ids: readonly number[], x: number, z: number): boolean {
    if (this.time > 0 || this.ready[side] || x * ahead(side) > -ARRAY.apart || Math.abs(x) > WALL - 1) return false
    const group = this.units.filter((u) => u.side === side && !u.stays && ids.includes(u.id))
    for (const u of group) {
      const at = this.stands(x, Math.max(-WIDE, Math.min(WIDE, z)), u.kind)
      u.x = at.x
      u.z = at.z
    }
    for (let i = 0; i < 8; i++) this.spread()
    return group.length > 0
  }

  /** Spends what gold is left on a mixed army: shields in front, bows behind them, riders on the wings. */
  private muster(side: Side): boolean {
    const camp = this.camps[side]
    const before = this.army(side)
    for (let tries = 0; tries < 200; tries++) {
      // As far along as the gold allows: late soldiers are worth more than they cost more.
      const age = Math.min(this.setup.top[side], Math.floor(this.rnd() * 3)) as Age
      const fits = FIGHTERS.filter((k) => k !== 'y' && !this.cannot(side, k, age, -ahead(side) * 4))
      if (!fits.length) {
        if (FIGHTERS.every((k) => ([0, 1, 2] as const).every((a) => this.cannot(side, k, a, -ahead(side) * 4)))) break
        continue
      }
      const what = fits[Math.floor(this.rnd() * fits.length)]
      const row = (what === 'cung' ? 5.6 : what === 'xe' ? 7 : what === 'ngua' ? 4.6 : what === 'giao' ? 3.9 : 3) + this.rnd() * 0.9
      const z = what === 'ngua' ? (this.rnd() < 0.5 ? -1 : 1) * (1.6 + this.rnd()) : (this.rnd() * 2 - 1) * (WIDE - 0.4)
      this.put(side, what, age, -ahead(side) * row, z)
    }
    return camp.gold >= 0 && this.army(side) > before
  }

  /** How much there is on the field, in gold. */
  worth(side: Side) { return this.units.reduce((n, u) => n + (u.side === side ? (arrayCost(u.kind, u.age) * (u.boss ? 4 : 1) * u.hp) / u.full : 0), 0) }
  /** 0..1: what is left of an army that was set up. */
  left(side: Side) { return this.began ? Math.min(1, this.worth(side) / Math.max(1, this.began[side])) : 1 }

  /** The spot itself, or next to whatever is in the way there. */
  private stands(x: number, z: number, kind: Fighter) { return clear(this.setup.map, x, z, ROLES[kind].body + 0.05, WIDE) }

  /** They keep their places among each other, a little closer together. */
  private place(side: Side, ids: readonly number[], x: number, z: number): boolean {
    const group = this.units.filter((u) => u.side === side && ids.includes(u.id))
    if (!group.length || Math.abs(x) > WALL || Math.abs(z) > WIDE) return false
    const mid = (k: 'x' | 'z') => group.reduce((n, u) => n + u[k], 0) / group.length
    const [mx, mz] = [mid('x'), mid('z')]
    for (const u of group) {
      const far = Math.hypot(u.x - mx, u.z - mz)
      const keep = far > GROUP ? GROUP / far : 1
      u.post = this.stands(Math.max(-WALL, Math.min(WALL, x + (u.x - mx) * keep)), Math.max(-WIDE, Math.min(WIDE, z + (u.z - mz) * keep)), u.kind)
      u.march = marchOf(u, u.post)
    }
    return true
  }

  private lead(side: Side, id: number | null): boolean {
    const camp = this.camps[side]
    if (id === null) {
      const was = camp.lead
      camp.lead = null
      return !!was
    }
    const u = this.units.find((o) => o.id === id)
    if (!u || u.side !== side || u.stays || !canLead(u)) return false
    camp.lead = { id, dx: 0, dz: 0, left: 0 }
    u.post = null
    return true
  }
  /** Led by the player himself? */
  private led(u: Unit) { return this.camps[u.side].lead?.id === u.id }

  /** False, and nothing spent, when there is nobody to hit. */
  private slash(side: Side): boolean {
    const camp = this.camps[side]
    const u = camp.lead && this.units.find((o) => o.id === camp.lead?.id)
    if (!u || camp.slash > 0) return false
    const spec = SPEC[u.age][u.kind]
    const far = u.kind === 'cung' || u.kind === 'xe'
    const foes = this.units.filter((o) => o.side !== side && o.hp > 0 && blowHits(u, o))
    const other = (side === 0 ? 1 : 0) as Side
    const gate = this.setup.mode !== 'quan' && atGate(u)
    if (!foes.length && !gate) return false
    camp.slash = LEAD.every / (1 + GIFT.tay.rest * (camp.hand.tay ?? 0))
    u.wait = spec.every
    const hit = this.force(u) * gain(u.kind).more
    if (far && foes.length) {
      const near = (o: Unit) => Math.hypot(o.x - u.x, o.z - u.z)
      this.shoot(u, foes.reduce((a, b) => (near(b) < near(a) ? b : a)), hit, Math.max(spec.splash, 0.8))
    } else if (foes.length) foes.forEach((o) => this.feed(u, this.hurt(o, hit * edge(u.kind, o.kind), false, true)))
    else this.camps[other].hp -= hit * spec.siege
    return true
  }

  /** Goes where he is steered. Standing still he fights whoever is near; on the run only who carries a blade does. */
  private obey(u: Unit, spec: Spec, { dx, dz, left }: NonNullable<Camp['lead']>) {
    const moving = left > 0 && Math.hypot(dx, dz) > 0.15
    let foe: Unit | null = null
    let near: number = spec.reach
    for (const o of this.units) {
      const d = o.side === u.side || o.hp <= 0 ? Infinity : Math.hypot(o.x - u.x, o.z - u.z) - bodyOf(o)
      if (d <= near) { near = d; foe = o }
    }
    if (moving) {
      if (foe && u.wait <= 0 && u.kind !== 'cung' && u.kind !== 'xe') this.strike(u, foe)
      return this.walk(u, Math.max(-WALL, Math.min(WALL, u.x + dx * 1.5)), Math.max(-WIDE, Math.min(WIDE, u.z + dz * 1.5)), RUN * Math.min(1, Math.hypot(dx, dz)))
    }
    const gate = this.setup.mode !== 'quan' && atGate(u)
    if (!foe && !gate) return this.stand(u)
    u.doing = 'hit'
    if (u.wait <= 0) this.strike(u, foe)
  }

  private power(side: Side, x: number, z: number): boolean {
    const camp = this.camps[side]
    const p = POWERS[camp.age]
    if (camp.rest > 0 || camp.merit < p.cost || Math.abs(z) > WIDE + 1 || Math.abs(x) > WALL || Math.abs(x - homeOf(side === 0 ? 1 : 0)) < POWER_KEEP_OFF) return false
    camp.merit -= p.cost
    camp.rest = POWER_EVERY
    const go = ahead(side)
    const planes = camp.age === 2
    const count = Math.round(p.count * (1 + GIFT.troi * (camp.hand.troi ?? 0)))
    // A moment of warning: whoever watches can still pull back.
    const start = this.time + (planes ? 1.1 : 0.7)
    if (planes) this.shots.push({ id: this.next++, side, what: 'plane', age: 2, x0: x - go * 20, z0: z, x1: x + go * 20, z1: z, from: this.time, to: this.time + 2.6 + p.gap * count, target: 0, hit: 0, splash: 0 })
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2
      const d = Math.sqrt(this.rnd()) * p.wide
      const [x1, z1] = planes ? [x + go * p.wide * ((2 * i) / (count - 1) - 1), z + (this.rnd() - 0.5) * 1.2] : [x + Math.cos(a) * d, z + Math.sin(a) * d]
      const from = start + i * p.gap
      this.shots.push({ id: this.next++, side, what: 'rain', age: camp.age, x0: x1 - go * (planes ? 1.5 : 3), z0: z1, x1, z1, from, to: from + 0.55, target: 0, hit: p.hit, splash: p.splash })
    }
    return true
  }

  step() {
    if (this.winner !== null || this.offer) return
    this.time += STEP
    this.arrive()
    if (this.setup.endless && this.time >= WAVES.first + WAVES.every * this.wave) this.storm()
    const array = this.setup.mode === 'quan'
    if (array) this.began ??= [this.worth(0), this.worth(1)]
    if (!array) for (const side of [0, 1] as const) this.work(side)
    for (const { lead } of this.camps) if (lead) lead.left -= STEP
    for (const u of this.units) this.act(u)
    this.spread()
    this.land()
    this.units = this.units.filter((u) => {
      if (u.hp > 0) return true
      const cost = SPEC[u.age][u.kind].cost * (u.boss ? 2 : 1)
      const other = (u.side === 0 ? 1 : 0) as Side
      this.camps[u.side].merit += cost * MERIT.loss * this.setup.merit[u.side]
      this.camps[other].merit += cost * MERIT.kill * this.setup.merit[other]
      this.camps[u.side].tally.lost++
      this.camps[other].tally.felled++
      if (u.boss) this.camps[other].tally.bosses++
      if (u.duel) this.camps[other].tally.hero++
      if (this.led(u)) this.camps[u.side].lead = null
      const { thu } = this.camps[u.side].hand
      if (thu) this.shots.push({ id: this.next++, side: u.side, what: 'rain', age: 0, x0: u.x, z0: u.z, x1: u.x, z1: u.z, from: this.time, to: this.time + 0.45, target: 0, hit: GIFT.thu.hit * thu * STRONGER[u.age], splash: GIFT.thu.splash })
      return false
    })
    if (array) return this.judge()
    this.hoist()
    if (this.time > CRUMBLE_AT && this.setup.mode !== 'tru') for (const side of [0, 1] as const) this.camps[side].hp -= this.whole[side] * CRUMBLE * (1 - PROP * this.held(side)) * STEP
    const [a, b] = this.camps
    if (a.hp <= 0 || b.hp <= 0) {
      this.winner = Math.abs(a.hp - b.hp) < 1e-6 ? 'draw' : a.hp > b.hp ? 0 : 1
      for (const c of this.camps) c.hp = Math.max(0, c.hp)
    } else if (this.setup.mode === 'tru' && this.time >= this.setup.last) this.winner = 0
    else if (this.setup.mode === 'mo' && Math.max(a.points, b.points) >= POINTS.win) this.winner = a.points === b.points ? 'draw' : a.points > b.points ? 0 : 1
  }

  /** The next wave: one or two kinds of soldiers, more of them every time. */
  private storm() {
    const n = ++this.wave
    this.help(n)
    const age = (n < WAVES.ages[0] ? 0 : n < WAVES.ages[1] ? 1 : 2) as Age
    let gold = waveWorth(n)
    const gate = homeOf(1) - 0.5
    const tough = 1 + Math.max(0, n - WAVES.tough.from) * WAVES.tough.more
    if (n % WAVES.boss === 0) {
      this.add(1, 'lon', gate, 0, { age, boss: true, wild: true, tough })
      gold *= 0.45
    }
    const kinds = FIGHTERS.filter((k) => SINCE[k] <= age && k !== 'y')
    const two = [kinds[Math.floor(this.rnd() * kinds.length)], kinds[Math.floor(this.rnd() * kinds.length)]]
    for (let i = 0; this.army(1) < WAVES.most; i++) {
      const kind = two[i % 2]
      if (gold < SPEC[age][kind].cost) break
      gold -= SPEC[age][kind].cost
      this.add(1, kind, gate + 0.4 * Math.floor(i / 6), ((i % 6) - 2.5) * 0.9, { age, wild: true, tough })
    }
  }

  /** What the cards bring with every wave, and the next ones. */
  private help(n: number) {
    const camp = this.camps[0]
    camp.hp = Math.min(this.whole[0], camp.hp + this.whole[0] * GIFT.tuong.wave * (camp.hand.tuong ?? 0))
    const kinds = FIGHTERS.filter((k) => SINCE[k] <= camp.age && !LIMIT[k])
    for (let i = GIFT.tan * (camp.hand.tan ?? 0); i > 0 && this.army(0) < MAX_ARMY; i--) this.add(0, kinds[Math.floor(this.rnd() * kinds.length)], homeOf(0), (this.rnd() * 2 - 1) * 2)
    const cards = dealsAt(n) ? deal(camp.hand, this.rnd) : []
    this.offer = cards.length ? cards : null
  }

  private pick(side: Side, card: Card): boolean {
    if (side !== 0 || !this.offer?.includes(card)) return false
    const camp = this.camps[0]
    camp.hand = { ...camp.hand, [card]: Math.min(DEEP, (camp.hand[card] ?? 0) + 1) }
    this.offer = null
    if (card === 'tui') camp.gold += GIFT.tui.gold + GIFT.tui.wave * this.wave
    if (card === 'tuong') camp.hp = Math.min(this.whole[0], camp.hp + this.whole[0] * GIFT.tuong.now)
    return true
  }

  /** Two armies: whoever still stands has won; if it takes forever, whoever has more left. */
  private judge() {
    const left = ([0, 1] as const).map((side) => this.worth(side))
    // A medic alone cannot win anything.
    const fights = ([0, 1] as const).map((side) => this.units.some((u) => u.side === side && u.kind !== 'y'))
    if (fights[0] && fights[1] && this.time < ARRAY.last) return
    const [a, b] = fights[0] === fights[1] ? left : [Number(fights[0]), Number(fights[1])]
    this.winner = Math.abs(a - b) < 1e-6 ? 'draw' : a > b ? 0 : 1
  }

  /** How many of the mines out there are this side's. */
  held(side: Side) { return this.mines.reduce((n, c) => n + (c.owner === side ? 1 : 0), 0) }

  /** Gold a second. */
  income(side: Side) { return (INCOME + PER_MINER * this.camps[side].miners + CLAIM.gold * this.held(side)) * this.setup.pay[side] * (1 + GIFT.mach * (this.camps[side].hand.mach ?? 0)) }

  private hoist() {
    MINES.forEach((at, i) => {
      const here = [0, 0]
      for (const u of this.units) if (Math.hypot(u.x - at.x, u.z - at.z) < CLAIM.near) here[u.side]++
      if (!here[0] === !here[1]) return
      const c = this.mines[i]
      const to = here[0] ? 1 : -1
      c.flag = Math.max(-1, Math.min(1, c.flag + (to * STEP) / CLAIM.seconds))
      if (c.flag === to) {
        if (c.owner === null) this.camps[to === 1 ? 0 : 1].tally.mines++
        c.owner = to === 1 ? 0 : 1
      }
      // Lost as soon as it is more theirs than mine.
      else if (c.owner !== null && c.owner !== (to === 1 ? 0 : 1) && Math.sign(c.flag) !== -to) c.owner = null
    })
  }

  private work(side: Side) {
    const camp = this.camps[side]
    camp.gold += this.income(side) * STEP
    camp.merit += (MERIT.time + MERIT.mine * this.held(side)) * this.setup.merit[side] * STEP
    camp.points += POINTS.mine * this.held(side) * STEP
    camp.reload = Math.max(0, camp.reload - STEP)
    camp.rest = Math.max(0, camp.rest - STEP)
    camp.mending = Math.max(0, camp.mending - STEP)
    camp.slash = Math.max(0, camp.slash - STEP)
    const first = camp.queue[0]
    if (!first) return
    first.left -= STEP * (1 + GIFT.trong * (camp.hand.trong ?? 0))
    if (first.left > 0) return
    camp.queue.shift()
    if (first.what === 'mo') camp.miners++
    else {
      const lane = (this.rnd() * 2 - 1) * (WIDE - 0.3)
      this.add(side, first.what, homeOf(side), lane * 0.3, { to: first.to ?? null }).lane = lane
    }
  }

  private act(u: Unit) {
    const spec = SPEC[u.age][u.kind]
    const camp = this.camps[u.side]
    u.wait -= STEP
    if (camp.lead?.id === u.id) return this.obey(u, spec, camp.lead)
    const goal = u.post ?? (camp.order === 'cong' || u.wild || this.setup.mode === 'quan' ? null : this.stands(post(camp.order, u.side) - ahead(u.side) * BEHIND[u.kind], u.lane, u.kind))
    if (u.post) {
      u.march -= STEP
      if (Math.hypot(u.post.x - u.x, u.post.z - u.z) < 0.7) u.march = 0
    }
    const marching = !!u.post && u.march > 0
    if (u.kind === 'y') return this.nurse(u, spec, goal)
    let foe: Unit | null = null
    let near = Infinity
    let best = Infinity
    for (const o of this.units) {
      if (o.side === u.side || o.hp <= 0) continue
      const d = Math.hypot(o.x - u.x, o.z - u.z) - bodyOf(o)
      const rank = HUNTS[u.kind]?.includes(o.kind) ? d - KEEN : d
      if (d > Math.max(SIGHT, spec.reach) || rank >= best) continue
      if (marching && goal) {
        // On the way he only stops for somebody who stands in it: that is how to pull back, or go around.
        const way = Math.hypot(goal.x - u.x, goal.z - u.z) * Math.hypot(o.x - u.x, o.z - u.z)
        if (d > Math.min(1, spec.reach) || (goal.x - u.x) * (o.x - u.x) + (goal.z - u.z) * (o.z - u.z) < way * 0.5) continue
      // Whoever holds a line lets the enemy come, unless he can be reached from where he stands.
      } else if (goal && d > spec.reach && (u.post ? Math.hypot(o.x - goal.x, o.z - goal.z) : Math.abs(o.x - goal.x)) > LEASH) continue
      near = d
      best = rank
      foe = o
    }
    if (foe) {
      if (near <= spec.reach) {
        u.doing = 'hit'
        if (u.wait <= 0) this.strike(u, foe)
      } else this.walk(u, foe.x, foe.z)
      return
    }
    if (this.setup.mode === 'quan' && (!goal || !marching)) {
      // No castles here: on to whoever is nearest, however far.
      const next = this.units.reduce<Unit | null>((best, o) => (o.side !== u.side && o.hp > 0 && (!best || Math.hypot(o.x - u.x, o.z - u.z) < Math.hypot(best.x - u.x, best.z - u.z)) ? o : best), null)
      return next ? this.walk(u, next.x, next.z, RUN) : this.stand(u)
    }
    const wall = homeOf(u.side === 0 ? 1 : 0)
    // Put down within reach of the castle, he knows what to do.
    if (!goal || (u.post && !marching)) {
      if (Math.abs(wall - u.x) <= spec.reach + 0.1) {
        u.doing = 'hit'
        if (u.wait <= 0) this.strike(u, null)
        return
      }
      if (!goal) return this.walk(u, wall, u.lane, RUN)
    }
    if (Math.hypot(goal.x - u.x, goal.z - u.z) > 0.25) this.walk(u, goal.x, goal.z, RUN)
    else this.stand(u)
  }

  private stand(u: Unit) {
    u.doing = 'stand'
    u.run = 0
  }

  /** Stays behind the others and patches up whoever is hurt. */
  private nurse(u: Unit, spec: Spec, goal: { x: number; z: number } | null) {
    const mates = this.units.filter((o) => o.side === u.side && o !== u && o.hp > 0)
    const far = (o: Unit) => Math.hypot(o.x - u.x, o.z - u.z)
    const hurt = mates.filter((o) => o.hp < o.full - 1).sort((a, b) => far(a) - far(b))
    const close = hurt.filter((o) => far(o) <= spec.reach).slice(0, PATIENTS)
    if (close.length) {
      u.doing = 'hit'
      u.run = 0
      if (u.wait > 0) return
      u.wait = spec.every
      for (const o of close) o.hp = Math.min(o.full, o.hp + spec.hit)
    } else if (hurt[0] && far(hurt[0]) < SIGHT && !(u.post && u.march > 0)) this.walk(u, hurt[0].x, hurt[0].z)
    else {
      const go = ahead(u.side)
      const front = mates.filter((o) => o.kind !== 'y').reduce((x, o) => Math.max(x, o.x * go), -Infinity)
      // Nobody left to follow: home.
      const to = goal ?? { x: front > -Infinity ? (front - BEHIND.y) * go : post('thu', u.side), z: u.lane }
      if (Math.hypot(to.x - u.x, to.z - u.z) > 0.25) this.walk(u, to.x, to.z, RUN)
      else this.stand(u)
    }
  }

  private walk(u: Unit, x: number, z: number, pace = 1) {
    const { map } = this.setup
    const to = way(map, u, x, z, ROLES[u.kind].body, WIDE)
    const d = Math.hypot(to.x - u.x, to.z - u.z)
    const go = Math.min(d, ROLES[u.kind].speed * pace * (inWoods(map, u.x, u.z) ? WOODS.pace : 1) * STEP)
    u.doing = 'walk'
    u.run += STEP
    if (d < 1e-6) return
    u.x += ((to.x - u.x) / d) * go
    u.z += ((to.z - u.z) / d) * go
  }

  /** `aimed`: by the other player's own hand; `led`: by the soldier he leads. */
  private hurt(o: Unit, hit: number, aimed = false, led = false): number {
    o.duel = led
    const harm = (hit * (this.led(o) ? gain(o.kind).harm : 1)) / (1 + WORTH.armour * this.camps[o.side].up.armour) / (1 + GIFT.khien * (this.camps[o.side].hand.khien ?? 0))
    const real = Math.min(harm, Math.max(0, o.hp))
    if (aimed) this.camps[o.side === 0 ? 1 : 0].tally.aimed += real
    o.hp -= harm
    return real
  }
  /** Who strikes by hand may get some of it back. */
  private feed(u: Unit, harm: number) { u.hp = Math.min(u.full, u.hp + harm * GIFT.mau * (this.camps[u.side].hand.mau ?? 0)) }

  /** What one blow of his does, before whom it hits. */
  private force(u: Unit) { return SPEC[u.age][u.kind].hit * (1 + WORTH.arms * this.camps[u.side].up.arms) * (u.boss ? BOSS.hit : 1) * (this.led(u) ? gain(u.kind).hit * (1 + GIFT.tay.hit * (this.camps[u.side].hand.tay ?? 0)) : 1) * harder(this.camps[u.side].hand, u.kind) }

  /** `foe` null: at the castle. */
  private shoot(u: Unit, foe: Unit | null, hit: number, splash: number) {
    const [x1, z1] = foe ? [foe.x, foe.z] : [homeOf(u.side === 0 ? 1 : 0), u.z]
    const lob = u.kind === 'xe'
    this.shots.push({ id: this.next++, side: u.side, what: lob ? 'stone' : 'arrow', age: u.age, x0: u.x, z0: u.z, x1, z1, from: this.time, to: this.time + (lob ? 0.5 : 0.2) + Math.hypot(x1 - u.x, z1 - u.z) * 0.07, target: foe ? (lob ? 0 : foe.id) : -1, hit, splash, led: this.led(u) })
  }

  /** `foe` null: the castle. */
  private strike(u: Unit, foe: Unit | null) {
    const spec = SPEC[u.age][u.kind]
    u.wait = spec.every * (0.92 + this.rnd() * 0.16)
    const other = (u.side === 0 ? 1 : 0) as Side
    const charge = u.kind === 'ngua' && u.run > CHARGE.after && foe?.kind !== 'giao'
    u.run = 0
    const hit = this.force(u) * (charge ? CHARGE.more : 1)
    if (u.kind === 'cung' || u.kind === 'xe') return this.shoot(u, foe, hit, spec.splash)
    if (!foe) {
      this.camps[other].hp -= hit * spec.siege
      return
    }
    for (const o of this.units) {
      if (o === foe || (spec.splash && o.side === other && Math.hypot(o.x - foe.x, o.z - foe.z) < spec.splash)) this.feed(u, this.hurt(o, hit * edge(u.kind, o.kind), false, this.led(u)))
    }
  }

  /** Trees stop half of what flies in flat. */
  private cover(o: Unit) { return inWoods(this.setup.map, o.x, o.z) ? WOODS.harm : 1 }

  private land() {
    this.shots = this.shots.filter((s) => {
      const foe = s.target > 0 ? this.units.find((u) => u.id === s.target) : undefined
      if (foe) { s.x1 = foe.x; s.z1 = foe.z }
      if (this.time < s.to) return true
      const by = s.what === 'stone' ? 'xe' : 'cung'
      if (s.target < 0) this.camps[s.side === 0 ? 1 : 0].hp -= s.hit * ROLES[by].siege
      else if (s.splash) {
        for (const o of this.units) if (o.side !== s.side && Math.hypot(o.x - s.x1, o.z - s.z1) < s.splash + bodyOf(o)) this.hurt(o, s.hit * (s.what === 'stone' ? edge('xe', o.kind) : s.what === 'arrow' ? edge('cung', o.kind) * this.cover(o) : s.what === 'bolt' ? this.cover(o) : 1), s.what === 'bolt' || s.what === 'rain', s.led)
      } else if (foe) this.hurt(foe, s.hit * edge(by, foe.kind) * this.cover(foe), false, s.led)
      return false
    })
  }

  /** Nobody stands inside somebody else, or outside the field. */
  private spread() {
    const all = this.units
    for (let i = 0; i < all.length; i++) {
      const a = all[i]
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j]
        const need = bodyOf(a) + bodyOf(b)
        const dx = b.x - a.x
        const dz = b.z - a.z
        const d = Math.hypot(dx, dz)
        if (d >= need) continue
        // Exactly on top of each other: any direction will do, as long as it is always the same one.
        const [nx, nz] = d > 1e-4 ? [dx / d, dz / d] : [0, a.id < b.id ? 1 : -1]
        // The heavier one gives way less.
        const share = bodyOf(b) / need
        const push = (need - d) * 0.35
        a.x -= nx * push * share
        a.z -= nz * push * share
        b.x += nx * push * (1 - share)
        b.z += nz * push * (1 - share)
      }
    }
    for (const u of all) {
      const at = clear(this.setup.map, u.x, Math.max(-WIDE, Math.min(WIDE, u.z)), ROLES[u.kind].body, WIDE)
      u.x = Math.max(-WALL, Math.min(WALL, at.x))
      u.z = at.z
    }
  }
}

// ── Aiming the crossbow ───────────────────────────────────────

export interface Mark { x: number; z: number; id?: number; ok: boolean; /** The great blow may fall here. */ power: boolean }

/**
 * Where a look from `p` along `d` (in steps) meets the field: an enemy soldier if it passes close to one, else the
 * ground. `ok` is false out of range; null when looking past the field altogether.
 */
export function aimAt(p: readonly number[], d: readonly number[], foes: readonly { id: number; x: number; z: number; kind: Fighter }[], side: Side): Mark | null {
  const inRange = (x: number) => Math.abs(x - homeOf(side)) <= BOLT.range
  const open = (x: number) => Math.abs(x) <= WALL && Math.abs(x - homeOf(side === 0 ? 1 : 0)) >= POWER_KEEP_OFF
  let best: Mark | null = null
  let near = Infinity
  for (const f of foes) {
    const tall = f.kind === 'lon' ? 0.9 : f.kind === 'xe' ? 0.6 : 0.5
    const to = [f.x - p[0], tall - p[1], f.z - p[2]]
    const along = to[0] * d[0] + to[1] * d[1] + to[2] * d[2]
    if (along <= 0) continue
    const miss = Math.hypot(to[0] - d[0] * along, to[1] - d[1] * along, to[2] - d[2] * along)
    // Forgiving, and more so from afar: a hand is not a tripod.
    if (miss > tall + along * 0.02 || miss >= near) continue
    near = miss
    best = { x: f.x, z: f.z, id: f.id, ok: inRange(f.x), power: open(f.x) }
  }
  if (best) return best
  if (d[1] > -0.02) return null
  const t = -p[1] / d[1]
  const x = p[0] + d[0] * t
  const z = p[2] + d[2] * t
  if (t <= 0 || Math.abs(x) > WALL + 1.5 || Math.abs(z) > WIDE + 1) return null
  return { x, z, ok: inRange(x), power: open(x) }
}
