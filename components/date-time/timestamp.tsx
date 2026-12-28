'use client'
import { useEffect, useState } from 'react'
import { CopyLine, FIELD, Panel, SECONDARY } from '@/components/tool-ui'
import { ZONES, inZone, parseMoment, relative } from '@/lib/date-time'

export function Timestamp() {
  const [text, setText] = useState(() => String(Math.floor(Date.now() / 1000)))
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const moment = parseMoment(text)
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  const zones = ZONES.some((z) => z.zone === here || (z.zone === 'Asia/Ho_Chi_Minh' && here === 'Asia/Saigon')) ? ZONES : [{ zone: here, name: 'Máy này' }, ...ZONES]

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      <Panel title="Thời điểm">
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Timestamp hoặc ngày giờ"
            aria-invalid={!!text.trim() && !moment}
            spellCheck={false}
            autoCapitalize="none"
            className={`${FIELD} font-mono`}
          />
          <button type="button" onClick={() => setText(String(Math.floor(Date.now() / 1000)))} className={`shrink-0 ${SECONDARY}`}>Bây giờ</button>
        </div>
        <p role="status" className="mt-2 text-xs text-fg/70">
          {moment ? <>{moment.read}, <span suppressHydrationWarning>{relative(moment.ms, now)}</span></> : 'Dán timestamp, 28/12/2026 19:05 hoặc 2026-12-28T12:05:00Z'}
        </p>
        {moment && (
          <dl className="mt-3 divide-y divide-border border-t border-border">
            <CopyLine label="Giây" value={String(Math.floor(moment.ms / 1000))} copyText={String(Math.floor(moment.ms / 1000))} />
            <CopyLine label="Mili giây" value={String(moment.ms)} copyText={String(moment.ms)} />
            <CopyLine label="ISO 8601" value={new Date(moment.ms).toISOString()} copyText={new Date(moment.ms).toISOString()} />
          </dl>
        )}
      </Panel>
      {moment && (
        <Panel title="Giờ các nơi">
          <dl className="divide-y divide-border">
            {zones.map((z) => (
              <div key={z.zone} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="min-w-0 truncate text-sm text-fg/80">{z.name}</dt>
                <dd className="shrink-0 font-mono text-sm tabular-nums text-fg">{inZone(moment.ms, z.zone)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      )}
    </div>
  )
}
