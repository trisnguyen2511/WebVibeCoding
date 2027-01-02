// Real Action — the evening as the TV runs it: who is here, what is being played, who won. No drawing, no network, and
// the time always comes from outside.
import { BOT_NAMES, botId, botMove, START_SKILL, trained } from './bots'
import { countBirds, countingMs, dice, roundLimit, roundsOf, sky, type Flyer } from './birds'
import { award, bestKey, CUP_GAMES, drawCup, isGame, LONG_CUP_GAMES, LONG_TRIP_GAMES, PAPER_LIMIT_MS, PAPER_TURNS, rankAll, SIDED, teamsOf, titlesOf, TOGETHER, TRIP_GAMES, tripTitle, WRONG_MS, type GameId, type Size, type Team } from './games'
import { FISH_GOAL, FISH_LIMIT_MS, LINES } from './fishing'
import { allLost, drops, fruitEnd, packX, readDown, readX, WORM_COST, type Drop } from './fruit'
import { distance, lightAt, lights, MAX_STEPS, RUN_LIMIT_MS, RUN_STEPS, type Change } from './lights'
import { lineOf, offBy, TEA_LIMIT_MS, TEA_ROUNDS } from './tea'
import { beats, ROPE_GOAL, ROPE_LIMIT_MS, ropeAt, sidesOf } from './rope'
import { MISS_MS, orders, ordersEnd, readOrder, type Order } from './orders'
import { readSkip, ropeTurns, skipEnd } from './skip'
import { readWalk, WIRE_FAST, WIRE_LIMIT_MS, WIRE_M } from './balance'
import { AIR_FROM, PUMP_LIMIT_MS, PUMP_ROUNDS, rubberOf, shortBy } from './pump'
import { Bomb, BOMBS, readShakes } from './bomb'
import { DANCES, danceOf, danceTime, type Dance } from './dance'
import { duckAt, ducksOf, FLY_MS, pondEnd, reachOf, RELOAD_MS, type Duck } from './ring'
import { Arena, botTilt, packTilt, readTilt, sumoMs, sumoScore } from './sumo'
import { missedOf, songEnd, songOf, worth, type Bun } from './drum'
import { KID } from './kid'
import { Beast } from './beast'
import type { Crew, Hand } from './crew'
import { Dragon } from './dragon'
import { Keep } from './keep'
import { Mime } from './mime'
import { Band } from './band'
import { Sketch } from './sketch'
import { Mind } from './mind'
import { Ghosts } from './ghosts'
import { Maze } from './maze'
import { Platter } from './platter'
import { Saw } from './saw'
import { Ship } from './ship'
import { Tower } from './tower'
import { Volley, type Duel } from './volley'
import { Soccer } from './soccer'
import { feelOf, LULL_GOAL, LULL_LIMIT_MS, lullMost, readLull, TRY_LULL, TRY_WANT, wantAt, wishes } from './lull'
import { flowers, Raft, river, riverEnd, starsOf } from './raft'
import { readTray, TRAY_LIMIT_MS, TRAY_STEPS } from './tray'
import { cueOf, hanging, judge, POT_MS, POT_ROUNDS, type Blow, type Cue } from './pots'
import { MAX_SPEED, TRY_BEAST, TRY_FISH, TRY_HOPS, TRY_LEANS, TRY_ORDERS, TRY_ROLLS, TRY_POUR, TRY_PUMPS, TRY_STEPS, TRY_SWINGS, TRY_TURNS } from './pace'
import { ANIMALS, isAnimal, MAX_PLAYERS, tidyName, type Phase, type PhoneSays, type TvSays, type Wish } from './wire'

/** Silent for this long: shown as away. */
const AWAY_MS = 5000
/** Silent for this long outside a game: the seat is free again. */
const GONE_MS = 30000
/** After a cup people send their certificates around, in another app. */
const KEPT_MS = 300000
const COUNT_MS = 3600
/** So long the last one who got it may see that, before the count begins. */
const GOT_IT_MS = 900
/** When everybody knows the move already: time to get ready, nothing to show. */
const KNOWN_MS = 5000
/** The cup goes on by itself. */
export const CUP_NEXT_MS = 14000
/** Between two skies. */
const NEXT_MS = 1700
/** After the first roll is finished, for news of others that is still on its way. */
const LATE_MS = 700
/** Nobody lands a fish faster, not even a cheat. */
const FISH_MS = 1500
const TRIES: Record<GameId, number> = { 'quan-giay': TRY_TURNS, 'dem-chim': TRY_TURNS, 'den-do': TRY_STEPS, 'dap-nieu': TRY_SWINGS, 'cau-ca': TRY_FISH, 'rot-tra': TRY_POUR, 'keo-co': TRY_SWINGS, 'hung-qua': TRY_LEANS, 'bung-pho': TRY_STEPS, 'mochi-bao': TRY_ORDERS, 'nhay-day': TRY_HOPS, 'di-day': TRY_LEANS, 'bom-bong': TRY_PUMPS, 'chuyen-bom': TRY_PUMPS, 'go-trong': TRY_SWINGS, 'nho-dieu': TRY_ORDERS, 'nem-vong': TRY_SWINGS, 'huc-vang': TRY_ROLLS, 'cheo-thuyen': TRY_LEANS, 'ru-ngu': TRY_LULL, 'tang-bong': TRY_SWINGS, 'xep-banh': TRY_SWINGS, 'keo-cua': TRY_SWINGS, 'me-cung': TRY_ROLLS, 'bat-ma': TRY_ROLLS, 'but-chung': TRY_ROLLS, 'hop-y': TRY_ROLLS, 'da-bong': TRY_ROLLS, 'ban-nhac': TRY_SWINGS, 'nghieng-mam': TRY_ROLLS, 'phi-thuyen': TRY_BEAST, 'dien-xem': 1, 'thuyen-rong': TRY_SWINGS, 'bong-chuyen': TRY_SWINGS, 'danh-quai': TRY_BEAST }
const PAPER_SHOW_MS = 8200
const RUN_SHOW_MS = 3600
const POT_SHOW_MS = 2400
const TEA_SHOW_MS = 4200

