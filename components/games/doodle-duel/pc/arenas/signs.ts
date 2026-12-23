// Canvas painters for the arenas' signs, scrolls and boards (original
// designs: neon stall names, the school sign, New Year banner, chalk doodles,
// couplet scrolls). Each draws into a w × h region of an atlas (./kit.ts).

import type { AtlasItem } from './kit'

type G = CanvasRenderingContext2D

const FONT = '"Space Grotesk", "Inter", system-ui, sans-serif'

/** Fit `text` into width w at most `max` px tall. */
function fitFont(g: G, text: string, w: number, max: number, weight = 800): number {
  let px = max
  g.font = `${weight} ${px}px ${FONT}`
  while (px > 8 && g.measureText(text).width > w) {
    px -= 2
    g.font = `${weight} ${px}px ${FONT}`
  }
  return px
}

/** Neon tube lettering on a dark board (stall signs, the market gate). */
export function neonSign(text: string, color: string, w = 256, h = 72, board = '#0b0a18'): AtlasItem {
  return {
    w,
    h,
    draw(g, W, H) {
      g.fillStyle = board
      g.fillRect(0, 0, W, H)
      g.strokeStyle = color
      g.lineWidth = 3
      g.globalAlpha = 0.85
      g.strokeRect(5, 5, W - 10, H - 10)
      g.globalAlpha = 1
      fitFont(g, text, W - 28, H * 0.62)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.shadowColor = color
      g.shadowBlur = 14
      g.fillStyle = color
      g.fillText(text, W / 2, H / 2 + 2)
      g.shadowBlur = 0
      g.fillStyle = '#ffffff'
      g.globalAlpha = 0.75
      g.fillText(text, W / 2, H / 2 + 2)
      g.globalAlpha = 1
    },
  }
}

/** Painted board: bold text on a coloured panel with a border (school sign, banners). */
export function paintedBoard(text: string, bg: string, fg: string, w = 512, h = 96, border = fg): AtlasItem {
  return {
    w,
    h,
    draw(g, W, H) {
      g.fillStyle = bg
      g.fillRect(0, 0, W, H)
      g.strokeStyle = border
      g.lineWidth = 6
      g.strokeRect(8, 8, W - 16, H - 16)
      fitFont(g, text, W - 48, H * 0.52)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = 'rgba(0,0,0,0.35)'
      g.fillText(text, W / 2 + 2, H / 2 + 4)
      g.fillStyle = fg
      g.fillText(text, W / 2, H / 2 + 2)
    },
  }
}

/** Tall red couplet scroll with gold brush strokes (câu đối) — abstract strokes, no real characters. */
export function coupletScroll(seed: number, w = 64, h = 320): AtlasItem {
  return {
    w,
    h,
    draw(g, W, H) {
      g.fillStyle = '#b91c1c'
      g.fillRect(0, 0, W, H)
      g.strokeStyle = '#facc15'
      g.lineWidth = 3
      g.strokeRect(4, 4, W - 8, H - 8)
      g.lineCap = 'round'
      g.lineWidth = 5
      let s = seed
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647
      for (let k = 0; k < 6; k++) {
        const cy = 30 + k * ((H - 40) / 6)
        for (let st = 0; st < 3; st++) {
          g.beginPath()
          g.moveTo(W * 0.25 + r() * 10, cy - 12 + r() * 24)
          g.quadraticCurveTo(W / 2, cy - 14 + r() * 28, W * 0.75 - r() * 10, cy - 12 + r() * 24)
          g.stroke()
        }
      }
    },
  }
}

/** Green chalkboard with the duel's glyphs chalk-drawn. */
export function chalkboard(w = 512, h = 256): AtlasItem {
  return {
    w,
    h,
    draw(g, W, H) {
      g.fillStyle = '#1d4a33'
      g.fillRect(0, 0, W, H)
      g.fillStyle = 'rgba(255,255,255,0.05)'
      for (let i = 0; i < 40; i++) g.fillRect(Math.random() * W, Math.random() * H, 60, 8)
      g.strokeStyle = 'rgba(248,250,252,0.88)'
      g.lineWidth = 5
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.beginPath()
      g.arc(70, 80, 38, 0, Math.PI * 2)
      g.stroke()
      g.beginPath()
      g.moveTo(140, 50)
      g.lineTo(170, 110)
      g.lineTo(200, 50)
      g.lineTo(230, 110)
      g.lineTo(260, 50)
      g.stroke()
      g.beginPath()
      for (let i = 0; i <= 5; i++) {
        const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5
        g.lineTo(340 + Math.cos(a) * 40, 82 + Math.sin(a) * 40)
      }
      g.stroke()
      g.beginPath()
      g.moveTo(440, 120)
      g.bezierCurveTo(380, 80, 410, 30, 440, 62)
      g.bezierCurveTo(470, 30, 500, 80, 440, 120)
      g.stroke()
      g.beginPath()
      for (let k = 0; k < 60; k++) {
        const a = k * 0.32
        g.lineTo(90 + Math.cos(a) * k * 0.7, 190 + Math.sin(a) * k * 0.7)
      }
      g.stroke()
      g.font = `700 34px ${FONT}`
      g.fillStyle = 'rgba(248,250,252,0.85)'
      g.fillText('Bài 1: Vẽ cho đẹp!', 170, 205)
    },
  }
}

/** Striped awning canvas (vertical stripes, scalloped bottom edge). Transparent below the scallops. */
export function stripes(a: string, b: string, n = 8, w = 128, h = 128): AtlasItem {
  return {
    w,
    h,
    draw(g, W, H) {
      const sw = W / n
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? b : a
        g.fillRect(i * sw, 0, sw, H * 0.86)
        g.beginPath()
        g.arc(i * sw + sw / 2, H * 0.86, sw / 2, 0, Math.PI)
        g.fill()
      }
    },
  }
}

/** Plain colour swatch with a subtle fabric noise (tinted cloth, shutters). */
export function swatch(color: string, w = 32, h = 32): AtlasItem {
  return {
    w,
    h,
    draw(g, W, H) {
      g.fillStyle = color
      g.fillRect(0, 0, W, H)
    },
  }
}

/** Lit window: warm glow behind wooden shutters / mullions. */
export function litWindow(glow: string, frame: string, w = 64, h = 96): AtlasItem {
  return {
    w,
    h,
    draw(g, W, H) {
      g.fillStyle = frame
      g.fillRect(0, 0, W, H)
      const gr = g.createLinearGradient(0, 0, 0, H)
      gr.addColorStop(0, glow)
      gr.addColorStop(1, '#7a3b12')
      g.fillStyle = gr
      g.fillRect(6, 6, W - 12, H - 12)
      g.fillStyle = frame
      g.fillRect(W / 2 - 2, 6, 4, H - 12)
      g.fillRect(6, H * 0.45, W - 12, 4)
    },
  }
}
