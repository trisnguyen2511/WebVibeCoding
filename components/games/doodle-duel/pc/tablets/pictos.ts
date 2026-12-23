// One carved line pictogram per weapon (in a ±50 box, y down), engraved in
// gold under the glyph on the tablet face. Paths only — faces.ts carves them.
// Original line drawings: silhouettes readable at ~60 px.

type Ctx = CanvasRenderingContext2D
type Picto = (c: Ctx) => void

const TAU = Math.PI * 2

function star(c: Ctx, x: number, y: number, R: number, r: number, n = 5) {
  for (let i = 0; i <= n * 2; i++) {
    const rr = i % 2 ? r : R
    const a = (i / (n * 2)) * TAU - Math.PI / 2
    if (i === 0) c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
}

function circle(c: Ctx, x: number, y: number, r: number) {
  c.moveTo(x + r, y)
  c.arc(x, y, r, 0, TAU)
}

/** A separate ellipse sub-path (no stray line from the previous point). */
function ell(c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot))
  c.ellipse(x, y, rx, ry, rot, 0, TAU)
}

function bowPath(c: Ctx) {
  c.moveTo(-10, -48)
  c.quadraticCurveTo(46, 0, -10, 48)
  c.moveTo(-10, -48)
  c.lineTo(-10, 48)
}

function arrowPath(c: Ctx, x0: number, x1: number) {
  c.moveTo(x0, 0)
  c.lineTo(x1, 0)
  c.moveTo(x1, 0)
  c.lineTo(x1 - 10, -8)
  c.moveTo(x1, 0)
  c.lineTo(x1 - 10, 8)
  c.moveTo(x0, 0)
  c.lineTo(x0 - 6, -7)
  c.moveTo(x0 + 6, 0)
  c.lineTo(x0, -7)
}

function hammerPath(c: Ctx) {
  c.rect(-34, -44, 68, 30)
  c.moveTo(-34, -29)
  c.lineTo(34, -29)
  c.moveTo(0, -14)
  c.lineTo(0, 46)
  c.moveTo(-6, 30)
  c.lineTo(6, 30)
}

function gunPath(c: Ctx) {
  c.moveTo(-44, -18)
  c.lineTo(28, -18)
  c.lineTo(28, -8)
  c.lineTo(44, -8)
  c.lineTo(44, 2)
  c.lineTo(-8, 2)
  c.lineTo(-18, 38)
  c.lineTo(-36, 38)
  c.lineTo(-28, 2)
  c.lineTo(-44, 2)
  c.closePath()
  circle(c, -10, -30, 9)
}

function lanternPath(c: Ctx) {
  star(c, 0, -4, 38, 17)
  c.moveTo(0, 36)
  c.lineTo(0, 50)
  circle(c, 0, -4, 7)
}

function panPath(c: Ctx) {
  ell(c, -6, -6, 34, 30, 0)
  c.moveTo(16, 18)
  c.lineTo(42, 44)
  c.moveTo(-22, -14)
  c.quadraticCurveTo(-10, -26, 4, -22)
}

function magnetPath(c: Ctx) {
  c.moveTo(-30, -40)
  c.lineTo(-30, 4)
  c.arc(0, 4, 30, Math.PI, 0, true)
  c.lineTo(30, -40)
  c.moveTo(-14, -40)
  c.lineTo(-14, 4)
  c.arc(0, 4, 14, Math.PI, 0, true)
  c.lineTo(14, -40)
  c.moveTo(-30, -26)
  c.lineTo(-14, -26)
  c.moveTo(14, -26)
  c.lineTo(30, -26)
}

function potPath(c: Ctx) {
  c.moveTo(-40, -6)
  c.lineTo(40, -6)
  c.moveTo(-36, -6)
  c.quadraticCurveTo(-34, 36, 0, 38)
  c.quadraticCurveTo(34, 36, 36, -6)
  c.moveTo(-40, 4)
  c.lineTo(-48, 4)
  c.moveTo(40, 4)
  c.lineTo(48, 4)
  for (const x of [-14, 4, 20]) {
    c.moveTo(x, -16)
    c.quadraticCurveTo(x + 8, -28, x, -40)
  }
}

