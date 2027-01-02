// Real Action — everything the TV plays, made on the spot. `follow` watches the show and plays what belongs to it.
import { orderAt, readOrder, SPOKEN, type Move } from './orders'
import { shownAt } from './dance'
import { aloud, hush, say } from './voice'
import { readWalk } from './balance'
import { strain } from './pump'
import { readTray } from './tray'
import { notesAt, shakes, tuneOf, type Tune } from './music'
import { DRUM_LEAD_MS, DRUM_STEP, isLoaf, readBlow, songEnd } from './drum'
import { LINES } from './fishing'
import { beatAt } from './rope'
import { DROP_MS } from './tower'
import { POUR_FROM } from './tea'
import type { Show } from './show'

/** Seconds after the whistle at which the thickness runs up, and is known (see WHISTLE in look.ts). */
interface Moments { number: number; known: number; result: number }
/** Nhớ Điệu: a note for every move. */
const NOTE: Record<Move, number> = { phang: 330, trai: 392, phai: 494, dap: 659 }

export class Sound {
  on = true
  /** The tune underneath; the rest stays when it is off. */
  music = true
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private hiss: AudioBuffer | null = null
  private seen = ''
  private beat = 0
  private birds = 0
  private turned = new Map<string, number>()
  private done = new Set<string>()
  private marks = 0
  /** Chuyền Bom: when it ticks next. */
  private nextTick = 0
  private lamp = ''
  private falls = new Map<string, number>()
  private lines = new Map<string, string>()
  private hopped = new Map<string, number>()

  constructor(private when: Moments) {}

