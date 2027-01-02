// Real Action — the eight Mochi: our own animals, one dumpling each. Feet on 0, about 230 tall and 200 wide.
import { FACES, type Mood } from '../look'
import { INK, oval, type Crayon, type Ctx, type Pt } from './crayon'

export interface Pose {
  mood?: Mood
  hop?: number
  squash?: number
  lean?: number
  /** −1…1: where it is looking. */
  look?: number
  /** Left and right, 0 hangs, 1 is straight up; null: drawn by somebody else. */
  arms?: readonly [number, number] | null
  /** Radians of running. */
  step?: number | null
}
interface Drawn { mood: Mood; look: number; arms: readonly [number, number] | null; step: number | null; blink?: boolean; flap?: number }

const EDGES = [-178, -278, 178, 24] as const

function petal(pen: Crayon, x: number, y: number, r: number, fill: string) {
  pen.shape(Array.from({ length: 20 }, (_, i): Pt => { const a = (i / 20) * Math.PI * 2, k = r * (1 + 0.3 * Math.cos(5 * a)); return [x + Math.cos(a) * k, y + Math.sin(a) * k] }), fill, r * 0.17, 1.5)
  pen.shape(oval(x, y, r * 0.3, r * 0.3, 0, 8), '#FFF3B0', r * 0.13, 1)
}

