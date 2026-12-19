// Computer opponent. It plays by the same rules as the human: it has a hand
// of 4 random cards, has to "draw" a glyph (takes think time, can botch it),
// and its intent is telegraphed so a quick player can react with a shield.

import {
  Fighter,
  GameEvent,
  GameState,
  activeShields,
  castCard,
  getFighter,
  hasStatus,
  isAlive,
  isSlotReady,
  random,
  randomRange,
  setIntent,
} from './engine'
import { HAZARDS } from './hazards'
import { Weapon, getWeapon } from './weapons'

export type Difficulty = 'easy' | 'normal' | 'hard' | 'nightmare'

export interface DifficultySpec {
  label: string
  botName: string
  avatar: string
  /** Time to "draw" one glyph. */
  thinkMs: [number, number]
  /** Chance the drawing fails. */
  misdraw: number
  /** Chance to notice an incoming attack and try to defend it. */
  react: number
  /** Drawing quality range when it succeeds. */
  quality: [number, number]
  maxHp: number
}

export const DIFFICULTIES: Record<Difficulty, DifficultySpec> = {
  easy: {
    label: 'Dễ', botName: 'Bot Lười Biếng', avatar: '🦥',
    thinkMs: [2600, 4000], misdraw: 0.25, react: 0.2, quality: [0.3, 0.7], maxHp: 90,
  },
  normal: {
    label: 'Thường', botName: 'Bot Cục Súc', avatar: '🤖',
    thinkMs: [1900, 3000], misdraw: 0.14, react: 0.45, quality: [0.45, 0.85], maxHp: 100,
  },
  hard: {
    label: 'Khó', botName: 'Trùm Khu Phố', avatar: '👹',
    thinkMs: [1300, 2200], misdraw: 0.07, react: 0.7, quality: [0.6, 0.95], maxHp: 110,
  },
  nightmare: {
    label: 'Ác Mộng', botName: 'Ác Mộng Mùa Thi', avatar: '💀',
    thinkMs: [900, 1500], misdraw: 0.03, react: 0.9, quality: [0.75, 1], maxHp: 130,
  },
}

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard', 'nightmare']

interface Plan {
  weaponId: string
  castAt: number
  misdraw: boolean
  quality: number
  defensive: boolean
}

const isOffense = (w: Weapon) => w.category === 'attack' || w.category === 'chaos'

export class BotBrain {
  private plan: Plan | null = null
  private idleUntil = 0
  private seen = new Set<number>()

  constructor(private readonly botId: string, private readonly difficulty: Difficulty) {}

  private get spec(): DifficultySpec {
    return DIFFICULTIES[this.difficulty]
  }

  private thinkTime(state: GameState, bot: Fighter): number {
    let ms = randomRange(state, this.spec.thinkMs[0], this.spec.thinkMs[1])
    if (state.hazard) ms *= HAZARDS[state.hazard.id].botSlowdown
    if (hasStatus(state, bot, 'stink')) ms *= 1.2
    return ms
  }

  private misdrawChance(state: GameState, bot: Fighter): number {
    let p = this.spec.misdraw
    if (state.hazard) p += HAZARDS[state.hazard.id].botMisdraw
    if (hasStatus(state, bot, 'stink')) p += 0.05
    return p
  }

  private startPlan(state: GameState, bot: Fighter, weaponId: string, thinkMs: number, defensive: boolean) {
    const castAt = state.time + thinkMs
    this.plan = {
      weaponId,
      castAt,
      misdraw: random(state) < this.misdrawChance(state, bot),
      quality: randomRange(state, this.spec.quality[0], this.spec.quality[1]),
      defensive,
    }
    setIntent(state, bot.id, { weaponId, startedAt: state.time, castAt })
  }

  /** Readied cards in the bot's hand, as weapons. */
  private readyWeapons(state: GameState, bot: Fighter): Weapon[] {
    return bot.hand.filter((s) => isSlotReady(state, s)).map((s) => getWeapon(s.weaponId))
  }

