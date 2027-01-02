'use client'
import { useEffect, useState } from 'react'
import { buzz, type Motion } from '@/lib/games/real-action/motion'

const FELT = { lean: 0, slope: 0, swings: 0, hops: 0, steps: 0, turns: 0 }
/** In the waiting room: what this phone feels right now, for play and to see whether its sensor does. */
export function Feel({ motion, card }: { motion: Motion; /** The look of a card on this page. */ card: string }) {
  const [open, setOpen] = useState(false)
  const [finger, setFinger] = useState(motion.byFinger)
  const [now, setNow] = useState(FELT)
  useEffect(() => {
    if (!open) return
    motion.reset()
    let felt = 0
    const look = () => {
      const { lean, slope, swings, hops, steps, turns } = motion
      if (swings + hops > felt) buzz(40)
      felt = swings + hops
      setNow({ lean, slope: Math.round(slope), swings, hops, steps, turns: Math.floor(turns) })
    }
    const timer = setInterval(look, 100)
    return () => clearInterval(timer)
  }, [open, motion, finger])
  const counts = [['Vung tay', now.swings], ['Nhảy', now.hops], ['Bước', now.steps], ['Vòng xoay', now.turns]] as const
  return (
    <section className={`${card} w-full bg-white text-left`} aria-label="Thử tay cầm">
      <button type="button" aria-expanded={open} onClick={() => { setFinger(motion.byFinger); setOpen(!open) }} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left">
        <span aria-hidden className="text-2xl">📱</span>
        <span className="flex-1"><b className="block">Thử tay cầm</b><span className="block text-xs">Xem máy có nhận ra bạn nghiêng, vung, nhảy không</span></span>
      </button>
      {open && (finger ? (
        <div className="space-y-2 px-4 pb-4 text-sm">
          <p>{motion.hasSensor ? 'Máy này đang chơi bằng ngón tay.' : 'Máy này không báo cảm biến, nên chơi bằng ngón tay. Nếu lúc vào phòng bạn đã bấm "Không cho phép", hãy đóng tab rồi quét lại mã.'}</p>
          {motion.hasSensor && <button type="button" onClick={() => { motion.use(false); setFinger(false) }} className="min-h-[44px] font-bold underline underline-offset-4">Dùng lại cảm biến</button>}
        </div>
      ) : (
        <div className="space-y-3 px-4 pb-4">
          <div aria-hidden className="relative h-5 rounded-full border-[3px] border-[#1F1A20] bg-[#F4EEF6]">
            <span className="absolute bottom-0 left-1/2 top-0 w-[3px] -translate-x-1/2 bg-[#1F1A20]/30" />
            <span className="absolute -top-[6px] h-[26px] w-[26px] -translate-x-1/2 rounded-full border-[3px] border-[#1F1A20] bg-[#FFC21A]" style={{ left: `${50 + now.lean * 46}%` }} />
          </div>
          <p className="text-sm">{now.slope < 24 ? 'Máy đang nằm phẳng' : now.lean < -0.35 ? 'Đang nghiêng trái' : now.lean > 0.35 ? 'Đang nghiêng phải' : 'Đang dựng đứng'}, lệch mặt phẳng <span className="font-mono">{now.slope}°</span></p>
          <dl className="grid grid-cols-4 gap-2 text-center">
            {counts.map(([name, n]) => <div key={name} className="rounded-2xl bg-[#FFF2BF] px-1 py-2"><dd className="font-mono text-2xl font-bold">{n}</dd><dt className="text-xs">{name}</dt></div>)}
          </dl>
        </div>
      ))}
    </section>
  )
}
