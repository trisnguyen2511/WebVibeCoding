// Chiến Tranh Trên Bàn — the machine as an opponent. It gives the same commands a player has and sees the same field;
// what sets the levels apart is how fast it thinks, how well it picks, and (below "Khó") how much its mines give.
import { BOLT, FIGHTERS, homeOf, SPECS, STEP, WALL, type Battle, type Fighter, type Side } from './war'

export const LEVELS = ['de', 'vua', 'kho'] as const
export type Level = (typeof LEVELS)[number]

interface Skill { pay: number; /** Seconds between thoughts. */ think: number; miners: number; /** How often it buys what beats the other side, rather than anything. */ wise: number; /** Seconds between crossbow shots. */ shoot: number; /** Steps beside the target. */ miss: number; /** How much stronger it wants to be before it attacks. */ dare: number }
export const SKILLS: Record<Level, Skill> = {
  de: { pay: 0.7, think: 2.8, miners: 2, wise: 0.2, shoot: 8, miss: 1.4, dare: 1.1 },
  vua: { pay: 0.78, think: 2, miners: 3, wise: 0.55, shoot: 6, miss: 0.9, dare: 1.25 },
  kho: { pay: 0.86, think: 1.4, miners: 4, wise: 0.7, shoot: 4, miss: 0.6, dare: 1.3 },
}
/** What to send against whom. */
const BEATS: Record<Fighter, Fighter> = { kiem: 'lon', cung: 'kiem', lon: 'cung' }

export class Bot {
  private think = 1
  private shoot: number
  private steady = 0
  private wish: Fighter | null = null
  private skill: Skill

  constructor(level: Level, private side: Side, private rnd: () => number = Math.random) {
    this.skill = SKILLS[level]
    this.shoot = 6 + this.skill.shoot
  }

  /** Once per battle step. */
  step(b: Battle) {
    this.think -= STEP
    this.shoot -= STEP
    this.steady -= STEP
    if (this.shoot <= 0) this.fire(b)
    if (this.think > 0) return
    this.think = this.skill.think * (0.8 + this.rnd() * 0.4)
    this.command(b)
    this.buy(b)
  }

  private worth(b: Battle, side: Side) { return b.units.reduce((n, u) => n + (u.side === side ? (SPECS[u.kind].cost * u.hp) / SPECS[u.kind].hp : 0), 0) }

  private buy(b: Battle) {
    const { side, skill } = this
    const camp = b.camps[side]
    const other = (1 - side) as Side
    const pressed = this.worth(b, other) > this.worth(b, side) + 120
    if (camp.queue.length > 1) return
    const miners = camp.miners + camp.queue.filter((q) => q.what === 'mo').length
    if (!pressed && miners < skill.miners && miners < 1 + b.time / 14) {
      b.command(side, { c: 'buy', what: 'mo' })
      return
    }
    if (!this.wish) {
      // The enemy's most expensive crowd decides; before there is one, mostly swords.
      const count = FIGHTERS.map((k) => b.units.reduce((n, u) => n + (u.side === other && u.kind === k ? SPECS[k].cost : 0), 0))
      const most = Math.max(...count)
      this.wish = most > 0 && this.rnd() < skill.wise ? BEATS[FIGHTERS[count.indexOf(most)]] : FIGHTERS[this.rnd() < 0.5 ? 0 : this.rnd() < 0.6 ? 1 : 2]
    }
    // No saving up for a giant with the enemy at the gate.
    if (pressed && b.camps[side].gold < SPECS[this.wish].cost) this.wish = 'kiem'
    if (b.command(side, { c: 'buy', what: this.wish })) this.wish = null
  }

  private command(b: Battle) {
    if (this.steady > 0) return
    const { side, skill } = this
    const mine = this.worth(b, side)
    const theirs = this.worth(b, (1 - side) as Side)
    const camp = b.camps[side]
    const close = b.units.some((u) => u.side !== side && Math.abs(u.x - homeOf(side)) < 4)
    const to = mine > 180 && mine > theirs * skill.dare + 60 ? 'cong' : close || mine < theirs * 0.6 ? 'thu' : camp.order === 'cong' && mine > theirs * 0.8 ? 'cong' : 'giu'
    if (to === camp.order) return
    b.command(side, { c: 'order', to })
    this.steady = skill.think * 2.5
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
