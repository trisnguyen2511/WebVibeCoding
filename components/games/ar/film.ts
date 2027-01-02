// Web AR — a short film of the room with the game in it, with the game's own sounds (never the microphone). Nothing leaves
// the phone unless the player shares it.
import { listen } from '@/lib/games/ar/war-sound'
import { paint, sheetFor } from './photo'

/** Seconds, then it stops by itself: short enough to send anywhere. */
export const FILM_SECONDS = 30
/** Pixels on the long side. Less than a photo: this has to be drawn and packed while the game goes on. */
const LONG = 1120
const FPS = 30
const BITS = 5_000_000
/** What other apps take best comes first. */
const KINDS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']

const kindOf = () => (typeof MediaRecorder === 'undefined' ? undefined : KINDS.find((k) => MediaRecorder.isTypeSupported(k)))
export const canFilm = () => typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && !!kindOf()

export class Film {
  private parts: Blob[] = []
  private drawn = -1e9
  private ended = false
  private constructor(private layers: readonly HTMLCanvasElement[], private name: string, private sheet: HTMLCanvasElement, private g: CanvasRenderingContext2D, private recorder: MediaRecorder, private ear: ReturnType<typeof listen>, readonly since: number) {}

  /** `done` gets the film, or nothing if it did not work out. */
  static start(layers: readonly HTMLCanvasElement[], name: string, done: (film: Blob | null) => void): Film | null {
    const mimeType = kindOf()
    const sheet = sheetFor(layers, LONG)
    const g = sheet?.getContext('2d', { alpha: false })
    if (!mimeType || !sheet || !g) return null
    const ear = listen()
    try {
      const stream = sheet.captureStream(FPS)
      if (ear) stream.addTrack(ear.track)
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITS })
      const film = new Film(layers, name, sheet, g, recorder, ear, performance.now())
      recorder.ondataavailable = (e) => { if (e.data.size) film.parts.push(e.data) }
      const finish = () => {
        if (film.ended) return
        film.ended = true
        ear?.end()
        stream.getTracks().forEach((t) => t.stop())
        done(film.parts.length ? new Blob(film.parts, { type: recorder.mimeType || mimeType }) : null)
      }
      recorder.onstop = finish
      recorder.onerror = finish
      recorder.start(1000)
      return film
    } catch {
      ear?.end()
      return null
    }
  }

  /** Right after the game has drawn. */
  add(dim: number) {
    const now = performance.now()
    if (this.ended || now - this.drawn < 1000 / FPS - 4) return
    this.drawn = now
    // The phone was turned: the rest would be squashed.
    const top = this.layers[this.layers.length - 1]
    if (top.clientWidth > top.clientHeight !== this.sheet.width > this.sheet.height) return this.stop()
    paint(this.sheet, this.g, this.layers, this.name, dim)
    if (now - this.since > FILM_SECONDS * 1000) this.stop()
  }
  stop() { if (this.recorder.state !== 'inactive') this.recorder.stop() }
}
