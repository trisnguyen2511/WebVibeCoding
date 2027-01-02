// Real Action — words and numbers on the TV, drawn on a plain canvas over either picture.
import { place, roll } from '@/lib/games/real-action/birds'
import { gameInfo, seconds, thickness, WRONG_MS } from '@/lib/games/real-action/games'
import { FALL_STEPS, RUN_LIMIT_MS } from '@/lib/games/real-action/lights'
import { TRY_STEPS, TRY_SWINGS, TRY_TURNS } from '@/lib/games/real-action/pace'
import { total, type Player, type Show } from '@/lib/games/real-action/show'
import { face as drawFace } from './flat/animals'
import { amountOf, answerKnown, called, clamp, FACES, fair, groundOf, isTall, measured, oops, panels, pop, road, row, RUN_KNOWN_MS, skyBox, type Spot, WHISTLE, type Box, type View } from './look'

type Ctx = CanvasRenderingContext2D
const INK = '#14141F'
const GOOD = '#1E9E4A'
const BAD = '#D93A3A'

let fonts: { display: string; mono: string } | null = null
function font(kind: 'display' | 'mono', size: number) {
  if (!fonts) {
    const css = getComputedStyle(document.body)
    const of = (name: string, rest: string) => `${css.getPropertyValue(name).trim() || rest}, ${rest}`
    fonts = { display: of('--font-space-grotesk', 'sans-serif'), mono: of('--font-jetbrains-mono', 'monospace') }
  }
  return `700 ${Math.round(size)}px ${fonts[kind]}`
}

const tagOf = (p: Player) => FACES[p.face].tag ?? FACES[p.face].main

interface Style { size: number; colour?: string; edge?: string; mono?: boolean; align?: CanvasTextAlign; max?: number; alpha?: number; scale?: number }
/** Centred on y. With an edge it reads on any picture. */
export function text(ctx: Ctx, s: string, x: number, y: number, o: Style) {
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha *= o.alpha ?? 1
  const k = o.scale ?? 1
  ctx.font = font(o.mono ? 'mono' : 'display', o.size)
  ctx.textAlign = o.align ?? 'center'
  ctx.textBaseline = 'middle'
  const wide = ctx.measureText(s).width
  const fit = o.max && wide > o.max ? o.max / wide : 1
  ctx.scale(k * fit, k * fit)
  if (o.edge) {
    ctx.lineJoin = 'round'
    ctx.lineWidth = o.size * 0.18
    ctx.strokeStyle = o.edge
    ctx.strokeText(s, 0, 0)
  }
  ctx.fillStyle = o.colour ?? INK
  ctx.fillText(s, 0, 0)
  ctx.restore()
}

export function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + q, y)
  ctx.arcTo(x + w, y, x + w, y + h, q)
  ctx.arcTo(x + w, y + h, x, y + h, q)
  ctx.arcTo(x, y + h, x, y, q)
  ctx.arcTo(x, y, x + w, y, q)
  ctx.closePath()
}
function plate(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, edge?: string) {
  rounded(ctx, x, y, w, h, 24)
  ctx.fillStyle = fill
  ctx.fill()
  if (edge) { ctx.lineWidth = 6; ctx.strokeStyle = edge; ctx.stroke() }
}

function tick(ctx: Ctx, x: number, y: number, r: number, ok: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const [width, colour] of [[r * 0.62, '#FFFFFF'], [r * 0.36, ok ? GOOD : BAD]] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = colour
    ctx.beginPath()
    if (ok) { ctx.moveTo(-r * 0.7, 0); ctx.lineTo(-r * 0.15, r * 0.55); ctx.lineTo(r * 0.8, -r * 0.6) }
    else { ctx.moveTo(-r * 0.55, -r * 0.55); ctx.lineTo(r * 0.55, r * 0.55); ctx.moveTo(r * 0.55, -r * 0.55); ctx.lineTo(-r * 0.55, r * 0.55) }
    ctx.stroke()
  }
  ctx.restore()
}

function nameTag(ctx: Ctx, p: Player, b: Box, k: number) {
  const size = 40 * k
  ctx.font = font('display', size)
  const w = Math.min(ctx.measureText(p.name).width + 110 * k, b.w - 30)
  plate(ctx, b.x + 24 * k, b.y + 24 * k, w, 76 * k, tagOf(p))
  drawFace(ctx, p.face, b.x + 62 * k, b.y + 64 * k, 27 * k)
  text(ctx, p.name, b.x + 100 * k, b.y + 64 * k, { size, colour: '#FFFFFF', align: 'left', max: w - 90 * k })
}

