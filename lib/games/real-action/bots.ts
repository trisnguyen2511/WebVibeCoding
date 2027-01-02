// Real Action — players without a phone. What one of them would have sent by now, worked out from a seed, the same way
// each time it is asked.
import { countingMs, dice } from './birds'
import { castOf, fishOf, floatAt, LAND_MS, LINES, LOST_MS, windowOf } from './fishing'
import { drops, fruitEnd, packX, WORM_COST } from './fruit'
import { MISS_MS, orders, ordersEnd, packOrder, type Answer } from './orders'
import { packSkip, ropeTurns, skipEnd } from './skip'
import { packTray } from './tray'
import { HANG_MS, packWalk, WIRE_FAST } from './balance'
import { danceOf } from './dance'
import { botLull, packLull } from './lull'
import { ducksOf, duckX, FLY_MS, pondEnd, RELOAD_MS } from './ring'
import { isLoaf, packBlow, songEnd, songOf, type Blown } from './drum'
import { AIR_FROM, PUFF_CM, rubberOf, TIE_MS } from './pump'
import type { GameId, Size } from './games'
import { beats, PULLS, WORTH, type Pull } from './rope'
import { HIDDEN_FROM, STOP_MS } from './tea'
import { AMBER_MS, distance, GRACE_MS, MAX_STEPS, type Change } from './lights'
import type { Cue } from './pots'

export const BOT_NAMES = ['Bông', 'Bột', 'Kẹo'] as const
export const botId = (n: number) => `bot-${n}`

/** 0 clumsy … 1 very hard to beat. Moves towards the people it plays with. */
export const START_SKILL = 0.4
export const SKILL_STEP = 0.12
export const trained = (skill: number, beaten: boolean) => Math.min(0.95, Math.max(0.05, skill + (beaten ? SKILL_STEP : -SKILL_STEP)))

/** `luck` here is what makes the lights and the fish. */
export interface Scene { game: GameId; size: Size; luck: number; goal: number; lamps: readonly Change[]; cue: Cue; birds: number; line: number; round?: number }
export interface Move { turns: number; count: number; ms: number | null }

