// Đấu Trên Giấy — the machine as an opponent. It steers with the same stick and buttons as a person; what sets the levels
// apart is how quickly it reacts, how often it dodges, and how well it minds the edge.
import { aimOf, BALL, BODY, KINDS, SHEET, teamOf, type Ball, type Duel, type Fighter, type Input } from './duel'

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
    if (d.ball) return this.football(d, me, d.ball)
    const { skill, rnd } = this
    const near = (o: Fighter) => Math.hypot(o.x - me.x, o.z - me.z)
    const foes = d.fighters.filter((o) => o !== me && o.doing !== 'fall' && o.doing !== 'gone')
    const go = (x: number, z: number, hit = false, dash = false): Input => {
      const n = Math.hypot(x, z) || 1
      return { x: x / n, z: z / n, hit, dash }
    }
    const half = d.half(d.nextTear < 2.5 ? d.tears + 1 : d.tears)
    // On oil one has to think further ahead, in the wind as well.
    const ahead = d.ground === 'dau' ? 0.28 : 0
    const { wind } = d
    const [ex, ez] = [half.x - Math.abs(me.x + me.vx * ahead + wind.x), half.z - Math.abs(me.z + me.vz * ahead + wind.z)]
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

  /** Gets behind the ball and sends it up the sheet; with two in a team, the one further away guards the goal. */
  private football(d: Duel, me: Fighter, ball: Ball): Input {
    const { skill, rnd } = this
    const way = aimOf(me.id)
    const go = (x: number, z: number, hit = false, dash = false): Input => {
      const n = Math.max(1, Math.hypot(x, z))
      return { x: x / n, z: z / n, hit, dash }
    }
    if (d.pause > 0) return go(0, 0)
    // Where it will be by the time one gets there.
    const ahead = Math.min(0.5, Math.hypot(ball.x - me.x, ball.z - me.z) / 20)
    const [bx, bz] = [ball.x + ball.vx * ahead, ball.z + ball.vz * ahead]
    const far = Math.hypot(bx - me.x, bz - me.z)
    const mate = d.fighters.find((o) => o !== me && teamOf(o.id) === teamOf(me.id))
    const guard = mate && Math.hypot(ball.x - mate.x, ball.z - mate.z) < far - 1 && !(way * (ball.z - me.z) < 5 && far < 5)
    if (guard) {
      const home = -way * (SHEET.z - 3.5)
      return go(bx * 0.35 - me.x, home + (bz - home) * 0.25 - me.z)
    }
    // To one side of the goal now and then, away from whoever stands in it.
    const keeper = d.fighters.find((o) => teamOf(o.id) !== teamOf(me.id) && way * o.z > SHEET.z - 6)
    const goal = { x: keeper ? -Math.sign(keeper.x || 1) * (BALL.goal - 1.6) : 0, z: way * SHEET.z }
    const shot = Math.atan2(goal.z - bz, goal.x - bx) + (rnd() * 2 - 1) * skill.miss * 0.5
    const reach = 2.9 * KINDS[me.animal].reach * (me.has === 'but' ? 1.55 : 1) + BALL.size * 0.7
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(bz - me.z, bx - me.x) - shot), Math.cos(Math.atan2(bz - me.z, bx - me.x) - shot)))
    if (me.charge > 0 || (far < reach && off < 0.75)) {
      if (me.charge > 0 && far > reach + 2) this.hold = 0
      else if (me.charge <= 0) {
        if (rnd() > skill.eager) return go(Math.cos(shot), Math.sin(shot))
        // Time for a real shot, or just away with it.
        const free = d.fighters.every((o) => teamOf(o.id) === teamOf(me.id) || Math.hypot(o.x - ball.x, o.z - ball.z) > 5)
        this.hold = free && rnd() < skill.strong * 1.4 ? 0.7 : 0.08
      }
      return go(Math.cos(shot), Math.sin(shot), this.hold > 0)
    }
    // The ball is out of reach, but somebody in the way is not.
    const foe = d.fighters.find((o) => teamOf(o.id) !== teamOf(me.id) && o.safe <= 0 && Math.hypot(o.x - me.x, o.z - me.z) < reach - 0.6)
    if (foe && rnd() < skill.eager * 0.35) {
      this.hold = 0.08
      return go(foe.x - me.x, foe.z - me.z, true)
    }
    const thing = d.things.find((t) => Math.hypot(t.x - me.x, t.z - me.z) < Math.min(5, far) && d.time - t.at > 0.5)
    if (thing && rnd() < skill.greed * 0.6) return go(thing.x - me.x, thing.z - me.z)
    // Around the ball to its own side of it, not through it.
    const [tx, tz] = [bx - Math.cos(shot) * 2.5, bz - Math.sin(shot) * 2.5]
    const wrong = way * (me.z - bz) > -0.8 && far < 5
    const side = Math.sign(me.x - bx || rnd() - 0.5) * (Math.abs(bx) > SHEET.x - 3.5 ? Math.sign(-bx * (me.x - bx)) || 1 : 1)
    const aim = wrong ? [bx + side * 3.4 - me.x, tz - me.z - way * 1.5] : [tx - me.x, tz - me.z]
    return go(aim[0] + (rnd() - 0.5) * skill.miss * 2, aim[1] + (rnd() - 0.5) * skill.miss * 2, false, far > 7 && me.dashRest <= 0 && rnd() < skill.eager * 0.35)
  }

  private circle(me: Fighter, foe: Fighter, go: (x: number, z: number) => Input): Input {
    if (this.rnd() < 0.3) this.wander = this.rnd() < 0.5 ? 1 : -1
    const a = Math.atan2(foe.z - me.z, foe.x - me.x) + (this.wander || 1) * 1.4
    return go(Math.cos(a) - me.x * 0.06, Math.sin(a) - me.z * 0.06)
  }
}
