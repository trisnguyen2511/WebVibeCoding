// Hợp Thể: fused items reuse both parents' models; the spinning two-colour
// ring of light (old FusionAura) is drawn as FX by the item view (`aura`).

import { Kit } from '../kit'
import { ATTACK, arrow, bow, bowFrame, fireball, firework, groundWave, hammer, iceTip, snowball, spark, starLantern, waterBalloon, waterGun } from './attack'
import { CREATURES, luckyCat, santa } from './creatures'
import { HALF_PI, ModelTable, fuse, mat } from './common'
import { FOOD, lauThai } from './food'
import { fryingPan, magnet } from './shields'

const aura = (a: string, b: string, held: number, fly = held) => (v: string) => (v === 'flying' ? (fly > 0 ? { a, b, r: fly } : null) : v === 'spark' || v === 'frame' || v === 'creature' ? null : { a, b, r: held })

function fireArrowHead(k: Kit) {
  arrow(k, '#F97316')
  k.glow('#FDE047', 3).cone(0.01, 0.03, 6, { p: [0, 0, -0.235], r: [-HALF_PI, 0, 0] })
}

function iceArrow(k: Kit) {
  arrow(k, '#A5F3FC')
  iceTip(k)
  k.group({ s: 0.5, p: [0, 0, -0.02] }, () => snowball(k))
}

function steamBomb(k: Kit) {
  k.group({ s: 1.2 }, () => waterBalloon(k))
  fireball(k)
}

function magnetPan(k: Kit) {
  fryingPan(k)
  const r = k.r
  k.group({ p: [0, r * 0.9, 0.02], s: 0.45 }, () => magnet(k, false))
  mat(k, '#A1A1AA', 0.3, 1).box(0.01, r * 0.2, 0.008, { p: [0, r * 0.78, 0.02] })
}

export const FUSION: ModelTable = {
  'fire-arrow': {
    build: bow,
    frame: bowFrame,
    fly: fireArrowHead,
    aura: aura('#F97316', '#FDE047', 0.16, 0.06),
    fx: (f) => {
      if (f.variant !== 'flying') return
      f.glow(0, 0, -0.23, 0.07, 2.6, 1.1, 0.2)
      if (f.still) return
      for (let i = 0; i < 3; i++) {
        const u = (f.t * 3 + i / 3) % 1
        f.glow(0, 0.01 * u, -0.2 + u * 0.15, 0.04 * (1 - u), 2.4 * (1 - u), 0.8 * (1 - u), 0.1)
      }
    },
  },
  'ice-arrow': {
    build: bow,
    frame: bowFrame,
    fly: iceArrow,
    aura: aura('#A5F3FC', '#F0F9FF', 0.16, 0.06),
  },
  'ice-gun': {
    build: waterGun,
    fly: (k) => k.group({ s: 0.55 }, () => snowball(k)),
    aura: aura('#38BDF8', '#F0F9FF', 0.12, 0),
  },
  'steam-bomb': {
    build: steamBomb,
    aura: aura('#F97316', '#38BDF8', 0.11),
    motion: ATTACK['water-balloon'].motion,
    fx: (f) => {
      if (f.still) return
      for (let i = 0; i < 3; i++) {
        const u = (f.t * 0.8 + i / 3) % 1
        f.puff(Math.sin(i * 2.1) * 0.03, 0.09 + u * 0.1, Math.cos(i * 2.1) * 0.03, 0.03 * (0.6 + u), 0.6 * (1 - u), 0.62 * (1 - u), 0.65 * (1 - u))
      }
    },
  },
  'storm-hammer': {
    build: hammer,
    fly: (k) => groundWave(k),
    aura: aura('#38BDF8', '#FDE047', 0.13, 0),
    motion: ATTACK['thunder-hammer'].motion,
    fx: (f) => {
      ATTACK['thunder-hammer'].fx?.(f)
      if (f.variant !== 'flying' && !f.still && Math.sin(f.now * 0.021) > 0.3) f.line(0.07, 0.13, 0.04, -0.03, 0.2, 0.05, 0.004, 3, 2.8, 0.8)
    },
  },
  'magnet-pan': {
    build: magnetPan,
    shield: true,
    aura: aura('#F87171', '#A1A1AA', 1.15),
  },
  'hotpot-deluxe': {
    build: (k) => k.group({ s: 1.2 }, () => lauThai(k)),
    aura: aura('#EF4444', '#FDE68A', 0.12),
    fx: (f) => FOOD['lau-thai'].fx?.(f),
  },
  'cat-fortune': {
    build: luckyCat,
    creature: luckyCat,
    fly: luckyCat,
    scale: { held: 1.9, flying: 1.9, creature: 1.25 },
    rig: CREATURES['lucky-cat'].rig,
    aura: aura('#FACC15', '#DC2626', 0.13),
    fx: CREATURES['lucky-cat'].fx,
  },
  firecracker: {
    build: firework,
    spark,
    aura: aura('#DC2626', '#FACC15', 0.11),
    fx: (f) => {
      if (f.variant !== 'spark') fuse(f, 0, 0.002, 0.1, 1.2)
      else f.glow(0, 0, 0, 0.12, 2.6, 1.8, 0.6)
    },
  },
  'ruoc-den': {
    build: (k) => starLantern(k, 1.35),
    aura: aura('#FACC15', '#EF4444', 0.13),
    motion: ATTACK['den-ong-sao'].motion,
    fx: (f) => {
      const fl = f.still ? 1 : 0.85 + Math.sin(f.now * 0.025) * 0.1
      f.glow(0, 0, 0.03, 0.18 * fl, 2.4, 1.1, 0.3)
    },
  },
  'ong-gia-tuyet': {
    build: santa,
    creature: santa,
    fly: snowball,
    scale: { held: 1.6, creature: 1.2 },
    rig: CREATURES['ong-gia-noel'].rig,
    aura: aura('#DC2626', '#7DD3FC', 0.13),
    fx: (f) => {
      if (f.variant === 'flying' || f.still) return
      for (let i = 0; i < 3; i++) {
        const u = (f.t * 0.5 + i / 3) % 1
        f.star(Math.sin(i * 2.3 + f.t) * 0.06, 0.12 - u * 0.2, Math.cos(i * 2.3) * 0.05, 0.01, 1.6, 2, 2.6)
      }
    },
  },
}

