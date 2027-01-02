// Chiến Tranh Trên Bàn — the machine as an opponent. It gives the same commands a player has and sees the same field;
// what sets the levels apart is how fast it thinks, how well it picks, and (below "Khó") how much its mines give.
import { AGE_COST, BEATS, BOLT, CLAIM, FIGHTERS, homeOf, MAX_ARMY, MEND, MINES, POWER_KEEP_OFF, POWERS, SPEC, STEP, UPGRADE_COST, UPGRADES, WALL, type Battle, type Fighter, type Side } from './war'

export const LEVELS = ['de', 'vua', 'kho'] as const
export type Level = (typeof LEVELS)[number]

export interface Skill {
  pay: number
  /** Seconds between thoughts. */
  think: number
  miners: number
  /** How often it buys what beats the other side, rather than anything. */
  wise: number
  /** The same, once nearly all it meets is of one kind: anybody would notice. */
  onto: number
  /** Seconds between crossbow shots. */
  shoot: number
  /** Steps beside the target. */
  miss: number
  /** How much stronger it wants to be before it attacks. */
  dare: number
  /** Seconds it takes to notice that it could evolve. */
  late: number
  /** Soldiers in one place that are worth a great blow. */
  crowd: number
  /** Chance per thought to put spare gold into upgrades. */
  invest: number
  /** Chance per thought to send somebody to a mine out in the field. */
  greed: number
}
export const SKILLS: Record<Level, Skill> = {
  de: { pay: 0.54, think: 2.8, miners: 2, wise: 0.2, onto: 0.35, shoot: 8, miss: 1.4, dare: 1.6, late: 30, crowd: 4, invest: 0.02, greed: 0.15 },
  vua: { pay: 0.74, think: 2, miners: 3, wise: 0.65, onto: 0.97, shoot: 6, miss: 0.9, dare: 1.25, late: 12, crowd: 3, invest: 0.06, greed: 0.35 },
  kho: { pay: 0.82, think: 1.4, miners: 4, wise: 0.82, onto: 0.97, shoot: 4, miss: 0.6, dare: 1.3, late: 2, crowd: 3, invest: 0.1, greed: 0.6 },
}
/** What it buys when it has no better idea, out of 1. */
const TASTE: readonly [Fighter, number][] = [['kiem', 0.28], ['cung', 0.2], ['giao', 0.16], ['lon', 0.12], ['ngua', 0.12], ['xe', 0.07], ['y', 0.05]]
/** This much of an army is "nothing but" that kind. */
const ONE_KIND = 0.75
const QUICK: readonly Fighter[] = ['kiem', 'cung', 'giao']

export class Bot {
  private think = 1
  private shoot: number
  private steady = 0
  private wish: Fighter | null = null
  private ripe = 0
  /** Attacks no matter what until then. */
  private rush = 0
  private skill: Skill

  constructor(level: Level, private side: Side, private rnd: () => number = Math.random, habits: Partial<Skill> = {}) {
    this.skill = { ...SKILLS[level], ...habits }
    this.shoot = 6 + this.skill.shoot
  }

  /** Once per battle step. */
  step(b: Battle) {
    this.think -= STEP
    this.shoot -= STEP
    this.steady -= STEP
    if (this.shoot <= 0) this.fire(b)
    if (b.camps[this.side].merit >= (AGE_COST[b.camps[this.side].age] ?? Infinity)) this.ripe += STEP
    if (this.think > 0) return
    this.think = this.skill.think * (0.8 + this.rnd() * 0.4)
    this.command(b)
    this.claim(b)
    this.merit(b)
    this.buy(b)
  }

  private worth(b: Battle, side: Side) { return b.units.reduce((n, u) => n + (u.side === side ? (SPEC[u.age][u.kind].cost * (u.boss ? 2 : 1) * u.hp) / u.full : 0), 0) }

