// Computer opponent. It plays by exactly the same rules as the player: it
// draws a glyph (takes time, can botch it — and you can see what it is
// drawing), the weapon appears in its hand, then it uses it like you would:
// winds up and throws, pulls a bow, raises a shield and moves it into the
// path of your attack, swings the frying pan, strafes to dodge.
// Difficulty is data: think time, aim error, reaction, dodging.

import { DUEL_CONFIG } from './config'
import {
  Fighter,
  GameEvent,
  GameState,
  aimVelocity,
  canDodge,
  canThrowShield,
  castSpell,
  creatureGoal,
  dodge,
  dodgeEndsAt,
  drawCooldownLeft,
  dropHeld,
  eat,
  enemyOf,
  fireBlast,
  fireShot,
  getFighter,
  hasStatus,
  heldWeapon,
  isAlive,
  isDodging,
  isSlotReady,
  random,
  randomRange,
  recordFizzle,
  releaseBow,
  restingHand,
  setBeam,
  setBodyX,
  setHand,
  setIntent,
  setTarget,
  slam,
  slash,
  snapFingers,
  summon,
  throwHeld,
  Projectile,
} from './engine'
import { HAZARDS } from './hazards'
import { botPickTarget } from './targeting'
import { RELEASE_DELAY_MS, WindUp, getWindUp, setWindUp, threatTone } from './telegraph'
import { Vec3, add, len, scale, sub, v3 } from './vec'
import { BAD_STATUSES, UseMode, Weapon, fusionOf, getWeapon } from './weapons'

const W = DUEL_CONFIG.world
const DG = DUEL_CONFIG.dodge

export type Difficulty = 'easy' | 'normal' | 'hard' | 'nightmare'

export interface DifficultySpec {
  label: string
  botName: string
  /** Look of the 3D character (see components/games/doodle-duel/opponent). */
  look: 'sloth' | 'robot' | 'boss' | 'skull'
  avatar: string
  thinkMs: [number, number]
  misdraw: number
  /** Chance to draw a shield at an attack already flying at it (only when it can be up in time). */
  react: number
  /** Delay before it starts reacting to something flying at it (or to your wind-up). */
  reactDelayMs: number
  /**
   * Reads your telegraph: chance (once per attack) to answer the attack glyph you
   * are drawing / the attack you are winding up with a shield, timed to come up
   * just before it lands — a perfect block (DUEL_CONFIG.shield.perfectWindowMs).
   */
  readWindUp: number
  /**
   * Patience: chance (once per attack) to keep a held attack while your shield is up and
   * release it just after the shield fades (only defensive items time out). The wind-up ring
   * fills slowly the whole time, so you can see it coming.
   */
  waitOutShield: number
  /** Radius (m) of random aim error on throws/shots. */
  aimError: number
  /**
   * Telegraph: ms between the weapon appearing in its hand and the attack
   * coming out (plus RELEASE_DELAY_MS for bows / slams / slashes). The scene
   * shows it as a glow + filling ring so you can raise a shield in time.
   * Never below MIN_WIND_UP_MS.
   */
  windUpMs: [number, number]
  /** How precisely it places its shield (m) and how fast it moves it (m/s). */
  shieldError: number
  handSpeed: number
  /**
   * Nghiêng & né: chance to side-step (the same lean-then-step action as the
   * player's buttons) a shot that would hit it, once it has seen the shot for
   * reactDelayMs. The lean shows first, so you can read it.
   */
  dodge: number
  /** How long a shot must be in the air before it may side-step (default: reactDelayMs). */
  dodgeDelayMs?: number
  /**
   * Chance it reads YOUR lean: if you are mid-step when it lets go, it aims
   * where you are going (default 0). So dodge on the release, not before it.
   */
  trackDodge?: number
  strafeSpeed: number
  quality: [number, number]
  maxHp: number
  /** Hợp Thể: chance to hold a weapon and draw its partner card to fuse them. */
  fuse: number
  /** 🎁 Chance to shoot at a floating gift instead of you. */
  gift: number
  style: BotStyle
}

/** How a bot likes to fight — so each opponent feels different (still the same rules). */
export interface BotStyle {
  /** Shown on the lobby card, e.g. "Xả đạn". */
  title: string
  /** × chance to pick a weapon by how it's used. */
  use: Partial<Record<UseMode, number>>
  /** Eats when below this share of its HP. */
  eatBelow: number
  /** Chance to raise a shield with nothing flying at it. */
  idleShield: number
  /** Under attack, goes for a shield that reflects if it has one. */
  prefersReflect: boolean
  /** Speech bubbles (flavour only). */
  quips: Record<QuipMoment, string[]>
}

export type QuipMoment = 'start' | 'hurt' | 'low' | 'win' | 'lose' | 'perfect'

