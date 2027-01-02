// How finely an AR game is drawn, as chosen by the player. One choice for every game, kept on this phone.

/** 'nhe': jagged edges stay, fewer pixels. 'dep': edges smoothed. 'net': smoothed, and as many pixels as the phone keeps up with. */
export type Graphics = 'nhe' | 'dep' | 'net'
export const GRAPHICS: readonly (readonly [Graphics, string])[] = [['nhe', 'Nhẹ'], ['dep', 'Đẹp'], ['net', 'Nét nhất']]
/** Against what `Pace` finds right for the phone. */
const FINER: Record<Graphics, number> = { nhe: 0.8, dep: 1, net: 1.5 }
const KEY = 'wv-ar-do-hoa'
const ears = new Set<() => void>()
let now: Graphics | null = null

function kept(): Graphics {
  try {
    const text = localStorage.getItem(KEY)
    return GRAPHICS.find(([g]) => g === text)?.[0] ?? 'dep'
  } catch { return 'dep' }
}
export const graphics = (): Graphics => (now ??= kept())
/** Whether edges are smoothed. A canvas is made one way or the other: changing it takes a new canvas. */
export const smooth = () => graphics() !== 'nhe'
export const finer = () => FINER[graphics()]
export function setGraphics(to: Graphics) {
  now = to
  try { localStorage.setItem(KEY, to) } catch { /* Private browsing: then only for now. */ }
  ears.forEach((tell) => tell())
}
export function onGraphics(tell: () => void) {
  ears.add(tell)
  return () => { ears.delete(tell) }
}
/** As if the page had just been opened. */
export const forgetGraphics = () => { now = null }
