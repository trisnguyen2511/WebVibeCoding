import { isCrew, GAMES, type GameId } from '@/lib/games/real-action/games'
import { Show } from '@/lib/games/real-action/show'
import { Sound } from '@/lib/games/real-action/sound'

/** An AudioContext that writes down what it is asked to play, and refuses what a browser refuses. */
const pitches: number[] = []
const real = (v: number) => { if (!Number.isFinite(v) || v <= 0) throw new Error(`no such value: ${v}`) }
class Fake {
  state = 'running'; currentTime = 1; sampleRate = 100; destination = {}
  resume() { return Promise.resolve() }
  createBuffer() { return { getChannelData: () => new Float32Array(50) } }
  createGain() { return { gain: { value: 0, setValueAtTime: real, exponentialRampToValueAtTime: real, linearRampToValueAtTime: () => undefined }, connect: () => undefined } }
  createOscillator() { return { type: '', frequency: { value: 0, setValueAtTime: (v: number) => { real(v); pitches.push(v) }, exponentialRampToValueAtTime: real }, connect: () => undefined, start: () => undefined, stop: () => undefined } }
  createBufferSource() { return { buffer: null, connect: () => undefined, start: () => undefined, stop: () => undefined } }
  createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: () => undefined } }
}
beforeAll(() => { Object.assign(window, { AudioContext: Fake }) })

it.each(GAMES.filter((g) => isCrew(g.id)).map((g) => [g.id]))('%s is played to its end by players without a phone, and is to be heard', (game: GameId) => {
  let now = 5000
  const show = new Show(now, 7), sound = new Sound({ number: 1, known: 1, result: 1 })
  sound.unlock()
  sound.music = false
  const say = (x: object) => show.hear({ t: 'phone', id: 'an', name: 'An', face: 1, step: show.step, ready: false, turns: 0, shaky: false, count: 0, ms: null, wish: null, ...x } as never, now)
  say({})
  say({ wish: { n: 1, what: { k: 'bots', n: 2 } } })
  say({ wish: { n: 2, what: { k: 'play', game, size: 2 } } })
  let heard = 0
  for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
    now += 33
    say({ ready: show.phase === 'try' })
    show.tick(now)
    const before = pitches.length
    sound.follow(show, now)
    if (show.phase === 'play') heard += pitches.length - before
  }
  expect(show.phase).toBe('board')
  expect(heard).toBeGreaterThan(0)
})
