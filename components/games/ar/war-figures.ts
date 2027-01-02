// Chiến Tranh Trên Bàn — everything made of little boxes: soldiers in movable parts, the castles, the mines, the field.
// Light is painted on (the sun never moves), so one plain material draws them all. Figures look along +x.
import * as THREE from 'three'
import { CLAIM, MINES, WALL, type Age, type Fighter } from '@/lib/games/ar/war'
import { LANDS, type MapId } from '@/lib/games/ar/war-maps'
import { boxes, type Box } from './boxes'

const SKIN = '#E8B98A'
const STEEL = '#C9CED6'
const DARK = '#3A3A48'
const WOOD = '#8A5A32'
const GOLD = '#F2C230'

const FUR = '#7A5230'
const GUN = '#2B2D36'
const CAMO = '#56643F'

export type Figure = Fighter | 'mo'
export type Joint = 'body' | 'left' | 'right' | 'arm'
export const JOINTS: readonly Joint[] = ['body', 'left', 'right', 'arm']
/** swing: strikes with the arm; aim: holds it out; thrust: jabs with it; lob: throws from behind, once per shot; gun: kicks back, once per shot. */
export type Manner = 'swing' | 'aim' | 'thrust' | 'lob' | 'gun'
export interface Model { parts: Record<Joint, THREE.BufferGeometry>; /** Where the legs and the arm turn. */ hip: number; stance: number; shoulder: [number, number, number]; size: number; /** Top of the head. */ tall: number; manner: Manner; /** How far the legs swing; 'roll' for wheels. */ gait: number | 'roll' }

function soldier(color: string, more: { head: Box[]; body?: Box[]; arm: Box[]; shirt?: string; legs?: string; manner?: Manner }): Model {
  const shirt = more.shirt ?? color
  const leg = () => boxes([[0.15, 0.34, 0.14, 0, -0.17, 0, more.legs ?? DARK]])
  return {
    parts: {
      body: boxes([[0.22, 0.36, 0.36, 0, 0.52, 0, shirt], [0.24, 0.07, 0.38, 0, 0.37, 0, DARK], [0.24, 0.24, 0.24, 0, 0.82, 0, SKIN], ...more.head, ...(more.body ?? [])]),
      left: leg(),
      right: leg(),
      arm: boxes([[0.11, 0.3, 0.11, 0, -0.12, 0, shirt], [0.1, 0.08, 0.1, 0, -0.29, 0, SKIN], ...more.arm]),
    },
    hip: 0.35, stance: 0.1, shoulder: [0, 0.66, 0.24], size: 1, tall: 1.05, manner: more.manner ?? 'swing', gait: 0.7,
  }
}

const wheel = (r: number, color: string): Box[] => [[r * 2, r * 1.1, 0.1, 0, 0, 0, color], [r * 1.1, r * 2, 0.1, 0, 0, 0, color], [r * 1.5, r * 1.5, 0.11, 0, 0, 0, color], [r * 0.5, r * 0.5, 0.14, 0, 0, 0, STEEL]]

const miner = (color: string) => soldier('#9A8F7E', {
  head: [[0.3, 0.1, 0.3, 0, 0.95, 0, GOLD], [0.1, 0.07, 0.1, 0.14, 0.99, 0, '#FFF6C8']],
  body: [[0.05, 0.1, 0.38, 0.1, 0.62, 0, color]],
  arm: [[0.42, 0.05, 0.05, 0.24, -0.28, 0, WOOD], [0.06, 0.36, 0.06, 0.44, -0.28, 0, STEEL]],
})