/** One of them, as it stands there. */
export function dumpling(pen: Crayon, who: number, { mood, look, arms, step, blink = false, flap = 0 }: Drawn) {
  const f = FACES[who], { main } = f, { c } = pen
  pen.seed(40 * who)
  c.save()
  c.lineCap = c.lineJoin = 'round'
  const both = (g: (s: number) => void) => { g(-1); g(1) }
  // Feet.
  both((s) => { const a = step === null ? 0 : Math.sin(step + (s > 0 ? 0 : Math.PI)); pen.shape(oval(s * 36 + a * 26, -4 - Math.max(0, a) * 20, 22, 14, a * 0.3, 10), who === 6 ? '#FFA94D' : who === 5 ? f.soft : main, 7, 3) })
  // Tails.
  if (who === 1) { pen.shape([[-60, -40], [-120, -18], [-158, -60], [-150, -122], [-126, -100], [-92, -86], [-62, -80]], main); pen.shape([[-150, -122], [-160, -84], [-142, -72], [-124, -98]], f.soft, 5) }
  if (who === 0) pen.line([[-70, -40], [-125, -30], [-128, -84 + flap], [-152, -96 + flap]], 24, INK), pen.line([[-70, -40], [-125, -30], [-128, -84 + flap], [-150, -94 + flap]], 11, main)
  if (who === 7) pen.line([[-70, -36], [-122, -24], [-142, -70], [-116, -88], [-106, -66]], 9)
  if (who === 3) pen.line([[-84, -60], [-108, -70], [-98, -86], [-112, -94]], 8)
  // Ears that stand behind the body.
  both((s) => {
    if (who === 0) { pen.shape([[s * 24, -182], [s * 46, -236], [s * 60, -232], [s * 84, -160]], main); pen.shape([[s * 42, -190], [s * 52, -218], [s * 66, -176]], '#FFC7D3', 0) }
    if (who === 1) { pen.shape([[s * 16, -182], [s * 52, -262], [s * 68, -256], [s * 90, -150]], main); pen.shape([[s * 40, -196], [s * 58, -240], [s * 72, -178]], '#7A4A3A', 0) }
    if (who === 2) pen.shape(oval(s * 52, -196, 33, 33), main)
    if (who === 3) pen.shape([[s * 26, -186], [s * 62, -224], [s * 92, -196], [s * 74, -152]], '#FF93B0')
    if (who === 5) pen.shape(oval(s * 62, -184, 27, 26), f.soft)
    if (who === 7) { pen.shape(oval(s * 98, -112, 26, 27), main); pen.shape(oval(s * 98, -112, 13, 14, 0, 8), f.soft, 0) }
  })
  if (who === 6) for (const [a, h] of [[-0.45, 26], [0.05, 36], [0.5, 24]]) pen.line([[a * 30, -188], [a * 44, -200 - h * 0.6], [a * 70, -194 - h]], 8)
  // The dumpling.
  const body: Pt[] = [[0, -200], [46, -197], [82, -172], [99, -128], [104, -80], [94, -34], [62, -10], [0, -6], [-62, -10], [-94, -34], [-104, -80], [-99, -128], [-82, -172], [-46, -197]]
  pen.shape(body, main, 8)
  if (who === 5) { c.save(); pen.trace(body, true); c.clip(); pen.shape([[-120, -66], [0, -58], [120, -66], [120, -30], [0, -26], [-120, -30]], f.soft, 0); c.restore() }
  const L = look * 12
  {
    if (who === 7) { both((s) => pen.shape(oval(s * 32 + L, -128, 38, 36), f.soft, 0)); pen.shape(oval(L, -96, 62, 34), f.soft, 0) }
    else if (who === 1) both((s) => pen.shape(oval(s * 52 + L, -84, 44, 30), f.soft, 0))
    else if (who !== 5) pen.shape(oval(L * 0.4, -44, 52, 26), f.soft, 0)
    if (who === 0) for (const s of [-1, 0, 1]) pen.line([[s * 20, -190], [s * 17, -168 + Math.abs(s) * 4]], 7, '#5F9CC4')
    if (who === 5) both((s) => pen.shape(oval(s * 46 + L, -118, 25, 30, s * 0.45), f.soft, 0))
    // Face: wide apart and low down.
    const eyeY = who === 2 ? -198 : -118, eyeX = who === 2 ? 52 : 46, dark = who === 5 ? '#FFFFFF' : INK
    both((s) => {
      const ex = s * eyeX + L
      if (who === 2) { c.fillStyle = mood === 'calm' || mood === 'sad' ? '#FFFFFF' : main; c.beginPath(); c.arc(ex, eyeY, 22, 0, 7); c.fill() }
      if (mood === 'happy') pen.line([[ex - 15, eyeY + 7], [ex - 7, eyeY - 10], [ex + 7, eyeY - 10], [ex + 15, eyeY + 7]], 8, dark, 2)
      else if (mood === 'busy') pen.line([[ex + s * 13, eyeY - 13], [ex - s * 10, eyeY], [ex + s * 13, eyeY + 13]], 8, dark, 2)
      else if (blink) pen.line([[ex - 12, eyeY], [ex + 12, eyeY]], 8, dark, 2)
      else { c.fillStyle = dark; c.beginPath(); c.ellipse(ex, eyeY, 11, 14, 0, 0, 7); c.fill(); c.fillStyle = who === 5 ? INK : '#FFFFFF'; c.beginPath(); c.arc(ex + 3, eyeY - 5, 4.6, 0, 7); c.fill() }
      if (mood === 'sad') pen.line([[ex - s * 15, eyeY - 30], [ex + s * 9, eyeY - 24]], 6)
    })
    c.fillStyle = who === 3 ? '#FF7E9Ecc' : '#FF9C94b8'
    both((s) => { const q = s * 76 + L * 0.8; c.beginPath(); c.moveTo(q, -76); c.bezierCurveTo(q - 26, -94, q - 11, -106, q, -95); c.bezierCurveTo(q + 11, -106, q + 26, -94, q, -76); c.fill() })
    if (who === 6) { pen.shape([[L - 20, -104], [L, -118], [L + 20, -104], [L, -90 + (mood === 'happy' ? 12 : 0)]], '#FFA94D', 6, 2); if (mood === 'happy') pen.line([[L - 17, -103], [L, -98], [L + 17, -103]], 5) }
    else {
      if (who === 3) { pen.shape(oval(L, -100, 26, 18), '#FF93B0', 6, 2); c.fillStyle = INK; both((s) => { c.beginPath(); c.ellipse(L + s * 9, -100, 3.6, 6, 0, 0, 7); c.fill() }) }
      else { c.fillStyle = who === 1 || who === 5 ? INK : who === 2 ? 'rgba(0,0,0,0)' : '#E4694F'; c.beginPath(); c.ellipse(L, -102, 8, 6, 0, 0, 7); c.fill() }
      const my = who === 3 ? -74 : -88, w = who === 2 ? 30 : 14
      if (mood === 'happy' || mood === 'busy') pen.shape([[L - w, my], [L, my + 2], [L + w, my], [L + w * 0.7, my + 20], [L, my + 27], [L - w * 0.7, my + 20]], '#F2776B', 6, 2)
      else if (mood === 'sad') pen.line([[L - w, my + 10], [L, my], [L + w, my + 10]], 7, INK, 2)
      else pen.line([[L - w, my], [L - w * 0.5, my + 8], [L, my + 5], [L + w * 0.5, my + 8], [L + w, my]], 7, INK, 2)
    }
  }
  // Ears that hang down in front.
  if (who === 4) both((s) => { pen.shape([[s * 40, -196], [s * 78, -206], [s * 122, -150 - flap], [s * 126, -86 - flap * 2], [s * 102, -76 - flap * 2], [s * 88, -130]], main); pen.shape(oval(s * 110, -112 - flap * 1.5, 8, 22, -s * 0.15, 8), '#FFC7D3', 0) })
  // What each of them wears.
  if (who === 0) { both((s) => pen.shape([[0, -200], [s * 34, -222], [s * 36, -184]], '#FF8F86', 6, 2)); pen.shape(oval(0, -202, 9, 10, 0, 8), '#FF8F86', 6, 1) }
  if (who === 1) { pen.line([[0, -198], [4, -222]], 6); pen.shape([[4, -222], [34, -252], [52, -222], [28, -208]], '#F26B4E', 6, 2); pen.shape([[4, -222], [-24, -244], [-38, -216], [-16, -206]], '#FFC24D', 6, 2) }
  if (who === 2) petal(pen, 78, -158, 21, '#FFB4D0')
  if (who === 3) { pen.shape([[-46, -188], [-30, -228], [0, -244], [30, -228], [46, -188], [0, -180]], '#F0575F', 7, 2); c.fillStyle = '#FFE9A8'; for (const [a, b] of [[-20, -206], [2, -220], [22, -204], [0, -196]]) { c.beginPath(); c.ellipse(a, b, 3, 5, 0, 0, 7); c.fill() } pen.shape([[0, -240], [-26, -256], [0, -262], [26, -256]], '#86C97A', 6, 2) }
  if (who === 4) petal(pen, 54, -190, 21, '#FFFFFF')
  if (who === 5) { pen.line([[-14, -198], [-10, -244]], 8, '#6DAF62'); pen.shape([[-10, -240], [18, -262], [34, -246], [12, -234]], '#9ED48C', 5, 2); pen.shape([[-12, -222], [-42, -236], [-48, -216], [-26, -210]], '#9ED48C', 5, 2) }
  if (who === 6) pen.shape([[-62, -174], [-54, -214], [0, -238], [54, -214], [62, -174], [42, -186], [24, -170], [4, -186], [-18, -170], [-38, -186]], '#FFFDF2', 7, 2)
  if (who === 7) { pen.shape([[-66, -184], [-56, -222], [8, -236], [70, -214], [58, -180], [0, -190]], '#6FBFB2', 7, 2); pen.line([[6, -232], [12, -248]], 8) }
  // Little arms; 0 hangs, 1 is straight up.
  if (arms) both((s) => {
    const a = arms[s < 0 ? 0 : 1], r = (1 - a) * 2.1 + 0.25, px = s * 88, py = -78
    const q = [Math.sin(r) * 46 * s, -Math.cos(r) * 46], n = [Math.cos(r) * 13 * s, Math.sin(r) * 13]
    pen.shape([[px - n[0], py - n[1]], [px + q[0] * 0.6 - n[0], py + q[1] * 0.6 - n[1]], [px + q[0] * 1.15, py + q[1] * 1.15], [px + q[0] * 0.6 + n[0], py + q[1] * 0.6 + n[1]], [px + n[0], py + n[1]]], who === 5 ? f.soft : main, 7, 2)
  })
  c.restore()
}