export const DIFFICULTIES: Record<Difficulty, DifficultySpec> = {
  easy: {
    label: 'Dễ', botName: 'Lười Biếng', look: 'sloth', avatar: '🦥',
    thinkMs: [2800, 4200], misdraw: 0.25, react: 0.3, reactDelayMs: 650, readWindUp: 0.1, waitOutShield: 0, aimError: 0.85, windUpMs: [800, 1100],
    shieldError: 0.35, handSpeed: 1.6, dodge: 0.1, strafeSpeed: 0.7, quality: [0.3, 0.7], maxHp: 100, fuse: 0.1, gift: 0.2,
    style: {
      title: 'Ăn no rồi tính', use: { throw: 1.4 }, eatBelow: 0.7, idleShield: 0.55, prefersReflect: false,
      quips: {
        start: ['Đánh nhẹ thôi nha… tui mới ngủ dậy 🥱', 'Chờ tui ăn xong ổ bánh mì đã…'],
        hurt: ['Ui da! Nhẹ tay chút!', 'Đang ăn mà cũng đánh 😢'],
        low: ['Thôi… cho tui xin miếng phở…', 'Hết pin rồi, cho sạc tí 🔋'],
        win: ['Ủa… tui thắng hả? Đi ngủ tiếp 😴'],
        lose: ['Tui đi ngủ đây, bye 😴', 'Mai đấu tiếp, giờ ăn đã…'],
        perfect: ['Hihi, nét này đẹp chưa?'],
      },
    },
  },
  normal: {
    label: 'Thường', botName: 'Rô-bốt Cục Súc', look: 'robot', avatar: '🤖',
    thinkMs: [2500, 3600], misdraw: 0.14, react: 0.55, reactDelayMs: 450, readWindUp: 0.25, waitOutShield: 0, aimError: 0.6, windUpMs: [650, 900],
    shieldError: 0.22, handSpeed: 2.4, trackDodge: 0.25, dodge: 0.25, strafeSpeed: 1.1, quality: [0.45, 0.85], maxHp: 100, fuse: 0.35, gift: 0.45,
    style: {
      title: 'Xả đạn liên tục', use: { gun: 3, bow: 1.6, throw: 1.2, blast: 1.6 }, eatBelow: 0.45, idleShield: 0.25, prefersReflect: false,
      quips: {
        start: ['KHỞI ĐỘNG CHẾ ĐỘ CHIẾN ĐẤU 🤖', 'Đã khoá mục tiêu. Bíp bíp.'],
        hurt: ['LỖI 404: KHÔNG TÌM THẤY KHIÊN', 'Cảnh báo: hư hại vỏ ngoài!'],
        low: ['Pin yếu… pin yếu…', 'Đang chuyển sang chế độ… tiết kiệm…'],
        win: ['Nhiệm vụ hoàn thành. Bíp.', 'Con người: 0 — Rô-bốt: 1'],
        lose: ['Hệ thống… sập… 💥', 'Cần cập nhật phần mềm…'],
        perfect: ['Độ chính xác 100%.'],
      },
    },
  },
  hard: {
    label: 'Khó', botName: 'Trùm Khu Phố', look: 'boss', avatar: '👹',
    thinkMs: [2100, 3000], misdraw: 0.1, react: 0.75, reactDelayMs: 300, readWindUp: 0.4, waitOutShield: 0.3, aimError: 0.4, windUpMs: [480, 700],
    shieldError: 0.12, handSpeed: 3.4, trackDodge: 0.5, dodge: 0.4, strafeSpeed: 1.3, quality: [0.6, 0.95], maxHp: 105, fuse: 0.7, gift: 0.6,
    style: {
      title: 'Đập búa, cào vuốt', use: { slam: 3, slash: 3 }, eatBelow: 0.4, idleShield: 0.4, prefersReflect: false,
      quips: {
        start: ['Khu này của tao! 👹', 'Nộp phí bảo kê bằng máu đi!'],
        hurt: ['Mày dám?!', 'Gãi ngứa hả?'],
        low: ['Tao… chưa xong đâu!', 'Anh em đâu hết rồi?!'],
        win: ['Về nhà tập thêm đi nhóc.', 'Khu phố vẫn là của tao 😤'],
        lose: ['Được… mày được lắm…', 'Tao sẽ quay lại! 👹'],
        perfect: ['Nhìn cho kỹ nè!'],
      },
    },
  },
  nightmare: {
    label: 'Ác Mộng', botName: 'Ác Mộng Mùa Thi', look: 'skull', avatar: '💀',
    thinkMs: [1400, 2100], misdraw: 0.03, react: 0.9, reactDelayMs: 180, readWindUp: 0.5, waitOutShield: 0.4, aimError: 0.2, windUpMs: [380, 520],
    shieldError: 0.06, handSpeed: 4.5, trackDodge: 0.75, dodge: 0.55, strafeSpeed: 1.8, quality: [0.75, 1], maxHp: 125, fuse: 0.9, gift: 0.7,
    style: {
      title: 'Triệu hồi & phản đòn', use: { summon: 3, beam: 2, blast: 2, snap: 2 }, eatBelow: 0.35, idleShield: 0.45, prefersReflect: true,
      quips: {
        start: ['Mùa thi tới rồi… 💀', 'Ngươi đã ôn bài chưa?'],
        hurt: ['Câu này… không có trong đề!', 'Hừm, cũng có học bài.'],
        low: ['Không thể nào… điểm liệt?!', 'Ta sẽ phúc khảo!'],
        win: ['Rớt rồi. Hẹn kỳ thi lại 💀', 'Điểm 0 tròn trĩnh.'],
        lose: ['Ngươi… qua môn rồi…', 'Ta sẽ trở lại mùa thi sau…'],
        perfect: ['Chữ đẹp như in.'],
      },
    },
  },
}

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard', 'nightmare']

