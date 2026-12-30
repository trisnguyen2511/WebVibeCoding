'use client'
import { useState } from 'react'
import { Batch } from '@/components/qr-code/batch'
import { Maker } from '@/components/qr-code/maker'
import { Scanner } from '@/components/qr-code/scanner'
import { useQrStyle } from '@/components/qr-code/style'
import { Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'

export default function QrCodePage() {
  const [tab, setTab] = useState<'make' | 'many' | 'scan'>('make')
  const [style, setStyle] = useQrStyle()
  return (
    <ToolShell name="Mã QR" icon="🔳" description="Tạo mã cho link, Wi-Fi, chuyển khoản, danh bạ, sự kiện… và quét mã">
      <div className="mb-4"><Switch label="Chế độ" value={tab} options={[['make', 'Tạo mã'], ['many', 'Nhiều mã'], ['scan', 'Quét mã']]} onChange={setTab} /></div>
      {/* Kept mounted so switching to scan and back doesn't lose what was typed. */}
      <div hidden={tab !== 'make'}><Maker style={style} onStyle={setStyle} /></div>
      <div hidden={tab !== 'many'}><Batch style={style} onStyle={setStyle} /></div>
      {tab === 'scan' && <Scanner />}
    </ToolShell>
  )
}
