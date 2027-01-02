// A socket server in memory: everybody in the room hears everybody else, with a delay, and the test can lose parcels or
// take the whole thing down for somebody.
import { roomSocket, type Connect, type Parcel } from '@/lib/games/room-socket'

export class Air {
  lose: (p: Parcel) => boolean = () => false
  delay: () => number = () => 40
  parcels: Parcel[] = []
  connects = 0
  private plugs = new Set<{ who: string; hear: (p: Parcel) => void; down: () => void; dead: boolean }>()
  /** Who cannot get through at all. */
  out = new Set<string>()

  socket(who: string) { return roomSocket(this.connect(who)) }
  connect(who: string): Connect {
    return (on) => {
      this.connects++
      const plug = { who, hear: on.hear, down: on.down, dead: false }
      const timer = setTimeout(() => {
        if (this.out.has(who)) return
        this.plugs.add(plug)
        on.up()
      }, 150)
      return {
        send: (p) => {
          if (plug.dead || this.out.has(who)) return
          this.parcels.push(p)
          const text = JSON.stringify(p)
          this.plugs.forEach((other) => {
            if (other === plug || this.lose(p)) return
            setTimeout(() => { if (!other.dead && !this.out.has(other.who) && this.plugs.has(other)) other.hear(JSON.parse(text) as Parcel) }, this.delay())
          })
        },
        close: () => { clearTimeout(timer); this.plugs.delete(plug) },
      }
    }
  }
  /** The phone closed it without telling the page. */
  kill(who: string) { this.plugs.forEach((p) => { if (p.who === who) p.dead = true }) }
}
