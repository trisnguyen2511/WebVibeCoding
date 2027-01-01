// How many pictures a second the camera films and the game draws, as chosen by the player and kept on this phone.

export type CameraRate = 'auto' | 30 | 60 | 120
export type GameRate = 'max' | 60 | 30
/** camera 'auto': the most the phone keeps up with. game 'max': as fast as the screen. */
export interface Rates { camera: CameraRate; game: GameRate }

const CAMERA: readonly CameraRate[] = ['auto', 30, 60, 120]
const GAME: readonly GameRate[] = ['max', 60, 30]
const KEY = 'wv-ar-fps'

export function readRates(text: string | null): Rates {
  let raw: Partial<Record<keyof Rates, unknown>> = {}
  try { raw = JSON.parse(text ?? '{}') ?? {} } catch { /* Somebody else's text. */ }
  return { camera: CAMERA.find((c) => c === raw.camera) ?? 'auto', game: GAME.find((g) => g === raw.game) ?? 'max' }
}
export function loadRates(): Rates {
  try { return readRates(localStorage.getItem(KEY)) } catch { return readRates(null) }
}
export function saveRates(rates: Rates) {
  try { localStorage.setItem(KEY, JSON.stringify(rates)) } catch { /* Private browsing: then only for now. */ }
}

/** What this camera can be asked for. `max` 0: it does not say. */
export const cameraChoices = (max: number): CameraRate[] => CAMERA.filter((c) => c === 'auto' || c <= Math.max(CAMERA[1] as number, max + 1))
