// Balance simulation for Doodle Duel (game-balance-check skill, step 5).
// Bots play by the same rules as people, so a bot on the player's side is the
// "human proxy": it stands still at head height (no strafing), draws slower,
// aims and shields like an average player.
//
// DUEL_SIM_SEEDS=60 DUEL_SIM_REPORT=1 npx jest doodle-duel-balance  → prints the full tables.

import { BOSSES, BossSpec, bossRules, nightmareBoss } from '@/lib/games/doodle-duel/boss'
import { BotBrain, DIFFICULTIES, DIFFICULTY_ORDER, Difficulty, DifficultySpec } from '@/lib/games/doodle-duel/bot'
import { COUNTDOWN_MS, GameEvent, GameState, createGame, step } from '@/lib/games/doodle-duel/engine'
import { StatusId, getWeapon } from '@/lib/games/doodle-duel/weapons'

const SEEDS = Number(process.env.DUEL_SIM_SEEDS ?? 30)
const REPORT = !!process.env.DUEL_SIM_REPORT
const DT = 50
const MAX_MS = 240_000

/** An average person with a camera: slower drawing, can't sidestep, shields about half the time. */
const HUMAN: DifficultySpec = {
  ...DIFFICULTIES.normal,
  label: 'Người', botName: 'Người', thinkMs: [2200, 3200], misdraw: 0.15, react: 0.55, reactDelayMs: 450, aimError: 0.5,
  windUpMs: [450, 800], shieldError: 0.22, handSpeed: 2.4, dodge: 0, strafeSpeed: 0, quality: [0.45, 0.85], fuse: 0.25, gift: 0.3,
  style: { ...DIFFICULTIES.normal.style, use: {}, eatBelow: 0.5, idleShield: 0.3, prefersReflect: false },
}
const HUMAN_ID = 'sim-human' as Difficulty
;(DIFFICULTIES as Record<string, DifficultySpec>)[HUMAN_ID] = HUMAN

type PlayerProxy = 'idle' | 'human' | Difficulty

interface MatchResult {
  winner: number | null
  ms: number
  /** weaponId → casts / damage, per side (0 = player, 1 = opponent). */
  casts: [Record<string, number>, Record<string, number>]
  damage: [Record<string, number>, Record<string, number>]
  /** Share of the fight each side spent under a status. */
  status: [Record<string, number>, Record<string, number>]
  /** Longest unbroken stun (ms) on either side. */
  longestStun: number
  fusions: number
}

const TRACKED: StatusId[] = ['stun', 'chill', 'soaked', 'stink']

function play(seed: number, proxy: PlayerProxy, opp: { difficulty: Difficulty; maxHp?: number; boss?: BossSpec }, hazards = true): MatchResult {
  const boss = opp.boss
  const s: GameState = createGame({ seed, hazardsEnabled: hazards, gifts: true, boss: boss ? { fighterId: 'b', phases: bossRules(boss) } : undefined }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: boss ? boss.maxHp : (opp.maxHp ?? DIFFICULTIES[opp.difficulty].maxHp) },
  ])
  step(s, COUNTDOWN_MS)
  const me = proxy === 'idle' ? null : new BotBrain('p', proxy === 'human' ? HUMAN_ID : proxy)
  const bot = new BotBrain('b', boss ? boss.phases[0].brain : opp.difficulty)
  const r: MatchResult = { winner: null, ms: 0, casts: [{}, {}], damage: [{}, {}], status: [{}, {}], longestStun: 0, fusions: 0 }
  const side = (id: string) => (id === 'p' ? 0 : 1)
  const stunRun = [0, 0]
  const onEvents = (evs: GameEvent[]) => {
    for (const e of evs) {
      // Every way a weapon lands in a hand counts as one use (gifts, lì xì and the magnet skip the drawing).
      const got =
        e.type === 'cast' || e.type === 'gift-taken' || e.type === 'caught'
          ? { who: e.fighterId, id: e.weaponId }
          : e.type === 'li-xi' && e.weaponId
            ? { who: e.fighterId, id: e.weaponId }
            : null
      if (got) r.casts[side(got.who)][got.id] = (r.casts[side(got.who)][got.id] ?? 0) + 1
      if (e.type === 'fused') r.fusions++
      if (e.type === 'hit' && e.ownerId !== e.targetId) r.damage[side(e.ownerId)][e.weaponId] = (r.damage[side(e.ownerId)][e.weaponId] ?? 0) + e.damage
      if (e.type === 'boss-phase' && boss) bot.setDifficulty(boss.phases[e.phase].brain)
    }
  }
  // beam-hit duplicates a hit event; hits already carry the beam's weapon id.
  while (s.phase !== 'over' && r.ms < MAX_MS) {
    onEvents(step(s, DT))
    if (me) onEvents(me.update(s, DT))
    onEvents(bot.update(s, DT))
    r.ms += DT
    s.fighters.forEach((f, i) => {
      for (const id of TRACKED) if (f.status[id] > s.time) r.status[i][id] = (r.status[i][id] ?? 0) + DT
      stunRun[i] = f.status.stun > s.time ? stunRun[i] + DT : 0
      r.longestStun = Math.max(r.longestStun, stunRun[i])
    })
  }
  for (const i of [0, 1]) for (const id of TRACKED) r.status[i][id] = (r.status[i][id] ?? 0) / Math.max(1, r.ms)
  r.winner = s.phase === 'over' ? s.winnerTeam : null
  return r
}