  private pressed(b: Battle) { return this.worth(b, (1 - this.side) as Side) > this.worth(b, this.side) + 120 }

  /** Evolve, or strike? Evolving comes first unless things look bad. */
  private merit(b: Battle) {
    const { side, skill } = this
    const camp = b.camps[side]
    if (this.ripe >= skill.late && b.command(side, { c: 'age' })) {
      this.ripe = 0
      this.wish = null
      return
    }
    const last = camp.age >= b.setup.top[side]
    if (camp.merit < POWERS[camp.age].cost || camp.rest > 0 || !(last || this.pressed(b))) return
    const foes = b.units.filter((u) => u.side !== side && Math.abs(u.x - homeOf((1 - side) as Side)) > POWER_KEEP_OFF)
    const near = (u: { x: number; z: number }) => foes.filter((o) => Math.hypot(o.x - u.x, o.z - u.z) < 2).length
    const at = foes.reduce<(typeof foes)[0] | null>((a, c) => (!a || near(c) > near(a) ? c : a), null)
    if (at && near(at) >= skill.crowd) b.command(side, { c: 'power', x: at.x, z: at.z })
  }

  private buy(b: Battle) {
    const { side, skill } = this
    const camp = b.camps[side]
    const other = (1 - side) as Side
    const pressed = this.pressed(b)
    const miners = camp.miners + camp.queue.filter((q) => q.what === 'mo').length
    if (camp.hp < b.whole[side] * 0.5 && camp.gold >= MEND.cost + 60 && skill.wise > 0.5) b.command(side, { c: 'mend' })
    if (camp.queue.length > 1) return
    if (!pressed && miners < skill.miners && miners < 1 + b.time / 14) {
      b.command(side, { c: 'buy', what: 'mo' })
      return
    }
    if (!pressed && b.time > 50 && (this.rnd() < skill.invest || camp.gold > 350)) {
      const what = UPGRADES[Math.floor(this.rnd() * UPGRADES.length)]
      if (camp.gold >= (UPGRADE_COST[camp.up[what]] ?? Infinity) && b.command(side, { c: 'up', what })) return
    }
    if (!this.wish) {
      // The enemy's most expensive crowd decides; before there is one, mostly the cheap ones.
      const count = FIGHTERS.map((k) => b.units.reduce((n, u) => n + (u.side === other && u.kind === k ? SPEC[u.age][k].cost : 0), 0))
      const most = Math.max(...count)
      // Nothing but the same: that is easy to read.
      const wise = most > ONE_KIND * count.reduce((n, c) => n + c, 0) ? skill.onto : skill.wise
      const answers = FIGHTERS.filter((k) => b.allowed(side, k) && BEATS[k].includes(FIGHTERS[count.indexOf(most)]))
      this.wish = most > 0 && answers.length && this.rnd() < wise ? answers[Math.floor(this.rnd() * answers.length)] : this.fancy(b)
    }
    // No saving up for a giant with the enemy at the gate.
    if (pressed && camp.gold < SPEC[camp.age][this.wish].cost * (skill.wise > 0.5 ? 0.5 : 1)) this.wish = this.quick(b)
    // Rich enough and still no: there are enough of those.
    if (b.command(side, { c: 'buy', what: this.wish }) || camp.gold > SPEC[camp.age][this.wish].cost) this.wish = null
  }

  /** Somebody cheap who at least does not lose against most of them. */
  private quick(b: Battle): Fighter {
    const foes = b.units.filter((u) => u.side !== this.side)
    const lost = (k: Fighter) => foes.reduce((n, u) => n + (BEATS[u.kind].includes(k) ? 1 : BEATS[k].includes(u.kind) ? -1 : 0), 0)
    const can = QUICK.filter((k) => b.allowed(this.side, k))
    if (!can.length) return this.plain(b)
    if (this.rnd() < this.skill.wise) return can.reduce((a, k) => (lost(k) < lost(a) ? k : a))
    return can[Math.floor(this.rnd() * can.length)]
  }

