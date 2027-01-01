// Đấu Trên Giấy — the machine as an opponent. It steers with the same stick and buttons as a person; what sets the levels
// apart is how quickly it reacts, how often it dodges, and how well it minds the edge.
import { BODY, KINDS, type Duel, type Fighter, type Input } from './duel'

export const LEVELS = ['de', 'vua', 'kho'] as const
export type Level = (typeof LEVELS)[number]
interface Skill { /** Seconds between thoughts. */ think: number; /** Chance to dodge a blow it sees coming. */ dodge: number; /** How close to the edge (cm) it gets worried. */ edge: number; /** How often it gathers strength when there is time. */ strong: number; /** How often it strikes when it could. */ eager: number; /** Radians beside the target. */ miss: number; /** How often it goes for things. */ greed: number }
export const SKILLS: Record<Level, Skill> = {
  de: { think: 0.42, dodge: 0.08, edge: 1.6, strong: 0.12, eager: 0.42, miss: 0.55, greed: 0.3 },
  vua: { think: 0.24, dodge: 0.3, edge: 2.6, strong: 0.3, eager: 0.7, miss: 0.28, greed: 0.5 },
  kho: { think: 0.13, dodge: 0.6, edge: 3.2, strong: 0.42, eager: 0.92, miss: 0.1, greed: 0.7 },
}

/** 0 is easy, 1 medium, 2 hard, and anything between; below 0 is for a very first fight. */
export function skillAt(at: number): Skill {
  const [a, b] = at < 1 ? [SKILLS.de, SKILLS.vua] : [SKILLS.vua, SKILLS.kho]
  const t = at < 1 ? at : at - 1
  return Object.fromEntries((Object.keys(a) as (keyof Skill)[]).map((k) => [k, Math.max(0, a[k] + (b[k] - a[k]) * t)])) as unknown as Skill
}

export class DuelBot {
  private wait: number
  private out: Input = { x: 0, z: 0, hit: false, dash: false }
  private hold = 0
  private foe = -1
  private wander = 0
  private skill: Skill

  constructor(private id: number, level: Level | number, private rnd: () => number = Math.random) {
    this.skill = typeof level === 'number' ? skillAt(level) : SKILLS[level]
    this.wait = 0.3 + rnd() * 0.5
  }

  /** Once per step. */
  steer(d: Duel, dt: number): Input {
    const me = d.fighters[this.id]
    if (this.hold > 0) this.hold -= dt
    this.wait -= dt
    if (this.wait > 0) return this.hold > 0 ? this.out : { ...this.out, hit: false, dash: false }
    this.wait = this.skill.think * (0.7 + this.rnd() * 0.6)
    if (me.doing === 'fall' || me.doing === 'gone') return (this.out = { x: 0, z: 0, hit: false, dash: false })
    return (this.out = this.think(d, me))
  }

  private think(d: Duel, me: Fighter): Input {
    const { skill, rnd } = this
    const near = (o: Fighter) => Math.hypot(o.x - me.x, o.z - me.z)
    const foes = d.fighters.filter((o) => o !== me && o.doing !== 'fall' && o.doing !== 'gone')
    const go = (x: number, z: number, hit = false, dash = false): Input => {
      const n = Math.hypot(x, z) || 1
      return { x: x / n, z: z / n, hit, dash }
    }
    const half = d.half(d.nextTear < 2.5 ? d.tears + 1 : d.tears)
    const [ex, ez] = [half.x - Math.abs(me.x), half.z - Math.abs(me.z)]
    const edge = Math.min(ex, ez)
    const home = Math.hypot(me.x, me.z) || 1

    // Being sent flying: steer back, whatever else.
    if (me.doing === 'stun') return go(-me.x, -me.z)
    if (edge < skill.edge * 0.55) return go(-me.x, -me.z, false, edge < 0.9 && me.dashRest <= 0)
    if (!foes.length) return go(-me.x, -me.z)

    // Mostly whoever is nearest, a little longer than makes sense.
    if (!foes.some((o) => o.id === this.foe) || rnd() < 0.2) this.foe = foes.reduce((a, o) => (near(o) < near(a) ? o : a)).id
    const foe = d.fighters[this.foe]
    const far = near(foe)

    // Somebody close is about to strike: out of the way, but not over the edge.
    const danger = foes.find((o) => near(o) < 4.6 && (o.charge > 0.25 || o.doing === 'blow') && Math.abs(Math.atan2(Math.sin(Math.atan2(me.z - o.z, me.x - o.x) - o.face), Math.cos(Math.atan2(me.z - o.z, me.x - o.x) - o.face))) < 1.1)
    if (danger && me.dashRest <= 0 && rnd() < skill.dodge) {
      const side = (me.x - danger.x) * me.z - (me.z - danger.z) * me.x > 0 ? 1 : -1
      const a = Math.atan2(me.z - danger.z, me.x - danger.x) + side * 1.5
      return go(Math.cos(a) - (me.x / home) * 0.5, Math.sin(a) - (me.z / home) * 0.5, false, true)
    }

    const thing = d.things.find((t) => Math.hypot(t.x - me.x, t.z - me.z) < far + 2 && d.time - t.at > 0.5)
    if (thing && far > 3.5 && rnd() < skill.greed) return go(thing.x - me.x, thing.z - me.z)

    const a = Math.atan2(foe.z - me.z, foe.x - me.x) + (rnd() * 2 - 1) * skill.miss
    const reach = 2.9 * KINDS[me.animal].reach * (me.has === 'but' ? 1.55 : 1) + BODY * 0.4
    if (foe.safe > 0.3) {
      // No use yet: keep a distance, towards the middle.
      return far < 5 ? go(me.x - foe.x - me.x * 0.3, me.z - foe.z - me.z * 0.3) : go(-me.x, -me.z)
    }
    if (me.charge > 0) {
      const ready = far < reach + 0.3
      if (!ready && this.hold > 0 && me.charge < 1) return go(Math.cos(a), Math.sin(a), true)
      this.hold = 0
      return go(Math.cos(a), Math.sin(a), !ready && me.charge < 1)
    }
    if (far < reach) {
      if (rnd() > skill.eager) return this.circle(me, foe, go)
      this.hold = 0.08
      return go(Math.cos(a), Math.sin(a), true)
    }
    if (far < 7 && me.rest <= 0 && rnd() < skill.strong) {
      this.hold = 0.6 + rnd() * 0.5
      return go(Math.cos(a), Math.sin(a), true)
    }
    // From the middle side, so that a blow sends the other one outwards.
    const [tx, tz] = [foe.x * 0.82 - me.x, foe.z * 0.82 - me.z]
    return go(tx + (rnd() - 0.5) * skill.miss * 3, tz + (rnd() - 0.5) * skill.miss * 3, false, far > 8 && me.dashRest <= 0 && rnd() < 0.25)
  }

  private circle(me: Fighter, foe: Fighter, go: (x: number, z: number) => Input): Input {
    if (this.rnd() < 0.3) this.wander = this.rnd() < 0.5 ? 1 : -1
    const a = Math.atan2(foe.z - me.z, foe.x - me.x) + (this.wander || 1) * 1.4
    return go(Math.cos(a) - me.x * 0.06, Math.sin(a) - me.z * 0.06)
  }
}