/** Even the nightmare bot winds up at least this long before an attack comes out. */
export const MIN_WIND_UP_MS = 350

/** A bot waits out your shield only if it fades within this long (ms); longer, it just attacks. */
export const SHIELD_WAIT_MAX_MS = 4500
/** …and releases this long after the shield is gone (ms). */
export const SHIELD_WAIT_AFTER_MS: [number, number] = [150, 400]
/** Attacks a shield can stop, so worth holding until it fades. */
const WAITS_FOR_SHIELD: readonly UseMode[] = ['throw', 'bow', 'gun', 'slam', 'slash']

/** When f's shield fades, or null if it holds no timed defensive item. */
export function shieldFadeAt(f: Fighter): number | null {
  if (!f.held || f.held.expiresAt === null) return null
  return getWeapon(f.held.weaponId).shield ? f.held.expiresAt : null
}

/** A shield drawn in reaction (to a shot or a wind-up) is drawn this much faster than a normal pick. */
export const REACT_THINK_FACTOR = 0.6
/** A glyph finishing (intent.castAt) and the weapon appearing (held.since) this close together are one attack. */
const SAME_ATTACK_MS = 400
/** Reading a telegraph, it starts drawing the shield once the attack is due within its drawing time + this (ms). */
export const READ_TIMING_SLACK_MS = 300

interface DrawPlan {
  weaponId: string
  castAt: number
  misdraw: boolean
  quality: number
}

interface UsePlan {
  /** When to perform the action (after a wind-up). */
  at: number
  /** Gun: shots fired so far. */
  shots: number
  /** Aim at a summoned creature instead of the player. */
  creatureTarget: number | null
  /** Aim at the gift (🎁) instead. */
  gift: boolean
  /** Shield: when to give up holding it with nothing coming. */
  giveUpAt: number
  /** Holding the attack until the target's shield fades. */
  waitShield: boolean
}

const isOffense = (w: Weapon) => w.category === 'attack' || w.category === 'summon'

/** Predict where (x, y) and when (s) projectile p crosses the plane z = planeZ (ignores homing). */
export function predictCrossing(p: Projectile, planeZ: number): { x: number; y: number; t: number } | null {
  if (Math.abs(p.vel.z) < 1e-3) return null
  const t = (planeZ - p.pos.z) / p.vel.z
  if (t < 0) return null
  return {
    x: p.pos.x + p.vel.x * t,
    y: p.kind === 'ground' ? p.pos.y : p.pos.y + p.vel.y * t - 0.5 * W.gravity * p.gravity * t * t,
    t,
  }
}

export class BotBrain {
  private draw: DrawPlan | null = null
  private use: UsePlan | null = null
  private idleUntil = 0
  private reacted = new Set<number>()
  private strafeTarget = 0
  private nextStrafeAt = 0
  private hand: Vec3 | null = null
  /** Hợp Thể: the held weapon (by its `since`) we already decided about, and the card to fuse with. */
  private fuseCheckedFor = -1
  private fusePartner: string | null = null
  /** The wind-up currently shown to the player (see telegraph.ts). */
  private windUp: WindUp | null = null
  /** The enemy attack (intent.castAt / held.since) we already decided whether to shield against. */
  private windUpRead = { key: -1e9, shield: false }

  /**
   * `canDodge: false` for opponents that stand their ground (the Tập Đỡ Đòn scarecrow);
   * `dodgeScale` × the difficulty's dodge chance (bosses: BOSS_DODGE_SCALE — big and slow to sidestep).
   */
  constructor(private readonly botId: string, private difficulty: Difficulty, private readonly opts: { canDodge?: boolean; dodgeScale?: number } = {}) {}

  /** Đấu Trùm: a new phase can swap the brain (aim, reactions, think time). */
  setDifficulty(d: Difficulty) {
    this.difficulty = d
  }

  private get spec(): DifficultySpec {
    return DIFFICULTIES[this.difficulty]
  }

  private thinkTime(state: GameState, bot: Fighter, factor = 1): number {
    let ms = randomRange(state, this.spec.thinkMs[0], this.spec.thinkMs[1]) * factor
    if (state.hazard) ms *= HAZARDS[state.hazard.id].botSlowdown
    if (hasStatus(state, bot, 'stink')) ms *= 1.25
    return ms
  }

  private startDrawing(state: GameState, bot: Fighter, weaponId: string, thinkMs: number) {
    let misdraw = this.spec.misdraw
    if (state.hazard) misdraw += HAZARDS[state.hazard.id].botMisdraw
    if (hasStatus(state, bot, 'stink')) misdraw += 0.06
    this.draw = {
      weaponId,
      castAt: state.time + thinkMs,
      misdraw: random(state) < misdraw,
      quality: randomRange(state, this.spec.quality[0], this.spec.quality[1]),
    }
    setIntent(state, bot.id, { weaponId, startedAt: state.time, castAt: this.draw.castAt })
  }

  private readyWeapons(state: GameState, bot: Fighter): Weapon[] {
    return bot.cards.filter((s) => isSlotReady(state, s)).map((s) => getWeapon(s.weaponId))
  }