  private fancy(b: Battle): Fighter {
    const can = TASTE.filter(([k]) => b.allowed(this.side, k))
    let r = this.rnd() * (b.setup.only[this.side] ? can.reduce((n, [, share]) => n + share, 0) : 1)
    for (const [k, share] of TASTE) if ((r -= b.setup.only[this.side] && !b.allowed(this.side, k) ? 0 : share) < 0) return b.allowed(this.side, k) ? k : this.plain(b)
    return this.plain(b)
  }
  private plain(b: Battle): Fighter { return b.allowed(this.side, 'kiem') ? 'kiem' : FIGHTERS.find((k) => b.allowed(this.side, k)) ?? 'kiem' }

  private command(b: Battle) {
    if (this.steady > 0) return
    const { side, skill } = this
    const mine = this.worth(b, side)
    const theirs = this.worth(b, (1 - side) as Side)
    const camp = b.camps[side]
    const close = b.units.some((u) => u.side !== side && Math.abs(u.x - homeOf(side)) < 4)
    // Nothing gets better by waiting once there is no room for more.
    const full = b.army(side) >= MAX_ARMY - 2
    if (full) this.rush = b.time + 25
    const to = b.time < this.rush ? 'cong' : mine > 180 && mine > theirs * skill.dare + 60 ? 'cong' : close || mine < theirs * 0.6 ? 'thu' : camp.order === 'cong' && mine > theirs * 0.8 ? 'cong' : 'giu'
    if (to === camp.order) return
    b.command(side, { c: 'order', to })
    this.steady = skill.think * 2.5
  }

  /** A few quick ones go to the nearest mine that is not its own, if there are not too many of the others about. */
  private claim(b: Battle) {
    const { side } = this
    if (this.rnd() >= this.skill.greed * (b.setup.mode === 'mo' ? 2 : 1) || (this.pressed(b) && b.setup.mode !== 'mo')) return
    const free = b.units.filter((u) => u.side === side && !u.post && !['lon', 'xe', 'y'].includes(u.kind))
    if (free.length < 2) return
    const near = (at: { x: number; z: number }, who: Side, far: number) => b.units.filter((u) => u.side === who && Math.hypot(u.x - at.x, u.z - at.z) < far).length
    const at = MINES.filter((m, i) => b.mines[i].owner !== side && near(m, (1 - side) as Side, 2.5) < 3 && !b.units.some((u) => u.side === side && u.post && Math.hypot(u.post.x - m.x, u.post.z - m.z) < CLAIM.near))
      .sort((p, q) => Math.abs(p.x - homeOf(side)) - Math.abs(q.x - homeOf(side)))[0]
    if (!at) return
    const party = free.sort((p, q) => Math.hypot(p.x - at.x, p.z - at.z) - Math.hypot(q.x - at.x, q.z - at.z)).slice(0, 2 + near(at, (1 - side) as Side, 2.5))
    b.command(side, { c: 'move', ids: party.map((u) => u.id), ...at })
  }

  private fire(b: Battle) {
    const { side, skill } = this
    const foes = b.units.filter((u) => u.side !== side && Math.abs(u.x - homeOf(side)) < BOLT.range - 0.5)
    if (!foes.length) return
    const near = (u: { x: number; z: number }) => foes.filter((o) => Math.hypot(o.x - u.x, o.z - u.z) < 1).length
    const at = this.rnd() < skill.wise ? foes.reduce((a, c) => (near(c) > near(a) ? c : a)) : foes[Math.floor(this.rnd() * foes.length)]
    const off = () => (this.rnd() * 2 - 1) * skill.miss
    b.command(side, { c: 'fire', x: Math.max(-WALL, Math.min(WALL, at.x + off())), z: at.z + off() })
    this.shoot = skill.shoot * (0.8 + this.rnd() * 0.4)
  }
}