function stoneAge(color: string): Partial<Record<Figure, Model>> {
  const leg = () => boxes([[0.2, 0.42, 0.18, 0.3, -0.21, 0, '#5F3F25'], [0.2, 0.42, 0.18, -0.34, -0.21, 0, '#5F3F25']])
  return {
    mo: miner(color),
    kiem: soldier(color, {
      shirt: FUR, legs: SKIN,
      head: [[0.28, 0.1, 0.28, -0.01, 0.96, 0, '#2E2018'], [0.08, 0.26, 0.28, -0.13, 0.84, 0, '#2E2018'], [0.06, 0.1, 0.2, 0.12, 0.72, 0, '#2E2018']],
      body: [[0.25, 0.12, 0.39, 0, 0.64, 0, color]],
      arm: [[0.42, 0.1, 0.1, 0.24, -0.28, 0, WOOD], [0.24, 0.2, 0.2, 0.48, -0.28, 0, '#6F4523']],
    }),
    cung: soldier(color, {
      shirt: FUR, legs: SKIN, manner: 'aim',
      head: [[0.28, 0.1, 0.28, -0.01, 0.96, 0, '#2E2018'], [0.06, 0.26, 0.06, -0.06, 1.1, 0, color]],
      body: [[0.25, 0.12, 0.39, 0, 0.64, 0, color], [0.06, 0.8, 0.06, -0.16, 0.7, 0.08, WOOD], [0.06, 0.8, 0.06, -0.16, 0.7, -0.06, WOOD]],
      // Along the arm, so that it points ahead once the arm does.
      arm: [[0.05, 0.95, 0.05, 0.07, -0.28, 0, WOOD], [0.09, 0.18, 0.05, 0.07, -0.82, 0, STEEL]],
    }),
    giao: soldier(color, {
      shirt: '#8C6A45', legs: SKIN, manner: 'thrust',
      head: [[0.28, 0.1, 0.28, -0.01, 0.96, 0, '#2E2018'], [0.3, 0.07, 0.3, 0, 0.9, 0, color]],
      body: [[0.25, 0.12, 0.39, 0, 0.5, 0, color], [0.07, 0.42, 0.36, 0.2, 0.52, -0.16, '#A77B4A'], [0.08, 0.1, 0.1, 0.22, 0.52, -0.16, '#F1EBDC']],
      arm: [[0.055, 1.5, 0.055, 0.07, -0.35, 0, WOOD], [0.1, 0.24, 0.06, 0.07, -1.18, 0, '#D9DDE3']],
    }),
    lon: {
      parts: {
        body: boxes([[0.95, 0.55, 0.62, -0.08, 0.7, 0, FUR], [0.6, 0.18, 0.5, -0.12, 1.05, 0, '#694526'], [0.5, 0.05, 0.66, -0.12, 0.98, 0, color], [0.3, 0.26, 0.05, -0.12, 0.84, 0.33, color], [0.3, 0.26, 0.05, -0.12, 0.84, -0.33, color], [0.42, 0.48, 0.46, 0.52, 0.94, 0, '#835A36'], [0.3, 0.14, 0.34, 0.5, 1.22, 0, '#5F3F25'], [0.1, 0.34, 0.12, 0.42, 0.95, 0.28, '#694526'], [0.1, 0.34, 0.12, 0.42, 0.95, -0.28, '#694526'], [0.36, 0.08, 0.08, 0.84, 0.66, 0.17, '#F1EBDC'], [0.36, 0.08, 0.08, 0.84, 0.66, -0.17, '#F1EBDC'], [0.08, 0.2, 0.08, 1, 0.76, 0.17, '#F1EBDC'], [0.08, 0.2, 0.08, 1, 0.76, -0.17, '#F1EBDC']]),
        left: leg(), right: leg(),
        arm: boxes([[0.16, 0.36, 0.16, 0, -0.16, 0, '#835A36'], [0.12, 0.3, 0.12, 0.02, -0.46, 0, '#694526']]),
      },
      hip: 0.43, stance: 0.2, shoulder: [0.74, 0.9, 0], size: 1.3, tall: 1.35, manner: 'swing', gait: 0.3,
    },
  }
}