  /** Look for a fresh incoming attack worth defending against. Returns a defensive plan if it takes one. */
  private considerDefense(state: GameState, bot: Fighter): boolean {
    const incoming = state.projectiles
      .filter((p) => p.targetId === bot.id && !p.missed && !this.seen.has(p.id))
      .sort((a, b) => a.arriveAt - b.arriveAt)
    if (incoming.length === 0) return false
    for (const p of incoming) this.seen.add(p.id)
    const threat = incoming[0]
    if (this.plan?.defensive) return false
    // Already protected against it? Then don't bother.
    const covered = activeShields(state, bot).some((s) => {
      const d = getWeapon(s.weaponId).defense
      return !!d && (d.blocks.includes(threat.kind) || (!!d.dodgeChance && !threat.homing))
    })
    if (covered || random(state) >= this.spec.react) return false
    const answer = this.readyWeapons(state, bot).find((w) => {
      const d = w.defense
      return !!d && (d.blocks.includes(threat.kind) || (!!d.dodgeChance && !threat.homing))
    })
    if (!answer) return false
    const timeLeft = threat.arriveAt - state.time - 120
    const think = Math.min(this.thinkTime(state, bot) * 0.75, timeLeft)
    if (think < 200) return false
    this.startPlan(state, bot, answer.id, think, true)
    return true
  }

  private chooseAction(state: GameState, bot: Fighter) {
    const ready = this.readyWeapons(state, bot)
    if (ready.length === 0) return
    const lowHp = bot.hp < bot.maxHp * 0.45
    const support = ready.find((w) => w.category === 'support')
    if (support && lowHp && random(state) < 0.7) {
      this.startPlan(state, bot, support.id, this.thinkTime(state, bot), false)
      return
    }
    const offense = ready.filter(isOffense)
    if (offense.length) {
      // Harder bots favour the heavy hitters.
      const sorted = offense.slice().sort((a, b) => (b.attack?.damage ?? 15) - (a.attack?.damage ?? 15))
      const greedy = this.difficulty === 'hard' || this.difficulty === 'nightmare' ? 0.6 : 0.2
      const pick = random(state) < greedy ? sorted[0] : offense[Math.floor(random(state) * offense.length)]
      this.startPlan(state, bot, pick.id, this.thinkTime(state, bot), false)
      return
    }
    // Only defense/support left: use one now and then to cycle the hand.
    if (random(state) < 0.35) {
      const any = ready[Math.floor(random(state) * ready.length)]
      this.startPlan(state, bot, any.id, this.thinkTime(state, bot), any.category === 'defense')
    } else {
      this.idleUntil = state.time + 600
    }
  }

  /** Call once per frame after `step()`. Returns events from any cast the bot made. */
  update(state: GameState): GameEvent[] {
    const bot = getFighter(state, this.botId)
    if (!bot || !isAlive(bot) || state.phase !== 'fight') {
      this.plan = null
      return []
    }
    if (hasStatus(state, bot, 'stun')) {
      if (this.plan) {
        this.plan = null
        setIntent(state, bot.id, null)
      }
      return []
    }

    // A new threat can interrupt an offensive plan.
    if (!this.plan?.defensive && this.considerDefense(state, bot)) return []

    if (!this.plan) {
      if (state.time >= this.idleUntil) this.chooseAction(state, bot)
      return []
    }
    if (state.time < this.plan.castAt) return []

    const plan = this.plan
    this.plan = null
    setIntent(state, bot.id, null)
    const slotIndex = bot.hand.findIndex((s) => s.weaponId === plan.weaponId && isSlotReady(state, s))
    if (slotIndex < 0) return []
    if (plan.misdraw) {
      bot.stats.fizzles++
      this.idleUntil = state.time + 400
      return [{ type: 'fizzle', fighterId: bot.id, reason: 'unrecognized' }]
    }
    return castCard(state, bot.id, slotIndex, { quality: plan.quality })
  }
}