function catPath(c: Ctx) {
  circle(c, 0, -14, 22)
  c.moveTo(-18, -26)
  c.lineTo(-22, -46)
  c.lineTo(-6, -34)
  c.moveTo(18, -26)
  c.lineTo(22, -46)
  c.lineTo(6, -34)
  c.moveTo(-22, 6)
  c.quadraticCurveTo(-28, 44, 0, 44)
  c.quadraticCurveTo(28, 44, 22, 6)
  c.moveTo(-26, 8)
  c.lineTo(-40, -14)
  circle(c, 8, 26, 8)
}

function santaPath(c: Ctx) {
  c.moveTo(-26, -14)
  c.lineTo(10, -48)
  c.lineTo(26, -14)
  circle(c, 13, -50, 5)
  c.moveTo(-28, -14)
  c.lineTo(28, -14)
  circle(c, 0, 2, 16)
  c.moveTo(-16, 8)
  c.quadraticCurveTo(0, 46, 16, 8)
}

export const PICTOS: Record<string, Picto> = {
  fireball(c) {
    circle(c, 6, 10, 24)
    c.moveTo(-16, -4)
    c.quadraticCurveTo(-30, -30, -8, -48)
    c.quadraticCurveTo(-8, -26, 8, -18)
    c.quadraticCurveTo(14, -40, 32, -44)
    c.quadraticCurveTo(26, -22, 30, -6)
  },
  dart(c) {
    c.moveTo(-40, 40)
    c.lineTo(30, -30)
    c.moveTo(30, -30)
    c.lineTo(44, -44)
    c.moveTo(-40, 40)
    c.lineTo(-48, 22)
    c.moveTo(-40, 40)
    c.lineTo(-22, 48)
    c.moveTo(-32, 32)
    c.lineTo(-40, 14)
    c.moveTo(-32, 32)
    c.lineTo(-14, 40)
  },
  bow(c) {
    bowPath(c)
    arrowPath(c, -40, 34)
  },
  'water-gun'(c) {
    gunPath(c)
    for (let i = 0; i < 3; i++) circle(c, 48 - i, -24 - i * 10, 3 + i)
  },
  'thunder-hammer'(c) {
    hammerPath(c)
    c.moveTo(30, -10)
    c.lineTo(20, 6)
    c.lineTo(32, 6)
    c.lineTo(22, 24)
  },
  claws(c) {
    for (const x of [-24, 0, 24]) {
      c.moveTo(x - 6, 44)
      c.quadraticCurveTo(x - 10, -10, x + 12, -46)
    }
  },
  'flip-flop'(c) {
    c.moveTo(0, -46)
    c.bezierCurveTo(26, -46, 24, -4, 18, 18)
    c.bezierCurveTo(14, 44, -14, 44, -18, 18)
    c.bezierCurveTo(-24, -4, -26, -46, 0, -46)
    c.moveTo(0, -30)
    c.lineTo(-14, -6)
    c.moveTo(0, -30)
    c.lineTo(14, -6)
  },
  durian(c) {
    ell(c, 0, 4, 32, 38, 0)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU
      const x = Math.cos(a) * 32
      const y = 4 + Math.sin(a) * 38
      c.moveTo(x, y)
      c.lineTo(x * 1.25, 4 + (y - 4) * 1.2)
    }
    c.moveTo(0, -34)
    c.lineTo(0, -48)
  },
  'laser-glasses'(c) {
    circle(c, -24, -10, 17)
    circle(c, 24, -10, 17)
    c.moveTo(-7, -12)
    c.lineTo(7, -12)
    c.moveTo(-24, 8)
    c.lineTo(-30, 48)
    c.moveTo(24, 8)
    c.lineTo(30, 48)
  },
  fireworks(c) {
    c.moveTo(-6, 48)
    c.lineTo(-6, 6)
    c.lineTo(0, -6)
    c.lineTo(6, 6)
    c.lineTo(6, 48)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      c.moveTo(Math.cos(a) * 14, -26 + Math.sin(a) * 14)
      c.lineTo(Math.cos(a) * 26, -26 + Math.sin(a) * 26)
    }
  },
  'non-la'(c) {
    c.moveTo(-48, 18)
    c.lineTo(0, -34)
    c.lineTo(48, 18)
    c.quadraticCurveTo(0, 30, -48, 18)
    c.moveTo(-24, -8)
    c.quadraticCurveTo(0, -2, 24, -8)
    c.moveTo(-30, 26)
    c.quadraticCurveTo(-10, 46, 10, 30)
  },
  'mam-tom'(c) {
    circle(c, 0, 10, 30)
    c.moveTo(-14, -18)
    c.lineTo(-14, -30)
    c.lineTo(14, -30)
    c.lineTo(14, -18)
    c.moveTo(0, -30)
    c.quadraticCurveTo(10, -40, 4, -48)
    c.moveTo(-34, 0)
    c.quadraticCurveTo(-46, -14, -40, -28)
    c.moveTo(34, 0)
    c.quadraticCurveTo(46, -14, 40, -28)
  },
  chicken(c) {
    c.moveTo(-30, 8)
    c.quadraticCurveTo(-30, 40, 6, 40)
    c.quadraticCurveTo(34, 38, 30, 6)
    c.lineTo(36, -20)
    c.quadraticCurveTo(30, -40, 14, -30)
    c.quadraticCurveTo(8, -6, -30, 8)
    c.moveTo(30, -36)
    c.lineTo(34, -46)
    c.lineTo(40, -38)
    c.moveTo(36, -20)
    c.lineTo(48, -16)
    c.lineTo(36, -12)
    c.moveTo(-30, 8)
    c.lineTo(-44, -10)
  },
  'water-balloon'(c) {
    c.moveTo(0, 30)
    c.bezierCurveTo(-40, 26, -38, -44, 0, -44)
    c.bezierCurveTo(38, -44, 40, 26, 0, 30)
    c.moveTo(-6, 38)
    c.lineTo(0, 30)
    c.lineTo(6, 38)
    c.closePath()
    c.moveTo(-18, -22)
    c.quadraticCurveTo(-16, -32, -6, -34)
  },
  coconut(c) {
    circle(c, 0, 4, 36)
    circle(c, -10, -6, 4)
    circle(c, 10, -6, 4)
    circle(c, 0, 8, 4)
    c.moveTo(-30, 24)
    c.quadraticCurveTo(0, 36, 30, 24)
  },
  kite(c) {
    c.moveTo(0, -46)
    c.lineTo(30, -6)
    c.lineTo(0, 30)
    c.lineTo(-30, -6)
    c.closePath()
    c.moveTo(0, -46)
    c.lineTo(0, 30)
    c.moveTo(-30, -6)
    c.lineTo(30, -6)
    c.moveTo(0, 30)
    c.quadraticCurveTo(14, 38, 4, 44)
    c.quadraticCurveTo(-8, 50, 8, 52)
  },
  snowball(c) {
    circle(c, 0, 0, 30)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      c.moveTo(Math.cos(a) * 8, Math.sin(a) * 8)
      c.lineTo(Math.cos(a) * 20, Math.sin(a) * 20)
    }
    c.moveTo(36, -30)
    c.lineTo(44, -38)
    c.moveTo(-38, 30)
    c.lineTo(-46, 36)
  },
  'keo-gay'(c) {
    c.moveTo(-6, 48)
    c.lineTo(-6, -22)
    c.arc(12, -22, 18, Math.PI, 0)
    c.lineTo(30, -10)
    for (let i = 0; i < 4; i++) {
      c.moveTo(-13, 40 - i * 16)
      c.lineTo(1, 30 - i * 16)
    }
  },
  'den-ong-sao': lanternPath,
  slingshot(c) {
    c.moveTo(0, 48)
    c.lineTo(0, 8)
    c.lineTo(-24, -34)
    c.moveTo(0, 8)
    c.lineTo(24, -34)
    c.moveTo(-24, -34)
    c.quadraticCurveTo(0, -6, 24, -34)
    circle(c, 0, -14, 6)
  },
  'web-shooter'(c) {
    for (const r of [14, 28, 42]) {
      c.moveTo(r, 0)
      for (let i = 1; i <= 8; i++) {
        const a = (i / 8) * TAU
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      c.moveTo(0, 0)
      c.lineTo(Math.cos(a) * 46, Math.sin(a) * 46)
    }
  },
  'repulsor-glove'(c) {
    c.moveTo(-26, 48)
    c.lineTo(-26, -6)
    c.lineTo(-34, -26)
    c.moveTo(-14, -6)
    c.lineTo(-14, -40)
    c.moveTo(0, -6)
    c.lineTo(0, -46)
    c.moveTo(14, -6)
    c.lineTo(14, -40)
    c.moveTo(26, 48)
    c.lineTo(26, -4)
    c.moveTo(0, 6)
    c.lineTo(12, 26)
    c.lineTo(-12, 26)
    c.closePath()
  },
  'rage-fist'(c) {
    c.moveTo(-30, 44)
    c.lineTo(-30, -4)
    c.quadraticCurveTo(-30, -30, -8, -32)
    c.lineTo(24, -32)
    c.quadraticCurveTo(38, -30, 36, -12)
    c.lineTo(34, 20)
    c.lineTo(22, 44)
    for (const x of [-14, 4, 22]) {
      c.moveTo(x, -32)
      c.lineTo(x, -16)
    }
    c.moveTo(-8, 4)
    c.lineTo(4, 14)
    c.lineTo(-2, 24)
  },
  'six-gem-gauntlet'(c) {
    c.moveTo(-28, 48)
    c.lineTo(-28, -10)
    c.quadraticCurveTo(-28, -40, 0, -42)
    c.quadraticCurveTo(28, -40, 28, -10)
    c.lineTo(28, 48)
    for (let i = 0; i < 5; i++) {
      const x = -20 + i * 10
      c.moveTo(x, -30)
      c.lineTo(x + 4, -26)
      c.lineTo(x, -22)
      c.lineTo(x - 4, -26)
      c.closePath()
    }
    c.moveTo(0, -4)
    c.lineTo(9, 6)
    c.lineTo(0, 16)
    c.lineTo(-9, 6)
    c.closePath()
  },
  'star-shield'(c) {
    circle(c, 0, 0, 44)
    star(c, 0, 2, 30, 13)
  },
  'frying-pan': panPath,
  'magic-mirror'(c) {
    ell(c, 0, -8, 28, 36, 0)
    ell(c, 0, -8, 20, 28, 0)
    c.moveTo(0, 28)
    c.lineTo(0, 48)
    c.moveTo(-10, -26)
    c.lineTo(4, -38)
    c.moveTo(-14, -14)
    c.lineTo(8, -32)
  },
  umbrella(c) {
    c.moveTo(-48, -2)
    c.quadraticCurveTo(-46, -50, 0, -52)
    c.quadraticCurveTo(46, -50, 48, -2)
    c.quadraticCurveTo(32, -14, 16, -2)
    c.quadraticCurveTo(0, -14, -16, -2)
    c.quadraticCurveTo(-32, -14, -48, -2)
    c.moveTo(0, -8)
    c.lineTo(0, 40)
    c.quadraticCurveTo(0, 52, -12, 50)
  },
  magnet: magnetPath,
  'palm-fan'(c) {
    c.moveTo(0, 44)
    c.lineTo(0, 16)
    c.moveTo(0, 16)
    c.bezierCurveTo(-48, 10, -44, -48, 0, -48)
    c.bezierCurveTo(44, -48, 48, 10, 0, 16)
    for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) {
      c.moveTo(0, 16)
      c.lineTo(Math.sin(a) * 52, 16 - Math.cos(a) * 58)
    }
  },
  'ice-wall'(c) {
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2
      if (i === 0) c.moveTo(Math.cos(a) * 44, Math.sin(a) * 44)
      else c.lineTo(Math.cos(a) * 44, Math.sin(a) * 44)
    }
    c.moveTo(-10, -30)
    c.lineTo(4, -6)
    c.lineTo(-8, 10)
    c.lineTo(8, 30)
    c.moveTo(4, -6)
    c.lineTo(24, -2)
  },
  'banh-chung'(c) {
    c.rect(-38, -38, 76, 76)
    c.moveTo(-14, -38)
    c.lineTo(-14, 38)
    c.moveTo(14, -38)
    c.lineTo(14, 38)
    c.moveTo(-38, -14)
    c.lineTo(38, -14)
    c.moveTo(-38, 14)
    c.lineTo(38, 14)
  },
  'boomerang-shield'(c) {
    circle(c, 0, 0, 42)
    circle(c, 0, 0, 8)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU
      c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10)
      c.quadraticCurveTo(Math.cos(a + 0.7) * 30, Math.sin(a + 0.7) * 30, Math.cos(a + 0.3) * 34, Math.sin(a + 0.3) * 34)
    }
    c.moveTo(48, -20)
    c.quadraticCurveTo(56, 0, 48, 20)
  },
  'portal-ring'(c) {
    circle(c, 0, 0, 44)
    c.moveTo(0, 0)
    for (let i = 0; i <= 40; i++) {
      const a = i * 0.34
      const r = i * 0.9
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
  },
  'li-xi'(c) {
    c.rect(-28, -44, 56, 88)
    c.moveTo(-28, -44)
    c.lineTo(0, -16)
    c.lineTo(28, -44)
    circle(c, 0, -12, 9)
    c.moveTo(-14, 22)
    c.lineTo(14, 22)
  },
  'banh-mi'(c) {
    c.moveTo(-48, 14)
    c.quadraticCurveTo(-50, -14, -20, -18)
    c.lineTo(28, -26)
    c.quadraticCurveTo(52, -26, 46, 0)
    c.quadraticCurveTo(40, 18, 10, 20)
    c.lineTo(-30, 26)
    c.quadraticCurveTo(-46, 28, -48, 14)
    for (const x of [-24, -4, 16]) {
      c.moveTo(x, -6)
      c.lineTo(x + 12, -16)
    }
  },
  'milk-tea'(c) {
    c.moveTo(-24, -26)
    c.lineTo(-18, 46)
    c.lineTo(18, 46)
    c.lineTo(24, -26)
    c.closePath()
    c.moveTo(-28, -26)
    c.quadraticCurveTo(0, -40, 28, -26)
    c.moveTo(6, -32)
    c.lineTo(14, -52)
    for (const [x, y] of [
      [-8, 34],
      [6, 36],
      [-2, 26],
      [10, 24],
    ])
      circle(c, x, y, 4)
  },
  cocoa(c) {
    c.moveTo(-28, -16)
    c.lineTo(-24, 40)
    c.lineTo(20, 40)
    c.lineTo(24, -16)
    c.closePath()
    c.moveTo(24, -4)
    c.quadraticCurveTo(46, -2, 42, 16)
    c.quadraticCurveTo(38, 28, 22, 26)
    for (const x of [-10, 4]) {
      c.moveTo(x, -24)
      c.quadraticCurveTo(x + 8, -36, x, -48)
    }
  },
  'pho-bo'(c) {
    c.moveTo(-46, -6)
    c.lineTo(46, -6)
    c.moveTo(-44, -6)
    c.quadraticCurveTo(-40, 36, 0, 38)
    c.quadraticCurveTo(40, 36, 44, -6)
    c.moveTo(-16, 46)
    c.lineTo(16, 46)
    c.moveTo(10, -6)
    c.lineTo(40, -46)
    c.moveTo(18, -6)
    c.lineTo(46, -40)
    for (const x of [-26, -12]) {
      c.moveTo(x, -14)
      c.quadraticCurveTo(x + 8, -26, x, -38)
    }
  },
  'lau-thai': potPath,
  'paper-dragon'(c) {
    c.moveTo(-46, 10)
    c.lineTo(-30, -10)
    c.lineTo(-14, 10)
    c.lineTo(2, -10)
    c.lineTo(18, 10)
    c.lineTo(30, -6)
    c.moveTo(30, -6)
    c.lineTo(48, -16)
    c.lineTo(40, 4)
    c.lineTo(30, -6)
    c.moveTo(40, -14)
    c.lineTo(36, -30)
    c.moveTo(46, -14)
    c.lineTo(50, -28)
  },
  hornets(c) {
    ell(c, 0, 6, 16, 26, 0)
    for (const y of [-2, 10, 22]) {
      c.moveTo(-15, y)
      c.lineTo(15, y)
    }
    c.moveTo(-14, -8)
    c.quadraticCurveTo(-48, -30, -30, -2)
    c.moveTo(14, -8)
    c.quadraticCurveTo(48, -30, 30, -2)
    circle(c, 0, -26, 8)
    c.moveTo(0, 32)
    c.lineTo(0, 42)
  },
  'ong-gia-noel': santaPath,
  'tho-ngoc'(c) {
    circle(c, 0, 10, 20)
    ell(c, -9, -30, 6, 18, -0.15)
    ell(c, 9, -30, 6, 18, 0.15)
    c.moveTo(-26, 44)
    c.quadraticCurveTo(0, 26, 26, 44)
    circle(c, 0, 40, 9)
  },
  'lucky-cat': catPath,
  'fire-arrow'(c) {
    bowPath(c)
    arrowPath(c, -40, 34)
    c.moveTo(34, 0)
    c.quadraticCurveTo(44, -14, 40, -26)
    c.quadraticCurveTo(48, -12, 50, 0)
  },
  'steam-bomb'(c) {
    c.moveTo(0, 40)
    c.bezierCurveTo(-36, 36, -34, -24, 0, -24)
    c.bezierCurveTo(34, -24, 36, 36, 0, 40)
    for (const x of [-14, 0, 14]) {
      c.moveTo(x, -30)
      c.quadraticCurveTo(x + 8, -40, x, -50)
    }
  },
  'storm-hammer'(c) {
    hammerPath(c)
    c.moveTo(-30, -44)
    c.quadraticCurveTo(-26, -56, -10, -52)
    c.quadraticCurveTo(0, -62, 14, -52)
    c.quadraticCurveTo(30, -56, 30, -44)
  },
  'magnet-pan'(c) {
    panPath(c)
    c.moveTo(-14, -24)
    c.lineTo(-14, -10)
    c.arc(-6, -10, 8, Math.PI, 0, true)
    c.lineTo(2, -24)
  },
  'hotpot-deluxe'(c) {
    potPath(c)
    star(c, 0, 16, 10, 4)
  },
  'ice-arrow'(c) {
    bowPath(c)
    arrowPath(c, -40, 34)
    c.moveTo(34, -12)
    c.lineTo(34, 12)
    c.moveTo(26, -8)
    c.lineTo(42, 8)
    c.moveTo(26, 8)
    c.lineTo(42, -8)
  },
  'ice-gun'(c) {
    gunPath(c)
    for (let i = 0; i < 3; i++) {
      const x = 50 - i * 2
      const y = -26 - i * 10
      c.moveTo(x - 4, y)
      c.lineTo(x + 4, y)
      c.moveTo(x, y - 4)
      c.lineTo(x, y + 4)
    }
  },
  'cat-fortune'(c) {
    catPath(c)
    star(c, 30, -40, 9, 4)
  },
  firecracker(c) {
    for (const x of [-16, 0, 16]) c.rect(x - 6, -20 + Math.abs(x) * 0.5, 12, 46)
    c.moveTo(0, -20)
    c.quadraticCurveTo(10, -34, 0, -46)
    c.moveTo(-6, -46)
    c.lineTo(6, -46)
  },
  'ruoc-den'(c) {
    c.moveTo(-40, -44)
    c.lineTo(40, -44)
    ell(c, 0, 2, 22, 30, 0)
    c.moveTo(0, -44)
    c.lineTo(0, -28)
    c.moveTo(-12, 32)
    c.lineTo(12, 32)
    c.moveTo(0, 32)
    c.lineTo(0, 48)
    c.moveTo(-14, 2)
    c.lineTo(14, 2)
  },
  'ong-gia-tuyet'(c) {
    santaPath(c)
    c.moveTo(-40, 30)
    c.lineTo(-32, 30)
    c.moveTo(-36, 26)
    c.lineTo(-36, 34)
    c.moveTo(34, 34)
    c.lineTo(42, 34)
    c.moveTo(38, 30)
    c.lineTo(38, 38)
  },
}

/** Fallback for an unknown id: a carved diamond. */
export const PICTO_FALLBACK: Picto = (c) => {
  c.moveTo(0, -40)
  c.lineTo(32, 0)
  c.lineTo(0, 40)
  c.lineTo(-32, 0)
  c.closePath()
}

export function pictoFor(id: string): Picto {
  return PICTOS[id] ?? PICTO_FALLBACK
}