  /** Projectiles flying at the bot that would actually hit it. */
  private threats(state: GameState, bot: Fighter): { p: Projectile; cross: { x: number; y: number; t: number } }[] {
    const out: { p: Projectile; cross: { x: number; y: number; t: number } }[] = []
    for (const p of state.projectiles) {
      if (p.targetId !== bot.id || p.ownerId === bot.id) continue
      const cross = predictCrossing(p, bot.body.z)
      if (!cross) continue
      const off = p.kind === 'ground' ? Math.abs(cross.x - bot.body.x) : Math.hypot(cross.x - bot.body.x, cross.y - bot.body.y)
      if (off < W.opponentHitRadius + 0.35 || p.homing > 0) out.push({ p, cross })
    }
    return out.sort((a, b) => a.cross.t - b.cross.t)
  }

  private chooseAction(state: GameState, bot: Fighter) {
    const ready = this.readyWeapons(state, bot)
    if (ready.length === 0) return
    const threats = this.threats(state, bot)
    const style = this.spec.style
    const shields = ready.filter((w) => w.category === 'defense')
    const reflector = style.prefersReflect ? shields.find((w) => w.shield?.reflect || w.shield?.autoReflect) : undefined
    const defense = reflector ?? shields[0]
    // Only if the shield can be up before the first shot lands (drawing one after it is wasted).
    const inTime = threats.length > 0 && threats[0].cross.t * 1000 > this.reactDrawMs()
    if (threats.length && defense && inTime && random(state) < this.spec.react) {
      this.startDrawing(state, bot, defense.id, this.thinkTime(state, bot, REACT_THINK_FACTOR))
      return
    }
    // Ca Cao Nóng: drink it to shake off a bad status.
    const cocoa = ready.find((w) => w.cleanse)
    if (cocoa && BAD_STATUSES.some((id) => id !== 'stun' && hasStatus(state, bot, id)) && random(state) < 0.6) {
      this.startDrawing(state, bot, cocoa.id, this.thinkTime(state, bot))
      return
    }
    // Bao Lì Xì: open it whenever things are calm — it's a gamble, not a heal.
    const envelope = ready.find((w) => w.lucky)
    if (envelope && !threats.length && random(state) < 0.5) {
      this.startDrawing(state, bot, envelope.id, this.thinkTime(state, bot))
      return
    }
    const food = ready.find((w) => w.category === 'support' && !w.lucky)
    if (food && bot.hp < bot.maxHp * style.eatBelow && random(state) < 0.7) {
      this.startDrawing(state, bot, food.id, this.thinkTime(state, bot))
      return
    }
    const offense = ready.filter(isOffense)
    if (offense.length) {
      const greedy = this.difficulty === 'hard' || this.difficulty === 'nightmare' ? 0.55 : 0.2
      const strength = (w: Weapon) => w.snap?.damage ?? w.projectile?.damage ?? w.ground?.damage ?? (w.beamDps ? w.beamDps * 2 : 10)
      const sorted = offense.slice().sort((a, b) => strength(b) - strength(a))
      const pick = random(state) < greedy ? sorted[0] : this.pickByStyle(state, offense)
      this.startDrawing(state, bot, pick.id, this.thinkTime(state, bot))
      return
    }
    if (defense && random(state) < style.idleShield) this.startDrawing(state, bot, defense.id, this.thinkTime(state, bot))
    else this.idleUntil = state.time + 700
  }

  /** Random pick, weighted towards the weapons this bot likes. */
  private pickByStyle(state: GameState, options: Weapon[]): Weapon {
    const weight = (w: Weapon) => this.spec.style.use[w.use] ?? 1
    const total = options.reduce((s, w) => s + weight(w), 0)
    let r = random(state) * total
    for (const w of options) {
      r -= weight(w)
      if (r <= 0) return w
    }
    return options[options.length - 1]
  }

  private moveHandTowards(bot: Fighter, goal: Vec3, dtMs: number, speed: number): Vec3 {
    const cur = this.hand ?? bot.hand
    const d = sub(goal, cur)
    const l = len(d)
    const stepLen = Math.min(l, (speed * dtMs) / 1000)
    return l > 1e-4 ? add(cur, scale(d, stepLen / l)) : cur
  }

