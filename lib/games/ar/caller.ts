// AR games — a guest's line to the host: call, say who I am until answered, and call again when the line goes dead.
import type { PeerLink, SendOptions } from '../p2p'
import type { Line } from './site'

const RETRY_MS = 2000
const REDIAL_MS = 3000
const SILENT_MS = 10000

export class Caller<M> {
  line: Line = 'dialing'
  /** Nobody has answered for a while. */
  silent = false
  private link: PeerLink<M> | null = null
  private saidAt = 0
  private dialedAt = 0
  private lostAt: number | null = null
  private redial: ReturnType<typeof setTimeout> | undefined

  /** `turned` is told whenever `line` or `silent` is different. */
  constructor(private open: () => PeerLink<M>, private on: { hello: () => M; hear: (m: M) => void; turned: () => void }, /** Ms a lost line gets to come back by itself. */ private patience = REDIAL_MS) { this.dial() }

  send(m: M, o?: SendOptions) { this.link?.send(m, o) }

  /** The host has answered. */
  live() {
    this.silent = false
    this.line = 'live'
  }

  /** The host does not want us (any more): no calling back. */
  end(line: 'over' | 'full') { this.turn(line) }

  /** Every half second or so. True while messages get through. */
  tick(): boolean {
    const now = Date.now()
    if (this.line === 'over' || this.line === 'full') return false
    if (this.lostAt && now - this.lostAt > this.patience) {
      this.hangUp()
      return false
    }
    const silent = this.line === 'dialing' && now - this.dialedAt > SILENT_MS
    if (silent !== this.silent) {
      this.silent = silent
      this.on.turned()
    }
    const status = this.link?.status
    if (status !== 'open' && status !== 'relay') return false
    // Over the detour through the server a message can get lost.
    if (this.line !== 'live' && now - this.saidAt > RETRY_MS) this.hello()
    return this.line === 'live'
  }

  close() {
    clearTimeout(this.redial)
    const old = this.link
    this.link = null
    old?.close()
  }

  private turn(line: Line) {
    if (this.line === line) return
    this.line = line
    this.on.turned()
  }

  private hello() {
    this.lostAt = null
    this.saidAt = Date.now()
    this.link?.send(this.on.hello())
  }

  private dial() {
    const link = this.open()
    this.link = link
    this.dialedAt = Date.now()
    this.lostAt = null
    link.onMessage((m) => { if (this.link === link) this.on.hear(m) })
    link.onStatus((s) => {
      if (this.link !== link || this.line === 'over' || this.line === 'full') return
      // Another road to the same host is no reason to introduce oneself again.
      if (s === 'open' || s === 'relay') { if (this.line !== 'live') this.hello() }
      else if (s === 'lost') {
        this.lostAt = Date.now()
        this.turn('lost')
      } else if (s === 'closed') this.hangUp()
    })
  }

  /** Drops the dead connection and tries a fresh one; the old channel needs a moment to go away. */
  private hangUp() {
    const old = this.link
    // Forgotten before it is closed, or its "closed" would bring us back here.
    this.link = null
    this.lostAt = null
    old?.close()
    if (this.line === 'live') this.turn('lost')
    clearTimeout(this.redial)
    this.redial = setTimeout(() => this.dial(), 800)
  }
}
