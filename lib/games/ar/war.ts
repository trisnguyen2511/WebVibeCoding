// Chiến Tranh Trên Bàn — the battle itself, without screen, network or clock of its own.
//
// The field is 20 steps long (x from -10 to 10) and a soldier about one step tall; how big that is on the table is
// somebody else's business. Side 0 lives on the left (-x), side 1 on the right. One phone runs this, 20 times a second.

export type Side = 0 | 1
export const FIGHTERS = ['kiem', 'cung', 'lon'] as const
export type Fighter = (typeof FIGHTERS)[number]
export type Buy = Fighter | 'mo'
export const ORDERS = ['thu', 'giu', 'cong'] as const
export type Order = (typeof ORDERS)[number]

export type Command =
  | { c: 'buy'; what: Buy }
  | { c: 'order'; to: Order }
  /** At a spot on the ground, or at a soldier, who is then hit wherever he has got to. */
  | { c: 'fire'; x: number; z: number; id?: number }

export const STEP = 0.05
/** Where the castle walls stand, and how far soldiers spread sideways. */
export const WALL = 9
export const WIDE = 1.9
export const CASTLE_HP = 2600
export const MAX_ARMY = 18
export const MAX_MINERS = 6
export const MAX_QUEUE = 4
export const START_GOLD = 150
export const INCOME = 6
export const PER_MINER = 2
/** Seconds; from then on both castles crumble by themselves, so that every battle ends. */
export const CRUMBLE_AT = 360
const CRUMBLE = CASTLE_HP / 90

export interface Spec { name: string; hp: number; hit: number; reach: number; every: number; speed: number; cost: number; train: number; splash: number; body: number; /** Against castle walls. */ siege: number }
export const SPECS: Record<Fighter, Spec> = {
  kiem: { name: 'Lính kiếm', hp: 105, hit: 14, reach: 0.75, every: 0.8, speed: 1.7, cost: 50, train: 2.2, splash: 0, body: 0.28, siege: 1 },
  cung: { name: 'Lính cung', hp: 55, hit: 13, reach: 4.6, every: 1.2, speed: 1.4, cost: 65, train: 2.6, splash: 0, body: 0.28, siege: 0.5 },
  lon: { name: 'Khổng lồ', hp: 540, hit: 44, reach: 1.15, every: 1.7, speed: 0.95, cost: 220, train: 6.5, splash: 1, body: 0.55, siege: 1.6 },
}
/** Sword beats bow (the shield), bow beats giant (a big target), giant beats sword (several at a blow). */
const EDGE: Partial<Record<`${Fighter}>${Fighter}`, number>> = { 'cung>kiem': 0.6, 'cung>lon': 3 }
export const edge = (by: Fighter, on: Fighter) => EDGE[`${by}>${on}`] ?? 1

export const BOLT = { hit: 42, splash: 0.75, every: 1.8, range: 13, speed: 20 }

export const minerCost = (have: number) => 50 + 20 * have

export interface Unit {
  id: number
  side: Side
  kind: Fighter
  x: number
  z: number
  hp: number
  /** The line he keeps to when nobody is near. */
  lane: number
  wait: number
  doing: 'walk' | 'stand' | 'hit'
}
export interface Shot { id: number; side: Side; bolt: boolean; x0: number; z0: number; x1: number; z1: number; /** Battle time. */ from: number; to: number; target: number; hit: number }
export interface Camp { gold: number; miners: number; hp: number; order: Order; queue: { what: Buy; left: number }[]; reload: number }

const SIGHT = 4.5
/** How far from his post a soldier goes after somebody while holding a line. */
const LEASH = 3.5
export const homeOf = (side: Side) => (side === 0 ? -WALL : WALL)
/** +1 towards the enemy. */
export const ahead = (side: Side) => (side === 0 ? 1 : -1)
const post = (order: Order, side: Side) => (order === 'thu' ? homeOf(side) + ahead(side) * 2.4 : -ahead(side) * 1.6)
/** Bows stay behind the swords. */
const BEHIND: Record<Fighter, number> = { kiem: 0, cung: 1.5, lon: -0.4 }

export class Battle {
  time = 0
  camps: [Camp, Camp]
  units: Unit[] = []
  shots: Shot[] = []
  winner: Side | 'draw' | null = null
  private next = 1

  /** `pay`: how quickly each side's gold comes in (an easy machine earns less). */
  constructor(private rnd: () => number = Math.random, private pay: [number, number] = [1, 1]) {
    const camp = (): Camp => ({ gold: START_GOLD, miners: 0, hp: CASTLE_HP, order: 'giu', queue: [], reload: 0 })
    this.camps = [camp(), camp()]
  }