const tear = (c: Ctx, x: number, y: number, d: number) => { c.fillStyle = '#8FD3FF'; c.beginPath(); c.ellipse(x, y + 20 + d * 46, 6, 9 * (1 - d * 0.4), 0, 0, 7); c.fill() }
const near = (v: number, n: number) => Math.round(v * n) / n

/** The same, alive. Poses change in steps, as on paper; moving, jumping and leaning stay smooth. `t` in seconds. */
export function friend(pen: Crayon, who: number, x: number, y: number, k: number, t: number, { mood = 'calm', hop = 0, squash = 0, lean = 0, look = 0, arms = [0.05, 0.05], step = null }: Pose = {}, lively = true) {
  const { c } = pen
  c.save()
  c.translate(x, y); c.scale(k, k)
  c.fillStyle = 'rgba(74,59,71,0.14)'
  c.beginPath(); c.ellipse(0, 4, Math.max(40, 88 - hop * 0.25), 15, 0, 0, 7); c.fill()
  c.translate(0, -hop); c.rotate(lean); c.scale(1 + squash, 1 - squash)
  const drawn: Drawn = {
    mood, look: near(look, 1.25), arms: arms && [near(arms[0], 8), near(arms[1], 8)], step: step === null ? null : ((Math.round((step / Math.PI) * 4) % 8) / 4) * Math.PI,
    blink: mood === 'calm' && (t * 0.8 + who * 0.37) % 2.9 < 0.11, flap: who === 0 || who === 4 ? Math.round(Math.min(12, Math.max(-4, Math.sin(t * 6) * 4 + hop * 0.12)) / 4) * 4 : 0,
  }
  const line = lively ? Math.floor(t * 5 + who * 0.37) % 3 : 0
  pen.baked(`m${who}`, [mood, drawn.look, drawn.arms, drawn.step, drawn.blink, drawn.flap, line].join(), EDGES, () => {
    const was = pen.boil
    pen.boil = line
    dumpling(pen, who, drawn)
    pen.boil = was
  })
  if (mood === 'sad') for (const s of [-1, 1]) tear(c, s * (who === 2 ? 52 : 46) + drawn.look * 12 + s * 9, who === 2 ? -198 : -118, (t * 0.9 + (s > 0 ? 0.5 : 0)) % 1)
  c.restore()
}
/** Small and still, `r` half its height. */
export function icon(pen: Crayon, who: number, x: number, y: number, r: number) {
  const { c } = pen
  c.save()
  c.translate(x, y + r)
  pen.spot(`i${who}`, r / 50, [-65, -101, 65, 9], () => { pen.c.scale(0.365, 0.365); dumpling(pen, who, { mood: 'calm', look: 0, arms: [0.05, 0.05], step: null }) })
  c.restore()
}