/** `luck` is another number for every bot and every round; `passed` ms after the start. */
export function botMove(scene: Scene, skill: number, luck: number, passed: number): Move {
  const rnd = dice(luck * 7919 + 11)
  // Good and bad days.
  const form = 0.9 + rnd() * 0.2
  const { goal } = scene
  if (scene.game === 'quan-giay') {
    const speed = (1.5 + skill * 2.3) * form, done = 250 + (goal / speed) * 1000
    return { turns: Math.min(goal, (Math.max(0, passed - 250) / 1000) * speed), count: 0, ms: passed >= done ? done : null }
  }
  if (scene.game === 'den-do') {
    const speed = Math.min(MAX_STEPS - 0.5, (2.2 + skill * 2.2) * form)
    let steps = 0, caught = 0
    scene.lamps.forEach((lamp, i) => {
      const slip = rnd(), wait = 250 + rnd() * 250, brake = rnd()
      if (lamp.light === 'xanh') {
        // Runs on into the amber light for a moment.
        const end = (scene.lamps[i + 1]?.at ?? lamp.at) + AMBER_MS * (0.3 + brake * 0.5)
        steps += (Math.max(0, Math.min(passed, end) - lamp.at - wait) / 1000) * speed
      } else if (lamp.light === 'do' && slip < (1 - skill) * 0.3 && passed > lamp.at + GRACE_MS + 120) caught++
    })
    steps = Math.floor(steps)
    return { turns: steps, count: caught, ms: distance(steps, caught) >= goal ? passed : null }
  }
  if (scene.game === 'nhay-day') {
    const all = ropeTurns(scene.luck, scene.size)
    let trips = 0, n = 0, jumps = 0
    for (const at of all) {
      // Too late, sometimes.
      const slip = rnd() < (1 - skill) * 0.4, up = at + (slip ? 190 : -210 + rnd() * 120)
      if (passed >= up) jumps++
      if (passed < at + 130) break
      n++
      if (slip) trips++
    }
    return { turns: trips, count: packSkip({ n, jumps }), ms: passed >= skipEnd(all) ? skipEnd(all) : null }
  }
  if (scene.game === 'ru-ngu') {
    const { sleep, ms, pace, lean } = botLull(scene.luck, scene.size, skill, luck, passed)
    return { turns: sleep, count: packLull(pace, lean), ms }
  }
  if (scene.game === 'di-day') {
    // Every few seconds the wind may win.
    const speed = Math.min(WIRE_FAST, (0.72 + skill * 0.5) * form), leg = 5200
    let metres = 0, falls = 0, hangs = false
    for (let from = 0; from < passed && metres < goal; from += leg) {
      const here = Math.min(leg, passed - from), slip = rnd() < (1 - skill) * 0.42 * (0.7 + scene.size * 0.3) ? 1500 + rnd() * 1800 : Infinity
      if (here > slip) falls++
      hangs = here > slip && here < slip + HANG_MS
      metres += ((here - Math.min(HANG_MS, Math.max(0, here - slip))) / 1000) * speed
    }
    return { turns: Math.min(goal, metres), count: packWalk({ falls, hangs, tilt: (0.25 + (1 - skill) * 0.4) * Math.sin(passed / 640 + luck) }), ms: metres >= goal ? passed : null }
  }
  if (scene.game === 'nho-dieu') {
    const { moves, from } = danceOf(scene.luck, scene.size, scene.round ?? 0)
    let at = from + 300, n = 0, slips = 0
    for (const _ of moves) {
      at += (1150 - skill * 550) * form * (0.8 + rnd() * 0.4)
      if (rnd() < (1 - skill) * 0.22) { if (passed >= at) slips++; at += 900 }
      if (passed < at) break
      n++
    }
    return { turns: n, count: slips, ms: n >= moves.length ? at : null }
  }
  if (scene.game === 'go-trong') {
    const song = songOf(scene.luck, scene.size), end = songEnd(song)
    let points = 0, streak = 0, told = 0, last: Blown = 'none'
    for (const b of song) {
      const luckily = rnd(), when = b.at + (rnd() - 0.3) * 120
      if (passed < when) break
      if (isLoaf(b)) { const shaken = Math.floor(b.need * Math.min(1, (passed - when) / (b.till - b.at)) * (0.55 + skill * 0.45)); points += (shaken / b.need) * 4; told += shaken; last = 'roll'; continue }
      last = luckily < (1 - skill) * 0.3 ? 'miss' : luckily < (1 - skill) * 0.9 ? 'fair' : 'great'
      points += last === 'great' ? 2 : last === 'fair' ? 1 : 0
      streak = last === 'miss' ? 0 : streak + 1
      told++
    }
    return { turns: points, count: packBlow(told, last, streak), ms: passed >= end ? end : null }
  }
  if (scene.game === 'bom-bong') {
    // Some way into the trembling, and the clumsy ones further than they meant to.
    const { burst, warn } = rubberOf(scene.luck, scene.size, scene.round ?? 0), dare = 0.25 + skill * 0.4 + (rnd() - 0.5) * (1.1 - skill) * 1.5
    const pumps = Math.max(4, Math.ceil((warn + (burst - warn) * dare - AIR_FROM) / PUFF_CM)), pace = 1000 / ((2.6 + skill * 1.6) * form), from = 350 + rnd() * 400
    const done = Math.min(pumps, Math.max(0, Math.floor((passed - from) / pace))), cm = Math.min(burst, AIR_FROM + done * PUFF_CM), over = cm >= burst
    const ms = from + pumps * pace + TIE_MS * 0.5
    return { turns: cm, count: over ? 2 : passed >= ms ? 1 : 0, ms: over || passed >= ms ? Math.min(passed, ms) : null }
  }
  if (scene.game === 'mochi-bao') {
    const all = orders(scene.luck, scene.size)
    let total = 0, n = 0, last: Answer | null = null
    for (const o of all) {
      const slip = rnd() < (1 - skill) * 0.35, took = Math.round(Math.min(o.time - 50, (1250 - skill * 600) * form * (0.8 + rnd() * 0.4))), over = o.at + (o.trap !== slip ? o.time : took)
      if (passed < over) break
      n++
      last = o.trap ? (slip ? 'fooled' : 'held') : slip ? 'late' : 'done'
      total += last === 'held' ? 0 : last === 'done' ? took : MISS_MS
    }
    return { turns: total, count: packOrder({ n, last }), ms: passed >= ordersEnd(all) ? ordersEnd(all) : null }
  }
  if (scene.game === 'bung-pho') {
    // Now and then too hasty, and then a while without a bowl.
    const speed = Math.min(MAX_STEPS - 0.5, (2.2 + skill * 2.1) * form), leg = 4200, lost = 1900
    let walked = 0, spills = 0, waiting = false
    for (let from = 300; from < passed && walked < goal; from += leg) {
      const here = Math.min(leg, passed - from), spill = rnd() < (1 - skill) * 0.4 ? 1200 + rnd() * 1000 : Infinity
      if (here > spill) spills++
      waiting = here > spill && here < spill + lost
      walked += ((here - Math.min(lost, Math.max(0, here - spill))) / 1000) * speed
    }
    const lean = waiting ? 0.1 : 0.45 + 0.25 * Math.sin(passed / 310 + luck)
    return { turns: Math.min(goal, Math.floor(walked)), count: packTray({ spills, waiting, lean }), ms: walked >= goal ? passed : null }
  }
  if (scene.game === 'dap-nieu') {
    const { bees, pot } = scene.cue
    const stung = bees.find(() => rnd() < (1 - skill) * 0.25)
    const ms = stung !== undefined ? stung + 260 + rnd() * 250
      : rnd() < (1 - skill) * 0.12 ? (bees[0] ?? pot) * (0.5 + rnd() * 0.4)
      : pot + 230 + (1 - skill) * 360 * (0.6 + rnd() * 0.8)
    return { turns: 0, count: 0, ms: passed >= ms ? ms : null }
  }
  if (scene.game === 'cau-ca') {
    const line = (name: (typeof LINES)[number]) => LINES.indexOf(name)
    const speed = (1.5 + skill * 2) * form
    for (let at = 0, n = 0, tries = 0; ;) {
      const cast = castOf(scene.luck, scene.size, n, tries), fish = fishOf(scene.luck, scene.size, n)
      const strike = at + cast.bite + 260 + (1 - skill) * 500 * rnd(), asleep = rnd() < (1 - skill) * 0.25
      if (passed < at + cast.bite || (!asleep && passed < strike)) return { turns: n, count: line(floatAt(cast, passed - at)), ms: null }
      if (asleep) {
        const gone = at + cast.bite + windowOf(scene.size)
        if (passed < gone + LOST_MS) return { turns: n, count: line(passed < gone ? 'bite' : 'gone'), ms: null }
        at = gone + LOST_MS
        tries++
        continue
      }
      const up = strike + (fish.turns / speed) * 1000
      if (passed < up) return { turns: n + Math.min(0.99, (passed - strike) / (up - strike)), count: line('reel'), ms: null }
      n++
      tries = 0
      if (n >= goal) return { turns: n, count: line('land'), ms: up }
      if (passed < up + LAND_MS) return { turns: n, count: line('land'), ms: null }
      at = up + LAND_MS
    }
  }
  if (scene.game === 'rot-tra') {
    // Worse when the cloth hides the glass; both sides of the line.
    const err = (rnd() + rnd() - 1) * (4 + (1 - skill) * (scene.size === 2 && scene.line > HIDDEN_FROM ? 34 : 24))
    const level = Math.max(8, scene.line + err), from = 400 + rnd() * 500, pouring = (level / (16 + skill * 8)) * 1000
    const q = Math.min(1, Math.max(0, (passed - from) / pouring))
    return { turns: level * q, count: q > 0 && q < 1 ? 60 : 0, ms: passed >= from + pouring + STOP_MS ? from + pouring + STOP_MS : null }
  }
  if (scene.game === 'nem-vong') {
    const all = ducksOf(scene.luck, scene.size), end = pondEnd(all)
    let hits = 0, throws = 0, free = 500, from = 0, since = 0
    for (const d of all) {
      // Lets it come, then throws ahead of it; no time left: that one swims by.
      const at = Math.max(free, d.at + d.cross * (0.3 + rnd() * 0.2)), good = rnd() < 0.42 + skill * 0.5, off = (rnd() < 0.5 ? -1 : 1) * 0.4
      if (at > d.at + d.cross * 0.8) continue
      const to = Math.min(1, Math.max(-1, (duckX(d, at + FLY_MS) ?? 0) + (good ? 0 : off)))
      if (passed < at) { const q = Math.min(1, Math.max(0, (passed - since) / Math.max(1, (at - since) * 0.8))); from += (to - from) * q * q * (3 - 2 * q); break }
      throws++
      if (good && passed >= at + FLY_MS) hits++
      from = to
      since = at + FLY_MS
      free = at + RELOAD_MS + 250
    }
    return { turns: hits, count: packX(from, throws), ms: passed >= end ? end : null }
  }
  if (scene.game === 'hung-qua') {
    const all = drops(scene.luck, scene.size)
    let lost = 0, from = 0, since = 0
    for (let i = 0; i < all.length; i++) {
      const d = all[i], slip = rnd() < (1 - skill) * (d.worm ? 0.3 : 0.26), side = d.x > 0 ? -1 : 1
      const to = d.worm === slip ? d.x : Math.min(1, Math.max(-1, d.x + side * 0.45))
      if (passed < d.at) {
        // There a little before the fruit is.
        const q = Math.min(1, Math.max(0, (passed - since) / Math.max(1, (d.at - since) * 0.7)))
        return { turns: lost, count: packX(from + (to - from) * q * q * (3 - 2 * q), i), ms: null }
      }
      if (slip) lost += d.worm ? WORM_COST : 1
      from = to
      since = d.at
    }
    return { turns: lost, count: packX(from, all.length), ms: passed >= fruitEnd(all) ? fruitEnd(all) : null }
  }
  if (scene.game === 'keo-co') {
    let power = 0, pulls = 0, last: Pull = 'none'
    for (const beat of beats(scene.size)) {
      const r = rnd(), late = rnd() * 120
      if (beat + late > passed) break
      last = r < 0.25 + skill * 0.6 ? 'clean' : r < 0.65 + skill * 0.3 ? 'soft' : 'miss'
      power += WORTH[last]
      pulls++
    }
    return { turns: power, count: pulls ? (pulls % 8) * 4 + PULLS.indexOf(last) : 0, ms: null }
  }
  const { birds } = scene
  const answer = rnd() < 0.62 + skill * 0.36 ? birds : Math.max(1, birds + (rnd() < 0.5 ? -1 : 1))
  const done = countingMs(birds) * (1.55 - skill * 0.7) * form
  return { turns: 0, count: Math.min(answer, Math.floor((passed / (done * 0.94)) * answer)), ms: passed >= done ? done : null }
}
