// WebRTC without a network: two ends find each other by the number in their sdp. The test decides whether that works.
type On<E = unknown> = ((e: E) => void) | null
class Channel {
  readyState = 'connecting'
  other: Channel | null = null
  onopen: On = null
  onclose: On = null
  onmessage: On<{ data: string }> = null
  constructor(readonly label: string) {}
  send(data: string) {
    if (this.readyState !== 'open') throw new Error('not open')
    const { other } = this
    setTimeout(() => { if (rtc.alive && other?.readyState === 'open') other.onmessage?.({ data }) }, 3)
  }
  set(state: string) {
    if (this.readyState === state) return
    this.readyState = state
    if (state === 'open') this.onopen?.(null)
    if (state === 'closed') this.onclose?.(null)
  }
}
export const rtc = { works: true, alive: true, made: 0, servers: [] as number[] }
const all = new Map<number, Peer>()
let next = 0
class Peer {
  id = ++next
  connectionState = 'new'
  channels: Channel[] = []
  localDescription: { sdp: string } | null = null
  remoteDescription: { sdp: string } | null = null
  onicecandidate: On<{ candidate: { toJSON: () => object } | null }> = null
  onconnectionstatechange: On = null
  ondatachannel: On<{ channel: Channel }> = null
  constructor(o: { iceServers: unknown[] }) { all.set(this.id, this); rtc.made++; rtc.servers.push(o.iceServers.length) }
  createDataChannel(label: string) { const c = new Channel(label); this.channels.push(c); return c }
  async createOffer() { return { type: 'offer', sdp: String(this.id) } }
  async createAnswer() { return { type: 'answer', sdp: String(this.id) } }
  async setLocalDescription(d: { sdp: string }) {
    this.localDescription = d
    setTimeout(() => this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: 'x' }) } }), 5)
  }
  async setRemoteDescription(d: { type: string; sdp: string }) {
    this.remoteDescription = d
    if (d.type !== 'answer' || !rtc.works) return
    const far = all.get(Number(d.sdp))
    if (!far) return
    setTimeout(() => {
      for (const c of this.channels) {
        const twin = new Channel(c.label)
        twin.other = c
        c.other = twin
        far.channels.push(twin)
        far.ondatachannel?.({ channel: twin })
        twin.set('open')
        c.set('open')
      }
    }, 100)
  }
  async addIceCandidate() { /* fine */ }
  close() {
    for (const c of this.channels) { c.readyState = 'closed'; const o = c.other; setTimeout(() => o?.set('closed'), 5) }
  }
}
export function installRtc() {
  Object.assign(rtc, { works: true, alive: true, made: 0, servers: [] })
  Object.assign(globalThis, { RTCPeerConnection: Peer })
  return () => { Reflect.deleteProperty(globalThis, 'RTCPeerConnection') }
}
