'use client'
import { useEffect, useRef } from 'react'
import { face } from './flat/animals'
import { FACES, type Mood } from './look'

/** One of the animals, as a picture. */
export function Portrait({ who, mood = 'calm', size }: { who: number; mood?: Mood; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, size * 2, size * 2)
    face(ctx, who, size, size * 1.16, size * 0.74, { mood })
  }, [who, mood, size])
  return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: size, height: size }} role="img" aria-label={FACES[who].name} />
}
