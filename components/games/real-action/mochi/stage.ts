// Real Action — the picture on the TV: everything the Mochi do, with crayons on a plain canvas.
import { place } from '@/lib/games/real-action/birds'
import { fallMs, land } from '@/lib/games/real-action/fruit'
import { duckX, FLY_MS as RING_MS, RELOAD_MS } from '@/lib/games/real-action/ring'
import { readOrder } from '@/lib/games/real-action/orders'
import { ropeAt } from '@/lib/games/real-action/skip'
import { readWalk } from '@/lib/games/real-action/balance'
import { DROP_MS, FLY_MS } from '@/lib/games/real-action/bomb'
import { isLoaf, readBlow } from '@/lib/games/real-action/drum'
import { AIR_FROM, strain } from '@/lib/games/real-action/pump'
import { DAZED_MS, driftMs } from '@/lib/games/real-action/raft'
import { feelOf, readLull } from '@/lib/games/real-action/lull'
import { DOWN_MS, readTilt } from '@/lib/games/real-action/sumo'
import { KID } from '@/lib/games/real-action/kid'
import { readTray } from '@/lib/games/real-action/tray'
import { beatAt, pullOf } from '@/lib/games/real-action/rope'
import { flow, HIDDEN_FROM, POUR_FROM } from '@/lib/games/real-action/tea'
import type { Player, Show } from '@/lib/games/real-action/show'
import { fetchFonts } from '../fonts'
import { drawHud, fullness } from '../hud'
import { AIR, band, danceStep, duckPond, stand, stream, nursery, ringOf, bombers, amountOf, armAngle, blowOf, calmly, clamp, bossOf, court, orderOf, turnersOf, yard, wires, pumps, ease, FACES, fair, field, fillOf, GLASS, groundOf, hopOf, isTall, fishOn, laneOf, orchard, layer, lineOf, MOCHI, moodOf, onRope, oops, panels, PAPER, pond, road, row, RUN_KNOWN_MS, sheet, shotOf, sizeOfFish, skyBox, teaTable, tier, unitOf, WHISTLE, type Box, type Shot, type Stage, type View } from '../look'
import { INK, box, Crayon, edgeOf, mix, oval, PAPER_WHITE, patch, vivid, wax, type Ctx, type Pt } from './crayon'
import { beastScene, dragonScene, bandScene, ghostScene, keepScene, mazeScene, mimeScene, platterScene, sawScene, shipScene, sketchScene, mindScene, towerScene, type Scene, soccerScene, volleyScene } from './crew'
import { friend, idle, type Pose } from './friends'
import { bedroom, cradleOf, boulder, hull, lotus, riverside, disc, heights, rollBall, duckery, duckling, hoop, balloon, BALLOONS, bombOf, bunOf, drumOf, loafOf, pole, pumpOf, valley, basket, crown, hall, longRope, playground, spilt, street, bee, bobber, bunting, bush, cake, cloth, cloud, confetti, drop, fish, fruit, garden, glass, hive, lake, meadow, mud, pot, puff, ripple, rope, sun, teaHouse, teapot, tugField, worm, thing, tray, trophy, twinkle } from './things'

interface Camera { x: number; y: number; zoom: number; shot: Shot }

/** Places in a player's own picture, 900 × 1000. */
const FLOOR = 880
const BODY = { x: 190, y: FLOOR - 62, scale: 1.85 }
const ROLL = { x: 492, y: 596 }
const HOLDER = { x: 765, y: 300 }
const CORE = 42
const outer = (amount: number) => CORE + 16 + amount * 128
const SHOTS: Record<Shot, Omit<Camera, 'shot'>> = {
  wide: { x: 450, y: 520, zoom: 1 },
  roll: { x: 560, y: 500, zoom: 1.35 },
  box: { x: 742, y: 320, zoom: 2.1 },
  measure: { x: 492, y: 540, zoom: 1.75 },
  result: { x: 400, y: 530, zoom: 1.05 },
}
const fit = (b: Box) => Math.min(b.w / 900, b.h / 1000)
const TEAS = ['#E59A5C', '#A9CF7E', '#DDB08A'] as const
const TIERS = ['#FFE9A8', '#FFC9D8', '#CFE9F8', '#D9EFC9'] as const

export class MochiStage implements Stage {
  private canvas: HTMLCanvasElement
  private ctx: Ctx
  private pen: Crayon
  private view: View = { w: 1920, h: 1080 }
  private cams = new Map<string, Camera>()
  private last = 0
  /** Drawing pixels per screen pixel; goes down when the TV cannot keep up. */
  private sharp = 1
  private slow = 0

  /** `rich`: for a strong machine. Finer, with lines that tremble and more confetti. */
  constructor(host: HTMLElement, private rich: boolean) {
    const canvas = this.canvas = sheet(host)
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('no canvas')
    this.ctx = ctx
    this.pen = new Crayon(ctx)
    fetchFonts(() => this.pen.forget())
    this.resize()
  }

  resize() {
    const { innerWidth: w, innerHeight: h } = window
    const ratio = Math.min(window.devicePixelRatio || 1, (this.rich ? 2560 : 1600) / Math.max(w, h)) * this.sharp
    this.canvas.width = Math.round(w * ratio)
    this.canvas.height = Math.round(h * ratio)
    this.pen.forget()
  }

  close() { this.pen.forget(); this.canvas.remove() }

  draw(show: Show, now: number) {
    const frame = this.last ? now - this.last : 16
    this.last = now
    // Two seconds of slow frames: fewer pixels instead of a jerky picture.
    this.slow = clamp(this.slow + (frame > 30 && frame < 400 ? 1 : -0.5), 0, 60)
    if (this.slow >= 55 && this.sharp > 0.5) {
      this.sharp *= 0.75
      this.slow = 0
      this.resize()
    }
    const { width, height } = this.canvas
    const k = unitOf(width, height)
    this.view = { w: width / k, h: height / k }
    const { ctx, pen } = this
    ctx.setTransform(k, 0, 0, k, 0, 0)
    ctx.globalAlpha = 1
    ctx.lineCap = ctx.lineJoin = 'round'
    pen.next()
    if (show.phase === 'lobby' || show.phase === 'board') this.people(show, now)
    else if (show.game === 'quan-giay') this.paper(show, now, frame / 1000)
    else if (show.game === 'den-do') this.road(show, now)
    else if (show.game === 'dap-nieu') this.fair(show, now)
    else if (show.game === 'cau-ca') this.pond(show, now)
    else if (show.game === 'rot-tra') this.tea(show, now)
    else if (show.game === 'keo-co') this.tug(show, now)
    else if (show.game === 'hung-qua') this.orchard(show, now)
    else if (show.game === 'bung-pho') this.street(show, now)
    else if (show.game === 'mochi-bao') this.court(show, now)
    else if (show.game === 'nhay-day') this.yard(show, now)
    else if (show.game === 'di-day') this.wire(show, now)
    else if (show.game === 'bom-bong') this.pumps(show, now)
    else if (show.game === 'chuyen-bom') this.bombs(show, now)
    else if (show.game === 'go-trong') this.drums(show, now)
    else if (show.game === 'nho-dieu') this.court(show, now)
    else if (show.game === 'nem-vong') this.rings(show, now)
    else if (show.game === 'huc-vang') this.sumo(show, now)
    else if (show.game === 'cheo-thuyen') this.boat(show, now)
    else if (show.game === 'ru-ngu') this.babies(show, now)
    else if (show.keep) keepScene(this.scene(show, now))
    else if (show.beast) beastScene(this.scene(show, now))
    else if (show.tower) towerScene(this.scene(show, now))
    else if (show.saw) sawScene(this.scene(show, now))
    else if (show.mime) mimeScene(this.scene(show, now))
    else if (show.ship) shipScene(this.scene(show, now))
    else if (show.mind) mindScene(this.scene(show, now))
    else if (show.sketch) sketchScene(this.scene(show, now))
    else if (show.band) bandScene(this.scene(show, now))
    else if (show.ghosts) ghostScene(this.scene(show, now))
    else if (show.maze) mazeScene(this.scene(show, now))
    else if (show.platter) platterScene(this.scene(show, now))
    else if (show.soccer) soccerScene(this.scene(show, now))
    else if (show.volley) volleyScene(this.scene(show, now))
    else if (show.dragon) dragonScene(this.scene(show, now))
    else this.sky(show, now)
    drawHud(pen, show, now, this.view)
  }

  private scene = (show: Show, now: number): Scene => ({ pen: this.pen, view: this.view, show, now, friend: (p, x, y, k, pose) => this.friend(p, show, x, y, k, now / 1000, pose) })
  private get lively() { return this.rich && !calmly() }
  private friend(p: Player, show: Show, x: number, y: number, k: number, t: number, pose: Parameters<typeof friend>[6]) {
    this.ctx.globalAlpha = show.here(p) ? 1 : 0.4
    friend(this.pen, p.face, x, y, k, t, pose, this.lively)
    this.ctx.globalAlpha = 1
  }

