// Domino Quanh Phòng — every falling piece plays the next bit of a tune. All of them old enough to belong to everybody.
export interface Tune { id: string; icon: string; name: string; /** One sign a piece: a note, or `.` to let it ring. Capitals lie an octave lower, a ' behind it an octave higher. */ score: string }

export const TUNES: readonly Tune[] = [
  { id: 'ngau-hung', icon: '🎲', name: 'Ngẫu hứng', score: '' },
  { id: 'buom-vang', icon: '🦋', name: 'Kìa con bướm vàng', score: 'c...d...e...c... c...d...e...c... e...f...g....... e...f...g....... g.a.g.f.e...c... g.a.g.f.e...c... c...G...c....... c...G...c.......' },
  { id: 'ngoi-sao', icon: '⭐', name: 'Ngôi sao lấp lánh', score: 'c...c...g...g... a...a...g....... f...f...e...e... d...d...c....... g...g...f...f... e...e...d....... g...g...f...f... e...e...d....... c...c...g...g... a...a...g....... f...f...e...e... d...d...c.......' },
  { id: 'hoan-ca', icon: '🎉', name: 'Khúc hoan ca', score: 'e...e...f...g... g...f...e...d... c...c...d...e... e.....d.d....... e...e...f...g... g...f...e...d... c...c...d...e... d.....c.c.......' },
  { id: 'chuong-ngan', icon: '🔔', name: 'Chuông ngân vang', score: 'e...e...e....... e...e...e....... e...g...c.....d. e............... f...f...f.....f. f...e...e...e.e. e...d...d...e... d.......g....... e...e...e....... e...e...e....... e...g...c.....d. e............... f...f...f.....f. f...e...e...e.e. g...g...f...d... c...............' },
]
export const tuneOf = (id: string) => TUNES.find((t) => t.id === id) ?? TUNES[0]

const STEPS: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
/** Nothing in these sounds wrong next to anything else. */
const FREE = [0, 2, 4, 7, 9, 12, 14, 16]
/** Semitones above middle C, or null to let it ring. */
export function scoreOf(tune: Tune): (number | null)[] {
  return Array.from(tune.score.matchAll(/([a-gA-G.])('?)/g), ([, n, up]) => (n === '.' ? null : STEPS[n.toLowerCase()] + (n === n.toLowerCase() ? 0 : -12) + (up ? 12 : 0)))
}

/** Plays along: call `next` for every piece that falls. */
export class Melody {
  private at = 0
  private last = -1
  private notes: (number | null)[]
  constructor(tune: Tune, private random: () => number = Math.random) { this.notes = scoreOf(tune) }
  /** Semitones, or null. Two lines falling at once must not play twice as fast. */
  next(seconds: number): number | null {
    if (this.last >= 0 && seconds - this.last < 0.055) return null
    this.last = seconds
    const i = this.at++
    if (!this.notes.length) return i % 2 ? null : FREE[Math.floor(this.random() * FREE.length)]
    return this.notes[i % this.notes.length]
  }
}
