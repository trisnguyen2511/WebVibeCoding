// Real Action — words and numbers on the TV, written and glued over the picture.
import { place, roll } from '@/lib/games/real-action/birds'
import { FISH_LIMIT_MS, fishOf } from '@/lib/games/real-action/fishing'
import { tripTitle, crewTitle, gameInfo, scoreText, SIDE_NAMES, TEAM_NAMES, seconds, thickness, WRONG_MS, TEAMS } from '@/lib/games/real-action/games'
import { FALL_STEPS, RUN_LIMIT_MS } from '@/lib/games/real-action/lights'
import { readWalk, WIRE_LIMIT_MS } from '@/lib/games/real-action/balance'
import { PUMP_LIMIT_MS, strain } from '@/lib/games/real-action/pump'
import { TRY_HOPS, TRY_PUMPS, TRY_ROLLS, TRY_STEPS, TRY_SWINGS, TRY_TURNS } from '@/lib/games/real-action/pace'
import { total, type Player, type Show } from '@/lib/games/real-action/show'
import { fruitEnd } from '@/lib/games/real-action/fruit'
import { FLY_MS, pondEnd } from '@/lib/games/real-action/ring'
import { beatAt, pullOf, ROPE_LIMIT_MS, type Pull } from '@/lib/games/real-action/rope'
import { isLoaf, readBlow, type Blown } from '@/lib/games/real-action/drum'
import { readOrder, SPOKEN, type Answer } from '@/lib/games/real-action/orders'
import { KID } from '@/lib/games/real-action/kid'
import { sumoMs } from '@/lib/games/real-action/sumo'
import { GAUGE, LULL_LIMIT_MS, PACE_NAMES, readLull, feelOf } from '@/lib/games/real-action/lull'
import { BEAST_LIMIT_MS, leadOf } from '@/lib/games/real-action/beast'
import { LOOK_MS } from '@/lib/games/real-action/mime'
import { KNOBS } from '@/lib/games/real-action/ship'
import { DRAGON_LIMIT_MS } from '@/lib/games/real-action/dragon'
import { ASKS_EACH, GUEST } from '@/lib/games/real-action/mind'
import { PAPER, PICTURES } from '@/lib/games/real-action/sketch'
import { GHOST_MS, ROOM } from '@/lib/games/real-action/ghosts'
import { FIELD, NET, SOCCER_LIMIT_MS } from '@/lib/games/real-action/soccer'
import { VOLLEY_LIMIT_MS } from '@/lib/games/real-action/volley'
import { DROP_MS, TOWER_MS } from '@/lib/games/real-action/tower'
import { flowers } from '@/lib/games/real-action/raft'
import { readTray, TRAY_LIMIT_MS } from '@/lib/games/real-action/tray'
import { TEA_LIMIT_MS } from '@/lib/games/real-action/tea'
import { hand, title as titleFont } from './fonts'
import { band, canal, attic, parlour, pitch, beach, cabin, cave, den, gig, site, squad, table, theatre, yardOf, danceStep, duckPond, nursery, stand, bombers, amountOf, answerKnown, called, calmly, clamp, court, orderOf, yard, wires, pumps, FACES, fair, field, fishOn, groundOf, isTall, lineOf, measured, MOCHI, oops, orchard, panels, pond, pop, road, row, RUN_KNOWN_MS, skyBox, teaTable, tier, WHISTLE, type Box, type View } from './look'
import { box, deep, hash, INK, mix, oval, vivid, wax, type Crayon } from './mochi/crayon'
import { icon } from './mochi/friends'
import { heart, planet } from './mochi/crew'
import { crown, fish, sign, twinkle } from './mochi/things'

const GOOD = '#4DB868'
const BAD = '#F2645A'
const GOLD = '#FFB52E'
const CORAL = '#FF8F7C'
const GREY = '#9C93A8'
const SOFT = '#75667A'
/** Under words that say "done". */
const DONE = '#CDEFC6'

let digits = ''
/** Numbers keep the app's mono font. */
function font(mono: boolean, size: number) {
  if (!digits) digits = `${getComputedStyle(document.body).getPropertyValue('--font-jetbrains-mono').trim() || 'monospace'}, monospace`
  return `700 ${Math.round(size)}px ${mono ? digits : `${hand.style.fontFamily}, sans-serif`}`
}

interface Style { size: number; colour?: string; /** With a white rim it reads on any picture. */ edge?: boolean; mono?: boolean; align?: CanvasTextAlign; max?: number; alpha?: number; scale?: number }
/** Plain handwriting, centred on y. */
export function text(pen: Crayon, s: string, x: number, y: number, o: Style) {
  const ctx = pen.c, k = o.scale ?? 1
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha *= o.alpha ?? 1
  ctx.font = font(o.mono === true, o.size)
  ctx.textAlign = o.align ?? 'center'
  ctx.textBaseline = 'middle'
  const wide = o.max ? ctx.measureText(s).width : 0, fit = o.max && wide > o.max ? o.max / wide : 1
  ctx.scale(k * fit, k * fit)
  if (o.edge) { ctx.lineJoin = 'round'; ctx.lineWidth = o.size * 0.26; ctx.strokeStyle = '#FFFFFF'; ctx.strokeText(s, 0, 0) }
  ctx.fillStyle = o.colour ?? INK
  ctx.fillText(s, 0, 0)
  ctx.restore()
}

interface Loud { size: number; colour: string; max?: number; alpha?: number; scale?: number; mono?: boolean }
/** Big coloured letters, each a little askew, cut out like a sticker. */
function shout(pen: Crayon, words: string, x: number, y: number, o: Loud) {
  const ctx = pen.c, s = words.normalize('NFC'), size = Math.round(o.size), face = o.mono ? font(true, size) : `800 ${size}px ${titleFont.style.fontFamily}, sans-serif`
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha *= o.alpha ?? 1
  ctx.font = face
  const wides = Array.from(s).map((l) => ctx.measureText(l).width), all = wides.reduce((a, b) => a + b, 0), half = all / 2 + size * 0.3
  const k = (o.scale ?? 1) * (o.max && half * 2 > o.max ? o.max / (half * 2) : 1)
  ctx.scale(k, k)
  // Gold pressed harder would be brown.
  const colour = o.colour === GOLD ? '#F59700' : deep(vivid(o.colour))
  pen.baked(`w${s}${size}`, o.colour, [-half, -size * 0.95, half, size * 0.95], () => {
    const { c } = pen
    c.font = face
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
    // A white rim, then the letter, written with one crayon.
    for (const pass of [0, 1]) {
      let at = -all / 2
      Array.from(s).forEach((l, i) => {
        c.save()
        c.translate(at + wides[i] / 2, (hash(i * 5 + s.length) - 0.5) * size * 0.1)
        c.rotate((hash(i * 7 + 3) - 0.5) * 0.13)
        if (pass === 0) { c.strokeStyle = '#FFFFFF'; c.lineWidth = size * 0.36; c.strokeText(l, 0, 0) }
        else { c.fillStyle = wax(colour); c.fillText(l, 0, 0) }
        c.restore()
        at += wides[i]
      })
    }
  })
  ctx.restore()
}

/** A card of paper with a crayon line around it. */
/** With the mark of the team, when there are teams. */
const named = (p: Player) => (p.team === null ? p.name : `${TEAMS[p.team].mark} ${p.name}`)
function plate(pen: Crayon, x: number, y: number, w: number, h: number, fill = '#FFFFFF') {
  const W = Math.round(w), H = Math.round(h), { c } = pen
  c.save()
  c.translate(x, y)
  pen.baked(`p${W}x${H}`, fill, [-8, -8, W + 8, H + 8], () => pen.shape(box(0, 0, W, H, Math.min(26, H * 0.4)), fill, clamp(H * 0.06, 4, 7), 2))
  c.restore()
}
/** Words on a card, as wide as they need; `at` between the edges of the screen. */
function label(pen: Crayon, s: string, x: number, y: number, size: number, fill = '#FFFFFF', edges?: readonly [number, number], max = Infinity) {
  pen.c.font = font(false, size)
  const wide = Math.min(Math.ceil((pen.c.measureText(s).width + size) / 8) * 8, max), at = edges ? clamp(x, edges[0] + wide / 2 + 10, edges[1] - wide / 2 - 10) : x
  plate(pen, at - wide / 2, y - size * 0.8, wide, size * 1.6, fill)
  text(pen, s, at, y + size * 0.04, { size, max: wide - size * 0.5 })
}

function tick(pen: Crayon, x: number, y: number, r: number, ok: boolean) {
  const { c } = pen
  c.save()
  c.translate(x, y)
  pen.spot(`tick${ok}`, r / 50, [-70, -70, 70, 70], () => {
    pen.shape(oval(0, 0, 56, 54), ok ? '#9BDC94' : '#FF9C94', 8, 3)
    if (ok) pen.line([[-26, 2], [-8, 22], [28, -20]], 14, '#FFFFFF', 1)
    else { pen.line([[-20, -20], [0, 0], [20, 20]], 14, '#FFFFFF', 1); pen.line([[20, -20], [0, 0], [-20, 20]], 14, '#FFFFFF', 1) }
  })
  c.restore()
}

function nameTag(pen: Crayon, p: Player, b: Box, k: number) {
  const size = 40 * k
  pen.c.font = font(false, size)
  const w = Math.min(pen.c.measureText(named(p)).width + 120 * k, b.w - 30)
  plate(pen, b.x + 24 * k, b.y + 24 * k, w, 80 * k)
  icon(pen, p.face, b.x + 66 * k, b.y + 62 * k, 32 * k)
  text(pen, named(p), b.x + 108 * k, b.y + 66 * k, { size, align: 'left', max: w - 100 * k })
}

const scaleOf = (b: Box) => Math.min(1, b.w / 700, b.h / 620)

/** 3, 2, 1, and the shout that starts it. */
function countdown(pen: Crayon, show: Show, now: number, at: { x: number; y: number }, k: number, max = Infinity) {
  const left = show.startAt - now
  // Nobody had to show the move: then at least say what is coming.
  if (show.phase === 'count' && left > 3300 && show.round === 0) shout(pen, gameInfo(show.game).name, at.x, at.y, { size: 150 * k, colour: CORAL, scale: pop((now - show.since) / 260), max })
  if (show.phase === 'count' && left < 3000) {
    const n = Math.max(1, Math.ceil(left / 1000))
    const t = 1 - (left / 1000 - (n - 1))
    shout(pen, String(n), at.x, at.y, { size: 260 * k, colour: [CORAL, GOLD, GOOD][3 - n] ?? CORAL, mono: true, scale: pop(t * 4), alpha: clamp((1 - t) * 4) })
  } else if (show.phase === 'play' && now - show.startAt < 900) {
    const t = (now - show.startAt) / 900
    shout(pen, gameInfo(show.game).go, at.x, at.y, { size: 180 * k, colour: GOOD, scale: pop(t * 5), alpha: clamp((1 - t) * 4), max })
  }
}

function paperHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers
  panels(racers.length, view).forEach((b, i) => {
    const p = racers[i]
    const k = scaleOf(b)
    const mid = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
    nameTag(pen, p, b, k)
    if (!show.here(p)) text(pen, 'Mất kết nối, đang chờ…', mid.x, b.y + 140 * k, { size: 34 * k, edge: true })
    if (show.phase === 'try') {
      const w = Math.min(b.w - 40, 560 * k), h = 150 * k
      const x = mid.x - w / 2, y = b.y + b.h - h - 30 * k
      plate(pen, x, y, w, h)
      if (p.ready) {
        tick(pen, x + 84 * k, y + h / 2, 44 * k, true)
        text(pen, 'Xong! Chờ bạn nhé', x + 150 * k, y + h / 2, { size: 42 * k, align: 'left', max: w - 170 * k })
      } else {
        const { c } = pen, r = 44 * k, done = clamp(p.shown / TRY_TURNS)
        c.beginPath(); c.arc(x + 84 * k, y + h / 2, r, 0, 7); c.lineWidth = 16 * k; c.strokeStyle = '#EBE4EC'; c.stroke()
        if (done > 0.01) { c.beginPath(); c.arc(x + 84 * k, y + h / 2, r, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2); pen.rub(18 * k, CORAL) }
        text(pen, p.shaky ? 'Xoay tròn nhé, đừng lắc' : 'Xoay tròn tay thử 3 vòng', x + 156 * k, y + h * 0.36, { size: 40 * k, align: 'left', max: w - 175 * k })
        text(pen, 'Nắm thật chắc điện thoại', x + 156 * k, y + h * 0.7, { size: 32 * k, align: 'left', colour: SOFT, max: w - 175 * k })
      }
    }
    countdown(pen, show, now, mid, k, b.w - 30)
    if (show.phase === 'play' && p.shaky) shout(pen, 'Xoay tròn, đừng lắc!', mid.x, b.y + b.h - 90 * k, { size: 60 * k, colour: BAD, max: b.w - 40 })
    if (show.phase === 'reveal') {
      const t = (now - show.since) / 1000
      if (t < WHISTLE.ruler) shout(pen, 'HẾT GIỜ!', mid.x, mid.y, { size: 150 * k, colour: CORAL, scale: pop(t * 4), max: b.w - 30 })
      if (t > WHISTLE.touch) {
        const sure = t > WHISTLE.known
        const final = thickness(p.turns, show.goal)
        const mm = sure ? final : Math.floor(final * measured(show, now) * 10) / 10
        const w = 330 * k, h = 120 * k, x = b.x + b.w - w - 26 * k, y = b.y + (b.w < 720 ? 120 : 26) * k
        plate(pen, x, y, w, h)
        text(pen, `${mm.toFixed(1)} mm`, x + w / 2, y + h / 2 + 4 * k, { size: 64 * k, mono: true, colour: sure ? '#D8453B' : INK })
      }
      if (t > WHISTLE.result) {
        const s = pop((t - WHISTLE.result) * 2.5)
        shout(pen, racers.length > 1 ? `Hạng ${p.rank}` : p.ms !== null ? `${seconds(p.ms)} giây` : 'Hết giờ', mid.x, b.y + b.h - 120 * k, { size: (p.rank === 1 ? 130 : 96) * k, colour: p.rank === 1 ? GOLD : GREY, scale: s, max: b.w - 30 })
      }
    }
  })
  // Lines between the players.
  const n = racers.length, { c } = pen, cut = (x: number, y: number, x2: number, y2: number) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.lineWidth = 16; c.strokeStyle = '#FFFFFF'; c.stroke(); pen.rub(6, INK) }
  for (let i = 1; i < n && n < 4; i++) { if (isTall(view)) cut(0, (view.h / n) * i, view.w, (view.h / n) * i); else cut((view.w / n) * i, 0, (view.w / n) * i, view.h) }
  if (n === 4) { cut(view.w / 2, 0, view.w / 2, view.h); cut(0, view.h / 2, view.w, view.h / 2) }
  const left = show.phase === 'play' ? Math.ceil((60000 - (now - show.startAt)) / 1000) : 99
  if (left <= 10) shout(pen, String(left), view.w / 2, 80, { size: 110, mono: true, colour: BAD })
}

const LAMPS = [['do', '#FF7B72', 'ĐỨNG IM!', BAD], ['vang', '#FFC94D', 'SẮP ĐỎ!', GOLD], ['xanh', '#7BD088', 'CHẠY!', GOOD]] as const

