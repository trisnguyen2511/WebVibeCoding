// Xây Nhà Quanh Mình — the night watch. A fire burns in the middle, and things crawl out of the dark to put it out.
// What was built by day holds them up at night: they look for the way in, or gnaw through the softest wall. Nothing
// of the house is ever broken. All lengths in blocks, all times in seconds. In a room the host's phone runs the night; the
// others get a picture of it ten times a second (`follow`) and say whom they hit.
import { BLOCKS, cellOf, keyOf, kind, shines, type BlockId, type Cell, type World } from './world'

export const FOES = {
  bun: { name: 'Bùn nhỏ', hp: 2, pace: 1, bite: 1, bulk: 0.42, from: 1, share: 6 },
  chay: { name: 'Bóng lướt', hp: 1, pace: 1.7, bite: 1, bulk: 0.32, from: 2, share: 3 },
  to: { name: 'Bùn cổ thụ', hp: 5, pace: 0.6, bite: 2, bulk: 0.68, from: 4, share: 1.2 },
  /** Over the walls, and down on the fire from above. */
  doi: { name: 'Dơi đêm', hp: 1, pace: 1.9, bite: 1, bulk: 0.34, from: 3, share: 2 },
} as const
export type FoeKind = keyof typeof FOES
export const FOE_KINDS = Object.keys(FOES) as FoeKind[]
/** How much the fire can take. */
export const FLAMES = 5
export const NIGHT = {
  /** How many come: in the first night, and more with each. */
  foes: 7, more: 3, most: 70,
  /** They come over this long; later nights are longer, but not by as much as there are more of them. */
  lasts: 34, longer: 2.5,
  /** One more hit each after this many nights. */
  tougher: 5,
  /** So many more for everybody else who keeps watch as well. */
  friend: 0.5,
  /** Before the first one. */
  calm: 3,
  /** Coming up out of the floor: time to see them. */
  rise: 1.3,
  /** Until this night they come from one side only. */
  oneSide: 2, arc: 1.1,
}
/** An ordinary one is this long on the way when nothing stands there. */
const WALK = 12
/** Seconds to get through one block, by what it is made of. */
const CHEW: Partial<Record<number, number>> = { [kind('leaves')]: 3, [kind('glass')]: 4, [kind('sand')]: 4, [kind('dirt')]: 5, [kind('grass')]: 5, [kind('planks')]: 6, [kind('log')]: 8, [kind('white')]: 7, [kind('roof')]: 7, [kind('stone')]: 12, [kind('brick')]: 12, [kind('black')]: 12, [kind('gold')]: 15, [kind('lamp')]: 4, [kind('lantern')]: 4, [kind('crystal')]: 4, [kind('star')]: 4, [kind('water')]: 4 }
const SOFT = 4
/** How a bat flies: as high as this far out, lower and lower, and always clear of what is built below. */
export const WING = { top: 4, low: 1.3, slope: 0.55, clear: 0.35, /** So much longer than the others it needs to get through: small teeth. */ teeth: 2 }
/** They cannot stand the light. */
export const LAMP = { reach: 3.5, high: 4, slow: 0.75, every: 8 }
export const DOG = { reach: 1.7, high: 1.5, every: 1.4 }
/** `reach`: over the little house on the table one is a giant, a hundred blocks up. */
export const BOLT = { every: 0.3, /** A held button and the pictures do not fall together: so much too early is fine. */ early: 0.05, reach: 140, /** How far beside it still counts, as an angle. */ help: 0.05 }

export interface Foe { id: number; kind: FoeKind; x: number; /** Above the ground. */ y: number; z: number; hp: number; face: number; at: [number, number]; to: [number, number] | null; /** Left of coming up. */ rise: number; /** Left of gnawing. */ gnaw: number; burn: number }
export type WatchEvent =
  | { e: 'rise' | 'gnaw' | 'hurt' | 'gone' | 'bite'; x: number; y: number; z: number; kind: FoeKind }
  | { e: 'won' }
  | { e: 'lost' }

const ENDS = [null, 'won', 'lost'] as const
/** Numbers before the first foe in a picture. */
const HEAD = 11
/** Numbers for each foe. */
const EACH = 9
const FREE = 1
const nearby = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const chewOf = (type: number | undefined) => (type === undefined ? 0 : CHEW[type] ?? SOFT)