const scaleOf = (b: Box) => Math.min(1, b.w / 700, b.h / 620)

/** 3, 2, 1, and the shout that starts it. */
function countdown(ctx: Ctx, show: Show, now: number, at: { x: number; y: number }, k: number) {
  const left = show.startAt - now
  if (show.phase === 'count' && left < 3000) {
    const n = Math.ceil(left / 1000)
    const t = 1 - (left / 1000 - (n - 1))
    text(ctx, String(Math.max(1, n)), at.x, at.y, { size: 260 * k, colour: '#FFFFFF', edge: INK, mono: true, scale: pop(t * 4), alpha: clamp((1 - t) * 4) })
  } else if (show.phase === 'play' && now - show.startAt < 900) {
    const t = (now - show.startAt) / 900
    text(ctx, gameInfo(show.game).go, at.x, at.y, { size: 200 * k, colour: '#FFFFFF', edge: INK, scale: pop(t * 5), alpha: clamp((1 - t) * 4) })
  }
}

function paperHud(ctx: Ctx, show: Show, now: number, view: View) {
  const racers = show.racers
  panels(racers.length, view).forEach((b, i) => {
    const p = racers[i]
    const k = scaleOf(b)
    const mid = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
    nameTag(ctx, p, b, k)
    if (!show.here(p)) text(ctx, 'Mất kết nối, đang chờ…', mid.x, b.y + 140 * k, { size: 34 * k, colour: BAD, edge: '#FFFFFF' })
    if (show.phase === 'try') {
      const w = Math.min(b.w - 40, 560 * k), h = 150 * k
      const x = mid.x - w / 2, y = b.y + b.h - h - 30 * k
      plate(ctx, x, y, w, h, '#FFFFFF', FACES[p.face].dark)
      if (p.ready) {
        tick(ctx, x + 84 * k, y + h / 2, 44 * k, true)
        text(ctx, 'Xong! Chờ bạn nhé', x + 150 * k, y + h / 2, { size: 42 * k, align: 'left', max: w - 170 * k })
      } else {
        const r = 46 * k, done = clamp(p.shown / TRY_TURNS)
        ctx.lineWidth = 16 * k
        ctx.strokeStyle = '#E3E3EC'
        ctx.beginPath(); ctx.arc(x + 84 * k, y + h / 2, r, 0, 7); ctx.stroke()
        ctx.strokeStyle = FACES[p.face].main
        ctx.beginPath(); ctx.arc(x + 84 * k, y + h / 2, r, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2); ctx.stroke()
        text(ctx, p.shaky ? 'Xoay tròn nhé, đừng lắc' : 'Xoay tròn tay thử 3 vòng', x + 156 * k, y + h * 0.36, { size: 42 * k, align: 'left', max: w - 175 * k })
        text(ctx, 'Nắm thật chắc điện thoại', x + 156 * k, y + h * 0.7, { size: 32 * k, align: 'left', colour: '#55556A', max: w - 175 * k })
      }
    }
    countdown(ctx, show, now, mid, k)
    if (show.phase === 'play' && p.shaky) text(ctx, 'Xoay tròn, đừng lắc!', mid.x, b.y + b.h - 90 * k, { size: 60 * k, colour: '#FFFFFF', edge: BAD, max: b.w - 40 })
    if (show.phase === 'reveal') {
      const t = (now - show.since) / 1000
      if (t < WHISTLE.ruler) text(ctx, 'HẾT GIỜ!', mid.x, mid.y, { size: 150 * k, colour: '#FFFFFF', edge: INK, scale: pop(t * 4), max: b.w - 30 })
      if (t > WHISTLE.touch) {
        const sure = t > WHISTLE.known
        const final = thickness(p.turns, show.goal)
        const mm = sure ? final : Math.floor(final * measured(show, now) * 10) / 10
        const w = 330 * k, h = 120 * k, x = b.x + b.w - w - 26 * k, y = b.y + (b.w < 720 ? 120 : 26) * k
        plate(ctx, x, y, w, h, '#FFFFFF', FACES[p.face].dark)
        text(ctx, `${mm.toFixed(1)} mm`, x + w / 2, y + h / 2 + 4 * k, { size: 64 * k, mono: true, colour: sure ? BAD : INK })
      }
      if (t > WHISTLE.result) {
        const s = pop((t - WHISTLE.result) * 2.5)
        text(ctx, racers.length > 1 ? `Hạng ${p.rank}` : p.ms !== null ? `${seconds(p.ms)} giây` : 'Hết giờ', mid.x, b.y + b.h - 120 * k, { size: (p.rank === 1 ? 130 : 96) * k, colour: '#FFFFFF', edge: p.rank === 1 ? GOOD : '#55556A', scale: s, max: b.w - 30 })
      }
    }
  })
  // Lines between the players.
  ctx.fillStyle = '#FFFFFF'
  const cut = racers.length === 2 || racers.length === 3
  if (cut && isTall(view)) for (let i = 1; i < racers.length; i++) ctx.fillRect(0, (view.h / racers.length) * i - 4, view.w, 8)
  else if (cut) for (let i = 1; i < racers.length; i++) ctx.fillRect((view.w / racers.length) * i - 4, 0, 8, view.h)
  if (racers.length === 4) { ctx.fillRect(view.w / 2 - 4, 0, 8, view.h); ctx.fillRect(0, view.h / 2 - 4, view.w, 8) }
  const left = show.phase === 'play' ? Math.ceil((60000 - (now - show.startAt)) / 1000) : 99
  if (left <= 10) text(ctx, String(left), view.w / 2, 80, { size: 110, mono: true, colour: '#FFFFFF', edge: BAD })
}