  army(side: Side) { return this.units.reduce((n, u) => n + (u.side === side ? 1 : 0), 0) }
  private coming(side: Side, what: 'mo' | 'army') { return this.camps[side].queue.reduce((n, q) => n + ((q.what === 'mo') === (what === 'mo') ? 1 : 0), 0) }
  price(side: Side, what: Buy) { return what === 'mo' ? minerCost(this.camps[side].miners + this.coming(side, 'mo')) : SPECS[what].cost }

  canBuy(side: Side, what: Buy): boolean {
    const camp = this.camps[side]
    const room = what === 'mo' ? camp.miners + this.coming(side, 'mo') < MAX_MINERS : this.army(side) + this.coming(side, 'army') < MAX_ARMY
    return room && camp.queue.length < MAX_QUEUE && camp.gold >= this.price(side, what)
  }

  /** False when it cannot be done (any more). */
  command(side: Side, cmd: Command): boolean {
    if (this.winner !== null) return false
    const camp = this.camps[side]
    if (cmd.c === 'order') camp.order = cmd.to
    else if (cmd.c === 'buy') {
      if (!this.canBuy(side, cmd.what)) return false
      camp.gold -= this.price(side, cmd.what)
      camp.queue.push({ what: cmd.what, left: cmd.what === 'mo' ? 3 : SPECS[cmd.what].train })
    } else {
      const foe = cmd.id === undefined ? undefined : this.units.find((u) => u.id === cmd.id && u.side !== side)
      const [x, z] = foe ? [foe.x, foe.z] : [cmd.x, cmd.z]
      const far = Math.abs(x - homeOf(side))
      if (camp.reload > 0 || far > BOLT.range || Math.abs(z) > WIDE + 1) return false
      camp.reload = BOLT.every
      this.shots.push({ id: this.next++, side, bolt: true, x0: homeOf(side) - ahead(side), z0: 0, x1: x, z1: z, from: this.time, to: this.time + 0.25 + far / BOLT.speed, target: foe?.id ?? 0, hit: BOLT.hit })
    }
    return true
  }

  step() {
    if (this.winner !== null) return
    this.time += STEP
    for (const side of [0, 1] as const) this.work(side)
    for (const u of this.units) this.act(u)
    this.spread()
    this.land()
    this.units = this.units.filter((u) => u.hp > 0)
    if (this.time > CRUMBLE_AT) for (const c of this.camps) c.hp -= CRUMBLE * STEP
    const [a, b] = this.camps
    if (a.hp <= 0 || b.hp <= 0) {
      this.winner = Math.abs(a.hp - b.hp) < 1e-6 ? 'draw' : a.hp > b.hp ? 0 : 1
      for (const c of this.camps) c.hp = Math.max(0, c.hp)
    }
  }

  private work(side: Side) {
    const camp = this.camps[side]
    camp.gold += (INCOME + PER_MINER * camp.miners) * this.pay[side] * STEP
    camp.reload = Math.max(0, camp.reload - STEP)
    const first = camp.queue[0]
    if (!first) return
    first.left -= STEP
    if (first.left > 0) return
    camp.queue.shift()
    if (first.what === 'mo') camp.miners++
    else {
      const lane = (this.rnd() * 2 - 1) * (WIDE - 0.3)
      this.units.push({ id: this.next++, side, kind: first.what, x: homeOf(side), z: lane * 0.3, hp: SPECS[first.what].hp, lane, wait: 0.3, doing: 'walk' })
    }
  }

  private act(u: Unit) {
    const spec = SPECS[u.kind]
    const camp = this.camps[u.side]
    u.wait -= STEP
    const goal = camp.order === 'cong' ? null : post(camp.order, u.side) - ahead(u.side) * BEHIND[u.kind]
    let foe: Unit | null = null
    let near = Infinity
    for (const o of this.units) {
      if (o.side === u.side || o.hp <= 0) continue
      const d = Math.hypot(o.x - u.x, o.z - u.z) - SPECS[o.kind].body
      if (d > Math.max(SIGHT, spec.reach) || d >= near) continue
      // Whoever holds a line lets the enemy come, unless he can be reached from where he stands.
      if (goal !== null && d > spec.reach && Math.abs(o.x - goal) > LEASH) continue
      near = d
      foe = o
    }
    if (foe) {
      if (near <= spec.reach) {
        u.doing = 'hit'
        if (u.wait <= 0) this.strike(u, foe)
      } else this.walk(u, foe.x, foe.z)
      return
    }
    const wall = homeOf(u.side === 0 ? 1 : 0)
    if (goal === null) {
      if (Math.abs(wall - u.x) <= spec.reach + 0.1) {
        u.doing = 'hit'
        if (u.wait <= 0) this.strike(u, null)
      } else this.walk(u, wall, u.lane)
    } else if (Math.hypot(goal - u.x, u.lane - u.z) > 0.25) this.walk(u, goal, u.lane)
    else u.doing = 'stand'
  }