  private strafe(state: GameState, bot: Fighter, dtMs: number, threats: { p: Projectile; cross: { x: number; t: number } }[]): GameEvent[] {
    const events: GameEvent[] = []
    if (bot.dodge && isDodging(bot, state.time)) {
      // Mid side-step: the engine moves the body; settle where it lands afterwards.
      this.strafeTarget = bot.dodge.toX
      this.nextStrafeAt = Math.max(this.nextStrafeAt, dodgeEndsAt(bot.dodge) + 600)
      return events
    }
    if (state.time >= this.nextStrafeAt) {
      this.nextStrafeAt = state.time + randomRange(state, 1200, 2600)
      this.strafeTarget = randomRange(state, -W.opponentStrafe * 0.8, W.opponentStrafe * 0.8)
    }
    const danger = threats[0]
    // Homing shots curve after a dodge made early: save it for the last moment (strong homing: don't bother).
    const homingWait = !!danger && danger.p.homing > 0 && (danger.p.homing >= DG.botMaxHoming || danger.cross.t * 1000 > DG.botHomingLateMs)
    if (danger && !homingWait && this.opts.canDodge !== false && !this.reacted.has(-danger.p.id) && state.time - danger.p.bornAt > (this.spec.dodgeDelayMs ?? this.spec.reactDelayMs)) {
      this.reacted.add(-danger.p.id)
      if (random(state) < this.spec.dodge * (this.opts.dodgeScale ?? 1)) {
        // Step away from where it will cross; against the edge, the other way if that still clears it.
        const away: 1 | -1 = danger.cross.x >= bot.body.x ? -1 : 1
        const dir = canDodge(state, bot, away) ? away : canDodge(state, bot, away === 1 ? -1 : 1) ? (away === 1 ? -1 : 1) : null
        if (dir !== null) {
          events.push(...dodge(state, bot.id, dir))
          if (bot.dodge) this.strafeTarget = bot.dodge.toX
          return events
        }
      }
    }
    const dx = this.strafeTarget - bot.body.x
    const maxStep = (this.spec.strafeSpeed * dtMs) / 1000
    if (Math.abs(dx) > 0.01) setBodyX(state, bot.id, bot.body.x + Math.sign(dx) * Math.min(Math.abs(dx), maxStep))
    return events
  }

  /** Where the target stands — or, mid side-step and read (trackDodge), where it is stepping to. */
  private targetSpot(state: GameState, target: Fighter): Vec3 {
    const d = target.dodge
    if (d && isDodging(target, state.time) && (this.spec.trackDodge ?? 0) > 0 && random(state) < (this.spec.trackDodge ?? 0)) return { ...target.body, x: d.toX }
    return target.body
  }

  private aimAtPlayer(state: GameState, target: Fighter): Vec3 {
    const a = random(state) * Math.PI * 2
    const r = Math.sqrt(random(state)) * this.spec.aimError
    return add(this.targetSpot(state, target), v3(Math.cos(a) * r, Math.sin(a) * r * 0.7, 0))
  }

  /** Telegraph: publish when the held weapon's attack will come out. */
  private announce(state: GameState, bot: Fighter, w: Weapon, startedAt: number, at: number) {
    const releaseAt = at + RELEASE_DELAY_MS[w.use]
    if (releaseAt <= startedAt || !bot.held) {
      this.clearWindUp(state)
      return
    }
    this.windUp = { weaponId: w.id, use: w.use, tone: threatTone(w), heldSince: bot.held.since, startedAt, releaseAt, ...(this.use?.waitShield ? { waiting: true } : {}) }
    setWindUp(state, this.botId, this.windUp)
  }

  private clearWindUp(state: GameState) {
    if (!this.windUp) return
    this.windUp = null
    setWindUp(state, this.botId, null)
  }

