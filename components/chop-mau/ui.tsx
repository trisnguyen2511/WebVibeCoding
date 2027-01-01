'use client'
import { Clover, Fish, Flower2, Heart, Moon, Star, Sun, Zap, type LucideIcon } from 'lucide-react'
import { useSyncExternalStore, useEffect, useState } from 'react'
import { loadTab, saveRoom, type Seat } from '@/lib/chop-mau/client'
import { COLORS, type IconName } from '@/lib/chop-mau/core'
import { Engine, type View } from '@/lib/chop-mau/engine'
import { openWire } from '@/lib/chop-mau/net'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const ICONS: Record<IconName, LucideIcon> = { heart: Heart, sun: Sun, bolt: Zap, clover: Clover, fish: Fish, moon: Moon, star: Star, flower: Flower2 }

/** The icon of a colour, drawn in that colour's ink. Size comes from the parent (`className`). */
export function ColorIcon({ color, className }: { color: number; className?: string }) {
  const c = COLORS[color]
  const Icon = ICONS[c.icon]
  return <Icon aria-hidden className={className} color={c.ink} fill={c.ink} fillOpacity={0.22} strokeWidth={2.2} />
}

/** A colour as a small badge: in lists, next to names. */
export function ColorChip({ color, size = 40, className }: { color: number; size?: number; className?: string }) {
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center rounded-xl', className)} style={{ width: size, height: size, backgroundColor: COLORS[color].hex }}>
      <ColorIcon color={color} className="h-[58%] w-[58%]" />
    </span>
  )
}

export const colorLabel = (color: number) => `${COLORS[color].name} · ${COLORS[color].iconName}`

const never = () => () => undefined
const nothing = () => null

/** This phone's link to its room. A new seat is a new engine; leaving the page closes it. */
export function useEngine(seat: Seat | null, me: string, name: string): { engine: Engine | null; view: View | null } {
  const [engine, setEngine] = useState<Engine | null>(null)
  const code = seat?.code ?? ''
  const host = seat?.host ?? false
  const extra = seat?.extra ?? false
  useEffect(() => {
    if (!code || !me) return
    const made = new Engine({ code, me, name, host, extra, wire: openWire(code), saved: host ? loadTab().room : null, onSave: saveRoom })
    setEngine(made)
    return () => {
      made.dispose()
      setEngine(null)
    }
    // The name is settled before a seat is taken; switching between player and spare phone keeps the same link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, host, me])
  useEffect(() => engine?.setExtra(extra), [engine, extra])
  const view = useSyncExternalStore(engine?.subscribe ?? never, engine?.getView ?? nothing, nothing)
  return { engine, view }
}