/** Three sweets in a box; the one that counts has a face. */
function lamps(pen: Crayon, x: number, y: number, k: number, on: string) {
  const { c } = pen
  c.save()
  c.translate(x, y)
  pen.spot(`lamps${on}`, k, [-215, -90, 215, 90], () => {
    const { c } = pen
    pen.shape(box(-196, -72, 392, 144, 48), '#FFFDF6', 9)
    LAMPS.forEach(([id, colour], i) => {
      const at = (i - 1) * 122, lit = id === on
      if (lit) { c.fillStyle = `${colour}66`; c.beginPath(); c.arc(at, 0, 68, 0, 7); c.fill() }
      pen.shape(oval(at, 0, 48, 48), lit ? colour : '#E7DFE0', 8)
      if (!lit) return
      for (const s of [-1, 1]) { if (id === 'do') pen.line([[at + s * 24, -16], [at + s * 9, -7]], 7); else { c.fillStyle = INK; c.beginPath(); c.arc(at + s * 16, -6, 5.5, 0, 7); c.fill() } }
      pen.line(id === 'xanh' ? [[at - 13, 12], [at, 22], [at + 13, 12]] : id === 'do' ? [[at - 13, 20], [at, 11], [at + 13, 20]] : [[at - 9, 15], [at + 9, 15]], 7)
    })
  })
  c.restore()
}

function runHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers
  const tall = isTall(view)
  const way = road(racers.length, view)
  const mid = { x: view.w / 2, y: view.h / 2 }
  const trying = show.phase === 'try', over = show.phase === 'reveal', known = over && now - show.since > RUN_KNOWN_MS, soup = show.game === 'bung-pho'
  racers.forEach((p, i) => {
    const { x, y, scale } = way.spot(i, trying ? 0 : p.shown / show.goal)
    const size = clamp(46 * (scale + 0.35), 30, 42), k = scale * MOCHI
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_STEPS}`) : ''
    // Beside the runner, in the lane: behind it, or in front while there is none.
    const words = note ? `${named(p)} · ${note}` : named(p), behind = x - 130 * k > 250, ahead = (soup ? 250 : 130) * k
    pen.c.font = font(false, size)
    const half = (pen.c.measureText(words).width + size) / 2, high = y - 120 * k
    const beside = (half: number) => (behind ? x - 130 * k - half : x + ahead + half)
    if (known && racers.length > 1) shout(pen, `Hạng ${p.rank}`, beside(size * 2.8), high, { size: size * 1.5, colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350) })
    else if (oops(p, show, now)) shout(pen, soup ? 'Đổ rồi!' : 'Bị bắt!', beside(size * 2.8), high, { size: size * 1.5, colour: BAD, scale: pop((now - p.caughtAt) / 250) })
    else label(pen, words, beside(half), high, size, p.ready && trying ? DONE : '#FFFFFF')
  })
  if (trying) {
    shout(pen, soup ? 'Để máy nằm phẳng, bước tại chỗ 6 bước' : 'Chạy tại chỗ thử 6 bước', mid.x, 84, { size: 76, colour: soup ? CORAL : GOOD, max: view.w - 60 })
    text(pen, soup ? 'Nghiêng là đổ, đổ là đứng chờ tô khác' : `Đèn đỏ mà nhúc nhích là lùi ${FALL_STEPS} bước`, mid.x, 168, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (over) {
    const first = racers.filter((p) => p.rank === 1)
    const title = racers.every((p) => p.ms === null) ? 'Hết giờ!' : first.length === 1 ? `${first[0].name} ${soup ? 'bưng tới rồi!' : 'về đích!'}` : soup ? 'Cùng bưng tới!' : 'Cùng về đích!'
    shout(pen, title, mid.x, tall ? 230 : 130, { size: 130, colour: GOLD, scale: pop((now - show.since) / 300), max: view.w - 80 })
    return
  }
  if (soup) {
    if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, { x: mid.x, y: tall ? 250 : 190 }, 0.9, view.w - 40)
    const left = show.phase === 'play' ? Math.ceil((TRAY_LIMIT_MS - (now - show.startAt)) / 1000) : 99
    if (left <= 10) shout(pen, String(left), view.w - 90, 96, { size: 100, mono: true, colour: BAD })
    return
  }
  // The lights, as large as they can be: this is what everybody watches.
  const lamp = show.phase === 'play' ? show.light : null
  lamps(pen, mid.x - (tall ? 0 : 400), 104, (tall ? 1.15 : 1) * (lamp && !calmly() ? 1 + Math.max(0, 0.1 - (now - show.startAt - lamp.at) / 3000) : 1), lamp?.light ?? '')
  const word = LAMPS.find(([light]) => light === lamp?.light)
  if (word && lamp) shout(pen, word[2], tall ? mid.x : mid.x + 210, tall ? 270 : 104, { size: 132, colour: word[3], scale: pop((now - show.startAt - lamp.at) / 180) })
  if (show.phase === 'count') countdown(pen, show, now, mid, 1)
  const left = show.phase === 'play' ? Math.ceil((RUN_LIMIT_MS - (now - show.startAt)) / 1000) : 99
  if (left <= 10) shout(pen, String(left), view.w - 90, 96, { size: 100, mono: true, colour: BAD })
}

function potHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), way = fair(racers.length, view), trying = show.phase === 'try'
  const mid = { x: view.w / 2, y: view.h / 2 }
  racers.forEach((p, i) => {
    const { x, y, scale } = way.spot(i)
    const size = clamp(50 * scale, 30, 46), under = y + size * 1.1
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_SWINGS}`) : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, under, size, p.ready && trying ? DONE : '#FFFFFF', undefined, view.w / racers.length - 12)
    if (!p.blow || trying || show.phase === 'count') return
    const since = now - (p.ms === null ? show.since : show.startAt + p.ms)
    const said = { hit: p.ms === null ? '' : `${seconds((p.ms - show.cue.pot) * (p.kid ? KID.time : 1))}s`, early: 'Sớm quá!', bee: 'Ui da, ong!', asleep: 'Ngủ quên!' }[p.blow]
    if (said) shout(pen, said, x + 30 * scale, y - 610 * scale, { size: clamp(104 * scale, 50, 104), colour: p.blow === 'hit' ? GOOD : BAD, mono: p.blow === 'hit', scale: pop(since / 260), max: view.w / racers.length - 16 })
  })
  if (trying) {
    shout(pen, 'Vung tay thử 2 lần', mid.x, 62, { size: 68, colour: CORAL, max: view.w - 60 })
    text(pen, 'Niêu hiện ra thì đập, tổ ong thì nhịn', mid.x, 134, { size: 40, edge: true, max: view.w - 60 })
    return
  }
  label(pen, `Hiệp ${show.round + 1}/${show.rounds}`, tall ? mid.x : 170, 72, 46)
  if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, mid, tall ? 0.7 : 0.9, view.w - 40)
}

/** A fish has a name as soon as it is out of the water. */
const FISH = ['Cá vàng!', 'Cá rô!', 'Cá nóc!', 'Cá chép!'] as const
function fishHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { scale, water, spot } = pond(racers.length, view), trying = show.phase === 'try'
  const mid = { x: view.w / 2, y: view.h / 2 }, wide = view.w / racers.length, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  racers.forEach((p, i) => {
    const { y, float } = spot(i), middle = wide * (i + 0.5), line = lineOf(p), size = clamp(50 * scale, 28, 42)
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : p.turns < 1 ? 'giật cần!' : `quay ${Math.floor(p.turns - 1)}/${TRY_TURNS}`) : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), middle, view.h - 46, size, p.ready && trying ? DONE : '#FFFFFF', undefined, wide - 12)
    if (trying) return
    // One place for every fish there is to catch.
    const goal = show.goal, step = Math.min(110, (wide - 20) / goal), got = Math.floor(p.turns)
    for (let n = 0; n < goal; n++) {
      const fx = middle + (n - (goal - 1) / 2) * step, fy = view.h - 130
      pen.c.save(); pen.c.translate(fx, fy); pen.c.globalAlpha = n < got ? 1 : 0.5
      if (n < got) fish(pen, fishOf(show.luck, show.size, n).kind, step / 150, 0)
      else { pen.c.beginPath(); pen.c.ellipse(0, 0, step * 0.36, step * 0.24, 0, 0, 7); pen.c.fillStyle = '#FFFFFF'; pen.c.fill(); pen.c.lineWidth = 4; pen.c.strokeStyle = INK; pen.c.stroke() }
      pen.c.restore()
    }
    const low = water + (view.h - water) * 0.34
    if (known) { if (racers.length > 1) shout(pen, `Hạng ${p.rank}`, middle, low, { size: clamp(120 * scale, 54, 110), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: wide - 16 }); return }
    if (show.phase !== 'play') return
    const big = clamp(120 * scale, 54, 110), beat = calmly() ? 1 : 1 + Math.abs(Math.sin(now / 90)) * 0.1
    const say = (s: string, colour: string, k = 1) => shout(pen, s, middle, y - 470 * scale, { size: big, colour, scale: k, max: wide - 16 })
    if (line === 'bite') say('GIẬT!', BAD, beat)
    else if (line === 'reel') {
      say('QUAY!', GOLD, beat)
      const w = Math.min(260 * scale + 60, wide - 40), at = { x: clamp(float.x - w / 2, wide * i + 10, wide * (i + 1) - w - 10), y: float.y + 110 * scale }
      plate(pen, at.x, at.y, w, 34)
      pen.c.fillStyle = GOOD; pen.c.fillRect(at.x + 8, at.y + 9, (w - 16) * clamp(p.shown - Math.floor(p.turns)), 16)
    } else if (line === 'early') say('Sớm quá!', BAD)
    else if (line === 'gone') say('Cá chạy mất!', GREY)
    else if (line === 'land') shout(pen, FISH[fishOn(p, show).kind], middle, low, { size: big, colour: GOOD, scale: pop((now - p.caughtAt) / 300), max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Giật cần một cái, rồi xoay tay 3 vòng', mid.x, 70, { size: 72, colour: CORAL, max: view.w - 60 })
    text(pen, 'Phao nhấp nhô là cá rỉa thôi, phao chìm hẳn mới giật', mid.x, 146, { size: 40, edge: true, max: view.w - 60 })
    return
  }
  if (known) {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, racers.every((p) => p.ms === null) ? 'Hết giờ!' : first.length === 1 ? `${first[0].name} đủ cá rồi!` : 'Cùng đủ cá!', mid.x, tall ? 150 : 84, { size: 112, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, { x: mid.x, y: water + (view.h - water) * 0.3 }, 0.8, view.w - 40)
  const left = show.phase === 'play' ? Math.ceil((FISH_LIMIT_MS - (now - show.startAt)) / 1000) : 99
  if (left <= 10) shout(pen, String(left), view.w - 90, 90, { size: 100, mono: true, colour: BAD })
}

function teaHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { scale, spot } = teaTable(racers.length, view), trying = show.phase === 'try', shown = show.phase === 'reveal'
  const mid = { x: view.w / 2, y: view.h / 2 }, wide = view.w / racers.length
  racers.forEach((p, i) => {
    const { c, glass, spout } = spot(i), size = clamp(50 * scale, 28, 44)
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : p.turns < 1 ? 'nghiêng máy' : 'dựng lại') : show.phase === 'play' && p.ms !== null ? 'xong!' : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), c, glass.foot + size * 1.9, size, note === 'xong!' ? DONE : '#FFFFFF', undefined, wide - 12)
    const since = now - show.since - 500
    if (!shown || since < 0) return
    const off = p.times[show.round] ?? 0
    shout(pen, p.turns > 100 ? 'Tràn rồi!' : off === 0 ? 'Trúng vạch!' : `lệch ${off} ml`, c, spout.y - 150 * scale, { size: clamp(92 * scale, 44, 88), colour: p.right ? GOOD : p.turns > 100 ? BAD : GREY, scale: pop(since / 260), max: wide - 16 })
    if (show.round) text(pen, `cả thảy ${total(p)} ml`, c, glass.foot + size * 3.4, { size: size * 0.78, max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Nghiêng máy rót thử, rồi dựng thẳng lại', mid.x, 70, { size: 72, colour: CORAL, max: view.w - 60 })
    text(pen, 'Nghiêng càng nhiều trà chảy càng nhanh. Dừng đúng vạch đỏ', mid.x, 146, { size: 40, edge: true, max: view.w - 60 })
    return
  }
  label(pen, `Ly ${show.round + 1}/${show.rounds}`, mid.x, 64, 46)
  if (show.size === 2 && show.phase === 'play') text(pen, 'Khăn che ly rồi, đoán cho chuẩn nhé', mid.x, 134, { size: 38, edge: true, max: view.w - 60 })
  if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, { x: mid.x, y: view.h * 0.3 }, tall ? 0.7 : 0.8, view.w - 40)
  const left = show.phase === 'play' ? Math.ceil((TEA_LIMIT_MS - (now - show.startAt)) / 1000) : 99
  if (left <= 5 && left > 0) shout(pen, String(left), view.w - 90, 90, { size: 100, mono: true, colour: BAD })
}

function fruitHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, wide, range, y, lane } = orchard(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play'
  const mid = { x: view.w / 2, y: view.h / 2 }, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, passed = now - show.startAt
  racers.forEach((p, i) => {
    const c = lane(i), size = clamp(50 * scale, 28, 42)
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : p.turns < 1 ? 'nghiêng trái' : 'nghiêng phải') : show.phase === 'count' ? '' : p.turns ? `rớt ${p.turns}` : 'chưa rớt'
    label(pen, note ? `${named(p)} · ${note}` : named(p), c, ground + size * 1.5, size, p.ready && trying ? DONE : '#FFFFFF', undefined, wide - 12)
    if (known) { if (racers.length > 1) shout(pen, `Hạng ${p.rank}`, c, y - 70 * scale, { size: clamp(110 * scale, 46, 90), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: wide - 16 }); return }
    const fresh = now - p.caughtAt
    if (!playing || !p.caughtAt || fresh > 700) return
    const last = show.fruit[p.missed[p.missed.length - 1]]
    shout(pen, last?.worm ? 'Ui, sâu!' : 'Rớt!', c + p.slide * range, y - 90 * scale - (calmly() ? 0 : fresh * 0.05), { size: clamp(84 * scale, 40, 72), colour: BAD, scale: pop(fresh / 200), max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Nghiêng máy sang trái, rồi sang phải', mid.x, 250, { size: 72, colour: CORAL, max: view.w - 60 })
    text(pen, show.size ? 'Hứng quả thôi, sâu rơi thì né ra' : 'Quả rơi đâu thì chạy tới đó', mid.x, 326, { size: 40, edge: true, max: view.w - 60 })
    return
  }
  if (known) {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, racers.length === 1 ? 'Xong rồi!' : first.length < racers.length ? `${first.map((p) => p.name).join(' và ')} hứng giỏi nhất!` : 'Ngang tài nhau!', mid.x, tall ? 230 : 190, { size: 108, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || passed < 900) countdown(pen, show, now, { x: mid.x, y: view.h * 0.36 }, tall ? 0.7 : 0.9, view.w - 40)
  const left = playing ? Math.ceil((fruitEnd(show.fruit) - passed) / 1000) : 99
  if (left <= 10 && left > 0) shout(pen, String(left), view.w - 90, 100, { size: 100, mono: true, colour: BAD })
}

function sumoHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, arena } = show, tall = isTall(view), g = stand(view), trying = show.phase === 'try', playing = show.phase === 'play', ms = now - show.startAt, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const mid = view.w / 2, wide = view.w / racers.length, size = tall ? 36 : 42, high = tall ? 190 : 90
  racers.forEach((p, i) => {
    const b = arena?.ball(p.id)
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_ROLLS}`) : show.phase === 'count' ? '' : tall ? `văng ${b?.falls ?? 0}` : `văng ${b?.falls ?? 0} · húc ${b?.knocks ?? 0}`
    label(pen, note ? `${named(p)} · ${note}` : named(p), wide * (i + 0.5), view.h - size * 1.1, size, trying && p.ready ? DONE : '#FFFFFF', undefined, wide - 12)
    if (known && racers.length > 1) { const s = g.line(i, racers.length); shout(pen, `Hạng ${p.rank}`, s.x, s.y - 375 * s.k, { size: tall ? 54 : 74, colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: s.room - 16 }) }
    if (playing && b && b.out !== null && ms - b.out < 1100) { const s = g.at(b.x, b.y), by = racers.find((q) => q.id === b.by && b.out !== null && b.out - b.byAt < 2500); shout(pen, by ? `${by.name} húc văng ${p.name}!` : 'Văng!', clamp(s.x, 300, view.w - 300), clamp(s.y - g.ball, 220, view.h - 200), { size: 64, colour: BAD, scale: pop((ms - b.out) / 200), max: 560 }) }
  })
  if (trying) {
    shout(pen, 'Nghiêng thử đủ 4 phía: trái, phải, tới, lui', mid, high, { size: 74, colour: CORAL, max: view.w - 60 })
    text(pen, 'Chúi máy ra trước để lăn lên, ngả về mình để lăn xuống', mid, high + 74, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (known) {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, first.length < racers.length || racers.length === 1 ? `${first.map((p) => p.name).join(' và ')} trụ vững nhất!` : 'Ngang tài nhau!', mid, high, { size: 104, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: tall ? 260 : 150 }, tall ? 0.7 : 0.8, view.w - 40)
  const left = playing ? Math.ceil((sumoMs(show.size) - ms) / 1000) : 99
  if (left > 0 && left < 99 && ms > 900) shout(pen, String(left), view.w - 90, 100, { size: 100, mono: true, colour: left <= 10 ? BAD : GREY })
}

/** The needle has to stay in the green; further right is harder. */
function lullGauge(pen: Crayon, x: number, y: number, w: number, h: number, pace: number, { mid, room }: { mid: number; room: number }, good: boolean) {
  const { c } = pen, at = (v: number) => x - w / 2 + clamp(v / GAUGE) * w
  plate(pen, x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16)
  c.fillStyle = '#F4D9D4'; c.fillRect(x - w / 2, y - h / 2, w, h)
  c.fillStyle = good ? '#3FBF5B' : '#9ADBA4'; c.fillRect(at(mid - room), y - h / 2, at(mid + room) - at(mid - room), h)
  const n = at(pace)
  c.fillStyle = c.strokeStyle = INK; c.lineWidth = 9; c.lineCap = c.lineJoin = 'round'
  c.beginPath(); c.moveTo(n, y - h / 2 - 2); c.lineTo(n, y + h / 2 + 2); c.stroke()
  c.beginPath(); c.moveTo(n, y - h / 2 + 2); c.lineTo(n - 15, y - h / 2 - 24); c.lineTo(n + 15, y - h / 2 - 24); c.closePath(); c.fill(); c.stroke()
}
function lullHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), g = nursery(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const mid = view.w / 2, size = clamp(44 * g.scale, 30, 42), high = tall ? 190 : 84
  racers.forEach((p, i) => {
    const x = g.lane(i), { pace } = readLull(p.count), want = show.wantOf(p), feel = feelOf(pace, want), done = p.ms !== null || (trying && p.ready)
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor((p.turns / 2) * 100)}%`) : show.phase === 'count' ? '' : p.ms !== null ? 'bé ngủ rồi' : `ngủ ${Math.floor(p.turns)}%`
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, Math.min(view.h - size, g.ground + 62 * g.scale + size * 1.1), size, done ? DONE : '#FFFFFF', undefined, g.wide - 12)
    if (known) { if (racers.length > 1) shout(pen, `Hạng ${p.rank}`, x, g.gauge.y - 60 * g.scale, { size: clamp(100 * g.scale, 46, 84), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: g.wide - 16 }); return }
    if ((!playing && !trying) || done) return
    lullGauge(pen, x, g.gauge.y, g.gauge.w, g.gauge.h, pace, want, feel === 'good')
    const words = feel === 'cry' ? 'Oa oa! Nhẹ thôi!' : feel === 'hard' ? 'Nhẹ tay lại' : feel === 'soft' ? (pace < 0.25 ? 'Đung đưa đi!' : 'Mạnh thêm chút') : `Đúng rồi, ${PACE_NAMES[want.pace]}`
    text(pen, words, x, g.gauge.y + g.gauge.h / 2 + 46, { size: clamp(44 * g.scale, 30, 42), edge: true, colour: feel === 'cry' ? BAD : INK, max: g.wide - 20 })
  })
  if (trying) {
    shout(pen, 'Đung đưa máy qua lại như đưa nôi', mid, high, { size: 78, colour: CORAL, max: view.w - 60 })
    text(pen, 'Giữ kim trong vùng xanh. Mạnh tay quá là bé khóc', mid, high + 76, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (show.phase === 'reveal') {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, racers.every((p) => p.ms === null) ? 'Hết giờ, bé chưa chịu ngủ!' : first.length === 1 ? `${first[0].name} ru mát tay nhất!` : 'Ru giỏi như nhau!', mid, high, { size: 104, colour: GOLD, scale: pop((now - show.since) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, { x: mid, y: tall ? 260 : 140 }, 0.8, view.w - 40)
  const left = playing ? Math.ceil((LULL_LIMIT_MS - (now - show.startAt)) / 1000) : 99
  if (left <= 10) shout(pen, String(left), view.w - 90, 96, { size: 100, mono: true, colour: BAD })
}

/** What the whole crew has done. */
export const crewText = (show: Show) => { const { raft, keep, beast, tower, saw, platter, ship, mime, maze, ghosts, band, sketch, mind } = show; return mind ? `Trùng ý ${mind.same} lần, được ${mind.hearts} tim` : sketch ? (sketch.done.length ? `Vẽ xong ${sketch.done.length} bức, được ${sketch.hearts} tim` : 'Bức đầu tiên còn dang dở') : band ? `Đúng nhịp ${Math.round(band.score * 100)}%, liền mạch nhất ${band.longest} nốt` : ghosts ? `Bắt được ${ghosts.count} con ma${ghosts.frights ? `, làm dơi giật mình ${ghosts.frights} lần` : ghosts.fled ? `, ${ghosts.fled} con trốn mất` : ', không con nào thoát'}` : maze ? `Ra khỏi ${maze.found} mê cung, ${maze.falls ? `lọt hố ${maze.falls} lần` : 'không lọt hố lần nào'}` : mime ? `Đoán ra ${mime.words} từ${mime.missed ? `, chịu thua ${mime.missed} từ` : ', không trượt từ nào'}` : ship ? `Xong ${ship.done} việc, ${ship.wrong + ship.late ? `trật ${ship.wrong + ship.late} lần` : 'không trật lần nào'}` : saw ? `Cưa được ${saw.logs.toFixed(1)} khúc gỗ, liền mạch nhất ${saw.longest} nhịp` : platter ? `Ăn ${platter.got} viên kẹo, ${platter.falls ? `rơi bi ${platter.falls} lần` : 'không rơi bi lần nào'}` : keep ? `Tâng ${keep.hits} cái, liền mạch nhất ${keep.longest} cái, ${keep.drops ? `rơi ${keep.drops} lần` : 'không rơi lần nào'}` : beast ? (beast.beaten !== null ? `Hạ quái sau ${(beast.beaten / 1000).toFixed(1)} giây, dính đòn ${beast.hurts} lần` : `Quái còn ${Math.ceil((beast.hp / beast.full) * 100)}% máu`) : tower ? `Tháp cao ${tower.height} tầng, ${tower.tiers.filter((b) => b.perfect).length} tầng thẳng tắp` : raft ? `Hái ${raft.got}/${flowers(raft.all)} bông sen, ${raft.bumps ? `đụng đá ${raft.bumps} lần` : 'không đụng đá lần nào'}` : '' }
function raftHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, raft } = show, tall = isTall(view), trying = show.phase === 'try', playing = show.phase === 'play', ms = now - show.startAt, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const mid = view.w / 2, wide = view.w / racers.length, size = tall ? 36 : 42, high = tall ? 190 : 100
  racers.forEach((p, i) => {
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : p.turns < 1 ? 'nghiêng trái' : 'nghiêng phải') : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), wide * (i + 0.5), view.h - size * 1.1, size, trying && p.ready ? DONE : '#FFFFFF', undefined, wide - 12)
  })
  if (trying) {
    shout(pen, racers.length > 1 ? 'Cả nhà chung một thuyền!' : 'Nghiêng máy để lái thuyền', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    text(pen, 'Thử nghiêng sang trái, rồi sang phải. Nhặt hoa sen, né đá', mid, high + 78, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (known) {
    const t = (now - show.since - RUN_KNOWN_MS) / 1000
    shout(pen, ['Cập bến rồi!', 'Chèo giỏi lắm!', 'Chèo quá đỉnh!'][show.stars - 1], mid, high, { size: 108, colour: GOLD, scale: pop(t * 3.3), max: view.w - 80 })
    for (const i of [0, 1, 2]) twinkle(pen, mid + (i - 1) * 170, high + 170 - (i === 1 ? 22 : 0), 74 * (i < show.stars ? pop((t - 0.25 * (i + 1)) * 4) : 1), i < show.stars ? '#FFC53D' : '#E4DFE8')
    text(pen, crewText(show), mid, high + 300, { size: 44, edge: true, max: view.w - 60 })
    return
  }
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.36 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || !raft || ms < 900) return
  label(pen, `Hoa sen ${raft.got}/${flowers(raft.all)}`, tall ? mid : 190, tall ? 90 : 70, 46, '#FFD6E4', undefined, 340)
  if (ms - raft.hitAt < 900) shout(pen, 'Đụng đá!', mid, view.h * 0.4, { size: 92, colour: BAD, scale: pop((ms - raft.hitAt) / 200) })
}

/** The end of a game for the whole crew: words, one to three stars, and what it came to. */
function crewEnd(pen: Crayon, show: Show, now: number, view: View, words: readonly [string, string, string], high: number) {
  const t = (now - show.since - RUN_KNOWN_MS) / 1000, mid = view.w / 2
  shout(pen, words[show.stars - 1], mid, high, { size: 108, colour: GOLD, scale: pop(t * 3.3), max: view.w - 80 })
  for (const i of [0, 1, 2]) twinkle(pen, mid + (i - 1) * 170, high + 170 - (i === 1 ? 22 : 0), 74 * (i < show.stars ? pop((t - 0.25 * (i + 1)) * 4) : 1), i < show.stars ? '#FFC53D' : '#E4DFE8')
  text(pen, crewText(show), mid, high + 300, { size: 44, edge: true, max: view.w - 60 })
}
/** Name cards at the bottom. `hot`: whoever has to do something now. */
function crewNames(pen: Crayon, show: Show, spot: (i: number) => { x: number; y: number }, wide: number, view: View, hot: readonly string[], trying: (p: Player) => string, drop = 44) {
  const size = clamp(wide * 0.1, 26, 42)
  show.racers.forEach((p, i) => {
    const note = !show.here(p) ? 'mất kết nối' : show.phase === 'try' ? (p.ready ? 'xong!' : trying(p)) : '', { x, y } = spot(i)
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, Math.min(y + drop, view.h - size * 0.9), size, show.phase === 'try' && p.ready ? DONE : hot.includes(p.id) ? '#FFD84A' : '#FFFFFF', [0, view.w], wide - 10)
  })
}
const restOf = (pen: Crayon, ms: number, view: View) => { const rest = Math.ceil(ms / 1000); if (rest <= 10 && rest > 0) shout(pen, String(rest), view.w - 90, 90, { size: 100, mono: true, colour: BAD }) }
const swings = (p: Player) => `${Math.floor(p.turns)}/${TRY_SWINGS}`

function keepHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, keep } = show, tall = isTall(view), g = squad(racers.length, view), mid = view.w / 2, high = tall ? 190 : 110, ms = now - show.startAt, playing = show.phase === 'play' && !!keep, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const mine = playing ? keep.says(ms).mine : []
  crewNames(pen, show, g.spot, g.wide, view, mine, swings)
  if (show.phase === 'try') {
    shout(pen, 'Vung tay thử 2 cái', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, 'Bóng tới đầu bạn thì vung tay. Đừng để bóng chạm đất!', mid, high + 78, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Chơi vui ghê!', 'Giữ bóng giỏi lắm!', 'Giữ bóng quá đỉnh!'], high)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.36 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  label(pen, `Tâng ${keep.hits}`, tall ? mid : 170, tall ? 90 : 70, 46, '#CDEBFA', undefined, 340)
  if (keep.row >= 5) label(pen, `Liền mạch ${keep.row}`, tall ? mid : 190, tall ? 180 : 156, 36, '#FFE9A8', undefined, 360)
  restOf(pen, keep.ms - ms, view)
  const { last } = keep, i = last ? racers.findIndex((p) => p.id === last.id) : -1
  if (last && i >= 0 && ms - last.at < 560) { const { x, top } = g.spot(i); shout(pen, last.wild ? 'Sớm quá!' : last.fine ? 'Đẹp!' : 'Tâng!', x, top - 150 * g.scale, { size: clamp(90 * g.scale, 40, 72), colour: last.wild ? GREY : last.fine ? GOLD : GOOD, scale: pop((ms - last.at) / 180), max: g.wide - 10 }) }
  for (const b of keep.balls) if (b.burst !== null && ms - b.burst < 800) shout(pen, 'Bụp! Rơi mất rồi', mid, view.h * 0.42, { size: 88, colour: BAD, scale: pop((ms - b.burst) / 200), max: view.w - 60 })
}

function beastHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, beast, size } = show, tall = isTall(view), g = den(racers.length, view), mid = view.w / 2, high = tall ? 190 : 110, ms = now - show.startAt, playing = show.phase === 'play' && !!beast, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, { c } = pen
  crewNames(pen, show, g.spot, g.wide, view, [], (p) => ['nghiêng trái', 'nghiêng phải', 'vung tay'][Math.min(2, Math.floor(p.turns))])
  if (show.phase === 'try') {
    shout(pen, 'Nghiêng trái, nghiêng phải, rồi vung tay', mid, high - 20, { size: 76, colour: CORAL, max: view.w - 60 })
    return text(pen, 'Vòng tròn khép lại là cả nhà đánh cùng một lúc', mid, high + 56, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) return beast?.beaten === null ? (shout(pen, 'Quái chạy mất rồi!', mid, high, { size: 104, colour: CORAL, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 }), text(pen, `${crewText(show)}. Lần sau đánh đều tay hơn nhé`, mid, high + 110, { size: 44, edge: true, max: view.w - 60 })) : crewEnd(pen, show, now, view, ['Hạ được quái rồi!', 'Đánh giỏi lắm!', 'Đánh quá đỉnh!'], high)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.36 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  // Its health.
  const wide = Math.min(760, view.w - 120), bar = tall ? 120 : 60, left = beast.hp / beast.full
  plate(pen, mid - wide / 2, bar - 26, wide, 52)
  if (left > 0) { c.beginPath(); const x = mid - wide / 2 + 12, w = (wide - 24) * left; c.fillStyle = left > 0.5 ? '#7FD08A' : left > 0.25 ? '#FFC53D' : '#F2645A'; c.moveTo(x + 12, bar - 14); c.arcTo(x + w, bar - 14, x + w, bar + 14, Math.min(12, w / 2)); c.arcTo(x + w, bar + 14, x, bar + 14, Math.min(12, w / 2)); c.arcTo(x, bar + 14, x, bar - 14, Math.min(12, w / 2)); c.arcTo(x, bar - 14, x + w, bar - 14, Math.min(12, w / 2)); c.fill() }
  text(pen, ['Quái con', 'Quái bự', 'Quái khổng lồ'][size], mid, bar + 3, { size: 32 })
  const turn = beast.turn(ms), { last } = beast, belly = { x: g.x, y: g.base - 128 * g.k }
  if (turn?.act === 'dap') {
    const rest = clamp((turn.at - ms) / leadOf(size)), now_ = ms >= turn.at - 60
    c.beginPath(); c.arc(belly.x, belly.y, 104 * g.k, 0, 7); c.lineWidth = 12; c.strokeStyle = now_ ? '#FFC53D' : INK; c.stroke()
    if (!now_) { c.beginPath(); c.arc(belly.x, belly.y, (104 + rest * 250) * g.k, 0, 7); c.lineWidth = 12; c.strokeStyle = CORAL; c.stroke() }
    shout(pen, now_ ? 'ĐẬP!' : turn.at - ms > leadOf(size) * 0.66 ? '3' : turn.at - ms > leadOf(size) * 0.33 ? '2' : '1', belly.x, belly.y, { size: now_ ? 104 : 96, colour: now_ ? GOLD : CORAL, mono: !now_ })
  } else if (turn) {
    const side = turn.act === 'trai' ? -1 : 1, x = mid + side * Math.min(view.w * 0.33, 560), y = tall ? g.base - 560 * g.k : view.h * 0.3
    c.save(); c.translate(x, y); sign(pen, turn.act === 'trai' ? 'trai' : 'phai', calmly() ? 1.7 : 1.7 + Math.sin(now / 90) * 0.07); c.restore()
    shout(pen, turn.act === 'trai' ? 'NÉ TRÁI!' : 'NÉ PHẢI!', x, y + 160, { size: 82, colour: BAD, max: view.w * (tall ? 0.32 : 0.46) })
  }
  if (last && ms - last.at < 850 && !(turn && turn.act !== 'dap')) {
    const age = ms - last.at, n = last.good.length, all = n + last.bad.length
    const [words, colour] = last.turn.act !== 'dap' ? (last.bad.length ? [all > 1 ? `${last.bad.length} bạn dính kẹo!` : 'Dính kẹo rồi!', BAD] : ['Né đẹp!', GOOD]) : last.united ? [all > 1 ? 'ĐỒNG LOẠT! Đau gấp đôi' : 'CHUẨN! Đau gấp đôi', GOLD] : n ? [all > 1 ? `Trúng ${n}/${all}` : 'Trúng rồi!', GOOD] : ['Hụt hết rồi!', GREY]
    shout(pen, words, mid, tall ? 260 : 170, { size: 84, colour, scale: pop(age / 180), alpha: clamp((850 - age) / 200), max: view.w - 60 })
  }
  restOf(pen, BEAST_LIMIT_MS - ms, view)
}

function towerHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, tower } = show, tall = isTall(view), g = site(racers.length, view), mid = view.w / 2, high = tall ? 190 : 110, ms = now - show.startAt, playing = show.phase === 'play' && !!tower, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  crewNames(pen, show, g.spot, g.wide, view, playing && tower.turn ? [tower.turn] : [], swings)
  if (show.phase === 'try') {
    shout(pen, 'Vung tay thử 2 cái', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.length > 1 ? 'Tới lượt thì vung tay thả bánh vào giữa tháp' : 'Bánh tới giữa tháp thì vung tay để thả', mid, high + 78, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Tháp xinh ghê!', 'Xếp khéo lắm!', 'Xếp quá đỉnh!'], high)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.36 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  label(pen, `${tower.height} tầng`, tall ? 170 : 150, 70, 48, '#FFD6E4', undefined, 300)
  for (let i = 0; i < tower.lives; i++) heart(pen, (tall ? 360 : 300) + i * 62, 72, 0.66)
  const who = racers.find((p) => p.id === tower.turn), { last } = tower
  if (who && racers.length > 1 && ms - (last?.at ?? -9999) > 700) shout(pen, `${who.name} thả!`, tall ? mid : view.w * 0.16, tall ? 180 : 190, { size: 62, colour: CORAL, scale: pop((ms - tower.from + 300) / 200), max: tall ? view.w - 60 : view.w * 0.3 })
  const age = last ? ms - last.at - DROP_MS : -1
  if (last && age >= 0 && age < 620) shout(pen, last.w <= 0 ? 'Rơi mất rồi!' : last.perfect ? (tower.row > 1 ? `THẲNG TẮP x${tower.row}!` : 'THẲNG TẮP!') : last.w / last.was > 0.8 ? 'Được đó!' : 'Lệch rồi!', mid, tall ? g.hang + 120 : g.hang + 40, { size: 88, colour: last.w <= 0 ? BAD : last.perfect ? GOLD : last.w / last.was > 0.8 ? GOOD : GREY, scale: pop(age / 180), max: view.w - 60 })
  restOf(pen, TOWER_MS - ms, view)
}

/** The song on the saw, as every child knows it, one line to a pull. */
const SONG = ['Kéo cưa', 'lừa xẻ', 'Ông thợ', 'nào khoẻ', 'Về ăn', 'cơm vua', 'Ông thợ', 'nào thua', 'Về bú', 'tí mẹ'] as const
function sawHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, saw } = show, tall = isTall(view), g = yardOf(racers.length, view), mid = view.w / 2, high = tall ? 190 : 110, ms = now - show.startAt, playing = show.phase === 'play' && !!saw, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, { c } = pen
  const sides = racers.map((p, i): 0 | 1 => (playing || known ? saw?.sideOf(p.id) ?? 0 : i % 2 ? 1 : 0)), spots = racers.map((_, i) => g.spot(sides[i], sides.slice(0, i).filter((s) => s === sides[i]).length))
  crewNames(pen, show, (i) => spots[i], tall ? view.w / 2 : 250 * g.k, view, playing ? saw.says(ms).mine : [], swings)
  if (show.phase === 'try') {
    shout(pen, 'Giật tay thử 2 cái', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.length > 1 ? 'Hai bên thay phiên nhau kéo, đúng nhịp bài hát' : 'Bạn kéo một nhịp, Mochi kéo lại một nhịp', mid, high + 78, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Xẻ gỗ vui ghê!', 'Thợ khoẻ quá!', 'Được ăn cơm vua!'], high)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.34 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  label(pen, `${Math.floor(saw.logs)} khúc gỗ`, tall ? mid : 190, tall ? 90 : 70, 46, '#FFE0D0', undefined, 340)
  if (saw.row >= 5) label(pen, `Liền mạch ${saw.row}`, tall ? mid : 190, tall ? 180 : 156, 36, '#FFE9A8', undefined, 360)
  // Two rings, one at either end: the one that closes is the one that pulls.
  const { side, at, gap } = saw.now, left = clamp((at - ms) / (gap * 0.9)), x = g.x + (side ? 1 : -1) * (g.half + 120 * g.k), y = tall ? g.ground - 400 * g.k : g.ground - 480 * g.k, hit = left < 0.06
  c.beginPath(); c.arc(x, y, 64, 0, 7); c.fillStyle = hit ? '#FFD84A' : '#FFFFFF'; c.fill(); c.lineWidth = 9; c.strokeStyle = INK; c.stroke()
  if (!hit) { c.beginPath(); c.arc(x, y, 64 + 110 * left, 0, 7); c.lineWidth = 10; c.strokeStyle = CORAL; c.stroke() }
  shout(pen, 'KÉO!', x, y, { size: 48, colour: hit ? GOLD : CORAL })
  const { last } = saw, age = last ? ms - last.seen : Infinity
  shout(pen, SONG[saw.n % SONG.length], mid, tall ? 330 : 190, { size: 88, colour: '#7B5FD0', max: view.w * 0.6 })
  if (last && age < 620 && (last.share === 0 || last.tight)) shout(pen, last.share === 0 ? 'Kẹt cưa rồi!' : 'Ngọt!', mid, tall ? 450 : 290, { size: 74, colour: last.share === 0 ? BAD : GOLD, scale: pop(age / 180), max: view.w * 0.5 })
  restOf(pen, saw.ms - ms, view)
}

function platterHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, platter } = show, tall = isTall(view), g = table(racers.length, view), mid = view.w / 2, high = tall ? 190 : 84, ms = now - show.startAt, playing = show.phase === 'play' && !!platter, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  crewNames(pen, show, g.spot, g.wide, view, [], (p) => `${Math.floor(p.turns)}/${TRY_ROLLS} phía`, 92 * g.k)
  if (show.phase === 'try') {
    shout(pen, 'Thử nghiêng đủ 4 phía', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.length > 1 ? 'Mâm nghiêng theo cả nhà, nhớ rủ nhau cùng một phía' : 'Lăn bi tới ăn kẹo, đừng để lọt lỗ', mid, high + 72, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Ngon ghê!', 'Khéo tay lắm!', 'Khéo quá đỉnh!'], high + 20)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.4 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  label(pen, `${platter.got} kẹo`, tall ? mid : 150, tall ? 90 : 70, 46, '#FFD6E4', undefined, 340)
  if (platter.falls) label(pen, `Rơi ${platter.falls} lần`, tall ? mid : 170, tall ? 180 : 156, 36, '#FFFFFF', undefined, 360)
  if (platter.gone !== null && ms - platter.gone < 1000) shout(pen, 'Ối, rơi mất bi!', mid, tall ? 300 : 90, { size: 84, colour: BAD, scale: pop((ms - platter.gone) / 200), max: view.w - 60 })
  restOf(pen, platter.ms - ms, view)
}

function mindHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, mind } = show, { c } = pen
  if (!mind) return
  const tall = isTall(view), alone = racers.length === 1, g = parlour(racers.length + (alone ? 1 : 0), view), mid = view.w / 2, high = tall ? 190 : 84, ms = now - show.startAt, playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const ask = playing ? mind.now : null, shown = playing ? mind.shown : null, chosen = racers.filter((p) => mind.picks.has(p.id)).map((p) => p.id)
  if (!shown) {
    crewNames(pen, show, g.spot, g.wide, view, ask ? chosen : [], (p) => `${Math.floor(p.turns)}/${TRY_ROLLS} phía`, 76 * g.k)
    if (alone && show.phase !== 'try') { const { x, y } = g.spot(1); label(pen, 'Bạn Mochi', x, Math.min(y + 76 * g.k, view.h - 34), 36, mind.picks.has(GUEST) ? '#FFD84A' : '#FFFFFF', [0, view.w], g.wide - 10) }
  }
  if (show.phase === 'try') {
    shout(pen, 'Thử nghiêng đủ 4 phía', mid, high, { size: 80, colour: CORAL, max: view.w - 60 })
    return text(pen, alone ? 'Để ý xem bạn Mochi liếc về đâu' : 'Lát nữa không ai được nói, chỉ nghiêng máy để chọn', mid, high + 70, { size: 38, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Mỗi người một ý!', 'Hiểu nhau ghê!', 'Đọc được ý nghĩ luôn!'], high + 20)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: g.cy }, tall ? 0.7 : 0.9, view.w - 40)
  if (!ask || ms < 900) return
  label(pen, `${mind.hearts} tim`, tall ? 150 : 150, 70, 46, '#FFD6E4', undefined, 320)
  label(pen, `Câu ${ask.n + 1}/${ASKS_EACH}`, view.w - 160, 70, 40, '#FFFFFF')
  const title = shown ? (shown.how === 'all' ? `Trùng ý! +${shown.won} tim` : shown.how === 'most' ? 'Gần hết nhà, +1 tim' : ask.again ? 'Lại lệch mất rồi!' : 'Ôi, mỗi người một ý!') : ask.again ? 'Chọn lại, suỵt!' : ask.ask
  shout(pen, title, mid, high, { size: 74, colour: shown ? (shown.won ? GOLD : BAD) : INK, scale: shown ? pop((ms - shown.at) / 220) : 1, max: tall ? view.w - 60 : view.w - 660 })
  if (!shown) { const left = clamp((ask.ends - ms) / (ask.ends - ask.at)), wide = tall ? view.w * 0.7 : 560, y = high + 64; c.save(); c.lineCap = 'round'; c.lineWidth = 20; c.strokeStyle = '#FFFFFF'; c.beginPath(); c.moveTo(mid - wide / 2, y); c.lineTo(mid + wide / 2, y); c.stroke(); c.lineWidth = 12; c.strokeStyle = left < 0.3 ? BAD : '#8B5CF6'; c.beginPath(); c.moveTo(mid - wide / 2, y); c.lineTo(mid - wide / 2 + wide * left, y); c.stroke(); c.restore() }
  ask.things.forEach((thing, way) => {
    const at = g.card(way), out = !ask.left.includes(way), won = !!shown?.won && Array.from(mind.picks.values()).filter((w) => w === way).length > racers.length / 2
    c.globalAlpha = out || (shown?.won && !won) ? 0.35 : 1
    label(pen, `${thing.icon} ${thing.name}`, at.x, at.y, (won ? 76 : 68) * (tall ? 0.84 : 1), won ? DONE : '#FFFFFF', [0, view.w], g.cardW)
    c.globalAlpha = 1
  })
  if (!shown && (ask.again || !tall)) text(pen, ask.again ? ask.ask : 'Nghiêng về món cả nhà sẽ chọn', g.cx, tall ? high + 124 : g.cy + 12, { size: 38, edge: true, max: tall ? view.w - 60 : 420 })
}

function sketchHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, sketch } = show
  if (!sketch) return
  const tall = isTall(view), g = attic(racers.length, view, PAPER), mid = view.w / 2, high = tall ? 170 : 66, ms = now - show.startAt, playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  crewNames(pen, show, g.spot, g.wide, view, [], (p) => `${Math.floor(p.turns)}/${TRY_ROLLS} phía`, 76 * g.k)
  if (show.phase === 'try') {
    shout(pen, 'Thử nghiêng đủ 4 phía', mid, high, { size: 80, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.length > 1 ? 'Một cây bút, mỗi người chỉ lái được một chiều' : 'Lái bút đi qua hết các chấm', mid, high + (tall ? 68 : 62), { size: 38, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Nét vẽ phá cách!', 'Treo lên tường thôi!', 'Hoạ sĩ nhí đây rồi!'], high + 20)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: g.cy }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  label(pen, `${sketch.hearts} tim`, tall ? mid : 150, tall ? 90 : 70, 46, '#FFD6E4', undefined, 320)
  const { last } = sketch
  if (sketch.resting && last) shout(pen, `${PICTURES[last.pic].name}! ${['', 'Ra hình rồi', 'Đẹp đó', 'Nét quá đẹp'][last.hearts]}`, mid, high, { size: 72, colour: last.hearts === 3 ? GOLD : GOOD, scale: pop((ms - last.at) / 200), max: tall ? view.w - 60 : view.w * 0.7 })
  else text(pen, sketch.done.length && racers.length > 1 && sketch.part < 0.12 ? 'Đổi vai rồi nha!' : `Vẽ ${PICTURES[sketch.pic].name.toLowerCase()} nào`, mid, high, { size: 50, edge: true, max: tall ? view.w - 60 : view.w * 0.6 })
  restOf(pen, sketch.ms - ms, view)
}

function bandHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, band } = show
  if (!band) return
  const tall = isTall(view), g = gig(racers.length, view), mid = view.w / 2, high = tall ? 180 : 84, ms = now - show.startAt, playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  crewNames(pen, show, g.spot, g.wide, view, playing ? band.says(ms).mine : [], swings, 52)
  if (show.phase === 'try') {
    shout(pen, 'Vung tay thử 2 cái', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.length > 1 ? 'Nốt nhỏ là của một người, nốt vàng to thì cả nhà cùng vung' : 'Nốt rơi tới vòng tròn thì vung tay, nốt khác để TV chơi giúp', mid, high + 72, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Tập thêm chút nữa nha!', 'Nghe hay đó!', 'Cả rạp vỗ tay!'], high + 20)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.36 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  text(pen, band.tuneAt(ms), mid, tall ? 96 : 66, { size: 46, edge: true, max: view.w * 0.5 })
  if (band.hits) label(pen, `${Math.round(band.score * 100)}%`, tall ? 110 : 120, tall ? 200 : 70, 46, '#FFD6E4', undefined, 200)
  if (band.row >= 5) label(pen, `Liền mạch ${band.row}`, tall ? view.w - 190 : view.w - 200, tall ? 200 : 70, 38, '#FFE9A8', undefined, 360)
  racers.forEach((p, i) => { const q = band.heard.slice().reverse().find((a) => a.id === p.id), at = g.spot(i); if (q && ms - q.at < 420) shout(pen, q.fine ? 'Chuẩn!' : 'Ổn!', at.x + g.wide * 0.27, g.ring - 50, { size: 48 * Math.max(0.75, g.k), colour: q.fine ? GOOD : CORAL, scale: pop((ms - q.at) / 130), max: g.wide * 0.5 }) })
}

function ghostHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, ghosts } = show
  if (!ghosts) return
  const tall = isTall(view), g = attic(racers.length, view, ROOM), mid = view.w / 2, high = tall ? 170 : 66, ms = now - show.startAt, playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  crewNames(pen, show, g.spot, g.wide, view, [], (p) => `${Math.floor(p.turns)}/${TRY_ROLLS} phía`, 76 * g.k)
  if (show.phase === 'try') {
    shout(pen, 'Thử rọi đèn đủ 4 phía', mid, high, { size: 80, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.length > 1 ? 'Hai đèn chụm vào một con thì bắt nhanh gấp ba' : 'Thấy đôi mắt trong tối thì rọi đèn vào đó', mid, high + (tall ? 68 : 62), { size: 38, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Ma còn nhiều lắm!', 'Gác mái yên rồi!', 'Thợ săn ma số một!'], high + 20)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: g.cy }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  label(pen, `${ghosts.points} điểm`, tall ? mid : 150, tall ? 90 : 70, 46, '#FFD6E4', undefined, 320)
  const { caught } = ghosts
  if (ghosts.dark(ms)) shout(pen, 'Dơi bay! Đèn tắt hết rồi!', mid, high, { size: 76, colour: BAD, max: view.w - 60 })
  else if (caught && ms - caught.at < 900) shout(pen, caught.kind === 'to' ? 'Tóm được ma bự! +3' : caught.by.length > 1 ? 'Hai đèn là xong!' : 'Bắt được rồi!', mid, high, { size: 72, colour: GOLD, scale: pop((ms - caught.at) / 180), max: view.w - 60 })
  else if (ghosts.ghosts.some((q) => q.kind === 'to' && q.lit === 1)) shout(pen, 'Ma bự! Thêm đèn vào!', mid, high, { size: 64, colour: CORAL, max: view.w - 60 })
  restOf(pen, GHOST_MS - ms, view)
}

function mazeHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, maze } = show
  if (!maze) return
  const tall = isTall(view), g = cave(racers.length, maze.plan.w, maze.plan.h, view), mid = view.w / 2, high = tall ? 190 : 72, ms = now - show.startAt, playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, driver = racers.find((p) => p.id === maze.driver)
  crewNames(pen, show, g.spot, g.wide, view, playing && maze.driver ? [maze.driver] : [], (p) => `${Math.floor(p.turns)}/${TRY_ROLLS} phía`, 92 * g.k)
  if (show.phase === 'try') {
    shout(pen, 'Thử nghiêng đủ 4 phía', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.filter((p) => !p.bot).length > 1 ? 'Ai cầm đèn thì nghiêng máy đi, ai có bản đồ thì chỉ đường' : 'Một mình thì nhìn kỹ bản đồ lúc đầu, rồi đèn tắt!', mid, high + (tall ? 72 : 64), { size: 40, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Ra được rồi!', 'Chỉ đường giỏi lắm!', 'Thuộc đường quá đỉnh!'], high + 20)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.5 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  const lone = maze.alone && maze.lit(ms) && maze.foundAt === null
  if (maze.fellAt !== null) shout(pen, 'Lọt hố! Quay lại từ đầu', mid, high, { size: 72, colour: BAD, scale: pop((ms - maze.fellAt) / 200), max: view.w - 60 })
  else if (maze.foundAt !== null) shout(pen, 'Ra rồi!', mid, high, { size: 88, colour: GOLD, scale: pop((ms - maze.foundAt) / 200), max: view.w - 60 })
  else if (lone) shout(pen, 'Nhớ đường nhé, sắp tắt đèn!', mid, high, { size: 72, colour: CORAL, max: view.w - 60 })
  else if (driver && !maze.alone) text(pen, `${named(driver)} cầm đèn, cả nhà chỉ đường nào!`, mid, high, { size: 50, edge: true, max: tall ? view.w - 60 : view.w * 0.6 })
  label(pen, `${maze.found} mê cung`, tall ? mid : 170, tall ? 90 : 70, 42, '#FFD6E4', undefined, 320)
  restOf(pen, maze.ms - ms, view)
}

function mimeHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, mime } = show, tall = isTall(view), g = theatre(racers.length, view), mid = view.w / 2, high = tall ? 150 : 84, ms = now - show.startAt, playing = show.phase === 'play' && !!mime, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, { c } = pen
  const r = playing ? mime.now : null, shown = playing ? mime.shown : null, actor = racers.find((p) => p.id === r?.actor), rest = racers.filter((p) => p !== actor), i = (p: Player) => rest.indexOf(p)
  rest.forEach((p) => { const { x, y } = g.spot(i(p), rest.length), pick = r ? mime?.taken.get(p.id) : undefined, note = !show.here(p) ? ' · mất kết nối' : show.phase === 'try' ? (p.ready ? ' · xong!' : ' · chờ bấm') : pick !== undefined && !shown ? ' · đã chọn' : ''; label(pen, named(p) + note, x, Math.min(y + 44, view.h - 34), 34, pick !== undefined || (show.phase === 'try' && p.ready) ? DONE : '#FFFFFF', [0, view.w], tall ? view.w / rest.length : 420) })
  if (show.phase === 'try') {
    shout(pen, 'Bấm "Mình sẵn sàng"', mid, high, { size: 76, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.filter((p) => !p.bot).length > 1 ? 'Ai diễn thì không được nói, chỉ dùng tay chân mặt mũi' : 'Một mình thì Mochi tả trên TV, bạn đoán', mid, high + 72, { size: 40, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Diễn vui ghê!', 'Hiểu ý nhau quá!', 'Cả nhà là diễn viên!'], high)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.4 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing || ms < 900) return
  label(pen, `${Math.floor(mime.right * 10) / 10} từ`, tall ? 130 : 130, tall ? 70 : 62, 44, '#FFD6E4', undefined, 300)
  restOf(pen, mime.ms - ms, view)
  if (!r) return
  const open = ms >= r.at + LOOK_MS
  shout(pen, shown ? (shown.skipped ? 'Đổi từ khác nhé' : shown.share === 1 ? 'Đúng hết rồi!' : shown.share > 0 ? 'Có người đoán đúng!' : 'Tiếc quá!') : actor ? `${named(actor)} diễn!` : 'Mochi đố bạn!', mid, high, { size: 78, colour: shown ? (shown.share > 0 ? GOOD : BAD) : CORAL, max: view.w * (tall ? 0.6 : 0.5) })
  // How long there is left to guess.
  if (!shown) { const left = clamp((r.ends - ms) / (r.ends - r.at)), wide = tall ? view.w * 0.7 : 560, y = high + 62; c.save(); c.lineCap = 'round'; c.lineWidth = 20; c.strokeStyle = '#FFFFFF'; c.beginPath(); c.moveTo(mid - wide / 2, y); c.lineTo(mid + wide / 2, y); c.stroke(); c.lineWidth = 12; c.strokeStyle = left > 0.3 ? '#4DB868' : '#F2645A'; if (left > 0) { c.beginPath(); c.moveTo(mid - wide / 2, y); c.lineTo(mid - wide / 2 + wide * left, y); c.stroke() } c.restore() }
  if (!actor && !shown) label(pen, `“${r.word.act}”`, mid, g.floor - 440 * g.k, 36, '#FFFFFF', [0, view.w], tall ? view.w - 50 : 860)
  if (open || shown) r.options.forEach((o, n) => {
    const at = g.card(n), right = !!shown && n === r.answer, off = !!shown && !right
    c.globalAlpha = off ? 0.4 : 1
    label(pen, `${o.icon} ${o.name}`, at.x, at.y, right ? 50 : 42, right ? DONE : '#FFFFFF', [0, view.w], g.cardW)
    c.globalAlpha = 1
    if (shown) { const who = rest.filter((p) => mime.taken.get(p.id) === n).map(named).join(', '); if (who) text(pen, who, at.x, at.y + 62, { size: 32, edge: true, max: g.cardW }) }
  })
}

function shipHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, ship, size } = show, tall = isTall(view), g = cabin(racers.length, view), mid = view.w / 2, high = tall ? 190 : 110, ms = now - show.startAt, playing = show.phase === 'play' && !!ship, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  crewNames(pen, show, (i) => ({ x: g.spot(i).x, y: g.spot(i).y + g.r }), g.wide, view, playing ? ship.says().mine : [], (p) => ['nghiêng trái', 'nghiêng phải', 'vung tay'][Math.min(2, Math.floor(p.turns))], 18)
  if (show.phase === 'try') {
    shout(pen, 'Nghiêng trái, nghiêng phải, rồi vung tay', mid, high, { size: 76, colour: CORAL, max: view.w - 60 })
    return text(pen, racers.length > 1 ? 'Việc của bạn hiện trên máy người khác. Hô to cho nhau nghe nhé!' : 'Việc cần làm hiện trên TV, làm càng nhanh bay càng xa', mid, high + 78, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) return crewEnd(pen, show, now, view, ['Chuyến bay vui ghê!', 'Sắp tới nơi rồi!', `Tới ${['Mặt Trăng', 'Sao Hoả', 'Sao Thổ'][size]} rồi!`], high)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * (tall ? 0.1 : 0.24) }, tall ? 0.55 : 0.7, view.w - 40)
  if (!playing || ms < 900) return
  // The way there.
  const wide = Math.min(980, view.w - 220), y = tall ? 130 : 96, left = mid - wide / 2, q = clamp(ship.far / ship.goal), { c } = pen
  c.save(); c.lineCap = 'round'; c.strokeStyle = '#FFFFFF'; c.lineWidth = 22; c.beginPath(); c.moveTo(left, y); c.lineTo(left + wide, y); c.stroke(); c.strokeStyle = INK; c.lineWidth = 5; c.setLineDash([2, 20]); c.stroke(); c.setLineDash([]); c.strokeStyle = '#FFC53D'; c.lineWidth = 16; if (q > 0) { c.beginPath(); c.moveTo(left, y); c.lineTo(left + wide * q, y); c.stroke() } c.restore()
  c.save(); c.translate(left + wide + 10, y); planet(pen, size, 0.5); c.restore()
  text(pen, '🚀', left + wide * q, y + 2, { size: 64 })
  // What nobody else can shout, and whom the others have to listen to.
  for (const o of ship.orders) {
    const i = racers.findIndex((p) => p.id === o.to), from = racers.find((p) => p.id === o.from)
    if (i < 0) continue
    const at = g.spot(i), words = o.from ? `Nghe ${from ? named(from) : 'bạn'}!` : `${KNOBS[o.act]}!`
    label(pen, words, tall ? view.w * 0.81 : at.x, tall ? at.y : at.y - g.r - 44, o.from ? 36 : 44, o.from ? '#FFFFFF' : '#FFE08E', [0, view.w], tall ? view.w * 0.36 : g.wide + 30)
  }
  const last = ship.news[ship.news.length - 1]
  if (last && ms - last.at < 800 && last.what !== 'done') shout(pen, last.what === 'late' ? 'Chậm mất rồi!' : 'Nhầm cần rồi, kẹt!', mid, tall ? 270 : 210, { size: 70, colour: BAD, scale: pop((ms - last.at) / 180), max: view.w - 60 })
  restOf(pen, ship.ms - ms, view)
}

function soccerHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, soccer } = show
  if (!soccer) return
  const tall = isTall(view), g = pitch(view, FIELD, NET), mid = view.w / 2, high = tall ? 190 : 72, ms = now - show.startAt, playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  racers.forEach((p) => {
    const mates = racers.filter((q) => q.side === p.side), nth = mates.indexOf(p), r = soccer.runners.find((q) => q.id === p.id)
    if (playing || known || show.phase === 'reveal') { if (r) { const at = g.at(r); text(pen, named(p), at.x, at.y + 46, { size: tall ? 26 : 30, edge: true, max: 260 }) } return }
    const note = !show.here(p) ? ' · mất kết nối' : show.phase === 'try' ? (p.ready ? ' · xong!' : ` · ${Math.floor(p.turns)}/${TRY_ROLLS} phía`) : ''
    label(pen, named(p) + note, mid + (p.side ? 1 : -1) * (nth ? 1.05 : 0.55) * g.m, g.cy + (mates.length > 1 ? (nth ? 0.16 : -0.16) : 0) * g.m + 62 + (tall && nth ? 50 : 0), tall ? 30 : 36, show.phase === 'try' && p.ready ? DONE : p.side ? '#CDEFE8' : '#FFE0D0', [0, view.w], view.w * 0.46)
  })
  if (show.phase === 'try') {
    shout(pen, 'Thử nghiêng đủ 4 phía', mid, high, { size: 80, colour: CORAL, max: view.w - 60 })
    return text(pen, 'Nghiêng để chạy, chạy vào bóng là sút', mid, high + (tall ? 78 : 66), { size: 40, edge: true, max: view.w - 60 })
  }
  if (known) {
    const won = racers.filter((p) => p.rank === 1), draw = won.length === racers.length
    shout(pen, draw ? 'Hoà nhau!' : `${TEAM_NAMES[won[0]?.side ?? 0]} thắng!`, mid, high + 20, { size: 112, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return text(pen, `${soccer.points[0]} : ${soccer.points[1]}`, mid, high + 124, { size: 60, edge: true, mono: true })
  }
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: g.cy }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing) return
  for (const side of [0, 1] as const) label(pen, `${side ? '' : `${TEAM_NAMES[0]}  `}${soccer.points[side]}${side ? `  ${TEAM_NAMES[1]}` : ''}`, mid + (side ? 1 : -1) * (tall ? 220 : 240), tall ? 100 : 66, 50, side ? '#CDEFE8' : '#FFE0D0')
  const { goal } = soccer, who = racers.find((p) => p.id === goal?.id)
  if (goal) { shout(pen, 'VÀO!!!', mid, tall ? high + 130 : g.cy - 60, { size: 170, colour: goal.side ? '#2F8F7E' : CORAL, scale: pop((ms - goal.at) / 220) }); text(pen, who ? `${named(who)} ghi bàn` : 'Phản lưới nhà mất rồi!', mid, tall ? high + 250 : g.cy + 60, { size: 50, edge: true, max: view.w - 80 }) }
  restOf(pen, SOCCER_LIMIT_MS - ms, view)
}

function volleyHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, volley } = show, tall = isTall(view), g = beach(view), mid = view.w / 2, high = tall ? 190 : 100, ms = now - show.startAt, playing = show.phase === 'play' && !!volley, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const mine = playing ? volley.turnOf(ms) : null
  for (const p of racers) {
    const crew = racers.filter((q) => q.side === p.side), nth = crew.indexOf(p), note = !show.here(p) ? ' · mất kết nối' : show.phase === 'try' ? (p.ready ? ' · xong!' : ` · ${swings(p)}`) : ''
    label(pen, named(p) + note, g.spot(p.side, nth, crew.length), g.ground + 62 + (tall && nth ? 64 : 0), 36, mine === p.id ? '#FFD84A' : p.side ? '#CDEFE8' : '#FFE0D0', [0, view.w], view.w * (tall ? 0.48 : 0.24))
  }
  if (show.phase === 'try') {
    shout(pen, 'Vung tay thử 2 cái', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, 'Bóng tới ai người đó vung tay. Đỡ chuẩn rồi đập chuẩn là bóng bay vèo vèo', mid, high + 78, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) {
    const won = racers.filter((p) => p.rank === 1), draw = won.length === racers.length
    shout(pen, draw ? 'Hoà nhau!' : `${TEAM_NAMES[won[0]?.side ?? 0]} thắng!`, mid, high + 20, { size: 118, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return text(pen, volley ? `${volley.points[0]} : ${volley.points[1]}, đánh qua lại dài nhất ${volley.longest} lần` : '', mid, high + 130, { size: 44, edge: true, max: view.w - 60 })
  }
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.3 }, tall ? 0.7 : 0.9, view.w - 40)
  if (!playing) return
  for (const side of [0, 1] as const) label(pen, `${side ? '' : `${TEAM_NAMES[0]}  `}${volley.points[side]}${side ? `  ${TEAM_NAMES[1]}` : ''}`, mid + (side ? 1 : -1) * (tall ? 220 : 240), tall ? 100 : 70, 50, side ? '#CDEFE8' : '#FFE0D0')
  const { last, point } = volley, say = tall ? 250 : 190
  if (point && ms - point.at < 1300) shout(pen, `${TEAM_NAMES[point.side]} ghi điểm!`, mid, say, { size: 92, colour: point.side ? '#2F8F7E' : CORAL, scale: pop((ms - point.at) / 200), max: view.w - 60 })
  else if (last && ms - last.at < 700 && (last.power === 'smash' || last.fine)) shout(pen, last.power === 'smash' ? 'ĐẬP CHÁY LƯỚI!' : last.touch === 1 ? 'Đỡ đẹp!' : 'Đập hay!', mid, say, { size: last.power === 'smash' ? 96 : 66, colour: last.power === 'smash' ? GOLD : GOOD, scale: pop((ms - last.at) / 160), max: view.w - 60 })
  else if (volley.rally >= 4) text(pen, `Qua lại ${volley.rally} lần`, mid, say, { size: 46, edge: true })
  restOf(pen, VOLLEY_LIMIT_MS - ms, view)
}

function dragonHud(pen: Crayon, show: Show, now: number, view: View) {
  const { racers, dragon } = show, tall = isTall(view), mid = view.w / 2, high = tall ? 190 : 100, ms = now - show.startAt, playing = show.phase === 'play' && !!dragon, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, { c } = pen
  const crews = [0, 1].map((side) => racers.filter((p) => p.side === side)), g = canal(crews.map((q) => q.length), view)
  for (const side of [0, 1] as const) {
    const names = crews[side].map((p) => (show.phase === 'try' ? `${named(p)} ${!show.here(p) ? '(mất kết nối)' : p.ready ? 'xong!' : swings(p)}` : named(p))).join(', '), y = g.lane(side) + 74 * g.k
    label(pen, `${SIDE_NAMES[side]}: ${names}`, tall ? mid : 20, Math.min(y, view.h - 34), 34, side ? '#CDEFE8' : '#FFE0D0', [0, view.w], view.w - 40)
  }
  if (show.phase === 'try') {
    shout(pen, 'Vung tay thử 2 cái', mid, high, { size: 84, colour: CORAL, max: view.w - 60 })
    return text(pen, 'Mỗi cái vung là một nhịp chèo. Cùng đội vung cùng lúc thì thuyền mới lướt', mid, high + 78, { size: 42, edge: true, max: view.w - 60 })
  }
  if (known) {
    const won = racers.filter((p) => p.rank === 1), draw = won.length === racers.length
    shout(pen, draw ? 'Hoà nhau!' : `${SIDE_NAMES[won[0]?.side ?? 0]} thắng!`, mid, high + 20, { size: 118, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.2 }, tall ? 0.7 : 0.8, view.w - 40)
  if (!playing || ms < 900) return
  // How far to the finish.
  const wide = Math.min(900, view.w - 160), bar = tall ? 110 : 84, x0 = mid - wide / 2
  plate(pen, x0 - 30, bar - 30, wide + 60, 60)
  c.beginPath(); c.moveTo(x0, bar); c.lineTo(x0 + wide, bar); c.lineWidth = 6; c.strokeStyle = '#D9D5DE'; c.stroke()
  dragon.boats.forEach((b, i) => { c.beginPath(); c.arc(x0 + wide * clamp(b.m / dragon.goal), bar + (i ? 11 : -11), 15, 0, 7); c.fillStyle = i ? '#6FC3B2' : '#FF9C6B'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke() })
  text(pen, '🏁', x0 + wide + 4, bar, { size: 40 })
  for (const side of [0, 1] as const) {
    const b = dragon.boats[side], y = tall ? g.lane(side) - 330 * g.k : g.lane(side) - 130 * g.k, good = ms - b.goodAt, poor = ms - b.poorAt, x = tall ? mid : view.w * 0.865, size = clamp(70 * g.k, 40, 64)
    if (good < 700) shout(pen, b.row > 2 ? `ĐỀU TAY x${b.row}!` : 'Đều tay!', x, y, { size, colour: b.row > 2 ? GOLD : GOOD, scale: pop(good / 160), max: view.w * (tall ? 0.6 : 0.25) })
    else if (poor < 600) shout(pen, crews[side].length > 1 ? 'Lệch nhịp!' : 'Đều tay nào!', x, y, { size, colour: GREY, max: view.w * 0.3 })
  }
  restOf(pen, DRAGON_LIMIT_MS - ms, view)
}

function ringHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, wide, lane, top } = duckPond(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play'
  const mid = view.w / 2, high = top * (tall ? 0.55 : 0.52), known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, passed = now - show.startAt
  racers.forEach((p, i) => {
    const x = lane(i), size = clamp(50 * scale, 28, 42), head = ground - 300 * scale * MOCHI
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_SWINGS}`) : show.phase === 'count' ? '' : `trúng ${p.turns}`
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, Math.min(ground + size * 1.3, view.h - size), size, p.ready && trying ? DONE : '#FFFFFF', undefined, wide - 12)
    if (known) { if (racers.length > 1) shout(pen, `Hạng ${p.rank}`, x, head - 80 * scale * MOCHI, { size: clamp(110 * scale, 46, 90), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: wide - 16 }); return }
    if (!playing || !p.thrownAt) return
    const won = now - p.caughtAt, missed = now - p.thrownAt - FLY_MS
    if (p.caughtAt && won < 700) shout(pen, 'Trúng!', x, head, { size: clamp(100 * scale, 40, 76), colour: GOOD, scale: pop(won / 200), max: wide - 16 })
    else if (p.thrown.duck < 0 && missed > 0 && missed < 600) shout(pen, 'Trượt!', x, head, { size: clamp(84 * scale, 36, 66), colour: GREY, max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Nghiêng để ngắm, vung tay để ném', mid, high, { size: 76, colour: CORAL, max: view.w - 60 })
    text(pen, 'Vòng bay một chút mới tới, ngắm phía trước vịt', mid, high + 72, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (known) {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, racers.length === 1 ? `Trúng ${racers[0].turns}/${show.ducks.length} con vịt!` : first.length < racers.length ? `${first.map((p) => p.name).join(' và ')} ném giỏi nhất!` : 'Ngang tài nhau!', mid, high, { size: 104, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || passed < 900) countdown(pen, show, now, { x: mid, y: high }, tall ? 0.7 : 0.8, view.w - 40)
  const left = playing ? Math.ceil((pondEnd(show.ducks) - passed) / 1000) : 99
  if (left <= 10 && left > 0) shout(pen, String(left), view.w - 90, 100, { size: 100, mono: true, colour: BAD })
}

function wireHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), way = wires(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const mid = view.w / 2, size = clamp(54 * way.scale + 12, 26, 42)
  racers.forEach((p, i) => {
    const { x, y } = way.spot(i, trying ? 0.5 : p.shown / show.goal), { hangs, tilt } = readWalk(p.count), k = way.scale * MOCHI
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : p.turns < 1 ? 'nghiêng trái' : 'nghiêng phải') : ''
    const words = note ? `${named(p)} · ${note}` : named(p), side = x < mid ? 1 : -1, aside = x + side * (250 * k + size * 3)
    // On the side where there is room.
    if (known && racers.length > 1) shout(pen, `Hạng ${p.rank}`, x + side * (130 * k + size * 3), y - 110 * k, { size: size * 1.6, colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350) })
    else if (playing && hangs) shout(pen, 'Trượt chân!', aside, y - 90 * k, { size: size * 1.5, colour: BAD, scale: pop((now - p.caughtAt) / 220) })
    else if (playing && p.ms === null && Math.abs(tilt) > 0.6) shout(pen, tilt < 0 ? 'Nghiêng phải!' : 'Nghiêng trái!', aside, y - 90 * k, { size: size * 1.4, colour: BAD })
    else label(pen, words, aside, y - 90 * k, size, p.ready && trying ? DONE : '#FFFFFF')
  })
  if (trying) {
    shout(pen, 'Nghiêng máy sang trái, rồi sang phải', mid, tall ? 120 : 70, { size: 72, colour: CORAL, max: view.w - 60 })
    text(pen, 'Sắp đổ bên nào thì nghiêng máy về bên kia', mid, tall ? 196 : 146, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (show.phase === 'reveal') {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, racers.every((p) => p.ms === null) ? 'Hết giờ!' : first.length === 1 ? `${first[0].name} qua dây rồi!` : 'Cùng qua dây!', mid, tall ? 190 : 110, { size: 116, colour: GOLD, scale: pop((now - show.since) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, { x: mid, y: tall ? 220 : 150 }, 0.8, view.w - 40)
  const left = playing ? Math.ceil((WIRE_LIMIT_MS - (now - show.startAt)) / 1000) : 99
  if (left <= 10) shout(pen, String(left), view.w - 90, 96, { size: 100, mono: true, colour: BAD })
}

const STRUCK: Record<Blown, readonly [string, string]> = { none: ['', GREY], miss: ['Hụt!', BAD], fair: ['Được!', GOLD], great: ['Chuẩn!', GOOD], roll: ['Lắc! Lắc!', CORAL] }
function drumHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, lane, size: big, spot } = band(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play'
  const mid = view.w / 2, wide = view.w / racers.length, size = clamp(44 * scale, 28, 48), known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  racers.forEach((p, i) => {
    const { x } = spot(i), fresh = now - p.caughtAt, { last, streak } = readBlow(p.count), [word, colour] = STRUCK[last], over = ground - 446 * scale
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_SWINGS}`) : show.phase === 'reveal' ? scoreText('go-trong', total(p)) : streak > 2 ? `liền ${streak}` : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, Math.min(ground + size * 0.95, view.h - size), size, trying && p.ready ? DONE : '#FFFFFF', undefined, wide - 12)
    if (known && racers.length > 1) shout(pen, `Hạng ${p.rank}`, x, over - 10 * scale, { size: clamp(90 * scale, 44, 100), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: wide - 16 })
    else if (playing && p.caughtAt && fresh < 520 && word) shout(pen, word, x, over - (calmly() ? 0 : fresh * 0.04), { size: clamp(76 * scale, 36, 80), colour, scale: pop(fresh / 160), max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Vung tay gõ thử 2 cái', mid, lane, { size: 76, colour: CORAL, max: view.w - 60 })
    text(pen, 'Bánh tới vòng tròn thì gõ. Gặp ổ bánh mì dài thì lắc liên tục', mid, lane + 150 * big, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (show.phase === 'reveal') {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, first.length === 1 ? `${first[0].name} gõ hay nhất!` : 'Hoà nhau!', mid, lane, { size: 112, colour: GOLD, scale: pop((now - show.since) / 300), max: view.w - 80 })
    return
  }
  const ms = now - show.startAt, loaf = show.song.find((b) => isLoaf(b) && ms > b.at - 500 && ms < b.till)
  if (loaf) shout(pen, 'LẮC LIÊN TỤC!', mid, lane + 160 * big, { size: 84 * big, colour: BAD, max: view.w - 60 })
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: lane + (tall ? 320 : 0) }, tall ? 0.7 : 0.8, view.w - 40)
}

function bombHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, spot } = bombers(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play', { bomb } = show
  const mid = view.w / 2, wide = view.w / racers.length, size = clamp(44 * scale, 28, 52), ms = now - show.startAt, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  racers.forEach((p, i) => {
    const { x, top } = spot(i), held = playing && !!bomb && bomb.who === p.id && bomb.landed(ms), hit = !trying && p.caughtAt > 0 && now - p.caughtAt < 1500
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_PUMPS}`) : p.turns ? `nổ ${p.turns}` : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, ground + size * 1.3, size, trying && p.ready ? DONE : '#FFFFFF', undefined, wide - 12)
    if (known && racers.length > 1) shout(pen, `Hạng ${p.rank}`, x, top - 100 * scale, { size: clamp(90 * scale, 44, 110), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: wide - 16 })
    else if (hit) shout(pen, 'BÙM!', x, top - 40 * scale, { size: clamp(130 * scale, 60, 150), colour: BAD, scale: pop((now - p.caughtAt) / 200), max: wide - 16 })
    else if (held && bomb) {
      shout(pen, 'Lắc ra!', x, top - 150 * scale, { size: clamp(80 * scale, 42, 96), colour: BAD, max: wide - 16 })
      // How loose it is already.
      const { c } = pen, w = Math.min(wide * 0.6, 240 * scale), y = ground + size * 2.7, done = clamp(bomb.shakes / bomb.needs(p.kid))
      c.lineCap = 'round'
      for (const [thick, colour, to] of [[34, INK, 1], [24, '#FFFFFF', 1], [24, GOOD, done]] as const) { if (!to) continue; c.lineWidth = thick * scale; c.strokeStyle = colour; c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x - w / 2 + w * to, y); c.stroke() }
    }
  })
  if (trying) {
    shout(pen, 'Lắc máy thật nhanh để hất bom', mid, tall ? 200 : 100, { size: 76, colour: CORAL, max: view.w - 60 })
    text(pen, 'Bom rơi trúng ai, người đó lắc cho nó văng sang người khác', mid, tall ? 280 : 176, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (show.phase === 'reveal') {
    const safe = racers.filter((p) => p.rank === 1)
    shout(pen, safe.length === racers.length && racers.length > 1 ? 'Hoà nhau!' : safe.length === 1 ? `${safe[0].name} né giỏi nhất!` : 'Hết bom rồi!', mid, tall ? 190 : 110, { size: 112, colour: GOLD, scale: pop((now - show.since) / 300), max: view.w - 80 })
    return
  }
  label(pen, `Quả ${Math.min((bomb?.booms ?? 0) + 1, show.bombs)}/${show.bombs}`, tall ? mid : 150, 64, 46)
  if (show.phase === 'count' || ms < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.3 }, tall ? 0.7 : 0.8, view.w - 40)
}

function pumpHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, cm, spot } = pumps(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play', shown = show.phase === 'reveal', { rubber } = show
  const mid = view.w / 2, wide = view.w / racers.length
  racers.forEach((p, i) => {
    const { c, mouth } = spot(i), size = clamp(50 * scale, 28, 44), burst = !trying && p.caughtAt > 0, tight = playing && p.ms === null ? strain(p.turns, rubber) : 0
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_PUMPS}`) : playing && p.ms !== null && !burst ? 'buộc rồi!' : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), c, ground + size * 1.3, size, note === 'xong!' || note === 'buộc rồi!' ? DONE : '#FFFFFF', undefined, wide - 12)
    const high = mouth.y - rubber.burst * cm * 1.14 - 62 * scale
    if (burst && (playing || now - show.since < 500)) shout(pen, 'BÙM!', mouth.x, mouth.y - rubber.burst * cm * 0.63, { size: clamp(130 * scale, 54, 120), colour: BAD, scale: pop((now - p.caughtAt) / 200), max: wide - 16 })
    else if (tight) shout(pen, tight > 0.6 ? 'Sắp nổ!' : 'Căng rồi!', c, Math.max(150, mouth.y - p.turns * cm * 1.14 - 62 * scale), { size: clamp(76 * scale, 36, 66), colour: tight > 0.6 ? BAD : GOLD, max: wide - 16 })
    const since = now - show.since - 500
    if (!shown || since < 0) return
    const off = p.times[show.round] ?? 0
    shout(pen, burst ? 'Nổ mất rồi!' : off === 0 ? 'Vừa khít!' : `thiếu ${off} cm`, c, Math.max(150, high), { size: clamp(88 * scale, 42, 84), colour: p.right ? GOOD : burst ? BAD : GREY, scale: pop(since / 260), max: wide - 16 })
    if (show.round) text(pen, `cả thảy ${total(p)} cm`, c, ground + size * 2.7, { size: size * 0.78, max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Lắc máy lên xuống để bơm', mid, tall ? 200 : 142, { size: 76, colour: CORAL, max: view.w - 60 })
    text(pen, 'Bóng run là sắp nổ. Ngừng tay 2 giây là buộc bóng', mid, tall ? 280 : 216, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  label(pen, `Quả ${show.round + 1}/${show.rounds}`, mid, 64, 46)
  if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, { x: mid, y: view.h * 0.3 }, tall ? 0.7 : 0.8, view.w - 40)
  const left = playing ? Math.ceil((PUMP_LIMIT_MS - (now - show.startAt)) / 1000) : 99
  if (left <= 5 && left > 0) shout(pen, String(left), view.w - 90, 90, { size: 100, mono: true, colour: BAD })
}

function skipHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, room, lane } = yard(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  const mid = view.w / 2, size = clamp(58 * scale, 28, 42)
  racers.forEach((p, i) => {
    const x = lane(i), head = ground - 330 * scale * MOCHI, fresh = now - p.caughtAt
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_HOPS}`) : show.phase === 'count' ? '' : p.turns ? `vấp ${p.turns}` : ''
    // Little room: the name above, and what there is to say under it.
    const two = racers.length > 2 && tall
    label(pen, note && !two ? `${named(p)} · ${note}` : named(p), x, ground + 74 + size * 0.5, size, p.ready && trying ? DONE : '#FFFFFF', undefined, room - 12)
    if (note && two) text(pen, note, x, ground + 74 + size * 1.9, { size, edge: true, max: room - 12 })
    if (known) { if (racers.length > 1) shout(pen, `Hạng ${p.rank}`, x, head, { size: clamp(130 * scale, 46, 90), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: room - 16 }) }
    else if (playing && p.caughtAt && fresh < 800) shout(pen, 'Vấp!', x, head + (calmly() ? 0 : -fresh * 0.04), { size: clamp(110 * scale, 42, 80), colour: BAD, scale: pop(fresh / 200), max: room - 16 })
  })
  if (trying) {
    shout(pen, 'Nhảy thử 2 cái', mid, tall ? 200 : 130, { size: 88, colour: CORAL, max: view.w - 60 })
    text(pen, 'Cầm chắc máy, chừa chỗ trống quanh mình nhé', mid, tall ? 284 : 214, { size: 42, edge: true, max: view.w - 60 })
    return
  }
  if (known) {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, racers.length === 1 ? 'Xong rồi!' : first.length < racers.length ? `${first.map((p) => p.name).join(' và ')} nhảy khéo nhất!` : 'Ngang tài nhau!', mid, tall ? 220 : 130, { size: 104, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return
  }
  if (show.phase === 'count' || (playing && show.passed < 900)) countdown(pen, show, now, { x: mid, y: view.h * 0.3 }, tall ? 0.7 : 0.9, view.w - 40)
  else if (playing) {
    const left = show.turning.filter((at) => at > show.passed).length
    if (left) text(pen, `còn ${left} vòng`, mid, tall ? 130 : 84, { size: 52, edge: true })
  }
}

const HEARD: Record<Answer, [string, string]> = { done: ['', GOOD], held: ['Khôn đó!', GOOD], late: ['Chậm quá!', BAD], fooled: ['Bị lừa!', BAD] }
function orderHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, wide, lane, words } = court(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play'
  const mid = { x: words.x + words.w / 2, y: words.y + words.h / 2 }, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, order = orderOf(show)
  racers.forEach((p, i) => {
    const x = lane(i), size = clamp(60 * scale, 28, 42), head = ground - 300 * scale * MOCHI
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : SPOKEN[(['trai', 'phai', 'phang', 'dap'] as const)[Math.min(3, Math.floor(p.turns))]].toLowerCase()) : show.phase === 'count' ? '' : `${seconds(p.turns)} giây`
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, ground + size * 1.5, size, p.ready && trying ? DONE : '#FFFFFF', undefined, wide - 12)
    // Above the ears of whoever jumps for joy.
    if (known) { if (racers.length > 1) shout(pen, `Hạng ${p.rank}`, x, head - 95 * scale * MOCHI, { size: clamp(130 * scale, 46, 90), colour: p.rank === 1 ? GOLD : GREY, scale: pop((now - show.since - RUN_KNOWN_MS) / 350), max: wide - 16 }); return }
    const fresh = now - p.caughtAt, { last } = readOrder(p.count)
    if (playing && p.caughtAt && fresh < 900 && last && HEARD[last][0]) shout(pen, HEARD[last][0], x, head, { size: clamp(110 * scale, 40, 76), colour: HEARD[last][1], scale: pop(fresh / 200), max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Thử: trái, phải, phẳng, vung', mid.x, mid.y - 30, { size: 76, colour: CORAL, max: words.w })
    text(pen, 'Chỉ làm khi có chữ "Mochi bảo", không có là bẫy', mid.x, mid.y + 54, { size: 42, edge: true, max: words.w })
    return
  }
  if (known) {
    const first = racers.filter((p) => p.rank === 1)
    shout(pen, racers.length === 1 ? 'Xong rồi!' : first.length < racers.length ? `${first.map((p) => p.name).join(' và ')} phản xạ nhất!` : 'Ngang tài nhau!', mid.x, mid.y, { size: 104, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: words.w })
    return
  }
  if (order && order.age < order.time) {
    const near = calmly() ? 1 : pop(order.age / 160), { c } = pen
    c.save()
    c.translate(mid.x, mid.y); c.scale(near, near); c.translate(-mid.x, -mid.y)
    plate(pen, words.x, words.y, words.w, words.h)
    const left = words.x + 130
    c.save(); c.translate(left, mid.y); sign(pen, order.move, 1); c.restore()
    const from = words.x + 240, room = words.w - 270, at = from + room / 2
    if (!order.trap) text(pen, 'Mochi bảo:', at, mid.y - 78, { size: 74, max: room, colour: CORAL })
    shout(pen, `${SPOKEN[order.move]}!`, at, order.trap ? mid.y : mid.y + 46, { size: 128, colour: '#FFC94D', max: room })
    // The easiest size tells a trap by its picture too.
    if (!order.trap && !show.size) { c.save(); c.translate(words.x + words.w - 80, words.y + 74); crown(pen, 0.9); c.restore() }
    c.restore()
    // How long is left.
    c.fillStyle = '#FFD97A'; c.fillRect(words.x + 24, words.y + words.h - 30, (words.w - 48) * (1 - order.age / order.time), 12)
  } else if (show.phase === 'count' || now - show.startAt < 900) countdown(pen, show, now, mid, tall ? 0.8 : 0.9, words.w)
}

function danceHud(pen: Crayon, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), { ground, scale, wide, lane, words } = court(racers.length, view), trying = show.phase === 'try', playing = show.phase === 'play', shown = show.phase === 'reveal', { c } = pen
  const mid = { x: words.x + words.w / 2, y: words.y + words.h / 2 }, { moves, from, till } = show.dance, step = danceStep(show), ms = now - show.startAt, turn = playing && ms >= from
  racers.forEach((p, i) => {
    const x = lane(i), size = clamp(60 * scale, 28, 42), head = ground - 300 * scale * MOCHI
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : SPOKEN[(['trai', 'phai', 'phang', 'dap'] as const)[Math.min(3, Math.floor(p.turns))]].toLowerCase()) : show.phase === 'reveal' ? `${seconds(p.times[show.round] ?? 0)} giây` : turn ? `${Math.floor(p.turns)}/${moves.length}` : ''
    label(pen, note ? `${named(p)} · ${note}` : named(p), x, ground + size * 1.5, size, (p.ready && trying) || (turn && p.ms !== null) ? DONE : '#FFFFFF', undefined, wide - 12)
    const fresh = now - p.caughtAt
    if (shown) { shout(pen, p.right ? 'Nhớ đúng hết!' : p.count ? `sai ${p.count}` : 'Chưa kịp', x, head, { size: clamp(100 * scale, 38, 66), colour: p.right ? GOOD : GREY, scale: pop((now - show.since) / 300), max: wide - 16 }); return }
    if (turn && p.ms !== null) shout(pen, 'Xong!', x, head, { size: clamp(110 * scale, 40, 76), colour: GOOD, max: wide - 16 })
    else if (turn && p.caughtAt && fresh < 800) shout(pen, p.right ? 'Đúng!' : 'Sai rồi!', x, head, { size: clamp(110 * scale, 40, 76), colour: p.right ? GOOD : BAD, scale: pop(fresh / 200), max: wide - 16 })
  })
  if (trying) {
    shout(pen, 'Thử: trái, phải, phẳng, vung', mid.x, mid.y - 30, { size: 76, colour: CORAL, max: words.w })
    text(pen, 'Mochi múa trước, bạn nhớ rồi làm lại đúng thứ tự', mid.x, mid.y + 54, { size: 42, edge: true, max: words.w })
    return
  }
  if (show.phase === 'count' || ms < 750) { countdown(pen, show, now, mid, tall ? 0.8 : 0.9, words.w); return }
  plate(pen, words.x, words.y, words.w, words.h)
  // One place for each move: filled while it is shown, and again when all is over.
  const room = (words.w - 60) / moves.length, big = Math.min(1, room / 190)
  const place = (i: number, y: number, k: number) => { c.save(); c.translate(words.x + 30 + room * (i + 0.5), y); sign(pen, moves[i], k); c.restore() }
  if (shown) { text(pen, 'Điệu vừa rồi', mid.x, words.y + 62, { size: 46 }); moves.forEach((_, i) => place(i, mid.y + 36, big)); return }
  if (turn) {
    shout(pen, 'Tới lượt bạn!', mid.x, mid.y - 34, { size: 118, colour: GOLD, max: words.w - 60, scale: pop((ms - from) / 220) })
    text(pen, `Làm lại ${moves.length} động tác theo thứ tự`, mid.x, mid.y + 62, { size: 44, max: words.w - 60 })
    c.fillStyle = '#FFD97A'; c.fillRect(words.x + 24, words.y + words.h - 30, (words.w - 48) * clamp((till - ms) / (till - from)), 12)
    return
  }
  moves.forEach((_, i) => { c.beginPath(); c.arc(words.x + 30 + room * (i + 0.5), words.y + words.h - 44, 15, 0, 7); c.fillStyle = step && i <= step.i ? CORAL : '#FFFFFF'; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke() })
  if (!step) { text(pen, 'Nhớ nhé…', mid.x, mid.y - 20, { size: 74 }); return }
  const near = calmly() ? 1 : pop(step.age / 160)
  c.save(); c.translate(words.x + 150, mid.y - 20); c.scale(near, near); sign(pen, step.move, 1.1); c.restore()
  shout(pen, SPOKEN[step.move], words.x + 250 + (words.w - 280) / 2, mid.y - 20, { size: 124, colour: '#FFC94D', max: words.w - 290, scale: near })
}

const PULLED: Record<Pull, readonly [string, string]> = { none: ['', GREY], miss: ['Lệch nhịp!', BAD], soft: ['Được!', GOLD], clean: ['Chuẩn!', GOOD] }
function tugHud(pen: Crayon, show: Show, now: number, view: View) {
  const tall = isTall(view), { ground, scale, spot } = field(show, view), trying = show.phase === 'try', playing = show.phase === 'play', { c } = pen
  const mid = { x: view.w / 2, y: view.h / 2 }, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
  for (const p of show.racers) {
    const { x, y } = spot(p), size = clamp(46 * scale, 26, 40)
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_SWINGS}`) : ''
    if (!known) label(pen, note ? `${named(p)} · ${note}` : named(p), x, y + 78 * scale + size * 0.6, size, p.ready && trying ? DONE : '#FFFFFF', [0, view.w], 292 * scale)
    const fresh = now - p.caughtAt, [word, colour] = PULLED[pullOf(p.count)]
    if (playing && p.caughtAt && fresh < 650 && word) shout(pen, word, x, y - 440 * scale - (calmly() ? 0 : fresh * 0.04), { size: clamp(66 * scale, 34, 60), colour, scale: pop(fresh / 200), max: 300 * scale })
  }
  if (trying) {
    shout(pen, 'Giật tay thử 2 cái', mid.x, 70, { size: 72, colour: CORAL, max: view.w - 60 })
    text(pen, 'Nghe hò… dô! Giật đúng chữ dô thì dây mới chạy', mid.x, 146, { size: 40, edge: true, max: view.w - 60 })
    return
  }
  if (known) {
    const won = show.racers.filter((p) => p.ms !== null), draw = !won.length
    shout(pen, draw ? 'Hoà nhau!' : `${won.map((p) => p.name).join(' và ')} thắng!`, mid.x, tall ? 200 : 110, { size: 118, colour: GOLD, scale: pop((now - show.since - RUN_KNOWN_MS) / 300), max: view.w - 80 })
    return
  }
  const passed = now - show.startAt, high = Math.max(210, ground - (tall ? 900 : 620) * scale)
  if (show.phase === 'count') {
    // Time to see who is with whom.
    countdown(pen, show, now, { x: mid.x, y: high }, tall ? 0.7 : 0.9, view.w - 40)
    return
  }
  if (!playing) return
  // A ring closes in on the drum: together is "dô".
  const { left, gap, since } = beatAt(show.size, passed), r = 92, hit = since < 240
  c.beginPath(); c.arc(mid.x, high, r, 0, 7); c.fillStyle = hit ? '#FF9C8C' : '#FFFFFF'; c.fill(); c.lineWidth = 9; c.strokeStyle = INK; c.stroke()
  if (!hit) { c.beginPath(); c.arc(mid.x, high, r + 130 * clamp(left / gap), 0, 7); c.lineWidth = 10; c.strokeStyle = CORAL; c.stroke() }
  shout(pen, hit ? 'DÔ!' : passed < 500 ? 'KÉO!' : 'Hò…', mid.x, high, { size: hit ? 104 : 62, colour: hit ? GOLD : CORAL, scale: 1 })
  const rest = Math.ceil((ROPE_LIMIT_MS - passed) / 1000)
  if (rest <= 10) shout(pen, String(rest), view.w - 90, 90, { size: 100, mono: true, colour: BAD })
}