/** Where the fire goes: the free spot on the ground nearest to the sheet. */
export function hearth(world: World, far = 6): Cell | null {
  let best: Cell | null = null
  for (let x = -far; x <= far; x++) for (let z = -far; z <= far; z++) {
    if (world.has(keyOf([x, 0, z])) || world.has(keyOf([x, 1, z]))) continue
    if (!best || Math.hypot(x, z) < Math.hypot(best[0], best[2])) best = [x, 0, z]
  }
  return best
}

/** From how far they come: about as far as a room is wide, whatever the size of a block. */
export const ringOf = (size: number) => Math.round(Math.max(7, Math.min(14, 4.5 / size)))

/** What the night brings, in order. */
export function crowdOf(night: number, rnd: () => number, hands = 1): FoeKind[] {
  const n = Math.min(NIGHT.most, Math.round((NIGHT.foes + NIGHT.more * (night - 1)) * (1 + NIGHT.friend * (hands - 1))))
  const known = FOE_KINDS.filter((k) => FOES[k].from <= night)
  const whole = known.reduce((sum, k) => sum + FOES[k].share, 0)
  return Array.from({ length: n }, () => {
    let at = rnd() * whole
    return known.find((k) => (at -= FOES[k].share) < 0) ?? 'bun'
  })
}

export class Watch {
  hp = FLAMES
  foes: Foe[] = []
  over: 'won' | 'lost' | null = null
  time = 0
  felled = 0
  /** Until the next bolt is ready. */
  reload = 0
  private coming: { kind: FoeKind; at: number }[] = []
  /** Only a picture of what the host's phone works out: how many are still to come. Null: this is the real one. */
  private later: number | null = null
  /** Since the last step: what friends hit, or what the last pictures showed. */
  private news: WatchEvent[] = []
  private nr = 0
  private known: World | null = null
  /** By spot: seconds to the fire. */
  private cost = new Map<number, number>()
  private lamps: Cell[] = []
  /** By spot: where the highest block there ends. */
  private tops = new Map<number, number>()
  /** The softest way down to the fire, of the nine spots over it. */
  private gap = { x: 0, z: 0, chew: 0 }
  private side: number
  private bark = 0
  /** Tells one night from another with the same number. */
  private mark = Math.floor(Math.random() * 1e9)

  constructor(readonly night: number, readonly fire: Cell, readonly ring: number, private rnd: () => number = Math.random, hands = 1) {
    const crowd = crowdOf(night, rnd, hands)
    const lasts = NIGHT.lasts + NIGHT.longer * (night - 1)
    this.coming = crowd.map((kind, i) => ({ kind, at: NIGHT.calm + (lasts * i) / crowd.length + rnd() * 1.5 }))
    this.side = rnd() * Math.PI * 2
  }

  /** Still to be dealt with. */
  get left() { return (this.later ?? this.coming.length) + this.foes.length }

  step(world: World, dt: number, dogs: readonly { x: number; z: number }[] = []): WatchEvent[] {
    const out = this.news
    this.news = []
    if (this.later !== null) { this.reload = Math.max(0, this.reload - dt); return out }
    if (this.over) return out
    if (world !== this.known) this.learn(world)
    this.time += dt
    this.reload = Math.max(0, this.reload - dt)
    this.bark = Math.max(0, this.bark - dt)
    while (this.coming.length && this.coming[0].at <= this.time) this.rise(this.coming.shift()!.kind, out)
    for (const f of [...this.foes]) this.crawl(f, dt, out)
    if (this.bark === 0) for (const d of dogs) {
      const f = this.foes.find((o) => o.rise <= 0 && o.y < DOG.high && Math.hypot(o.x - d.x, o.z - d.z) < DOG.reach)
      if (!f) continue
      this.bark = DOG.every
      this.hurt(f, out)
      break
    }
    if (this.hp <= 0) { this.over = 'lost'; out.push({ e: 'lost' }) } else if (!this.left) { this.over = 'won'; out.push({ e: 'won' }) }
    return out
  }

