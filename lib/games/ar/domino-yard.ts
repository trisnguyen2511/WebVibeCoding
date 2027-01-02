// Domino Quanh Phòng — the floor one builds on: what the finger does, taking back, pushing, standing it all up again.
import { COLORS, free, inWall, KINDS, MOST, Pen, Run, STEP, type Hit, type Kind, type Piece, type Wall } from './domino'
import { artOf, fieldOf, PICTURES, sizeOf, type Art, type PictureId } from './domino-art'
import type { Level } from './domino-levels'

/** Metres: how tall a domino is. */
export const SIZES = { ban: 0.048, san: 0.13, lon: 0.34 } as const
export type Size = keyof typeof SIZES
/** Bigger ones take longer, as they do in life. */
export const PACE: Record<Size, number> = { ban: 1, san: 0.9, lon: 0.72 }
/** As far out as it goes, in pieces. */
export const FAR = 32
export const RAINBOW = COLORS.length

/** Ready-made figures, around 0,0. */
const ring = <T,>(n: number, f: (t: number) => T) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
export const SHAPES = [
  { id: 'xoan', icon: '🌀', name: 'Xoắn ốc', points: ring(240, (t) => { const [a, r] = [t * 3 * 2 * Math.PI, 4.4 - t * 3.3]; return [Math.cos(a) * r, Math.sin(a) * r] as const }) },
  // The sharp end at the bottom is left out: round it goes, or nothing falls past it.
  { id: 'tim', icon: '❤️', name: 'Trái tim', points: ring(160, (t) => 0.45 + t * (2 * Math.PI - 0.9)).filter((a) => Math.abs(a - Math.PI) > 0.5).map((a) => [3.2 * Math.sin(a) ** 3, -0.2 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))] as const) },
  { id: 'song', icon: '🌊', name: 'Sóng', points: ring(160, (t) => [t * 12 - 6, Math.sin(t * 4 * Math.PI) * 1.5] as const) },
  { id: 'hoa', icon: '🌸', name: 'Hoa', points: ring(240, (t) => { const [a, r] = [t * 2 * Math.PI * 0.97, 3.6 + 0.9 * Math.cos(t * 2 * Math.PI * 5)]; return [Math.cos(a) * r, Math.sin(a) * r] as const }) },
] as const
export type ShapeId = (typeof SHAPES)[number]['id']
export type Tool = 'rai' | 'xoa' | Exclude<Kind, 'quan'> | ShapeId | PictureId | 'chu'
export type Stage = 'build' | 'run' | 'done'
export interface Result { fell: number; left: number; rung: number; bells: number; broken: number; /** Puzzles only: 0..3. */ stars: number; seconds: number }

/** Friends building on the same floor: a push is for everybody. */
export interface Mates { push(): void; again(): void }
/** An id says whose piece it is (seat) and when it came, so that all phones have them in the same order. */
export const SEATS = 8

const wrap = (i: number) => ((i % COLORS.length) + COLORS.length) % COLORS.length

export class Yard {
  pieces: Piece[] = []
  tool: Tool = 'rai'
  /** Index into COLORS, or RAINBOW. */
  color: number = RAINBOW
  /** What `chu` writes. */
  words = 'TẾT'
  /** Pictures show only once they have fallen. */
  secret = false
  stage: Stage = 'build'
  run: Run | null = null
  result: Result | null = null
  /** Goes up whenever a piece comes, goes or turns, for the picture. */
  changes = 0
  /** Dots along one of the ways through the puzzle. */
  hinting = false
  /** The machine has laid it: no stars for that. */
  shownHow = false
  mates: Mates | null = null
  seat = 0
  private ids = 0
  private steps: Piece[][] = []
  private pen: Pen | null = null
  private spot: readonly [number, number] = [0, 0]
  private rubbed: Piece[] = []
  private ears = new Set<() => void>()
  private full = false

  constructor(readonly level: Level | null = null, before: readonly Omit<Piece, 'id'>[] = []) {
    if (level) {
      const [x, z, yaw] = level.start
      this.pieces.push({ id: this.nextId(), kind: 'quan', x, z, yaw, color: 0, fixed: true })
      level.things.forEach((t) => this.pieces.push({ id: this.nextId(), ...t, yaw: 0, color: 0, fixed: true }))
    } else this.pieces = before.slice(0, MOST).map((p) => ({ ...p, id: this.nextId() }))
  }
  private nextId() { return ++this.ids * SEATS + this.seat }

  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  /** Another tool or colour: nothing on the floor changes. */
  told() { this.ears.forEach((f) => f()) }
  private changed() {
    this.changes++
    this.ears.forEach((f) => f())
  }