function birdHud(pen: Crayon, show: Show, now: number, view: View) {
  const mid = { x: view.w / 2, y: view.h / 2 }
  const tall = isTall(view)
  const trying = show.phase === 'try'
  const between = show.phase === 'count' && show.round > 0
  shout(pen, trying ? 'Bấm nút +1 ba lần, rồi bấm Xong' : 'Có bao nhiêu con chim?', mid.x, 80, { size: 72, colour: trying ? CORAL : '#5C9BE0', max: view.w - 60 })
  const rule = ['Chim màu gì cũng là chim.', 'Táo, bướm, máy bay giấy thì không đếm.']
  if (trying) (tall ? rule : [rule.join(' ')]).forEach((s, i) => text(pen, s, mid.x, mid.y + 250 + i * 60, { size: 42, edge: true, max: view.w - 80 }))
  if (between) shout(pen, `Câu ${show.round + 1}/${show.rounds}`, mid.x, mid.y, { size: 170, colour: CORAL, scale: pop((now - show.since) / 260) })
  else countdown(pen, show, now, show.phase === 'play' ? { x: mid.x, y: -200 } : mid, 1)

  if (show.phase === 'reveal') {
    const sky = skyBox(view)
    const n = called(show, now)
    roll(show.flyers).slice(0, n).forEach((f, i) => {
      // They stopped where they were when the last one had finished.
      const at = place(f, (show.since - show.startAt) / 1000)
      const { x, y } = sky.at(at.x, at.y)
      const size = Math.max(40, f.size * sky.unit * 0.5)
      text(pen, String(i + 1), x, y - f.size * sky.unit * 0.1, { size, mono: true, edge: true, scale: i === n - 1 ? pop((now - show.since - 500 - i * show.callMs) / 160) : 1 })
    })
    if (n) shout(pen, String(n), mid.x, tall ? 210 : 210, { size: 150, mono: true, colour: answerKnown(show, now) ? GOOD : CORAL })
  }

  const racers = show.racers
  // Upright there is room for two next to each other.
  const across = tall ? Math.min(2, racers.length) : racers.length
  const gap = 24, w = Math.min(430, (view.w - gap * (across + 1)) / across), h = 150
  const x0 = mid.x - (w * across + gap * (across - 1)) / 2
  const lines = Math.ceil(racers.length / across)
  racers.forEach((p, i) => {
    const x = x0 + (i % across) * (w + gap), y = view.h - 26 - (h + gap) * (lines - Math.floor(i / across)) + gap
    const done = trying ? p.ready : p.ms !== null || show.phase === 'reveal'
    plate(pen, x, y, w, h, done ? FACES[p.face].back : '#FFFFFF')
    icon(pen, p.face, x + 74, y + 60, 48)
    text(pen, show.here(p) ? named(p) : 'mất kết nối', x + 74, y + 128, { size: 28, max: 132 })
    if (trying && p.ready) tick(pen, x + w - 90, y + h / 2, 46, true)
    else if (show.phase !== 'count') text(pen, String(p.count), x + w / 2 + 30, y + h / 2 + 4, { size: done ? 104 : 84, mono: true, alpha: done ? 1 : 0.5 })
    if (!trying && answerKnown(show, now)) {
      tick(pen, x + w - 54, y + 46, 30, p.right)
      const took = `${seconds(p.times[show.round] ?? 0)}s${p.right ? '' : ` +${WRONG_MS / 1000}`}`
      text(pen, took, x + w - 20, y + 122, { size: 28, mono: true, align: 'right' })
    } else if (show.phase === 'play' && done) text(pen, 'Xong', x + w - 20, y + 122, { size: 28, align: 'right' })
  })
}