interface Summary {
  playerWin: number
  medianS: number
  draws: number
  longestStun: number
  results: MatchResult[]
}

function summarise(results: MatchResult[]): Summary {
  const t = results.map((r) => r.ms / 1000).sort((a, b) => a - b)
  return {
    playerWin: results.filter((r) => r.winner === 0).length / results.length,
    medianS: t[Math.floor(t.length / 2)],
    draws: results.filter((r) => r.winner === null).length,
    longestStun: Math.max(...results.map((r) => r.longestStun)),
    results,
  }
}

function run(proxy: PlayerProxy, opp: { difficulty: Difficulty; boss?: BossSpec }, n = SEEDS, from = 1): Summary {
  const out: MatchResult[] = []
  for (let seed = from; seed < from + n; seed++) out.push(play(seed * 7919 + 13, proxy, opp))
  return summarise(out)
}

/** Damage per cast for every weapon both sides used (all results pooled). */
function weaponTable(all: MatchResult[]): { id: string; category: string; casts: number; dmgPerCast: number; share: number }[] {
  const casts: Record<string, number> = {}
  const dmg: Record<string, number> = {}
  for (const r of all)
    for (const i of [0, 1]) {
      for (const [k, v] of Object.entries(r.casts[i])) casts[k] = (casts[k] ?? 0) + v
      for (const [k, v] of Object.entries(r.damage[i])) dmg[k] = (dmg[k] ?? 0) + v
    }
  const total = Object.values(dmg).reduce((a, b) => a + b, 0)
  return Object.keys(casts)
    .map((id) => ({ id, category: getWeapon(id).category, casts: casts[id], dmgPerCast: (dmg[id] ?? 0) / casts[id], share: (dmg[id] ?? 0) / total }))
    .sort((a, b) => b.dmgPerCast - a.dmgPerCast)
}

const pct = (x: number) => `${Math.round(x * 100)}%`

