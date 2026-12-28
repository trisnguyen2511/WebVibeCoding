'use client'
import { useState } from 'react'
import { Maker } from '@/components/qr-code/maker'
import { Scanner } from '@/components/qr-code/scanner'
import { FOCUS } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'

export default function QrCodePage() {
  const [tab, setTab] = useState<'make' | 'scan'>('make')
  return (
    <ToolShell name="Mã QR" icon="🔳" description="Tạo mã cho link, Wi-Fi, chuyển khoản, danh bạ và quét mã">
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface p-1" role="group" aria-label="Chế độ">
        {([['make', 'Tạo mã'], ['scan', 'Quét mã']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors ${FOCUS} ${tab === id ? 'bg-accent text-white' : 'text-fg/70 hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Kept mounted so switching to scan and back doesn't lose what was typed. */}
      <div hidden={tab !== 'make'}><Maker /></div>
      {tab === 'scan' && <Scanner />}
    </ToolShell>
  )
}