  /**
   * `from` and `dir` in blocks: whoever is nearest to that line. Light goes through the walls of one's own house: what
   * is built should only ever help. Null: not ready yet. On a friend's phone nothing happens to `hit` but that one sees it: the host has to be told.
   */
  shoot(from: readonly number[], dir: readonly number[]): { at: [number, number, number]; hit: number | null; events: WatchEvent[] } | null {
    if (this.over || this.reload > BOLT.early) return null
    this.reload += BOLT.every
    const long = Math.hypot(...dir)
    const d = dir.map((v) => v / long)
    const events: WatchEvent[] = []
    let best: { f: Foe; far: number; off: number } | null = null
    for (const f of this.foes) {
      const { bulk } = FOES[f.kind]
      const to = [f.x - from[0], f.y + bulk - from[1], f.z - from[2]]
      const far = Math.hypot(...to)
      const along = to[0] * d[0] + to[1] * d[1] + to[2] * d[2]
      if (along <= 0 || far > BOLT.reach) continue
      const off = Math.acos(Math.min(1, along / far)) - Math.atan2(bulk, far)
      if (off > BOLT.help || (best && off >= best.off)) continue
      best = { f, far, off }
    }
    if (!best) {
      // Into the floor, or off into the night.
      const reach = d[1] < -0.02 ? Math.min(BOLT.reach, -from[1] / d[1]) : BOLT.reach
      return { at: [from[0] + d[0] * reach, from[1] + d[1] * reach, from[2] + d[2] * reach], hit: null, events }
    }
    const { f } = best
    if (this.later === null) this.hurt(f, events)
    return { at: [f.x, f.y + FOES[f.kind].bulk, f.z], hit: f.id, events }
  }

  /** A friend hit this one. */
  strike(id: number) {
    const f = this.foes.find((o) => o.id === id)
    if (f && !this.over) this.hurt(f, this.news)
  }

  /** The night as plain numbers, for the others in the room. */
  wire(): number[] {
    const r = (v: number) => Math.round(v * 100)
    return [this.night, ...this.fire, this.ring, this.hp, this.left - this.foes.length, this.felled, ENDS.indexOf(this.over), this.mark, r(this.time), ...this.foes.flatMap((f) => [f.id, FOE_KINDS.indexOf(f.kind), r(f.x), r(f.z), f.hp, r(f.face), r(Math.max(0, f.rise)), f.gnaw > 0 ? 1 : 0, r(f.y)])]
  }

  /** Of this night, and not older than what is known already? */
  shows(w: readonly number[]): 'newer' | 'older' | 'other' { return w[9] !== this.mark ? 'other' : w[10] >= Math.round(this.time * 100) ? 'newer' : 'older' }

  /** Takes over a newer picture of the same night, and works out what must have happened in between. */
  follow(w: readonly number[]) {
    const old = this.foes
    const first = this.later === null
    const { hp, over, felled } = this
    ;[this.mark, this.time] = [w[9], w[10] / 100]
    ;[this.hp, this.later, this.felled] = [w[5], w[6], w[7]]
    this.over = ENDS[w[8]] ?? null
    this.foes = []
    for (let i = HEAD; i + EACH <= w.length; i += EACH) {
      const kind = FOE_KINDS[w[i + 1]]
      if (!kind) continue
      const [x, y, z] = [w[i + 2] / 100, w[i + 8] / 100, w[i + 3] / 100]
      const f: Foe = { id: w[i], kind, x, y, z, hp: w[i + 4], face: w[i + 5] / 100, at: [x, z], to: null, rise: w[i + 6] / 100, gnaw: w[i + 7], burn: 0 }
      this.foes.push(f)
      const was = old.find((o) => o.id === f.id)
      if (!was) this.news.push({ e: 'rise', x, y, z, kind })
      else if (f.hp < was.hp) this.news.push({ e: 'hurt', x, y, z, kind })
      else if (f.gnaw && !was.gnaw) this.news.push({ e: 'gnaw', x, y, z, kind })
    }
    // Who is no longer there was felled or has got to the fire: as many as were felled, those furthest from it first.
    const far = (o: Foe) => Math.hypot(o.x - this.fire[0], o.y, o.z - this.fire[2])
    old.filter((o) => !this.foes.some((f) => f.id === o.id)).sort((a, b) => far(b) - far(a)).slice(0, Math.max(0, this.felled - felled)).forEach((o) => this.news.push({ e: 'gone', x: o.x, y: o.y, z: o.z, kind: o.kind }))
    if (this.hp < hp) this.news.push({ e: 'bite', x: this.fire[0], y: 0, z: this.fire[2], kind: 'bun' })
    if (this.over && !over) this.news.push({ e: this.over })
    // Just come in: what has been is no news.
    if (first) this.news = []
  }

  /** Seconds from a spot to the fire, walls and all. */
  far(x: number, z: number) { return this.cost.get(keyOf([x, 0, z])) ?? Infinity }

