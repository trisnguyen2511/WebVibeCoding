'use client'
import { useState } from 'react'
import { Maker } from '@/components/qr-code/maker'
import { Scanner } from '@/components/qr-code/scanner'
import { Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'

export default function QrCodePage() {
  const [tab, setTab] = useState<'make' | 'scan'>('make')
  return (
    <ToolShell name="Mã QR" icon="🔳" description="Tạo mã cho link, Wi-Fi, chuyển khoản, danh bạ và quét mã">
      <div className="mb-4"><Switch label="Chế độ" value={tab} options={[['make', 'Tạo mã'], ['scan', 'Quét mã']]} onChange={setTab} /></div>
      {/* Kept mounted so switching to scan and back doesn't lose what was typed. */}
      <div hidden={tab !== 'make'}><Maker /></div>
      {tab === 'scan' && <Scanner />}
    </ToolShell>
  )
}