/** A jump every `t`, with bent knees before and after. */
export function jump(t: number): { hop: number; squash: number } {
  const u = ((t % 1) + 1) % 1, h = u < 0.15 || u > 0.85 ? 0 : Math.sin(((u - 0.15) / 0.7) * Math.PI)
  return { hop: h * 92, squash: u < 0.15 ? 0.16 * Math.sin((u / 0.15) * Math.PI) : u > 0.85 ? 0.13 * Math.sin(((u - 0.85) / 0.15) * Math.PI) : -0.07 * h }
}
/** Waiting, glad or sorry. */
export function idle(t: number, who: number, mood: Mood): Pose {
  if (mood === 'happy') return { ...jump(t * 1.5 + who * 0.3), mood, arms: [0.95, 0.95], lean: Math.sin(t * 4.7) * 0.06 }
  if (mood === 'sad') return { mood, arms: [0, 0], squash: 0.02 }
  const wave = Math.floor(t / 1.5) % 8 === who
  return { mood: wave ? 'happy' : mood, squash: Math.sin(t * 2.6 + who) * 0.018, look: Math.sin(t * 0.6 + who * 1.3) * 0.8, lean: Math.sin(t * 1.3 + who * 2) * 0.03, arms: [0.05, wave ? 0.8 + Math.sin(t * 14) * 0.15 : 0.05] }
}