function middleAges(color: string): Partial<Record<Figure, Model>> {
  return {
    kiem: soldier(color, {
      head: [[0.28, 0.12, 0.28, 0, 0.95, 0, STEEL], [0.05, 0.16, 0.06, 0.13, 0.84, 0, STEEL], [0.08, 0.12, 0.05, 0, 1.06, 0, color]],
      body: [[0.06, 0.4, 0.32, 0.2, 0.52, -0.17, color], [0.07, 0.12, 0.1, 0.22, 0.52, -0.17, STEEL], [0.1, 0.1, 0.1, 0.1, 0.52, -0.2, SKIN]],
      arm: [[0.5, 0.06, 0.035, 0.32, -0.28, 0, '#EEF1F5'], [0.05, 0.16, 0.06, 0.08, -0.28, 0, GOLD]],
    }),
    cung: soldier(color, {
      manner: 'aim',
      head: [[0.29, 0.14, 0.29, -0.02, 0.94, 0, '#4B6B3C'], [0.06, 0.26, 0.28, -0.13, 0.82, 0, '#4B6B3C']],
      body: [[0.12, 0.34, 0.12, -0.16, 0.58, 0.05, WOOD], [0.3, 0.08, 0.08, 0.16, 0.6, -0.2, color], [0.05, 0.3, 0.05, 0.36, 0.6, -0.2, WOOD], [0.05, 0.16, 0.05, 0.31, 0.8, -0.2, WOOD], [0.05, 0.16, 0.05, 0.31, 0.4, -0.2, WOOD]],
      arm: [],
    }),
    giao: soldier(color, {
      shirt: '#6B7280', manner: 'thrust',
      head: [[0.3, 0.1, 0.3, 0, 0.95, 0, STEEL], [0.4, 0.04, 0.4, 0, 0.91, 0, STEEL], [0.1, 0.1, 0.1, 0, 1.04, 0, color]],
      body: [[0.25, 0.2, 0.39, 0, 0.56, 0, color]],
      arm: [[0.055, 1.9, 0.055, 0.07, -0.45, 0, WOOD], [0.1, 0.24, 0.05, 0.07, -1.48, 0, '#EEF1F5'], [0.03, 0.26, 0.24, 0.07, -1.16, 0, color]],
    }),
    ngua: {
      parts: {
        body: boxes([[0.9, 0.36, 0.34, 0, 0.66, 0, '#7B4B2A'], [0.24, 0.5, 0.2, 0.48, 0.95, 0, '#7B4B2A'], [0.38, 0.2, 0.19, 0.62, 1.16, 0, '#85532F'], [0.08, 0.5, 0.08, 0.36, 1.02, 0, '#2E2018'], [0.1, 0.42, 0.1, -0.5, 0.62, 0, '#2E2018'], [0.5, 0.1, 0.38, -0.05, 0.84, 0, color], [0.5, 0.3, 0.03, -0.05, 0.68, 0.19, color], [0.5, 0.3, 0.03, -0.05, 0.68, -0.19, color], [0.2, 0.36, 0.3, -0.05, 1.06, 0, STEEL], [0.22, 0.22, 0.22, -0.05, 1.34, 0, SKIN], [0.26, 0.12, 0.26, -0.05, 1.46, 0, STEEL], [0.08, 0.16, 0.05, -0.05, 1.58, 0, color]]),
        left: boxes([[0.12, 0.5, 0.11, 0.33, -0.25, 0, '#623A1F'], [0.12, 0.5, 0.11, -0.33, -0.25, 0, '#623A1F']]),
        right: boxes([[0.12, 0.5, 0.11, 0.33, -0.25, 0, '#623A1F'], [0.12, 0.5, 0.11, -0.33, -0.25, 0, '#623A1F']]),
        arm: boxes([[0.1, 0.28, 0.1, 0, -0.1, 0, STEEL], [0.62, 0.06, 0.035, 0.36, -0.26, 0, '#EEF1F5'], [0.05, 0.16, 0.06, 0.06, -0.26, 0, GOLD]]),
      },
      hip: 0.5, stance: 0.11, shoulder: [-0.05, 1.18, 0.21], size: 1.05, tall: 1.6, manner: 'swing', gait: 0.45,
    },
    lon: {
      parts: {
        body: boxes([[0.42, 0.56, 0.62, 0, 0.72, 0, '#7D9A62'], [0.46, 0.2, 0.66, 0, 0.45, 0, color], [0.44, 0.1, 0.64, 0, 0.98, 0, color], [0.32, 0.3, 0.32, 0.06, 1.18, 0, '#8CAB6E'], [0.08, 0.07, 0.26, 0.22, 1.22, 0, DARK], [0.08, 0.2, 0.08, 0.02, 1.38, 0.17, '#EDE6D2'], [0.08, 0.2, 0.08, 0.02, 1.38, -0.17, '#EDE6D2'], [0.18, 0.5, 0.18, 0.04, 0.7, -0.4, '#7D9A62']]),
        left: boxes([[0.24, 0.42, 0.24, 0, -0.21, 0, '#6B8553']]),
        right: boxes([[0.24, 0.42, 0.24, 0, -0.21, 0, '#6B8553']]),
        arm: boxes([[0.19, 0.5, 0.19, 0, -0.2, 0, '#7D9A62'], [0.66, 0.14, 0.14, 0.36, -0.46, 0, WOOD], [0.3, 0.26, 0.26, 0.72, -0.46, 0, '#6F4523']]),
      },
      hip: 0.43, stance: 0.17, shoulder: [0.02, 0.92, 0.42], size: 1.45, tall: 1.5, manner: 'swing', gait: 0.7,
    },
    xe: {
      parts: {
        body: boxes([[1.1, 0.12, 0.1, 0, 0.3, 0.24, WOOD], [1.1, 0.12, 0.1, 0, 0.3, -0.24, WOOD], [0.1, 0.1, 0.5, 0.5, 0.3, 0, WOOD], [0.1, 0.1, 0.5, -0.5, 0.3, 0, WOOD], [0.1, 0.55, 0.1, 0.12, 0.6, 0.24, '#6F4523'], [0.1, 0.55, 0.1, 0.12, 0.6, -0.24, '#6F4523'], [0.12, 0.1, 0.6, 0.12, 0.88, 0, color], [0.5, 0.24, 0.04, -0.2, 0.46, 0.3, color], [0.5, 0.24, 0.04, -0.2, 0.46, -0.3, color]]),
        left: boxes(wheel(0.24, '#4A3320')), right: boxes(wheel(0.24, '#4A3320')),
        arm: boxes([[0.09, 0.85, 0.09, 0, -0.32, 0, WOOD], [0.24, 0.1, 0.3, 0.04, -0.78, 0, '#4A3320'], [0.2, 0.2, 0.22, 0, 0.16, 0, STEEL]]),
      },
      hip: 0.24, stance: 0.36, shoulder: [0.12, 0.76, 0], size: 1.25, tall: 1.05, manner: 'lob', gait: 'roll',
    },
  }
}

