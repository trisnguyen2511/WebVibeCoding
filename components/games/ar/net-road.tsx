'use client'
// How the phones of a room are connected: what the host may choose, and how it is going.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Switch } from '@/components/tool-ui'
import { saveRoad } from '@/lib/games/ar/seat'
import { netLook, onNetLook, type NetLook, type Road } from '@/lib/games/room-net'

const NAMES: readonly (readonly [Road, string])[] = [['tu', 'Tự chọn'], ['wifi', 'Cùng Wi-Fi'], ['net', 'Internet']]
const ABOUT: Record<Road, string> = {
  tu: 'Vào qua Internet cho nhanh, rồi tự chuyển sang nối thẳng hai máy khi được.',
  wifi: 'Các máy chung một Wi-Fi nói thẳng với nhau, nhanh nhất.',
  net: 'Ở đâu cũng chơi được, kể cả 4G. Chậm hơn nối thẳng một chút nhưng chắc.',
}

export const useNetLook = (): NetLook | null => useSyncExternalStore(onNetLook, netLook, () => null)

/** This phone has not got through to the server for a while. */
export function useOffline(): boolean {
  const net = useNetLook()
  const out = !!net && !net.up && !net.lines.some((l) => l.road === 'direct' && !l.lost)
  const [long, setLong] = useState(false)
  useEffect(() => {
    setLong(false)
    if (!out) return
    const timer = setTimeout(() => setLong(true), 4000)
    return () => clearTimeout(timer)
  }, [out])
  return out && long
}

/** One short line: where the messages go and how long they take. */
export function roadText({ up, lines, choice }: NetLook): { text: string; good: boolean; tip?: string } {
  const here = lines.filter((l) => !l.lost)
  const ms = Math.max(0, ...here.map((l) => l.ms ?? 0))
  const took = ms ? `, ${ms} ms` : ''
  const direct = here.length > 0 && here.every((l) => l.road === 'direct')
  if (direct) return { text: `Đang nối thẳng hai máy${took}`, good: true }
  if (!up) return { text: 'Đang vào mạng…', good: false }
  if (lines.length && !here.length) return { text: 'Máy kia đang mất mạng hoặc tắt màn hình, đang chờ…', good: false }
  if (!here.length) return { text: 'Phòng đang mở, chờ bạn vào', good: true }
  return { text: `Đang đi qua Internet${took}`, good: true, tip: choice === 'wifi' ? 'Chưa nối thẳng được: xem hai máy có chung một Wi-Fi không, tắt VPN, đừng dùng Wi-Fi khách. Trong lúc đó vẫn chơi được.' : undefined }
}

export function NetRoad({ className = '' }: { className?: string }) {
  const net = useNetLook()
  if (!net) return null
  const { text, good, tip } = roadText(net)
  const { choose, choice } = net
  return (
    <div className={className} data-testid="net-road">
      {choose && (
        <>
          <p className="mb-1.5 text-sm text-fg/80">Kết nối</p>
          <Switch label="Kết nối" value={choice} options={NAMES} onChange={(road) => { saveRoad(road); choose(road) }} />
          <p className="mt-1.5 text-sm text-fg/70">{ABOUT[choice]}</p>
        </>
      )}
      <p className={`flex items-center gap-2 text-sm text-fg ${choose ? 'mt-2' : ''}`} role="status">
        <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${good ? 'bg-accent' : 'animate-pulse border-2 border-accent motion-reduce:animate-none'}`} />
        {text}
      </p>
      {tip && <p className="mt-1 text-sm text-fg/70">{tip}</p>}
    </div>
  )
}