  /** Use the held weapon. Returns events and the hand goal for this frame. */
  private useHeld(state: GameState, bot: Fighter, w: Weapon, dtMs: number): { events: GameEvent[]; goal: Vec3; vel: Vec3 } {
    const target = enemyOf(state, bot)
    const rest = restingHand(bot.body, bot.forwardZ, false)
    const events: GameEvent[] = []
    let goal = rest
    let vel = v3()
    if (!target) return { events, goal, vel }
    if (!this.use) {
      const enemyCreature = state.creatures.find((c) => c.ownerId !== bot.id)
      const huntCreature = enemyCreature && (w.use === 'throw' || w.use === 'gun') && random(state) < (this.difficulty === 'easy' ? 0.15 : 0.5)
      const g = state.gift
      const huntGift =
        !huntCreature && !!g && g.expiresAt - state.time > 1500 && (w.use === 'throw' || w.use === 'gun' || w.use === 'bow') && random(state) < this.spec.gift
      let at = state.time + (w.use === 'shield' ? 0 : randomRange(state, this.spec.windUpMs[0], this.spec.windUpMs[1]))
      // Patience: your shield will fade soon — keep the attack and throw just after it does.
      const fade = shieldFadeAt(target)
      const waitShield =
        !huntCreature && !huntGift && WAITS_FOR_SHIELD.includes(w.use) && fade !== null && fade > at && fade - state.time <= SHIELD_WAIT_MAX_MS && random(state) < this.spec.waitOutShield
      if (waitShield && fade !== null) at = fade + randomRange(state, SHIELD_WAIT_AFTER_MS[0], SHIELD_WAIT_AFTER_MS[1])
      this.use = {
        gift: huntGift,
        at,
        shots: 0,
        creatureTarget: huntCreature && enemyCreature ? enemyCreature.id : null,
        giveUpAt: state.time + randomRange(state, 2500, 4000),
        waitShield,
      }
      this.announce(state, bot, w, state.time, this.use.at)
    }
    const plan = this.use
    // Waiting out a shield that went early (its charges are used up): attack after a normal wind-up.
    if (plan.waitShield && shieldFadeAt(target) === null) {
      plan.waitShield = false
      plan.at = Math.min(plan.at, state.time + this.spec.windUpMs[0])
      this.announce(state, bot, w, state.time, plan.at)
    }
    const aimPoint = (): Vec3 => {
      if (plan.gift && state.gift) return state.gift.pos
      const c = plan.creatureTarget !== null ? state.creatures.find((x) => x.id === plan.creatureTarget) : undefined
      if (c) return creatureGoal(state, c)
      return this.aimAtPlayer(state, target)
    }
    const windUp = add(rest, v3(0.1, 0.35, -0.25))
    switch (w.use) {
      case 'throw':
      case 'summon':
        goal = windUp
        if (state.time >= plan.at) {
          if (w.use === 'summon') events.push(...summon(state, bot.id))
          else if (w.projectile) {
            const speed = w.projectile.speed * randomRange(state, 0.9, 1.1)
            events.push(...throwHeld(state, bot.id, aimVelocity(bot.hand, aimPoint(), speed, w.projectile.gravity * state.rules.gravity), 1))
          }
          this.use = null
        }
        break
      case 'gun':
        goal = add(rest, v3(0, 0.1, 0.15))
        if (state.time >= plan.at && w.projectile) {
          events.push(...fireShot(state, bot.id, aimVelocity(bot.hand, aimPoint(), w.projectile.speed, w.projectile.gravity * state.rules.gravity)))
          plan.shots++
          plan.at = state.time + randomRange(state, 260, 420)
          if (!bot.held) this.use = null
          else this.announce(state, bot, w, state.time, plan.at)
        }
        break
      case 'bow':
        goal = add(rest, v3(0, 0.15, -0.3 * Math.min(1, (state.time - (plan.at - 700)) / 700)))
        if (state.time >= plan.at + RELEASE_DELAY_MS.bow && w.projectile) {
          const charge = randomRange(state, 0.7, 1)
          events.push(...releaseBow(state, bot.id, aimVelocity(bot.hand, aimPoint(), w.projectile.speed * (0.55 + 0.45 * charge), w.projectile.gravity * state.rules.gravity), charge))
          this.use = null
        }
        break
      case 'slam':
        goal = state.time < plan.at ? add(rest, v3(0, 0.6, 0)) : add(rest, v3(0, -0.6, 0.1))
        if (state.time >= plan.at + RELEASE_DELAY_MS.slam) {
          const lane = this.targetSpot(state, target).x + randomRange(state, -this.spec.aimError, this.spec.aimError)
          events.push(...slam(state, bot.id, lane))
          this.use = null
        }
        break
      case 'slash':
        goal = state.time < plan.at ? add(rest, v3(0.5, 0.1, 0)) : add(rest, v3(-0.6, 0, 0.1))
        if (state.time >= plan.at + RELEASE_DELAY_MS.slash && w.projectile) {
          const base = this.aimAtPlayer(state, target)
          const vs = [-0.5, 0, 0.5].map((o) => aimVelocity(bot.hand, add(base, v3(o, 0, 0)), w.projectile?.speed ?? 18, 0))
          events.push(...slash(state, bot.id, vs))
          this.use = null
        }
        break
      case 'beam': {
        goal = add(rest, v3(0, 0.2, 0.1))
        const on = state.time >= plan.at
        if (on) this.clearWindUp(state)
        const wobble = v3(Math.sin(state.time / 300) * this.spec.aimError * 0.6, Math.cos(state.time / 410) * this.spec.aimError * 0.4, 0)
        const origin = add(bot.body, v3(0, 0.35, 0.3))
        setBeam(state, bot.id, on, origin, sub(add(target.body, wobble), origin))
        break
      }
      case 'blast': {
        // Găng Phản Lực: palm forward, charging (the wind-up ring + glow), then a full blast; again for the second.
        goal = add(rest, v3(0, 0.2, 0.15))
        if (state.time >= plan.at + RELEASE_DELAY_MS.blast && w.projectile) {
          events.push(...fireBlast(state, bot.id, aimVelocity(bot.hand, aimPoint(), w.projectile.speed, w.projectile.gravity * state.rules.gravity), 1))
          plan.at = state.time + randomRange(state, this.spec.windUpMs[0], this.spec.windUpMs[1])
          if (!bot.held) this.use = null
          else this.announce(state, bot, w, state.time, plan.at)
        }
        break
      }
      case 'snap':
        // Găng Lục Ngọc: the gems light up over a long wind-up (RELEASE_DELAY_MS.snap) — lean away on the snap.
        goal = add(rest, v3(0, 0.35, 0.05))
        if (state.time >= plan.at + RELEASE_DELAY_MS.snap) {
          events.push(...snapFingers(state, bot.id))
          this.use = null
        }
        break
      case 'eat':
        goal = add(bot.body, v3(0, 0.25, 0.25))
        if (state.time >= plan.at + RELEASE_DELAY_MS.eat) {
          events.push(...eat(state, bot.id))
          this.use = null
        }
        break
      case 'shield': {
        const shieldZ = bot.body.z + bot.forwardZ * 0.55
        const threats = this.threats(state, bot).filter((t) => state.time - t.p.bornAt > this.spec.reactDelayMs)
        const player = target
        const beamOn = player.held?.beamOn
        goal = this.guardPoint(bot, player, shieldZ)
        if (threats.length) {
          // Holding a shield, it always tries to put it in the way; how well is shieldError / handSpeed / reactDelayMs.
          const t = threats[0]
          const cross = predictCrossing(t.p, shieldZ) ?? { x: t.cross.x, y: t.cross.y, t: 0.3 }
          const err = this.spec.shieldError
          goal = t.p.kind === 'ground'
            ? v3(cross.x, bot.body.y - 0.5, shieldZ)
            : v3(cross.x + Math.sin(state.time / 97) * err, cross.y + Math.cos(state.time / 89) * err, shieldZ)
          if ((w.shield?.reflect || w.shield?.sweep) && cross.t < 0.14) vel = v3(0, 0, 3)
          plan.giveUpAt = state.time + 2500
        } else if (beamOn && player.held) {
          const o = player.held.beamOrigin
          const d = player.held.beamDir
          const s = (shieldZ - o.z) / (d.z || 1e-6)
          goal = add(o, scale(d, s))
          plan.giveUpAt = state.time + 1500
        } else if (state.time >= plan.giveUpAt && canThrowShield(bot) && w.projectile) {
          // Khiên Bay Hồi Lực: nothing coming — fling it (it flies back), instead of putting it away.
          events.push(...throwHeld(state, bot.id, aimVelocity(bot.hand, this.aimAtPlayer(state, target), w.projectile.speed, w.projectile.gravity * state.rules.gravity), 1))
          this.use = null
        } else if (state.time >= plan.giveUpAt && this.readyWeapons(state, bot).some(isOffense)) {
          dropHeld(state, bot.id)
          this.use = null
        }
        break
      }
    }
    return { events, goal, vel }
  }