function modern(color: string): Partial<Record<Figure, Model>> {
  const track = () => boxes([[1.15, 0.26, 0.2, 0, -0.07, 0, GUN], [0.9, 0.34, 0.18, 0, -0.07, 0, GUN], [0.9, 0.08, 0.21, 0, -0.08, 0, '#565A66']])
  return {
    kiem: soldier(color, {
      shirt: '#39414F', legs: GUN,
      head: [[0.29, 0.14, 0.29, 0, 0.93, 0, GUN], [0.05, 0.1, 0.22, 0.13, 0.84, 0, '#9FD3E8'], [0.3, 0.04, 0.08, 0, 1.01, 0, color]],
      body: [[0.25, 0.2, 0.39, 0, 0.56, 0, color], [0.05, 0.62, 0.36, 0.24, 0.5, -0.14, '#8FB6C8'], [0.06, 0.1, 0.37, 0.245, 0.6, -0.14, color], [0.1, 0.1, 0.1, 0.13, 0.52, -0.2, '#39414F']],
      arm: [[0.44, 0.06, 0.06, 0.24, -0.28, 0, GUN]],
    }),
    cung: soldier(color, {
      shirt: CAMO, legs: '#465233', manner: 'aim',
      head: [[0.3, 0.13, 0.3, 0, 0.94, 0, '#465233'], [0.31, 0.04, 0.31, 0, 0.89, 0, color]],
      body: [[0.14, 0.3, 0.28, -0.17, 0.56, 0, '#465233'], [0.25, 0.07, 0.39, 0, 0.66, 0, color], [0.66, 0.08, 0.06, 0.34, 0.62, 0.1, GUN], [0.2, 0.14, 0.07, 0.04, 0.58, 0.1, GUN], [0.14, 0.05, 0.05, 0.24, 0.69, 0.1, GUN], [0.3, 0.09, 0.09, 0.18, 0.56, -0.1, CAMO]],
      arm: [],
    }),
    giao: soldier(color, {
      shirt: '#5B5347', legs: '#4A4338', manner: 'thrust',
      head: [[0.3, 0.13, 0.3, 0, 0.94, 0, '#4A4338'], [0.05, 0.08, 0.26, 0.13, 0.85, 0, GUN]],
      body: [[0.25, 0.1, 0.39, 0, 0.6, 0, color], [0.16, 0.3, 0.26, -0.18, 0.56, 0, '#4A4338'], [0.05, 0.3, 0.05, -0.2, 0.84, 0.06, '#E5484D']],
      // A launcher, carried along the arm.
      arm: [[0.16, 1, 0.16, 0.12, -0.3, 0, GUN], [0.2, 0.14, 0.2, 0.12, -0.84, 0, color], [0.13, 0.24, 0.13, 0.12, -1, 0, '#E5484D']],
    }),
    ngua: {
      parts: {
        body: boxes([[0.44, 0.44, 0.13, 0.46, 0.24, 0, GUN], [0.3, 0.52, 0.12, 0.46, 0.24, 0, GUN], [0.18, 0.18, 0.15, 0.46, 0.24, 0, STEEL], [0.44, 0.44, 0.15, -0.46, 0.24, 0, GUN], [0.3, 0.52, 0.14, -0.46, 0.24, 0, GUN], [0.18, 0.18, 0.17, -0.46, 0.24, 0, STEEL], [0.62, 0.2, 0.2, 0, 0.42, 0, color], [0.5, 0.09, 0.22, -0.26, 0.56, 0, GUN], [0.09, 0.44, 0.09, 0.4, 0.56, 0, STEEL], [0.07, 0.06, 0.5, 0.34, 0.78, 0, GUN], [0.1, 0.13, 0.13, 0.48, 0.68, 0, '#FFF6C8'], [0.42, 0.08, 0.08, -0.4, 0.3, 0.13, STEEL], [0.2, 0.36, 0.32, -0.08, 0.8, 0, '#39414F'], [0.36, 0.08, 0.08, 0.14, 0.84, -0.18, '#39414F'], [0.28, 0.26, 0.28, -0.04, 1.1, 0, color], [0.05, 0.1, 0.22, 0.11, 1.1, 0, '#9FD3E8']]),
        left: boxes([[0.32, 0.12, 0.11, 0.06, 0, 0, '#39414F'], [0.11, 0.3, 0.1, 0.18, -0.16, 0, '#39414F']]),
        right: boxes([[0.32, 0.12, 0.11, 0.06, 0, 0, '#39414F'], [0.11, 0.3, 0.1, 0.18, -0.16, 0, '#39414F']]),
        arm: boxes([[0.1, 0.28, 0.1, 0, -0.1, 0, '#39414F'], [0.55, 0.07, 0.07, 0.3, -0.26, 0, STEEL]]),
      },
      hip: 0.6, stance: 0.17, shoulder: [-0.06, 0.94, 0.22], size: 1.15, tall: 1.28, manner: 'swing', gait: 0,
    },
    y: soldier(color, {
      shirt: '#F4F6F8', legs: '#D5DAE1',
      head: [[0.29, 0.13, 0.29, 0, 0.94, 0, '#F4F6F8'], [0.02, 0.1, 0.04, 0.15, 0.94, 0, '#E5484D'], [0.02, 0.04, 0.1, 0.151, 0.94, 0, '#E5484D'], [0.26, 0.1, 0.25, 0.01, 0.76, 0, '#CFE3EA']],
      body: [[0.25, 0.07, 0.39, 0, 0.66, 0, color], [0.16, 0.3, 0.28, -0.18, 0.54, 0, '#E5484D'], [0.02, 0.2, 0.06, -0.27, 0.54, 0, '#FFFFFF'], [0.02, 0.06, 0.2, -0.271, 0.54, 0, '#FFFFFF']],
      arm: [[0.24, 0.18, 0.12, 0.06, -0.36, 0, '#E5484D'], [0.1, 0.05, 0.13, 0.06, -0.36, 0, '#FFFFFF']],
    }),
    lon: {
      parts: {
        body: boxes([[0.44, 0.5, 0.66, 0, 0.76, 0, '#AEB6C2'], [0.46, 0.16, 0.3, 0.02, 0.84, 0, color], [0.34, 0.14, 0.44, 0, 0.45, 0, GUN], [0.3, 0.24, 0.32, 0.04, 1.14, 0, '#8E96A3'], [0.06, 0.08, 0.26, 0.19, 1.16, 0, '#F2C230'], [0.04, 0.24, 0.04, -0.06, 1.36, 0.1, GUN], [0.3, 0.16, 0.24, 0, 1, 0.42, color], [0.3, 0.16, 0.24, 0, 1, -0.42, color], [0.2, 0.44, 0.18, 0.04, 0.7, -0.43, '#8E96A3'], [0.24, 0.2, 0.22, 0.06, 0.44, -0.43, GUN]]),
        left: boxes([[0.2, 0.3, 0.2, 0, -0.14, 0, '#8E96A3'], [0.36, 0.14, 0.26, 0.05, -0.36, 0, GUN]]),
        right: boxes([[0.2, 0.3, 0.2, 0, -0.14, 0, '#8E96A3'], [0.36, 0.14, 0.26, 0.05, -0.36, 0, GUN]]),
        arm: boxes([[0.2, 0.44, 0.18, 0, -0.18, 0, '#8E96A3'], [0.32, 0.3, 0.3, 0.04, -0.5, 0, GUN], [0.33, 0.08, 0.31, 0.04, -0.46, 0, color]]),
      },
      hip: 0.43, stance: 0.18, shoulder: [0.02, 0.94, 0.43], size: 1.5, tall: 1.5, manner: 'swing', gait: 0.6,
    },
    xe: {
      parts: {
        body: boxes([[1.05, 0.24, 0.5, 0, 0.36, 0, CAMO], [0.9, 0.06, 0.74, -0.03, 0.47, 0, '#465233'], [0.3, 0.05, 0.75, -0.28, 0.475, 0, color]]),
        left: track(), right: track(),
        arm: boxes([[0.5, 0.22, 0.44, -0.08, 0, 0, CAMO], [0.2, 0.1, 0.2, -0.16, 0.15, 0, color], [0.66, 0.09, 0.09, 0.46, 0.01, 0, GUN], [0.12, 0.13, 0.13, 0.76, 0.01, 0, GUN]]),
      },
      hip: 0.24, stance: 0.34, shoulder: [0, 0.61, 0], size: 1.35, tall: 0.95, manner: 'gun', gait: 0,
    },
  }
}