  get walls(): readonly Wall[] { return this.level?.walls ?? [] }
  get dominoes(): number { return this.pieces.reduce((n, p) => n + (p.kind === 'quan' ? 1 : 0), 0) }
  /** Put down by the player. */
  get used(): number { return this.pieces.reduce((n, p) => n + (p.kind === 'quan' && !p.fixed ? 1 : 0), 0) }
  get stock(): number { return this.level?.stock ?? MOST }
  get canUndo(): boolean { return this.stage === 'build' && this.steps.length > 0 }
  /** The one that gets the push. */
  get first(): Piece | null { return this.pieces.find((p) => p.kind === 'quan') ?? null }

  private add(kind: Kind, x: number, z: number, yaw: number): Piece | null {
    if (Math.abs(x) > FAR || Math.abs(z) > FAR || inWall(this.walls, x, z, kind === 'quan' ? 0.12 : 0.3)) return null
    if (this.pieces.length >= MOST || (kind === 'quan' && this.used >= this.stock)) { this.full = true; return null }
    if (!free(this.pieces, x, z, kind)) return null
    const p: Piece = { id: this.nextId(), kind, x, z, yaw, color: kind === 'quan' ? (this.color === RAINBOW ? 1 + (this.dominoes % (COLORS.length - 1)) : wrap(this.color)) : 0 }
    this.pieces.push(p)
    return p
  }

  /** What a tap would put down as one field. */
  get art(): Art | null { return this.tool === 'chu' ? artOf(this.words, this.color === RAINBOW ? undefined : this.color || 1) : PICTURES.find((p) => p.id === this.tool)?.rows ?? null }
  /** All of it or nothing: a picture with holes neither shows nor falls. */
  private field(art: Art, x: number, z: number, turn: number): string | null {
    const [need, left] = [sizeOf(art), MOST - this.pieces.length]
    if (need > left) return left < 60 ? 'Hết domino rồi, xoá bớt đã nhé' : `Cần ${need} quân mà chỉ còn ${left}`
    const spots = fieldOf(art, x, z, turn)
    if (spots.some((p) => Math.abs(p.x) > FAR || Math.abs(p.z) > FAR)) return 'Xa quá rồi, chọn chỗ gần tờ giấy hơn'
    if (spots.some((p) => !free(this.pieces, p.x, p.z))) return 'Chỗ này chật quá, chọn chỗ trống hơn'
    const made = spots.map((p): Piece => ({ id: this.nextId(), kind: 'quan', ...p, ...(this.secret && { secret: true }) }))
    this.pieces.push(...made)
    this.step(made)
    return null
  }

  /** The finger touches the floor here. Says what went wrong, if anything did. `turn`: where the one who taps stands, for what has to be read. */
  down(x: number, z: number, turn = 0): string | null {
    if (this.stage !== 'build') return null
    this.spot = [x, z]
    this.full = false
    const { tool } = this
    if (tool === 'rai') {
      this.pen = new Pen(() => this.pieces, (a, b, yaw) => this.add('quan', a, b, yaw))
      this.pen.to(x, z)
      return null
    }
    if (tool === 'xoa') {
      this.rubbed = []
      this.rub(x, z)
      return null
    }
    const { art } = this
    if (art || tool === 'chu') return art ? this.field(art, x, z, turn) : 'Gõ vài chữ trước đã'
    const shape = SHAPES.find((s) => s.id === tool)
    if (shape) {
      // On its own: begun next to another line it would grow out of that one.
      const made: Piece[] = []
      const pen = new Pen(() => [], (a, b, yaw) => { const p = this.add('quan', x + a, z + b, yaw); if (p) made.push(p); return p })
      shape.points.forEach(([a, b]) => pen.to(a, b, STEP))
      if (made.length) this.step(made)
      return this.full ? 'Hết domino rồi' : made.length < 8 ? 'Chỗ này chật quá, chọn chỗ trống hơn' : null
    }
    const thing = this.add(KINDS.find((k) => k === tool) ?? 'chuong', x, z, 0)
    if (!thing) return this.full ? `Đủ ${MOST} món rồi` : 'Chỗ này có đồ rồi'
    this.step([thing])
    return null
  }
  move(x: number, z: number) {
    if (this.stage !== 'build') return
    const [fx, fz] = this.spot
    this.spot = [x, z]
    if (this.pen) {
      const before = this.pieces.length
      this.pen.to(x, z)
      if (this.pieces.length !== before) this.changed()
    } else if (this.tool === 'xoa') {
      // A quick finger skips nothing.
      const n = Math.max(1, Math.ceil(Math.hypot(x - fx, z - fz) / 0.3))
      for (let i = 1; i <= n; i++) this.rub(fx + ((x - fx) * i) / n, fz + ((z - fz) * i) / n)
    }
  }
  up(): string | null {
    const { pen } = this
    this.pen = null
    if (pen) {
      pen.end(...this.spot)
      if (pen.made.length) this.step(pen.made)
      if (this.full) return 'Hết domino rồi'
    } else if (this.rubbed.length) {
      // Undoing brings back what was rubbed out.
      this.steps.push(this.rubbed.map((p) => ({ ...p, id: -p.id })))
      this.rubbed = []
      this.changed()
    }
    return null
  }
  private step(made: Piece[]) {
    this.steps.push(made)
    if (this.steps.length > 60) this.steps.shift()
    this.changed()
  }
  private rub(x: number, z: number) {
    const gone = this.pieces.filter((p) => !p.fixed && Math.hypot(p.x - x, p.z - z) < 0.42)
    if (!gone.length) return
    this.rubbed.push(...gone)
    this.pieces = this.pieces.filter((p) => !gone.includes(p))
    this.changed()
  }

