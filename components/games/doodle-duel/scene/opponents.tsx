'use client'
// Every opponent in the match (usually one), plus — when there are several —
// a marker floating over the one you're attacking (see lib/.../targeting.ts).

import { useFrame } from '@react-three/fiber'
import { useRef, useState } from 'react'
import * as THREE from 'three'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import { enemyOf, getFighter, opponentsOf } from '@/lib/games/doodle-duel/engine'
import { Opponent } from './opponent'
import { OPPONENT_ID, OpponentLook, PLAYER_ID, Runtime } from './runtime'

type RtRef = React.MutableRefObject<Runtime>

/**
 * Ids of everyone drawn as a mascot: not on the player's team (dead ones too: they topple over
 * in place) — and in the party circle every other seat, teammates included (they stand there).
 */
function foeIds(rt: Runtime): string[] {
  const me = getFighter(rt.state, PLAYER_ID)
  const circle = !!rt.state.circle
  const ids = rt.state.fighters.filter((f) => f.id !== PLAYER_ID && (circle || !me || f.team !== me.team)).map((f) => f.id)
  return ids.length ? ids : [OPPONENT_ID]
}

/** Party: one mage look per seat so friends are told apart at a glance (names float above too). */
const PARTY_LOOKS: OpponentLook[] = ['rival', 'skull', 'robot', 'alchemist', 'snowqueen', 'sloth']

function partyLook(id: string): OpponentLook {
  const n = Number(id.replace(/^p/, ''))
  return PARTY_LOOKS[(Number.isFinite(n) ? n : 0) % PARTY_LOOKS.length]
}

export function Opponents({ rt, arena }: { rt: RtRef; arena?: ArenaId }) {
  const [ids, setIds] = useState<string[]>(() => foeIds(rt.current))
  const key = useRef(ids.join('|'))
  useFrame(() => {
    const next = foeIds(rt.current)
    const k = next.join('|')
    if (k !== key.current) {
      key.current = k
      setIds(next)
    }
  })
  return (
    <>
      {ids.map((id) => {
        const st = rt.current.state
        if (!st.circle) return <Opponent key={id} rt={rt} arena={arena} fighterId={id} />
        const me = getFighter(st, PLAYER_ID)
        const f = getFighter(st, id)
        const ally = !!me && !!f && f.team === me.team
        return <Opponent key={id} rt={rt} arena={arena} fighterId={id} look={partyLook(id)} ring={ally ? 'ally' : 'foe'} />
      })}
      <TargetMarker rt={rt} />
    </>
  )
}

/** Height (m) of the marker's tip above the target's body centre. */
const MARKER_LIFT = 1.75
// Hot red-orange, a little over 1 so it glows without bleaching to white under bloom.
const MARKER_COLOR = new THREE.Color(1.7, 0.32, 0.18)

/** A bobbing, spinning arrow + ring over the selected opponent; hidden with a single opponent. */
function TargetMarker({ rt }: { rt: RtRef }) {
  const group = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const pos = useRef(new THREE.Vector3())
  const goalV = useRef(new THREE.Vector3())
  const shown = useRef(false)
  useFrame(({ clock }, delta) => {
    const g = group.current
    if (!g) return
    const { state, reducedMotion } = rt.current
    const me = getFighter(state, PLAYER_ID)
    const target = me && state.phase !== 'over' && opponentsOf(state, me).length > 1 ? enemyOf(state, me) : undefined
    g.visible = !!target
    if (!target) {
      shown.current = false
      return
    }
    const t = clock.elapsedTime
    const bob = reducedMotion ? 0 : Math.sin(t * 4) * 0.08
    const goal = goalV.current.set(target.body.x, target.body.y + MARKER_LIFT + bob, target.body.z)
    // Glide to a new target (snap the first time it shows).
    if (!shown.current) pos.current.copy(goal)
    else pos.current.lerp(goal, Math.min(1, delta * 12))
    shown.current = true
    g.position.copy(pos.current)
    if (!reducedMotion) g.rotation.y = t * 2
    if (ring.current) {
      const pulse = reducedMotion ? 1 : 1 + Math.sin(t * 6) * 0.12
      ring.current.scale.setScalar(pulse)
    }
  })
  return (
    <group ref={group} visible={false}>
      {/* Down-pointing arrow */}
      <mesh rotation={[Math.PI, 0, 0]} position={[0, 0.2, 0]}>
        <coneGeometry args={[0.24, 0.45, 4]} />
        <meshBasicMaterial color={MARKER_COLOR} toneMapped={false} />
      </mesh>
      {/* Ring around it, so it reads at a glance even far away */}
      <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.46, 0]}>
        <torusGeometry args={[0.36, 0.045, 8, 32]} />
        <meshBasicMaterial color={MARKER_COLOR} toneMapped={false} transparent opacity={0.85} />
      </mesh>
    </group>
  )
}