/** What each age brings; anything missing looks as it did in the first age that has it. */
export const figures = (color: string) => [stoneAge(color), middleAges(color), modern(color)] as const

/** Anything small and hard: arrows, bolts, splinters. */
export const splinter = () => boxes([[1, 1, 1, 0, 0, 0, '#FFFFFF']])
export const arrow = () => boxes([[0.5, 0.045, 0.045, 0, 0, 0, '#5A3D22'], [0.1, 0.08, 0.08, 0.27, 0, 0, '#F4F6F8'], [0.1, 0.12, 0.03, -0.22, 0, 0, '#FFFFFF']])
export const bolt = () => boxes([[1, 0.11, 0.11, 0, 0, 0, '#4A3320'], [0.24, 0.2, 0.2, 0.55, 0, 0, '#F4F6F8'], [0.2, 0.28, 0.06, -0.42, 0, 0, '#E5484D'], [0.2, 0.06, 0.28, -0.42, 0, 0, '#E5484D']])
/** Thrown by catapults and by the sky. */
export const rock = () => boxes([[0.36, 0.3, 0.32, 0, 0, 0, '#7C7882'], [0.28, 0.4, 0.26, 0.02, 0, 0.02, '#6E6A72'], [0.24, 0.24, 0.4, 0, 0.02, 0, '#8A8690']])
export const shell = () => boxes([[0.42, 0.16, 0.16, 0, 0, 0, GUN], [0.12, 0.1, 0.1, 0.26, 0, 0, GOLD], [0.14, 0.28, 0.04, -0.22, 0, 0, '#E5484D'], [0.14, 0.04, 0.28, -0.22, 0, 0, '#E5484D']])
export const plane = (color: string) => boxes([[2.2, 0.3, 0.32, 0, 0, 0, '#AEB6C2'], [0.4, 0.2, 0.24, 1.2, -0.02, 0, '#8E96A3'], [0.5, 0.18, 0.24, 0.45, 0.2, 0, '#9FD3E8'], [0.7, 0.07, 2.9, 0.1, 0, 0, '#8E96A3'], [0.72, 0.075, 0.5, 0.1, 0, 1.1, color], [0.72, 0.075, 0.5, 0.1, 0, -1.1, color], [0.4, 0.06, 1.1, -0.95, 0.05, 0, '#8E96A3'], [0.4, 0.6, 0.07, -0.95, 0.35, 0, color]])
/** Turns on its own axis, aims along +x. */
export const crossbow = (color: string, age: Age) => boxes(age === 2 ? [[0.3, 0.3, 0.3, 0, 0.15, 0, GUN], [0.5, 0.3, 0.5, 0, 0.42, 0, '#8E96A3'], [1, 0.12, 0.12, 0.6, 0.46, 0.12, GUN], [1, 0.12, 0.12, 0.6, 0.46, -0.12, GUN], [0.3, 0.1, 0.52, -0.06, 0.58, 0, color]] : [[0.16, 0.4, 0.16, 0, 0.2, 0, WOOD], [1, 0.14, 0.18, 0.1, 0.45, 0, WOOD], [0.12, 0.1, 1.1, 0.42, 0.5, 0, color], [0.3, 0.08, 0.14, 0.32, 0.5, 0.42, color], [0.3, 0.08, 0.14, 0.32, 0.5, -0.42, color]])