const LAMPS = [['do', '#FF3B30', 'ĐỨNG IM!'], ['vang', '#FFC21A', 'SẮP ĐỎ!'], ['xanh', '#2FD15B', 'CHẠY!']] as const

function runHud(ctx: Ctx, show: Show, now: number, view: View, spots?: readonly Spot[]) {
  const racers = show.racers
  const tall = isTall(view)
  const way = road(racers.length, view)
  const mid = { x: view.w / 2, y: view.h / 2 }
  const trying = show.phase === 'try', over = show.phase === 'reveal', known = over && now - show.since > RUN_KNOWN_MS
  // Runners side by side: the label further back moves up, out of the way of the one in front.
  let above = Infinity
  const tops = racers.map(() => 0)
  for (let i = racers.length - 1; i >= 0; i--) {
    const at = spots?.[i] ?? way.spot(i, trying ? 0 : racers[i].shown / show.goal)
    const top = at.y - 440 * at.scale - 24
    tops[i] = above = spots ? Math.min(top, above - 76) : top
  }
  racers.forEach((p, i) => {
    const { x, scale } = spots?.[i] ?? way.spot(i, trying ? 0 : p.shown / show.goal)
    const top = tops[i]
    const size = clamp(46 * (scale + 0.35), 30, 44)
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_STEPS}`) : ''
    ctx.font = font('display', size)
    const words = note ? `${p.name} · ${note}` : p.name
    const wide = ctx.measureText(words).width + 34
    const at = clamp(x, wide / 2 + 12, view.w - wide / 2 - 12)
    if (known && racers.length > 1) text(ctx, `Hạng ${p.rank}`, at, top, { size: size * 1.6, colour: '#FFFFFF', edge: p.rank === 1 ? GOOD : '#55556A', scale: pop((now - show.since - RUN_KNOWN_MS) / 350) })
    else if (oops(p, show, now)) text(ctx, 'Bị bắt!', at, top, { size: size * 1.7, colour: '#FFFFFF', edge: BAD, scale: pop((now - p.caughtAt) / 250) })
    else {
      plate(ctx, at - wide / 2, top - size * 0.75, wide, size * 1.5, p.ready && trying ? GOOD : tagOf(p))
      text(ctx, words, at, top + 2, { size, colour: '#FFFFFF' })
    }
  })
  if (trying) {
    const lines = ['Chạy tại chỗ thử 6 bước', `Đèn đỏ mà nhúc nhích là lùi ${FALL_STEPS} bước`]
    lines.forEach((s, i) => text(ctx, s, mid.x, 74 + i * 76, { size: i ? 44 : 68, colour: INK, edge: '#FFFFFF', max: view.w - 60 }))
    return
  }
  if (over) {
    const first = racers.filter((p) => p.rank === 1)
    const title = racers.every((p) => p.ms === null) ? 'Hết giờ!' : first.length === 1 ? `${first[0].name} về đích!` : 'Cùng về đích!'
    text(ctx, title, mid.x, tall ? 230 : 130, { size: 130, colour: '#FFFFFF', edge: '#4C1D95', scale: pop((now - show.since) / 300), max: view.w - 80 })
    return
  }
  // The lights, as large as they can be: this is what everybody watches.
  const lamp = show.phase === 'play' ? show.light : null
  const r = tall ? 62 : 54, x0 = mid.x - (tall ? 0 : 330), y = 96
  plate(ctx, x0 - r * 3.6, y - r - 16, r * 7.2, r * 2 + 32, '#20212E')
  LAMPS.forEach(([light, colour], i) => {
    ctx.fillStyle = lamp?.light === light ? colour : '#3A3C4E'
    ctx.beginPath(); ctx.arc(x0 + (i - 1) * r * 2.25, y, r, 0, 7); ctx.fill()
  })
  const word = LAMPS.find(([light]) => light === lamp?.light)
  if (word && lamp) text(ctx, word[2], tall ? mid.x : mid.x + 190, tall ? 260 : y, { size: 128, colour: '#FFFFFF', edge: word[0] === 'do' ? BAD : word[0] === 'vang' ? '#A86400' : GOOD, scale: pop((now - show.startAt - lamp.at) / 180) })
  countdown(ctx, show, now, show.phase === 'play' ? { x: 0, y: -300 } : mid, 1)
  const left = show.phase === 'play' ? Math.ceil((RUN_LIMIT_MS - (now - show.startAt)) / 1000) : 99
  if (left <= 10) text(ctx, String(left), view.w - 90, 96, { size: 100, mono: true, colour: '#FFFFFF', edge: BAD })
}

function potHud(ctx: Ctx, show: Show, now: number, view: View) {
  const racers = show.racers, tall = isTall(view), way = fair(racers.length, view), trying = show.phase === 'try'
  const mid = { x: view.w / 2, y: view.h / 2 }
  racers.forEach((p, i) => {
    const { x, y, scale } = way.spot(i)
    const size = clamp(50 * scale, 30, 46), under = y + size * 1.1
    const note = !show.here(p) ? 'mất kết nối' : trying ? (p.ready ? 'xong!' : `${Math.floor(p.turns)}/${TRY_SWINGS}`) : ''
    const words = note ? `${p.name} · ${note}` : p.name
    ctx.font = font('display', size)
    const wide = Math.min(ctx.measureText(words).width + 34, view.w / racers.length - 12)
    plate(ctx, x - wide / 2, under - size * 0.75, wide, size * 1.5, p.ready && trying ? GOOD : tagOf(p))
    text(ctx, words, x, under + 2, { size, colour: '#FFFFFF', max: wide - 20 })
    if (!p.blow || trying || show.phase === 'count') return
    const since = now - (p.ms === null ? show.since : show.startAt + p.ms)
    const said = { hit: p.ms === null ? '' : `${seconds(p.ms - show.cue.pot)}s`, early: 'Sớm quá!', bee: 'Ui da, ong!', asleep: 'Ngủ quên!' }[p.blow]
    text(ctx, said, x + 30 * scale, y - 590 * scale, { size: clamp(104 * scale, 50, 104), colour: '#FFFFFF', edge: p.blow === 'hit' ? GOOD : BAD, mono: p.blow === 'hit', scale: pop(since / 260), max: view.w / racers.length - 16 })
  })
  if (trying) {
    ;['Vung tay thử 2 lần', 'Niêu hiện ra thì đập, tổ ong thì nhịn'].forEach((s, i) => text(ctx, s, mid.x, 66 + i * 68, { size: i ? 42 : 64, colour: INK, edge: '#FFFFFF', max: view.w - 60 }))
    return
  }
  text(ctx, `Hiệp ${show.round + 1}/${show.rounds}`, tall ? mid.x : 150, 66, { size: 54, colour: INK, edge: '#FFFFFF' })
  if (show.phase === 'count' || now - show.startAt < 900) countdown(ctx, show, now, mid, tall ? 0.7 : 0.9)
}

function birdHud(ctx: Ctx, show: Show, now: number, view: View) {
  const mid = { x: view.w / 2, y: view.h / 2 }
  const tall = isTall(view)
  const trying = show.phase === 'try'
  const between = show.phase === 'count' && show.round > 0
  text(ctx, trying ? 'Bấm nút +1 ba lần, rồi bấm Xong' : 'Có bao nhiêu con chim?', mid.x, 74, { size: 64, colour: INK, edge: '#FFFFFF', max: view.w - 60 })
  const rule = ['Chim màu gì cũng là chim.', 'Táo, bướm, máy bay giấy thì không đếm.']
  if (trying) (tall ? rule : [rule.join(' ')]).forEach((s, i) => text(ctx, s, mid.x, mid.y + 250 + i * 60, { size: 42, colour: INK, edge: '#FFFFFF', max: view.w - 80 }))
  if (show.phase === 'count' && !between && show.startAt - now > 3000) text(ctx, 'Chuẩn bị…', mid.x, mid.y, { size: 120, colour: '#FFFFFF', edge: INK })
  if (between) text(ctx, `Câu ${show.round + 1}/${show.rounds}`, mid.x, mid.y, { size: 170, colour: '#FFFFFF', edge: INK, scale: pop((now - show.since) / 260) })
  else countdown(ctx, show, now, show.phase === 'play' ? { x: mid.x, y: -200 } : mid, 1)

  if (show.phase === 'reveal') {
    const box = skyBox(view)
    const n = called(show, now)
    roll(show.flyers).slice(0, n).forEach((f, i) => {
      // They stopped where they were when the last one had finished.
      const at = place(f, (show.since - show.startAt) / 1000)
      const { x, y } = box.at(at.x, at.y)
      const size = Math.max(40, f.size * box.unit * 0.5)
      text(ctx, String(i + 1), x, y - f.size * box.unit * 0.1, { size, mono: true, colour: '#FFFFFF', edge: INK, scale: i === n - 1 ? pop((now - show.since - 500 - i * show.callMs) / 160) : 1 })
    })
    if (n) text(ctx, String(n), mid.x, tall ? 200 : 190, { size: 150, mono: true, colour: '#FFFFFF', edge: answerKnown(show, now) ? GOOD : INK })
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
    plate(ctx, x, y, w, h, done ? tagOf(p) : '#FFFFFF', FACES[p.face].dark)
    drawFace(ctx, p.face, x + 74, y + 66, 44)
    const colour = done ? '#FFFFFF' : INK
    text(ctx, show.here(p) ? p.name : 'mất kết nối', x + 74, y + 126, { size: 26, colour, max: 132 })
    if (trying && p.ready) tick(ctx, x + w - 90, y + h / 2, 46, true)
    else if (show.phase !== 'count') text(ctx, String(p.count), x + w / 2 + 30, y + h / 2 + 4, { size: done ? 104 : 84, mono: true, colour, alpha: done ? 1 : 0.5 })
    if (!trying && answerKnown(show, now)) {
      tick(ctx, x + w - 60, y + 44, 34, p.right)
      const took = `${seconds(p.times[show.round] ?? 0)}s${p.right ? '' : ` +${WRONG_MS / 1000}`}`
      text(ctx, took, x + w - 20, y + 122, { size: 28, mono: true, colour, align: 'right' })
    } else if (show.phase === 'play' && done) text(ctx, 'Xong', x + w - 20, y + 122, { size: 28, colour, align: 'right' })
  })
}

const scoreOf = (p: Player, show: Show) => (show.game === 'quan-giay' ? (p.ms !== null ? `${seconds(p.ms)} giây` : `${thickness(p.turns, show.goal).toFixed(1)} mm`) : show.game === 'den-do' ? (p.ms !== null ? `${seconds(p.ms)} giây` : `${Math.floor((p.turns / show.goal) * 100)}% đường`) : `${seconds(total(p))} giây`)
/** What else there is to say about it. */
const noteOf = (p: Player, show: Show) => (show.game === 'dem-chim' ? (p.wrong ? `sai ${p.wrong} câu` : 'đúng hết') : show.game === 'dap-nieu' ? (p.slips ? `hụt ${p.slips} lần` : 'không hụt lần nào') : show.game === 'den-do' ? (p.count ? `bị bắt ${p.count} lần` : 'không bị bắt') : '')

function boardHud(ctx: Ctx, show: Show, now: number, view: View) {
  const t = (now - show.since) / 1000
  const game = gameInfo(show.game)
  const alone = show.racers.length === 1
  const tall = isTall(view)
  text(ctx, `${game.name} · ${game.sizes[show.size]}`, view.w / 2, 70, { size: 46, colour: '#FFFFFF', alpha: 0.85 })
  const winners = show.racers.filter((p) => p.rank === 1)
  const title = show.record ? `Kỷ lục mới của ${show.record.name}!` : alone ? 'Xong rồi!' : winners.length === 1 ? `${winners[0].name} thắng!` : 'Hoà nhau!'
  text(ctx, title, view.w / 2, 170, { size: 120, colour: '#FFFFFF', edge: '#4C1D95', scale: pop(t * 3), max: view.w - 100 })
  for (const { p, x, y, scale } of row(show, view)) {
    const score = scoreOf(p, show)
    if (!alone) text(ctx, `Hạng ${p.rank}`, x, y - 500 * scale, { size: 62 * scale, colour: '#FFFFFF', edge: p.rank === 1 ? GOOD : '#3F3F55' })
    if (tall) continue
    const more = noteOf(p, show) && `, ${noteOf(p, show)}`
    text(ctx, p.name, x, y + 38, { size: 44, colour: '#FFFFFF', max: 300 * scale })
    text(ctx, score + more, x, y + 84, { size: 34, colour: '#FFFFFF', max: 330 * scale })
    if (!alone) text(ctx, `${p.points} điểm${p.won ? `  (+${p.won})` : ''}`, x, y + 126, { size: 34, colour: '#FFFFFF', alpha: 0.9, max: 320 * scale })
  }
  // Upright the animals stand too close for so much text: a list below them.
  if (tall) {
    const top = groundOf(show, view) + 40, step = Math.min(150, (view.h - top - 90) / show.racers.length)
    show.racers.slice().sort((a, b) => a.rank - b.rank).forEach((p, i) => {
      const y = top + i * step, h = step - 16, at = y + h / 2
      plate(ctx, 40, y, view.w - 80, h, FACES[p.face].dark)
      drawFace(ctx, p.face, 110, at, Math.min(44, h * 0.36))
      text(ctx, p.name, 175, at, { size: 46, colour: '#FFFFFF', align: 'left', max: 300 })
      const score = scoreOf(p, show)
      const note = noteOf(p, show)
      text(ctx, score, alone ? view.w - 75 : 680, note ? at - 20 : at, { size: 42, colour: '#FFFFFF', align: 'right', max: 260 })
      if (note) text(ctx, note, alone ? view.w - 75 : 680, at + 26, { size: 30, colour: '#FFFFFF', align: 'right', max: 260 })
      if (!alone) text(ctx, `${p.points} điểm${p.won ? ` (+${p.won})` : ''}`, view.w - 75, at, { size: 38, colour: '#FFFFFF', align: 'right', max: 230 })
    })
  }
  const best = show.best[`${show.game}-${show.size}`]
  if (best && !show.record) text(ctx, `Kỷ lục: ${seconds(best.ms)} giây, ${best.name}`, view.w / 2, 262, { size: 34, colour: '#FFFFFF', alpha: 0.85 })
  const lead = show.captain
  if (lead) text(ctx, `${lead.name} chọn "Chơi lại" hoặc "Đổi game" trên điện thoại`, view.w / 2, view.h - 32, { size: 32, colour: '#FFFFFF', alpha: 0.85, max: view.w - 80 })
}

function lobbyHud(ctx: Ctx, show: Show, view: View) {
  for (const { p, x, y, scale } of row(show, view)) {
    text(ctx, p.name, x, y + 46, { size: 46, colour: '#FFFFFF', alpha: show.here(p) ? 1 : 0.5, max: 300 * scale })
    const note = !show.here(p) ? 'mất kết nối' : p === show.captain ? 'đang chọn game' : p.points ? `${p.points} điểm` : 'sẵn sàng'
    text(ctx, note, x, y + 94, { size: 30, colour: '#FFFFFF', alpha: 0.85, max: 320 * scale })
  }
}

/** `spots`: where the runners stand, if not where `road` puts them. */
export function drawHud(ctx: Ctx, show: Show, now: number, view: View, spots?: readonly Spot[]) {
  if (show.phase === 'lobby') lobbyHud(ctx, show, view)
  else if (show.phase === 'board') boardHud(ctx, show, now, view)
  else if (show.game === 'quan-giay') paperHud(ctx, show, now, view)
  else if (show.game === 'den-do') runHud(ctx, show, now, view, spots)
  else if (show.game === 'dap-nieu') potHud(ctx, show, now, view)
  else birdHud(ctx, show, now, view)
}

/** Only tells how full a roll looks; kept next to the numbers that must agree with it. */
export const fullness = (p: Player, show: Show) => (show.phase === 'reveal' || show.phase === 'board' ? clamp(p.turns / show.goal) : amountOf(p, show))