  /**
   * Reading the telegraph: the enemy is drawing an attack glyph (its intent) or
   * holds an attack it is about to throw (its wind-up) — exactly what you see on
   * screen. Once per attack it decides (`readWindUp`) whether to answer with a
   * shield; if so it waits, idle, so the shield comes up just before the attack
   * lands (a perfect block), and gives up if it can no longer make it in time.
   * Returns true while it is busy with that (waiting or drawing the shield).
   */
  private readEnemyWindUp(state: GameState, bot: Fighter): boolean {
    const foe = this.spec.readWindUp > 0 && !this.draw ? enemyOf(state, bot) : undefined
    if (!foe) return false
    const tell =
      foe.intent && getWeapon(foe.intent.weaponId).category === 'attack'
        ? { key: foe.intent.castAt, since: foe.intent.startedAt, w: getWeapon(foe.intent.weaponId) }
        : foe.held && getWeapon(foe.held.weaponId).category === 'attack'
          ? { key: foe.held.since, since: foe.held.since, w: getWeapon(foe.held.weaponId) }
          : null
    if (!tell || state.time - tell.since < this.spec.reactDelayMs) return false
    // No shield stops a snap (it knocks the shield out of your hand).
    if (tell.w.snap) return false
    // The weapon appearing in hand (held.since) is the same attack as the glyph it finished (intent.castAt).
    const same = Math.abs(tell.key - this.windUpRead.key) < SAME_ATTACK_MS
    if (same && !this.windUpRead.shield) return false
    const shields = this.readyWeapons(state, bot).filter((w) => w.category === 'defense')
    if (!shields.length) return false
    if (!same) this.windUpRead = { key: tell.key, shield: random(state) < this.spec.readWindUp }
    this.windUpRead.key = tell.key
    if (!this.windUpRead.shield) return false
    // Like a player watching the wind-up ring: raise it just in time, not too early and never too late.
    const lead = this.expectedImpact(state, foe, bot, tell.w, tell.key) - (state.time + this.reactDrawMs() + drawCooldownLeft(state, bot))
    if (lead < 0) {
      this.windUpRead.shield = false
      return false
    }
    if (lead > READ_TIMING_SLACK_MS || drawCooldownLeft(state, bot) > 0) return true
    this.windUpRead.shield = false
    const reflector = this.spec.style.prefersReflect ? shields.find((w) => w.shield?.reflect || w.shield?.autoReflect) : undefined
    this.startDrawing(state, bot, (reflector ?? shields[0]).id, this.thinkTime(state, bot, REACT_THINK_FACTOR))
    return true
  }

  /** How long drawing a shield in reaction usually takes this bot (ms). */
  private reactDrawMs(): number {
    return ((this.spec.thinkMs[0] + this.spec.thinkMs[1]) / 2) * REACT_THINK_FACTOR
  }

  /** When the enemy's telegraphed attack should reach us, judged from what's on screen (glyph → wind-up ring → flight). */
  private expectedImpact(state: GameState, foe: Fighter, bot: Fighter, w: Weapon, appearsAt: number): number {
    const speed = w.projectile?.speed ?? w.ground?.speed ?? 12
    const flightMs = (1000 * Math.abs(foe.body.z - bot.body.z)) / speed
    // Before the ring shows (still drawing / no ring for a person), assume the quickest wind-up: better early than late.
    const release = getWindUp(state, foe.id)?.releaseAt ?? appearsAt + MIN_WIND_UP_MS + RELEASE_DELAY_MS[w.use]
    return Math.max(state.time, release) + flightMs
  }