// ── Castle ────────────────────────────────────────────────────

export const BRICK = 0.5
/** Where the crossbow stands, in steps from the middle of the castle, towards the enemy. */
export const PERCH: [number, number, number] = [0.25, 3, 0]
export interface Brick { x: number; y: number; z: number; color: string }

/** What the walls are made of: logs and mud, stone, steel and concrete. */
const WALLS: readonly ((r: number) => [number, number, number])[] = [
  (r) => [0.2 + r * 0.1, 0.105 + r * 0.06, 0.045 + r * 0.03],
  (r) => [0.27 + r * 0.13, 0.27 + r * 0.13, (0.27 + r * 0.13) * 1.04],
  (r) => [0.1 + r * 0.04, 0.125 + r * 0.045, 0.17 + r * 0.05],
]
/** Height of the corner towers, in bricks. */
const TOWERS = [4, 6, 8] as const

/** Side 0's castle around its own middle, the front looking along +x. In the order in which it stands longest. */
export function castle(color: string, age: Age): Brick[] {
  const out: (Brick & { stays: number })[] = []
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const put = (i: number, j: number, k: number, special?: string) => {
    out.push({ x: i * BRICK, y: (j + 0.5) * BRICK, z: k * BRICK, color: special ?? `#${new THREE.Color(...WALLS[age](rnd())).getHexString()}`, stays: j + rnd() * 1.6 })
  }
  // Front wall with a gate, battlements on top.
  for (let k = -4; k <= 4; k++) for (let j = 0; j < 4; j++) {
    if (Math.abs(k) <= 1 && j < 2) continue
    if (j === 3 && k % 2) continue
    put(2, j, k, j === 3 ? color : undefined)
  }
  // Corner towers.
  for (const c of [-5, 5]) for (let i = 1; i <= 2; i++) for (let k = 0; k <= 1; k++) for (let j = 0; j < TOWERS[age]; j++) {
    const top = j === TOWERS[age] - 1
    if (top && (i + k) % 2) continue
    put(i, j, c - Math.sign(c) * k, top || (age === 2 && j === 4) ? color : undefined)
  }
  // The keep, a walkway short of the wall: this is what carries the crossbow.
  for (let i = -1; i <= 1; i++) for (let k = -2; k <= 2; k++) for (let j = 0; j < 6; j++) {
    const edge = Math.abs(i) === 1 || Math.abs(k) === 2
    if (!edge && j < 5) continue
    put(i, j, k, j === 4 && edge ? color : undefined)
  }
  return out.sort((a, b) => a.stays - b.stays)
}
export const FLAG_AT: [number, number, number] = [-0.5, 3, 0]
export const flag = (color: string) => boxes([[0.07, 1.5, 0.07, 0, 0.75, 0, WOOD], [0.04, 0.45, 0.75, 0, 1.25, 0.4, color]])
/** At every mine out in the field; the cloth rises with whoever takes it. */
export const pole = () => boxes([[0.1, 2.3, 0.1, 0, 1.15, 0, WOOD], [0.16, 0.12, 0.16, 0, 2.34, 0, GOLD], [0.6, 0.16, 0.6, 0, 0.08, 0, '#7C7882']])
export const cloth = () => boxes([[0.05, 0.55, 0.95, 0, 0, 0.52, '#FFFFFF']])

// ── Mine ──────────────────────────────────────────────────────

/** Beside the field, on side 0; mirrored for side 1. */
export const MINE: [number, number] = [-(WALL - 1.3), 3.85]
export const GATE: [number, number] = [-WALL, 0.4]
export const mine = () => boxes([
  [0.7, 0.5, 0.6, 0, 0.25, 0.15, '#6E6A72'], [0.5, 0.4, 0.5, 0.5, 0.2, 0.2, '#7C7882'], [0.45, 0.35, 0.45, -0.5, 0.17, 0.2, '#625E68'], [0.4, 0.35, 0.4, 0.1, 0.62, 0.2, '#7C7882'],
  [0.2, 0.2, 0.2, 0.1, 0.45, -0.18, GOLD], [0.18, 0.18, 0.18, 0.5, 0.3, -0.08, GOLD], [0.16, 0.16, 0.16, -0.45, 0.28, -0.05, GOLD], [0.15, 0.15, 0.15, 0.15, 0.84, 0.15, GOLD],
])

// ── The field ─────────────────────────────────────────────────

/** Whole board in steps. Its length is what the player picks in metres. */
export const BOARD = { long: 32, wide: 9.4, thick: 0.16 }