export interface Player {
  id: string
  name: string
  face: number
  points: number
  heardAt: number
  playing: boolean
  ready: boolean
  /** Turns of the roll, or steps away from the start. */
  turns: number
  /** Follows `turns` smoothly, for drawing. */
  shown: number
  /** Hứng Quả: where the basket is drawn, −1 left … 1 right. */
  slide: number
  /** Húc Văng, trying: the same up and down. */
  rise: number
  /** Turns per second as drawn. */
  speed: number
  shaky: boolean
  /** Đếm Chim: birds. Đèn Xanh Đèn Đỏ: how often caught, and when last. Câu Cá: the line (`LINES`), and when a fish last came up. */
  count: number
  caughtAt: number
  /** When finished with this step, ms after the start. */
  ms: number | null
  /** Every round's time, penalty not included, and the answers that were wrong. Rót Trà: ml off the line. */
  times: number[]
  wrong: number
  /** Đập Niêu: what came of this round's swing, and how many of them were mistakes. */
  blow: Blow | null
  slips: number
  /** Was the last answer right? */
  right: boolean
  rank: number
  /** Points won by the last game. */
  won: number
  wish: number | null
  /** Jumps asked for, and when the last one was. */
  hops: number | null
  hopAt: number
  /** No phone: the TV plays. */
  bot: boolean
  /** Kéo Co: 0 left, 1 right. */
  side: 0 | 1
  /** This phone is not in the round (any more): it was reloaded, or has not heard yet. */
  adrift: boolean
  /** In the games of this cup, and what came of it (`titlesOf`). */
  ranks: Partial<Record<GameId, number>>
  title: string
  /** "Chế độ bé". */
  kid: boolean
  /** The game this player would like to play next. */
  like: GameId | null
  /** Hứng Quả: so many pieces have been judged, and which of them cost something. */
  down: number
  missed: number[]
  /** Ném Vòng: the ducks with this player's ring, and the throw in the air: when, where to, at which duck (−1: none). */
  ringed: number[]
  thrownAt: number
  thrown: { x: number; duck: number }
  /** Points in the cup. */
  cup: number
  /** In a cup of two against two. */
  team: Team | null
  /** Has shown the move of these games. */
  knows: GameId[]
}

export interface Best { ms: number; name: string }
/** What outlives a reload of the TV. */
export interface Kept { people: { id: string; name: string; face: number; points: number }[] }

export const total = (p: Player) => p.times.reduce((a, b) => a + b, 0) + p.wrong * WRONG_MS

export class Show {
  phase: Phase = 'lobby'
  /** When the phase began; for `count` and `play` see also `startAt`. */
  since = 0
  /** Since when everybody has shown the move. */
  private gotAt: number | null = null
  startAt = 0
  game: GameId = 'quan-giay'
  size: Size = 1
  run = 0
  round = 0
  players: Player[] = []
  flyers: Flyer[] = []
  lamps: Change[] = []
  fruit: Drop[] = []
  orders: Order[] = []
  /** Nhảy Dây: when the rope is on the floor. */
  turning: number[] = []
  /** Ném Vòng. */
  ducks: Duck[] = []
  /** Nhớ Điệu. */
  dance: Dance = danceOf(0, 0, 0)
  /** Gõ Trống. */
  song: Bun[] = []
  /** Chuyền Bom. */
  bomb: Bomb | null = null
  /** Húc Văng. */
  raft: Raft | null = null
  /** Tâng Bóng, Đánh Quái, Xếp Bánh: one thing for everybody. `turns` of a player is when the arm last came down, in ms. */
  keep: Keep | null = null
  beast: Beast | null = null
  tower: Tower | null = null
  saw: Saw | null = null
  platter: Platter | null = null
  maze: Maze | null = null
  ghosts: Ghosts | null = null
  band: Band | null = null
  sketch: Sketch | null = null
  mind: Mind | null = null
  /** The phone is tilted both ways. */
  private get tilts() { return !!this.platter || !!this.maze || !!this.ghosts || !!this.sketch || !!this.mind || !!this.soccer }
  ship: Ship | null = null
  mime: Mime | null = null
  get crew(): Crew | null { return this.keep ?? this.beast ?? this.tower ?? this.saw ?? this.platter ?? this.maze ?? this.ghosts ?? this.band ?? this.sketch ?? this.mind ?? this.ship ?? this.mime }
  /** Đua Thuyền Rồng. */
  dragon: Dragon | null = null
  volley: Volley | null = null
  soccer: Soccer | null = null
  private get duel(): Duel | null { return this.dragon ?? this.volley ?? this.soccer }
  /** Ru Ngủ: what the babies like, one after the other. */
  babies: number[] = []
  arena: Arena | null = null
  get bombs() { return BOMBS[this.size] }
  /** One result for all. */
  get together() { return TOGETHER.includes(this.game) }
  private hand(p: Player): Hand { return { id: p.id, here: this.here(p), kid: p.kid, code: p.count, ...(this.tilts ? readTilt(p.count) : { x: readX(p.count) }), at: p.turns } }
  private get rowers() { return this.racers.map((p) => ({ ...this.hand(p), side: p.side })) }
  private get hands() { return this.racers.map((p) => ({ id: p.id, here: this.here(p), kid: p.kid })) }
  /** Bơm Bóng: what this round's balloons stand. */
  get rubber() { return rubberOf(this.luck, this.size, this.round) }
  birds = 0
  cue: Cue = { bees: [], pot: 0 }
  /** Rót Trà: percent of the glass. */
  line = 50
  best: Record<string, Best> = {}
  /** Stays with the TV, like `best`. */
  book: Record<string, number> = {}
  /** How many stars this game has added to it. */
  gained = 0
  /** Who just broke a record. */
  record: Player | null = null
  /** `teams`: points of the two teams, when it is two against two. */
  cup: { games: GameId[]; at: number; final: boolean; teams: [number, number] | null; /** Hành trình đồng đội: the stars of the crew so far; null in a cup. */ trip: number | null } | null = null
  private skill = START_SKILL
  /** How often each game was played this evening. */
  private played: Partial<Record<GameId, number>> = {}
  /** A bot came only to hold the other end of the rope. */
  private lent = false
  /** Who was asked to choose, if not simply the first. */
  private leader: string | null = null
  private endAt = 0
  private at = 0

  /** `seed` makes the skies; give a number to get the same ones again. */
  constructor(now: number, private seed = Math.floor(Math.random() * 1e6), kept?: Kept) {
    this.since = this.at = now
    for (const k of kept?.people.slice(0, MAX_PLAYERS) ?? []) this.players.push({ ...fresh(k.id, k.name, k.face, now), points: k.points })
  }