  /**
   * Guard stance: with nothing flying yet, hold the shield on the line from the
   * enemy's hand to our body — where its next attack will come through (low for
   * a hammer slam) — instead of down at our side.
   */
  private guardPoint(bot: Fighter, foe: Fighter, shieldZ: number): Vec3 {
    if (foe.held && getWeapon(foe.held.weaponId).use === 'slam') return v3(bot.body.x, bot.body.y - 0.5, shieldZ)
    const from = foe.hand
    const k = (shieldZ - from.z) / (bot.body.z - from.z || 1e-6)
    return add(from, scale(sub(bot.body, from), Math.max(0, Math.min(1, k))))
  }

  /** Hợp Thể: once per held weapon, maybe pick a ready card that fuses with it. */
  private fusionPartner(state: GameState, bot: Fighter): string | null {
    const h = bot.held
    if (!h) return null
    if (this.fuseCheckedFor !== h.since) {
      this.fuseCheckedFor = h.since
      this.fusePartner = null
      // A partner still spinning in its slot counts: it lands before the draw cooldown ends.
      const card = bot.cards.find((s) => fusionOf(h.weaponId, s.weaponId))
      if (card && random(state) < this.spec.fuse) this.fusePartner = card.weaponId
    }
    const id = this.fusePartner
    if (!id) return null
    if (!bot.cards.some((s) => s.weaponId === id)) {
      this.fusePartner = null
      return null
    }
    return id
  }

  /** Call once per frame after `step()`. */
  update(state: GameState, dtMs = 16): GameEvent[] {
    const bot = getFighter(state, this.botId)
    if (!bot || !isAlive(bot) || state.phase !== 'fight') {
      this.draw = null
      this.use = null
      this.clearWindUp(state)
      return []
    }
    const events: GameEvent[] = []
    // Several opponents: the bot picks its own target (one opponent: nothing to pick).
    const pick = botPickTarget(state, bot)
    if (pick) events.push(...setTarget(state, bot.id, pick))
    const threats = this.threats(state, bot)
    events.push(...this.strafe(state, bot, dtMs, threats))

    if (hasStatus(state, bot, 'stun')) {
      this.draw = null
      this.use = null
      this.clearWindUp(state)
      setIntent(state, bot.id, null)
      return events
    }

    let goal = restingHand(bot.body, bot.forwardZ, false)
    let vel = v3()
    const held = heldWeapon(bot)
    const partner = held ? this.fusionPartner(state, bot) : null
    if (held && partner) {
      // Hợp Thể: keep the weapon (shields still block), wait out the cooldown, then draw the partner.
      if (held.use === 'shield') {
        const r = this.useHeld(state, bot, held, dtMs)
        events.push(...r.events)
        goal = r.goal
        vel = r.vel
      } else {
        goal = add(restingHand(bot.body, bot.forwardZ, false), v3(0, 0.15, 0))
      }
      const partnerReady = bot.cards.some((s) => s.weaponId === partner && isSlotReady(state, s))
      if (!this.draw && partnerReady && drawCooldownLeft(state, bot) <= 0) this.startDrawing(state, bot, partner, this.thinkTime(state, bot, 0.8))
      if (this.draw && state.time >= this.draw.castAt) {
        const plan = this.draw
        this.draw = null
        this.fusePartner = null
        this.use = null
        setIntent(state, bot.id, null)
        const slot = bot.cards.findIndex((s) => s.weaponId === plan.weaponId && isSlotReady(state, s))
        if (slot >= 0) {
          if (plan.misdraw) events.push(recordFizzle(state, bot.id))
          else events.push(...castSpell(state, bot.id, slot, plan.quality))
        }
      }
    } else if (held) {
      if (this.draw) setIntent(state, bot.id, null)
      this.draw = null
      const r = this.useHeld(state, bot, held, dtMs)
      events.push(...r.events)
      goal = r.goal
      vel = r.vel
    } else {
      this.use = null
      const reading = this.readEnemyWindUp(state, bot)
      if (this.draw) {
        // Drawing: the hand traces in front of the body.
        const p = (state.time % 900) / 900
        goal = add(bot.body, v3(Math.cos(p * Math.PI * 2) * 0.25, 0.25 + Math.sin(p * Math.PI * 2) * 0.2, bot.forwardZ * 0.5))
        if (state.time >= this.draw.castAt) {
          const plan = this.draw
          this.draw = null
          setIntent(state, bot.id, null)
          const slot = bot.cards.findIndex((s) => s.weaponId === plan.weaponId && isSlotReady(state, s))
          if (slot >= 0) {
            if (plan.misdraw) {
              this.idleUntil = state.time + 500
              events.push(recordFizzle(state, bot.id))
            } else {
              events.push(...castSpell(state, bot.id, slot, plan.quality))
            }
          }
        }
      } else if (!reading && state.time >= this.idleUntil && drawCooldownLeft(state, bot) <= 0) {
        this.chooseAction(state, bot)
      }
    }
    // The attack came out (or the weapon is gone): stop telegraphing it.
    if (this.windUp && (!this.use || bot.held?.since !== this.windUp.heldSince)) this.clearWindUp(state)
    const newHand = this.moveHandTowards(bot, goal, dtMs, held?.use === 'shield' ? this.spec.handSpeed : 4)
    const moveVel = scale(sub(newHand, this.hand ?? bot.hand), 1000 / Math.max(1, dtMs))
    this.hand = newHand
    setHand(state, bot.id, newHand, len(vel) > 0 ? vel : moveVel)
    return events
  }
}