const scoreOf = (p: Player, show: Show) => (show.game === 'quan-giay' ? (p.ms !== null ? `${seconds(p.ms)} giây` : `${thickness(p.turns, show.goal).toFixed(1)} mm`) : show.game === 'ru-ngu' ? (p.ms !== null ? `${seconds(p.ms)} giây` : `ngủ được ${Math.floor(p.turns)}%`) : show.game === 'den-do' || show.game === 'bung-pho' || show.game === 'di-day' ? (p.ms !== null ? `${seconds(p.ms)} giây` : `${Math.floor((p.turns / show.goal) * 100)}% đường`) : show.game === 'cau-ca' ? (p.ms !== null ? `${seconds(p.ms)} giây` : `${Math.floor(p.turns)}/${show.goal} con`) : show.soccer ? `${show.soccer.points[p.side]} bàn` : show.volley ? `${show.volley.points[p.side]} điểm` : show.game === 'thuyen-rong' ? (p.ms !== null ? `về đích ${seconds(p.ms)} giây` : p.rank === 1 ? 'hoà' : `chèo được ${Math.floor(show.dragon?.boats[p.side].m ?? 0)} mét`) : show.game === 'keo-co' ? (p.ms !== null ? `thắng sau ${seconds(p.ms)} giây` : p.rank === 1 ? 'hoà' : 'ngã xuống bùn') : scoreText(show.game, total(p)))
/** What else there is to say about it. */
const noteOf = (p: Player, show: Show) => (show.game === 'dem-chim' ? (p.wrong ? `sai ${p.wrong} câu` : 'đúng hết') : show.game === 'dap-nieu' ? (p.slips ? `hụt ${p.slips} lần` : 'không hụt lần nào') : show.game === 'den-do' ? (p.count ? `bị bắt ${p.count} lần` : 'không bị bắt') : show.game === 'di-day' ? (readWalk(p.count).falls ? `rơi ${readWalk(p.count).falls} lần` : 'không rơi lần nào') : show.game === 'nho-dieu' ? (p.slips ? `sai ${p.slips} động tác` : 'không sai động tác nào') : show.game === 'bom-bong' ? (p.slips ? `nổ ${p.slips} quả` : 'không nổ quả nào') : show.game === 'bung-pho' ? (readTray(p.count).spills ? `đổ ${readTray(p.count).spills} tô` : 'không đổ giọt nào') : '')