  /** The way to the fire from everywhere, round the walls or through them, whichever is quicker. */
  private learn(world: World) {
    this.known = world
    const { ring, fire } = this
    const perBlock = WALK / ring
    this.cost = new Map([[keyOf(fire), 0]])
    const open: Cell[] = [fire]
    while (open.length) {
      let i = 0
      for (let k = 1; k < open.length; k++) if (this.cost.get(keyOf(open[k]))! < this.cost.get(keyOf(open[i]))!) i = k
      const [c] = open.splice(i, 1)
      const base = this.cost.get(keyOf(c))! + perBlock * FREE + chewOf(world.get(keyOf(c)))
      for (const [dx, dz] of nearby) {
        const o: Cell = [c[0] + dx, 0, c[2] + dz]
        if (Math.abs(o[0]) > ring || Math.abs(o[2]) > ring || (this.cost.get(keyOf(o)) ?? Infinity) <= base) continue
        if (!this.cost.has(keyOf(o))) open.push(o)
        this.cost.set(keyOf(o), base)
      }
    }
    this.tops = new Map()
    world.forEach((_, key) => {
      const [x, y, z] = cellOf(key)
      const spot = keyOf([x, 0, z])
      this.tops.set(spot, Math.max(this.tops.get(spot) ?? 0, y + 1))
    })
    this.gap = { x: fire[0], z: fire[2], chew: Infinity }
    // Right over the fire first: of equal ways the straight one.
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const [x, z] = [fire[0] + dx, fire[2] + dz]
      const top = this.tops.get(keyOf([x, 0, z])) ?? 0
      const chew = top > 0 ? chewOf(world.get(keyOf([x, top - 1, z]))) : 0
      if (chew < this.gap.chew) this.gap = { x, z, chew }
    }
    this.lamps = Array.from(world).flatMap(([key, t]) => (shines(t) ? [cellOf(key)] : [])).filter((c) => c[1] <= LAMP.high)
  }

  private rise(kind: FoeKind, out: WatchEvent[]) {
    const turn = this.night <= NIGHT.oneSide ? this.side + (this.rnd() - 0.5) * NIGHT.arc : this.rnd() * Math.PI * 2
    const { ring } = this
    // On the edge of a square, where there is no wall if possible.
    const spots: [number, number][] = [0, 0.2, -0.2, 0.4, -0.4].map((more) => {
      const [c, s] = [Math.cos(turn + more), Math.sin(turn + more)]
      const k = ring / Math.max(Math.abs(c), Math.abs(s))
      return [Math.round(c * k), Math.round(s * k)]
    })
    const at = spots.find(([x, z]) => !this.known?.has(keyOf([x, 0, z]))) ?? spots[0]
    const y = kind === 'doi' ? this.wing(at[0], at[1]) : 0
    this.foes.push({ id: ++this.nr, kind, x: at[0], y, z: at[1], hp: FOES[kind].hp + Math.floor((this.night - 1) / NIGHT.tougher), face: Math.atan2(-at[1], -at[0]), at, to: null, rise: NIGHT.rise, gnaw: 0, burn: LAMP.every })
    out.push({ e: 'rise', x: at[0], y, z: at[1], kind })
  }

  /** How high a bat is over a spot. */
  private wing(x: number, z: number) {
    const far = Math.hypot(x - this.gap.x, z - this.gap.z)
    return Math.max((this.tops.get(keyOf([Math.round(x), 0, Math.round(z)])) ?? 0) + WING.clear, Math.min(WING.top, WING.low + far * WING.slope))
  }

  /** Straight to the fire, whatever stands below; only a roof stops it. */
  private fly(f: Foe, dt: number, go: number, out: WatchEvent[]) {
    const { gap } = this
    const [dx, dz] = [gap.x - f.x, gap.z - f.z]
    const left = Math.hypot(dx, dz)
    const near = Math.min(1, dt * 6)
    // What stands a little further on counts already: it climbs before it gets there.
    const high = Math.max(...[0, 0.75, 1.5].map((more) => {
      const k = Math.min(more, left) / (left || 1)
      return this.wing(f.x + dx * k, f.z + dz * k)
    }))
    f.y += (high - f.y) * near
    if (left > go) {
      f.face = Math.atan2(dz, dx)
      f.x += (dx / left) * go
      f.z += (dz / left) * go
      return
    }
    ;[f.x, f.z] = [gap.x, gap.z]
    // `to` says that it has got through.
    if (gap.chew && !f.to) {
      f.to = [gap.x, gap.z]
      f.gnaw = gap.chew * WING.teeth
      out.push({ e: 'gnaw', x: f.x, y: f.y, z: f.z, kind: f.kind })
      return
    }
    this.bite(f, out)
  }

  private bite(f: Foe, out: WatchEvent[]) {
    this.foes = this.foes.filter((o) => o !== f)
    this.hp = Math.max(0, this.hp - FOES[f.kind].bite)
    out.push({ e: 'bite', x: f.x, y: 0, z: f.z, kind: f.kind })
  }

  private crawl(f: Foe, dt: number, out: WatchEvent[]) {
    if (f.rise > 0) { f.rise -= dt; return }
    const spec = FOES[f.kind]
    const light = this.lamps.some((c) => Math.hypot(c[0] - f.x, c[2] - f.z) < LAMP.reach)
    if (light && (f.burn -= dt) <= 0) {
      f.burn = LAMP.every
      this.hurt(f, out)
      if (f.hp <= 0) return
    }
    if (f.gnaw > 0) { f.gnaw -= dt * (light ? LAMP.slow : 1); return }
    const go = (this.ring / WALK) * spec.pace * (light ? LAMP.slow : 1) * dt
    if (f.kind === 'doi') return this.fly(f, dt, go, out)
    if (!f.to) {
      const ways = nearby.map(([dx, dz]): [number, number] => [f.at[0] + dx, f.at[1] + dz])
      const best = Math.min(...ways.map((w) => this.way(w)))
      const good = ways.filter((w) => this.way(w) <= best + 1e-6)
      f.to = good[Math.floor(this.rnd() * good.length)] ?? f.at
      const chew = chewOf(this.known?.get(keyOf([f.to[0], 0, f.to[1]])))
      if (chew) {
        f.gnaw = chew / spec.pace
        f.face = Math.atan2(f.to[1] - f.z, f.to[0] - f.x)
        out.push({ e: 'gnaw', x: f.x, y: 0, z: f.z, kind: f.kind })
        return
      }
    }
    const [dx, dz] = [f.to[0] - f.x, f.to[1] - f.z]
    const left = Math.hypot(dx, dz)
    const turn = Math.atan2(dz, dx) - f.face
    f.face += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8)
    if (left > go) {
      f.x += (dx / left) * go
      f.z += (dz / left) * go
      return
    }
    ;[f.x, f.z] = f.at = f.to
    f.to = null
    if (f.x !== this.fire[0] || f.z !== this.fire[2]) return
    this.bite(f, out)
  }

  /** Getting into a wall counts as well. */
  private way([x, z]: [number, number]) { return this.far(x, z) + chewOf(this.known?.get(keyOf([x, 0, z]))) }

  private hurt(f: Foe, out: WatchEvent[]) {
    f.hp--
    out.push({ e: f.hp > 0 ? 'hurt' : 'gone', x: f.x, y: f.y, z: f.z, kind: f.kind })
    if (f.hp > 0) return
    this.felled++
    this.foes = this.foes.filter((o) => o !== f)
  }
}