  // ── Everybody in a row ──────────────────────────────────────
  private people(show: Show, now: number) {
    const { pen, view } = this, { w, h } = view, t = now / 1000
    const ground = groundOf(show, view), board = show.phase === 'board', spots = row(show, view)
    if (board) {
      pen.still(`board${show.run}${show.cup?.final}`, () => {
        const { c } = pen
        pen.sky(w, h, '#FFD3C6')
        c.fillStyle = 'rgba(255,255,255,0.45)'
        for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(w / 2, ground - 200); c.arc(w / 2, ground - 200, 2400, i * 0.5236 + 0.1, i * 0.5236 + 0.36); c.fill() }
        const last = spots[spots.length - 1]
        if (last) pen.shape(oval(w / 2, ground + 2, Math.min(w * 0.49, (last.x - spots[0].x) / 2 + 260 * last.scale), 26, 0, 22), PAPER_WHITE, 8)
        for (const { p, x, scale } of spots) cake(pen, x, ground - tier(p, scale), 300 * scale, tier(p, scale), TIERS[clamp(p.rank - 1, 0, 3)])
      })
    } else pen.still('lobby', () => {
      meadow(pen, w, h, ground - 190, '#FFE9A3')
      sun(pen, w - 130, 130)
      if (!isTall(view)) bunting(pen, w, w * 0.42)
      for (const [x, k, f] of [[0.47, 0.8, '#9FD692'], [0.72, 0.9, '#FFC3D3'], [0.95, 1, '#9FD692']] as const) bush(pen, w * x, ground - 170, k, f)
    })
    if (!board) for (let i = 0; i < 2; i++) cloud(pen, isTall(view) ? ((i * 0.55 + now / 300000) % 1.3 - 0.15) * w : w * (0.58 + i * 0.22 + Math.sin(now / 40000 + i * 2) * 0.07), isTall(view) ? 90 + i * 60 : 190 + i * 90, 0.9 - i * 0.2)
    for (const { p, x, y, scale } of spots) {
      const mood = moodOf(p, show, now), up = hopOf(p, now), pose = idle(t, p.face, up ? 'happy' : mood === 'sad' && p.rank < 4 ? 'calm' : mood)
      this.friend(p, show, x, board ? y - tier(p, scale) : y, scale * MOCHI, t, up ? { ...pose, hop: (pose.hop ?? 0) + up * 70, arms: [0.9, 0.9] } : pose)
    }
    // Whoever has won the cup has it in front of them, where the number of the rank would be.
    if (board && show.cup?.final) for (const { p, x, y, scale } of spots) if (p.rank === 1) { const { ctx } = this; ctx.save(); ctx.translate(x, y - 10 * scale); ctx.scale(scale, scale); trophy(pen); ctx.restore() }
    if (board) confetti(pen, w, h, t, this.rich ? 54 : 30)
  }

  // ── Quấn Giấy ───────────────────────────────────────────────
  private paper(show: Show, now: number, dt: number) {
    const racers = show.racers, { pen } = this
    pen.still(`walls${racers.map((p) => p.face).join()}`, () => panels(racers.length, this.view).forEach((b, i) => {
      const { face } = racers[i]
      pen.c.fillStyle = patch(FACES[face].back, 11 + face, 300, true)
      pen.c.fillRect(b.x, b.y, b.w, b.h)
    }))
    panels(racers.length, this.view).forEach((b, i) => {
      const { ctx } = this
      const p = racers[i]
      ctx.save()
      ctx.beginPath()
      ctx.rect(b.x, b.y, b.w, b.h)
      ctx.clip()
      this.player(p, show, now, dt, b)
      ctx.restore()
    })
  }

  private camera(p: Player, show: Show, now: number, dt: number): Camera {
    const shot = shotOf(p, show, now)
    const to = SHOTS[shot]
    let cam = this.cams.get(p.id)
    // To the ruler it cuts, everywhere else it glides.
    if (!cam || (shot === 'measure' && cam.shot !== 'measure') || (shot === 'wide' && show.phase === 'try')) this.cams.set(p.id, cam = { ...to, shot })
    const s = 1 - Math.exp(-Math.min(dt, 0.1) * 4)
    cam.x += (to.x - cam.x) * s
    cam.y += (to.y - cam.y) * s
    cam.zoom += (to.zoom - cam.zoom) * s
    cam.shot = shot
    return cam
  }

  private player(p: Player, show: Show, now: number, dt: number, b: Box) {
    const { ctx, pen } = this
    const f = FACES[p.face]
    const cam = this.camera(p, show, now, dt)
    const k = fit(b) * cam.zoom
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.scale(k, k)
    ctx.translate(-cam.x, -cam.y)
    ctx.fillStyle = 'rgba(255,255,255,0.4)'
    ctx.beginPath(); ctx.arc(450, 430, 400, 0, 7); ctx.fill()
    ctx.fillStyle = patch(f.floor, 20 + p.face, 300, true)
    ctx.fillRect(-1500, FLOOR - 46, 4000, 1200)
    ctx.beginPath(); ctx.moveTo(-1500, FLOOR - 46); ctx.lineTo(2500, FLOOR - 46); pen.rub(8, edgeOf(f.floor))

    const t = now / 1000
    const trying = show.phase === 'try'
    const amount = trying ? 0.06 : fullness(p, show)
    const after = show.phase === 'reveal' ? (now - show.since) / 1000 : -1
    const mood = moodOf(p, show, now)
    // While learning the move the animal shows it, slowly.
    const angle = trying ? (p.shown > 0.2 && !p.ready ? armAngle(p) : t * 5) : armAngle(p)
    const r = outer(amount)

    this.holder(p.face, amount, amountOf(p, show) * show.goal * 9)
    if (amount < 1) this.strip(r, amount, t, p.speed)
    // A stool, so that the small one reaches.
    ctx.save()
    ctx.translate(BODY.x, BODY.y)
    pen.spot('stool', 1, [-150, -16, 150, 82], () => { for (const s of [-1, 1]) pen.shape(box(s * 92 - 13, 14, 26, 54, 8), '#D9A77C', 7, 2); pen.shape(box(-136, -8, 272, 32, 12), '#F2C79B', 8, 2) })
    ctx.restore()

    const won = after > WHISTLE.result && p.rank === 1
    const hop = won ? Math.abs(Math.sin(t * 5)) * 30 : mood === 'busy' ? Math.abs(Math.sin(angle)) * 7 : 0
    this.friend(p, show, BODY.x, BODY.y, BODY.scale, t, { mood, hop, arms: null, lean: mood === 'busy' ? 0.05 : 0.01, squash: mood === 'busy' ? Math.sin(angle * 2) * 0.02 : 0, look: after > WHISTLE.result ? 0 : 0.8 })
    // Hands circle around each other inside the roll.
    const shoulder = { x: BODY.x + 84 * BODY.scale, y: BODY.y - (72 + hop) * BODY.scale }
    const at = (a: number) => ({ x: ROLL.x + Math.cos(a) * 17, y: ROLL.y + Math.sin(a) * 17 })
    for (const a of [angle + Math.PI, angle]) this.arm(shoulder, at(a), p.face)
    this.wound(r, amount, angle)
    const hand = at(angle)
    ctx.save()
    ctx.translate(hand.x, hand.y)
    pen.spot(`hand${p.face}`, 1, [-34, -34, 34, 34], () => pen.shape(oval(0, 0, 22, 21, 0, 10), p.face === 5 ? f.soft : f.main, 7, 2))
    ctx.restore()

    if (mood === 'busy' && p.speed > 2.4) this.sweat(t)
    if (after > WHISTLE.ruler) this.ruler(r, after)
  }

  private arm(a: { x: number; y: number }, b: { x: number; y: number }, face: number) {
    const { ctx } = this, main = face === 5 ? FACES[face].soft : FACES[face].main
    for (const [w, paint] of [[46, edgeOf(main)], [32, patch(main, 3, 80)]] as const) {
      ctx.lineWidth = w; ctx.strokeStyle = paint
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, Math.max(a.y, b.y) + 34, b.x, b.y); ctx.stroke()
    }
  }

  private holder(face: number, amount: number, turned: number) {
    const { ctx, pen } = this
    const { x, y } = HOLDER
    // What is left on it.
    const left = 24 + (1 - amount) * 44
    const disc = (r: number, fill: string, line: number) => { ctx.beginPath(); ctx.arc(x, y + 42, r, 0, 7); ctx.fillStyle = patch(fill, 5, 90); ctx.fill(); pen.rub(line, edgeOf(fill)) }
    if (amount < 1) {
      const { colour } = layer(amount)
      disc(left, colour, 6)
      ctx.beginPath(); ctx.moveTo(x + Math.cos(turned) * 20, y + 42 + Math.sin(turned) * 20); ctx.lineTo(x + Math.cos(turned) * (left - 6), y + 42 + Math.sin(turned) * (left - 6)); pen.rub(4, mix(colour, '#4B2440', 0.35))
    }
    disc(18, '#D9A77C', 6)
    // The lid.
    ctx.save()
    ctx.translate(x, y)
    pen.spot(`lid${face}`, 1, [-110, -80, 112, 130], () => pen.shape([[-94, 32], [-88, -26], [-50, -60], [30, -64], [78, -64], [94, -50], [94, 30], [94, 98], [82, 114], [68, 100], [66, 40], [58, 4], [10, -14], [-34, -6], [-66, 36]], face === 5 ? '#DADDE8' : FACES[face].main, 9, 3))
    ctx.restore()
  }

  private strip(r: number, amount: number, t: number, speed: number) {
    const { ctx } = this
    const from = { x: ROLL.x + r * 0.25, y: ROLL.y - r * 0.97 }
    // Off the bottom of what is left on the holder.
    const left = 24 + (1 - amount) * 44
    const to = { x: HOLDER.x - left * 0.2, y: HOLDER.y + 42 + left - 11 }
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + 34 + Math.sin(t * 22) * Math.min(16, speed * 4) }
    const { colour } = layer(amount)
    ctx.lineCap = 'butt'
    for (const [w, paint] of [[34, edgeOf(colour)], [22, patch(colour, 9, 80)]] as const) {
      ctx.lineWidth = w; ctx.strokeStyle = paint
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.quadraticCurveTo(mid.x, mid.y, to.x, to.y); ctx.stroke()
    }
    ctx.lineCap = 'round'
  }

  /** The roll around the arms, seen from its end: the layers in the order in which they were wound. */
  private wound(r: number, amount: number, angle: number) {
    const { ctx, pen } = this
    ctx.save()
    ctx.translate(ROLL.x, ROLL.y)
    ctx.rotate(angle)
    const ring = (radius: number, fill: string) => { ctx.fillStyle = patch(fill, 7, 190); ctx.beginPath(); ctx.arc(0, 0, radius, 0, 7); ctx.fill() }
    for (let i = PAPER.length - 1; i >= 0; i--) {
      const inside = i ? PAPER[i - 1].upTo : 0
      if (amount > inside || i === 0) ring(outer(Math.min(amount, PAPER[i].upTo)), PAPER[i].colour)
    }
    // Edges of the sheets, so that one sees it turn.
    ctx.strokeStyle = 'rgba(74,59,90,0.3)'
    ctx.lineWidth = 4
    for (let radius = CORE + 16; radius < r - 4; radius += 15) { ctx.beginPath(); ctx.arc(0, 0, radius, radius, radius + 4.6); ctx.stroke() }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); pen.rub(9, edgeOf(layer(Math.min(amount, 1)).colour))
    ring(CORE, '#7B6A80')
    ctx.beginPath(); ctx.arc(0, 0, CORE, 0, 7); pen.rub(7, INK)
    ctx.restore()
  }

  private sweat(t: number) {
    const { ctx } = this
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.8 + i / 3) % 1
      ctx.globalAlpha = 1 - k
      ctx.save()
      ctx.translate(96 - k * 60 - i * 12, 400 - Math.sin(k * 3) * 60 + i * 30)
      this.pen.spot('drop', 1, [-16, -20, 16, 20], () => this.pen.shape(oval(0, 0, 8, 13, 0.5, 8), '#8FD3FF', 4, 1))
      ctx.restore()
    }
    ctx.globalAlpha = 1
  }

  private ruler(r: number, after: number) {
    const { ctx, pen } = this
    const down = ease((after - WHISTLE.ruler) / (WHISTLE.touch - WHISTLE.ruler))
    const x = ROLL.x + 4, zero = ROLL.y - CORE - 16
    const y = zero - (1 - down) * 700, mm = 128 / 30
    ctx.save()
    ctx.translate(x, y)
    pen.spot('ruler', 1, [-10, -432, 66, 10], () => {
      pen.shape(box(0, -422, 54, 422, 8), '#FFE08E', 7, 1)
      for (let i = 2; i * mm < 410; i += 2) pen.line([[4, -i * mm], [i % 10 ? 18 : 32, -i * mm]], i % 10 ? 2.5 : 4, '#8A5A2E', 0)
    })
    ctx.restore()
    if (after < WHISTLE.touch) return
    // The arrow climbs to the edge of the roll while the number runs.
    const top = zero - (r - CORE - 16) * ease((after - WHISTLE.number) / (WHISTLE.known - WHISTLE.number))
    ctx.save()
    ctx.translate(x, top)
    pen.spot('arrow', 1, [-14, -36, 166, 36], () => { pen.line([[-8, 0], [56, 0]], 6, '#E8574F', 0); pen.shape([[58, 0], [80, -14], [102, -28], [104, -12], [130, -12], [154, -10], [154, 10], [130, 12], [104, 12], [102, 28], [80, 14]], '#FF7B72', 6, 1) })
    ctx.restore()
  }

  // ── Đèn Xanh Đèn Đỏ ─────────────────────────────────────────
  private road(show: Show, now: number) {
    const { ctx, pen, view } = this, { w, h } = view
    const racers = show.racers, t = now / 1000
    const way = road(racers.length, view)
    const light = show.phase === 'play' ? show.light.light : 'xanh'
    const lanes = racers.map((p) => p.face).join()
    const paint = (air: keyof typeof AIR) => () => {
      const { c } = pen
      meadow(pen, w, h, way.top - 24, AIR[air])
      const k = isTall(view) ? 0.75 : 1
      for (const [x, size, f] of [[0.05, 1, '#9FD692'], [0.14, 0.8, '#FFC3D3'], [0.23, 1.05, '#B4DF9E'], [0.78, 0.9, '#9FD692'], [0.88, 1.1, '#FFC3D3'], [0.97, 0.85, '#B4DF9E']] as const) bush(pen, w * x, way.top - 22, size * k, f)
      racers.forEach((p, i) => pen.shape(box(-40, way.top + way.each * i + 5, w + 80, way.each - 10, 20), laneOf(p.face), 6, 3, true))
      for (let y = way.top + 10, i = 0; y < way.bottom - 10; y += 26, i++) for (const q of [0, 1]) { c.fillStyle = (i + q) % 2 ? '#FFFFFF' : '#FF9C94'; c.fillRect(way.finish + q * 24, y, 24, 26) }
      for (const x of [0, 48]) pen.line([[way.finish + x, way.top + 6], [way.finish + x + 2, (way.top + way.bottom) / 2], [way.finish + x, way.bottom - 4]], 6)
    }
    // All three skies before the start, so that no change of the light has to wait for one.
    for (const air of ['xanh', 'vang', 'do'] as const) if (air !== light && !pen.has(`road${air}${lanes}`)) pen.still(`road${air}${lanes}`, paint(air), false)
    pen.still(`road${light}${lanes}`, paint(light))
    racers.forEach((p, i) => {
      const { x, y, scale } = way.spot(i, show.phase === 'try' ? 0 : p.shown / show.goal), k = scale * MOCHI
      const sorry = oops(p, show, now), mood = sorry ? 'sad' : moodOf(p, show, now)
      const going = !sorry && p.speed > 0.4, beat = p.shown * Math.PI
      if (going && p.speed > 2) for (let n = 0; n < 3; n++) { const q = (t * 2.4 + n / 3 + i * 0.2) % 1; ctx.globalAlpha = 1 - q; puff(pen, x - (90 + q * 70) * k, y - (8 + q * 24) * k, (9 + q * 15) * k) }
      ctx.globalAlpha = 1
      const pose = mood === 'happy' || (mood === 'sad' && !sorry) ? idle(t, p.face, mood)
        : going ? { mood: 'busy' as const, hop: Math.abs(Math.cos(beat)) * 28, lean: 0.12, step: beat, look: 0.8, arms: [0.35 + Math.sin(beat) * 0.35, 0.35 - Math.sin(beat) * 0.35] as const }
        : { mood, look: 0.8, arms: sorry ? [0.75, 0.75] as const : [0.25, 0.5] as const }
      this.friend(p, show, x + (sorry && !calmly() ? Math.sin(t * 50) * 5 : 0), y, k, t, pose)
      if (mood === 'happy') twinkle(pen, x + 130 * k, y - 210 * k, 26 * k)
    })
  }

  // ── Đi Dây ──────────────────────────────────────────────────
  private wire(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, t = now / 1000, way = wires(racers.length, view), playing = show.phase === 'play'
    pen.still(`wire${racers.length}`, () => valley(pen, view.w, view.h, way.cliff, way.wire(0), racers.map((_, i) => way.wire(i))))
    racers.forEach((p, i) => {
      const { x, y, scale } = way.spot(i, show.phase === 'try' ? 0.5 : p.shown / show.goal), k = scale * MOCHI
      const walk = readWalk(p.count), on = (playing && p.ms === null) || show.phase === 'try', mood = moodOf(p, show, now), since = now - p.caughtAt
      if (on && walk.hangs) {
        // By both hands, swinging.
        const drop = clamp(since / 220), swing = calmly() ? 0 : Math.sin(t * 5) * 0.12
        this.friend(p, show, x, y + 205 * k * drop, k, t, { mood: 'sad', arms: [1, 1], lean: swing })
        return
      }
      // Drawn where the last message put it, and a little further on its way.
      const was = this.leans.get(p.id) ?? 0, lean = was + ((on ? walk.tilt : 0) - was) * 0.22
      this.leans.set(p.id, lean)
      const going = playing && p.speed > 0.15 && p.ms === null, beat = p.shown * 5
      const pose: Pose = mood === 'happy' || mood === 'sad' ? idle(t, p.face, mood) : { mood: Math.abs(lean) > 0.55 ? 'busy' : 'calm', lean: lean * 0.62, step: going ? beat : null, hop: going ? Math.abs(Math.cos(beat)) * 6 : 0, arms: [0.32, 0.32], look: 0.6 }
      this.friend(p, show, x, y, k, t, pose)
      if (mood === 'happy' || mood === 'sad') return
      ctx.save()
      ctx.translate(x, y); ctx.rotate(lean * 0.62); ctx.translate(0, -84 * k)
      pole(pen, k)
      ctx.restore()
    })
  }
  private leans = new Map<string, number>()

  // ── Bơm Bóng ────────────────────────────────────────────────
  // ── Gõ Trống ────────────────────────────────────────────────
  private drums(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, t = now / 1000, { ground, scale: k, lane, ring, size, pace, spot } = band(racers.length, view)
    pen.still('drums', () => {
      meadow(pen, view.w, view.h, ground - 60, '')
      bunting(pen, view.w, 0)
      pen.shape(box(-60, lane - 96 * size, view.w + 120, 192 * size, 10), '#FFF2BF', 9, 4)
      pen.shape(oval(ring, lane, 76 * size, 76 * size, 0, 24), '#FFFFFF', 11, 2)
    })
    const trying = show.phase === 'try', playing = show.phase === 'play', ms = now - show.startAt, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
    if (playing) {
      const { song } = show
      for (const b of song) {
        const x = ring + (b.at - ms) * pace, long = (b.till - b.at) * pace
        if (x > view.w + 80 || x + long < -80) continue
        if (isLoaf(b)) {
          // Eaten up as it goes through the ring.
          ctx.save(); ctx.beginPath(); ctx.rect(ring - 20, lane - 90 * size, view.w, 180 * size); ctx.clip()
          ctx.translate(x, lane); ctx.scale(size, size); loafOf(pen, long / size); ctx.restore()
        } else if (ms < b.at) { ctx.save(); ctx.translate(x, lane + (calmly() ? 0 : Math.sin(t * 9 + b.at) * 5)); ctx.rotate(calmly() ? 0 : Math.sin(t * 6 + b.at) * 0.12); bunOf(pen, size * 1.15); ctx.restore() }
        else if (ms < b.at + 320) { const q = (ms - b.at) / 320; ctx.globalAlpha = 1 - q; for (let n = 0; n < 6; n++) { const a = n * 1.05; twinkle(pen, ring + Math.cos(a) * (60 + q * 90) * size, lane + Math.sin(a) * (60 + q * 90) * size, 22 * size) } ctx.globalAlpha = 1 }
      }
    }
    racers.forEach((p, i) => {
      const { x, y } = spot(i), since = now - p.caughtAt, { last } = readBlow(p.count), struck = playing && p.caughtAt > 0 && last !== 'miss' && since < 190 ? Math.sin((since / 190) * Math.PI) : 0
      const beat = calmly() ? 0 : Math.abs(Math.sin(t * 4 + i)) * 0.02, side = Math.floor(p.caughtAt / 7) % 2
      const pose = known ? idle(t, p.face, moodOf(p, show, now)) : { mood: struck || (trying && p.ready) ? 'busy' as const : 'calm' as const, squash: beat + struck * 0.04, arms: [side ? 0.9 - struck * 1.1 : 0.9, side ? 0.9 : 0.9 - struck * 1.1] as [number, number] }
      this.friend(p, show, x, y - 62 * k, k * MOCHI, t, pose)
      ctx.save(); ctx.translate(x, y + struck * 5 * k); drumOf(pen, k * 1.05); ctx.restore()
      if (struck && last !== 'fair') for (const s of [-1, 1]) twinkle(pen, x + s * 112 * k, y - 168 * k, 20 * k * struck)
    })
  }

  // ── Chuyền Bom ──────────────────────────────────────────────
  private bombs(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, t = now / 1000, { ground, scale: k, spot } = bombers(racers.length, view), { bomb } = show
    pen.still('bombs', () => { meadow(pen, view.w, view.h, ground - 40, '#FFE9A3'); cloud(pen, view.w * 0.16, view.h * 0.2, 1.1); cloud(pen, view.w * 0.86, view.h * 0.16, 1); for (const [x, s] of [[0.03, 1.1], [0.97, 1]] as const) bush(pen, view.w * x, ground - 30, s, '#9FD692') })
    const trying = show.phase === 'try', playing = show.phase === 'play', ms = now - show.startAt, known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
    const holder = playing && bomb?.who ? racers.findIndex((p) => p.id === bomb.who) : -1, landed = !!bomb?.landed(ms)
    racers.forEach((p, i) => {
      const { x, y } = spot(i), since = now - p.caughtAt, hit = !trying && p.caughtAt > 0 && since < 2000, held = holder === i && landed, busy = held || (trying && !p.ready && p.speed > 0.5)
      const jump = hit && since < 700 && !calmly() ? Math.sin((since / 700) * Math.PI) * 90 : 0, wave = calmly() ? 0 : Math.sin(t * 34 + i)
      const pose = known ? idle(t, p.face, moodOf(p, show, now)) : hit ? { mood: 'sad' as const, hop: jump, arms: [0.9, 0.9] as [number, number], lean: calmly() ? 0 : Math.sin(since / 90) * 0.1 }
        : busy ? { mood: 'busy' as const, arms: [1, 1] as [number, number], lean: wave * 0.07, squash: wave * 0.03 } : idle(t, p.face, 'calm')
      this.friend(p, show, x, y, k * MOCHI, t, pose)
      // Soot in the face for a while.
      if (hit) for (let n = 0; n < 4; n++) { ctx.globalAlpha = Math.max(0, 1 - since / 2000) * 0.8; puff(pen, x + (n - 1.5) * 58 * k, y - (210 + n % 2 * 40 + since / 14) * k, (17 + since / 90) * k) }
      ctx.globalAlpha = 1
    })
    if (!bomb || !playing) return
    if (bomb.last && ms - bomb.last.at < 900) {
      const i = racers.findIndex((p) => p.id === bomb.last?.who), q = (ms - bomb.last.at) / 900, far = ease(Math.min(1, q * 1.5))
      if (i >= 0) {
        const { x, top } = spot(i)
        ctx.globalAlpha = 1 - q
        for (let n = 0; n < 9; n++) { const a = n * 0.7; puff(pen, x + Math.cos(a) * 170 * far * k, top + Math.sin(a) * 130 * far * k, (30 + far * 34) * k); twinkle(pen, x + Math.cos(a + 0.35) * 240 * far * k, top + Math.sin(a + 0.35) * 190 * far * k, 26 * k, n % 2 ? '#FFB45C' : '#FFE88A') }
        ctx.globalAlpha = 1
      }
    }
    if (holder < 0) return
    const to = spot(holder), from = racers.findIndex((p) => p.id === bomb.from), fly = from < 0 ? DROP_MS : FLY_MS, q = clamp(1 - (bomb.at - ms) / fly), heat = bomb.heat(ms)
    const shake = landed && !calmly() ? 5 + heat * 7 : 0, start = from < 0 ? { x: to.x, top: -140 } : spot(from)
    const x = start.x + (to.x - start.x) * q + Math.sin(t * 57) * shake * k, y = start.top + (to.top - start.top) * (from < 0 ? q * q : q) - (from < 0 ? 0 : Math.sin(q * Math.PI) * 230 * k) + Math.cos(t * 49) * shake * 0.6 * k
    // Redder, and throbbing faster and faster.
    const beat = calmly() ? 0.5 : (Math.sin((ms / 1000) * (5 + Math.floor(heat * 4) * 5)) + 1) / 2, size = k * 1.05 * (1 + beat * heat * 0.12)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(landed ? 0 : (from < 0 ? 0.3 : q * Math.PI * 2 * Math.sign(to.x - start.x || 1)))
    bombOf(pen, size, false)
    ctx.globalAlpha = clamp(heat * 1.1) * (0.35 + beat * 0.65)
    bombOf(pen, size, true)
    ctx.globalAlpha = 1
    twinkle(pen, 68 * size, -94 * size, (calmly() ? 26 : 22 + Math.sin(t * 40) * 9) * size, '#FFB45C')
    ctx.restore()
  }

  private pumps(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, t = now / 1000, { ground, scale: k, cm, spot } = pumps(racers.length, view)
    pen.still('pumps', () => { meadow(pen, view.w, view.h, ground - 40, ''); bunting(pen, view.w, 0); cloud(pen, view.w * 0.22, view.h * 0.26, 1); cloud(pen, view.w * 0.74, view.h * 0.2, 1.1) })
    const trying = show.phase === 'try', playing = show.phase === 'play', shown = show.phase === 'reveal', { rubber } = show
    racers.forEach((p, i) => {
      const { x, y, mouth } = spot(i), colour = BALLOONS[i % BALLOONS.length], size = trying ? AIR_FROM + p.shown * 3 : Math.max(AIR_FROM, p.shown), burst = !trying && p.caughtAt > 0, since = now - p.caughtAt
      const pumping = (playing || trying) && p.ms === null && p.speed > 0.5, down = pumping ? (Math.sin(t * 17 + i) + 1) / 2 : 0, tight = playing && p.ms === null ? strain(p.turns, rubber) : 0
      this.friend(p, show, x, y, k * 0.98, t, shown && p.right ? idle(t, p.face, 'happy') : burst ? { mood: 'sad', arms: [0.6, 0.6] } : { mood: pumping ? 'busy' : 'calm', look: 0.8, squash: down * 0.05, arms: [0.1, 0.5 - down * 0.3] })
      ctx.save(); ctx.translate(x + 186 * k, y); pumpOf(pen, k, down); ctx.restore()
      const middle = (r: number) => mouth.y - r * 1.26
      if (burst) {
        if (since < 900) for (let n = 0; n < 9; n++) { const a = n * 0.7, far = (60 + (since / 900) * 190) * k; ctx.globalAlpha = 1 - since / 900; ctx.save(); ctx.translate(mouth.x + Math.cos(a) * far, middle(rubber.burst * cm * 0.5) + Math.sin(a) * far + (since / 900) ** 2 * 120 * k); ctx.rotate(a + since / 200); pen.spot(`rag${i % 4}`, k, [-24, -20, 24, 20], () => pen.shape([[-17, -6], [4, -13], [17, 2], [-3, 12]], colour, 5, 2)); ctx.restore() }
        ctx.globalAlpha = 1
      } else {
        const r = (size * cm) / 2, shake = calmly() ? 0 : tight * 5 * k, tied = !trying && p.ms !== null
        ctx.save()
        ctx.translate(mouth.x + Math.sin(t * 61 + i) * shake, middle(r) + Math.cos(t * 53) * shake * 0.6 - (tied && !calmly() ? Math.abs(Math.sin(t * 2 + i)) * 6 : 0))
        balloon(pen, colour, r / 100, tied)
        ctx.restore()
      }
      // How large it could have been.
      if (shown && now - show.since > 500) {
        const r = (rubber.burst * cm) / 2
        ctx.setLineDash([18, 13]); ctx.lineWidth = 7; ctx.strokeStyle = burst ? '#E8574F' : '#5B5866'
        ctx.beginPath(); ctx.ellipse(mouth.x, middle(r), r, r * 1.07, 0, 0, 7); ctx.stroke(); ctx.setLineDash([])
      }
    })
  }

  // ── Nhảy Dây ────────────────────────────────────────────────
  private yard(show: Show, now: number) {
    const { pen, view } = this, racers = show.racers, t = now / 1000, { ground, scale, from, to, lane, turner, above } = yard(racers.length, view), k = scale * MOCHI
    pen.still('yard', () => playground(pen, view.w, view.h, ground))
    const playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
    // While trying and counting it swings a little, low over the floor.
    const u = playing ? ropeAt(show.turning, show.passed) : 0, round = Math.cos(u * Math.PI * 2), side = Math.sin(t * 2.2)
    const hand = ground - 112 * turner * MOCHI - round * -16, mid = playing ? hand + (round > 0 ? (ground + 16 - hand) * round : (hand - (ground - above)) * round) : ground - 6 - Math.abs(side) * 14
    const rope = () => longRope(pen, from + 52 * turner * MOCHI, to - 52 * turner * MOCHI, hand, mid, Math.max(0.62, turner))
    turnersOf(show).forEach((f, i) => friend(pen, f, i ? to : from, ground, turner * MOCHI, t, { mood: known ? 'happy' : 'busy', look: i ? -1 : 1, arms: i ? [0.45 - round * 0.35, 0.05] : [0.05, 0.45 - round * 0.35], lean: (i ? -1 : 1) * 0.05 }, this.lively))
    // Down in front of them, up behind them.
    if (u < 0.5) rope()
    racers.forEach((p, i) => {
      const since = now - p.hopAt, down = now - p.caughtAt, tripped = playing && p.caughtAt > 0 && down < 620, up = show.phase !== 'count' && p.hopAt > 0 && since < 420
      const pose: Pose = known ? idle(t, p.face, moodOf(p, show, now)) : tripped ? { mood: 'sad', arms: [0.7, 0.7], lean: calmly() ? 0.16 : Math.sin(clamp(down / 620) * Math.PI) * 0.32 }
        : up ? { mood: 'happy', hop: Math.sin(clamp(since / 420) * Math.PI) * 95, arms: [0.85, 0.85] } : { ...idle(t, p.face, 'calm'), squash: playing && u > 0.72 ? (u - 0.72) * 0.28 : 0 }
      this.friend(p, show, lane(i), ground, k, t, pose)
    })
    if (u >= 0.5) rope()
  }

  // ── Mochi Bảo ───────────────────────────────────────────────
  private court(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, t = now / 1000, { ground, scale, lane, boss } = court(racers.length, view), face = bossOf(show)
    pen.still(`court${racers.length}`, () => hall(pen, view.w, view.h, ground, boss))
    const dancing = show.game === 'nho-dieu', order = dancing ? danceStep(show) : orderOf(show), known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
    // Mochi shows what it wants, whether it means it or not.
    const fresh = order && order.age < order.time ? clamp(order.age / 160) * (dancing ? clamp((order.time - order.age) / 160) : 1) : 0, k = boss.k * MOCHI
    const moved: Pose = !order || !fresh ? idle(t, face, 'calm')
      : order.move === 'trai' ? { mood: 'busy', lean: -0.3 * fresh, arms: [0.9, 0.2], look: -1 } : order.move === 'phai' ? { mood: 'busy', lean: 0.3 * fresh, arms: [0.2, 0.9], look: 1 }
      : order.move === 'phang' ? { mood: 'busy', squash: 0.24 * fresh, arms: [0.5, 0.5] } : { mood: 'busy', hop: Math.sin(clamp(order.age / 420) * Math.PI) * 40, arms: [0.95, 0.95] }
    friend(pen, face, boss.x, boss.y - 14, k, t, moved, this.lively)
    if (!order || (moved.lean ?? 0) === 0) { ctx.save(); ctx.translate(boss.x, boss.y - 14 - ((moved.hop ?? 0) + 208 * (1 - (moved.squash ?? 0))) * k); crown(pen, k * 0.8); ctx.restore() }
    racers.forEach((p, i) => {
      const since = now - p.caughtAt, { last, n } = dancing ? { last: p.right ? 'done' as const : 'fooled' as const, n: Math.floor(p.turns) } : readOrder(p.count), said = show.phase === 'play' && p.caughtAt > 0 && since < 800 ? last : null, was = said && (dancing || show.orders[n - 1])
      // At Nhớ Điệu a jump and no more: the move itself would tell the others.
      const pose: Pose = dancing && show.phase === 'reveal' ? idle(t, p.face, p.right ? 'happy' : 'calm') : known ? idle(t, p.face, moodOf(p, show, now)) : said === 'fooled' || said === 'late' ? { mood: 'sad', arms: [0.6, 0.6] }
        : said === 'done' && was ? { mood: 'happy', hop: Math.sin(clamp(since / 400) * Math.PI) * 50, lean: was === true ? 0 : was.move === 'trai' ? -0.2 : was.move === 'phai' ? 0.2 : 0, arms: [0.9, 0.9] }
        : { ...idle(t, p.face, 'calm'), look: clamp((boss.x - lane(i)) / 900 + 0.5) * 2 - 1 }
      this.friend(p, show, lane(i) + (said === 'fooled' && !calmly() ? Math.sin(t * 50) * 6 : 0), ground, scale * MOCHI, t, pose)
      if (said === 'done') twinkle(pen, lane(i) + 120 * scale * MOCHI, ground - 210 * scale * MOCHI, 30 * scale * MOCHI)
    })
  }

  // ── Bưng Phở ────────────────────────────────────────────────
  private street(show: Show, now: number) {
    const { ctx, pen, view } = this, { w, h } = view
    const racers = show.racers, t = now / 1000, way = road(racers.length, view)
    pen.still(`street${racers.map((p) => p.face).join()}`, () => {
      street(pen, w, h, way.top)
      racers.forEach((p, i) => pen.shape(box(-40, way.top + way.each * i + 5, w + 80, way.each - 10, 20), laneOf(p.face), 6, 3, true))
      // The table it goes to, all along the end.
      pen.shape(box(way.finish, way.top + 8, w - way.finish + 60, way.bottom - way.top - 12, 22), '#FFF6E6', 8, 3, true)
      for (let y = way.top + 40; y < way.bottom - 20; y += 48) pen.line([[way.finish + 8, y], [w + 10, y + 2]], 9, '#F2A099', 1)
      pen.line([[way.finish + 46, way.top + 14], [way.finish + 47, way.bottom - 10]], 9, '#F2A099', 1)
    })
    racers.forEach((p, i) => {
      const { x, y, scale } = way.spot(i, show.phase === 'try' ? 0 : p.shown / show.goal), k = scale * MOCHI
      const moving = show.phase === 'play' || show.phase === 'try', { waiting, lean } = readTray(p.count)
      const sorry = moving && waiting, mood = sorry ? 'sad' : moodOf(p, show, now), since = now - p.caughtAt
      const going = !sorry && p.speed > 0.4, beat = p.shown * Math.PI, hop = going ? Math.abs(Math.cos(beat)) * 16 : 0
      if (sorry && p.caughtAt) { ctx.save(); ctx.translate(x + 170 * k, y - 4 * k); spilt(pen, k * 0.85); ctx.restore() }
      const pose = mood === 'happy' || (mood === 'sad' && !sorry) ? { ...idle(t, p.face, mood), arms: [0.3, 0.55] as const }
        : { mood: going ? 'busy' as const : mood, hop, step: going ? beat : null, look: 0.8, arms: sorry ? [0.75, 0.75] as const : [0.3, 0.55] as const }
      this.friend(p, show, x, y, k, t, pose)
      if (!sorry) {
        // Held out in front, inside the own lane, leaning as the phone does.
        ctx.save()
        ctx.translate(x + 142 * k, y - (pose.hop ?? 0) * k * 0.6 - 78 * k)
        ctx.rotate(moving && p.ms === null ? Math.sin(t * 7 + i) * Math.min(1.2, lean) * 0.3 : 0)
        tray(pen, k * 0.78, true)
        ctx.restore()
        if (moving && !calmly()) for (let n = 0; n < 2; n++) { const q = (t * 0.6 + n / 2 + i * 0.3) % 1; ctx.globalAlpha = (1 - q) * 0.7; puff(pen, x + (n ? 160 : 124) * k, y - (160 + q * 60) * k, (8 + q * 8) * k) }
        ctx.globalAlpha = 1
      } else if (since < 420 && !calmly()) {
        ctx.save()
        ctx.translate(x + (142 + since * 0.1) * k, y - (78 - (since / 420) ** 2 * 60) * k)
        ctx.rotate(since / 130)
        tray(pen, k * 0.78, true)
        ctx.restore()
      }
    })
  }

  // ── Đập Niêu ────────────────────────────────────────────────
  private fair(show: Show, now: number) {
    const { ctx, pen, view } = this, { w, h } = view
    const racers = show.racers, { ground, scale: k, spot } = fair(racers.length, view), t = now / 1000
    // A bamboo pole across.
    const bar = Math.max(196, ground - 800 * k)
    pen.still(`fair${racers.length}`, () => {
      meadow(pen, w, h, ground - 130, '#FFE2A8')
      for (const [x, size, f] of [[0.1, 1.1, '#9FD692'], [0.52, 0.9, '#FFC3D3'], [0.93, 1.2, '#B4DF9E']] as const) bush(pen, w * x, ground - 120, size, f)
      const pole = (a: Pt, b: Pt) => { pen.line([a, b], 30, '#7F9A45', 1); pen.line([a, b], 17, '#C6DC84', 1) }
      pole([40, bar - 34], [40, ground + 10]); pole([w - 40, bar - 34], [w - 40, ground + 10]); pole([-20, bar], [w + 20, bar])
    })
    racers.forEach((p, i) => {
      const { x, y, item } = spot(i), it = onRope(p, show)
      const sway = it && it.broken < 0 ? Math.sin(t * 3 + i) * 7 * k : 0
      const drop = it ? item.y - (1 - ease(it.age / 90)) * 200 * k : bar + 60 * k
      ctx.beginPath(); ctx.moveTo(item.x, bar); ctx.lineTo(item.x + sway, drop - 60 * k); pen.rub(7 * k, '#8A6A45')
      const hurt = p.blow === 'bee' && (show.phase === 'play' || show.phase === 'reveal')
      const swing = blowOf(p, show, now)
      const mood = hurt || p.blow === 'early' ? 'sad' : p.blow === 'hit' ? 'happy' : 'calm'
      this.friend(p, show, x, y, k * MOCHI, t, { mood, lean: swing * 0.06, hop: Math.sin(clamp(swing) * Math.PI) * 16, look: 0.8, arms: [0.2, 0.85] })
      ctx.save()
      ctx.translate(x + 180 * k, y - 190 * k); ctx.scale(k, k); ctx.rotate(0.9 - swing * 0.95)
      pen.spot('stick', 1, [-22, -262, 22, 50], () => pen.shape([[-10, 40], [-11, -100], [-13, -240], [0, -252], [13, -240], [11, -100], [10, 40]], '#D9A77C', 7, 1))
      ctx.restore()
      if (it) { ctx.save(); ctx.translate(item.x + sway, drop); ctx.scale(k, k); if (it.kind === 'pot') pot(pen, it.broken); else hive(pen, t, it.broken); ctx.restore() }
      if (hurt) { ctx.save(); ctx.translate(x, y - 250 * k); ctx.scale(k, k); for (let b = 0; b < 6; b++) bee(pen, Math.cos(t * 7 + b) * (150 + b * 9), Math.sin(t * 9 + b * 2) * 80, t + b); ctx.restore() }
    })
  }

  // ── Câu Cá ──────────────────────────────────────────────────
  private pond(show: Show, now: number) {
    const { ctx, pen, view } = this, { w, h } = view
    const racers = show.racers, { pier, water, scale: k, spot } = pond(racers.length, view), t = now / 1000
    pen.still(`lake${racers.length}`, () => lake(pen, w, h, pier, water))
    racers.forEach((p, i) => {
      const { x, y, tip, float } = spot(i), playing = show.phase === 'play', trying = show.phase === 'try'
      const line = playing ? lineOf(p) : trying && p.turns >= 1 && !p.ready ? 'reel' : 'wait'
      const up = playing && line === 'land' ? (now - p.caughtAt) / 1000 : -1
      const mine = fishOn(p, show), size = sizeOfFish(mine.turns) * k
      const pull = line === 'reel' ? (trying ? (p.shown - 1) / 3 : p.shown - Math.floor(p.turns)) : 0
      const shake = line === 'reel' && !calmly() ? Math.sin(t * 38 + i) * 5 * k : 0
      const bend = line === 'reel' ? 46 * k : line === 'bite' ? 30 * k : 0
      const end = { x: tip.x + shake - bend * 0.3, y: tip.y + bend }
      const known = moodOf(p, show, now), sorry = line === 'early' || line === 'gone'
      const won = show.phase === 'reveal' && known === 'happy'
      // Where the line goes into the water: with a fish on it, nearer and nearer to the pier.
      const near = { x: float.x + (x + 190 * k - float.x) * clamp(pull), y: float.y + (water + 26 - float.y) * clamp(pull) }
      const dip = line === 'bite' ? 26 * k : line === 'nibble' ? 9 * k + Math.sin(t * 30) * 4 * k : Math.sin(t * 2 + i) * 4 * k
      const hook = line === 'reel' ? near : { x: float.x, y: float.y + dip }
      if (up < 0 && !sorry && show.phase !== 'reveal') {
        if (line === 'reel' || line === 'bite') {
          ctx.globalAlpha = 0.6
          ctx.save(); ctx.translate(hook.x + 34 * k, hook.y + (line === 'bite' ? 62 : 44) * k); ctx.rotate(0.35 + Math.sin(t * 16) * 0.12); fish(pen, mine.kind, size * 1.15, Math.sin(t * 18)); ctx.restore()
          ctx.globalAlpha = 1
        }
        const fast = line === 'wait' ? 0.6 : 1.8
        for (const q of [(t * fast + i * 0.3) % 1, (t * fast + 0.5 + i * 0.3) % 1]) ripple(pen, hook.x, float.y + (hook.y - float.y) * (line === 'reel' ? 1 : 0) + 8 * k, (16 + q * (line === 'wait' ? 30 : 62)) * k, (1 - q) * 0.9)
        ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.quadraticCurveTo((end.x + hook.x) / 2 - (line === 'reel' ? 0 : 40 * k), (end.y + hook.y) / 2 + (line === 'reel' ? 0 : 50 * k), hook.x, hook.y - 40 * k); ctx.lineWidth = Math.max(2.5, 4 * k); ctx.strokeStyle = '#6A5A66'; ctx.stroke()
        if (line !== 'bite') { ctx.save(); ctx.translate(hook.x, hook.y); ctx.rotate(line === 'nibble' ? Math.sin(t * 30) * 0.2 : 0); bobber(pen, k * 1.15); ctx.restore() }
        if (line === 'bite' || line === 'reel') for (let n = 0; n < 5; n++) { const q = (t * 2.2 + n / 5) % 1, a = -Math.PI * (0.15 + 0.175 * n); drop(pen, hook.x + Math.cos(a) * q * 90 * k, float.y + (line === 'reel' ? hook.y - float.y : 0) + Math.sin(a) * q * 120 * k + q * q * 110 * k, 9 * k * (1.2 - q * 0.5)) }
      }
      const mood: Pose['mood'] = won || up >= 0 ? 'happy' : sorry || (show.phase === 'reveal' && known === 'sad') ? 'sad' : line === 'reel' ? 'busy' : 'calm'
      const pose = show.phase === 'reveal' ? idle(t, p.face, known) : { mood, look: 0.8, lean: line === 'reel' ? -0.1 + Math.sin(t * 9) * 0.02 : line === 'bite' ? 0.05 : 0, hop: up >= 0 ? Math.abs(Math.sin(up * 7)) * 22 : 0, arms: line === 'reel' ? [0.35, 0.75 + Math.sin(t * 20) * 0.1] as const : [0.2, 0.7] as const }
      this.friend(p, show, x, y, k * MOCHI, t, pose)
      // The rod: a bamboo cane that bends under the weight.
      const grip = { x: x + 120 * k, y: y - 120 * k }
      if (won) return
      ctx.beginPath(); ctx.moveTo(grip.x - 26 * k, grip.y + 30 * k); ctx.quadraticCurveTo(grip.x + (end.x - grip.x) * 0.45 - bend * 0.5, grip.y + (end.y - grip.y) * 0.75 - bend * 0.8, end.x, end.y)
      ctx.lineWidth = 15 * k; ctx.strokeStyle = wax('#7F6236'); ctx.stroke(); ctx.lineWidth = 8 * k; ctx.strokeStyle = wax(vivid('#E2BE7E')); ctx.stroke()
      if (up >= 0 && up < 1.2) {
        // Out of the water and into the arms.
        const q = clamp(up / 0.85), fx = x + 190 * k + (x - 10 * k - x - 190 * k) * q, fy = water + 20 + (y - 400 * k - water - 20) * Math.sin(q * Math.PI * 0.62) / Math.sin(Math.PI * 0.62)
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(q * 6.28 * (calmly() ? 0 : 1)); fish(pen, mine.kind, size * 1.3, Math.sin(t * 20)); ctx.restore()
        if (up < 0.5) for (let n = 0; n < 7; n++) { const a = -Math.PI * (0.1 + n * 0.133), r = up * 380 * k; drop(pen, x + 190 * k + Math.cos(a) * r, water + 20 + Math.sin(a) * r + up * up * 800 * k, 12 * k) }
      }
    })
  }

  // ── Rót Trà ─────────────────────────────────────────────────
  private tea(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, { top, scale: k, spot } = teaTable(racers.length, view), t = now / 1000
    pen.still('tea', () => teaHouse(pen, view.w, view.h, top))
    const trying = show.phase === 'try', playing = show.phase === 'play', shown = show.phase === 'reveal', brew = TEAS[show.round % TEAS.length]
    racers.forEach((p, i) => {
      const { x, y, glass: g, spout } = spot(i), lean = (trying || playing) && p.ms === null ? p.count : 0
      const pouring = lean > POUR_FROM && (playing || (trying && !p.ready)), over = p.turns > 100
      const level = trying ? (p.ready ? 60 : clamp(p.shown) * 50) : shown || playing ? p.shown : 0, high = fillOf(level)
      const mood: Pose['mood'] = shown ? (over ? 'sad' : p.right ? 'happy' : 'calm') : over ? 'sad' : 'calm'
      this.friend(p, show, x, y, k * MOCHI, t, shown && p.right ? idle(t, p.face, 'happy') : { mood, look: 0.8, lean: pouring ? 0.06 : 0, arms: [0.15, p.ms === null ? 0.9 : 0.3] })
      ctx.save()
      ctx.translate(g.x, g.foot); ctx.scale(k, k)
      if (pouring && high < GLASS.h) {
        const wide = 7 + (flow(lean, 1) / 42) * 15, from = spout.y - g.foot
        ctx.lineWidth = wide; ctx.strokeStyle = brew; ctx.beginPath(); ctx.moveTo((spout.x - g.x) / k, from / k); ctx.quadraticCurveTo(0, from / k + 20, 0, from / k + 70); ctx.lineTo(0, -high); ctx.stroke()
      }
      glass(pen, GLASS.w, GLASS.h, high, brew, t, pouring)
      if (over) for (let n = 0; n < 6; n++) { const q = (t * 1.3 + n / 6) % 1; drop(pen, (n % 2 ? 1 : -1) * (GLASS.w / 2 + 6), -GLASS.h + q * GLASS.h, 13) }
      // A line to stop at, with a little flag that the cloth cannot hide.
      if (!trying) {
        const line = -fillOf(show.line), r = GLASS.w / 2
        if (show.size === 2 && playing && level > HIDDEN_FROM) cloth(pen, GLASS.w, GLASS.h)
        ctx.setLineDash([16, 11]); ctx.lineWidth = 8; ctx.strokeStyle = '#E8574F'; ctx.beginPath(); ctx.moveTo(-r - 8, line); ctx.lineTo(r + 14, line); ctx.stroke(); ctx.setLineDash([])
        ctx.translate(r + 16, line); pen.spot('flag', 1, [-8, -26, 46, 26], () => pen.shape([[0, 0], [22, -18], [40, -17], [40, 17], [22, 18]], '#FF7B72', 6, 1))
      }
      ctx.restore()
      // Put away while the result is on, so that it hides nobody's face.
      if (shown) return
      ctx.save()
      ctx.translate(spout.x, spout.y + Math.sin(t * 2 + i) * 3 * k); ctx.rotate((Math.min(lean, 85) * 0.62 * Math.PI) / 180)
      teapot(pen, k, FACES[p.face].main === '#FFFDF8' ? '#B8C2D6' : FACES[p.face].main)
      ctx.restore()
    })
  }

  // ── Kéo Co ──────────────────────────────────────────────────
  private tug(show: Show, now: number) {
    const { pen, view } = this, { ground, scale: k, mid, shift, spot } = field(show, view), t = now / 1000
    pen.still(`tug${k}`, () => tugField(pen, view.w, view.h, ground, k))
    const playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
    const { since } = beatAt(show.size, now - show.startAt), jolt = playing && since < 260 ? Math.sin((since / 260) * Math.PI) : 0
    const y = ground - 98 * k
    let left = mid + shift, right = left
    const all = show.racers.map((p) => ({ p, ...spot(p) })).sort((a, b) => a.y - b.y)
    for (const { x } of all) { left = Math.min(left, x - 150 * k); right = Math.max(right, x + 150 * k) }
    // Nobody holds it any more.
    if (known) rope(pen, left, right, ground + 14 * k, mid + shift, k, 26 * k)
    for (const { p, x, y: feet, out, nth } of all) {
      const fresh = (now - p.caughtAt) / 340, pulled = playing && p.caughtAt > 0 && fresh < 1, pull = pullOf(p.count)
      const heave = pulled && pull !== 'miss' ? Math.sin(fresh * Math.PI) * (pull === 'clean' ? 1 : 0.55) : 0
      if (known && p.rank === 1 && p.ms !== null) { this.friend(p, show, x, feet, k * MOCHI, t, idle(t, p.face, 'happy')); continue }
      const lost = known && p.ms === null && p.rank > 1, fall = lost ? clamp((now - show.since - RUN_KNOWN_MS) / 350) : 0
      // The losers land in the mud.
      const at = x + (mid + out * (nth * 230 - 40) * k - x) * fall
      this.friend(p, show, at + heave * out * 12 * k, feet + fall * 34 * k, k * MOCHI, t, {
        mood: lost ? 'sad' : heave > 0 ? 'busy' : pulled ? 'sad' : 'calm', look: -out * 0.8, arms: lost ? [0.1, 0.1] : [0.35, 0.35],
        lean: lost ? -out * 0.22 * fall : show.phase === 'try' ? out * 0.05 : out * (0.1 + heave * 0.16), hop: lost ? Math.sin(fall * Math.PI) * 60 : 0,
      })
      if (lost && !calmly()) { const q = (now - show.since - RUN_KNOWN_MS - 250) / 700; if (q > 0 && q < 1) for (let n = 0; n < 7; n++) { const a = -Math.PI * (0.1 + n * 0.133); mud(pen, at + Math.cos(a) * q * 190 * k, feet + Math.sin(a) * q * 260 * k + q * q * 240 * k, 15 * k) } }
    }
    if (!known) rope(pen, left, right, y - jolt * 7 * k, mid + shift, k, playing ? 0 : 30 * k)
  }

  // ── Hứng Quả ────────────────────────────────────────────────
  private orchard(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, { ground, scale: k, range, top, y, basket: half, lane } = orchard(racers.length, view), t = now / 1000
    pen.still(`orchard${racers.length}`, () => garden(pen, view.w, view.h, ground, racers.length))
    const playing = show.phase === 'play', passed = now - show.startAt, fall = fallMs(show.size), known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
    racers.forEach((p, i) => {
      const c = lane(i), x = c + p.slide * range, fruitK = Math.min(0.95, half / 62)
      if (playing) {
        show.fruit.forEach((d, n) => {
          const q = (passed - d.at + fall) / fall, after = passed - d.at
          if (q < 0 || after > 900) return
          // In the basket, or the worm is in it: gone. A dodged worm falls like a lost fruit. Until the phone has said so,
          // what it looks like from here.
          const near = land(d, p.slide, p.kid ? KID.basket : 1), into = n < p.down ? p.missed.includes(n) === d.worm : near === 'caught' || near === 'worm'
          if (after >= 0 && into) return
          const speed = (y - top) / fall, fy = Math.min(ground - 8, top + (y - top) * q), flat = top + speed * (after + fall) > ground
          ctx.save()
          ctx.globalAlpha = flat ? clamp((900 - after) / 250) : Math.min(1, q * 8)
          ctx.translate(c + d.x * range, fy)
          if (flat && !d.worm) ctx.scale(1.25, 0.55)
          else ctx.rotate(Math.sin(t * 3 + n) * 0.25)
          if (d.worm) worm(pen, fruitK); else fruit(pen, d.kind, fruitK)
          ctx.restore()
        })
      }
      const since = now - p.caughtAt, ouch = playing && p.caughtAt > 0 && since < 600, mood = moodOf(p, show, now)
      const pose: Pose = known ? idle(t, p.face, mood) : { mood: ouch ? 'sad' : 'calm', look: clamp(p.slide * 0.5 + 0.5) * 2 - 1, arms: [0.95, 0.95], step: Math.abs(p.slide - this.before(p)) > 0.004 ? t * 16 : null }
      this.friend(p, show, x, ground, k * MOCHI, t, pose)
      if (known) return
      ctx.save()
      ctx.translate(x, y + (ouch && !calmly() ? Math.sin(since / 30) * 6 * k : 0))
      basket(pen, (half / 98) * (p.kid ? KID.basket : 1), Math.min(3, Math.floor((p.down - p.missed.length) / 3)))
      ctx.restore()
    })
  }
  private slid = new Map<string, number>()
  /** Where the basket was one picture ago. */
  private before(p: Player) { const was = this.slid.get(p.id) ?? p.slide; this.slid.set(p.id, p.slide); return was }

  // ── Húc Văng ────────────────────────────────────────────────
  private sumo(show: Show, now: number) {
    const { ctx, pen, view } = this, { arena, racers } = show, t = now / 1000, g = stand(view), quiet = calmly()
    pen.still('heights', () => heights(pen, view.w, view.h))
    const trying = show.phase === 'try', playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, ms = now - show.startAt
    const edge = arena && (playing || show.phase === 'reveal') ? arena.floor(ms) : 1, size = g.ball / 100
    const body = racers.map((p, i) => {
      const b = arena?.ball(p.id), lot = (i / racers.length) * Math.PI * 2 + Math.PI
      // Nothing rolls before the start: while trying the ball just goes where the phone leans.
      if (trying) { const home = { x: Math.cos(lot) * 0.5, y: Math.sin(lot) * 0.5 }; return { p, x: home.x + p.slide * 0.28, y: home.y + p.rise * 0.28, vx: 0, down: -1, b } }
      return { p, x: b?.x ?? Math.cos(lot) * 0.55, y: b?.y ?? Math.sin(lot) * 0.55, vx: b?.vx ?? 0, down: playing && b && b.out !== null ? ms - b.out : -1, b }
    }).sort((a, b) => a.y - b.y)
    const one = ({ p, x, y, vx, down, b }: (typeof body)[number]) => {
      if (known) return
      const at = g.at(x, y), q = Math.max(0, down) / 1000, drop = q * q * 1500, near = 0.9 + y * 0.1, k = size * near
      if (down > DOWN_MS) return
      if (down < 0) { ctx.save(); ctx.translate(at.x, at.y + 6); ctx.scale(1, g.flat); ctx.fillStyle = 'rgba(31,26,32,0.16)'; ctx.beginPath(); ctx.arc(0, 0, g.ball * near * 1.02, 0, 7); ctx.fill(); ctx.restore() }
      const hit = b ? clamp(1 - (ms - b.hitAt) / 260) : 0, safe = playing && !!b && ms < b.safe, tilt = readTilt(p.count)
      ctx.save()
      ctx.translate(at.x, at.y - g.ball * near * 0.86 + drop)
      // Rolls as far as it goes.
      ctx.save(); ctx.rotate((x / 0.15) * (quiet ? 0.3 : 1)); rollBall(pen, k, ringOf(p.face)); ctx.restore()
      ctx.restore()
      const pose: Pose = down >= 0 ? { mood: 'sad', arms: [1.1, 1.1], lean: quiet ? 0 : Math.sin(t * 16) * 0.3 } : { mood: hit ? 'busy' : 'calm', lean: clamp((tilt.x * 0.24 - vx * 0.06 + 0.3) / 0.6) * 0.6 - 0.3, look: tilt.x, arms: hit ? [0.9, 0.9] : [0.45, 0.45], squash: hit * 0.1 }
      if (safe && !quiet && Math.floor(t * 9) % 2) ctx.globalAlpha = 0.5
      this.friend(p, show, at.x, at.y - g.ball * near * 1.72 + drop, k * 0.92, t, pose)
      ctx.globalAlpha = 1
      if (safe) { ctx.save(); ctx.globalAlpha = 0.75; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(at.x, at.y - g.ball * 1.9 * near, g.ball * 1.35, g.ball * 2.1, 0, 0, 7); ctx.stroke(); ctx.restore() }
    }
    // Over the far edge one falls behind the floor.
    for (const b of body) if (b.down >= 0 && b.y < 0) one(b)
    ctx.save(); ctx.translate(g.cx, g.cy); disc(pen, g.r, g.flat, edge); ctx.restore()
    for (const b of body) if (!(b.down >= 0 && b.y < 0)) one(b)
    if (playing) for (const { b, x, y } of body) if (b && b.hitAt > 0 && ms - b.hitAt < 240 && b.by) { const o = body.find((c) => c.p.id === b.by); if (o && o.p.id > b.id) { const m = g.at((x + o.x) / 2, (y + o.y) / 2), q = (ms - b.hitAt) / 240; for (const s of [0, 1, 2, 3]) twinkle(pen, m.x + Math.cos(s * 1.57 + 0.6) * (30 + q * 70), m.y - g.ball + Math.sin(s * 1.57 + 0.6) * (24 + q * 50), 24 * (1 - q * 0.6)) } }
    if (known) racers.forEach((p, i) => { const s = g.line(i, racers.length); this.friend(p, show, s.x, s.y, s.k, t, idle(t, p.face, moodOf(p, show, now))) })
  }

  // ── Chèo Thuyền ─────────────────────────────────────────────
  private boat(show: Show, now: number) {
    const { ctx, pen, view } = this, { raft, racers } = show, t = now / 1000, g = stream(racers.length, view), quiet = calmly(), ms = now - show.startAt
    pen.still('river', () => riverside(pen, view.w, view.h, g.half))
    const playing = show.phase === 'play', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, fall = driftMs(show.size), speed = (g.boat - g.top) / fall
    const paste = (x: number, y: number, draw: () => void, turn = 0) => { ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); draw(); ctx.restore() }
    // The water goes by, as fast as what swims in it.
    ctx.save(); ctx.strokeStyle = '#DFF4FF'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath()
    const gone = playing ? ms * speed : quiet ? 0 : t * 60
    for (let i = 0; i < 16; i++) { const x = g.mid + (((i * 0.618) % 1) * 2 - 1) * g.half * 0.9, y = ((i * 211 + gone) % (view.h + 120)) - 60; ctx.moveTo(x - 24, y); ctx.quadraticCurveTo(x - 8, y - 12, x + 6, y); ctx.quadraticCurveTo(x + 18, y + 8, x + 30, y - 2) }
    ctx.stroke(); ctx.restore()
    const size = g.reach / 190, all = playing && raft ? raft.all.flatMap((d, i) => {
      const y = g.boat + (ms - d.at) * speed
      return y < g.top || y > view.h + 90 || raft.taken.includes(i) ? [] : [{ ...d, y, i }]
    }) : []
    const swim = (d: (typeof all)[number]) => paste(g.x(d.x), d.y, () => (d.rock ? boulder(pen, size * 0.85) : lotus(pen, size)), quiet || d.rock ? 0 : Math.sin(t * 2.4 + d.i) * 0.08)
    for (const d of all) if (d.y <= g.boat) swim(d)
    // While trying it goes where all of them together lean.
    const lean = racers.length ? racers.reduce((sum, p) => sum + p.slide, 0) / racers.length : 0
    const x = g.x(playing || show.phase === 'reveal' ? raft?.x ?? 0 : lean * 0.5), v = playing ? raft?.v ?? 0 : 0, hit = playing && raft ? ms - raft.hitAt : Infinity, dazed = hit < DAZED_MS
    const roll = quiet ? 0 : (dazed ? Math.sin(hit / 45) * 0.09 * (1 - hit / DAZED_MS) : clamp((v + 1.5) / 3) * 0.1 - 0.05) + Math.sin(t * 2) * 0.012
    ctx.save(); ctx.translate(x, g.boat); ctx.rotate(roll)
    hull(pen, g.hull, false)
    racers.forEach((p, i) => {
      const at = (i - (racers.length - 1) / 2) * g.seat, glad = playing && raft && ms - raft.gotAt < 380
      const pose: Pose = known ? { ...idle(t, p.face, 'happy'), hop: quiet ? 0 : Math.abs(Math.sin(t * 5 + i)) * 26 } : dazed ? { mood: 'sad', arms: [1, 1] } : { mood: glad ? 'happy' : 'calm', look: clamp(p.slide * 0.5 + 0.5) * 2 - 1, lean: quiet ? 0 : p.slide * 0.22, arms: [0.55, 0.55] }
      this.friend(p, show, at, -22 * g.hull, g.k, t, pose)
    })
    hull(pen, g.hull, true)
    // Who leans where: the crew has to agree.
    racers.forEach((p, i) => {
      if (known || Math.abs(p.slide) < 0.18) return
      const at = (i - (racers.length - 1) / 2) * g.seat, s = Math.sign(p.slide), long = 10 + Math.abs(p.slide) * 22
      ctx.fillStyle = ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; ctx.lineJoin = 'round'
      ctx.beginPath(); ctx.moveTo(at + s * long * g.hull, 22 * g.hull); ctx.lineTo(at - s * 8 * g.hull, 9 * g.hull); ctx.lineTo(at - s * 8 * g.hull, 35 * g.hull); ctx.closePath(); ctx.fill(); ctx.stroke()
    })
    ctx.restore()
    for (const d of all) if (d.y > g.boat) swim(d)
    if (playing && raft && ms - raft.gotAt < 380) for (const s of [-1, 1]) twinkle(pen, x + s * g.reach * 0.8, g.boat - 150 * g.k - (ms - raft.gotAt) * 0.12, 30)
    if (known) confetti(pen, view.w, view.h, (now - show.since - RUN_KNOWN_MS) / 1000, show.stars === 3 ? 60 : 24)
  }

  // ── Ru Ngủ ──────────────────────────────────────────────────
  private swayed = new Map<string, number>()
  private babies(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, t = now / 1000, g = nursery(racers.length, view), k = g.scale
    pen.still('bedroom', () => bedroom(pen, view.w, view.h, g.ground))
    const playing = show.phase === 'play', moving = playing || show.phase === 'try', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS
    racers.forEach((p, i) => {
      const x = g.lane(i), { pace, lean } = readLull(p.count), over = show.phase === 'reveal', asleep = (playing || over) && (p.ms !== null || p.turns >= show.goal), feel = feelOf(pace, show.wantOf(p))
      // News of the hand comes some ten times a second: the cradle follows softly.
      const was = this.swayed.get(p.id) ?? 0, sway = was + ((moving && !asleep ? lean : 0) - was) * 0.22
      this.swayed.set(p.id, sway)
      const cry = playing && !asleep && feel === 'cry', baby = asleep ? 'asleep' : cry ? 'cry' : playing && p.turns > 55 ? 'drowsy' : 'awake'
      const pose: Pose = known ? idle(t, p.face, moodOf(p, show, now)) : { mood: asleep ? 'happy' : cry ? 'sad' : 'calm', lean: sway * 0.1, look: sway, arms: asleep ? [0.1, 0.1] : [0.5, 0.5] }
      this.friend(p, show, x, g.ground - 118 * k, k * 1.02, t, pose)
      ctx.save(); ctx.translate(x + sway * 26 * k, g.ground + 50 * k); ctx.rotate(sway * 0.13); cradleOf(pen, k * 1.02, ringOf(p.face), baby); ctx.restore()
      if (asleep) for (const n of [0, 1, 2]) {
        const q = calmly() ? (n + 0.5) / 3 : (t * 0.35 + n / 3) % 1
        ctx.save(); ctx.globalAlpha = Math.sin(q * Math.PI); ctx.translate(x + (90 + q * 70) * k, g.ground - (190 + q * 170) * k); ctx.rotate(-0.15); ctx.scale(k * (0.7 + q * 0.7), k * (0.7 + q * 0.7))
        pen.line([[-20, -22], [20, -22], [-20, 22], [20, 22]], 11, '#6C5CC7', 1); ctx.restore()
      }
    })
  }

  // ── Ném Vòng ────────────────────────────────────────────────
  private rings(show: Show, now: number) {
    const { ctx, pen, view } = this, racers = show.racers, t = now / 1000, g = duckPond(racers.length, view), k = g.scale * MOCHI, still = calmly()
    pen.still('rings', () => duckery(pen, view.w, view.h, g.top, g.bottom))
    const playing = show.phase === 'play', trying = show.phase === 'try', known = show.phase === 'reveal' && now - show.since > RUN_KNOWN_MS, ms = now - show.startAt
    const paste = (x: number, y: number, draw: () => void, flip = 1) => { ctx.save(); ctx.translate(x, y); if (flip < 0) ctx.scale(-1, 1); draw(); ctx.restore() }
    /** Where a duck swims now, and on which of the two lanes. */
    const swims = (i: number) => { const d = show.ducks[i], x = duckX(d, ms); return x === null ? null : { x: g.x(x), y: g.water + d.side * 52 + (still ? 0 : Math.sin(t * 3 + i * 2) * 5), to: -d.side } }
    const around = (p: Player, n: number, { x, y, to }: { x: number; y: number; to: number }) => paste(x + to * 36 * g.duck, y - (54 + n * 15) * g.duck, () => hoop(pen, g.duck * 0.9, ringOf(p.face), true))
    if (trying) for (const s of [-1, 1]) paste(g.x(s * 0.5), g.water + s * 52 + (still ? 0 : Math.sin(t * 3 + s) * 5), () => duckling(pen, g.duck, false), -s)
    if (playing) for (const side of [-1, 1]) show.ducks.forEach((d, i) => {
      const at = d.side === side ? swims(i) : null
      if (!at) return
      // On its neck as soon as it has come down, whatever the line still has to say.
      const has = racers.filter((p) => p.ringed.includes(i) || (p.thrown.duck === i && p.thrownAt > 0 && now - p.thrownAt >= RING_MS && now - p.thrownAt < RING_MS + 300))
      paste(at.x, at.y, () => duckling(pen, g.duck, has.length > 0), at.to)
      has.forEach((p, n) => around(p, n, at))
    })
    racers.forEach((p, i) => {
      const x = g.lane(i), since = p.thrownAt ? now - p.thrownAt : Infinity, flying = playing && since < RING_MS, colour = ringOf(p.face), hand = { x: x + 95 * k, y: g.ground - 190 * k }
      const ready = (playing && since > RELOAD_MS) || (trying && !p.ready) || show.phase === 'count', aim = g.x(p.slide)
      if ((playing && ready) || trying) {
        // A ghost of the ring where it would come down, and whose it is.
        ctx.save(); ctx.globalAlpha = 0.75; ctx.strokeStyle = edgeOf(colour); ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.setLineDash([2, 20])
        ctx.beginPath(); ctx.moveTo(hand.x, hand.y - 20); ctx.quadraticCurveTo((hand.x + aim) / 2, g.water - 60, aim, g.water); ctx.stroke(); ctx.restore()
        ctx.globalAlpha = 0.6; paste(aim, g.water, () => hoop(pen, g.duck * 1.1, colour)); ctx.globalAlpha = 1
      }
      const swing = clamp(1 - since / 260), mood = moodOf(p, show, now)
      const pose: Pose = known ? idle(t, p.face, mood) : { mood: swing ? 'busy' : playing && p.caughtAt && now - p.caughtAt < 700 ? 'happy' : 'calm', look: clamp((p.slide + 1) / 2) * 2 - 1, hop: swing * 24, arms: [0.3, ready ? 0.85 : swing ? 1.1 : 0.35] }
      this.friend(p, show, x, g.ground, k, t, pose)
      if (ready) paste(hand.x, hand.y, () => hoop(pen, k * 0.8, colour))
      if (flying) {
        const q = since / RING_MS, duck = p.thrown.duck >= 0 ? swims(p.thrown.duck) : null, to = duck ? { x: duck.x + duck.to * 36 * g.duck, y: duck.y - 54 * g.duck } : { x: g.x(p.thrown.x), y: g.water }
        ctx.save(); ctx.translate(hand.x + (to.x - hand.x) * q, hand.y + (to.y - hand.y) * q - Math.sin(q * Math.PI) * 190); if (!still) ctx.rotate(Math.sin(q * 14) * 0.25)
        hoop(pen, k * 0.8 + (g.duck * 0.9 - k * 0.8) * q, colour); ctx.restore()
      } else if (playing && p.thrown.duck < 0 && since < RING_MS + 600) ripple(pen, g.x(p.thrown.x), g.water, 30 + (since - RING_MS) * 0.09, 1 - (since - RING_MS) / 600)
      if (playing && p.caughtAt && now - p.caughtAt < 420) for (const s of [-1, 1]) twinkle(pen, x + s * 120 * k, g.ground - 220 * k, 26 * k)
    })
  }

  // ── Đếm Chim ────────────────────────────────────────────────
  private sky(show: Show, now: number) {
    const { ctx, pen, view } = this
    pen.still('sky', () => pen.sky(view.w, view.h, '#CDEBFA'))
    for (let i = 0; i < 4; i++) cloud(pen, (((i * 0.29 + now / 400000) % 1.2) - 0.1) * view.w, 230 + ((i * 173) % 430), 1.1 - i * 0.12)
    if (show.phase === 'try') {
      const size = isTall(view) ? 220 : Math.min(260, view.w / 7)
      ;([0, 1, 2] as const).forEach((tint, i) => thing(pen, { kind: 'bird', tint, side: 1, phase: i }, view.w / 2 + (i - 1) * size * 1.35, view.h / 2 - 40 + Math.sin(now / 500 + i) * 12, size, now / 1000))
      return
    }
    if (show.phase === 'count') return
    const sky = skyBox(view)
    const t = (show.phase === 'reveal' ? show.since - show.startAt : now - show.startAt) / 1000
    for (const f of show.flyers) {
      const at = place(f, t)
      const { x, y } = sky.at(at.x, at.y)
      ctx.globalAlpha = show.phase === 'reveal' ? 0.6 : clamp(t * 6)
      thing(pen, f, x, y, f.size * sky.unit, now / 1000)
    }
    ctx.globalAlpha = 1
  }
}