const racerTotal = (show: Show) => (show.racers[0] ? total(show.racers[0]) : 0)
function boardHud(pen: Crayon, show: Show, now: number, view: View) {
  const t = (now - show.since) / 1000
  const game = gameInfo(show.game)
  const alone = show.racers.length === 1
  const tall = isTall(view)
  const { cup } = show, final = !!cup?.final, trip = cup !== null && cup.trip !== null, most = (cup?.games.length ?? 0) * 3
  // The record stands beside the name of the game: below the title whoever jumps would be in front of it.
  const best = show.best[`${show.game}-${show.size}`], old = best && !show.record && !final && !cup?.teams ? `Kỷ lục: ${scoreText(show.game, best.ms)}, ${best.name}` : ''
  text(pen, final ? (trip ? 'Hết Hành trình đồng đội' : 'Giải đấu kết thúc') : `${cup ? `${trip ? 'Hành trình' : 'Giải đấu'}, ${show.double ? 'ván cuối điểm nhân đôi' : `game ${cup.at + 1}/${cup.games.length}`} · ` : ''}${game.name} · ${game.sizes[show.size]}${old && !tall ? ` · ${old}` : ''}`, view.w / 2, 40, { size: 38, edge: true, max: view.w - 60 })
  const points = (p: Player) => (trip ? `+${p.won} sao` : `${cup ? p.cup : p.points} điểm${p.won ? ` (+${p.won})` : ''}`)
  const winners = show.racers.filter((p) => p.rank === 1)
  const teams = cup?.teams ?? null
  const title = final ? (trip ? `${tripTitle(cup?.trip ?? 0, cup?.games.length ?? 1)}!` : teams ? (teams[0] === teams[1] ? 'Hai đội ngang tài!' : `${winners.map((p) => p.name).join(' và ')} vô địch!`) : winners.length === 1 ? `${winners[0].name} vô địch!` : 'Đồng vô địch!') : show.record ? `Kỷ lục mới của ${show.record.name}!` : alone ? 'Xong rồi!' : show.together ? crewTitle(show.game, racerTotal(show)) : show.volley && winners.length < show.racers.length ? `${TEAM_NAMES[winners[0]?.side ?? 0]} thắng!` : show.dragon && winners.length < show.racers.length ? `${SIDE_NAMES[winners[0]?.side ?? 0]} thắng!` : winners.length < show.racers.length ? `${winners.map((p) => p.name).join(' và ')} thắng!` : 'Hoà nhau!'
  shout(pen, title, view.w / 2, 168, { size: 112, colour: GOLD, scale: pop(t * 3), max: view.w - 100 })
  if (trip) text(pen, `Cả đội gom được ${cup?.trip ?? 0}/${most} sao`, view.w / 2, 254, { size: 46, edge: true, max: view.w - 80 })
  if (teams) text(pen, `${TEAMS[0].mark} ${TEAMS[0].name} ${teams[0]} – ${teams[1]} ${TEAMS[1].name} ${TEAMS[1].mark}`, view.w / 2, 254, { size: 42, edge: true, max: view.w - 80 })
  for (const { p, x, y, scale } of row(show, view)) {
    const high = tier(p, scale)
    if (!alone && !show.together && !trip && high > 50 && !(final && p.rank === 1)) shout(pen, String(p.rank), x, y - high / 2 + 12, { size: Math.min(84, high * 0.62), colour: CORAL, mono: true })
    if (tall) continue
    const more = noteOf(p, show), lines = final ? [named(p), ...(p.title ? [p.title] : []), ...(trip ? [] : [`${p.cup} điểm`])] : [named(p), scoreOf(p, show) + (more && `, ${more}`), ...(alone ? [] : [points(p)])]
    lines.forEach((s, i) => text(pen, s, x, y + 54 + i * 40 + (i ? 6 : 0), { size: i ? 30 : 44, edge: true, max: 340 * scale }))
  }
  // Upright the animals stand too close for so much text: a list below them.
  if (tall) {
    const top = groundOf(show, view) + 50, step = Math.min(150, (view.h - top - 90) / show.racers.length)
    show.racers.slice().sort((a, b) => a.rank - b.rank).forEach((p, i) => {
      const y = top + i * step, h = step - 16, at = y + h / 2
      plate(pen, 40, y, view.w - 80, h, FACES[p.face].back)
      icon(pen, p.face, 110, at - 4, Math.min(48, h * 0.4))
      text(pen, named(p), 175, at, { size: 46, align: 'left', max: 300 })
      if (final && trip) return
      if (final) {
        text(pen, `${p.cup} điểm`, view.w - 75, p.title ? at - 20 : at, { size: 46, align: 'right', max: 300 })
        if (p.title) text(pen, p.title, view.w - 75, at + 28, { size: 32, align: 'right', max: 400, colour: SOFT })
        return
      }
      const score = scoreOf(p, show)
      const note = noteOf(p, show)
      text(pen, score, alone ? view.w - 75 : 680, note ? at - 20 : at, { size: 40, align: 'right', max: 260 })
      if (note) text(pen, note, alone ? view.w - 75 : 680, at + 26, { size: 30, align: 'right', max: 260, colour: SOFT })
      if (!alone) text(pen, points(p), view.w - 75, at, { size: 38, align: 'right', max: 230 })
    })
  }
  if (old && tall && !trip) text(pen, old, view.w / 2, 258, { size: 32, edge: true })
  const lead = show.captain, wait = show.nextIn
  const words = show.next && wait !== null ? `Tiếp theo: ${gameInfo(show.next).name}, sau ${Math.ceil(wait / 1000)} giây${cup && !trip && cup.at + 2 === cup.games.length ? ', ván cuối điểm nhân đôi' : ''}` : wait !== null ? `${trip ? 'Tổng kết' : 'Trao cúp'} sau ${Math.ceil(wait / 1000)} giây` : lead && `${lead.name} chọn "${final ? (trip ? 'Đi chuyến nữa' : 'Đấu giải nữa') : 'Chơi lại'}" hoặc "Đổi game" trên điện thoại`
  if (words) text(pen, words, view.w / 2, view.h - 26, { size: 30, edge: true, max: view.w - 80 })
}