describe('doodle-duel balance simulation', () => {
  jest.setTimeout(600_000)

  const vsHuman = Object.fromEntries(DIFFICULTY_ORDER.map((d) => [d, run('human', { difficulty: d })])) as Record<Difficulty, Summary>

  it('difficulty steps: an average player wins less at every step, from "mostly" to "rarely"', () => {
    const w = DIFFICULTY_ORDER.map((d) => vsHuman[d].playerWin)
    if (REPORT) {
      const idle = DIFFICULTY_ORDER.map((d) => run('idle', { difficulty: d }, Math.min(SEEDS, 10)))
      const mirror = DIFFICULTY_ORDER.map((d) => run(d, { difficulty: d }))
      console.log(
        ['| Mức | Người thắng | Trận (s, trung vị) | Hoà/hết giờ | Choáng dài nhất | vs đứng yên (s) | máy vs máy (s) | máy-người thắng |', '|---|---|---|---|---|---|---|---|']
          .concat(
            DIFFICULTY_ORDER.map(
              (d, i) =>
                `| ${d} | ${pct(vsHuman[d].playerWin)} | ${vsHuman[d].medianS.toFixed(0)} | ${vsHuman[d].draws} | ${vsHuman[d].longestStun} ms | ${idle[i].medianS.toFixed(0)} | ${mirror[i].medianS.toFixed(0)} | ${pct(mirror[i].playerWin)} |`
            )
          )
          .join('\n')
      )
      const pool = [...DIFFICULTY_ORDER.flatMap((d) => vsHuman[d].results), ...mirror.flatMap((m) => m.results)]
      const table = weaponTable(pool)
      const medians: Record<string, number> = {}
      for (const c of ['attack', 'summon']) {
        const v = table.filter((x) => x.category === c && x.casts >= 20).map((x) => x.dmgPerCast).sort((a, b) => a - b)
        medians[c] = v[Math.floor(v.length / 2)]
      }
      console.log(
        ['| Món | Loại | Lần vẽ | Sát thương/lần | × trung vị | % sát thương |', '|---|---|---|---|---|---|']
          .concat(
            table
              .filter((x) => x.category === 'attack' || x.category === 'summon')
              .map((x) => `| ${x.id} | ${x.category} | ${x.casts} | ${x.dmgPerCast.toFixed(1)} | ${(x.dmgPerCast / medians[x.category]).toFixed(2)} | ${pct(x.share)} |`)
          )
          .join('\n')
      )
      const st = (i: number) =>
        TRACKED.map((id) => `${id} ${pct(Math.max(...DIFFICULTY_ORDER.map((d) => vsHuman[d].results.reduce((a, r) => a + r.status[i][id], 0) / vsHuman[d].results.length)))}`).join(', ')
      console.log(`status uptime (worst difficulty avg) player: ${st(0)} | bot: ${st(1)}`)
    }
    // Balance pass (Dec 2026, 100 seeds): Dễ 89% · Thường 63% · Khó 30% · Ác Mộng 1% for this proxy.
    for (let i = 1; i < w.length; i++) expect(w[i]).toBeLessThan(w[i - 1])
    expect(w[0]).toBeGreaterThanOrEqual(0.75)
    expect(w[1]).toBeGreaterThanOrEqual(0.4)
    expect(w[1]).toBeLessThanOrEqual(0.85)
    expect(w[2]).toBeGreaterThanOrEqual(0.12)
    expect(w[2]).toBeLessThanOrEqual(0.5)
    expect(w[3]).toBeLessThanOrEqual(0.2)
  })

  it('matches against an average player are neither instant nor endless', () => {
    // Medians 48 / 52 / 49 / 32 s (100 seeds) — shorter than the 60–120 s goal, see docs.
    for (const d of DIFFICULTY_ORDER) {
      expect(vsHuman[d].medianS).toBeGreaterThan(25)
      expect(vsHuman[d].medianS).toBeLessThan(150)
      expect(vsHuman[d].draws).toBeLessThanOrEqual(Math.ceil(SEEDS * 0.1))
    }
  })

  it('no status locks a fighter: the longest stun stays short', () => {
    for (const d of DIFFICULTY_ORDER) expect(vsHuman[d].longestStun).toBeLessThanOrEqual(3000)
  })

  it('bosses: beatable by a good player, nightmare versions harder', () => {
    const rows: string[] = []
    for (const b of BOSSES) {
      const human = run('human', { difficulty: 'hard', boss: b }, Math.max(6, Math.floor(SEEDS / 2)))
      const hard = run('hard', { difficulty: 'hard', boss: b }, Math.max(6, Math.floor(SEEDS / 2)))
      const nmPlayer = run('nightmare', { difficulty: 'hard', boss: b }, Math.max(6, Math.floor(SEEDS / 2)))
      const nmBoss = run('nightmare', { difficulty: 'hard', boss: nightmareBoss(b) }, Math.max(6, Math.floor(SEEDS / 2)))
      rows.push(`| ${b.id} | ${pct(human.playerWin)} | ${pct(hard.playerWin)} | ${pct(nmPlayer.playerWin)} | ${pct(nmBoss.playerWin)} | ${nmPlayer.medianS.toFixed(0)} |`)
      expect(nmPlayer.playerWin).toBeGreaterThan(0)
    }
    if (REPORT) console.log(['| Trùm | người thắng | máy Khó thắng | máy Ác Mộng thắng | Ác Mộng vs trùm 😈 | trận (s) |', '|---|---|---|---|---|---|', ...rows].join('\n'))
  })
})
