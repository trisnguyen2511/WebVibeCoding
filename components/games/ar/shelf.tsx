'use client'
import { useEffect, useState } from 'react'
import { FIELD, SECONDARY } from '@/components/tool-ui'
import { dropHouse, loadHouses, MOST_HOUSES, storeHouse, type House } from '@/lib/games/ar/build'
import { difference, type Site } from '@/lib/games/ar/site'

/** Houses put away on this phone. Opening one takes the place of what stands there now. */
export function Shelf({ site, onOpen }: { site: Site; onOpen?: () => void }) {
  const [houses, setHouses] = useState<House[]>([])
  const [name, setName] = useState('')
  const [sure, setSure] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  useEffect(() => setHouses(loadHouses()), [])
  const { world } = site
  const store = () => {
    const next = storeHouse(name, site.size, world)
    if (next) {
      setHouses(next)
      setName('')
    }
    setSaid(next ? 'Đã cất nhà này' : houses.length >= MOST_HOUSES ? `Chỉ cất được ${MOST_HOUSES} nhà, xoá bớt một nhà trước đã` : 'Máy hết chỗ lưu')
  }
  const open = (h: House) => {
    if (world.size && sure !== h.id) return setSure(h.id)
    site.edit(difference(world, h.blocks))
    site.setSize(h.size)
    setSure(null)
    setSaid(`Đã mở ${h.name}`)
    onOpen?.()
  }
  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-fg/80">Nhà đã cất</p>
        <p className="font-mono text-xs text-fg/70">{houses.length}/{MOST_HOUSES}</p>
      </div>
      {world.size > 0 && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); store() }}>
          <input className={FIELD} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Đặt tên nhà này" aria-label="Tên nhà" autoComplete="off" />
          <button type="submit" className={`${SECONDARY} shrink-0`}>Cất lại</button>
        </form>
      )}
      <p className="text-sm text-fg/80" role="status">{said || (houses.length ? '' : 'Cất nhà đang xây để bắt đầu nhà khác, lúc nào cũng mở lại được.')}</p>
      {houses.length > 0 && (
        <ul className="divide-y divide-border">
          {houses.map((h) => (
            <li key={h.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{h.name}</p>
                <p className="font-mono text-xs text-fg/70">{h.blocks.size} khối · {h.size * 100} cm</p>
              </div>
              <button type="button" onClick={() => open(h)} className={`${SECONDARY} shrink-0`}>{sure === h.id ? 'Thay nhà đang có?' : 'Mở'}</button>
              <button type="button" aria-label={`Xoá ${h.name}`} onClick={() => { if (sure !== `x${h.id}`) return setSure(`x${h.id}`); setHouses(dropHouse(h.id)); setSure(null) }} className={`${SECONDARY} shrink-0`}>{sure === `x${h.id}` ? 'Xoá thật?' : 'Xoá'}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