function lobbyHud(pen: Crayon, show: Show, view: View) {
  for (const { p, x, y, scale } of row(show, view)) {
    label(pen, p.name, x, y + 52, 42, '#FFFFFF', undefined, 320 * scale)
    const note = p.bot ? 'bạn máy' : !show.here(p) ? 'mất kết nối' : p === show.captain ? 'đang chọn game' : p.like ? `xin chơi ${gameInfo(p.like).name}` : p.points ? `${p.points} điểm` : 'sẵn sàng'
    text(pen, p.kid ? `bé, ${note}` : note, x, y + 112, { size: 32, edge: true, max: 320 * scale })
  }
}

export function drawHud(pen: Crayon, show: Show, now: number, view: View) {
  if (show.phase === 'lobby') lobbyHud(pen, show, view)
  else if (show.phase === 'board') boardHud(pen, show, now, view)
  else if (show.game === 'quan-giay') paperHud(pen, show, now, view)
  else if (show.game === 'den-do' || show.game === 'bung-pho') runHud(pen, show, now, view)
  else if (show.game === 'nhay-day') skipHud(pen, show, now, view)
  else if (show.game === 'di-day') wireHud(pen, show, now, view)
  else if (show.game === 'bom-bong') pumpHud(pen, show, now, view)
  else if (show.game === 'chuyen-bom') bombHud(pen, show, now, view)
  else if (show.game === 'go-trong') drumHud(pen, show, now, view)
  else if (show.game === 'nho-dieu') danceHud(pen, show, now, view)
  else if (show.game === 'nem-vong') ringHud(pen, show, now, view)
  else if (show.game === 'huc-vang') sumoHud(pen, show, now, view)
  else if (show.game === 'cheo-thuyen') raftHud(pen, show, now, view)
  else if (show.keep) keepHud(pen, show, now, view)
  else if (show.beast) beastHud(pen, show, now, view)
  else if (show.tower) towerHud(pen, show, now, view)
  else if (show.saw) sawHud(pen, show, now, view)
  else if (show.mime) mimeHud(pen, show, now, view)
  else if (show.ship) shipHud(pen, show, now, view)
  else if (show.mind) mindHud(pen, show, now, view)
  else if (show.sketch) sketchHud(pen, show, now, view)
  else if (show.band) bandHud(pen, show, now, view)
  else if (show.ghosts) ghostHud(pen, show, now, view)
  else if (show.maze) mazeHud(pen, show, now, view)
  else if (show.platter) platterHud(pen, show, now, view)
  else if (show.soccer) soccerHud(pen, show, now, view)
  else if (show.volley) volleyHud(pen, show, now, view)
  else if (show.dragon) dragonHud(pen, show, now, view)
  else if (show.game === 'ru-ngu') lullHud(pen, show, now, view)
  else if (show.game === 'mochi-bao') orderHud(pen, show, now, view)
  else if (show.game === 'hung-qua') fruitHud(pen, show, now, view)
  else if (show.game === 'keo-co') tugHud(pen, show, now, view)
  else if (show.game === 'rot-tra') teaHud(pen, show, now, view)
  else if (show.game === 'cau-ca') fishHud(pen, show, now, view)
  else if (show.game === 'dap-nieu') potHud(pen, show, now, view)
  else birdHud(pen, show, now, view)
}

/** Only tells how full a roll looks; kept next to the numbers that must agree with it. */
export const fullness = (p: Player, show: Show) => (show.phase === 'reveal' || show.phase === 'board' ? clamp(p.turns / show.goal) : amountOf(p, show))