/** How far the shadow under the board reaches beyond its edge, in steps. */
export const SHADE = 3
/**
 * The shadow where the board meets the table: darkest right at the edge and gone a hand further out. This, more than
 * anything, is what makes it lie on the table instead of hovering over it.
 */
export function shade(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  const px = 6
  c.width = Math.round((BOARD.long + SHADE * 2) * px)
  c.height = Math.round((BOARD.wide + SHADE * 2) * px)
  const g = c.getContext('2d')
  if (!g) return c
  const image = g.createImageData(c.width, c.height)
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const out = (at: number, all: number, half: number) => Math.max(0, Math.abs((at + 0.5) / px - all / 2 / px) - half)
    const far = Math.hypot(out(x, c.width, BOARD.long / 2), out(y, c.height, BOARD.wide / 2)) / SHADE
    image.data[(y * c.width + x) * 4 + 3] = far >= 1 ? 0 : 255 * (0.34 * (1 - far) ** 2 + 0.34 * Math.max(0, 1 - far * 7))
  }
  g.putImageData(image, 0, 0)
  return c
}

/** What stands on the field besides soldiers: boulders, trees, things around the lake. Null on open grass. */
export function terrain(map: MapId): THREE.BufferGeometry | null {
  const { blocks, woods } = LANDS[map]
  const out: Box[] = []
  let seed = 23
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  if (map === 'ho') for (const { x, z, r } of blocks) {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2
      const s = 0.16 + rnd() * 0.22
      out.push([s, s * 0.8, s, x + Math.cos(a) * (r + 0.05), s * 0.3, z + Math.sin(a) * (r + 0.05), ['#8A8690', '#7C7882', '#A39B8B'][i % 3]])
    }
    for (const [px, pz] of [[-0.5, 0.6], [0.7, -0.35], [0.2, 0.9], [-0.85, -0.2]]) out.push([0.34, 0.03, 0.3, x + px * r, 0.03, z + pz * r, '#4C8A3A'], [0.1, 0.1, 0.1, x + px * r, 0.08, z + pz * r, '#F4B6D2'])
    // A little boat somebody forgot.
    out.push([0.95, 0.1, 0.34, x, 0.08, z, WOOD], [0.95, 0.14, 0.05, x, 0.17, z + 0.17, '#6F4523'], [0.95, 0.14, 0.05, x, 0.17, z - 0.17, '#6F4523'], [0.05, 0.14, 0.34, x + 0.47, 0.17, z, '#6F4523'], [0.05, 0.14, 0.34, x - 0.47, 0.17, z, '#6F4523'], [0.12, 0.04, 0.3, x - 0.1, 0.17, z, '#A77B4A'])
  } else if (map === 'cat') for (const { x, z, r } of blocks) {
    // What is left of a temple: broken steps and a few pillars, each of another height.
    for (let i = 0; i < 3; i++) out.push([r * (1.7 - i * 0.42), 0.2, r * (1.7 - i * 0.42), x, 0.1 + i * 0.2, z, ['#C9A468', '#D8B67C', '#E4C890'][i]])
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + x
      const tall = 0.45 + rnd() * 0.75
      const [px, pz] = [x + Math.cos(a) * r * 0.68, z + Math.sin(a) * r * 0.68]
      out.push([0.2, tall, 0.2, px, tall / 2, pz, '#D2AE72'], [0.28, 0.09, 0.28, px, tall, pz, '#EBD3A0'])
    }
    out.push([0.5, 0.16, 0.18, x + r * 0.5, 0.08, z - r * 0.85, '#B8935A'])
  } else for (const { x, z, r } of blocks) {
    const tall = r * 1.35
    for (let i = 0; i < 11; i++) {
      const a = rnd() * Math.PI * 2
      const d = i < 3 ? 0 : r * (0.45 + rnd() * 0.2)
      const s = i < 3 ? r * (1.25 - i * 0.28) : r * (0.45 + rnd() * 0.35)
      const h = i < 3 ? tall * (0.6 + i * 0.2) : tall * (0.25 + rnd() * 0.3)
      out.push([s, h, s * (0.8 + rnd() * 0.3), x + Math.cos(a) * d, h / 2, z + Math.sin(a) * d, ['#7C7882', '#8A8690', '#6E6A72', '#948E98'][i % 4]])
    }
    out.push(map === 'tuyet' ? [r * 1.05, 0.14, r * 0.95, x, tall + 0.02, z, '#F4F8FC'] : [r * 0.7, 0.07, r * 0.6, x, tall + 0.02, z, '#6E8F4E'])
  }
  for (const { x, z, r } of woods) {
    const n = Math.round(r * 7)
    for (let i = 0; i < n; i++) {
      // Spread like the seeds of a sunflower: no two trees on top of each other.
      const d = r * 0.95 * Math.sqrt((i + 0.5) / n)
      const a = i * 2.4 + x
      const [tx, tz, s] = [x + Math.cos(a) * d, z + Math.sin(a) * d, 0.8 + rnd() * 0.45]
      const snowy = map === 'tuyet'
      const leaf = (snowy ? ['#2F5D4E', '#386B59', '#2A5347'] : ['#3F7A3A', '#4C8A3A', '#356B33'])[i % 3]
      if (snowy) out.push([0.6 * s, 0.08, 0.6 * s, tx, 1.6 * s, tz, '#F4F8FC'], [0.3 * s, 0.1, 0.3 * s, tx, 2.13 * s, tz, '#FFFFFF'])
      // Crowns above everybody's heads, so that soldiers below can still be seen.
      out.push([0.13, 1.35 * s, 0.13, tx, 0.67 * s, tz, '#6F4523'], [0.72 * s, 0.3 * s, 0.72 * s, tx, 1.42 * s, tz, leaf], [0.5 * s, 0.3 * s, 0.5 * s, tx, 1.7 * s, tz, leaf], [0.26 * s, 0.26 * s, 0.26 * s, tx, 1.96 * s, tz, leaf])
    }
  }
  return out.length ? boxes(out) : null
}