  /** Browsers stay silent until somebody presses a key: call this in that very press. */
  unlock() {
    try {
      const Maker = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!this.ctx && Maker) {
        this.ctx = new Maker()
        this.out = this.ctx.createGain()
        this.out.gain.value = 0.5
        this.out.connect(this.ctx.destination)
        const n = this.ctx.sampleRate * 0.5
        this.hiss = this.ctx.createBuffer(1, n, this.ctx.sampleRate)
        const d = this.hiss.getChannelData(0)
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
      }
      void this.ctx?.resume()
    } catch { /* a TV without sound still plays */ }
  }
  get ready() { return this.ctx?.state === 'running' }
  close() { hush(); void this.ctx?.close().catch(() => undefined) }

  private tone(freq: number, length: number, o: { at?: number; to?: number; type?: OscillatorType; loud?: number } = {}) {
    const { ctx, out } = this
    if (!ctx || !out || !this.on || ctx.state !== 'running') return
    const t = ctx.currentTime + (o.at ?? 0)
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = o.type ?? 'triangle'
    osc.frequency.setValueAtTime(freq, t)
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + length)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(o.loud ?? 0.5, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(gain)
    gain.connect(out)
    osc.start(t)
    osc.stop(t + length + 0.02)
  }

  private rustle(length: number, pitch: number, loud: number, at = 0) {
    const { ctx, out, hiss } = this
    if (!ctx || !out || !hiss || !this.on || ctx.state !== 'running') return
    const t = ctx.currentTime + at
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain()
    src.buffer = hiss
    band.type = 'bandpass'
    band.frequency.value = pitch
    gain.gain.setValueAtTime(loud, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(band)
    band.connect(gain)
    gain.connect(out)
    src.start(t, Math.random() * 0.2, length)
  }

  private fanfare() {
    ;[523, 659, 784, 1047].forEach((f, i) => this.tone(f, i === 3 ? 0.7 : 0.16, { at: i * 0.13, type: 'square', loud: 0.22 }))
    ;[523, 659, 784].forEach((f) => this.tone(f, 0.8, { at: 0.4, loud: 0.22 }))
  }
  private tune: Tune | null = null
  private bar = 0
  private due = 0
  /** Books the notes of the next moment; more would still be heard after the light has turned red. */
  private play(show: Show, now: number) {
    const { ctx } = this
    if (!ctx || ctx.state !== 'running') return
    const tune = this.music ? tuneOf(show, now) : null
    // A new tune begins at its beginning; after a red light it goes on where it stopped.
    if (tune && tune !== this.tune && this.tune) this.bar = 0
    if (tune) this.tune = tune
    if (!tune || this.due < ctx.currentTime) this.due = ctx.currentTime + 0.03
    if (!tune) return
    for (; this.due < ctx.currentTime + 0.13; this.due += tune.step / 1000) {
      const at = this.due - ctx.currentTime
      for (const { freq, length, loud, type } of notesAt(this.bar, tune.full)) this.tone(freq, length, { at, type, loud })
      if (shakes(this.bar, tune.full)) this.rustle(0.05, 5200, 0.1, at)
      this.bar++
    }
  }

  private whistle() { this.tone(2100, 0.55, { to: 1900, type: 'square', loud: 0.14 }); this.tone(2160, 0.55, { type: 'square', loud: 0.1 }) }

  /** Every frame. */
  follow(show: Show, now: number) {
    this.play(show, now)
    const key = `${show.run}:${show.round}:${show.phase}${show.cup?.final ? 'cup' : ''}`
    const fresh = key !== this.seen
    if (fresh) {
      this.seen = key
      this.beat = this.birds = this.marks = this.nextTick = 0
      this.turned.clear()
      this.falls.clear()
      this.lines.clear()
      this.lamp = ''
      this.done.clear()
      if (show.phase === 'play') this.tone(880, 0.5, { to: 1180, type: 'square', loud: 0.25 })
      if (show.phase === 'reveal' && show.game === 'quan-giay') this.whistle()
      if (show.phase === 'try') this.tone(440, 0.25, { to: 660 })
      if ((show.phase === 'board' && (show.game === 'dem-chim' || show.game === 'dap-nieu' || show.game === 'rot-tra' || show.game === 'bom-bong' || show.game === 'nho-dieu')) || (show.phase === 'reveal' && (show.game === 'den-do' || show.game === 'huc-vang' || show.together || show.game === 'thuyen-rong' || show.game === 'bong-chuyen' || show.game === 'da-bong' || show.game === 'ru-ngu' || show.game === 'nem-vong' || show.game === 'bung-pho' || show.game === 'di-day' || show.game === 'chuyen-bom' || show.game === 'go-trong' || show.game === 'mochi-bao' || show.game === 'nhay-day' || show.game === 'cau-ca' || show.game === 'keo-co' || show.game === 'hung-qua')) || (show.phase === 'board' && show.cup?.final)) this.fanfare()
    }
    for (const p of show.players) {
      if (p.hopAt > (this.hopped.get(p.id) ?? 0)) { this.hopped.set(p.id, p.hopAt); this.tone(280 + p.face * 36, 0.24, { to: 640 + p.face * 50, type: 'sine', loud: 0.4 }) }
      const finished = show.phase === 'try' ? p.ready : show.phase === 'play' && p.ms !== null
      if (finished && !this.done.has(p.id)) {
        this.done.add(p.id)
        if (show.phase === 'play' && show.game === 'dap-nieu') {
          if (p.blow === 'hit') { this.rustle(0.3, 2600, 1); this.tone(300, 0.12, { to: 120, type: 'square', loud: 0.25 }) }
          else this.tone(240, 0.5, { to: 110, type: 'sawtooth', loud: 0.2 })
          continue
        }
        this.tone(660 + p.face * 90, 0.12)
        this.tone(990 + p.face * 90, 0.22, { at: 0.09 })
      }
    }
    if (show.phase === 'count') {
      const left = Math.ceil((show.startAt - now) / 1000)
      if (left <= 3 && left >= 1 && left !== this.beat && (show.round === 0 || fresh)) {
        this.beat = left
        this.tone(440, 0.2, { type: 'square', loud: 0.2 })
      }
    } else if (show.phase === 'play' && show.game === 'quan-giay') {
      // One rustle per turn of each arm.
      for (const p of show.racers) {
        const n = Math.floor(p.shown)
        if (n > (this.turned.get(p.id) ?? 0)) { this.turned.set(p.id, n); this.rustle(0.14, 1500 + p.face * 500 + n * 12, 0.5) }
      }
    } else if (show.phase === 'play' && show.game === 'nhay-day') {
      // The rope slaps the floor.
      const n = show.turning.filter((at) => at <= now - show.startAt).length
      if (n > this.marks) { this.marks = n; this.tone(210, 0.09, { to: 90, type: 'triangle', loud: 0.5 }); this.tone(1500, 0.03, { type: 'square', loud: 0.08 }) }
      for (const p of show.racers) {
        if (p.turns <= (this.turned.get(p.id) ?? 0)) continue
        this.turned.set(p.id, p.turns)
        this.tone(260, 0.35, { to: 120, type: 'sawtooth', loud: 0.16 })
      }
    } else if (show.phase === 'play' && show.game === 'di-day') {
      for (const p of show.racers) {
        // The wire creaks under each step; a cry, and a twang, when somebody slips.
        const n = Math.floor(p.shown * 1.6), { falls } = readWalk(p.count)
        if (n > (this.turned.get(p.id) ?? 0)) { this.turned.set(p.id, n); this.tone(300 + p.face * 24 + (n % 2) * 60, 0.05, { type: 'triangle', loud: 0.12 }) }
        if (falls > (this.falls.get(p.id) ?? 0)) { this.falls.set(p.id, falls); this.tone(700 + p.face * 40, 0.4, { to: 220, type: 'sine', loud: 0.3 }); this.tone(130, 0.5, { at: 0.16, to: 190, type: 'triangle', loud: 0.3 }) }
      }
    } else if (show.phase === 'play' && show.game === 'nho-dieu') {
      // Every move has its note, so that one may also remember the tune.
      const i = shownAt(show.dance, now - show.startAt), { moves, from } = show.dance
      if (i >= 0 && i >= this.marks) { this.marks = i + 1; this.tone(NOTE[moves[i]], 0.42, { loud: 0.5 }); if (this.on && this.ready) say(SPOKEN[moves[i]]) }
      if (!this.beat && now - show.startAt >= from) { this.beat = 1; this.tone(880, 0.3, { to: 1180, type: 'square', loud: 0.22 }) }
      for (const p of show.racers) {
        if (p.caughtAt <= (this.turned.get(p.id) ?? 0)) continue
        this.turned.set(p.id, p.caughtAt)
        if (p.right) this.tone(NOTE[moves[Math.max(0, Math.floor(p.turns) - 1)]], 0.2, { type: 'sine', loud: 0.3 })
        else this.tone(190, 0.35, { to: 110, type: 'sawtooth', loud: 0.16 })
      }
    } else if (show.phase === 'play' && show.game === 'go-trong') {
      // The tune belongs to the game, so it is there even when the music is off; each note is booked a moment ahead.
      const ms = now - show.startAt, step = DRUM_STEP[show.size], first = DRUM_LEAD_MS - 8 * step, end = songEnd(show.song)
      for (let at = first + this.marks * step; at < ms + 140 && at < end; at = first + ++this.marks * step) {
        // Far behind, after a pause: leave out what is over.
        if (at < ms - 60) continue
        const wait = Math.max(0, (at - ms) / 1000)
        if (this.marks < 8) { if (this.marks % 2 === 0) this.tone(this.marks === 6 ? 1320 : 990, 0.07, { at: wait, type: 'square', loud: 0.2 }); continue }
        for (const { freq, length, loud, type } of notesAt(this.marks - 8, 3)) this.tone(freq, length, { at: wait, type, loud: loud * 2 })
        if (show.song.some((b) => !isLoaf(b) && Math.abs(b.at - at) < 5)) { this.tone(140, 0.2, { at: wait, to: 66, type: 'sine', loud: 0.5 }) }
      }
      for (const p of show.racers) {
        const { last } = readBlow(p.count), heard = this.turned.get(p.id) ?? 0
        if (p.caughtAt <= heard) continue
        this.turned.set(p.id, p.caughtAt)
        if (last !== 'miss') { this.rustle(0.05, 1500 + p.face * 90, last === 'great' ? 0.5 : 0.25); if (last === 'great') this.tone(520 + p.face * 40, 0.06, { type: 'square', loud: 0.08 }) }
      }
    } else if (show.phase === 'play' && show.bomb) {
      const { bomb } = show, ms = now - show.startAt
      if (bomb.booms > this.beat) { this.beat = bomb.booms; this.rustle(0.6, 500, 1.6); this.tone(150, 0.7, { to: 38, type: 'square', loud: 0.5 }) }
      if (bomb.n > this.marks) { this.marks = bomb.n; if (bomb.from) this.tone(420, 0.3, { to: 880, type: 'sine', loud: 0.3 }); else this.tone(1200, 0.7, { to: 320, type: 'sine', loud: 0.2 }) }
      // Ticks, faster and faster: one hears that it is time, not when.
      if (bomb.who && ms > this.nextTick) { const heat = bomb.heat(ms); this.nextTick = ms + 520 - heat * 380; this.tone(1500 + heat * 500, 0.03, { type: 'square', loud: 0.12 }) }
    } else if (show.phase === 'play' && show.game === 'bom-bong') {
      for (const p of show.racers) {
        const n = Math.round(p.turns), last = this.turned.get(p.id) ?? 0
        if (n > last) { this.turned.set(p.id, n); this.rustle(0.1, 500 + n * 22, 0.4); if (strain(p.turns, show.rubber)) this.tone(900 + n * 9, 0.07, { to: 1100 + n * 9, type: 'sawtooth', loud: 0.07 }) }
        if (p.caughtAt && !this.falls.has(p.id)) { this.falls.set(p.id, 1); this.rustle(0.22, 1400, 1.4); this.tone(180, 0.18, { to: 60, type: 'square', loud: 0.4 }) }
      }
    } else if (show.phase === 'play' && show.game === 'mochi-bao') {
      // Two notes for every order, trap or not: one has to read.
      const n = orderAt(show.orders, now - show.startAt) + 1
      if (n > this.marks) { this.marks = n; this.tone(520, 0.1, { type: 'square', loud: 0.14 }); this.tone(780, 0.16, { at: 0.09, type: 'square', loud: 0.14 }); if (this.on && this.ready) say(aloud(show.orders[n - 1])) }
      for (const p of show.racers) {
        const { n: said, last } = readOrder(p.count)
        if (said <= (this.turned.get(p.id) ?? 0)) continue
        this.turned.set(p.id, said)
        if (last === 'done') this.tone(880 + p.face * 60, 0.12, { to: 1320 + p.face * 60, loud: 0.25 })
        else if (last !== 'held') this.tone(230, 0.4, { to: 120, type: 'sawtooth', loud: 0.16 })
      }
    } else if (show.phase === 'play' && show.game === 'bung-pho') {
      for (const p of show.racers) {
        const n = Math.floor(p.shown), { spills } = readTray(p.count)
        if (n > (this.turned.get(p.id) ?? 0)) { this.turned.set(p.id, n); this.rustle(0.06, 600 + p.face * 90, 0.35) }
        // China on the floor, and the soup after it.
        if (spills > (this.falls.get(p.id) ?? 0)) { this.falls.set(p.id, spills); this.rustle(0.35, 2400, 0.9); [1900, 1500, 2200].forEach((f, i) => this.tone(f, 0.12, { at: i * 0.05, loud: 0.14 })); this.tone(420, 0.4, { at: 0.1, to: 130, loud: 0.2 }) }
      }
    } else if (show.phase === 'play' && show.game === 'den-do') {
      const { light, at } = show.light
      if (this.lamp !== `${at}`) {
        this.lamp = `${at}`
        if (light === 'xanh') { this.tone(660, 0.1, { type: 'square', loud: 0.2 }); this.tone(990, 0.25, { at: 0.09, type: 'square', loud: 0.2 }) }
        else if (light === 'vang') [0, 0.2, 0.4].forEach((d) => this.tone(740, 0.09, { at: d, type: 'square', loud: 0.16 }))
        else this.tone(190, 0.5, { to: 150, type: 'sawtooth', loud: 0.3 })
      }
      for (const p of show.racers) {
        const n = Math.floor(p.shown), last = this.turned.get(p.id) ?? 0
        if (n > last) this.rustle(0.07, 500 + p.face * 90, 0.45)
        if (n !== last) this.turned.set(p.id, n)
        if (p.count > (this.falls.get(p.id) ?? 0)) { this.falls.set(p.id, p.count); this.tone(520, 0.45, { to: 140, type: 'square', loud: 0.2 }) }
      }
    } else if (show.phase === 'play' && show.game === 'ru-ngu') {
      // Cries about once a second, as long as it is rocked too hard.
      for (const p of show.racers) {
        if (!p.caughtAt || now - p.caughtAt > 250 || now - (this.turned.get(p.id) ?? 0) < 1000) continue
        this.turned.set(p.id, now)
        for (const at of [0, 0.3]) this.tone(560 + p.face * 24, 0.26, { at, to: 400, type: 'sawtooth', loud: 0.1 })
      }
    } else if (show.phase === 'play' && show.raft) {
      const { got, lost, bumps } = show.raft, said = (k: string) => this.falls.get(k) ?? 0
      if (got > said('got')) { this.falls.set('got', got); const up = 1 + (got % 5) * 0.12; this.tone(620 * up, 0.1, { to: 930 * up, loud: 0.24 }) }
      if (lost > said('lost')) { this.falls.set('lost', lost); this.tone(220, 0.14, { to: 130, loud: 0.2 }) }
      if (bumps > said('bumps')) { this.falls.set('bumps', bumps); this.tone(170, 0.3, { to: 70, type: 'square', loud: 0.3 }); this.rustle(0.3, 900, 0.7) }
    } else if (show.phase === 'play' && show.keep) {
      const { hits, drops, row, last } = show.keep, said = (k: string) => this.falls.get(k) ?? 0
      // Higher with every blow in a row.
      if (hits > said('hits')) { this.falls.set('hits', hits); const up = 2 ** (Math.min(row, 16) / 12); this.tone(330 * up, 0.14, { to: 560 * up, loud: 0.34 }); if (last?.fine) this.tone(990 * up, 0.12, { at: 0.07, type: 'sine', loud: 0.16 }) }
      if (drops > said('drops')) { this.falls.set('drops', drops); this.rustle(0.16, 1500, 1); this.tone(300, 0.4, { at: 0.05, to: 90, type: 'square', loud: 0.22 }) }
    } else if (show.phase === 'play' && show.beast) {
      // Three, two, one, now: booked in one go, so that everybody hears it at the right moment.
      const { beast } = show, ms = now - show.startAt, turn = beast.turn(ms), said = (k: string) => this.falls.get(k) ?? 0
      if (turn && turn.at > said('turn')) {
        this.falls.set('turn', turn.at)
        const left = Math.max(0, turn.at - ms) / 1000
        if (turn.act === 'dap') { for (const k of [1, 2 / 3, 1 / 3]) this.tone(440, 0.1, { at: left * (1 - k), type: 'square', loud: 0.2 }); this.tone(880, 0.3, { at: left, type: 'square', loud: 0.3 }) }
        else { this.tone(700, 0.5, { to: 230, type: 'sawtooth', loud: 0.18 }); this.rustle(0.3, 800, 0.4, Math.max(0, left - 0.25)) }
      }
      const { last } = beast
      if (last && last.at > said('done')) {
        this.falls.set('done', last.at)
        if (last.harm > 0) { this.tone(170, 0.3, { to: 60, type: 'sine', loud: 0.8 }); this.rustle(0.14, 700, 0.9); if (last.united) [660, 880, 1320].forEach((f, i) => this.tone(f, 0.14, { at: i * 0.06, loud: 0.24 })) }
        else if (last.turn.act !== 'dap' && last.bad.length) this.tone(240, 0.3, { to: 110, type: 'square', loud: 0.22 })
      }
    } else if (show.phase === 'play' && show.tower) {
      const { last, row } = show.tower
      if (last && last.at > (this.falls.get('drop') ?? 0)) {
        this.falls.set('drop', last.at)
        const at = DROP_MS / 1000, up = 2 ** (Math.min(row, 12) / 12)
        this.tone(720, at, { to: 320, type: 'sine', loud: 0.14 })
        if (last.w <= 0) this.tone(330, 0.5, { at, to: 80, type: 'sawtooth', loud: 0.18 })
        else { this.tone(170, 0.14, { at, to: 90, loud: 0.5 }); if (last.perfect) [660, 990].forEach((f, i) => this.tone(f * up, 0.16, { at: at + i * 0.07, loud: 0.24 })) }
      }
    } else if (show.phase === 'play' && show.saw) {
      const { now: pull, last } = show.saw, said = (k: string) => this.falls.get(k) ?? 0
      // The beat, a moment ahead; the two sides have a note each.
      if (pull.at > said('pull') && pull.at - (now - show.startAt) < pull.gap * 0.6) {
        this.falls.set('pull', pull.at)
        const at = Math.max(0, pull.at - (now - show.startAt)) / 1000
        this.tone(pull.side ? 392 : 523, 0.2, { at, loud: 0.34 }); this.tone(pull.side ? 98 : 131, 0.2, { at, to: 70, type: 'sine', loud: 0.6 })
      }
      if (last && last.seen > said('saw')) {
        this.falls.set('saw', last.seen)
        if (last.share > 0) this.rustle(0.3, last.side ? 1700 : 2300, last.tight ? 0.8 : 0.5); else this.tone(190, 0.3, { to: 120, type: 'sawtooth', loud: 0.24 })
      }
      if (show.saw.fell > said('fell')) { this.falls.set('fell', show.saw.fell); this.tone(150, 0.25, { to: 60, loud: 0.6 }); [660, 880].forEach((f, i) => this.tone(f, 0.14, { at: 0.08 + i * 0.07, loud: 0.24 })) }
    } else if (show.phase === 'play' && show.mime) {
      const { now: riddle, shown, taken } = show.mime, said = (k: string) => this.falls.get(k) ?? 0
      if (riddle && riddle.at > said('word')) { this.falls.set('word', riddle.at); this.falls.set('taken', 0); [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, { at: i * 0.08, loud: 0.22 })) }
      if (taken.size > said('taken')) { this.falls.set('taken', taken.size); this.tone(740, 0.08, { loud: 0.2 }) }
      if (shown && shown.at > said('shown')) { this.falls.set('shown', shown.at); if (shown.share > 0) [659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, { at: i * 0.09, loud: 0.28 })); else this.tone(300, 0.4, { to: 150, type: 'triangle', loud: 0.28 }) }
    } else if (show.phase === 'play' && show.ship) {
      const { news, orders } = show.ship, said = (k: string) => this.falls.get(k) ?? 0, last = news[news.length - 1], fresh = orders[orders.length - 1]
      if (fresh && fresh.at > said('order')) { this.falls.set('order', fresh.at); this.tone(880, 0.07, { loud: 0.16 }); this.tone(1175, 0.09, { at: 0.08, loud: 0.16 }) }
      if (last && last.at > said('news')) {
        this.falls.set('news', last.at)
        if (last.what === 'done') { this.tone(523, 0.1, { to: 1047, loud: 0.28 }); this.rustle(0.25, 900, 0.3) } else this.tone(200, 0.35, { to: 90, type: 'sawtooth', loud: 0.26 })
      }
    } else if (show.phase === 'play' && show.mind) {
      const { now: ask, shown } = show.mind, said = (k: string) => this.falls.get(k) ?? 0, round = ask ? ask.n * 2 + (ask.again ? 2 : 1) : 0
      if (round > said('round')) { this.falls.set('round', round); this.falls.set('left', 0); this.tone(587, 0.1, { loud: 0.2 }); this.tone(784, 0.14, { at: 0.1, loud: 0.2 }) }
      if (shown && round > said('shown')) {
        this.falls.set('shown', round)
        if (shown.won) [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.2, { at: 0.25 + i * 0.1, loud: 0.28 }))
        else { this.tone(330, 0.16, { at: 0.25, loud: 0.2 }); this.tone(262, 0.26, { at: 0.43, loud: 0.2 }) }
      }
      // The last three seconds are counted.
      const left = ask && !shown ? Math.ceil((ask.ends - (now - show.startAt)) / 1000) : 0
      if (left > 0 && left <= 3 && left !== said('left')) { this.falls.set('left', left); this.tone(880, 0.05, { loud: 0.12 }) }
    } else if (show.phase === 'play' && show.sketch) {
      const { dots, done, line } = show.sketch, said = (k: string) => this.falls.get(k) ?? 0
      if (done.length > said('done')) { this.falls.set('done', done.length); this.falls.set('dots', 0); this.falls.set('line', 0); [523, 659, 784, 1047].slice(0, done[done.length - 1].hearts + 1).forEach((f, i) => this.tone(f, 0.18, { at: i * 0.11, loud: 0.26 })) }
      else if (!show.sketch.resting) {
        const hit = dots.filter((d) => d.hit).length
        if (hit < said('dots')) this.falls.set('dots', hit)
        if (hit > said('dots')) { this.falls.set('dots', hit); this.tone(520 + (hit / dots.length) * 520, 0.06, { loud: 0.14 }) }
        // The crayon on the paper.
        const far = Math.floor(line.length / 4)
        if (far < said('line')) this.falls.set('line', far)
        if (far > said('line')) { this.falls.set('line', far); this.rustle(0.08, 2600, 0.07) }
      }
    } else if (show.phase === 'play' && show.band) {
      const { heard, missed, beat } = show.band, said = (k: string) => this.falls.get(k) ?? 0, ms = now - show.startAt
      const VOICES: OscillatorType[] = ['square', 'triangle', 'sawtooth', 'sine'], LOUD = [0.1, 0.3, 0.09, 0.3]
      for (const q of heard) if (q.n > said('heard')) {
        this.falls.set('heard', q.n)
        const i = q.id === null ? -1 : show.racers.findIndex((p) => p.id === q.id), f = 261.63 * 2 ** (q.pitch / 12) * (i === 0 || i === 3 ? 2 : 1), long = Math.min(1.4, (q.beats * beat * 0.95) / 1000)
        this.tone(f, long, { type: i < 0 ? 'sine' : VOICES[i % 4], loud: i < 0 ? 0.16 : LOUD[i % 4] })
        if (q.fine) this.tone(f * 2, long * 0.5, { type: 'sine', loud: 0.1 })
      }
      const miss = missed[missed.length - 1]
      if (miss && miss.at > said('missed')) { this.falls.set('missed', miss.at); this.tone(92, 0.12, { to: 60, loud: 0.3 }) }
      // A bass and a brush keep the beat.
      const b = Math.floor((ms - 3000) / beat)
      if (b >= -3 && b > said('beat') - 10 && ms < show.band.end - 900) { this.falls.set('beat', b + 10); if (b % 2 === 0) this.tone(b % 4 ? 98 : 65.4, 0.22, { loud: 0.3 }); else this.rustle(0.06, 5200, 0.12) }
    } else if (show.phase === 'play' && show.ghosts) {
      const { caught, frights, ghosts } = show.ghosts, said = (k: string) => this.falls.get(k) ?? 0
      if (caught && caught.at > said('got')) { this.falls.set('got', caught.at); const low = caught.kind === 'to' ? 0.6 : 1; this.tone(1100 * low, 0.28, { to: 300 * low, type: 'sine', loud: 0.3 }); this.tone(1319, 0.1, { at: 0.26, loud: 0.24 }) }
      if (frights > said('falls')) { this.falls.set('falls', frights); this.rustle(0.5, 2400, 0.4); this.tone(1800, 0.3, { to: 700, type: 'sawtooth', loud: 0.12 }) }
      // The torches hum while there is a ghost in them.
      const now_ = Math.floor((now - show.startAt) / 220)
      if (ghosts.some((g) => g.lit) && now_ > said('hum')) { this.falls.set('hum', now_); const most = Math.max(...ghosts.map((g) => (g.lit ? g.hold : 0))); this.tone(220 + most * 420, 0.14, { type: 'triangle', loud: 0.12 }) }
    } else if (show.phase === 'play' && show.maze) {
      const { found, falls, walked } = show.maze, said = (k: string) => this.falls.get(k) ?? 0
      const step = Math.floor(walked / 0.45)
      if (step > said('step')) { this.falls.set('step', step); this.rustle(0.05, step % 2 ? 900 : 700, 0.16) }
      if (found > said('got')) { this.falls.set('got', found); [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.16, { at: i * 0.1, loud: 0.26 })) }
      if (falls > said('falls')) { this.falls.set('falls', falls); this.tone(700, 0.5, { to: 130, type: 'sine', loud: 0.34 }) }
    } else if (show.phase === 'play' && show.platter) {
      const { got, falls } = show.platter, said = (k: string) => this.falls.get(k) ?? 0
      if (got > said('got')) { this.falls.set('got', got); const up = 1 + (got % 5) * 0.12; this.tone(660 * up, 0.1, { to: 990 * up, loud: 0.26 }) }
      if (falls > said('falls')) { this.falls.set('falls', falls); this.tone(700, 0.5, { to: 130, type: 'sine', loud: 0.34 }) }
    } else if (show.phase === 'play' && show.soccer) {
      const { kicks, bounces, hard, goal } = show.soccer, said = (k: string) => this.falls.get(k) ?? 0
      if (kicks > said('kicks')) { this.falls.set('kicks', kicks); const loud = Math.min(1, hard / 2.2); this.tone(190 + loud * 90, 0.09 + loud * 0.05, { to: 80, loud: 0.3 + loud * 0.3 }) }
      if (bounces > said('bounces')) { this.falls.set('bounces', bounces); this.tone(300, 0.05, { to: 200, loud: 0.16 }) }
      if (goal && goal.at > said('goal')) { this.falls.set('goal', goal.at); this.whistle(); this.rustle(1.2, 900, 0.5, 0.1); [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, { at: 0.3 + i * 0.12, loud: 0.28 })) }
    } else if (show.phase === 'play' && show.volley) {
      const { last, point } = show.volley, said = (k: string) => this.falls.get(k) ?? 0
      if (last && last.at > said('touch')) { this.falls.set('touch', last.at); const hard = last.power === 'smash'; this.tone(hard ? 300 : 240, hard ? 0.16 : 0.1, { to: hard ? 90 : 170, loud: hard ? 0.6 : 0.4 }); if (last.fine) this.tone(988, 0.08, { at: 0.03, loud: 0.18 }) }
      if (point && point.at > said('point')) { this.falls.set('point', point.at); this.rustle(0.3, 700, 0.5); [1568, 1568].forEach((f, i) => this.tone(f, 0.12, { at: 0.15 + i * 0.16, type: 'square', loud: 0.1 })) }
    } else if (show.phase === 'play' && show.dragon) {
      show.dragon.boats.forEach((b, i) => {
        if (b.goodAt > (this.falls.get(`good${i}`) ?? 0)) { this.falls.set(`good${i}`, b.goodAt); this.tone(i ? 150 : 185, 0.24, { to: i ? 62 : 78, type: 'sine', loud: 0.8 }); this.rustle(0.14, i ? 1100 : 1500, 0.4) }
        if (b.poorAt > (this.falls.get(`poor${i}`) ?? 0)) { this.falls.set(`poor${i}`, b.poorAt); this.rustle(0.2, 2400, 0.5) }
      })
    } else if (show.phase === 'play' && show.arena) {
      let hits = 0
      for (const b of show.arena.balls) {
        if (b.falls > (this.falls.get(b.id) ?? 0)) { this.falls.set(b.id, b.falls); this.tone(880, 0.6, { to: 160, type: 'sine', loud: 0.34 }) }
        hits += b.bumps
      }
      // One sound for the two who met.
      if (hits > this.marks) { this.marks = hits; this.tone(210, 0.13, { to: 120, loud: 0.5 }); this.tone(520, 0.09, { to: 760, type: 'sine', loud: 0.2 }) }
    } else if (show.phase === 'play' && show.game === 'nem-vong') {
      for (const p of show.racers) {
        const high = 1 + p.face * 0.05
        if (p.thrownAt > (this.turned.get(p.id) ?? 0)) { this.turned.set(p.id, p.thrownAt); this.rustle(0.16, 900 * high, 0.35) }
        if (p.ringed.length > (this.falls.get(p.id) ?? 0)) { this.falls.set(p.id, p.ringed.length); this.tone(620 * high, 0.1, { to: 940 * high, loud: 0.24 }); this.tone(930 * high, 0.18, { at: 0.09, loud: 0.2 }) }
      }
    } else if (show.phase === 'play' && show.game === 'hung-qua') {
      // When the phone has said what became of it.
      for (const p of show.racers) {
        const n = p.down - 1, high = 1 + p.face * 0.05
        if (p.down <= (this.turned.get(p.id) ?? 0)) continue
        this.turned.set(p.id, p.down)
        const { worm } = show.fruit[n]
        if (p.missed.includes(n)) worm ? this.tone(260, 0.4, { to: 120, type: 'sawtooth', loud: 0.16 }) : this.tone(200 * high, 0.14, { to: 110, loud: 0.3 })
        else if (!worm) this.tone(700 * high, 0.1, { to: 1050 * high, loud: 0.2 })
      }
    } else if (show.phase === 'play' && show.game === 'keo-co') {
      // Booked a moment ahead, so that the drum is on the beat and not on the frame after it.
      const { n, left, gap } = beatAt(show.size, now - show.startAt)
      if (n + 1 > this.marks && left < gap * 0.62) {
        this.marks = n + 1
        const at = left / 1000, ho = Math.max(0, at - (gap / 1000) * 0.5)
        this.tone(330, 0.2, { at: ho, to: 300, loud: 0.3 })
        this.tone(150, 0.26, { at, to: 62, type: 'sine', loud: 0.9 })
        this.tone(440, 0.2, { at, to: 400, type: 'square', loud: 0.14 })
        this.rustle(0.09, 1800, 0.6, at)
      }
    } else if (show.phase === 'play' && show.game === 'rot-tra') {
      // It gurgles, higher and higher as the glass fills.
      for (const p of show.racers) {
        const n = Math.floor(p.shown / 2.2)
        if (n > (this.turned.get(p.id) ?? 0)) { this.turned.set(p.id, n); if (p.count > POUR_FROM || p.bot) { this.rustle(0.12, 700 + p.shown * 22, 0.3); this.tone(240 + p.shown * 7 + (n % 3) * 30, 0.07, { loud: 0.1 }) } }
        if (p.turns > 100 && !this.falls.has(p.id)) { this.falls.set(p.id, 1); this.tone(420, 0.5, { to: 130, type: 'sawtooth', loud: 0.18 }) }
      }
    } else if (show.phase === 'reveal' && show.game === 'rot-tra') {
      if (!this.marks && now - show.since > 500) { this.marks = 1; this.tone(784, 0.14); this.tone(1175, 0.35, { at: 0.12 }) }
    } else if (show.phase === 'play' && show.game === 'cau-ca') {
      for (const p of show.racers) {
        const line = LINES[p.count] ?? 'wait', high = 1 + p.face * 0.06
        if (line !== (this.lines.get(p.id) ?? 'wait')) {
          this.lines.set(p.id, line)
          if (line === 'nibble') this.tone(420 * high, 0.07, { loud: 0.16 })
          if (line === 'bite') { this.rustle(0.35, 900, 0.9); [0, 0.13, 0.26].forEach((at) => this.tone(880 * high, 0.1, { at, type: 'square', loud: 0.22 })) }
          if (line === 'land') { this.rustle(0.4, 1400, 0.8); [659, 880, 1175].forEach((f, i) => this.tone(f * high, 0.16, { at: i * 0.08, loud: 0.35 })) }
          if (line === 'early' || line === 'gone') this.tone(300 * high, 0.4, { to: 150, type: 'sawtooth', loud: 0.14 })
        }
        // The reel clicks.
        const n = Math.floor(p.shown * 24)
        if (n > (this.turned.get(p.id) ?? 0)) { this.turned.set(p.id, n); if (line === 'reel') this.rustle(0.05, 3200 + p.face * 200, 0.5) }
      }
    } else if (show.phase === 'play' && show.game === 'dap-nieu') {
      const it = show.hanging, id = it ? `${it.kind}${it.at}` : ''
      if (id !== this.lamp) {
        this.lamp = id
        if (it?.kind === 'pot') this.tone(880, 0.22, { to: 1320, type: 'square', loud: 0.25 })
        if (it?.kind === 'bee') [0, 0.14, 0.28, 0.42].forEach((d) => this.tone(210, 0.13, { at: d, to: 250, type: 'sawtooth', loud: 0.18 }))
      }
    } else if (show.phase === 'reveal' && (show.game === 'dem-chim' || show.game === 'quan-giay')) {
      const t = (now - show.since) / 1000
      if (show.game === 'quan-giay') {
        const mark = (n: number, at: number, play: () => void) => { if (this.marks < n && t > at) { this.marks = n; play() } }
        if (t > this.when.number && t < this.when.known) {
          const step = Math.floor((t - this.when.number) / 0.07)
          if (step !== this.beat) { this.beat = step; this.tone(300 + step * 22, 0.06, { type: 'square', loud: 0.1 }) }
        }
        mark(1, this.when.known, () => this.tone(1320, 0.4, { loud: 0.4 }))
        mark(2, this.when.result, () => this.fanfare())
      } else {
        const n = Math.min(show.birds, Math.floor((now - show.since - 500) / show.callMs) + 1)
        if (n > this.birds) { this.birds = n; this.tone(520 * Math.pow(2, Math.min(n, 24) / 24), 0.13) }
        if (!this.marks && t > 0.7 + (show.birds * show.callMs) / 1000) {
          this.marks = 1
          const right = show.racers.some((p) => p.right)
          if (right) { this.tone(784, 0.14); this.tone(1175, 0.35, { at: 0.12 }) } else this.tone(220, 0.5, { to: 130, type: 'sawtooth', loud: 0.18 })
        }
      }
    }
  }
}