  get goal() { return this.game === 'keo-co' ? ROPE_GOAL : this.game === 'cau-ca' ? FISH_GOAL[this.size] : this.game === 'den-do' ? RUN_STEPS[this.size] : this.game === 'bung-pho' ? TRAY_STEPS[this.size] : this.game === 'di-day' ? WIRE_M[this.size] : this.game === 'ru-ngu' ? LULL_GOAL : PAPER_TURNS[this.size] }
  /** One long race to the end, or several rounds? */
  get race() { return this.game === 'quan-giay' || this.game === 'den-do' || this.game === 'cau-ca' || this.game === 'bung-pho' || this.game === 'di-day' || this.game === 'ru-ngu' }
  /** Kéo Co: −1 the left side has won … 1 the right one. */
  get rope() { return ropeAt(this.racers) }
  /** Ms since the start of the round. */
  get passed() { return this.at - this.startAt }
  get hanging() { return this.phase === 'play' ? hanging(this.cue, this.passed) : null }
  get light() { return lightAt(this.lamps, this.at - this.startAt) }
  /** Makes skies and lights. */
  get luck() { return this.seed + this.run }
  get rounds() { return this.game === 'dem-chim' ? roundsOf(this.size) : this.game === 'dap-nieu' ? POT_ROUNDS : this.game === 'rot-tra' ? TEA_ROUNDS[this.size] : this.game === 'bom-bong' ? PUMP_ROUNDS[this.size] : this.game === 'nho-dieu' ? DANCES[this.size].length : 1 }
  get step() { return `${this.run}:${this.phase === 'try' ? 'try' : this.round}` }
  get racers() { return this.players.filter((p) => p.playing) }
  here(p: Player) { return this.at - p.heardAt < AWAY_MS }
  /** Whoever was given the choice, or the first of those present. */
  get captain() { const there = this.players.filter((p) => !p.bot && this.here(p)); return there.find((p) => p.id === this.leader) ?? there[0] ?? null }
  /** Ru Ngủ: what is right for this player now. */
  wantOf(p: Player) { if (this.phase === 'try') return TRY_WANT; const w = wantAt(this.babies.length ? this.babies : [1], this.size, this.at - this.startAt); return { ...w, room: w.room * (p.kid ? KID.hush : 1) } }
  /** How well the whole crew did, one to three. */
  get stars() { return this.crew ? this.crew.stars : this.raft ? starsOf(this.raft.bad + this.raft.left, flowers(this.raft.all)) : 1 }
  get humans() { return this.players.filter((p) => !p.bot) }
  /** What comes next in the cup. */
  get next(): GameId | null { return (this.cup && !this.cup.final && this.cup.games[this.cup.at + 1]) || null }
  /** The last game of a cup counts double: nobody has lost before it. */
  get double() { return !!this.cup && this.cup.trip === null && !this.cup.final && this.cup.at === this.cup.games.length - 1 }
  /** Ms until the cup goes on by itself. */
  get nextIn() { return this.cup && !this.cup.final && this.phase === 'board' ? Math.max(0, this.since + CUP_NEXT_MS - this.at) : null }
  get kept(): Kept { return { people: this.humans.map(({ id, name, face, points }) => ({ id, name, face, points })) } }

  /** False: there is no seat left for this phone. */
  hear(m: PhoneSays, now: number): boolean {
    this.at = Math.max(this.at, now)
    let p = this.players.find((q) => q.id === m.id)
    if (m.bye) {
      if (p) this.remove(p)
      return true
    }
    if (!p) {
      // People come before machines, but not in the middle of a game.
      const spare = this.idle ? this.players.filter((q) => q.bot).pop() : undefined
      if (this.players.length >= MAX_PLAYERS && spare) this.remove(spare)
      if (this.players.length >= MAX_PLAYERS) return false
      const face = isAnimal(m.face) && this.free(m.face) ? m.face : this.anyFace()
      p = fresh(m.id, tidyName(m.name) || `Bạn ${face + 1}`, face, now)
      this.players.push(p)
    }
    p.heardAt = now
    p.name = tidyName(m.name) || p.name
    // No two alike, and nobody changes in the middle of a game.
    if (isAnimal(m.face) && m.face !== p.face && this.idle && this.free(m.face)) p.face = m.face
    if (this.idle) p.kid = m.kid === true
    const asked = m.wish?.n ?? 0
    // A phone this TV has not met yet may still be repeating something from before.
    if (p.wish === null) p.wish = asked
    else if (asked > p.wish && m.wish) {
      p.wish = asked
      const { what } = m.wish
      if (what.k === 'like') p.like = isGame(what.game) ? what.game : null
      else if (this.captain === p) this.grant(what, now)
    }
    if (typeof m.hops === 'number') {
      if (p.hops !== null && m.hops > p.hops && this.idle) p.hopAt = now
      p.hops = m.hops
    }
    p.adrift = m.step !== this.step
    if (!p.adrift && p.playing) this.input(p, m, now)
    return true
  }

  /** The first animal nobody has, or the last: bots keep out of the way of newcomers. */
  private anyFace(last = false) { return Array.from({ length: ANIMALS }, (_, f) => (last ? ANIMALS - 1 - f : f)).find((f) => this.free(f)) ?? 0 }
  private free(face: number) { return !this.players.some((q) => q.face === face) }
  private get idle() { return this.phase === 'lobby' || this.phase === 'board' }

