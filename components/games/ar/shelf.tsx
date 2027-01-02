'use client'
import { useEffect, useState } from 'react'
import { FIELD, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { dropHouse, loadHouses, MOST_HOUSES, storeHouse, type House } from '@/lib/games/ar/build'
import { houseCode } from '@/lib/games/ar/house-link'
import { difference, type Change, type Site } from '@/lib/games/ar/site'
import { HousePicture } from './house-picture-later'

/** Sends a house to a friend, who opens it on their own phone. */
export async function sendHouse(h: Pick<House, 'name' | 'size' | 'blocks'>, copy: (s: string) => void): Promise<string> {
  const code = houseCode(h.name, h.size, h.blocks)
  if (!code) return 'Nhà này quá lớn để gửi qua link'
  const url = `${window.location.origin}/tools/games/ar/xay-nha?nha=${code}`
  if (!navigator.share) {
    copy(url)
    return 'Đã chép link nhà, dán vào chat là gửi được'
  }
  await navigator.share({ title: 'Xây Nhà Quanh Mình', text: `Vào xem nhà "${h.name}" mình xây`, url }).catch(() => undefined)
  return ''
}

/** Houses put away on this phone. Opening one takes the place of what stands there now. */
export function Shelf({ site, edit, onOpen }: { site: Site; /** Changes blocks so that it can be undone. */ edit?: (c: Change[]) => void; onOpen?: () => void }) {
  const [houses, setHouses] = useState<House[]>([])
  const [name, setName] = useState('')
  const [sure, setSure] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  useEffect(() => setHouses(loadHouses()), [])
  const { copy } = useCopyToClipboard()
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
    const changes = difference(world, h.blocks)
    if (edit) edit(changes)
    else site.edit(changes)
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
            <li key={h.id} className="flex flex-wrap items-center gap-2 py-2.5">
              <HousePicture blocks={h.blocks} className="h-16 w-16 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{h.name}</p>
                <p className="font-mono text-xs text-fg/70">{h.blocks.size} khối · {h.size * 100} cm</p>
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1">
                <button type="button" onClick={() => open(h)} className={SECONDARY}>{sure === h.id ? 'Thay nhà đang có?' : 'Mở'}</button>
                <button type="button" aria-label={`Gửi ${h.name}`} onClick={() => void sendHouse(h, copy).then(setSaid)} className={SECONDARY}>Gửi</button>
                <button type="button" aria-label={`Xoá ${h.name}`} onClick={() => { if (sure !== `x${h.id}`) return setSure(`x${h.id}`); setHouses(dropHouse(h.id)); setSure(null) }} className={SECONDARY}>{sure === `x${h.id}` ? 'Xoá thật?' : 'Xoá'}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