/** A friend's picture as it arrived: the night it shows, or null for anything else. `mine`: the one on show here. */
export function pictured(raw: unknown, mine: Watch | null): Watch | null {
  if (!Array.isArray(raw) || raw.length < HEAD || raw.length > HEAD + EACH * 200 || !raw.every((v) => typeof v === 'number' && Number.isFinite(v))) return null
  const w = raw as number[]
  const is = mine?.shows(w)
  if (is === 'older') return mine
  const watch = mine && is === 'newer' ? mine : new Watch(w[0], [w[1], w[2], w[3]], w[4])
  watch.follow(w)
  return watch
}

/** Blocks that only come with a night held. They shine like a lamp and do no more than one: nicer, not better. */
const GIFTS: Partial<Record<BlockId, number>> = { lantern: 3, crystal: 6, star: 10 }
/** The night that opens a block; 0: always there. */
export const opensAt = (type: number) => GIFTS[BLOCKS[type]?.id] ?? 0
/** What holding this night opens for who had held `before` until now. */
export const giftOf = (night: number, before: number) => BLOCKS.find((_, type) => opensAt(type) > before && opensAt(type) <= night)?.name ?? null

const KEY = 'wv-ar-xay-nha-dem'
/** The last night held; 0 for none. */
export function loadNights(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isInteger(n) && n > 0 ? n : 0
  } catch { return 0 }
}
export function saveNight(n: number) {
  if (n <= loadNights()) return
  try { localStorage.setItem(KEY, String(n)) } catch { /* private mode */ }
}
