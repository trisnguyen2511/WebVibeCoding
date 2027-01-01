// Phones in one room without a network: messages take a moment, and the test can lose them or cut a line.
import type { HubLink, LinkStatus, PeerHub, PeerLink, SendOptions } from '@/lib/games/p2p'

export class FakeNet<T> {
  /** Return true to lose this message. */
  lose: (msg: T, from: 'host' | 'guest') => boolean = () => false
  delay = 20
  sent = 0
  private peerCbs = new Set<(l: HubLink<T>) => void>()
  private ends = new Set<HubLink<T> & End<T>>()

  hub(): PeerHub<T> {
    const live = () => Array.from(this.ends)
    return {
      id: 'hub',
      links: live,
      onPeer: (cb) => { this.peerCbs.add(cb); return () => this.peerCbs.delete(cb) },
      broadcast: (m: T, o?: SendOptions) => live().forEach((l) => l.send(m, o)),
      drop: (l) => l.close(),
      close: () => { live().forEach((l) => l.close()); this.peerCbs.clear() },
    }
  }

  /** A guest calls; it gets through if somebody hosts. */
  dial(): PeerLink<T> & { cut(): void } {
    const a = this.end('guest')
    const b = this.end('host')
    a.other = b
    b.other = a
    setTimeout(() => {
      if (!this.peerCbs.size || a.status === 'closed') return
      this.ends.add(b)
      this.peerCbs.forEach((cb) => cb(b))
      b.set('open')
      a.set('open')
    }, 50)
    return Object.assign(a, { cut: () => { a.set('lost'); b.set('lost') } })
  }

  private end(role: 'host' | 'guest'): HubLink<T> & End<T> {
    const net = this
    const msgs = new Set<(m: T) => void>()
    const stats = new Set<(s: LinkStatus) => void>()
    let status: LinkStatus = 'connecting'
    const me: HubLink<T> & End<T> = {
      role,
      peerId: 'x',
      rttMs: null,
      other: null,
      get status() { return status },
      set(s) {
        if (status === s || status === 'closed') return
        status = s
        if (s === 'closed') net.ends.delete(me)
        stats.forEach((cb) => cb(s))
      },
      take: (m) => { if (status === 'open') msgs.forEach((cb) => cb(m)) },
      takeRelay: () => [],
      send: (m) => {
        net.sent++
        if (status !== 'open' || net.lose(m, role)) return
        const copy = JSON.parse(JSON.stringify(m)) as T
        setTimeout(() => me.other?.take(copy), net.delay)
      },
      onMessage: (cb) => { msgs.add(cb); return () => msgs.delete(cb) },
      onStatus: (cb) => { stats.add(cb); return () => stats.delete(cb) },
      close: () => {
        if (status === 'closed') return
        setTimeout(() => me.other?.set('closed'), net.delay)
        me.set('closed')
      },
    }
    return me
  }
}

interface End<T> { other: End<T> | null; set(s: LinkStatus): void; take(m: T): void }