  private walk(u: Unit, x: number, z: number) {
    const d = Math.hypot(x - u.x, z - u.z)
    const go = Math.min(d, SPECS[u.kind].speed * STEP)
    u.doing = 'walk'
    if (d < 1e-6) return
    u.x += ((x - u.x) / d) * go
    u.z += ((z - u.z) / d) * go
  }

  /** `foe` null: the castle. */
  private strike(u: Unit, foe: Unit | null) {
    const spec = SPECS[u.kind]
    u.wait = spec.every * (0.92 + this.rnd() * 0.16)
    const other = (u.side === 0 ? 1 : 0) as Side
    if (u.kind === 'cung') {
      const [x1, z1] = foe ? [foe.x, foe.z] : [homeOf(other), u.z]
      this.shots.push({ id: this.next++, side: u.side, bolt: false, x0: u.x, z0: u.z, x1, z1, from: this.time, to: this.time + 0.2 + Math.hypot(x1 - u.x, z1 - u.z) * 0.07, target: foe?.id ?? -1, hit: spec.hit })
      return
    }
    if (!foe) {
      this.camps[other].hp -= spec.hit * spec.siege
      return
    }
    for (const o of this.units) {
      if (o === foe || (spec.splash && o.side === other && Math.hypot(o.x - foe.x, o.z - foe.z) < spec.splash)) o.hp -= spec.hit * edge(u.kind, o.kind)
    }
  }

  private land() {
    this.shots = this.shots.filter((s) => {
      const foe = s.target > 0 ? this.units.find((u) => u.id === s.target) : undefined
      if (foe) { s.x1 = foe.x; s.z1 = foe.z }
      if (this.time < s.to) return true
      if (s.bolt) {
        for (const o of this.units) if (o.side !== s.side && Math.hypot(o.x - s.x1, o.z - s.z1) < BOLT.splash + SPECS[o.kind].body) o.hp -= s.hit
      } else if (s.target < 0) this.camps[s.side === 0 ? 1 : 0].hp -= s.hit * SPECS.cung.siege
      else if (foe) foe.hp -= s.hit * edge('cung', foe.kind)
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
        const need = SPECS[a.kind].body + SPECS[b.kind].body
        const dx = b.x - a.x
        const dz = b.z - a.z
        const d = Math.hypot(dx, dz)
        if (d >= need) continue
        // Exactly on top of each other: any direction will do, as long as it is always the same one.
        const [nx, nz] = d > 1e-4 ? [dx / d, dz / d] : [0, a.id < b.id ? 1 : -1]
        // The heavier one gives way less.
        const share = SPECS[b.kind].body / need
        const push = (need - d) * 0.35
        a.x -= nx * push * share
        a.z -= nz * push * share
        b.x += nx * push * (1 - share)
        b.z += nz * push * (1 - share)
      }
    }
    for (const u of all) {
      u.x = Math.max(-WALL, Math.min(WALL, u.x))
      u.z = Math.max(-WIDE, Math.min(WIDE, u.z))
    }
  }
}

// ── Aiming the crossbow ───────────────────────────────────────

export interface Mark { x: number; z: number; id?: number; ok: boolean }

/**
 * Where a look from `p` along `d` (in steps) meets the field: an enemy soldier if it passes close to one, else the
 * ground. `ok` is false out of range; null when looking past the field altogether.
 */
export function aimAt(p: readonly number[], d: readonly number[], foes: readonly { id: number; x: number; z: number; kind: Fighter }[], side: Side): Mark | null {
  const inRange = (x: number) => Math.abs(x - homeOf(side)) <= BOLT.range
  let best: Mark | null = null
  let near = Infinity
  for (const f of foes) {
    const tall = f.kind === 'lon' ? 0.9 : 0.5
    const to = [f.x - p[0], tall - p[1], f.z - p[2]]
    const along = to[0] * d[0] + to[1] * d[1] + to[2] * d[2]
    if (along <= 0) continue
    const miss = Math.hypot(to[0] - d[0] * along, to[1] - d[1] * along, to[2] - d[2] * along)
    // Forgiving, and more so from afar: a hand is not a tripod.
    if (miss > tall + along * 0.02 || miss >= near) continue
    near = miss
    best = { x: f.x, z: f.z, id: f.id, ok: inRange(f.x) }
  }
  if (best) return best
  if (d[1] > -0.02) return null
  const t = -p[1] / d[1]
  const x = p[0] + d[0] * t
  const z = p[2] + d[2] * t
  if (t <= 0 || Math.abs(x) > WALL + 1.5 || Math.abs(z) > WIDE + 1) return null
  return { x, z, ok: inRange(x) }
}