/** Every place its own grass: hue, how lively, how light. */
const GRASS: Record<MapId, [number, number, number]> = { dong: [98, 34, 34], ho: [112, 34, 36], da: [66, 27, 40], rung: [124, 28, 29], tuyet: [205, 18, 78], cat: [38, 44, 60] }
/** The trodden road: hue, how lively, how light. */
const ROAD: Partial<Record<MapId, [number, number, number]>> = { tuyet: [212, 14, 66], cat: [32, 40, 50] }
/** What lies about: flowers in the grass, twigs in the snow, pebbles in the sand. */
const BITS: Partial<Record<MapId, string[]>> = { tuyet: ['#FFFFFF', '#B9CBDD', '#8FA3B8', '#FFFFFF'], cat: ['#B98F55', '#E9CF95', '#8D6C40', '#B98F55'] }

/** `mines`: with the rings in which a mine is taken. */
export function ground(map: MapId, mines: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas')
  const px = 16
  c.width = BOARD.long * px
  c.height = BOARD.wide * px
  const g = c.getContext('2d')
  if (!g) return c
  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const [hue, live, light] = GRASS[map]
  const [ground, dust, pale] = ROAD[map] ?? [34, 30, 46]
  const bits = BITS[map] ?? ['#F2E27A', '#F4F4F0', '#4C7A3A', '#4C7A3A']
  const cell = 4
  for (let x = 0; x < c.width; x += cell) for (let y = 0; y < c.height; y += cell) {
    const z = Math.abs(y + cell / 2 - c.height / 2) / px
    const [sx, sz] = [(x + cell / 2) / px - BOARD.long / 2, (y + cell / 2) / px - BOARD.wide / 2]
    const near = (list: readonly { x: number; z: number; r: number }[]) => Math.min(...list.map((b) => Math.hypot(sx - b.x, sz - b.z) - b.r), 9)
    const shore = near(LANDS[map].blocks) + rnd() * 0.16
    if (shore < 0.3) {
      g.fillStyle = map !== 'ho' ? `hsl(34 12% ${38 + rnd() * 8}%)` : shore > 0.02 ? `hsl(44 42% ${62 + rnd() * 7}%)` : shore > -0.4 ? `hsl(196 52% ${52 + rnd() * 5}%)` : `hsl(203 58% ${40 + rnd() * 6}%)`
      g.fillRect(x, y, cell, cell)
      continue
    }
    if (near(LANDS[map].woods) + rnd() * 0.3 < 0) {
      g.fillStyle = map === 'tuyet' ? `hsl(${206 + rnd() * 10} ${22 + rnd() * 8}% ${60 + rnd() * 8}%)` : `hsl(${104 + rnd() * 16} ${32 + rnd() * 8}% ${22 + rnd() * 7}%)`
      g.fillRect(x, y, cell, cell)
      continue
    }
    // A trodden road down the middle with a ragged edge.
    const road = z < 1.15 + Math.sin(x * 0.05) * 0.2 + rnd() * 0.35
    g.fillStyle = road ? `hsl(${ground} ${dust + rnd() * 6}% ${pale + rnd() * 8}%)` : `hsl(${hue + rnd() * 14} ${live + rnd() * 10}% ${light + rnd() * 9}%)`
    g.fillRect(x, y, cell, cell)
  }
  for (let i = 0; i < 90; i++) {
    const y = rnd() * c.height
    if (Math.abs(y - c.height / 2) < 1.7 * px) continue
    g.fillStyle = bits[Math.floor(rnd() * 4)]
    g.fillRect(Math.floor((rnd() * c.width) / 2) * 2, Math.floor(y / 2) * 2, 2, 2)
  }
  g.fillStyle = 'rgba(255,255,255,0.35)'
  for (let y = px; y < c.height - px; y += 12) g.fillRect(c.width / 2 - 1, y, 2, 6)
  // Whoever stands inside one of these takes the mine.
  if (mines) for (const at of MINES) {
    const [x, y] = [(at.x + BOARD.long / 2) * px, (at.z + BOARD.wide / 2) * px]
    g.fillStyle = 'rgba(120,84,46,0.55)'
    g.beginPath()
    g.arc(x, y, CLAIM.near * px, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(242,194,48,0.85)'
    g.lineWidth = 2
    g.setLineDash([5, 4])
    g.stroke()
  }
  return c
}
