'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { JoinForm } from '@/components/games/real-action/phone'
import { Portrait } from '@/components/games/real-action/portrait'
import { DOTS, FACES, PAGE } from '@/components/games/real-action/look'
import { ToolShell } from '@/components/tool-shell'
import { Panel, PRIMARY } from '@/components/tool-ui'
import { GAMES } from '@/lib/games/real-action/games'
import { loadName } from '@/lib/games/real-action/room'

export default function RealActionPage() {
  const [me, setMe] = useState<{ name: string; host: string } | null>(null)
  useEffect(() => setMe({ name: loadName(), host: window.location.host }), [])
  return (
    <ToolShell name="Real Action" icon="🕹️" description="TV là sân khấu, điện thoại là tay cầm, chơi bằng động tác thật">
      <div className="mb-4 flex flex-wrap items-end justify-center gap-x-1 rounded-2xl border border-[#1F1A20]/20 px-2 pt-3" style={{ backgroundColor: PAGE, backgroundImage: DOTS, backgroundSize: '22px 22px' }}>
        {FACES.map((f, i) => <Portrait key={f.name} who={i} mood={i % 3 === 1 ? 'happy' : 'calm'} size={82} />)}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Panel title="1. Chọn máy làm TV">
          <p className="text-sm text-fg/80">
            Trên TV, mở trình duyệt và gõ <b className="break-all font-mono text-fg">{me?.host ?? '…'}/tv</b>. Laptop cắm HDMI, máy tính bảng hay một chiếc điện thoại thì bấm nút dưới đây.
          </p>
          <p className="mt-2 text-sm text-fg/80">Có 2 bản: máy nhẹ cho TV và điện thoại, máy mạnh hình nét hơn cho laptop.</p>
          <Link href="/tools/games/real-action/tv" className={`${PRIMARY} mt-4 flex w-full items-center justify-center`}>Dùng màn hình này làm TV</Link>
        </Panel>
        <Panel title="2. Lấy điện thoại làm tay cầm">
          <p className="mb-4 text-sm text-fg/80">Quét mã QR trên TV là nhanh nhất. Không quét được thì nhập mã ở đây, tối đa 4 người.</p>
          <p className="-mt-2 mb-4 text-sm text-fg/80">Chơi một mình cũng được: TV thêm bạn máy vừa sức. Muốn phân thắng bại cả nhà thì chọn Giải đấu.</p>
          {me && <JoinForm name={me.name} />}
        </Panel>
        {GAMES.map((g) => (
          <Panel key={g.id} title={`${g.icon} ${g.name}`}>
            <p className="text-sm text-fg/80">{g.text}</p>
            <p className="mt-2 text-sm text-fg/70">{g.sizes.join(' · ')}</p>
          </Panel>
        ))}
      </div>
    </ToolShell>
  )
}