  private input(p: Player, m: PhoneSays, now: number) {
    const number = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0)
    if (this.phase === 'try') {
      // A phone that was reloaded starts again: what its arm had shown is gone.
      p.turns = Math.min(number(m.turns), TRIES[this.game])
      p.count = number(m.count)
      p.shaky = m.shaky === true
      p.ready = m.ready === true
      return
    }
    if (this.phase !== 'play' || p.ms !== null) return
    const passed = now - this.startAt, legs = MAX_STEPS * (p.kid ? KID.arm : 1)
    p.shaky = m.shaky === true
    // One boat: the phone only says where it leans.
    if (this.raft) { p.count = Math.min(98, number(m.count)); return }
    if ((this.crew && !this.tilts && !this.mime) || (this.duel && !this.tilts)) {
      p.count = Math.min(98, number(m.count))
      // The clocks of TV and phone differ a little, never by much.
      p.turns = Math.max(p.turns, Math.min(number(m.turns) * 1000, passed + 250))
      return
    }
    if (this.game === 'chuyen-bom') {
      const { n, shakes } = readShakes(Math.floor(number(m.count)))
      this.bomb?.shake(p.id, n, shakes, passed, this.hands)
      return
    }
    if (this.game === 'huc-vang' || this.tilts || this.game === 'dien-xem') { p.count = Math.min(9898, Math.floor(number(m.count))); return }
    const before = p.count
    p.count = Math.min(this.game === 'hung-qua' || this.game === 'ru-ngu' || this.game === 'cheo-thuyen' || this.game === 'nem-vong' || this.game === 'bung-pho' || this.game === 'mochi-bao' || this.game === 'nhay-day' || this.game === 'di-day' || this.game === 'go-trong' ? 9999 : 99, Math.floor(number(m.count)))
    if (this.game === 'quan-giay') p.turns = Math.max(p.turns, Math.min(number(m.turns), this.goal, (passed / 1000) * MAX_SPEED + 1))
    if (this.game === 'hung-qua') {
      const turns = Math.max(p.turns, Math.floor(number(m.turns))), down = Math.min(this.fruit.length, readDown(p.count))
      // Mostly one piece at a time; after a pause in the line the first ones that fit.
      for (let more = turns - p.turns; p.down < down; p.down++) {
        const cost = this.fruit[p.down].worm ? WORM_COST : 1
        if (more < cost) continue
        more -= cost
        p.missed = [...p.missed, p.down]
      }
      if (turns > p.turns) p.caughtAt = now
      p.turns = turns
    }
    if (this.game === 'mochi-bao') {
      p.turns = Math.max(p.turns, number(m.turns))
      // An old message may come last.
      p.count = Math.max(before, p.count)
      if (readOrder(p.count).n > readOrder(before).n) p.caughtAt = now
    }
    if (this.game === 'nhay-day') {
      const trips = Math.max(p.turns, number(m.turns))
      if (trips > p.turns) p.caughtAt = now
      p.turns = trips
      p.count = Math.max(before, p.count)
      if (readSkip(p.count).jumps > readSkip(before).jumps) p.hopAt = now
    }
    if (this.game === 'keo-co') {
      // Never more than one clean pull a beat, the next one included: clocks differ a little.
      p.turns = Math.max(p.turns, Math.min(number(m.turns), beats(this.size).filter((b) => b <= passed + 400).length))
      if (p.count !== before) p.caughtAt = now
      return
    }
    if (this.game === 'nem-vong') {
      // Never more than arms can throw, and a duck only once it is in the pond.
      const hits = Math.max(p.turns, Math.min(Math.floor(number(m.turns)), this.ducks.filter((d) => d.at < passed + 400).length, Math.floor(passed / RELOAD_MS) + 1)), x = readX(p.count), reach = reachOf(this.size) * (p.kid ? KID.basket : 1)
      if (readDown(p.count) > readDown(before)) { p.thrownAt = now; p.thrown = { x, duck: duckAt(this.ducks, passed + FLY_MS, x, p.ringed, reach) } }
      // The phone says how many; which one is a picture only.
      if (hits > p.turns) {
        const { x: at, duck } = p.thrown, hit = duck >= 0 && !p.ringed.includes(duck) ? duck : duckAt(this.ducks, passed, at, p.ringed, 1)
        if (hit >= 0) p.ringed = [...p.ringed, hit]
        p.caughtAt = now
      }
      p.turns = hits
    }
    if (this.game === 'nho-dieu') {
      const right = Math.max(p.turns, Math.min(Math.floor(number(m.turns)), passed < this.dance.from - 400 ? 0 : this.dance.moves.length))
      p.count = Math.max(before, p.count)
      if (right > p.turns) { p.caughtAt = now; p.right = true }
      if (p.count > before) { p.caughtAt = now; p.right = false }
      p.turns = right
    }
    if (this.game === 'go-trong') {
      // A wild blow costs something, so the points may also fall.
      p.turns = Math.min(number(m.turns), worth(this.song.filter((b) => b.at < passed + 700)))
      if (p.count !== before) p.caughtAt = now
    }
    if (this.game === 'ru-ngu') {
      // A cry costs some of the sleep, so it may also get less.
      p.turns = Math.min(number(m.turns), lullMost(this.size, passed))
      if (feelOf(readLull(p.count).pace, this.wantOf(p)) === 'cry' && now - p.caughtAt > 300) p.caughtAt = now
    }
    if (this.game === 'di-day') {
      p.turns = Math.max(p.turns, Math.min(number(m.turns), this.goal, (passed / 1000) * WIRE_FAST + 1))
      if (readWalk(p.count).falls > readWalk(before).falls) p.caughtAt = now
    }
    if (this.game === 'bom-bong') {
      p.turns = Math.max(p.turns, Math.min(number(m.turns), this.rubber.burst))
      if (p.turns >= this.rubber.burst && !p.caughtAt) p.caughtAt = now
    }
    if (this.game === 'rot-tra') p.turns = Math.max(p.turns, Math.min(number(m.turns), 104))
    if (this.game === 'cau-ca') {
      const fish = Math.floor(p.turns)
      p.turns = Math.max(p.turns, Math.min(number(m.turns), this.goal, passed / FISH_MS))
      p.count = Math.min(p.count, LINES.length - 1)
      if (Math.floor(p.turns) > fish) p.caughtAt = now
    }
    if (this.game === 'bung-pho') {
      p.turns = Math.max(p.turns, Math.min(number(m.turns), this.goal, (passed / 1000) * legs + 1))
      if (readTray(p.count).spills > readTray(before).spills) p.caughtAt = now
    }
    if (this.game === 'den-do') {
      p.turns = Math.min(this.goal, distance(Math.min(number(m.turns), (passed / 1000) * legs + 1), p.count))
      if (p.count > before) p.caughtAt = now
    }
    // The phone's clock knows better when it happened; it may be a message's travel ahead of ours, not more.
    if (m.ms !== null && (!this.race || p.turns >= this.goal)) p.ms = Math.min(passed, Math.max(number(m.ms), passed - 1500))
    if (this.game === 'dap-nieu' && p.ms !== null) p.blow = judge(p.ms, this.cue).blow
  }

  private remove(p: Player) { this.players = this.players.filter((q) => q !== p) }

  private grant(w: Wish, now: number) {
    if (this.lent && this.idle && (w.k === 'menu' || w.k === 'cup' || w.k === 'play')) this.setBots(0, now)
    if (w.k === 'play' && this.idle) {
      this.game = isGame(w.game) ? w.game : 'quan-giay'
      this.size = w.size === 0 || w.size === 2 ? w.size : 1
      this.cup = null
      for (const p of this.players) p.team = null
      this.begin(now)
    } else if (w.k === 'cup' && this.idle) this.startCup(w.size === 0 || w.size === 2 ? w.size : 1, w.teams === true, w.long === true, w.trip === true, now)
    else if (w.k === 'bots' && this.idle) this.setBots(w.n, now)
    else if (w.k === 'again' && this.phase === 'board') {
      if (!this.cup) this.begin(now)
      else if (this.cup.final) this.startCup(this.size, !!this.cup.teams, this.cup.games.length > CUP_GAMES, this.cup.trip !== null, now)
      else this.goOn(now)
    }
    else if (w.k === 'now' && this.phase === 'try') this.startRound(0, COUNT_MS, now)
    else if (w.k === 'menu') this.go('lobby', now)
    else if (w.k === 'lead' && this.humans.some((p) => p.id === w.id && this.here(p))) this.leader = w.id
  }

  private setBots(n: number, now: number) {
    const most = Math.min(Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0, BOT_NAMES.length, MAX_PLAYERS - this.humans.length)
    this.lent = false
    for (let bots = this.players.filter((p) => p.bot); bots.length > most; bots = bots.slice(0, -1)) this.remove(bots[bots.length - 1])
    for (let i = 0; i < BOT_NAMES.length && this.players.length - this.humans.length < most; i++) {
      if (!this.players.some((p) => p.id === botId(i))) this.players.push({ ...fresh(botId(i), BOT_NAMES[i], this.anyFace(true), now), bot: true })
    }
  }

  private startCup(size: Size, teams: boolean, long: boolean, trip: boolean, now: number) {
    if (teams && !trip) this.setBots(MAX_PLAYERS, now)
    // Alone there is nobody to beat.
    if (!trip && this.players.filter((p) => this.here(p)).length < 2) this.setBots(2, now)
    const rnd = dice(this.luck * 31 + 7)
    const games = trip ? TOGETHER.map((id) => ({ id, at: (this.played[id] ?? 0) + rnd() })).sort((a, b) => a.at - b.at).slice(0, long ? LONG_TRIP_GAMES : TRIP_GAMES).map((g) => g.id) : drawCup(long ? LONG_CUP_GAMES : CUP_GAMES, this.played, rnd)
    // Whoever sleeps right now keeps the place, and plays from the next game on.
    const four = this.players
    this.cup = { games, at: 0, final: false, teams: teams && !trip && four.length === MAX_PLAYERS ? [0, 0] : null, trip: trip ? 0 : null }
    this.size = size
    this.game = games[0]
    for (const p of this.players) Object.assign(p, { cup: 0, ranks: {}, title: '', team: null })
    if (this.cup.teams) teamsOf(four.map((p) => ({ kid: p.kid, bot: p.bot, at: rnd() }))).forEach((t, i) => { four[i].team = t })
    this.begin(now)
  }

  /** The next game of the cup, or who has won it. */
  private goOn(now: number) {
    const { cup, next } = this
    if (!cup) return
    if (next) {
      cup.at++
      this.game = next
      return this.begin(now)
    }
    cup.final = true
    this.record = null
    if (cup.trip !== null) {
      const title = tripTitle(cup.trip, cup.games.length)
      for (const p of this.racers) { p.rank = 1; p.won = 0; p.title = title }
      return this.go('board', now)
    }
    const racers = this.racers, { teams } = cup, sum = (p: Player) => (teams && p.team !== null ? teams[p.team] : p.cup), ranks = rankAll(racers, (a, b) => sum(b) - sum(a))
    const titles = titlesOf(cup.games, racers.map((p) => p.ranks))
    racers.forEach((p, i) => { p.rank = teams ? Math.min(2, ranks[i]) : ranks[i]; p.won = 0; p.title = titles[i] })
    this.go('board', now)
  }

  private go(phase: Phase, now: number) {
    this.phase = phase
    this.since = now
    this.gotAt = null
    if (phase === 'lobby') {
      this.cup = null
      for (const p of this.players) { p.playing = false; p.team = null }
    }
  }

  private begin(now: number) {
    // A team never stands there alone.
    if (this.cup?.teams) this.setBots(MAX_PLAYERS, now)
    this.run++
    this.played = { ...this.played, [this.game]: (this.played[this.game] ?? 0) + 1 }
    this.round = 0
    this.record = null
    for (const p of this.players) if (p.like === this.game) p.like = null
    this.flyers = []
    this.ducks = this.game === 'nem-vong' ? ducksOf(this.luck, this.size) : []
    this.fruit = this.game === 'hung-qua' ? drops(this.luck, this.size) : []
    this.orders = this.game === 'mochi-bao' ? orders(this.luck, this.size) : []
    this.turning = this.game === 'nhay-day' ? ropeTurns(this.luck, this.size) : []
    this.lamps = this.game === 'den-do' ? lights(this.luck, this.size) : []
    this.song = this.game === 'go-trong' ? songOf(this.luck, this.size) : []
    this.bomb = this.game === 'chuyen-bom' ? new Bomb(this.luck, this.size) : null
    this.arena = this.game === 'huc-vang' ? new Arena(this.luck, this.size) : null
    this.babies = this.game === 'ru-ngu' ? wishes(this.luck, this.size) : []
    this.raft = this.game === 'cheo-thuyen' ? new Raft(river(this.luck, this.size)) : null
    this.keep = this.game === 'tang-bong' ? new Keep(this.luck, this.size) : null
    this.beast = this.game === 'danh-quai' ? new Beast(this.luck, this.size) : null
    this.tower = this.game === 'xep-banh' ? new Tower(this.size) : null
    this.saw = this.game === 'keo-cua' ? new Saw(this.size) : null
    this.mime = this.game === 'dien-xem' ? new Mime(this.luck, this.size) : null
    this.ship = this.game === 'phi-thuyen' ? new Ship(this.luck, this.size) : null
    this.mind = this.game === 'hop-y' ? new Mind(this.luck, this.size) : null
    this.sketch = this.game === 'but-chung' ? new Sketch(this.luck, this.size) : null
    this.band = this.game === 'ban-nhac' ? new Band(this.luck, this.size) : null
    this.ghosts = this.game === 'bat-ma' ? new Ghosts(this.luck, this.size) : null
    this.maze = this.game === 'me-cung' ? new Maze(this.luck, this.size) : null
    this.platter = this.game === 'nghieng-mam' ? new Platter(this.luck, this.size) : null
    this.soccer = this.game === 'da-bong' ? new Soccer(this.luck, this.size) : null
    this.volley = this.game === 'bong-chuyen' ? new Volley(this.luck, this.size) : null
    this.dragon = this.game === 'thuyen-rong' ? new Dragon(this.size) : null
    // It takes two to pull a rope, and three are more fun around a bomb.
    if ((this.game === 'chuyen-bom' || this.game === 'huc-vang') && this.players.filter((p) => this.here(p)).length < 2) { this.setBots(2, now); this.lent = true }
    if (SIDED.includes(this.game) && this.players.filter((p) => this.here(p)).length < 2) { this.setBots(1, now); this.lent = true }
    for (const p of this.players) Object.assign(p, { playing: this.here(p), times: [], wrong: 0, slips: 0, rank: 0, won: 0, right: false }, clean())
    const sides = sidesOf(this.racers.length, this.run)
    // Somebody new takes the place of whoever has left.
    if (this.cup?.teams) for (const p of this.racers) if (p.team === null) p.team = this.players.filter((q) => q.team === 0).length < 2 ? 0 : 1
    this.racers.forEach((p, i) => { p.side = p.team ?? sides[i] })
    // Whoever has shown the move once this evening need not do it again.
    if (this.racers.every((p) => p.bot || p.knows.includes(this.game))) this.startRound(0, KNOWN_MS, now)
    else this.go('try', now)
  }

  private startRound(round: number, wait: number, now: number) {
    if (this.phase === 'try') for (const p of this.racers) if (p.ready && !p.knows.includes(this.game)) p.knows = [...p.knows, this.game]
    this.round = round
    this.startAt = now + wait
    for (const p of this.players) Object.assign(p, clean(), { count: this.game === 'hung-qua' || this.game === 'nem-vong' || (this.together && !this.tilts && !this.mime) || (this.duel && !this.tilts) ? packX(0) : this.game === 'huc-vang' || this.tilts ? packTilt(0, 0) : 0 })
    if (this.game === 'dem-chim') {
      this.flyers = sky(this.luck, this.size, round)
      this.birds = countBirds(this.flyers)
    }
    this.cue = cueOf(this.luck, this.size, round)
    this.dance = danceOf(this.luck, this.size, round)
    this.line = lineOf(this.luck, this.size, round)
    this.go('count', now)
  }

  /** Every frame, or at least a few times a second. */
  tick(now: number) {
    const dt = Math.min(0.1, Math.max(0, (now - this.at) / 1000))
    this.at = now
    if (!this.humans.length) this.players = []
    for (const p of this.players) {
      if (p.bot) this.drive(p, now)
      const before = p.shown
      p.shown += (p.turns - p.shown) * (1 - Math.exp(-dt * 11))
      let x = (this.game === 'hung-qua' || this.game === 'nem-vong' || this.together) && (this.phase === 'play' || this.phase === 'try') ? readX(p.count) : 0
      if ((this.arena || this.tilts) && this.phase === 'try') { const to = readTilt(p.count); x = to.x; p.rise += (to.y - p.rise) * (1 - Math.exp(-dt * 20)) }
      p.slide += (x - p.slide) * (1 - Math.exp(-dt * 20))
      if (dt > 0) p.speed += ((p.shown - before) / dt - p.speed) * (1 - Math.exp(-dt * 8))
    }
    const busy = !this.idle
    if (!busy) for (const p of this.players) if (now - p.heardAt > (this.cup?.final ? KEPT_MS : GONE_MS)) this.remove(p)
    const racers = this.racers
    // Everybody left: back to the start, for whoever comes next.
    if (busy && !racers.some((p) => !p.bot && now - p.heardAt < GONE_MS)) return this.go('lobby', now)

    if (this.phase === 'try') {
      const waiting = racers.filter((p) => this.here(p) && !p.ready)
      if (waiting.length || !racers.some((p) => p.ready && !p.bot)) this.gotAt = null
      else if (now - (this.gotAt ??= now) >= GOT_IT_MS) this.startRound(0, COUNT_MS, now)
    } else if (this.phase === 'count' && now >= this.startAt) {
      this.go('play', this.startAt)
      this.endAt = this.startAt + (this.game === 'quan-giay' ? PAPER_LIMIT_MS : this.game === 'den-do' ? RUN_LIMIT_MS : this.game === 'bung-pho' ? TRAY_LIMIT_MS : this.game === 'di-day' ? WIRE_LIMIT_MS : this.game === 'ru-ngu' ? LULL_LIMIT_MS : this.game === 'bom-bong' ? PUMP_LIMIT_MS + 600 : this.game === 'cau-ca' ? FISH_LIMIT_MS : this.game === 'dap-nieu' ? this.cue.pot + POT_MS : this.game === 'rot-tra' ? TEA_LIMIT_MS + 600 : this.game === 'keo-co' ? ROPE_LIMIT_MS : this.game === 'hung-qua' ? fruitEnd(this.fruit) + 900 : this.game === 'nem-vong' ? pondEnd(this.ducks) + 900 : this.game === 'mochi-bao' ? ordersEnd(this.orders) + 900 : this.game === 'nhay-day' ? skipEnd(this.turning) + 900 : this.game === 'chuyen-bom' ? 240000 : this.crew || this.duel ? 240000 : this.game === 'huc-vang' ? sumoMs(this.size) : this.raft ? riverEnd(this.raft.all) : this.game === 'go-trong' ? songEnd(this.song) + 900 : this.game === 'nho-dieu' ? this.dance.till + 300 : roundLimit(this.birds))
    } else if (this.phase === 'play') {
      if (this.game === 'keo-co') {
        if (Math.abs(this.rope) >= 1) this.endAt = now
      } else if (this.arena) {
        const { arena } = this
        arena.tick(now - this.startAt, this.racers.map((p) => ({ id: p.id, here: this.here(p), kid: p.kid, ...readTilt(p.count) })))
        for (const p of racers) { const falls = arena.ball(p.id)?.falls ?? 0; if (falls > p.turns) { p.turns = falls; p.caughtAt = now } }
      } else if (this.crew) {
        this.crew.tick(now - this.startAt, racers.map((p) => this.hand(p)))
        if (this.crew.over) this.endAt = Math.min(this.endAt, now + 1300)
      } else if (this.duel) {
        this.duel.tick(now - this.startAt, this.rowers)
        if (this.duel.over) this.endAt = Math.min(this.endAt, now + 900)
      } else if (this.raft) {
        this.raft.tick(now - this.startAt, racers.map((p) => ({ id: p.id, here: this.here(p), kid: p.kid, x: readX(p.count) })))
      } else if (this.bomb) {
        const who = this.bomb.tick(now - this.startAt, this.hands), hit = racers.find((p) => p.id === who)
        if (hit) { hit.turns++; hit.caughtAt = now }
        if (this.bomb.over) this.endAt = Math.min(this.endAt, now + 1400)
      } else if (this.race) {
        if (racers.some((p) => p.ms !== null)) this.endAt = Math.min(this.endAt, now + LATE_MS)
        // The fruit goes on falling, whoever is away: a line that is back in a moment has lost little.
      } else if (!racers.some((p) => p.ms === null && (this.game === 'hung-qua' || this.game === 'nem-vong' || this.game === 'mochi-bao' || this.game === 'nhay-day' || this.game === 'go-trong' || this.here(p)))) this.endAt = Math.min(this.endAt, now)
      if (now >= this.endAt) this.finish(now)
    } else if (this.phase === 'reveal' && now - this.since > this.revealMs) {
      if (this.round + 1 < this.rounds) this.startRound(this.round + 1, NEXT_MS, now)
      else this.go('board', now)
    } else if (this.nextIn === 0) this.goOn(now)
  }

  private drive(p: Player, now: number) {
    p.heardAt = now
    if (!p.playing || p.ready || p.ms !== null) return
    const mine = Number(p.id.slice(4)) + 1
    const say = { t: 'phone' as const, id: p.id, name: p.name, step: this.step, ready: false, turns: 0, shaky: false, count: 0, ms: null, wish: null }
    if (this.phase === 'try') {
      const t = (now - this.since) / 1000 - mine * 0.4
      this.input(p, { ...say, turns: Math.max(0, t * 2), count: Math.max(0, Math.min(3, Math.floor(t * 2))), ready: t > 2.2 }, now)
    } else if (this.phase === 'play' && this.bomb) {
      // Quick or slow hands, and a moment to notice.
      const ms = now - this.startAt - this.bomb.at - 260
      if (this.bomb.who === p.id) this.bomb.shake(p.id, this.bomb.n, (Math.max(0, ms) / 1000) * (2.6 + this.skill * 2.6), now - this.startAt, this.hands)
    } else if (this.phase === 'play' && this.arena) { const { x, y } = botTilt(this.arena, p.id, this.skill, now - this.startAt); p.count = packTilt(x, y) }
    else if (this.phase === 'play' && this.crew) {
      const { x, y = 0, swing, code } = this.crew.bot(p.id, this.skill, now - this.startAt)
      p.count = code ?? (this.mime ? p.count : this.tilts ? packTilt(x, y) : packX(x))
      if (swing) p.turns = now - this.startAt
    } else if (this.phase === 'play' && this.soccer) {
      const { x, y } = this.soccer.run(p.id, this.skill, now - this.startAt)
      p.count = packTilt(x, y)
    } else if (this.phase === 'play' && this.duel) {
      const { rowers } = this, me = rowers.find((r) => r.id === p.id)
      if (me && this.duel.bot(me, rowers, this.skill, now - this.startAt)) p.turns = now - this.startAt
    } else if (this.phase === 'play' && this.raft) p.count = packX(this.raft.lean(this.skill, now - this.startAt))
    else if (this.phase === 'play') this.input(p, { ...say, ...botMove(this, this.skill, this.luck * 53 + this.round * 7 + mine, now - this.startAt) }, now)
  }

  /** How long the TV takes to call one bird. */
  get callMs() { return Math.min(340, 3200 / Math.max(1, this.birds)) }
  get revealMs() { return this.game === 'quan-giay' ? PAPER_SHOW_MS : this.game === 'den-do' || this.game === 'cau-ca' || this.game === 'keo-co' || this.game === 'hung-qua' || this.game === 'nem-vong' || this.game === 'huc-vang' || this.together || this.duel || this.game === 'ru-ngu' || this.game === 'bung-pho' || this.game === 'mochi-bao' || this.game === 'nhay-day' || this.game === 'di-day' || this.game === 'chuyen-bom' || this.game === 'go-trong' ? RUN_SHOW_MS : this.game === 'dap-nieu' ? POT_SHOW_MS : this.game === 'rot-tra' || this.game === 'bom-bong' || this.game === 'nho-dieu' ? TEA_SHOW_MS : 500 + this.birds * this.callMs + 2000 }

  private finish(now: number) {
    const racers = this.racers
    if (this.game === 'keo-co' || this.duel) {
      // A side wins together. Nobody ahead when the time is up: a draw.
      const rope = this.duel ? this.duel.lead : this.rope, ahead = (p: Player) => (p.side ? rope : -rope)
      for (const p of racers) if (ahead(p) > 0 && (!this.dragon || this.dragon.boats[p.side].ms !== null)) p.ms = Math.round(this.dragon?.boats[p.side].ms ?? now - this.startAt)
      this.settle(racers, rankAll(racers, (a, b) => ahead(b) - ahead(a)), (p) => p.ms)
    } else if (this.race) {
      const ranks = rankAll(racers, (a, b) => b.turns - a.turns || (a.ms ?? Infinity) - (b.ms ?? Infinity) || 0)
      this.settle(racers, ranks, (p) => p.ms)
    } else {
      const limit = roundLimit(this.birds)
      const miss = (p: Player) => Math.round((this.game === 'bom-bong' ? shortBy(Math.max(AIR_FROM, p.turns), this.rubber.burst) : offBy(p.turns, this.line)) * (p.kid ? KID.ml : 1)), off = racers.map(miss)
      for (const p of racers) {
        if (this.game === 'hung-qua') {
          // Nobody knows what became of the last ones: on the ground.
          p.times.push(p.turns + (p.ms === null ? allLost(this.fruit.slice(p.down)) : 0))
          continue
        }
        if (this.game === 'nem-vong') { p.times.push(this.ducks.length - p.turns); continue }
        if (this.game === 'nho-dieu') {
          p.times.push(Math.round(danceTime(this.dance, { ms: p.ms, n: p.turns, slips: p.count }) * (p.kid ? KID.time : 1)))
          p.right = p.ms !== null && !p.count
          p.slips += p.count
          continue
        }
        if (this.game === 'go-trong') { p.times.push(this.song.length ? missedOf(p.turns, this.song) : 1000); continue }
        if (this.game === 'chuyen-bom') { p.times.push(p.turns); continue }
        if (this.game === 'huc-vang') { const b = this.arena?.ball(p.id); p.times.push(sumoScore(b?.falls ?? 0, b?.knocks ?? 0)); continue }
        if (this.crew) { p.times.push(Math.round(this.crew.cost)); continue }
        if (this.raft) { p.times.push(this.raft.bad + this.raft.left); continue }
        if (this.game === 'nhay-day') {
          p.times.push(p.turns + Math.max(0, this.turning.length - readSkip(p.count).n))
          continue
        }
        if (this.game === 'mochi-bao') {
          p.times.push(p.turns + this.orders.slice(readOrder(p.count).n).filter((o) => !o.trap).length * MISS_MS)
          continue
        }
        if (this.game === 'rot-tra' || this.game === 'bom-bong') {
          const mine = miss(p)
          p.times.push(mine)
          // The best of this glass or balloon.
          const burst = this.game === 'bom-bong' && p.turns >= this.rubber.burst
          p.right = mine === Math.min(...off) && !burst
          if (burst) p.slips++
          continue
        }
        if (this.game === 'dap-nieu') {
          const { blow, time } = judge(p.ms, this.cue)
          p.blow = blow
          p.right = blow === 'hit'
          p.times.push(p.kid && p.right ? Math.round(time * KID.time) : time)
          if (!p.right) p.slips++
          continue
        }
        p.right = p.ms !== null && Math.abs(p.count - this.birds) <= (p.kid ? KID.birds : 0)
        // A wrong answer is never quicker than counting would have been, or guessing would pay when the sky is full.
        p.times.push(Math.min(Math.max(p.ms ?? limit, p.right ? 0 : countingMs(this.birds)), limit))
        if (!p.right) p.wrong++
      }
      if (this.round + 1 === this.rounds) this.settle(racers, rankAll(racers, (a, b) => Math.round(total(a) - total(b))), total)
    }
    this.go('reveal', now)
  }

  private settle(racers: Player[], ranks: number[], score: (p: Player) => number | null) {
    if (this.cup && this.cup.trip !== null) this.cup.trip += this.stars
    racers.forEach((p, i) => {
      p.rank = ranks[i]
      // All in one boat: points for everybody, by how well it went.
      p.won = this.together ? this.stars : award(ranks[i], ranks) * (this.double ? 2 : 1)
      if (this.cup?.teams && p.team !== null) this.cup.teams[p.team] += p.won
      p.points += p.won
      p.cup += p.won
      p.ranks = { ...p.ranks, [this.game]: ranks[i] }
    })
    const best = (bot: boolean) => Math.min(Infinity, ...racers.filter((p) => p.bot === bot).map((p) => p.rank))
    if (best(true) !== best(false) && racers.some((p) => p.bot)) this.skill = trained(this.skill, best(false) < best(true))
    // Records are for people, and measured alike.
    // And a crew that got nothing done has no record.
    const vain = !!this.crew && (this.crew.cost === 0 || this.beast?.beaten === null)
    const had = this.book[bestKey(this.game, this.size)] ?? 0
    this.gained = this.together && !vain ? Math.max(0, this.stars - had) : 0
    if (this.gained) this.book = { ...this.book, [bestKey(this.game, this.size)]: this.stars }
    const first = vain || (this.together && racers.some((p) => p.bot || p.kid)) ? undefined : racers.filter((p) => !p.bot && !p.kid).sort((a, b) => a.rank - b.rank)[0]
    const ms = first ? score(first) : null
    const key = bestKey(this.game, this.size)
    const old = this.best[key]
    if (first && ms !== null && (!old || ms < old.ms)) {
      this.best = { ...this.best, [key]: { ms, name: this.together ? 'cả đội' : first.name } }
      // The first result ever is no feat.
      if (old) this.record = first
    }
  }

  says(now: number): TvSays {
    const known = this.phase === 'board' || (this.phase === 'reveal' && this.round + 1 === this.rounds && now - this.since > this.revealMs - 2500)
    return {
      t: 'tv', phase: this.phase, step: this.step, game: this.game, size: this.size, round: this.round, rounds: this.rounds, goal: this.goal, seed: this.luck,
      startsIn: Math.round(this.startAt - now), captain: this.captain?.id ?? '',
      best: this.idle ? this.best : null,
      book: this.idle ? this.book : null, gained: this.phase === 'board' ? this.gained : 0,
      cup: this.cup && { at: this.cup.at, of: this.cup.games.length, final: this.cup.final, teams: this.phase === 'board' ? this.cup.teams : null, trip: this.cup.trip },
      bomb: this.bomb && this.phase === 'play' ? { n: this.bomb.n, who: this.bomb.who, landed: this.bomb.landed(now - this.startAt), needs: this.bomb.needs(!!this.racers.find((p) => p.id === this.bomb?.who)?.kid) } : null,
      crew: this.crew && this.phase === 'play' ? this.crew.says(now - this.startAt) : this.volley && this.phase === 'play' ? { mine: [this.volley.turnOf(now - this.startAt) ?? ''].filter(Boolean), act: null, got: 0, bad: 0 } : null,
      boats: this.dragon && this.phase === 'play' ? this.dragon.boats.map(({ m, row }) => ({ m: Math.floor(m), row })) : (this.volley || this.soccer) && this.phase === 'play' ? (this.volley ?? this.soccer as Soccer).points.map((m) => ({ m, row: 0 })) : null,
      raft: this.raft && this.phase === 'play' ? { got: this.raft.got, bumps: this.raft.bumps } : null,
      arena: this.arena && this.phase === 'play' ? this.arena.balls.map(({ id, out, bumps }) => ({ id, out: out !== null, bumps })) : null,
      people: this.players.map((p) => ({
        id: p.id, name: p.name, face: p.face, here: this.here(p), points: this.phase === 'reveal' && !known ? p.points - p.won : p.points,
        playing: p.playing, ready: p.ready, rank: known ? p.rank : 0, total: this.phase === 'board' && p.times.length ? total(p) : null, bot: p.bot, kid: p.kid, like: p.like, side: p.side, cup: this.phase === 'board' ? p.cup : 0, team: p.team, title: this.cup?.final ? p.title : '', was: p.adrift && this.phase === 'play' ? { turns: p.turns, count: p.count, ms: p.ms, down: p.down } : null,
      })),
    }
  }
}

const clean = () => ({ ready: false, turns: 0, shown: 0, slide: 0, rise: 0, speed: 0, shaky: false, count: 0, caughtAt: 0, blow: null as Blow | null, ms: null as number | null, down: 0, missed: [] as number[], ringed: [] as number[], thrownAt: 0, thrown: { x: 0, duck: -1 } })

const fresh = (id: string, name: string, face: number, now: number): Player => ({
  id, name, face, points: 0, heardAt: now, playing: false, times: [], wrong: 0, slips: 0, right: false, rank: 0, won: 0, wish: null, hops: null, hopAt: 0, bot: false, side: 0, adrift: false, ranks: {}, title: '', kid: false, like: null, cup: 0, team: null, knows: [], ...clean(),
})
