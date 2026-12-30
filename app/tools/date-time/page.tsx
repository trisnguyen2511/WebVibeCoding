'use client'
import { useEffect, useState } from 'react'
import { AddDays, Between } from '@/components/date-time/days'
import { Timestamp } from '@/components/date-time/timestamp'
import { Zones } from '@/components/date-time/zones'
import { Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import type { Week } from '@/lib/date-time'
import { localToday } from '@/lib/timeline-storage'

const TABS = [['between', 'Đếm ngày'], ['add', 'Cộng trừ'], ['zones', 'Múi giờ'], ['stamp', 'Timestamp']] as const

export default function DateTimePage() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('between')
  const [week, setWeek] = useState<Week>('sat-sun')
  // The page is built ahead of time: only the browser knows what day it is.
  const [today, setToday] = useState('')
  useEffect(() => setToday(localToday()), [])

  return (
    <ToolShell name="Ngày & Giờ" icon="📆" description="Đếm ngày làm việc, cộng trừ ngày, múi giờ, timestamp">
      <div className="space-y-4">
        <div className="mx-auto max-w-lg"><Switch label="Chế độ" value={tab} options={TABS} onChange={setTab} /></div>
        {today && (
          <>
            {/* Hidden rather than removed, so switching back keeps what was typed. */}
            <div hidden={tab !== 'between'}><Between today={today} week={week} onWeek={setWeek} /></div>
            <div hidden={tab !== 'add'}><AddDays today={today} week={week} onWeek={setWeek} /></div>
            <div hidden={tab !== 'zones'}><Zones /></div>
            <div hidden={tab !== 'stamp'}><Timestamp /></div>
          </>
        )}
      </div>
    </ToolShell>
  )
}