  undo() {
    if (!this.canUndo) return
    const last = this.steps.pop() ?? []
    if (last[0]?.id < 0) this.pieces.push(...last.map((p) => ({ ...p, id: -p.id })))
    else { const ids = new Set(last.map((p) => p.id)); this.pieces = this.pieces.filter((p) => !ids.has(p.id)) }
    // The push goes to the oldest piece, whatever has been rubbed out in between.
    this.pieces.sort((a, b) => a.id - b.id)
    this.changed()
  }
  clear() {
    if (this.stage !== 'build') this.again()
    const gone = this.pieces.filter((p) => !p.fixed)
    this.shownHow = false
    if (!gone.length) return
    this.pieces = this.pieces.filter((p) => p.fixed)
    this.steps.push(gone.map((p) => ({ ...p, id: -p.id })))
    this.changed()
  }

  push(): boolean {
    const { first } = this
    if (this.stage !== 'build' || !first) return false
    this.pen = null
    if (this.mates) this.mates.push()
    else this.start()
    return true
  }
  /** Everything back on its feet. */
  again() {
    if (this.mates && this.stage !== 'build') this.mates.again()
    else this.stand()
  }
  /** The push itself, on this phone. */
  start() {
    const { first } = this
    if (!first) return
    this.pen = null
    this.result = null
    this.run = new Run(this.pieces, this.walls)
    this.run.push(first.id, [Math.sin(first.yaw), Math.cos(first.yaw)])
    this.stage = 'run'
    this.changed()
  }
  /** What friends have put down, turned (the same id again) or taken away. */
  merge(add: readonly Piece[], gone: readonly number[], all = false) {
    const out = new Set([...gone, ...add.map((p) => p.id)])
    this.pieces = [...(all ? [] : this.pieces.filter((p) => !out.has(p.id))), ...add].sort((a, b) => a.id - b.id)
    for (const p of add) this.ids = Math.max(this.ids, Math.floor(p.id / SEATS))
    this.changed()
  }
  /** Is a line being drawn or rubbed out right now? */
  get busy(): boolean { return !!this.pen || this.rubbed.length > 0 }
  stand() {
    this.run = null
    this.result = null
    this.stage = 'build'
    this.changed()
  }

  /** What fell, rang and rolled in this stretch of time. */
  advance(dt: number): Hit[] {
    const { run } = this
    if (!run || this.stage !== 'run') return []
    run.advance(dt)
    const hits = run.hear()
    if (run.over) {
      this.stage = 'done'
      this.result = this.judge(run)
      this.changed()
    }
    return hits
  }
  private judge(run: Run): Result {
    const touched = (k: Kind) => this.pieces.filter((p) => p.kind === k && run.falls.has(p.id)).length
    const bells = this.pieces.filter((p) => p.kind === 'chuong').length
    const [rung, broken] = [touched('chuong'), touched('binh')]
    const won = !!this.level && rung === bells && !broken
    const stars = !this.level || !won || this.shownHow ? 0 : this.used <= this.level.par[0] ? 3 : this.used <= this.level.par[1] ? 2 : 1
    return { fell: run.count, left: this.dominoes - run.count, rung, bells, broken, stars, seconds: run.time }
  }

  /** Plays one of the ways through the puzzle. */
  showWay() {
    if (!this.level) return
    this.again()
    this.clear()
    const before = [this.tool, this.color] as const
    this.tool = 'rai'
    for (const stroke of this.level.way) {
      this.down(...stroke[0])
      stroke.forEach((p) => this.move(...p))
      this.up()
    }
    ;[this.tool, this.color] = before
    this.shownHow = true
  }
}
